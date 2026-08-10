"""
Supabase Client Initializer.
Reads SUPABASE_URL and SUPABASE_KEY (or SUPABASE_SERVICE_ROLE_KEY) from environment variables.
If credentials are not present, returns None (allowing local SQLite fallback).
"""
import os
from typing import Optional
from supabase import create_client, Client

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", os.getenv("SUPABASE_SERVICE_KEY", "")).strip()

_supabase_client: Optional[Client] = None

if SUPABASE_URL and SUPABASE_KEY:
    try:
        _supabase_client = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("⚡ Connected to Supabase Cloud Database & Storage!")
    except Exception as e:
        print(f"⚠️ Failed to connect to Supabase: {e}. Falling back to local database.")
        _supabase_client = None

def get_supabase_client() -> Optional[Client]:
    """Return initialized Supabase client or None if credentials missing."""
    return _supabase_client
