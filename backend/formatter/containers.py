import re
from docx.document import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from docx.enum.text import WD_ALIGN_PARAGRAPH
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph

CALLOUT_PREFIXES = ("note:", "warning:", "important:", "tip:", "caution:", "notice:", "key takeaway:")
QUOTE_PREFIXES = (">", "quote:", '"', '“')
REF_PATTERN = re.compile(r'^(\[\d+\]|\d+\.\s+[A-Z][a-z]+,\s+[A-Z])')


def apply_containers(doc: Document, document_model: DocumentModel):
    """
    Applies publication-quality container formatting for:
    - Callout / Alert Boxes (Note, Warning, Tip) with left accent border and shaded fill.
    - Blockquotes with double indents and left accent bar.
    - Bibliographies & References with standard hanging indents.
    """
    role_map: dict[str, str] = {}
    for el in document_model.elements:
        key = el.text.strip()[:120]
        if key and key not in role_map:
            role_map[key] = el.role or "body_paragraph"

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue

        text = block.text.strip()
        if not text:
            continue

        key = text[:120]
        role = role_map.get(key, "body_paragraph")
        text_lower = text.lower()

        # 1. Callout / Alert Boxes
        if role == "callout" or any(text_lower.startswith(prefix) for prefix in CALLOUT_PREFIXES):
            _format_callout_box(block, text_lower)
            continue

        # 2. Blockquotes
        if role == "quote" or any(text.startswith(prefix) for prefix in QUOTE_PREFIXES):
            _format_blockquote(block)
            continue

        # 3. References / Bibliography (Hanging Indents)
        if (role == "reference" or REF_PATTERN.match(text)) and len(text) > 45:
            if not any(k in text_lower for k in ["annexure", "enrollment", "student", "department", "date:"]):
                _format_hanging_indent(block)
                continue


def _format_callout_box(paragraph: Paragraph, text_lower: str):
    """Formats a paragraph as a stylish callout box with a shaded background and left accent bar."""
    is_warning = any(w in text_lower for w in ("warning:", "caution:", "important:"))
    fill_color = "FFFBEB" if is_warning else "EFF6FF"       # Soft Amber vs Soft Blue
    border_color = "D97706" if is_warning else "2563EB"     # Amber accent vs Blue accent

    pPr = paragraph._p.get_or_add_pPr()

    # Shading background fill
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_color}"/>')
    pPr.append(shd)

    # Left accent border (36 = ~4.5pt width)
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:left w:val="single" w:sz="36" w:space="12" w:color="{border_color}"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)

    # Spacing and Indentation
    paragraph.paragraph_format.left_indent = Inches(0.25)
    paragraph.paragraph_format.right_indent = Inches(0.25)
    paragraph.paragraph_format.space_before = Pt(8)
    paragraph.paragraph_format.space_after = Pt(8)

    # Make the prefix label bold if present
    for prefix in CALLOUT_PREFIXES:
        if text_lower.startswith(prefix):
            _make_prefix_bold(paragraph, prefix)
            break


def _format_blockquote(paragraph: Paragraph):
    """Formats paragraph as a styled blockquote with left accent border and italic text."""
    pPr = paragraph._p.get_or_add_pPr()

    # Soft grey left accent bar (#94A3B8)
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:left w:val="single" w:sz="24" w:space="12" w:color="94A3B8"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)

    paragraph.paragraph_format.left_indent = Inches(0.5)
    paragraph.paragraph_format.right_indent = Inches(0.5)
    paragraph.paragraph_format.space_before = Pt(6)
    paragraph.paragraph_format.space_after = Pt(6)

    for run in paragraph.runs:
        run.italic = True


def _format_hanging_indent(paragraph: Paragraph):
    """Applies standard hanging indent (0.5-inch left indent, -0.5-inch first-line indent)."""
    paragraph.paragraph_format.left_indent = Inches(0.5)
    paragraph.paragraph_format.first_line_indent = Inches(-0.5)
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(4)


def _make_prefix_bold(paragraph: Paragraph, prefix_lower: str):
    """Ensures the callout prefix label (e.g. 'Note:') is bolded."""
    if not paragraph.runs:
        return
    first_run = paragraph.runs[0]
    if first_run.text.lower().startswith(prefix_lower):
        first_run.bold = True
