"""
6-digit Email OTP helper for Signup & Password Reset verification.
Uses SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) when configured,
and logs the OTP to console when SMTP is not configured.
"""
import os
import random
import smtplib
import time
from email.message import EmailMessage
from typing import Dict, Tuple

# (email, purpose) -> (code, expires_at)
_OTP_STORE: Dict[Tuple[str, str], Tuple[str, float]] = {}
OTP_TTL_SECONDS = 600  # 10 minutes


def generate_and_send_otp(email: str, purpose: str = "reset") -> bool:
    code = f"{random.randint(100000, 999999)}"
    _OTP_STORE[(email.lower(), purpose)] = (code, time.time() + OTP_TTL_SECONDS)

    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    if resend_key:
        try:
            import httpx
            from_addr = os.getenv("RESEND_FROM", "DocTer <onboarding@resend.dev>")
            r = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {resend_key}", "Content-Type": "application/json"},
                json={
                    "from": from_addr,
                    "to": [email],
                    "subject": f"DocTer Verification Code: {code}",
                    "text": f"Your DocTer verification code is: {code}\n\nThis code expires in 10 minutes.",
                },
                timeout=10.0,
            )
            return r.status_code in (200, 201)
        except Exception as e:
            print(f"[OTP] Resend failed for {email}: {e}")
            return False

    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_PASS", "").strip()
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    if smtp_user and smtp_pass:
        try:
            msg = EmailMessage()
            msg["Subject"] = f"DocTer Verification Code: {code}"
            msg["From"] = smtp_user
            msg["To"] = email
            msg.set_content(
                f"Your DocTer verification code is: {code}\n\n"
                "This code expires in 10 minutes. If you did not request this, please ignore this email."
            )
            with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            return True
        except Exception as e:
            print(f"[OTP] SMTP send failed for {email}: {e}")
            return False

    print(f"[OTP] Verification code for {email} ({purpose}): {code}")
    return True


def verify_otp(email: str, purpose: str, code: str) -> bool:
    key = (email.lower(), purpose)
    entry = _OTP_STORE.get(key)
    if not entry:
        return False
    stored_code, expires_at = entry
    if time.time() > expires_at:
        _OTP_STORE.pop(key, None)
        return False
    if stored_code != code.strip():
        return False
    _OTP_STORE.pop(key, None)
    return True
