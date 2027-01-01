from fastapi import APIRouter, UploadFile, File, HTTPException, Header, Depends
from fastapi.responses import FileResponse
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from typing import Dict, Any, List, Optional
import os
import time
import json
import re as _re
from backend.auth.dependencies import get_current_user, get_optional_user
from backend.storage.session import SessionManager
from backend.parser.models import DocumentModel
from backend.parser.extractor import extract_document
from backend.classifier.rule_based import classify_elements
from backend.classifier.llm_batch import refine_classifications_with_llm
from backend.classifier.auditor import audit_document
from backend.llm import get_provider
from backend.formatter.engine import run_formatting_pipeline
from backend.formatter.pre_process import split_merged_paragraphs
from backend.formatter.diff import load_changes, get_change_summary
from backend.templates import list_templates
from backend.preview.render import render_document_preview, get_page_image_base64, get_total_pages_count
from backend.report.summary import generate_summary
from backend.database import save_document_record
from backend.rag.config import rag_settings

MAX_FILE_SIZE_MB = int(os.getenv("MAX_FILE_SIZE_MB", "5"))

router = APIRouter(tags=["Documents"])


# ── Request / Response Models ───────────────────────────────────────────────

class CustomStyleRequest(BaseModel):
    font_family: str = "Calibri"
    line_spacing: float = 1.15
    margin_inches: float = 1.0
    accent_color: str = "1E3A8A"
    heading_font_family: Optional[str] = None
    body_font_size_pt: float = 11.0
    h1_size_pt: float = 16.0
    h2_size_pt: float = 13.0
    auto_number_headings: bool = False
    add_toc: bool = False


class RewriteRequest(BaseModel):
    text: str
    mode: str  # "executive", "simplify", "shorten", "grammar"


class DocumentRewriteRequest(BaseModel):
    mode: str  # "executive", "simplify", "shorten", "grammar"


# ── Helpers ─────────────────────────────────────────────────────────────────

def _get_document_download_name(session_id: str, ext: str = "docx") -> str:
    """Returns a unique, user-friendly filename based on original uploaded name."""
    orig_name = None
    try:
        session_dir = SessionManager.get_session_dir(session_id)
        meta_path = os.path.join(session_dir, "meta.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r") as f:
                data = json.load(f)
                orig_name = data.get("filename")
    except Exception:
        pass

    if not orig_name:
        try:
            from backend.database import get_db_connection
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT filename FROM documents WHERE session_id = ?", (session_id,))
            row = cursor.fetchone()
            conn.close()
            if row and row["filename"] and row["filename"] != "formatted.docx":
                orig_name = row["filename"]
        except Exception:
            pass

    if not orig_name:
        orig_name = f"Document_{session_id[:8]}"

    base_name = os.path.splitext(os.path.basename(orig_name))[0]
    base_name = base_name.rstrip("._ ") or f"Document_{session_id[:8]}"
    if base_name.endswith("_formatted"):
        return f"{base_name}.{ext}"
    return f"{base_name}_formatted.{ext}"


# ── Document Endpoints ───────────────────────────────────────────────────────

@router.post("/upload")
def upload_document(
    file: UploadFile = File(...),
    current_user: Optional[dict] = Depends(get_optional_user),
):
    """Accept .docx, store in session temp dir, return session_id"""
    filename = getattr(file, "filename", "") or "document.docx"
    valid_mime = file.content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    if not filename.endswith(".docx") and not valid_mime:
        raise HTTPException(status_code=400, detail="Only .docx files are supported")

    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)
    if file_size > MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds maximum allowed size of {MAX_FILE_SIZE_MB}MB.")

    content = file.file.read()
    import io, zipfile, docx as _docx_check
    if not zipfile.is_zipfile(io.BytesIO(content)):
        raise HTTPException(status_code=400, detail="Invalid or corrupted DOCX file.")
    try:
        _docx_check.Document(io.BytesIO(content))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or corrupted DOCX file.")

    session_id = SessionManager.create_session()
    doc_path = SessionManager.save_upload(session_id, content, filename)
    save_document_record(
        session_id, filename, os.path.getsize(doc_path),
        status="uploaded", user_id=current_user["id"] if current_user else None
    )
    return {"session_id": session_id, "filename": filename}


