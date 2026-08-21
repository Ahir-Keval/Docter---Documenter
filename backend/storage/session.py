import os
import uuid
import shutil
import aiofiles
from fastapi import UploadFile

from backend.storage.cloud_storage import CloudStorageManager

parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if os.getenv("VERCEL") or not os.access(parent_dir, os.W_OK):
    import tempfile
    BASE_DIR = os.path.join(tempfile.gettempdir(), "sessions")
else:
    BASE_DIR = os.path.join(parent_dir, "sessions")

import re

def validate_uuid(val: str) -> str:
    if not re.match(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$", val):
        raise ValueError("Invalid ID format")
    return val

class SessionManager:
    @staticmethod
    def create_session() -> str:
        session_id = str(uuid.uuid4())
        session_dir = os.path.join(BASE_DIR, session_id)
        os.makedirs(session_dir, exist_ok=True)
        return session_id
        
    @staticmethod
    def get_session_dir(session_id: str) -> str:
        session_id = validate_uuid(session_id)
        session_dir = os.path.join(BASE_DIR, session_id)
        os.makedirs(session_dir, exist_ok=True)
        return session_dir

    @staticmethod
    def ensure_session_file(session_id: str, filename: str) -> str:
        filename = os.path.basename(filename)
        session_dir = SessionManager.get_session_dir(session_id)
        local_path = os.path.join(session_dir, filename)
        if not os.path.exists(local_path):
            CloudStorageManager.download_file(f"{session_id}/{filename}", local_path)
        return local_path
        
    @staticmethod
    def save_upload(session_id: str, content: bytes, original_filename: str = "") -> str:
        session_dir = SessionManager.get_session_dir(session_id)
        file_path = os.path.join(session_dir, "original.docx")
        
        with open(file_path, 'wb') as out_file:
            out_file.write(content)

        if original_filename:
            import json
            meta_path = os.path.join(session_dir, "meta.json")
            try:
                with open(meta_path, "w") as f:
                    json.dump({"filename": original_filename, "size": len(content)}, f)
            except Exception:
                pass
            
        # Sync to cloud storage if enabled
        CloudStorageManager.upload_file(file_path, f"{session_id}/original.docx")
            
        return file_path
        
    @staticmethod
    def cleanup_session(session_id: str):
        session_dir = SessionManager.get_session_dir(session_id)
        if os.path.exists(session_dir):
            shutil.rmtree(session_dir)
        # Delete from cloud storage if enabled
        CloudStorageManager.delete_session_files(session_id)

# Ensure base dir exists
os.makedirs(BASE_DIR, exist_ok=True)
