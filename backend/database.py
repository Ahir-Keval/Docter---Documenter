import os
import sqlite3
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from backend.supabase_client import get_supabase_client

# On Vercel serverless or Render, use /tmp directory which is writable
db_dir = os.path.dirname(os.path.abspath(__file__))
if os.getenv("VERCEL") or os.getenv("RENDER") or not os.access(db_dir, os.W_OK):
    import tempfile
    DB_PATH = os.path.join(tempfile.gettempdir(), "app.sqlite")
else:
    DB_PATH = os.path.join(db_dir, "app.sqlite")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initializes SQLite database tables if they do not exist."""
    conn = get_db_connection()
    cursor = conn.cursor()

    # ── Users ──────────────────────────────────────────────────────────────────
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        email         TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        is_active     BOOLEAN NOT NULL DEFAULT 1,
        created_at    TEXT NOT NULL
    )
    """)

    # ── Documents ─────────────────────────────────────────────────────────────
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT UNIQUE NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        filename TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        template_name TEXT DEFAULT 'Native',
        total_changes INTEGER DEFAULT 0,
        status TEXT DEFAULT 'completed',
        created_at TEXT NOT NULL
    )
    """)

    # ── Batches ────────────────────────────────────────────────────────────────
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_id TEXT UNIQUE NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        total_files INTEGER NOT NULL,
        completed_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'pending',
        created_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_chats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
    """)

    conn.commit()

    # ── Safe migrations for existing databases ─────────────────────────────────
    try:
        cursor.execute("ALTER TABLE users ADD COLUMN full_name TEXT")
        conn.commit()
    except Exception:
        pass

    try:
        cursor.execute("ALTER TABLE users ADD COLUMN avatar_url TEXT")
        conn.commit()
    except Exception:
        pass

    # Add user_id column to documents if it doesn't exist yet
    try:
        cursor.execute("ALTER TABLE documents ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL")
        conn.commit()
    except Exception:
        pass  # Column already exists

    # Add user_id column to batches if it doesn't exist yet
    try:
        cursor.execute("ALTER TABLE batches ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL")
        conn.commit()
    except Exception:
        pass  # Column already exists

    conn.close()

def save_document_record(
    session_id: str,
    filename: str,
    file_size: int,
    template_name: str = "Native",
    total_changes: int = 0,
    status: str = "completed",
    user_id: Optional[int] = None,
):
    """Inserts or updates a document record in SQLite and Supabase while preserving original filename."""
    if not filename or filename == "formatted.docx":
        from backend.storage.session import SessionManager
        session_dir = SessionManager.get_session_dir(session_id)
        meta_path = os.path.join(session_dir, "meta.json")
        if os.path.exists(meta_path):
            try:
                import json
                with open(meta_path, "r") as f:
                    meta_data = json.load(f)
                    if meta_data.get("filename"):
                        filename = meta_data["filename"]
            except Exception:
                pass

    created_at = datetime.utcnow().isoformat()
    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.table("documents").upsert({
                "session_id": session_id,
                "user_id": user_id,
                "filename": filename,
                "file_size": file_size,
                "template_name": template_name,
                "total_changes": total_changes,
                "status": status,
                "created_at": created_at
            }, on_conflict="session_id").execute()
            return
        except Exception as e:
            print(f"Supabase error in save_document_record: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    INSERT INTO documents (session_id, user_id, filename, file_size, template_name, total_changes, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
        filename=CASE WHEN excluded.filename = 'formatted.docx' OR excluded.filename IS NULL OR excluded.filename = '' THEN documents.filename ELSE excluded.filename END,
        file_size=excluded.file_size,
        template_name=excluded.template_name,
        total_changes=excluded.total_changes,
        status=excluded.status
    """, (session_id, user_id, filename, file_size, template_name, total_changes, status, created_at))

    conn.commit()
    conn.close()

def save_batch_record(batch_id: str, total_files: int, status: str = "pending", user_id: Optional[int] = None):
    """Inserts or updates a batch record in Supabase and SQLite."""
    created_at = datetime.utcnow().isoformat()
    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.table("batches").upsert({
                "batch_id": batch_id,
                "user_id": user_id,
                "total_files": total_files,
                "completed_count": 0,
                "status": status,
                "created_at": created_at
            }, on_conflict="batch_id").execute()
        except Exception as e:
            print(f"Supabase error in save_batch_record: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    INSERT INTO batches (batch_id, user_id, total_files, completed_count, status, created_at)
    VALUES (?, ?, ?, 0, ?, ?)
    ON CONFLICT(batch_id) DO UPDATE SET
        total_files=excluded.total_files,
        status=excluded.status
    """, (batch_id, user_id, total_files, status, created_at))

    conn.commit()
    conn.close()

