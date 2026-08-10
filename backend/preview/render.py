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
    Generates a high-fidelity SVG document preview card matching real DOCX typography,
    heading colors, Table of Contents, and layout when LibreOffice is absent.
    """
    is_formatted = "formatted" in prefix
    target_filename = "formatted.docx" if is_formatted else "original.docx"
    doc_path = os.path.join(session_dir, target_filename)

    if not os.path.exists(doc_path):
        target_filename = "original.docx"
        doc_path = os.path.join(session_dir, target_filename)

    elements_svg = []
    y_cursor = 110

    if os.path.exists(doc_path):
        try:
            from docx import Document
            doc = Document(doc_path)
            
            p_count = 0
            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue

                style_name = (p.style.name or "").lower()
                is_heading1 = "heading 1" in style_name or "title" in style_name
                is_heading2 = "heading 2" in style_name or "heading 3" in style_name
                is_bullet = "list" in style_name or text.startswith("•") or text.startswith("-") or (len(text) > 2 and text[0].isdigit() and text[1] in [".", ")"])
                is_toc = "table of contents" in text.lower() or "toc" in style_name

                escaped_text = html.escape(text)

                if is_formatted:
                    if is_heading1:
                        elements_svg.append(
                            f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="18" font-weight="800" fill="#1E3A8A">{escaped_text[:50]}</text>'
                        )
                        elements_svg.append(
                            f'<line x1="45" y1="{y_cursor+6}" x2="555" y2="{y_cursor+6}" stroke="#1E3A8A" stroke-width="2" stroke-opacity="0.3"/>'
                        )
                        y_cursor += 34
                    elif is_heading2:
                        elements_svg.append(
                            f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="15" font-weight="700" fill="#2563EB">{escaped_text[:60]}</text>'
                        )
                        y_cursor += 26
                    elif is_toc:
                        elements_svg.append(
                            f'<rect x="45" y="{y_cursor-14}" width="510" height="28" fill="#EFF6FF" rx="4" stroke="#BFDBFE" stroke-width="1"/>'
                        )
                        elements_svg.append(
                            f'<text x="60" y="{y_cursor+4}" font-family="Calibri, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">📋 {escaped_text}</text>'
                        )
                        y_cursor += 36
                    elif is_bullet:
                        clean_bullet = escaped_text.lstrip("•- ").strip()
                        elements_svg.append(
                            f'<circle cx="53" cy="{y_cursor-4}" r="3" fill="#2563EB"/>'
                        )
                        elements_svg.append(
                            f'<text x="65" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="12.5" fill="#334155">{clean_bullet[:75]}</text>'
                        )
                        y_cursor += 22
                    else:
                        words = escaped_text.split()
                        line = ""
                        for word in words:
                            if len(line) + len(word) + 1 > 78:
                                elements_svg.append(
                                    f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="12" fill="#475569">{line}</text>'
                                )
                                y_cursor += 18
                                line = word
                                if y_cursor > 700:
                                    break
                            else:
                                line = f"{line} {word}".strip()
                        if line and y_cursor <= 700:
                            elements_svg.append(
                                f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="12" fill="#475569">{line}</text>'
                            )
                            y_cursor += 22
                else:
                    words = escaped_text.split()
                    line = ""
                    for word in words:
                        if len(line) + len(word) + 1 > 75:
                            elements_svg.append(
                                f'<text x="45" y="{y_cursor}" font-family="Times New Roman, serif" font-size="12" fill="#1E293B">{line}</text>'
                            )
                            y_cursor += 18
                            line = word
                            if y_cursor > 700:
                                break
                        else:
                            line = f"{line} {word}".strip()
                    if line and y_cursor <= 700:
                        elements_svg.append(
                            f'<text x="45" y="{y_cursor}" font-family="Times New Roman, serif" font-size="12" fill="#1E293B">{line}</text>'
                        )
                        y_cursor += 20

                p_count += 1
                if y_cursor > 700 or p_count > 25:
                    break

        except Exception as e:
            print(f"Error rendering SVG preview: {e}")

    if not elements_svg:
        elements_svg.append(
            f'<text x="45" y="140" font-family="sans-serif" font-size="14" fill="#64748B">Document preview ready.</text>'
        )

    badge_bg = "#D1FAE5" if is_formatted else "#FEF3C7"
    badge_text_color = "#047857" if is_formatted else "#B45309"
    badge_border = "#10B981" if is_formatted else "#F59E0B"
    badge_label = "✨ AI Formatted (Calibri 11pt • Executive Navy)" if is_formatted else "📜 Original Unformatted Draft"
    header_bar_fill = "#2563eb" if is_formatted else "#475569"

    elements_str = "\n".join(elements_svg)

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
        <rect width="600" height="800" fill="#ffffff" rx="8" ry="8"/>
        <rect x="20" y="20" width="560" height="760" fill="#ffffff" stroke="#e2e8f0" stroke-width="2" rx="6" ry="6"/>
        <rect x="35" y="35" width="530" height="42" fill="{header_bar_fill}" rx="5" ry="5"/>
        <text x="50" y="62" font-family="sans-serif" font-size="14" font-weight="bold" fill="#ffffff">{badge_label}</text>
        <rect x="420" y="45" width="130" height="22" fill="{badge_bg}" stroke="{badge_border}" stroke-width="1" rx="11"/>
        <text x="485" y="60" font-family="sans-serif" font-size="10" font-weight="bold" fill="{badge_text_color}" text-anchor="middle">Page {page}</text>
        
        {elements_str}

        <rect x="35" y="740" width="530" height="25" fill="#f8fafc" rx="4" ry="4"/>
        <text x="50" y="757" font-family="sans-serif" font-size="11" fill="#94a3b8">Docter AI Cloud Studio Preview Engine</text>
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

    if os.path.exists(pdf_path):
        try:
            import fitz
            doc = fitz.open(pdf_path)
            for i, page_obj in enumerate(doc):
                pix = page_obj.get_pixmap(dpi=140)
                img_path = os.path.join(output_dir, f"{prefix}-{i+1}.png")
                pix.save(img_path)
            return True
        except Exception as e:
            print(f"PyMuPDF rendering notice: {e}")

    png_prefix = os.path.join(output_dir, prefix)
    pdftoppm_bin = shutil.which("pdftoppm")
    if pdftoppm_bin and os.path.exists(pdf_path):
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
