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


def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    """Return a user row by primary key, or None if not found."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("users").select("*").eq("id", user_id).execute()
            return res.data[0] if res.data else None
        except Exception as e:
            print(f"Supabase error in get_user_by_id: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def create_user(email: str, password_hash: str) -> Dict[str, Any]:
    """
    Insert a new user and return the created row.
    Raises ValueError if the email already exists.
    """
    from datetime import datetime
    normalized_email = email.lower().strip()
    supabase = get_supabase_client()
    if supabase:
        try:
            existing = get_user_by_email(normalized_email)
            if existing:
                raise ValueError(f"Email '{normalized_email}' is already registered.")
            res = supabase.table("users").insert({
                "email": normalized_email,
                "password_hash": password_hash,
                "is_active": True,
                "created_at": datetime.utcnow().isoformat()
            }).execute()
            return res.data[0]
        except ValueError:
            raise
        except Exception as e:
            print(f"Supabase error in create_user: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO users (email, password_hash, is_active, created_at) VALUES (?, ?, 1, ?)",
            (normalized_email, password_hash, datetime.utcnow().isoformat()),
        )
        conn.commit()
        user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        conn.close()
        raise ValueError(f"Email '{normalized_email}' is already registered.")
    conn.close()
    return get_user_by_id(user_id)