@router.post("/analyze/{session_id}")
async def analyze_document(
    session_id: str,
    provider_type: str = "groq",
    api_key: str = "",
    model: str = "",
    current_user: Optional[dict] = Depends(get_optional_user),
):
    """Parse + classify -> return DocumentModel + FormattingPlan"""
    import docx
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session or document not found")

    start_time = time.time()

    # Pre-process: split merged paragraphs before parsing
    def _sync_parse():
        try:
            d = docx.Document(doc_path)
            split_merged_paragraphs(d)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Corrupted or invalid Word document: {str(e)}")
        d.save(doc_path)
        d_model = extract_document(doc_path)
        d_model.elements = classify_elements(d_model.elements)
        return d_model

    document_model = await run_in_threadpool(_sync_parse)

    # LLM classification for low confidence
    provider = get_provider(provider_type, api_key, model)
    if provider:
        if not api_key and provider_type in ["gemini"]:
            raise HTTPException(status_code=400, detail="API key is required for the selected provider.")
        document_model.elements = await refine_classifications_with_llm(document_model.elements, provider)

    # Save elapsed time to be used in the report later
    elapsed = time.time() - start_time
    with open(os.path.join(session_dir, "timing.txt"), "w") as f:
        f.write(str(elapsed))

    # Save document model to disk so we don't lose LLM classifications in approve_plan
    with open(os.path.join(session_dir, "document_model.json"), "w") as f:
        f.write(document_model.model_dump_json())

    # Build plan summary
    stats = {}
    for el in document_model.elements:
        role = el.role or "unknown"
        stats[role] = stats.get(role, 0) + 1

    plan_items = [
        {"id": "apply_template", "description": "Apply selected template styles", "enabled": True},
        {"id": "fix_headings", "description": "Standardize heading hierarchy", "enabled": True},
        {"id": "fix_lists", "description": "Convert manual lists to native Word lists", "enabled": True},
        {"id": "add_toc", "description": "Generate Table of Contents", "enabled": True},
        {"id": "add_page_numbers", "description": "Add page numbers", "enabled": True},
        {
            "id": "strict_cleanup",
            "description": "✨ Pixel-perfect cleanup — remove blank lines, fix double spaces, normalize fonts & spacing to your document's own style",
            "enabled": False,
        },
    ]

    # Run Diagnostic Audit
    audit_report = await run_in_threadpool(audit_document, doc_path, document_model)

    return {
        "session_id": session_id,
        "document": document_model.model_dump(),
        "audit": audit_report,
        "plan": {
            "session_id": session_id,
            "summary": stats,
            "items": plan_items
        }
    }


@router.get("/health")
async def health_check():
    """Lightweight endpoint to keep the server awake."""
    return {"status": "ok", "timestamp": time.time()}


@router.get("/templates")
async def get_templates():
    """Return available template options for the frontend."""
    return {"templates": list_templates()}


