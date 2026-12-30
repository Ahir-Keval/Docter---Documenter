"""
Accurate Page Count Verification for Resume Formatting.
Uses LibreOffice headless conversion to PDF + PyMuPDF (fitz) or pdfinfo/pdftoppm.
"""
import os
import shutil
import subprocess
import tempfile
from typing import Tuple


def is_libreoffice_available() -> bool:
    return shutil.which("libreoffice") is not None or shutil.which("soffice") is not None


def verify_page_count(docx_path: str, timeout_seconds: int = 30) -> Tuple[int, bool, str]:
    """
    Convert DOCX to PDF internally using LibreOffice headless and count exact pages.
    Returns (page_count, verified, method).
    If LibreOffice is unavailable, returns (1, False, "unavailable").
    """
    soffice = shutil.which("libreoffice") or shutil.which("soffice")
    if not soffice or not os.path.exists(docx_path):
        return 1, False, "unavailable"

    with tempfile.TemporaryDirectory(prefix="resume_page_check_") as tmpdir:
        try:
            cmd = [
                soffice,
                "--headless",
                "--norestore",
                "--convert-to",
                "pdf",
                "--outdir",
                tmpdir,
                docx_path,
            ]
            subprocess.run(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=timeout_seconds,
                check=False,
            )

            base = os.path.splitext(os.path.basename(docx_path))[0]
            pdf_path = os.path.join(tmpdir, f"{base}.pdf")
            if not os.path.exists(pdf_path):
                # Find any pdf generated in tmpdir
                pdfs = [f for f in os.listdir(tmpdir) if f.endswith(".pdf")]
                if not pdfs:
                    return 1, False, "conversion_failed"
                pdf_path = os.path.join(tmpdir, pdfs[0])

            # Count pages using PyMuPDF (fitz)
            try:
                import fitz
                with fitz.open(pdf_path) as pdf_doc:
                    return len(pdf_doc), True, "libreoffice_pymupdf"
            except ImportError:
                pass

            # Fallback to pdfinfo
            if shutil.which("pdfinfo"):
                res = subprocess.run(
                    ["pdfinfo", pdf_path],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    timeout=10,
                )
                for line in res.stdout.splitlines():
                    if line.startswith("Pages:"):
                        return int(line.split(":", 1)[1].strip()), True, "libreoffice_pdfinfo"

            return 1, False, "no_pdf_counter"
        except Exception:
            return 1, False, "error"
