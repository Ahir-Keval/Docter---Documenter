import os
import subprocess
import shutil

def convert_docx_to_pdf(docx_path: str, pdf_path: str) -> bool:
    """
    Converts a .docx document to PDF using headless LibreOffice.
    Returns True if output PDF was created successfully, False otherwise.
    """
    if not os.path.exists(docx_path):
        return False

    out_dir = os.path.dirname(pdf_path) or "."
    
    soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice_bin:
        print("[PDF Exporter] Warning: LibreOffice (soffice) not found in PATH.")
        return False

    try:
        cmd = [
            soffice_bin,
            "--headless",
            "--convert-to", "pdf",
            "--outdir", out_dir,
            docx_path,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        
        expected_pdf = os.path.join(out_dir, os.path.splitext(os.path.basename(docx_path))[0] + ".pdf")
        if os.path.exists(expected_pdf):
            if expected_pdf != pdf_path:
                shutil.move(expected_pdf, pdf_path)
            return True
        return False
    except Exception as e:
        print(f"[PDF Exporter] Conversion error: {e}")
        return False