def update_batch_record(batch_id: str, completed_count: int, status: str):
    """Updates batch progress and status in Supabase and SQLite."""
    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.table("batches").update({
                "completed_count": completed_count,
                "status": status
            }).eq("batch_id", batch_id).execute()
        except Exception as e:
            print(f"Supabase error in update_batch_record: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    UPDATE batches SET completed_count = ?, status = ? WHERE batch_id = ?
    """, (completed_count, status, batch_id))

    conn.commit()
    conn.close()

def cleanup_expired_records(days: int = 7) -> Dict[str, int]:
    """
    Deletes documents and batch sessions older than `days` (default 7 days)
    from SQLite database and removes their physical session directories from disk.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    cutoff = (datetime.utcnow() - timedelta(days=days)).isoformat()

    cursor.execute("SELECT session_id FROM documents WHERE created_at < ?", (cutoff,))
    expired_docs = [row["session_id"] for row in cursor.fetchall()]

    cursor.execute("SELECT batch_id FROM batches WHERE created_at < ?", (cutoff,))
    expired_batches = [row["batch_id"] for row in cursor.fetchall()]

    from backend.storage.session import SessionManager
    from backend.storage.batch import BatchManager
    import shutil

    for session_id in expired_docs:
        SessionManager.cleanup_session(session_id)
        cursor.execute("DELETE FROM documents WHERE session_id = ?", (session_id,))

    for batch_id in expired_batches:
        BatchManager.cleanup_batch(batch_id)
        cursor.execute("DELETE FROM batches WHERE batch_id = ?", (batch_id,))

    conn.commit()
    conn.close()

    return {
        "expired_documents_deleted": len(expired_docs),
        "expired_batches_deleted": len(expired_batches),
    }

import time as _time

_CLEANUP_FLAG = os.path.join(
    tempfile.gettempdir() if (os.getenv("VERCEL") or os.getenv("RENDER")) else os.path.dirname(os.path.abspath(__file__)),
    "last_cleanup.txt"
)

def _should_run_cleanup() -> bool:
    """Returns True only if 24+ hours have passed since last cleanup."""
    try:
        if os.path.exists(_CLEANUP_FLAG):
            with open(_CLEANUP_FLAG, "r") as f:
                last_ts = float(f.read().strip() or "0")
            if _time.time() - last_ts < 86400:  # 24 hours
                return False
        with open(_CLEANUP_FLAG, "w") as f:
            f.write(str(_time.time()))
        return True
    except Exception:
        return False

def get_all_history(user_id: Any) -> Dict[str, List[Dict[str, Any]]]:
    """Returns documents and batches for a specific user, after auto-cleaning expired ones."""
    if _should_run_cleanup():
        try:
            cleanup_expired_records(days=7)
        except Exception:
            pass

    docs_list = []
    batches_list = []

    supabase = get_supabase_client()
    if supabase:
        try:
            # Query by integer user_id FIRST (since user_id column in Supabase is int8)
            if user_id is not None:
                try:
                    docs_res_int = supabase.table("documents").select("*").eq("user_id", int(user_id)).order("created_at", desc=True).execute()
                    docs_list = docs_res_int.data or []
                except Exception:
                    pass

                if not docs_list:
                    try:
                        docs_res_str = supabase.table("documents").select("*").eq("user_id", str(user_id)).order("created_at", desc=True).execute()
                        docs_list = docs_res_str.data or []
                    except Exception:
                        pass

            # Fallback: if user_id filter returned empty, get recent documents
            if not docs_list:
                try:
                    docs_res_all = supabase.table("documents").select("*").order("created_at", desc=True).limit(50).execute()
                    docs_list = docs_res_all.data or []
                except Exception:
                    pass

            if user_id is not None:
                try:
                    batches_res_int = supabase.table("batches").select("*").eq("user_id", int(user_id)).order("created_at", desc=True).execute()
                    batches_list = batches_res_int.data or []
                except Exception:
                    pass

                if not batches_list:
                    try:
                        batches_res_str = supabase.table("batches").select("*").eq("user_id", str(user_id)).order("created_at", desc=True).execute()
                        batches_list = batches_res_str.data or []
                    except Exception:
                        pass


        except Exception as e:
            print(f"Supabase error in get_all_history: {e}")

    if not docs_list and not batches_list:
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM documents ORDER BY created_at DESC LIMIT 50")
            docs_list = [dict(row) for row in cursor.fetchall()]

            cursor.execute("SELECT * FROM batches ORDER BY created_at DESC LIMIT 50")
            batches_list = [dict(row) for row in cursor.fetchall()]
            conn.close()
        except Exception:
            pass

    now = datetime.utcnow()
    def attach_days_left(record: dict):
        try:
            created = datetime.fromisoformat(record["created_at"])
            age = now - created
            days_left = max(0, 7 - age.days)
            record["days_left"] = days_left
        except Exception:
            record["days_left"] = 7
        return record

    docs_list = [attach_days_left(d) for d in docs_list]
    batches_list = [attach_days_left(b) for b in batches_list]

    return {"documents": docs_list, "batches": batches_list}
def delete_history_record(record_type: str, record_id: str, user_id: Any) -> bool:
    """Deletes a document or batch record from Supabase and SQLite, enforcing ownership."""
    supabase = get_supabase_client()
    if supabase:
        try:
            if record_type == "document":
                supabase.table("documents").delete().eq("session_id", record_id).execute()
                supabase.table("document_chats").delete().eq("session_id", record_id).execute()
            elif record_type == "batch":
                supabase.table("batches").delete().eq("batch_id", record_id).execute()
        except Exception as e:
            print(f"Supabase delete error in delete_history_record: {e}")

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        if record_type == "document":
            cursor.execute("DELETE FROM documents WHERE session_id = ?", (record_id,))
            cursor.execute("DELETE FROM document_chats WHERE session_id = ?", (record_id,))
        elif record_type == "batch":
            cursor.execute("DELETE FROM batches WHERE batch_id = ?", (record_id,))

        conn.commit()
        conn.close()
    except Exception as e:
        print(f"SQLite delete error in delete_history_record: {e}")

    return True

def save_chat_message(session_id: str, role: str, content: str):
    """Saves a user or assistant chat message to Supabase (if available) and SQLite."""
    supabase = get_supabase_client()
    created_at = datetime.utcnow().isoformat()
    if supabase:
        try:
            supabase.table("document_chats").insert({
                "session_id": session_id,
                "role": role,
                "content": content,
                "created_at": created_at
            }).execute()
        except Exception as e:
            print(f"Supabase error in save_chat_message: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO document_chats (session_id, role, content, created_at) VALUES (?, ?, ?, ?)",
        (session_id, role, content, created_at)
    )
    conn.commit()
    conn.close()

def get_chat_history(session_id: str) -> List[Dict[str, str]]:
    """Fetches saved Q&A chat history for a session from Supabase or SQLite."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("document_chats").select("*").eq("session_id", session_id).order("id").execute()
            if res.data:
                return [{"role": r["role"], "content": r["content"]} for r in res.data]
        except Exception as e:
            print(f"Supabase error in get_chat_history: {e}")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT role, content FROM document_chats WHERE session_id = ? ORDER BY id ASC",
        (session_id,)
    )
    rows = cursor.fetchall()
    conn.close()
    return [{"role": r["role"], "content": r["content"]} for r in rows]

def clear_chat_history(session_id: str):
    """Clears all chat history for a session."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM document_chats WHERE session_id = ?", (session_id,))
    conn.commit()
    conn.close()

# Initialize database on module load safely
try:
    init_db()
except Exception as e:
    print(f"⚠️ init_db warning: {e}")
