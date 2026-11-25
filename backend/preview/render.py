import os
import subprocess
import base64
import threading
import shutil
import uuid
import html
import math
import re

import time
from collections import OrderedDict

class BoundedLRUCache:
    def __init__(self, max_items=200, max_bytes=15*1024*1024, ttl_seconds=1800):
        self.cache = OrderedDict()
        self.max_items = max_items
        self.max_bytes = max_bytes
        self.ttl_seconds = ttl_seconds
        self.current_bytes = 0
        self.lock = threading.Lock()

    def get(self, key):
        with self.lock:
            if key in self.cache:
                value, timestamp, size = self.cache[key]
                if time.time() - timestamp > self.ttl_seconds:
                    self._evict(key)
                    return None
                self.cache.move_to_end(key)
                return value
            return None

    def put(self, key, value):
        with self.lock:
            if key in self.cache:
                self._evict(key)
            
            size = len(value.encode('utf-8'))
            while self.cache and (len(self.cache) >= self.max_items or self.current_bytes + size > self.max_bytes):
                self._evict(next(iter(self.cache)))
            
            self.cache[key] = (value, time.time(), size)
            self.current_bytes += size

    def _evict(self, key):
        if key in self.cache:
            _, _, size = self.cache.pop(key)
            self.current_bytes -= size

    def pop_prefix(self, prefix):
        with self.lock:
            keys_to_delete = [k for k in self.cache.keys() if k.startswith(prefix)]
            for k in keys_to_delete:
                self._evict(k)

_soffice_lock = threading.Lock()
BULLET_PREFIX_RE = re.compile(r'^\s*([•\-\*o\u2022\u2023\u25cf\u25cb\u25a0\u2013\u2014]|\(\d+\)|\d+[\.\)])\s*')
_svg_cache = BoundedLRUCache(max_items=50, max_bytes=5*1024*1024, ttl_seconds=900)

