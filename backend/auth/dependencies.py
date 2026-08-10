from typing import Optional
from fastapi import Cookie, HTTPException, status
from backend.auth.jwt_utils import decode_access_token
from backend.auth.user_db import get_user_by_id


def get_current_user(access_token: Optional[str] = Cookie(default=None)) -> dict:
    """
    FastAPI dependency — extracts and validates the JWT from the HttpOnly cookie.

    Returns a dict with keys: id, email
    Raises HTTP 401 if the token is missing, invalid, or the user no longer exists.
    """
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated. Please log in.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not access_token:
        raise credentials_exc

    payload = decode_access_token(access_token)
    if payload is None:
        raise credentials_exc

    sub = payload["sub"]
    try:
        user_id = int(sub)
    except (ValueError, TypeError):
        user_id = sub

    user = get_user_by_id(user_id)
    if user is None or not user.get("is_active", True):
        raise credentials_exc

    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user.get("full_name"),
        "avatar_url": user.get("avatar_url"),
    }
