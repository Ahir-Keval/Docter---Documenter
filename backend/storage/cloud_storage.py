"""
Cloud File Storage Manager (S3 / Backblaze B2 / Cloudflare R2 / Supabase Storage).
Automatically uploads and syncs session files to S3-compatible Cloud Storage.
If environment variables are missing, degrades gracefully to local disk.
"""
import os
import boto3
from botocore.exceptions import BotoCoreError, ClientError
from typing import Optional

S3_KEY_ID: str = os.getenv("S3_KEY_ID", os.getenv("B2_KEY_ID", os.getenv("STORAGE_KEY_ID", ""))).strip()
S3_SECRET_KEY: str = os.getenv("S3_SECRET_KEY", os.getenv("B2_APPLICATION_KEY", os.getenv("STORAGE_SECRET_KEY", ""))).strip()
S3_ENDPOINT_URL: str = os.getenv("S3_ENDPOINT_URL", os.getenv("B2_ENDPOINT_URL", os.getenv("STORAGE_ENDPOINT_URL", ""))).strip()
S3_BUCKET_NAME: str = os.getenv("S3_BUCKET_NAME", os.getenv("B2_BUCKET_NAME", os.getenv("STORAGE_BUCKET_NAME", "docter-files"))).strip()
S3_REGION: str = os.getenv("S3_REGION", "us-east-1").strip()

_s3_client = None

if S3_KEY_ID and S3_SECRET_KEY:
    try:
        kwargs = {
            "aws_access_key_id": S3_KEY_ID,
            "aws_secret_access_key": S3_SECRET_KEY,
            "region_name": S3_REGION,
        }
        if S3_ENDPOINT_URL:
            kwargs["endpoint_url"] = S3_ENDPOINT_URL

        _s3_client = boto3.client("s3", **kwargs)
        print("☁️ Cloud File Storage (S3/B2) initialized successfully!")
    except Exception as e:
        print(f"⚠️ Cloud Storage initialization failed: {e}. Using local disk storage.")
        _s3_client = None


class CloudStorageManager:
    @staticmethod
    def is_enabled() -> bool:
        return _s3_client is not None

    @staticmethod
    def upload_file(local_file_path: str, object_key: str) -> Optional[str]:
        """
        Uploads a local file to S3/B2 bucket.
        Returns the object key or public URL if successful, else None.
        """
        if not _s3_client:
            return None

        try:
            extra_args = {}
            if object_key.endswith(".png"):
                extra_args["ContentType"] = "image/png"
            elif object_key.endswith(".pdf"):
                extra_args["ContentType"] = "application/pdf"
            elif object_key.endswith(".docx"):
                extra_args["ContentType"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

            _s3_client.upload_file(
                local_file_path,
                S3_BUCKET_NAME,
                object_key,
                ExtraArgs=extra_args
            )
            print(f"☁️ Uploaded {object_key} to Cloud Storage bucket '{S3_BUCKET_NAME}'")
            return object_key
        except (BotoCoreError, ClientError) as e:
            print(f"⚠️ Cloud Storage upload failed for {object_key}: {e}")
            return None

    @staticmethod
    def download_file(object_key: str, destination_path: str) -> bool:
        """Downloads an object from S3/B2 to local destination path."""
        if not _s3_client:
            return False

        try:
            os.makedirs(os.path.dirname(destination_path), exist_ok=True)
            _s3_client.download_file(S3_BUCKET_NAME, object_key, destination_path)
            return True
        except (BotoCoreError, ClientError) as e:
            print(f"⚠️ Cloud Storage download failed for {object_key}: {e}")
            return False

    @staticmethod
    def delete_session_files(session_id: str):
        """Deletes all objects under the session_id prefix in the cloud bucket."""
        if not _s3_client:
            return

        try:
            objects = _s3_client.list_objects_v2(Bucket=S3_BUCKET_NAME, Prefix=f"{session_id}/")
            if "Contents" in objects:
                delete_keys = [{"Key": obj["Key"]} for obj in objects["Contents"]]
                _s3_client.delete_objects(Bucket=S3_BUCKET_NAME, Delete={"Objects": delete_keys})
                print(f"☁️ Deleted cloud files for session {session_id}")
        except (BotoCoreError, ClientError) as e:
            print(f"⚠️ Cloud Storage deletion failed for session {session_id}: {e}")
