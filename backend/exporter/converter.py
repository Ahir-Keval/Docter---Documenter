import os
import subprocess
import shutil

def convert_docx_to_pdf(docx_path: str, pdf_path: str) -> bool:
    """
    Converts a .docx document to PDF.
    Tries LibreOffice first (if installed with tight timeout).
    Falls back to instant high-performance ReportLab / PyMuPDF generator if LibreOffice is missing or times out.
    """
    if not os.path.exists(docx_path):
        return False

    out_dir = os.path.dirname(pdf_path) or "."
    soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")

    if soffice_bin:
        try:
            cmd = [
                soffice_bin,
                "--headless",
                "--convert-to", "pdf",
                "--outdir", out_dir,
                docx_path,
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=4)
            expected_pdf = os.path.join(out_dir, os.path.splitext(os.path.basename(docx_path))[0] + ".pdf")
            if os.path.exists(expected_pdf):
                if expected_pdf != pdf_path:
                    shutil.move(expected_pdf, pdf_path)
                return True
        except Exception as e:
            print(f"[PDF Exporter] LibreOffice notice: {e}. Switching to instant python PDF generator.")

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

        for p in doc.paragraphs:
            text = p.text.strip()
            if not text:
                continue

            style_name = (p.style.name or "").lower()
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