def generate_fallback_svg_page(session_dir: str, page: int = 1, prefix: str = "formatted_page") -> str:
    """
    Generates an authentic, clean paper page SVG preview with true multi-page pagination,
    proper bullet indents, dynamic colors, and zero artificial header/footer banners.
    """
    cache_key = f"{session_dir}:{prefix}:{page}"
    cached_val = _svg_cache.get(cache_key)
    if cached_val is not None:
        return cached_val

    is_formatted = "formatted" in prefix
    target_filename = "formatted.docx" if is_formatted else "original.docx"
    doc_path = os.path.join(session_dir, target_filename)

    if not os.path.exists(doc_path):
        target_filename = "original.docx"
        doc_path = os.path.join(session_dir, target_filename)

    accent_color = "#111827"
    font_family = "Calibri, sans-serif"

    options_path = os.path.join(session_dir, "custom_options.json")
    if os.path.exists(options_path):
        try:
            import json
            with open(options_path, "r") as f:
                opts = json.load(f)
                if opts.get("accent_color"):
                    accent_color = opts["accent_color"]
                if opts.get("font_family"):
                    font_family = f"{opts['font_family']}, sans-serif"
        except Exception:
            pass

    lines_to_render = []

    if os.path.exists(doc_path):
        try:
            from backend.parser.extractor import iter_block_items
            from backend.formatter.tables import _is_layout_table
            from docx import Document

            doc = Document(doc_path)
            for block in iter_block_items(doc):
                if type(block).__name__ == "Table":
                    if _is_layout_table(block):
                        # Layout table (logos & header titles) -> render cell paragraphs cleanly
                        for row in block.rows:
                            for cell in row.cells:
                                for p in cell.paragraphs:
                                    text = p.text.strip()
                                    if not text:
                                        continue
                                    escaped = html.escape(text)
                                    is_title = any(k in text.lower() for k in ["university", "institute", "college", "established", "report", "statement"])
                                    lines_to_render.append({
                                        "type": "h1" if is_title else "p",
                                        "text": escaped,
                                        "color": accent_color if is_title else "#334155",
                                        "font": font_family,
                                        "height": 28 if is_title else 20
                                    })
                    else:
                        # Data table -> render table rows
                        for row in block.rows:
                            row_cells_text = [html.escape(c.text.strip()[:40]) for c in row.cells if c.text.strip()]
                            if row_cells_text:
                                table_line = " | ".join(row_cells_text)
                                lines_to_render.append({
                                    "type": "table_row",
                                    "text": table_line,
                                    "height": 22
                                })
                elif hasattr(block, "text"):
                    p = block
                    text = p.text.strip()
                    if not text:
                        continue

                    style_name = (p.style.name or "").lower()
                    is_heading1 = "heading 1" in style_name or "title" in style_name
                    is_heading2 = "heading 2" in style_name or "heading 3" in style_name
                    is_bullet = "list" in style_name or bool(BULLET_PREFIX_RE.match(text))
                    is_toc = "table of contents" in text.lower() or "toc" in style_name

                    escaped = html.escape(text)

                    if is_formatted:
                        if is_heading1:
                            lines_to_render.append({
                                "type": "h1",
                                "text": escaped,
                                "color": accent_color,
                                "font": font_family,
                                "height": 32
                            })
                        elif is_heading2:
                            lines_to_render.append({
                                "type": "h2",
                                "text": escaped,
                                "color": accent_color,
                                "font": font_family,
                                "height": 26
                            })
                        elif is_toc:
                            lines_to_render.append({
                                "type": "toc",
                                "text": escaped,
                                "height": 32
                            })
                        elif is_bullet:
                            clean_bullet = BULLET_PREFIX_RE.sub('', escaped).strip()
                            words = clean_bullet.split()
                            line = ""
                            bullet_lines = []
                            for word in words:
                                if len(line) + len(word) + 1 > 70:
                                    bullet_lines.append(line)
                                    line = word
                                else:
                                    line = f"{line} {word}".strip()
                            if line:
                                bullet_lines.append(line)

                            for idx, bline in enumerate(bullet_lines):
                                lines_to_render.append({
                                    "type": "bullet",
                                    "text": bline,
                                    "is_first": (idx == 0),
                                    "height": 20
                                })
                        else:
                            words = escaped.split()
                            line = ""
                            for word in words:
                                if len(line) + len(word) + 1 > 76:
                                    lines_to_render.append({
                                        "type": "p",
                                        "text": line,
                                        "height": 19
                                    })
                                    line = word
                                else:
                                    line = f"{line} {word}".strip()
                            if line:
                                lines_to_render.append({
                                    "type": "p",
                                    "text": line,
                                    "height": 21
                                })
                    else:
                        words = escaped.split()
                        line = ""
                        for word in words:
                            if len(line) + len(word) + 1 > 74:
                                lines_to_render.append({
                                    "type": "original_p",
                                    "text": line,
                                    "height": 18
                                })
                                line = word
                            else:
                                line = f"{line} {word}".strip()
                        if line:
                            lines_to_render.append({
                                "type": "original_p",
                                "text": line,
                                "height": 20
                            })

        except Exception as e:
            print(f"Error reading docx for SVG: {e}")

    # Dynamic vertical height slicing for 100% page budget alignment with Word layout
    page_budget = 560  # Spacious printable height budget
    pages = []
    current_page = []
    current_h = 0

    for item in lines_to_render:
        itype = item.get("type")
        h = item.get("height", 20)
        margin_top = 16 if itype == "h1" else (12 if itype == "h2" else 0)
        margin_bottom = 6 if itype in ("h1", "h2") else (3 if itype == "bullet" else 6)
        item_total = h + margin_top + margin_bottom

        if current_page and (current_h + item_total > page_budget):
            pages.append(current_page)
            current_page = [item]
            current_h = item_total
        else:
            current_page.append(item)
            current_h += item_total

    if current_page:
        pages.append(current_page)

    page_lines = pages[page - 1] if (1 <= page <= len(pages)) else []

    elements_svg = []
    y_cursor = 55

    for item in page_lines:
        itype = item.get("type")
        text = item.get("text", "")
        h = item.get("height", 20)

        if itype == "h1":
            y_cursor += 10
            elements_svg.append(
                f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="18" font-weight="800" fill="{item.get("color", "#1E3A8A")}">{text}</text>'
            )
            elements_svg.append(
                f'<line x1="45" y1="{y_cursor+6}" x2="555" y2="{y_cursor+6}" stroke="{item.get("color", "#1E3A8A")}" stroke-width="2" stroke-opacity="0.3"/>'
            )
            y_cursor += h + 4
        elif itype == "h2":
            y_cursor += 8
            elements_svg.append(
                f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="15" font-weight="700" fill="{item.get("color", "#2563EB")}">{text}</text>'
            )
            y_cursor += h + 4
        elif itype == "toc":
            elements_svg.append(
                f'<rect x="45" y="{y_cursor-14}" width="510" height="28" fill="#EFF6FF" rx="4" stroke="#BFDBFE" stroke-width="1"/>'
            )
            elements_svg.append(
                f'<text x="60" y="{y_cursor+4}" font-family="Calibri, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">📋 {text}</text>'
            )
            y_cursor += h + 4
        elif itype == "bullet":
            if item.get("is_first"):
                elements_svg.append(
                    f'<circle cx="50" cy="{y_cursor-4}" r="3" fill="#2563EB"/>'
                )
            elements_svg.append(
                f'<text x="65" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="12.5" fill="#334155">{text}</text>'
            )
            y_cursor += h + 2
        elif itype == "table_row":
            elements_svg.append(
                f'<rect x="45" y="{y_cursor-14}" width="510" height="24" fill="#F8FAFC" rx="3" stroke="#CBD5E1" stroke-width="0.75"/>'
            )
            elements_svg.append(
                f'<text x="55" y="{y_cursor+2}" font-family="Calibri, sans-serif" font-size="11" font-weight="600" fill="#334155">{text}</text>'
            )
            y_cursor += h + 4
        elif itype == "p":
            elements_svg.append(
                f'<text x="45" y="{y_cursor}" font-family="Calibri, sans-serif" font-size="12" fill="#475569">{text}</text>'
            )
            y_cursor += h + 4
        elif itype == "original_p":
            elements_svg.append(
                f'<text x="45" y="{y_cursor}" font-family="Times New Roman, serif" font-size="12" fill="#1E293B">{text}</text>'
            )
            y_cursor += h + 4

    if not elements_svg:
        elements_svg.append(
            f'<text x="45" y="100" font-family="sans-serif" font-size="14" fill="#94A3B8">Page {page} preview ready.</text>'
        )

    elements_str = "\n".join(elements_svg)

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
        <rect width="600" height="800" fill="#ffffff" rx="4" ry="4"/>
        <rect x="15" y="15" width="570" height="770" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" rx="3" ry="3"/>
        
        {elements_str}
    </svg>'''

    res_b64 = base64.b64encode(svg.encode("utf-8")).decode("utf-8")
    _svg_cache.put(cache_key, res_b64)
    return res_b64


def render_document_preview(doc_path: str, output_dir: str, prefix: str = "formatted_page", force_rerender: bool = False):
    """
    1. Converts DOCX to PDF using LibreOffice (if installed)
    2. Renders PDF to PNG images using PyMuPDF (fitz) or pdftoppm (if installed)
    3. Falls back gracefully to authentic paper SVG preview generation if LibreOffice is missing
    """
    if not os.path.exists(doc_path):
        return False

    import sys
    soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice_bin and sys.platform == "win32":
        win_path = r"C:\Program Files\LibreOffice\program\soffice.exe"
        if os.path.exists(win_path):
            soffice_bin = win_path
    if not soffice_bin:
        print("[Preview Engine] LibreOffice not installed on serverless host — clean SVG preview engine activated.")
        return True

    temp_pdf_name = f"preview_{prefix}.pdf"
    pdf_path = os.path.join(output_dir, temp_pdf_name)

    if force_rerender:
        _svg_cache.pop_prefix(f"{output_dir}:")
        for fname in os.listdir(output_dir):
            if (fname.startswith(f"{prefix}-") or fname == temp_pdf_name or fname.endswith(".pdf")) and not fname.startswith("original"):
                try:
                    os.remove(os.path.join(output_dir, fname))
                except Exception:
                    pass

    import tempfile
    unique_profile_dir = os.path.join(tempfile.gettempdir(), f"soffice_prof_{uuid.uuid4().hex}")
    os.makedirs(unique_profile_dir, exist_ok=True)

    lock_file_path = os.path.join(tempfile.gettempdir(), "soffice_global_execution.lock")
    import sys
    import time
    
    lock_acquired = _soffice_lock.acquire(timeout=15.0)
    if not lock_acquired:
        print("[Preview Engine] LibreOffice rendering queue full (thread limit), falling back to SVG.")
        return True
    
    try:
        with open(lock_file_path, "w") as lock_file:
            global_lock_acquired = True
            if sys.platform != "win32":
                import fcntl
                start_wait = time.time()
                global_lock_acquired = False
                while time.time() - start_wait < 15.0:
                    try:
                        fcntl.flock(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        global_lock_acquired = True
                        break
                    except (IOError, BlockingIOError):
                        time.sleep(0.5)
            
            if not global_lock_acquired:
                print("[Preview Engine] LibreOffice rendering queue full (process limit), falling back to SVG.")
                return True
                
            try:
                # Re-check if another worker already generated the preview while we were waiting for the lock
                if not force_rerender:
                    has_pngs = any(f.startswith(f"{prefix}-") and f.endswith(".png") for f in os.listdir(output_dir))
                    if has_pngs:
                        return True
                        
                try:
                    subprocess.run([
                        soffice_bin,
                        f"-env:UserInstallation=file://{unique_profile_dir}",
                        "--headless",
                        "--convert-to", "pdf",
                        "--outdir", output_dir,
                        doc_path
                    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=45)
                except Exception as e:
                    print(f"LibreOffice conversion notice: {e}")
                    return True
                finally:
                    try:
                        shutil.rmtree(unique_profile_dir, ignore_errors=True)
                    except Exception:
                        pass
            finally:
                if sys.platform != "win32" and global_lock_acquired:
                    import fcntl
                    fcntl.flock(lock_file, fcntl.LOCK_UN)
    finally:
        _soffice_lock.release()
        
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
            try:
                import pymupdf as fitz
            except ImportError:
                import pymupdf as fitz

            doc = fitz.open(pdf_path)
            for i, page_obj in enumerate(doc):
                pix = page_obj.get_pixmap(dpi=150)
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
                "-r", "150",
                "-png",
                pdf_path,
                png_prefix
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=45)
        except Exception as e:
            print(f"pdftoppm notice: {e}")

    return True


def get_total_pages_count(session_dir: str, prefix: str = "formatted_page") -> int:
    """Returns the total number of page PNGs or SVG fallback pages."""
    count = 0
    if os.path.exists(session_dir):
        for filename in os.listdir(session_dir):
            if filename.startswith(f"{prefix}-") and filename.endswith(".png"):
                count += 1
        if count == 0 and prefix == "formatted_page":
            for filename in os.listdir(session_dir):
                if filename.startswith("page-") and filename.endswith(".png"):
                    count += 1
    if count > 0:
        return count

    target_filename = "formatted.docx" if "formatted" in prefix else "original.docx"
    doc_path = os.path.join(session_dir, target_filename)
    if not os.path.exists(doc_path):
        doc_path = os.path.join(session_dir, "original.docx")

    cache_file = os.path.join(session_dir, f"{prefix}_page_count.txt")
    if os.path.exists(cache_file):
        try:
            with open(cache_file, "r") as f:
                return int(f.read().strip())
        except Exception:
            pass

    if os.path.exists(doc_path):
        try:
            from docx import Document
            doc = Document(doc_path)
            total_h = 0
            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue
                style_name = (getattr(p.style, "name", "") or "").lower()
                is_h1 = "heading 1" in style_name or "title" in style_name
                is_h2 = "heading 2" in style_name or "heading 3" in style_name
                lines_count = max(1, math.ceil(len(text) / 75))
                h = lines_count * (26 if is_h1 else (22 if is_h2 else 19))
                margin_top = 16 if is_h1 else (12 if is_h2 else 0)
                margin_bottom = 6 if (is_h1 or is_h2) else 6
                total_h += h + margin_top + margin_bottom

            page_budget = 560
            result = max(1, math.ceil(total_h / page_budget))
            try:
                with open(cache_file, "w") as f:
                    f.write(str(result))
            except Exception:
                pass
            return result
        except Exception:
            pass

    return 1


def get_page_image_base64(session_dir: str, page: int, prefix: str = "formatted_page") -> str:
    """
    Returns base64 encoded string of the requested page PNG, or authentic paper SVG fallback.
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

    return generate_fallback_svg_page(session_dir, page, prefix)
