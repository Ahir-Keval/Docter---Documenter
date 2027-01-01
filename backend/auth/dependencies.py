from typing import Optional
from fastapi import Cookie, Header, HTTPException, Query, status
from backend.auth.jwt_utils import decode_access_token
from backend.auth.user_db import get_user_by_id


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    access_token: Optional[str] = Cookie(default=None),
    token: Optional[str] = Query(default=None),
) -> Optional[dict]:
    """Optional auth dependency — returns user dict if valid JWT present, else None."""
    try:
        return get_current_user(authorization=authorization, access_token=access_token, token=token)
    except HTTPException:
        return None


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    access_token: Optional[str] = Cookie(default=None),
    token: Optional[str] = Query(default=None),
) -> dict:
    """
    FastAPI dependency — extracts and validates the JWT from either
    the Authorization Bearer header, HttpOnly cookie, or query parameter.
    """
    user_token = None
    if authorization and authorization.startswith("Bearer "):
        user_token = authorization.split(" ")[1].strip()
    elif access_token:
        user_token = access_token
    elif token:
        user_token = token

    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated. Please log in.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not user_token:
        raise credentials_exc

    payload = decode_access_token(user_token)
    if payload is None:
        raise credentials_exc

    sub = payload.get("sub")
    if not sub:
        raise credentials_exc

    try:
        user_id = int(sub)
    except (ValueError, TypeError):
        user_id = sub

    user = None
    db_error = False
    try:
        user = get_user_by_id(user_id)
    except Exception:
        db_error = True

    if user is not None:
        if not user.get("is_active", True):
            raise credentials_exc
        return {
            "id": user["id"],
            "email": user["email"],
            "full_name": user.get("full_name"),
            "avatar_url": user.get("avatar_url"),
        }

    if db_error:
        # Fallback payload user if database lookup is transiently unavailable
        return {
            "id": user_id,
            "email": payload.get("email", ""),
            "full_name": payload.get("full_name", ""),
            "avatar_url": payload.get("avatar_url", ""),
        }

    raise credentials_exc
