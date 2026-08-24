from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List, Optional
import os
import time
import gc
import threading
from backend.auth.dependencies import get_current_user
from backend.storage.session import SessionManager
from backend.parser.extractor import extract_document
from backend.classifier.rule_based import classify_elements
from backend.formatter.engine import run_formatting_pipeline
from backend.formatter.diff import load_changes
from backend.preview.render import render_document_preview
from backend.database import save_batch_record, update_batch_record, get_all_history, delete_history_record

MAX_FILE_SIZE_MB = int(os.getenv("MAX_FILE_SIZE_MB", "5"))
MAX_BATCH_FILES = int(os.getenv("MAX_BATCH_FILES", "50"))
MAX_ACTIVE_JOBS = int(os.getenv("MAX_ACTIVE_JOBS", "3"))
active_jobs_sem = threading.Semaphore(MAX_ACTIVE_JOBS)

router = APIRouter(prefix="/batch", tags=["Batch"])
router_misc = APIRouter(tags=["History"])


class BatchProcessRequest(BaseModel):
    template_name: str = "Native"
    strict_mode: bool = True
    font_family: Optional[str] = None
    body_font_size_pt: Optional[float] = None
    h1_size_pt: Optional[float] = None
    h2_size_pt: Optional[float] = None
    line_spacing: Optional[float] = None
    margin_inches: Optional[float] = None
    accent_color: Optional[str] = None


@router.post("/upload")
def upload_batch_files(
    files: List[UploadFile] = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload multiple .docx files for batch formatting."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    if len(files) > MAX_BATCH_FILES:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_BATCH_FILES} files allowed per batch.")

    valid_files = []
    for f_obj in files:
        filename = getattr(f_obj, "filename", "") or "document.docx"
        valid_mime = f_obj.content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        if not filename.endswith(".docx") and not valid_mime:
            raise HTTPException(status_code=400, detail=f"File {filename} is not a .docx file")

        f_obj.file.seek(0, 2)
        if f_obj.file.tell() > MAX_FILE_SIZE_MB * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"File {filename} is too large (max {MAX_FILE_SIZE_MB}MB).")
        f_obj.file.seek(0)

        valid_files.append((filename, f_obj))

    from backend.storage.batch import BatchManager
    batch_id = BatchManager.create_batch()

    file_contents = [(filename, f.file.read()) for filename, f in valid_files]
    items = BatchManager.save_batch_uploads(batch_id, file_contents)
    save_batch_record(batch_id, len(items), status="ready", user_id=current_user["id"])

    return {
        "status": "success",
        "batch_id": batch_id,
        "total_files": len(items),
        "items": items
    }


def _run_batch_job(
    batch_id: str,
    items: list,
    metadata: dict,
    plan: dict,
    template_name: str,
    strict_mode: bool,
    custom_template,
):
    """Background worker: processes all documents in a batch sequentially."""
    from backend.storage.batch import BatchManager

    completed_count = 0
    for item in items:
        if item.get("status") == "completed":
            completed_count += 1
            continue

        session_id = item["session_id"]
        session_dir = SessionManager.get_session_dir(session_id)
        doc_path = os.path.join(session_dir, "original.docx")
        out_path = os.path.join(session_dir, "formatted.docx")

        item["status"] = "processing"
        metadata["last_updated"] = time.time()
        BatchManager.update_batch_metadata(batch_id, metadata)

        try:
            document_model = extract_document(doc_path)
            document_model.elements = classify_elements(document_model.elements)

            run_formatting_pipeline(
                input_path=doc_path,
                output_path=out_path,
                document_model=document_model,
                plan=plan,
                template_name=template_name,
                strict_mode=strict_mode,
                session_dir=session_dir,
                custom_template=custom_template,
            )

            render_document_preview(out_path, session_dir, prefix="formatted_page", force_rerender=True)

            changes = load_changes(session_dir)
            item["status"] = "completed"
            item["changes_count"] = len(changes)
            completed_count += 1

        except Exception as e:
            item["status"] = "error"
            item["error"] = str(e)
        finally:
            try:
                del document_model
            except NameError:
                pass
            gc.collect()

        metadata["completed_count"] = completed_count
        metadata["last_updated"] = time.time()
        BatchManager.update_batch_metadata(batch_id, metadata)

    metadata["status"] = "completed"
    BatchManager.update_batch_metadata(batch_id, metadata)
    update_batch_record(batch_id, completed_count, "completed")


