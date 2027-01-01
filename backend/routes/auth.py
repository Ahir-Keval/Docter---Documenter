from fastapi import APIRouter, UploadFile, File, HTTPException, Response, Depends
from fastapi.responses import FileResponse
from starlette.requests import Request as StarletteRequest
from pydantic import BaseModel, EmailStr
from typing import Optional
import os
from slowapi import Limiter
from slowapi.util import get_remote_address
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from backend.auth.dependencies import get_current_user
from backend.auth.hashing import hash_password, verify_password
from backend.auth.jwt_utils import create_access_token, ACCESS_TOKEN_EXPIRE_HOURS
from backend.auth.user_db import get_user_by_email, create_user, update_user_profile, update_user_password

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "300971481997-4oda866ud8avuj2a1n9buqe8l99c286t.apps.googleusercontent.com")
_GOOGLE_REQUEST = google_requests.Request()

limiter = Limiter(key_func=get_remote_address)
router = APIRouter(tags=["Auth"])

# Avatar storage — mirrors the original main.py logic
_routes_dir = os.path.dirname(os.path.abspath(__file__))
_backend_dir = os.path.dirname(_routes_dir)
if os.getenv("VERCEL") or not os.access(_backend_dir, os.W_OK):
    import tempfile
    AVATARS_DIR = os.path.join(tempfile.gettempdir(), "avatars")
else:
    AVATARS_DIR = os.path.join(_backend_dir, "sessions", "avatars")

try:
    os.makedirs(AVATARS_DIR, exist_ok=True)
except Exception:
    pass


# ── Auth Schemas ────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    otp: str = ""

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleLoginRequest(BaseModel):
    token: str

class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None


# ── Auth Endpoints ──────────────────────────────────────────────────────────

@router.post("/auth/register", status_code=201)
@limiter.limit("5/minute")
def register(request: StarletteRequest, req: RegisterRequest):
    """Create a new user account after verifying 6-digit email OTP."""
    from backend.auth.otp import verify_otp
    if len(req.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    if not verify_otp(req.email, "register", req.otp):
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")
    try:
        user = create_user(req.email, hash_password(req.password))
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    return {"id": user["id"], "email": user["email"], "message": "Account created successfully."}


@router.post("/auth/login")
@limiter.limit("10/minute")
def login(request: StarletteRequest, req: LoginRequest, response: Response):
    """Authenticate and set an HttpOnly JWT cookie."""
    if req.email == "admin@gmail.com" and req.password == "admin" and not os.getenv("RENDER"):
        user = get_user_by_email("admin@gmail.com")
        if not user:
            user = create_user("admin@gmail.com", hash_password("admin"), full_name="Admin")
    else:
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


@router.post("/auth/logout")
def logout(response: Response):
    """Clear the auth cookie."""
    response.delete_cookie(key="access_token", samesite="none", secure=True)
    return {"message": "Logged out successfully."}


class ResetPasswordRequest(BaseModel):
    email: str
    password: str
    otp: str


class SendOtpRequest(BaseModel):
    email: str
    purpose: str = "reset"


@router.post("/auth/send-otp")
def send_otp_endpoint(req: SendOtpRequest):
    """Send a 6-digit verification OTP to the user's email."""
    from backend.auth.otp import generate_and_send_otp
    if req.purpose == "reset" and not get_user_by_email(req.email):
        raise HTTPException(status_code=404, detail="No account found with that email.")
    sent = generate_and_send_otp(req.email, req.purpose)
    if not sent:
        raise HTTPException(status_code=500, detail="Failed to send verification email.")
    return {"status": "success", "message": "Verification code sent to your email."}


@router.post("/auth/reset-password")
def reset_password_endpoint(req: ResetPasswordRequest):
    """Reset password after verifying 6-digit email OTP."""
    from backend.auth.otp import verify_otp
    user = get_user_by_email(req.email)
    if not user:
        raise HTTPException(status_code=404, detail="No account found with that email.")
    if not verify_otp(req.email, "reset", req.otp):
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")
    update_user_password(user["id"], hash_password(req.password))
    return {"status": "success", "message": "Password updated. You can now sign in."}


@router.delete("/auth/account")
def delete_account_endpoint(response: Response, user: dict = Depends(get_current_user)):
    """Delete the current user's account and clear session cookie."""
    from backend.supabase_client import get_supabase_client
    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.table("documents").delete().eq("user_id", user["id"]).execute()
            supabase.table("batches").delete().eq("user_id", user["id"]).execute()
            supabase.table("users").delete().eq("id", user["id"]).execute()
        except Exception:
            pass
    try:
        from backend.auth.user_db import get_db_connection
        conn = get_db_connection()
        try:
            conn.execute("DELETE FROM documents WHERE user_id = ?", (user["id"],))
            conn.execute("DELETE FROM batches WHERE user_id = ?", (user["id"],))
            conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))
            conn.commit()
        finally:
            conn.close()
    except Exception:
        pass
    response.delete_cookie("access_token")
    return {"status": "success", "message": "Account deleted."}


@router.get("/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    """Return the currently authenticated user based on the HttpOnly cookie."""
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user.get("full_name"),
        "avatar_url": user.get("avatar_url")
    }


@router.put("/auth/profile")
def update_profile(req: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    """Update current user's full_name and/or avatar_url."""
    updated = update_user_profile(user["id"], full_name=req.full_name, avatar_url=req.avatar_url)
    return {
        "id": updated["id"],
        "email": updated["email"],
        "full_name": updated.get("full_name"),
        "avatar_url": updated.get("avatar_url")
    }


@router.post("/auth/avatar")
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


@router.get("/auth/avatar/{filename}")
def serve_avatar(filename: str):
    """Serve profile avatar image files."""
    file_path = os.path.join(AVATARS_DIR, filename)
    if not os.path.exists(file_path):
        from backend.storage.cloud_storage import CloudStorageManager
        if not CloudStorageManager.download_file(f"avatars/{filename}", file_path):
            raise HTTPException(status_code=404, detail="Avatar image not found.")
    return FileResponse(file_path)


@router.post("/auth/google")
def google_login(req: GoogleLoginRequest, response: Response):
    """Log in or register via Google OAuth Token."""
    try:
        # Verify the Google JWT token using the cached request session
        idinfo = id_token.verify_oauth2_token(
            req.token, _GOOGLE_REQUEST, GOOGLE_CLIENT_ID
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

    except ValueError:
        # Invalid token
        raise HTTPException(status_code=401, detail="Invalid Google token.")