@router.get("/cron/cleanup")
async def cron_cleanup():
    """Endpoint for external cron services (e.g. Vercel Cron) to clean up expired documents."""
    try:
        from backend.database import cleanup_expired_records
        results = cleanup_expired_records(days=7)
        return {"status": "success", "message": "Cleanup completed", "details": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/approve/{session_id}")
async def approve_plan(
    session_id: str,
    plan: Dict[str, Any],
    template_name: str = "Business Report",
    strict_mode: bool = False,
    resume_mode: str = "original_layout",
    target_pages: int = 1,
    current_user: Optional[dict] = Depends(get_optional_user),
):
    """Accept approved plan, run formatting pipeline."""
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")
    out_path = os.path.join(session_dir, "formatted.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session or document not found")

    # Load from cache to preserve LLM classifications
    model_path = os.path.join(session_dir, "document_model.json")
    if os.path.exists(model_path):
        with open(model_path, "r") as f:
            document_model = DocumentModel.model_validate_json(f.read())
    else:
        def _parse():
            d_model = extract_document(doc_path)
            d_model.elements = classify_elements(d_model.elements)
            return d_model
        document_model = await run_in_threadpool(_parse)

    # Also check if strict_mode is embedded in the plan items
    plan_items = plan.get("items", [])
    has_strict_item = any(
        item.get("id") == "strict_cleanup" and item.get("enabled", False)
        for item in plan_items
    )
    effective_strict = strict_mode or has_strict_item

    resume_meta = None
    if template_name.lower() == "resume":
        from backend.resume.pipeline import run_resume_formatting_pipeline, VALID_RESUME_MODES
        if resume_mode not in VALID_RESUME_MODES:
            raise HTTPException(status_code=400, detail=f"Invalid resume_mode '{resume_mode}'. Must be one of {VALID_RESUME_MODES}.")
        resume_meta = await run_in_threadpool(
            run_resume_formatting_pipeline,
            input_path=doc_path,
            output_path=out_path,
            resume_mode=resume_mode,
            target_pages=target_pages,
        )
        with open(os.path.join(session_dir, "resume_meta.json"), "w") as rmf:
            json.dump(resume_meta, rmf)
    else:
        await run_in_threadpool(
            run_formatting_pipeline,
            input_path=doc_path,
            output_path=out_path,
            document_model=document_model,
            plan=plan,
            template_name=template_name,
            strict_mode=effective_strict,
            session_dir=session_dir,
        )

    changes = load_changes(session_dir)
    # Preserve original uploaded filename so download uses it instead of "formatted.docx"
    _meta_path = os.path.join(session_dir, "meta.json")
    try:
        with open(_meta_path, "r") as _mf:
            _orig_filename = json.load(_mf).get("filename") or "formatted.docx"
    except Exception:
        _orig_filename = "formatted.docx"
    save_document_record(
        session_id=session_id,
        filename=_orig_filename,
        file_size=os.path.getsize(out_path) if os.path.exists(out_path) else 0,
        template_name=template_name,
        total_changes=len(changes),
        status="completed",
        user_id=current_user["id"] if current_user else None,
    )

    await run_in_threadpool(
        render_document_preview, out_path, session_dir, prefix="formatted_page", force_rerender=True
    )

    try:
        from backend.storage.cloud_storage import CloudStorageManager
        if os.path.exists(out_path):
            await run_in_threadpool(CloudStorageManager.upload_file, out_path, f"{session_id}/formatted.docx")
    except Exception:
        pass

    resp = {"status": "success", "session_id": session_id, "file_ready": True}
    if resume_meta is not None:
        resp.update(resume_meta)
    return resp


@router.post("/quick-format/{session_id}")
async def quick_format(
    session_id: str,
    template_name: str = "Native",
    resume_mode: str = "original_layout",
    target_pages: int = 1,
    current_user: Optional[dict] = Depends(get_optional_user),
):
    """
    One-click format: skips LLM analysis entirely.
    Uses rule-based classification + formatting pipeline.
    Completes in ~2-5 seconds vs 15-30 seconds with LLM.
    """
    import docx as _docx
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")
    out_path = os.path.join(session_dir, "formatted.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session or document not found")

    def _quick_process():
        d = _docx.Document(doc_path)
        split_merged_paragraphs(d)
        d.save(doc_path)
        document_model = extract_document(doc_path)
        document_model.elements = classify_elements(document_model.elements)

        with open(os.path.join(session_dir, "document_model.json"), "w") as f:
            f.write(document_model.model_dump_json())

        plan = {
            "items": [
                {"id": "apply_template", "enabled": True},
                {"id": "fix_headings", "enabled": True},
                {"id": "fix_lists", "enabled": True},
                {"id": "strict_cleanup", "enabled": True},
            ]
        }
        resume_meta = None
        if template_name.lower() == "resume":
            from backend.resume.pipeline import run_resume_formatting_pipeline, VALID_RESUME_MODES
            if resume_mode not in VALID_RESUME_MODES:
                raise HTTPException(status_code=400, detail=f"Invalid resume_mode '{resume_mode}'. Must be one of {VALID_RESUME_MODES}.")
            resume_meta = run_resume_formatting_pipeline(
                input_path=doc_path,
                output_path=out_path,
                resume_mode=resume_mode,
                target_pages=target_pages,
            )
            with open(os.path.join(session_dir, "resume_meta.json"), "w") as rmf:
                json.dump(resume_meta, rmf)
        else:
            run_formatting_pipeline(
                input_path=doc_path,
                output_path=out_path,
                document_model=document_model,
                plan=plan,
                template_name=template_name,
                strict_mode=True,
                session_dir=session_dir,
            )
        render_document_preview(out_path, session_dir, prefix="formatted_page", force_rerender=True)

        try:
            from backend.storage.cloud_storage import CloudStorageManager
            if os.path.exists(out_path):
                CloudStorageManager.upload_file(out_path, f"{session_id}/formatted.docx")
        except Exception:
            pass

        changes = load_changes(session_dir)
        # Preserve original uploaded filename so download uses it instead of "formatted.docx"
        _meta_path = os.path.join(session_dir, "meta.json")
        try:
            with open(_meta_path, "r") as _mf:
                _orig_filename = json.load(_mf).get("filename") or "formatted.docx"
        except Exception:
            _orig_filename = "formatted.docx"
        save_document_record(
            session_id=session_id,
            filename=_orig_filename,
            file_size=os.path.getsize(out_path) if os.path.exists(out_path) else 0,
            template_name=template_name,
            total_changes=len(changes),
            status="completed",
            user_id=current_user["id"] if current_user else None,
        )
        return resume_meta

    resume_meta = await run_in_threadpool(_quick_process)
    resp = {"status": "success", "session_id": session_id, "file_ready": True}
    if resume_meta is not None:
        resp.update(resume_meta)
    return resp


@router.post("/customize/{session_id}")
async def customize_style(session_id: str, req: CustomStyleRequest, current_user: dict = Depends(get_current_user)):
    """Re-formats the document with custom user style overrides and updates previews."""
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")
    out_path = os.path.join(session_dir, "formatted.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session or original document not found")

    model_path = os.path.join(session_dir, "document_model.json")
    if os.path.exists(model_path):
        with open(model_path, "r") as f:
            document_model = DocumentModel.model_validate_json(f.read())
    else:
        def _parse_custom():
            d_model = extract_document(doc_path)
            d_model.elements = classify_elements(d_model.elements)
            return d_model
        document_model = await run_in_threadpool(_parse_custom)

    from backend.templates import build_custom_template
    custom_template = build_custom_template(
        font_family=req.font_family,
        line_spacing=req.line_spacing,
        margin_inches=req.margin_inches,
        accent_color=req.accent_color,
        heading_font_family=req.heading_font_family,
        body_font_size_pt=req.body_font_size_pt,
        h1_size_pt=req.h1_size_pt,
        h2_size_pt=req.h2_size_pt,
    )

    try:
        with open(os.path.join(session_dir, "custom_options.json"), "w") as f:
            json.dump({
                "accent_color": req.accent_color,
                "font_family": req.font_family,
                "heading_font_family": req.heading_font_family,
                "body_font_size_pt": req.body_font_size_pt,
                "h1_size_pt": req.h1_size_pt,
                "h2_size_pt": req.h2_size_pt,
                "line_spacing": req.line_spacing,
                "margin_inches": req.margin_inches,
                "auto_number_headings": req.auto_number_headings,
                "add_toc": req.add_toc
            }, f)
    except Exception:
        pass

    plan_items = [
        {"id": "apply_template", "enabled": True},
        {"id": "fix_headings", "enabled": True},
        {"id": "fix_lists", "enabled": True},
        {"id": "strict_cleanup", "enabled": True},
    ]
    if req.auto_number_headings:
        plan_items.append({"id": "auto_number_headings", "enabled": True})
    if req.add_toc:
        plan_items.append({"id": "add_toc", "enabled": True})

    plan = {"items": plan_items}

    await run_in_threadpool(
        run_formatting_pipeline,
        input_path=doc_path,
        output_path=out_path,
        document_model=document_model,
        plan=plan,
        template_name="Custom Style",
        strict_mode=True,
        session_dir=session_dir,
        custom_template=custom_template,
    )

    await run_in_threadpool(render_document_preview, out_path, session_dir, prefix="formatted_page", force_rerender=True)

    resp = {"status": "success", "session_id": session_id, "file_ready": True}
    if resume_meta is not None:
        resp.update(resume_meta)
    return resp


@router.get("/preview-image/{session_id}/{page}")
@router.get("/preview/{session_id}/{page}")
def get_preview(session_id: str, page: int, mode: str = "formatted", fast: bool = False, current_user: dict = Depends(get_current_user)):
    """Return PNG preview image or SVG fallback for a page (mode: 'formatted' or 'original')"""
    session_dir = SessionManager.get_session_dir(session_id)
    target_filename = "original.docx" if mode == "original" else "formatted.docx"
    doc_path = SessionManager.ensure_session_file(session_id, target_filename)

    prefix = "original_page" if mode == "original" else "formatted_page"

    # Only invoke render pipeline if preview PNG slides do not exist yet and fast=False
    if not fast:
        has_slides = any(f.startswith(f"{prefix}-") and f.endswith(".png") for f in os.listdir(session_dir)) if os.path.exists(session_dir) else False
        if not has_slides:
            render_document_preview(doc_path, session_dir, prefix=prefix)

    img_base64 = get_page_image_base64(session_dir, page, prefix=prefix)
    total_pages = get_total_pages_count(session_dir, prefix=prefix)
    formatted_pages = get_total_pages_count(session_dir, prefix="formatted_page")
    original_pages = get_total_pages_count(session_dir, prefix="original_page")
    max_pages = max(formatted_pages, original_pages)

    is_svg = img_base64.startswith("PHN2Zy") or "<svg" in img_base64
    return {
        "page": page,
        "mode": mode,
        "total_pages": total_pages,
        "formatted_total_pages": formatted_pages,
        "original_total_pages": original_pages,
        "max_total_pages": max_pages,
        "image_base64": img_base64,
        "image_data": img_base64,
        "format": "svg" if is_svg else "png"
    }


@router.get("/download/{session_id}")
def download_document(session_id: str, current_user: dict = Depends(get_current_user)):
    """Stream the formatted .docx (or original if formatted not generated yet)"""
    formatted_path = SessionManager.ensure_session_file(session_id, "formatted.docx")

    if not os.path.exists(formatted_path):
        # Fall back to original.docx if user downloads before approving
        formatted_path = SessionManager.ensure_session_file(session_id, "original.docx")

    if not os.path.exists(formatted_path):
        raise HTTPException(status_code=404, detail="Formatted document not found")

    # Claim guest-uploaded document into the logged-in user's library
    try:
        session_dir = SessionManager.get_session_dir(session_id)
        _meta_path = os.path.join(session_dir, "meta.json")
        _orig_filename = "formatted.docx"
        if os.path.exists(_meta_path):
            with open(_meta_path, "r") as _mf:
                _orig_filename = json.load(_mf).get("filename") or "formatted.docx"
        save_document_record(
            session_id=session_id,
            filename=_orig_filename,
            file_size=os.path.getsize(formatted_path),
            status="completed",
            user_id=current_user["id"],
        )
    except Exception:
        pass

    download_filename = _get_document_download_name(session_id, "docx")
    return FileResponse(
        path=formatted_path,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename=download_filename,
        headers={"Content-Disposition": f'attachment; filename="{download_filename}"'}
    )


@router.get("/download-pdf/{session_id}")
def download_pdf_document(session_id: str, current_user: dict = Depends(get_current_user)):
    """Stream the formatted PDF version"""
    from backend.exporter.converter import convert_docx_to_pdf
    formatted_path = SessionManager.ensure_session_file(session_id, "formatted.docx")
    if not os.path.exists(formatted_path):
        formatted_path = SessionManager.ensure_session_file(session_id, "original.docx")

    if not os.path.exists(formatted_path):
        raise HTTPException(status_code=404, detail="Formatted document not found")

    pdf_path = SessionManager.ensure_session_file(session_id, "formatted.pdf")
    if not os.path.exists(pdf_path):
        success = convert_docx_to_pdf(formatted_path, pdf_path)
        if not success or not os.path.exists(pdf_path):
            download_filename = _get_document_download_name(session_id, "docx")
            return FileResponse(
                path=formatted_path,
                media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                filename=download_filename,
                headers={"Content-Disposition": f'attachment; filename="{download_filename}"'}
            )

    download_filename = _get_document_download_name(session_id, "pdf")
    return FileResponse(
        path=pdf_path,
        media_type="application/pdf",
        filename=download_filename,
        headers={"Content-Disposition": f'attachment; filename="{download_filename}"'}
    )


@router.get("/report/{session_id}")
async def get_report(session_id: str, current_user: dict = Depends(get_current_user)):
    """Return FormattingSummary JSON with changes list."""
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session not found")

    model_path = os.path.join(session_dir, "document_model.json")
    if os.path.exists(model_path):
        with open(model_path, "r") as f:
            document_model = DocumentModel.model_validate_json(f.read())
    else:
        document_model = extract_document(doc_path)
        document_model.elements = classify_elements(document_model.elements)

    timing = 0.0
    try:
        with open(os.path.join(session_dir, "timing.txt"), "r") as f:
            timing = float(f.read())
    except Exception:
        pass

    summary = generate_summary(document_model, elapsed_time_s=timing)

    # Load change diff log (populated when strict_mode was used)
    changes = load_changes(session_dir)
    change_summary = get_change_summary(
        # Reconstruct ChangeRecord-like objects for summary
        [type('CR', (), {'change_type': c['change_type']})() for c in changes]
    )

    return {
        "session_id": session_id,
        "summary": summary,
        "changes": changes,
        "change_summary": change_summary,
        "total_changes": len(changes),
    }


@router.post("/settings/test-connection")
async def test_connection(config: Dict[str, str]):
    """Test LLM provider key"""
    provider_type = config.get("provider", "groq")
    api_key = config.get("api_key", "")
    model = config.get("model", "")

    provider = get_provider(provider_type, api_key, model)
    if not provider:
        return {"status": "error", "message": "Unknown provider"}

    success = await provider.test_connection()
    if success:
        return {"status": "success", "message": "Connection OK"}
    else:
        return {"status": "error", "message": "Connection failed"}


@router.post("/sample/{sample_type}")
def create_sample_session(sample_type: str, current_user: dict = Depends(get_current_user)):
    """Generates a sample document session for 1-click testing."""
    from docx import Document

    session_id = SessionManager.create_session()
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")

    doc = Document()
    if sample_type == "report":
        filename = "Sample_Project_Report.docx"
        doc.add_heading("PROJECT REPORT", level=1)
        doc.add_heading("Inventory Management System", level=2)
        doc.add_paragraph("This project aims to streamline inventory tracking, purchasing, sales, and reporting for small and medium businesses.")
        doc.add_heading("Objectives", level=3)
        doc.add_paragraph("• Reduce manual inventory tracking.")
        doc.add_paragraph("• Improve stock visibility.")
        doc.add_paragraph("• Generate business reports.")
        doc.add_heading("Methodology", level=3)
        doc.add_paragraph("The project was developed after gathering requirements from users and testing each module individually.")
    elif sample_type == "proposal":
        filename = "Sample_Business_Proposal.docx"
        doc.add_heading("BUSINESS PROPOSAL", level=1)
        doc.add_heading("AI Automation Platform", level=2)
        doc.add_paragraph("We propose building an enterprise AI platform that automates document processing, data extraction, and workflow management.")
        doc.add_heading("Key Features", level=3)
        doc.add_paragraph("• Automated Document Cleaning")
        doc.add_paragraph("• RAG Chat & Semantic Search")
        doc.add_paragraph("• Multi-format PDF Export")
    else:
        filename = "Sample_Academic_Paper.docx"
        doc.add_heading("RESEARCH PAPER", level=1)
        doc.add_heading("Neural Networks in Document Processing", level=2)
        doc.add_paragraph("This study evaluates the effectiveness of transformer architectures in identifying structural elements within unstructured text.")

    doc.save(doc_path)
    meta_path = os.path.join(session_dir, "meta.json")
    try:
        with open(meta_path, "w") as f:
            json.dump({"filename": filename, "size": os.path.getsize(doc_path)}, f)
    except Exception:
        pass
    save_document_record(session_id, filename, os.path.getsize(doc_path), "Native", 0, "uploaded", user_id=current_user["id"])
    return {"session_id": session_id, "filename": filename}


@router.post("/documents/{session_id}/rewrite")
def rewrite_paragraph_endpoint(session_id: str, req: RewriteRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Rewrites paragraph text according to selected tone using Groq API."""
    import groq

    api_key = x_api_key or rag_settings.GROQ_API_KEY
    client = groq.Groq(api_key=api_key)

    prompts = {
        "executive": "Rewrite the following text into a formal, highly polished executive business tone. Return ONLY the rewritten text without preambles:",
        "simplify": "Simplify the following text so it is very easy to understand for general readers. Return ONLY the rewritten text without preambles:",
        "shorten": "Shorten the following text while preserving all key facts. Return ONLY the concise rewritten text without preambles:",
        "grammar": "Fix all grammar, punctuation, and active voice issues in the following text. Return ONLY the corrected text without preambles:"
    }

    prompt = prompts.get(req.mode, prompts["executive"]) + f"\n\nText: {req.text}"

    try:
        chat_completion = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model="llama-3.1-8b-instant",
            temperature=0.3,
            max_tokens=500,
        )
        rewritten = chat_completion.choices[0].message.content.strip()
        return {"status": "success", "rewritten_text": rewritten}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/documents/{session_id}/layout-inspect")
def inspect_layout_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Inspects document layout boundaries, page counts, and orphan/widow risks."""
    from docx import Document
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "formatted.docx")
    if not os.path.exists(doc_path):
        doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Document not found")

    doc = Document(doc_path)
    total_paragraphs = len(doc.paragraphs)
    heading_count = 0
    orphan_risks = 0
    headings_without_keep = 0

    for p in doc.paragraphs:
        style_name = getattr(p.style, "name", None) if p.style else None
        if style_name and style_name.startswith("Heading"):
            heading_count += 1
            if not p.paragraph_format.keep_with_next:
                headings_without_keep += 1
        if len(p.text.split()) < 5 and len(p.text.strip()) > 0:
            orphan_risks += 1

    return {
        "status": "success",
        "total_paragraphs": total_paragraphs,
        "heading_count": heading_count,
        "headings_without_keep_with_next": headings_without_keep,
        "orphan_line_risks": orphan_risks,
        "estimated_pages": max(1, total_paragraphs // 12 + 1),
    }


@router.post("/documents/{session_id}/fix-layout-breaks")
def fix_layout_breaks_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Enforces keep_with_next and widow_control across all headings and paragraphs."""
    from docx import Document
    session_dir = SessionManager.get_session_dir(session_id)
    formatted_path = os.path.join(session_dir, "formatted.docx")
    if not os.path.exists(formatted_path):
        formatted_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(formatted_path):
        raise HTTPException(status_code=404, detail="Document not found")

    doc = Document(formatted_path)
    fixed_count = 0

    for p in doc.paragraphs:
        style_name = getattr(p.style, "name", None) if p.style else None
        if style_name and style_name.startswith("Heading"):
            p.paragraph_format.keep_with_next = True
            fixed_count += 1
        p.paragraph_format.widow_control = True

    output_path = os.path.join(session_dir, "formatted.docx")
    doc.save(output_path)

    # Re-render previews in session_dir with formatted_page prefix
    from backend.exporter.converter import convert_docx_to_pdf
    pdf_path = os.path.join(session_dir, "formatted.pdf")
    convert_docx_to_pdf(output_path, pdf_path)
    render_document_preview(output_path, session_dir, prefix="formatted_page", force_rerender=True)

    return {"status": "success", "fixed_count": fixed_count, "message": f"Fixed {fixed_count} heading page breaks & widow controls"}


@router.get("/documents/{session_id}/paragraphs")
def get_document_paragraphs(session_id: str, current_user: dict = Depends(get_current_user)):
    """Returns list of text paragraphs from original/formatted document for interactive preview selection."""
    from docx import Document
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "formatted.docx")
    if not os.path.exists(doc_path):
        doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Document not found")

    doc = Document(doc_path)
    paragraphs = []
    for idx, p in enumerate(doc.paragraphs):
        text = p.text.strip()
        if text:
            style_name = getattr(p.style, "name", None) if p.style else None
            is_heading = bool(style_name and style_name.startswith("Heading"))
            paragraphs.append({
                "id": idx,
                "text": text,
                "is_heading": is_heading,
                "style": style_name or "Normal"
            })

    return {"status": "success", "paragraphs": paragraphs}


@router.get("/documents/{session_id}/style-snapshot")
def get_style_snapshot_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """
    Reads the formatted (or original) document and returns its dominant style properties.
    Used by the frontend to seed the customizer panel with the document's actual current values
    instead of hardcoded defaults — prevents accidental style resets on partial edits.
    """
    from backend.formatter.detect_style import get_document_style_snapshot
    from fastapi.concurrency import run_in_threadpool

    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "formatted.docx")
    if not os.path.exists(doc_path):
        doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Document not found")

    snapshot = get_document_style_snapshot(doc_path)
    return {"status": "ok", "snapshot": snapshot}


@router.post("/documents/{session_id}/rewrite-document")
def rewrite_whole_document_endpoint(session_id: str, req: DocumentRewriteRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Rewrites body paragraphs across the ENTIRE document according to selected tone using Groq API."""
    import groq
    from docx import Document

    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "formatted.docx")
    if not os.path.exists(doc_path):
        doc_path = os.path.join(session_dir, "original.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Document not found")

    doc = Document(doc_path)
    api_key = x_api_key or rag_settings.GROQ_API_KEY
    client = groq.Groq(api_key=api_key)

    prompts = {
        "executive": "Rewrite the following text into a formal, highly polished executive business tone. Return ONLY the rewritten text without preambles:",
        "simplify": "Simplify the following text so it is very easy to understand for general readers. Return ONLY the rewritten text without preambles:",
        "shorten": "Shorten the following text while preserving all key facts. Return ONLY the concise rewritten text without preambles:",
        "grammar": "Fix all grammar, punctuation, and active voice issues in the following text. Return ONLY the corrected text without preambles:"
    }
    system_prompt = prompts.get(req.mode, prompts["executive"])

    # Collect all rewritable paragraphs in one pass
    body_paragraphs = []
    for p in doc.paragraphs:
        text = p.text.strip()
        style_name = getattr(p.style, "name", None) if p.style else None
        if not text or (style_name and style_name.startswith("Heading")):
            continue
        if len(text.split()) < 3:
            continue
        body_paragraphs.append(p)

    if not body_paragraphs:
        return {"status": "success", "rewritten_count": 0, "message": "No paragraphs to rewrite"}

    # Batch into chunks of 20 paragraphs to stay within token limits and single API calls
    BATCH_SIZE = 20
    rewritten_count = 0

    for batch_start in range(0, len(body_paragraphs), BATCH_SIZE):
        batch = body_paragraphs[batch_start:batch_start + BATCH_SIZE]
        numbered_input = "\n".join(f"{i+1}. {p.text.strip()}" for i, p in enumerate(batch))
        batch_prompt = (
            f"{system_prompt}\n\n"
            f"Rewrite each of the following paragraphs. "
            f"Return them in the EXACT same numbered format (1., 2., etc.) with ONLY the rewritten text:\n\n"
            f"{numbered_input}"
        )
        try:
            response = client.chat.completions.create(
                messages=[{"role": "user", "content": batch_prompt}],
                model="llama-3.1-8b-instant",
                temperature=0.3,
                max_tokens=2000,
            )
            raw = response.choices[0].message.content.strip()
            parsed = {}
            for match in _re.finditer(r'^(\d+)\.\s+(.+?)(?=^\d+\.|\Z)', raw, _re.MULTILINE | _re.DOTALL):
                idx = int(match.group(1)) - 1
                parsed[idx] = match.group(2).strip()
            for i, p in enumerate(batch):
                if i in parsed and parsed[i]:
                    p.text = parsed[i]
                    rewritten_count += 1
        except Exception as batch_err:
            print(f"[Rewrite Document] Batch rewrite error: {batch_err}")
            continue

    formatted_path = os.path.join(session_dir, "formatted.docx")
    doc.save(formatted_path)

    # Re-render previews in session_dir with formatted_page prefix
    from backend.exporter.converter import convert_docx_to_pdf
    pdf_path = os.path.join(session_dir, "formatted.pdf")
    convert_docx_to_pdf(formatted_path, pdf_path)
    render_document_preview(formatted_path, session_dir, prefix="formatted_page", force_rerender=True)

    return {"status": "success", "rewritten_count": rewritten_count, "message": f"Successfully rewritten {rewritten_count} paragraphs"}