@router.post("/process/{batch_id}", status_code=202)
async def process_batch(batch_id: str, req: BatchProcessRequest, background_tasks: BackgroundTasks, current_user: dict = Depends(get_current_user)):
    """Kick off batch processing in the background. Poll /batch/status/{batch_id} for progress."""
    from backend.storage.batch import BatchManager
    from backend.templates import build_custom_template

    metadata = BatchManager.get_batch_metadata(batch_id)
    if not metadata:
        raise HTTPException(status_code=404, detail="Batch session not found")

    # Guard against double-processing
    if metadata.get("status") == "processing":
        last_updated = metadata.get("last_updated", 0)
        if time.time() - last_updated > 600:
            # Stale batch (e.g., worker restart), allow retry
            pass
        else:
            return {
                "status": metadata["status"],
                "batch_id": batch_id,
                "message": "Batch is already being processed.",
            }
    elif metadata.get("status") == "completed":
        return {
            "status": metadata["status"],
            "batch_id": batch_id,
            "message": "Batch has completed.",
        }

    items = metadata.get("items", [])
    metadata["status"] = "processing"
    metadata["completed_count"] = sum(1 for i in items if i.get("status") == "completed")
    metadata["last_updated"] = time.time()
    BatchManager.update_batch_metadata(batch_id, metadata)

    if req.font_family or req.body_font_size_pt or req.accent_color:
        custom_template = build_custom_template(
            font_family=req.font_family or "Calibri",
            line_spacing=req.line_spacing or 1.15,
            margin_inches=req.margin_inches or 1.0,
            accent_color=req.accent_color or "1E3A8A",
            body_font_size_pt=req.body_font_size_pt or 11.0,
            h1_size_pt=req.h1_size_pt or 16.0,
            h2_size_pt=req.h2_size_pt or 13.0,
        )
        template_name = "Custom Style"
    else:
        custom_template = None
        template_name = req.template_name

    plan = {
        "items": [
            {"id": "apply_template", "enabled": True},
            {"id": "fix_headings", "enabled": True},
            {"id": "fix_lists", "enabled": True},
            {"id": "strict_cleanup", "enabled": True},
        ]
    }

    if not active_jobs_sem.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Server is currently at capacity. Please try again later.")

    def _task():
        try:
            _run_batch_job(
                batch_id=batch_id,
                items=items,
                metadata=metadata,
                plan=plan,
                template_name=template_name,
                strict_mode=req.strict_mode,
                custom_template=custom_template,
            )
        finally:
            active_jobs_sem.release()

    background_tasks.add_task(_task)

    return {
        "status": "processing",
        "batch_id": batch_id,
        "total_files": len(items),
        "message": "Batch processing started in background. Poll /batch/status/{batch_id} for updates.",
    }


@router.get("/status/{batch_id}")
async def get_batch_status(batch_id: str, current_user: dict = Depends(get_current_user)):
    """Return status and items metadata for a batch."""
    from backend.storage.batch import BatchManager
    metadata = BatchManager.get_batch_metadata(batch_id)
    if not metadata:
        raise HTTPException(status_code=404, detail="Batch session not found")
    return metadata


@router.get("/download-zip/{batch_id}")
def download_batch_zip(batch_id: str, current_user: dict = Depends(get_current_user)):
    """Download a .zip package of all formatted documents in the batch."""
    from backend.storage.batch import BatchManager
    zip_path = BatchManager.create_batch_zip(batch_id)
    if not os.path.exists(zip_path):
        raise HTTPException(status_code=404, detail="Zip file creation failed")

    return FileResponse(
        path=zip_path,
        media_type="application/zip",
        filename=f"Batch_Formatted_{batch_id[:8]}.zip"
    )


# ── History Endpoints (separate router, no /batch prefix) ──────────────────

@router_misc.get("/history")
async def get_history(current_user: dict = Depends(get_current_user)):
    """Return this user's document and batch history from SQLite database."""
    return get_all_history(user_id=current_user["id"])


@router_misc.delete("/history/{record_type}/{record_id}")
async def delete_history(record_type: str, record_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a document or batch that belongs to the current user."""
    delete_history_record(record_type, record_id, user_id=current_user["id"])
    if record_type == "document":
        SessionManager.cleanup_session(record_id)
    elif record_type == "batch":
        from backend.storage.batch import BatchManager
        BatchManager.cleanup_batch(record_id)
    return {"status": "success", "message": "Record deleted"}
