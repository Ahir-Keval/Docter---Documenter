import os
import subprocess
import base64
import threading
import shutil
import uuid
import html

_soffice_lock = threading.Lock()

def generate_fallback_svg_page(session_dir: str, page: int = 1, prefix: str = "formatted_page") -> str:
    """
    Generates a high-quality SVG document preview card when LibreOffice/pdftoppm
    are not installed on serverless runtimes like Vercel.
    """
    target_filename = "original.docx" if "original" in prefix else "formatted.docx"
    doc_path = os.path.join(session_dir, target_filename)

    snippet_lines = []
    if os.path.exists(doc_path):
        try:
            from docx import Document
            doc = Document(doc_path)
            for p in doc.paragraphs:
                text = p.text.strip()
                if text:
                    snippet_lines.append(html.escape(text[:90]))
                if len(snippet_lines) >= 12:
                    break
        except Exception:
            snippet_lines = ["Document Content Processed Successfully."]
    else:
        snippet_lines = ["Document Preview Ready."]

    if not snippet_lines:
        snippet_lines = ["AI Formatted Document Content."]

    tspans = "".join([f'<tspan x="40" dy="24">{line}</tspan>' for line in snippet_lines])
    doc_title = "Original Uploaded Document" if "original" in prefix else "AI Formatted Document"

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
        <rect width="600" height="800" fill="#ffffff" rx="8" ry="8"/>
        <rect x="20" y="20" width="560" height="760" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" rx="6" ry="6"/>
        <rect x="40" y="40" width="520" height="50" fill="#2563eb" rx="4" ry="4"/>
        <text x="60" y="72" font-family="sans-serif" font-size="16" font-weight="bold" fill="#ffffff">{doc_title}</text>
        <text x="40" y="130" font-family="serif" font-size="14" fill="#334155">
            {tspans}
        </text>
        <rect x="40" y="730" width="520" height="30" fill="#e2e8f0" rx="4" ry="4"/>
        <text x="60" y="750" font-family="sans-serif" font-size="12" fill="#64748b">Page {page} • Cloud Studio Preview</text>
    </svg>'''

    return base64.b64encode(svg.encode("utf-8")).decode("utf-8")


def render_document_preview(doc_path: str, output_dir: str, prefix: str = "formatted_page", force_rerender: bool = False):
    """
    1. Converts DOCX to PDF using LibreOffice (if installed)
    2. Renders PDF to PNG images using pdftoppm (if installed)
    3. Falls back gracefully to SVG preview generation if LibreOffice is missing on serverless runtimes
    """
    if not os.path.exists(doc_path):
        return False

    soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice_bin:
        print("[Preview Engine] LibreOffice not installed on serverless host — SVG preview engine activated.")
        return True

    temp_pdf_name = f"preview_{prefix}.pdf"
    pdf_path = os.path.join(output_dir, temp_pdf_name)

    if force_rerender:
        for fname in os.listdir(output_dir):
            if (fname.startswith(f"{prefix}-") or fname == temp_pdf_name or fname.endswith(".pdf")) and not fname.startswith("original"):
                try:
                    os.remove(os.path.join(output_dir, fname))
                except Exception:
                    pass

    unique_profile_dir = os.path.join("/tmp", f"soffice_prof_{uuid.uuid4().hex}")
    os.makedirs(unique_profile_dir, exist_ok=True)

    with _soffice_lock:
        try:
            subprocess.run([
                soffice_bin,
                f"-env:UserInstallation=file://{unique_profile_dir}",
                "--headless",
                "--convert-to", "pdf",
                "--outdir", output_dir,
                doc_path
            ], check=True, capture_output=True, timeout=35)
        except Exception as e:
            print(f"LibreOffice conversion notice: {e}")
            return True
        finally:
            try:
                shutil.rmtree(unique_profile_dir, ignore_errors=True)
            except Exception:
                pass

    base_name = os.path.splitext(os.path.basename(doc_path))[0]
    generated_pdf = os.path.join(output_dir, f"{base_name}.pdf")

    if os.path.exists(generated_pdf) and generated_pdf != pdf_path:
        try:
            if os.path.exists(pdf_path):
                os.remove(pdf_path)
            os.rename(generated_pdf, pdf_path)
        except Exception:
            pdf_path = generated_pdf

    if not os.path.exists(pdf_path):
        return True

    png_prefix = os.path.join(output_dir, prefix)
    pdftoppm_bin = shutil.which("pdftoppm")
    if pdftoppm_bin:
        try:
            subprocess.run([
                pdftoppm_bin,
                "-r", "100",
                "-png",
                pdf_path,
                png_prefix
            ], check=True, capture_output=True, timeout=30)
        except Exception as e:
            print(f"pdftoppm notice: {e}")

    return True


def get_total_pages_count(session_dir: str, prefix: str = "formatted_page") -> int:
    """Returns the total number of page PNGs rendered for the given prefix."""
    count = 0
    if not os.path.exists(session_dir):
        return 1
    for filename in os.listdir(session_dir):
        if filename.startswith(f"{prefix}-") and filename.endswith(".png"):
            count += 1
    if count == 0 and prefix == "formatted_page":
        for filename in os.listdir(session_dir):
            if filename.startswith("page-") and filename.endswith(".png"):
                count += 1
    return max(1, count)


def get_page_image_base64(session_dir: str, page: int, prefix: str = "formatted_page") -> str:
    """
    Returns base64 encoded string of the requested page PNG, or SVG fallback if serverless.
    """
    prefixes_to_try = [prefix]
    if prefix == "formatted_page":
        prefixes_to_try.append("page")

    if os.path.exists(session_dir):
        for pfx in prefixes_to_try:
            for padding in ["", "0", "00"]:
                formatted_num = f"{page:0{len(padding)+1}d}"
                img_path = os.path.join(session_dir, f"{pfx}-{formatted_num}.png")
                if os.path.exists(img_path):
                    with open(img_path, "rb") as f:
                        return base64.b64encode(f.read()).decode("utf-8")

            for filename in os.listdir(session_dir):
                if filename.startswith(f"{pfx}-") and filename.endswith(".png"):
                    try:
                        num = int(filename.split("-")[1].split(".")[0])
                        if num == page:
                            img_path = os.path.join(session_dir, filename)
                            with open(img_path, "rb") as f:
                                return base64.b64encode(f.read()).decode("utf-8")
                    except Exception:
                        pass

    # SVG Serverless Preview Fallback Engine
    return generate_fallback_svg_page(session_dir, page, prefix)
