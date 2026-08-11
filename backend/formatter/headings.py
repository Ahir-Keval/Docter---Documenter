from docx.document import Document
from docx.shared import Inches, Pt
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph


def safe_set_style(paragraph: Paragraph, style_name: str):
    """
    Safely assign a paragraph style by name.
    If style_name does not exist in paragraph.part.styles (common in docs created on mobile/web apps),
    add the style to paragraph.part.styles first so KeyError is NEVER thrown.
    """
    try:
        paragraph.style = style_name
    except KeyError:
        try:
            from docx.enum.style import WD_STYLE_TYPE
            styles = paragraph.part.styles
            try:
                styles.add_style(style_name, WD_STYLE_TYPE.PARAGRAPH)
                paragraph.style = style_name
            except Exception:
                pass
        except Exception:
            pass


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
        if type(block._parent).__name__ == '_Cell':
            # Skip paragraphs inside table cells to preserve layout table headers
            continue
            
        # Skip layout paragraphs that have drawings, pictures, objects, or shapes
        if block._p is not None and len(block._p.xpath('.//w:drawing | .//w:pict | .//w:object')) > 0:
            continue

        key = block.text.strip()[:120]
        role = role_map.get(key)
        if not role:
            continue

        if role == "title":
            safe_set_style(block, 'Title')
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_1":
            safe_set_style(block, 'Heading 1')
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_2":
            safe_set_style(block, 'Heading 2')
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "heading_3":
            safe_set_style(block, 'Heading 3')
            block.paragraph_format.left_indent = Inches(0)
            block.paragraph_format.keep_with_next = True
            block.paragraph_format.widow_control = True
            _strip_direct_run_formatting(block)
        elif role == "body_paragraph":
            block.paragraph_format.widow_control = True
            # Reset back from any accidental heading style
            try:
                if block.style and block.style.name and (block.style.name.startswith('Heading') or block.style.name == 'Title'):
                    safe_set_style(block, 'Normal')
            except Exception:
                pass


def _strip_direct_run_formatting(paragraph: Paragraph):
    """
    When assigning a heading style, direct run font size overrides
    will override the style. Strip font name/size so the style definition takes effect.
    Preserves bold/italic emphasis.
    """
    for run in paragraph.runs:
        run.font.name = None
        run.font.size = None
        try:
            run.font.color.rgb = None
        except Exception:
            pass
