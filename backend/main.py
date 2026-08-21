import os
import time
from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks, Header, Depends, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.concurrency import run_in_threadpool
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, EmailStr

from backend.storage.session import SessionManager
from backend.parser.models import DocumentModel
from backend.parser.extractor import extract_document
from backend.classifier.rule_based import classify_elements
from backend.classifier.llm_batch import refine_classifications_with_llm
from backend.llm import get_provider
from backend.formatter.engine import run_formatting_pipeline
from backend.formatter.pre_process import split_merged_paragraphs
from backend.formatter.diff import load_changes, get_change_summary
from backend.templates import list_templates
import docx
from backend.preview.render import render_document_preview, get_page_image_base64, get_total_pages_count
from backend.report.summary import generate_summary
from backend.classifier.auditor import audit_document
from backend.database import (
    save_document_record,
    save_batch_record,
    update_batch_record,
    get_all_history,
    delete_history_record,
)
from backend.auth.dependencies import get_current_user
from backend.auth.hashing import hash_password, verify_password
from backend.auth.jwt_utils import create_access_token, ACCESS_TOKEN_EXPIRE_HOURS
from backend.auth.user_db import get_user_by_email, create_user, update_user_profile, update_user_password
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import os

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "300971481997-4oda866ud8avuj2a1n9buqe8l99c286t.apps.googleusercontent.com")

MAX_FILE_SIZE_MB = int(os.getenv("MAX_FILE_SIZE_MB", "5"))
MAX_BATCH_FILES = int(os.getenv("MAX_BATCH_FILES", "50"))
MAX_ACTIVE_JOBS = int(os.getenv("MAX_ACTIVE_JOBS", "3"))

import threading
active_jobs_sem = threading.Semaphore(MAX_ACTIVE_JOBS)

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.requests import Request as StarletteRequest

limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="AI Document Formatter API", version="0.1.0")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https://.*",
    allow_origins=[
        os.getenv("FRONTEND_URL", "http://localhost:5173"),
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup_event():
    from backend.database import init_db
    init_db()

# ── Auth Schemas ────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleLoginRequest(BaseModel):
    token: str

class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None

# ── Auth Endpoints ──────────────────────────────────────────────────────────

@app.post("/auth/register", status_code=201)
@limiter.limit("5/minute")
def register(request: StarletteRequest, req: RegisterRequest):
    """Create a new user account."""
    if len(req.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    try:
        user = create_user(req.email, hash_password(req.password))
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    return {"id": user["id"], "email": user["email"], "message": "Account created successfully."}


@app.post("/auth/login")
@limiter.limit("10/minute")
def login(request: StarletteRequest, req: LoginRequest, response: Response):
    """Authenticate and set an HttpOnly JWT cookie."""
    user = get_user_by_email(req.email)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="Account is disabled.")

    if user.get("password_hash") == "*OAUTH*":
        # Account was created via Google OAuth — attach password now and log in
        user = update_user_password(user["id"], hash_password(req.password))
    elif not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(user["id"], user["email"])
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        samesite="none",
        max_age=ACCESS_TOKEN_EXPIRE_HOURS * 3600,
        secure=True,  # Set to True in production behind HTTPS
    )
    return {"id": user["id"], "email": user["email"], "message": "Logged in successfully.", "access_token": token}


@app.post("/auth/logout")
def logout(response: Response):
    """Clear the auth cookie."""
    response.delete_cookie(key="access_token", samesite="none", secure=True)
    return {"message": "Logged out successfully."}


