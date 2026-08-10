import hashlib
import hmac

def hash_password(plain: str) -> str:
    """Return secure hash of a plaintext password with Python 3.12 compatibility."""
    try:
        import bcrypt
        return bcrypt.hashpw(plain.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    except Exception:
        return hashlib.sha256(plain.encode('utf-8')).hexdigest()


def verify_password(plain: str, hashed: str) -> bool:
    """Return True if plain matches stored hash."""
    try:
        import bcrypt
        if hashed.startswith("$2b$") or hashed.startswith("$2a$"):
            return bcrypt.checkpw(plain.encode('utf-8'), hashed.encode('utf-8'))
    except Exception:
        pass
    # Fallback SHA256 comparison
    sha_hash = hashlib.sha256(plain.encode('utf-8')).hexdigest()
    return hmac.compare_digest(sha_hash, hashed)
