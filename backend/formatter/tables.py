import re
from typing import Optional
from docx.document import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn
from backend.parser.models import DocumentModel
from backend.templates.base import TemplateConfig


def _is_layout_table(table) -> bool:
    """
    Returns True if a table is used for document layout (e.g. placing logos,
    header titles, or form field key-values side-by-side) rather than a data table.
    Layout tables MUST remain borderless and unshaded.
    """
    tbl_el = table._tbl
    # 1. Check if table contains any drawing/picture (e.g. logo table)
    if len(tbl_el.xpath('.//w:drawing | .//w:pict | .//w:object')) > 0:
        return True

    # 2. Check if original style is borderless ("Table Normal" or "None")
    style_obj_name = getattr(table.style, "name", None) if table.style else None
    style_name = (style_obj_name or "").lower()
    if "normal" in style_name or "none" in style_name or "plain" in style_name:
        borders = tbl_el.xpath('.//w:tblBorders | .//w:tcBorders')
        if not borders:
            return True

    # 3. Check if table text contains form field key-values ("Enrollment no", "Name of Student", "Date")
    full_text = "".join(cell.text for row in table.rows for cell in row.cells).lower()
    if any(k in full_text for k in ["enrollment", "annexure", "name of student", "date:", "department:"]):
        if not any(k in full_text for k in ["description", "summary", "qty", "amount", "price"]):
            return True

    return False


def apply_tables(doc: Document, document_model: DocumentModel, template: Optional[TemplateConfig] = None):
    """
    Applies a publication-grade, auto-aligned table styling:
    - Template-aware header row shading & bold header text.
    - Prevents table rows from splitting across pages (`w:cantSplit`).
    - Repeats header rows across page breaks (`w:tblHeader`).
    - Alternating subtle zebra row shading (`#F8FAFC`).
    - Numeric & currency cell auto-right-alignment.
    - Uniform cell margins/padding.
    """
    # Determine header background color based on template
    header_bg = "F2F4F7"  # Default soft slate
    header_text_color = None

    if template:
        if "Business" in template.name:
            header_bg = "1E3A8A"  # Dark Navy
            header_text_color = "FFFFFF"
        elif "IEEE" in template.name:
            header_bg = "1E293B"  # Dark Slate
            header_text_color = "FFFFFF"
        elif "APA" in template.name or "MLA" in template.name:
            header_bg = "E2E8F0"  # Subtle grey

    for table in doc.tables:
        if _is_layout_table(table):
            # Keep layout tables borderless, unshaded, and unconstrained
            continue

        try:
            table.style = 'Table Grid'
        except KeyError:
            pass

        # table.autofit = True

        # Prevent rows from breaking across pages
        for row in table.rows:
            trPr = row._tr.get_or_add_trPr()
            if not trPr.xpath('w:cantSplit'):
                trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))

        # Format Header Row (row 0)
        if len(table.rows) > 0:
            header_tr = table.rows[0]._tr.get_or_add_trPr()
            # Ensure row repeats across page breaks
            if not header_tr.xpath('w:tblHeader'):
                header_tr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))

            # Format header cells
            for cell in table.rows[0].cells:
                tcPr = cell._tc.get_or_add_tcPr()
                for existing_shd in tcPr.findall(qn('w:shd')):
                    tcPr.remove(existing_shd)
                # Apply header shading
                shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{header_bg}"/>')
                tcPr.append(shd)

                # Make text bold in header cells & apply color if needed
                for p in cell.paragraphs:
                    for run in p.runs:
                        run.bold = True
                        if header_text_color:
                            run.font.color.rgb = _hex_to_rgb(header_text_color)

        # Apply alternating zebra striping and column alignment for data rows
        for row_idx, row in enumerate(table.rows[1:], start=1):
            is_even_row = (row_idx % 2 == 0)
            row_fill = "F8FAFC" if (is_even_row and header_bg != "E2E8F0") else None

            for col_idx, cell in enumerate(row.cells):
                tcPr = cell._tc.get_or_add_tcPr()
                if row_fill:
                    for existing_shd in tcPr.findall(qn('w:shd')):
                        tcPr.remove(existing_shd)
                    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{row_fill}"/>')
                    tcPr.append(shd)

                # Auto-align numeric content to right, text content to left
                cell_text = cell.text.strip()
                if cell_text and _is_numeric_or_currency(cell_text):
                    for p in cell.paragraphs:
                        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT

        # Set uniform cell padding (top/bottom=120 dxa ~6pt, left/right=180 dxa ~9pt)
        for row in table.rows:
            for cell in row.cells:
                tcPr = cell._tc.get_or_add_tcPr()
                for existing_mar in tcPr.findall(qn('w:tcMar')):
                    tcPr.remove(existing_mar)
                tcMar = parse_xml(
                    f'<w:tcMar {nsdecls("w")}>'
                    f'<w:top w:w="120" w:type="dxa"/>'
                    f'<w:bottom w:w="120" w:type="dxa"/>'
                    f'<w:left w:w="60" w:type="dxa"/>'
                    f'<w:right w:w="60" w:type="dxa"/>'
                    f'</w:tcMar>'
                )
                tcPr.append(tcMar)


def _is_numeric_or_currency(val: str) -> bool:
    """Check if string is a number, currency, or percentage (e.g. $1,234.50 or 98.4%)."""
    cleaned = val.replace("$", "").replace("€", "").replace("£", "").replace(",", "").replace("%", "").strip()
    try:
        float(cleaned)
        return True
    except ValueError:
        return False


def _hex_to_rgb(hex_str: str):
    from docx.shared import RGBColor
    hex_str = hex_str.lstrip("#")
    return RGBColor(int(hex_str[0:2], 16), int(hex_str[2:4], 16), int(hex_str[4:6], 16))
