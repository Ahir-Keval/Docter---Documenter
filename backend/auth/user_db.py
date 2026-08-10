"""
User database helpers — all user-related SQLite operations live here.
The 'users' table is created by database.py init_db().
"""
import sqlite3
from typing import Optional, Dict, Any
from backend.database import get_db_connection
from backend.supabase_client import get_supabase_client


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    """Return a user row by email, or None if not found."""
    normalized_email = email.lower().strip()
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("users").select("*").eq("email", normalized_email).execute()
            return res.data[0] if res.data else None
        except Exception as e:
            print(f"Supabase error in get_user_by_email: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE email = ?", (normalized_email,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def get_user_by_id(user_id: Any) -> Optional[Dict[str, Any]]:
    """Return a user row by primary key, or None if not found."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("users").select("*").eq("id", user_id).execute()
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception as e:
            print(f"Supabase error in get_user_by_id: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def create_user(email: str, password_hash: str, full_name: Optional[str] = None, avatar_url: Optional[str] = None) -> Dict[str, Any]:
    """
    Insert a new user and return the created row.
    If the user already exists, returns the existing user.
    """
    from datetime import datetime
    from backend.database import init_db
    normalized_email = email.lower().strip()
    
    existing = get_user_by_email(normalized_email)
    if existing:
        if existing.get("password_hash") == "*OAUTH*" and password_hash != "*OAUTH*":
            return update_user_password(existing["id"], password_hash)
        if full_name and not existing.get("full_name"):
            existing["full_name"] = full_name
        if avatar_url and not existing.get("avatar_url"):
            existing["avatar_url"] = avatar_url
        return existing

    supabase = get_supabase_client()
    if supabase:
        try:
            # Send ONLY columns that exist in Supabase schema: id, email, password_hash, is_active, created_at
            user_data = {
                "email": normalized_email,
                "password_hash": password_hash,
                "is_active": True,
                "created_at": datetime.utcnow().isoformat()
            }

            res = supabase.table("users").insert(user_data).execute()
            if res.data and len(res.data) > 0:
                user_row = res.data[0]
                if full_name:
                    user_row["full_name"] = full_name
                if avatar_url:
                    user_row["avatar_url"] = avatar_url
                return user_row
            created = get_user_by_email(normalized_email)
            if created:
                if full_name:
                    created["full_name"] = full_name
                if avatar_url:
                    created["avatar_url"] = avatar_url
                return created
        except Exception as e:
            print(f"Supabase error in create_user: {e}")

    # SQLite fallback
    try:
        init_db()
    except Exception:
        pass

    conn = get_db_connection()
    cursor = conn.cursor()
    created_at_str = datetime.utcnow().isoformat()
    try:
        cursor.execute(
            "INSERT INTO users (email, password_hash, full_name, avatar_url, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
            (normalized_email, password_hash, full_name, avatar_url, created_at_str),
        )
        conn.commit()
        user_id = cursor.lastrowid
        conn.close()
        return {
            "id": user_id,
            "email": normalized_email,
            "password_hash": password_hash,
            "full_name": full_name,
            "avatar_url": avatar_url,
            "is_active": True,
            "created_at": created_at_str
        }
    except sqlite3.IntegrityError:
        conn.close()
        existing = get_user_by_email(normalized_email)
        if existing:
            return existing
        raise ValueError(f"Email '{normalized_email}' is already registered.")


def update_user_profile(user_id: int, full_name: Optional[str] = None, avatar_url: Optional[str] = None) -> Dict[str, Any]:
    """Update full_name and/or avatar_url for a user."""
    user = get_user_by_id(user_id) or {"id": user_id}
    if full_name:
        user["full_name"] = full_name
    if avatar_url:
        user["avatar_url"] = avatar_url

    supabase = get_supabase_client()
    if supabase:
        try:
            update_data = {}
            if full_name is not None:
                update_data["full_name"] = full_name
            if avatar_url is not None:
                update_data["avatar_url"] = avatar_url
            if update_data:
                res = supabase.table("users").update(update_data).eq("id", user_id).execute()
                if res.data and len(res.data) > 0:
                    return res.data[0]
        except Exception as e:
            print(f"Supabase error in update_user_profile (schema column missing): {e}")

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        if full_name is not None and avatar_url is not None:
            cursor.execute("UPDATE users SET full_name = ?, avatar_url = ? WHERE id = ?", (full_name, avatar_url, user_id))
        elif full_name is not None:
            cursor.execute("UPDATE users SET full_name = ? WHERE id = ?", (full_name, user_id))
        elif avatar_url is not None:
            cursor.execute("UPDATE users SET avatar_url = ? WHERE id = ?", (avatar_url, user_id))
        conn.commit()
        conn.close()
    except Exception:
        pass

    return user


def update_user_password(user_id: int, password_hash: str) -> Dict[str, Any]:
    """Update password_hash for a user."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("users").update({"password_hash": password_hash}).eq("id", user_id).execute()
            if res.data:
                return res.data[0]
        except Exception as e:
            print(f"Supabase error in update_user_password: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))
    conn.commit()
    conn.close()
    return get_user_by_id(user_id)


