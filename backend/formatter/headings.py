from docx.document import Document
from docx.shared import Inches, Pt
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph


def apply_headings(doc: Document, document_model: DocumentModel):
    """
    Applies the correct Word built-in styles to paragraphs based on their classified role.
    Matches using text content (stripped) since position_index can be unreliable when
    the document has embedded newlines or merged paragraphs.
    """
    # Build lookup: normalized text -> role (first match wins)
    role_map: dict[str, str] = {}
    for el in document_model.elements:
        key = el.text.strip()[:120]  # use first 120 chars as key
        if key and key not in role_map:
            role_map[key] = el.role or "body_paragraph"

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        if not block.text.strip():
            continue

        key = block.text.strip()[:120]
        role = role_map.get(key)
        if not role:
            continue

        if role == "title":
            block.style = 'Title'
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_1":
            block.style = 'Heading 1'
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_2":
            block.style = 'Heading 2'
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_3":
            block.style = 'Heading 3'
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "body_paragraph":
            block.paragraph_format.widow_control = True
            # Reset back from any accidental heading style
            if block.style.name.startswith('Heading') or block.style.name == 'Title':
                block.style = 'Normal'


def _strip_direct_run_formatting(paragraph: Paragraph):
    """
    When assigning a heading style, direct run formatting (like font size, bold)
    will override the style. Strip it so the style definition takes effect.
    """
    for run in paragraph.runs:
        run.font.name = None
        run.font.size = None
        try:
            run.font.color.rgb = None
        except Exception:
            pass
        run.bold = None
        run.italic = None
        run.underline = None
