import os
import uuid
import json
import zipfile
import shutil
import aiofiles
from typing import List, Dict, Any, Optional
from fastapi import UploadFile
from backend.storage.session import SessionManager, BASE_DIR

BATCH_BASE_DIR = os.path.join(BASE_DIR, "batches")

try:
    os.makedirs(BATCH_BASE_DIR, exist_ok=True)
except Exception:
    pass

import re
def validate_uuid(val: str) -> str:
    if not re.match(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$", val):
        raise ValueError("Invalid ID format")
    return val

class BatchManager:
    @staticmethod
    def create_batch() -> str:
        batch_id = str(uuid.uuid4())
        batch_dir = os.path.join(BATCH_BASE_DIR, batch_id)
        os.makedirs(batch_dir, exist_ok=True)
        return batch_id

    @staticmethod
    def get_batch_dir(batch_id: str) -> str:
        batch_id = validate_uuid(batch_id)
        return os.path.join(BATCH_BASE_DIR, batch_id)

    @staticmethod
    def save_batch_uploads(batch_id: str, files: List[tuple]) -> List[Dict[str, Any]]:
        batch_dir = BatchManager.get_batch_dir(batch_id)
        file_items = []

        for idx, (filename, content) in enumerate(files):
            session_id = SessionManager.create_session()
            doc_path = SessionManager.save_upload(session_id, content)
            
            # Save original filename in session metadata
            meta_path = os.path.join(SessionManager.get_session_dir(session_id), "meta.json")
            with open(meta_path, "w") as f:
                json.dump({"filename": filename, "size": len(content)}, f)

            item = {
                "index": idx,
                "session_id": session_id,
                "filename": file.filename,
                "size": os.path.getsize(doc_path),
                "status": "ready",
                "changes_count": 0,
                "error": None
            }
            file_items.append(item)

        metadata = {
            "batch_id": batch_id,
            "total_files": len(file_items),
            "completed_count": 0,
            "status": "pending",
            "items": file_items
        }

        meta_path = os.path.join(batch_dir, "batch_meta.json")
        with open(meta_path, "w") as f:
            json.dump(metadata, f, indent=2)

        return file_items

    @staticmethod
    def get_batch_metadata(batch_id: str) -> Dict[str, Any]:
        batch_dir = BatchManager.get_batch_dir(batch_id)
        meta_path = os.path.join(batch_dir, "batch_meta.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r") as f:
                return json.load(f)
        return {}

    @staticmethod
    def update_batch_metadata(batch_id: str, metadata: Dict[str, Any]):
        batch_dir = BatchManager.get_batch_dir(batch_id)
        meta_path = os.path.join(batch_dir, "batch_meta.json")
        with open(meta_path, "w") as f:
            json.dump(metadata, f, indent=2)

    @staticmethod
    def create_batch_zip(batch_id: str) -> str:
        batch_dir = BatchManager.get_batch_dir(batch_id)
        metadata = BatchManager.get_batch_metadata(batch_id)
        zip_path = os.path.join(batch_dir, f"Formatted_Batch_{batch_id[:8]}.zip")

        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zip_file:
            for item in metadata.get("items", []):
                session_id = item["session_id"]
                session_dir = SessionManager.get_session_dir(session_id)
                formatted_docx = os.path.join(session_dir, "formatted.docx")
                orig_filename = item.get("filename", f"doc_{item['index']}.docx")
                base_name, _ = os.path.splitext(orig_filename)

                if os.path.exists(formatted_docx):
                    zip_file.write(formatted_docx, f"{base_name}_formatted.docx")

                pdf_path = os.path.join(session_dir, "preview_formatted_page.pdf")
                if os.path.exists(pdf_path):
                    zip_file.write(pdf_path, f"{base_name}_formatted.pdf")

        return zip_path

    @staticmethod
    def cleanup_batch(batch_id: str):
        """Clean up batch directory and all associated session directories."""
        batch_dir = BatchManager.get_batch_dir(batch_id)
        metadata = BatchManager.get_batch_metadata(batch_id)
        for item in metadata.get("items", []):
            session_id = item.get("session_id")
            if session_id:
                SessionManager.cleanup_session(session_id)
        if os.path.exists(batch_dir):
            try:
                shutil.rmtree(batch_dir, ignore_errors=True)
            except Exception:
                pass
