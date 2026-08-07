import os
import sqlite3
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app.sqlite")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initializes SQLite database tables if they do not exist."""
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT UNIQUE NOT NULL,
        filename TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        template_name TEXT DEFAULT 'Native',
        total_changes INTEGER DEFAULT 0,
        status TEXT DEFAULT 'completed',
        created_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_id TEXT UNIQUE NOT NULL,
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
    conn.close()

def save_document_record(
    session_id: str,
    filename: str,
    file_size: int,
    template_name: str = "Native",
    total_changes: int = 0,
    status: str = "completed"
):
    """Inserts or updates a document record in SQLite."""
    conn = get_db_connection()
    cursor = conn.cursor()
    created_at = datetime.utcnow().isoformat()

    cursor.execute("""
    INSERT INTO documents (session_id, filename, file_size, template_name, total_changes, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
        filename=excluded.filename,
        file_size=excluded.file_size,
        template_name=excluded.template_name,
        total_changes=excluded.total_changes,
        status=excluded.status
    """, (session_id, filename, file_size, template_name, total_changes, status, created_at))

    conn.commit()
    conn.close()

def save_batch_record(batch_id: str, total_files: int, status: str = "pending"):
    """Inserts or updates a batch record in SQLite."""
    conn = get_db_connection()
    cursor = conn.cursor()
    created_at = datetime.utcnow().isoformat()

    cursor.execute("""
    INSERT INTO batches (batch_id, total_files, completed_count, status, created_at)
    VALUES (?, ?, 0, ?, ?)
    ON CONFLICT(batch_id) DO UPDATE SET
        total_files=excluded.total_files,
        status=excluded.status
    """, (batch_id, total_files, status, created_at))

    conn.commit()
    conn.close()

def update_batch_record(batch_id: str, completed_count: int, status: str):
    """Updates batch progress and status."""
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
        batch_dir = BatchManager.get_batch_dir(batch_id)
        if os.path.exists(batch_dir):
            shutil.rmtree(batch_dir)
        cursor.execute("DELETE FROM batches WHERE batch_id = ?", (batch_id,))

    conn.commit()
    conn.close()

    return {
        "expired_documents_deleted": len(expired_docs),
        "expired_batches_deleted": len(expired_batches),
    }

def get_all_history() -> Dict[str, List[Dict[str, Any]]]:
    """Returns all past single documents and batches sorted by date, after auto-cleaning expired ones."""
    cleanup_expired_records(days=7)

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM documents ORDER BY created_at DESC")
    docs = [dict(row) for row in cursor.fetchall()]

    cursor.execute("SELECT * FROM batches ORDER BY created_at DESC")
    batches = [dict(row) for row in cursor.fetchall()]

    conn.close()
    return {"documents": docs, "batches": batches}

def delete_history_record(record_type: str, record_id: str) -> bool:
    """Deletes a document or batch record from SQLite."""
    conn = get_db_connection()
    cursor = conn.cursor()

    if record_type == "document":
        cursor.execute("DELETE FROM documents WHERE session_id = ?", (record_id,))
        cursor.execute("DELETE FROM document_chats WHERE session_id = ?", (record_id,))
    elif record_type == "batch":
        cursor.execute("DELETE FROM batches WHERE batch_id = ?", (record_id,))

    conn.commit()
    conn.close()
    return True

def save_chat_message(session_id: str, role: str, content: str):
    """Saves a user or assistant chat message to SQLite database."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO document_chats (session_id, role, content, created_at) VALUES (?, ?, ?, ?)",
        (session_id, role, content, datetime.utcnow().isoformat())
    )
    conn.commit()
    conn.close()

def get_chat_history(session_id: str) -> List[Dict[str, str]]:
    """Fetches saved Q&A chat history for a session."""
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

# Initialize database on module load
init_db()
