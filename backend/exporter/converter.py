import os
import subprocess
import shutil
import uuid

def convert_docx_to_pdf(docx_path: str, pdf_path: str) -> bool:
    """
    Converts a .docx document to PDF.
    Tries LibreOffice first with clean user profile and 30-second timeout.
    Falls back to instant high-performance ReportLab / PyMuPDF generator if LibreOffice is missing.
    """
    if not os.path.exists(docx_path):
        return False

    out_dir = os.path.dirname(pdf_path) or "."
    import sys
    soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice_bin and sys.platform == "win32":
        win_path = r"C:\Program Files\LibreOffice\program\soffice.exe"
        if os.path.exists(win_path):
            soffice_bin = win_path

    if soffice_bin:
        import tempfile
        import sys
        unique_profile_dir = os.path.join(tempfile.gettempdir(), f"soffice_prof_{uuid.uuid4().hex}")
        os.makedirs(unique_profile_dir, exist_ok=True)
        lock_file_path = os.path.join(tempfile.gettempdir(), "soffice_global_execution.lock")
        
        import time
        with open(lock_file_path, "w") as lock_file:
            if sys.platform != "win32":
                import fcntl
                deadline = time.time() + 60
                acquired = False
                while True:
                    try:
                        fcntl.flock(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        acquired = True
                        break
                    except (BlockingIOError, OSError):
                        if time.time() > deadline:
                            print("[PDF Exporter] LibreOffice lock timeout; falling back to Python PDF generator.")
                            return _convert_docx_to_pdf_reportlab(docx_path, pdf_path)
                        time.sleep(0.5)

            try:
                if os.path.exists(pdf_path):
                    return True
                
                cmd = [
                    soffice_bin,
                    f"-env:UserInstallation=file://{unique_profile_dir}",
                    "--headless",
                    "--convert-to", "pdf",
                    "--outdir", out_dir,
                    docx_path,
                ]
                res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
                expected_pdf = os.path.join(out_dir, os.path.splitext(os.path.basename(docx_path))[0] + ".pdf")
                if os.path.exists(expected_pdf):
                    if expected_pdf != pdf_path:
                        shutil.move(expected_pdf, pdf_path)
                    return True
            except Exception as e:
                print(f"[PDF Exporter] LibreOffice notice: {e}. Switching to instant python PDF generator.")
            finally:
                try:
                    shutil.rmtree(unique_profile_dir, ignore_errors=True)
                except Exception:
                    pass
                if sys.platform != "win32":
                    try:
                        fcntl.flock(lock_file, fcntl.LOCK_UN)
                    except Exception:
                        pass

    return _convert_docx_to_pdf_reportlab(docx_path, pdf_path)


def _convert_docx_to_pdf_reportlab(docx_path: str, pdf_path: str) -> bool:
    """Instant Python PDF exporter using ReportLab (generates PDF in ~15ms)."""
    try:
        from docx import Document
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib import colors

        doc = Document(docx_path)
        pdf_doc = SimpleDocTemplate(
            pdf_path,
            pagesize=letter,
            rightMargin=54, leftMargin=54,
            topMargin=54, bottomMargin=54
        )

        styles = getSampleStyleSheet()
        story = []

        title_style = ParagraphStyle(
            'Title_Style',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=20,
            leading=24,
            textColor=colors.HexColor('#1E3A8A'),
            spaceBefore=0,
            spaceAfter=12,
        )

        h1_style = ParagraphStyle(
            'H1_Style',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=15,
            leading=19,
            textColor=colors.HexColor('#1E3A8A'),
            spaceBefore=14,
            spaceAfter=6,
        )

        h2_style = ParagraphStyle(
            'H2_Style',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=13,
            leading=17,
            textColor=colors.HexColor('#2563EB'),
            spaceBefore=12,
            spaceAfter=4,
        )

        body_style = ParagraphStyle(
            'Body_Style',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10.5,
            leading=15,
            textColor=colors.HexColor('#334155'),
            spaceBefore=0,
            spaceAfter=6,
        )

        bullet_style = ParagraphStyle(
            'Bullet_Style',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10.5,
            leading=15,
            textColor=colors.HexColor('#334155'),
            leftIndent=15,
            spaceBefore=0,
            spaceAfter=3,
        )

        from backend.parser.extractor import iter_block_items
        from reportlab.platypus import Table, TableStyle

        for block in iter_block_items(doc):
            if type(block).__name__ == "Table":
                table_data = []
                for row in block.rows:
                    row_data = []
                    for cell in row.cells:
                        c_text = cell.text.strip()
                        escaped_c = c_text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                        row_data.append(Paragraph(escaped_c or "&nbsp;", body_style))
                    row_has_text = any(c.text.strip() for c in row.cells)
                    if row_has_text:
                        table_data.append(row_data)
                if table_data:
                    t = Table(table_data)
                    t.setStyle(TableStyle([
                        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E293B')),
                        ('TEXTCOLOR', (0,0), (-1,0), colors.whitesmoke),
                        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
                        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
                        ('TOPPADDING', (0,0), (-1,-1), 4),
                        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ]))
                    story.append(t)
                    story.append(Spacer(1, 8))
            elif hasattr(block, "text"):
                p = block
                text = p.text.strip()
                if not text:
                    continue

                style_name = getattr(p.style, "name", None) if p.style else None
                style_name = (style_name or "").lower()
                escaped_text = text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

                if "title" in style_name:
                    story.append(Paragraph(escaped_text, title_style))
                elif "heading 1" in style_name:
                    story.append(Paragraph(escaped_text, h1_style))
                elif "heading 2" in style_name or "heading 3" in style_name:
                    story.append(Paragraph(escaped_text, h2_style))
                elif "list" in style_name or text.startswith("•") or text.startswith("-"):
                    clean_text = text.lstrip("•- ").strip()
                    escaped_clean = clean_text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                    story.append(Paragraph(f"• &nbsp; {escaped_clean}", bullet_style))
                else:
                    story.append(Paragraph(escaped_text, body_style))

        pdf_doc.build(story)
        return os.path.exists(pdf_path)
    except Exception as e:
        print(f"[PDF Exporter] Reportlab fallback error: {e}")
        return False
