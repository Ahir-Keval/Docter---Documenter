from docx.document import Document
from docx.shared import Pt, RGBColor
from docx.text.paragraph import Paragraph
from docx.enum.text import WD_ALIGN_PARAGRAPH
from backend.templates.base import TemplateConfig
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items

def hex_to_rgb(hex_str: str) -> RGBColor:
    hex_str = hex_str.lstrip('#')
    if not hex_str:
        return RGBColor(0, 0, 0)
    return RGBColor(int(hex_str[0:2], 16), int(hex_str[2:4], 16), int(hex_str[4:6], 16))

def apply_typography(doc: Document, document_model: DocumentModel, template: TemplateConfig):
    """
    Applies base typography (font family, size, colors) to document styles,
    and directly to paragraph runs to guarantee exact visual application.
    """
    # 1. Update style definitions
    try:
        normal_style = doc.styles['Normal']
        normal_style.font.name = template.font_family
        normal_style.font.size = Pt(template.body_font_size_pt)
        normal_style.paragraph_format.line_spacing = template.line_spacing
        normal_style.paragraph_format.space_after = Pt(6)
    except KeyError:
        pass
    
    heading_roles = ["title", "heading_1", "heading_2", "heading_3"]
    for role in heading_roles:
        style_name = "Title" if role == "title" else f"Heading {role[-1]}"
        try:
            style = doc.styles[style_name]
            style.font.name = template.heading_font_family
            target_h_size = template.heading_sizes_pt.get(role, 14.0)
            style.font.size = Pt(target_h_size)
            color_hex = template.heading_colors.get(role, "000000")
            style.font.color.rgb = hex_to_rgb(color_hex)
            style.paragraph_format.space_before = Pt(16 if role == "heading_1" else (12 if role != "title" else 0))
            style.paragraph_format.space_after = Pt(12 if role == "title" else 6)
            style.paragraph_format.keep_with_next = True
        except KeyError:
            pass

    # 2. Lookup map from document model
    role_map: dict[str, str] = {}
    for el in document_model.elements:
        key = el.text.strip()[:120]
        if key and key not in role_map:
            role_map[key] = el.role or "body_paragraph"

    # 3. Direct run-level enforcement for 100% visual font & size application
    is_first_para = True
    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        key = block.text.strip()[:120]
        if not key:
            continue

        role = role_map.get(key, "body_paragraph")
        style_name = getattr(block.style, "name", None) if block.style else ""

        # Skip table cells (formatted cleanly by apply_tables)
        if type(block._parent).__name__ == '_Cell':
            continue
            
        # Skip layout paragraphs with drawings/shapes
        if block._p is not None and len(block._p.xpath('.//w:drawing | .//w:pict | .//w:object')) > 0:
            continue

        # Skip centered/right-aligned custom header badges/signatures from body size overrides
        is_centered_or_right = block.alignment in (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.RIGHT)
        if is_centered_or_right and role == "body_paragraph":
            continue

        if is_first_para or role == "title":
            block.paragraph_format.space_before = Pt(0)
            is_first_para = False

        if role == "title" or style_name == "Title":
            target_font = template.heading_font_family
            target_size = Pt(template.heading_sizes_pt.get("title", 20.0))
            color_hex = template.heading_colors.get("title", template.heading_colors.get("heading_1", "1E3A8A"))
            target_color = hex_to_rgb(color_hex)
        elif role == "heading_1" or style_name == "Heading 1":
            target_font = template.heading_font_family
            target_size = Pt(template.heading_sizes_pt.get("heading_1", 16.0))
            color_hex = template.heading_colors.get("heading_1", "1E3A8A")
            target_color = hex_to_rgb(color_hex)
        elif role == "heading_2" or style_name == "Heading 2":
            target_font = template.heading_font_family
            target_size = Pt(template.heading_sizes_pt.get("heading_2", 13.0))
            color_hex = template.heading_colors.get("heading_2", "1E3A8A")
            target_color = hex_to_rgb(color_hex)
        elif role == "heading_3" or style_name == "Heading 3":
            target_font = template.heading_font_family
            target_size = Pt(template.heading_sizes_pt.get("heading_3", 11.5))
            color_hex = template.heading_colors.get("heading_3", "374151")
            target_color = hex_to_rgb(color_hex)
        else:
            target_font = template.font_family
            target_size = Pt(template.body_font_size_pt)
            target_color = None

        for run in block.runs:
            if not run.text:
                continue
            run.font.name = target_font
            run.font.size = target_size
            if target_color is not None:
                run.font.color.rgb = target_color