@app.get("/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    """Return the currently authenticated user based on the HttpOnly cookie."""
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user.get("full_name"),
        "avatar_url": user.get("avatar_url")
    }

@app.put("/auth/profile")
def update_profile(req: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    """Update current user's full_name and/or avatar_url."""
    updated = update_user_profile(user["id"], full_name=req.full_name, avatar_url=req.avatar_url)
    return {
        "id": updated["id"],
        "email": updated["email"],
        "full_name": updated.get("full_name"),
        "avatar_url": updated.get("avatar_url")
    }

main_dir = os.path.dirname(os.path.abspath(__file__))
if os.getenv("VERCEL") or not os.access(main_dir, os.W_OK):
    import tempfile
    AVATARS_DIR = os.path.join(tempfile.gettempdir(), "avatars")
else:
    AVATARS_DIR = os.path.join(main_dir, "sessions", "avatars")

try:
    os.makedirs(AVATARS_DIR, exist_ok=True)
except Exception:
    pass

@app.post("/auth/avatar")
def upload_avatar(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Upload a custom profile avatar image for the current user."""
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files (PNG, JPG, WEBP) are allowed.")

    file_ext = os.path.splitext(file.filename)[1] or ".png"
    safe_filename = f"avatar_user_{user['id']}{file_ext}"
    local_avatar_path = os.path.join(AVATARS_DIR, safe_filename)

    content = file.file.read()
    with open(local_avatar_path, "wb") as f:
        f.write(content)

    # Sync to Cloud Storage if enabled
    from backend.storage.cloud_storage import CloudStorageManager
    CloudStorageManager.upload_file(local_avatar_path, f"avatars/{safe_filename}")

    # Relative path / url to serve via backend
    avatar_url = f"/auth/avatar/{safe_filename}"
    updated = update_user_profile(user["id"], avatar_url=avatar_url)

    return {
        "id": updated["id"],
        "email": updated["email"],
        "full_name": updated.get("full_name"),
        "avatar_url": updated.get("avatar_url")
    }

@app.get("/auth/avatar/{filename}")
def serve_avatar(filename: str):
    """Serve profile avatar image files."""
    file_path = os.path.join(AVATARS_DIR, filename)
    if not os.path.exists(file_path):
        from backend.storage.cloud_storage import CloudStorageManager
        if not CloudStorageManager.download_file(f"avatars/{filename}", file_path):
            raise HTTPException(status_code=404, detail="Avatar image not found.")
    return FileResponse(file_path)

@app.post("/auth/google")
def google_login(req: GoogleLoginRequest, response: Response):
    """Log in or register via Google OAuth Token."""
    try:
        # Verify the Google JWT token
        idinfo = id_token.verify_oauth2_token(
            req.token, google_requests.Request(), GOOGLE_CLIENT_ID
        )
        email = idinfo.get("email")
        name = idinfo.get("name")
        picture = idinfo.get("picture")

        if not email:
            raise HTTPException(status_code=400, detail="Google token has no email.")
            
        user = get_user_by_email(email)
        if not user:
            # Auto-register new users from Google with avatar and name
            try:
                user = create_user(email, "*OAUTH*", full_name=name, avatar_url=picture)
            except Exception:
                user = get_user_by_email(email)

        if not user:
            raise HTTPException(status_code=400, detail="Could not retrieve or create user account.")

        # Update name/avatar if not set yet, without overwriting 'user' if profile update returns None
        if not user.get("full_name") or not user.get("avatar_url"):
            updated_user = update_user_profile(
                user["id"],
                full_name=user.get("full_name") or name,
                avatar_url=user.get("avatar_url") or picture
            )
            if updated_user:
                user = updated_user
                
        # Generate our own session JWT
        access_token = create_access_token(user_id=user["id"], email=user["email"])
        
        # Set HttpOnly cookie with samesite="none" for cross-domain Vercel/Render authentication
        try:
            response.set_cookie(
                key="access_token",
                value=access_token,
                httponly=True,
                secure=True,
                samesite="none",
                max_age=ACCESS_TOKEN_EXPIRE_HOURS * 3600,
            )
        except Exception:
            pass

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "id": user["id"],
            "email": user["email"],
            "full_name": user.get("full_name"),
            "avatar_url": user.get("avatar_url")
        }
        
    except ValueError as e:
        # Invalid token
        raise HTTPException(status_code=401, detail="Invalid Google token.")


@app.post("/upload")
def upload_document(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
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
        
    session_id = SessionManager.create_session()
    content = file.file.read()
    doc_path = SessionManager.save_upload(session_id, content, filename)
    save_document_record(
        session_id, filename, os.path.getsize(doc_path),
        status="uploaded", user_id=current_user["id"]
    )
    return {"session_id": session_id, "filename": filename}

@app.post("/analyze/{session_id}")
async def analyze_document(
    session_id: str,
    provider_type: str = "groq",
    api_key: str = "",
    model: str = "",
    current_user: dict = Depends(get_current_user),
):
    """Parse + classify -> return DocumentModel + FormattingPlan"""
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
    
    # 3. LLM classification for low confidence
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

@app.get("/health")
async def health_check():
    """Lightweight endpoint to keep the server awake."""
    import time
    return {"status": "ok", "timestamp": time.time()}

@app.get("/templates")
async def get_templates():
    """Return available template options for the frontend."""
    return {"templates": list_templates()}

@app.get("/cron/cleanup")
async def cron_cleanup():
    """Endpoint for external cron services (e.g. Vercel Cron) to clean up expired documents."""
    try:
        from backend.database import cleanup_expired_records
        results = cleanup_expired_records(days=7)
        return {"status": "success", "message": "Cleanup completed", "details": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/approve/{session_id}")
async def approve_plan(
    session_id: str,
    plan: Dict[str, Any],
    template_name: str = "Business Report",
    strict_mode: bool = False,
    current_user: dict = Depends(get_current_user),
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
        import json as _json
        with open(_meta_path, "r") as _mf:
            _orig_filename = _json.load(_mf).get("filename") or "formatted.docx"
    except Exception:
        _orig_filename = "formatted.docx"
    save_document_record(
        session_id=session_id,
        filename=_orig_filename,
        file_size=os.path.getsize(out_path) if os.path.exists(out_path) else 0,
        template_name=template_name,
        total_changes=len(changes),
        status="completed",
        user_id=current_user["id"],
    )

    from backend.preview.render import render_document_preview
    await run_in_threadpool(
        render_document_preview, out_path, session_dir, prefix="formatted_page", force_rerender=True
    )

    return {"status": "success", "session_id": session_id, "file_ready": True}


@app.post("/quick-format/{session_id}")
async def quick_format(
    session_id: str,
    template_name: str = "Native",
    current_user: dict = Depends(get_current_user),
):
    """
    One-click format: skips LLM analysis entirely.
    Uses rule-based classification + formatting pipeline.
    Completes in ~2-5 seconds vs 15-30 seconds with LLM.
    """
    session_dir = SessionManager.get_session_dir(session_id)
    doc_path = os.path.join(session_dir, "original.docx")
    out_path = os.path.join(session_dir, "formatted.docx")

    if not os.path.exists(doc_path):
        raise HTTPException(status_code=404, detail="Session or document not found")

    def _quick_process():
        import docx as _docx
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

        changes = load_changes(session_dir)
        # Preserve original uploaded filename so download uses it instead of "formatted.docx"
        _meta_path = os.path.join(session_dir, "meta.json")
        try:
            import json as _json
            with open(_meta_path, "r") as _mf:
                _orig_filename = _json.load(_mf).get("filename") or "formatted.docx"
        except Exception:
            _orig_filename = "formatted.docx"
        save_document_record(
            session_id=session_id,
            filename=_orig_filename,
            file_size=os.path.getsize(out_path) if os.path.exists(out_path) else 0,
            template_name=template_name,
            total_changes=len(changes),
            status="completed",
            user_id=current_user["id"],
        )

    await run_in_threadpool(_quick_process)
    return {"status": "success", "session_id": session_id, "file_ready": True}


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


@app.post("/customize/{session_id}")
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
        import json
        with open(os.path.join(session_dir, "custom_options.json"), "w") as f:
            json.dump({
                "accent_color": req.accent_color,
                "font_family": req.font_family,
                "heading_font_family": req.heading_font_family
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

    from backend.preview.render import render_document_preview
    await run_in_threadpool(render_document_preview, out_path, session_dir, prefix="formatted_page", force_rerender=True)

    return {"status": "success", "session_id": session_id, "file_ready": True}

@app.get("/preview-image/{session_id}/{page}")
@app.get("/preview/{session_id}/{page}")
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
            from backend.preview.render import render_document_preview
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

def _get_document_download_name(session_id: str, ext: str = "docx") -> str:
    """Returns a unique, user-friendly filename based on original uploaded name."""
    orig_name = None
    try:
        session_dir = SessionManager.get_session_dir(session_id)
        meta_path = os.path.join(session_dir, "meta.json")
        if os.path.exists(meta_path):
            import json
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


@app.get("/download/{session_id}")
def download_document(session_id: str, current_user: dict = Depends(get_current_user)):
    """Stream the formatted .docx (or original if formatted not generated yet)"""
    formatted_path = SessionManager.ensure_session_file(session_id, "formatted.docx")
    
    if not os.path.exists(formatted_path):
        # Fall back to original.docx if user downloads before approving
        formatted_path = SessionManager.ensure_session_file(session_id, "original.docx")

    if not os.path.exists(formatted_path):
        raise HTTPException(status_code=404, detail="Formatted document not found")

    download_filename = _get_document_download_name(session_id, "docx")
    return FileResponse(
        path=formatted_path,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename=download_filename,
        headers={"Content-Disposition": f'attachment; filename="{download_filename}"'}
    )

@app.get("/download-pdf/{session_id}")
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

@app.get("/report/{session_id}")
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

@app.post("/settings/test-connection")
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


@app.post("/batch/upload")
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
    import gc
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


@app.post("/batch/process/{batch_id}", status_code=202)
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


@app.get("/batch/status/{batch_id}")
async def get_batch_status(batch_id: str, current_user: dict = Depends(get_current_user)):
    """Return status and items metadata for a batch."""
    from backend.storage.batch import BatchManager
    metadata = BatchManager.get_batch_metadata(batch_id)
    if not metadata:
        raise HTTPException(status_code=404, detail="Batch session not found")
    return metadata


@app.get("/batch/download-zip/{batch_id}")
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


@app.get("/history")
async def get_history(current_user: dict = Depends(get_current_user)):
    """Return this user's document and batch history from SQLite database."""
    return get_all_history(user_id=current_user["id"])


@app.delete("/history/{record_type}/{record_id}")
async def delete_history(record_type: str, record_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a document or batch that belongs to the current user."""
    delete_history_record(record_type, record_id, user_id=current_user["id"])
    if record_type == "document":
        SessionManager.cleanup_session(record_id)
    elif record_type == "batch":
        from backend.storage.batch import BatchManager
        BatchManager.cleanup_batch(record_id)
    return {"status": "success", "message": "Record deleted"}


class QuestionRequest(BaseModel):
    question: str
    history: Optional[List[Dict[str, str]]] = []


@app.post("/documents/{session_id}/ask")
def ask_question_endpoint(session_id: str, req: QuestionRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Stream AI Q&A answer using Groq API + Pinecone vector search."""
    from backend.rag.service import RAGService
    return RAGService.ask_question(session_id, req.question, req.history or [], api_key=x_api_key)


@app.post("/documents/{session_id}/index")
async def index_document_endpoint(session_id: str, background_tasks: BackgroundTasks, current_user: dict = Depends(get_current_user)):
    """Index document text into Pinecone vector store in background."""
    from backend.rag.service import RAGService
    background_tasks.add_task(RAGService.process_and_index_document, session_id)
    return {"status": "processing", "message": "Indexing started in background"}


@app.get("/documents/{session_id}/chats")
async def get_chats_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Retrieve saved Q&A chat history for a session."""
    from backend.database import get_chat_history
    return get_chat_history(session_id)


@app.delete("/documents/{session_id}/chats")
async def clear_chats_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Clear saved Q&A chat history for a session."""
    from backend.database import clear_chat_history
    clear_chat_history(session_id)
    return {"status": "success", "message": "Chat history cleared"}


@app.post("/sample/{sample_type}")
def create_sample_session(sample_type: str, current_user: dict = Depends(get_current_user)):
    """Generates a sample document session for 1-click testing."""
    from docx import Document
    import uuid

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
    import json
    meta_path = os.path.join(session_dir, "meta.json")
    try:
        with open(meta_path, "w") as f:
            json.dump({"filename": filename, "size": os.path.getsize(doc_path)}, f)
    except Exception:
        pass
    save_document_record(session_id, filename, os.path.getsize(doc_path), "Native", 0, "uploaded", user_id=current_user["id"])
    return {"session_id": session_id, "filename": filename}


class RewriteRequest(BaseModel):
    text: str
    mode: str  # "executive", "simplify", "shorten", "grammar"


@app.post("/documents/{session_id}/rewrite")
def rewrite_paragraph_endpoint(session_id: str, req: RewriteRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Rewrites paragraph text according to selected tone using Groq API."""
    import groq
    from backend.rag.config import rag_settings
    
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


@app.get("/documents/{session_id}/layout-inspect")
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


@app.post("/documents/{session_id}/fix-layout-breaks")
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
    from backend.preview.render import render_document_preview
    pdf_path = os.path.join(session_dir, "formatted.pdf")
    convert_docx_to_pdf(output_path, pdf_path)
    render_document_preview(output_path, session_dir, prefix="formatted_page", force_rerender=True)

    return {"status": "success", "fixed_count": fixed_count, "message": f"Fixed {fixed_count} heading page breaks & widow controls"}


@app.get("/documents/{session_id}/paragraphs")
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


class DocumentRewriteRequest(BaseModel):
    mode: str  # "executive", "simplify", "shorten", "grammar"


@app.post("/documents/{session_id}/rewrite-document")
def rewrite_whole_document_endpoint(session_id: str, req: DocumentRewriteRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Rewrites body paragraphs across the ENTIRE document according to selected tone using Groq API."""
    import groq
    from docx import Document
    from backend.rag.config import rag_settings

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
    import re as _re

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
    from backend.preview.render import render_document_preview
    pdf_path = os.path.join(session_dir, "formatted.pdf")
    convert_docx_to_pdf(formatted_path, pdf_path)
    render_document_preview(formatted_path, session_dir, prefix="formatted_page", force_rerender=True)

    return {"status": "success", "rewritten_count": rewritten_count, "message": f"Successfully rewritten {rewritten_count} paragraphs"}


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("backend.main:app", host="0.0.0.0", port=port, reload=True)
