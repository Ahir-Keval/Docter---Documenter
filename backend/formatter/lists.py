import re
from docx.document import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from backend.parser.models import DocumentModel, ElementModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph
from backend.formatter.headings import safe_set_style

MANUAL_LIST_PREFIX_PATTERN = re.compile(r'^\s*([•\-\*o\u2022\u2023\u25cf\u25cb\u25a0\u2013\u2014]|\(\d+\)|\d+[\.\)])\s*')


def apply_lists(doc: Document, document_model: DocumentModel):
    """
    Converts list items into perfectly aligned native Word lists.
    Groups contiguous list paragraphs into blocks, normalizes baseline indents
    across all items in the block, and removes manual bullet text cleanly.
    """
    element_map = {el.position_index: el for el in document_model.elements}

    # 1. Collect all list paragraphs and group them into contiguous blocks
    blocks_and_elements = []
    current_index = 0

    for block in iter_block_items(doc):
        if isinstance(block, Paragraph):
            text_strip = block.text.strip()
            if not text_strip:
                continue
            element = element_map.get(current_index)
            
            is_list_p = False
            if not (element and element.role == "heading"):
                style_name = getattr(block.style, "name", None) if block.style else None
                is_list_p = (
                    (element and element.role == "list_item") or
                    (style_name and style_name.startswith("List")) or
                    bool(MANUAL_LIST_PREFIX_PATTERN.match(text_strip))
                )
            
            if is_list_p:
                blocks_and_elements.append((block, element or ElementModel(id=-1, text=text_strip, role="list_item")))
            else:
                blocks_and_elements.append((block, None))
            current_index += 1
        elif type(block).__name__ == "Table":
            blocks_and_elements.append((block, None))
            current_index += 1

    # 1.5 Expand multiline paragraphs that have soft breaks (\n) and multiple list items
    expanded_blocks = []
    import copy
    for block, el in blocks_and_elements:
        if isinstance(block, Paragraph) and '\n' in block.text:
            lines = block.text.split('\n')
            bullets = [line for line in lines if MANUAL_LIST_PREFIX_PATTERN.match(line)]
            if len(bullets) > 1:
                # Need to split this paragraph into multiple paragraphs
                new_paragraphs = []
                for line in lines:
                    new_p = block.insert_paragraph_before(line)
                    new_p.style = block.style
                    new_paragraphs.append(new_p)
                
                # Remove original block
                p_element = block._element
                p_element.getparent().remove(p_element)
                block._element = block._p = None

                # Expand the list of elements for the grouping logic
                for new_p in new_paragraphs:
                    # Give it a cloned element so indent logic still applies based on original element
                    cloned_el = copy.deepcopy(el) if el else ElementModel(id=-1, text=new_p.text.strip(), role="list_item")
                    cloned_el.text = new_p.text
                    expanded_blocks.append((new_p, cloned_el))
                continue
        
        expanded_blocks.append((block, el))

    # 2. Group contiguous list items
    list_groups = []
    current_group = []

    for block, el in expanded_blocks:
        if el is not None and isinstance(block, Paragraph):
            current_group.append((block, el))
        else:
            if current_group:
                list_groups.append(current_group)
                current_group = []
    if current_group:
        list_groups.append(current_group)

    # 3. Format each list group with unified baseline alignment
    for group in list_groups:
        if not group:
            continue

        # Check if all items in this contiguous group have similar indent level
        # If no item has >= 4 spaces indent, treat entire group as level 0
        min_spaces = 999
        max_spaces = 0
        for block, el in group:
            raw_text = el.text
            text_lstrip = raw_text.lstrip()
            leading = len(raw_text) - len(text_lstrip)
            if leading < min_spaces:
                min_spaces = leading
            if leading > max_spaces:
                max_spaces = leading

        if min_spaces == 999:
            min_spaces = 0

        for block, el in group:
            raw_text = block.text
            text_lstrip = raw_text.lstrip()
            leading_spaces = len(raw_text) - len(text_lstrip)
            diff_spaces = leading_spaces - min_spaces

            # Calculate level relative to the block's baseline
            list_level = 0
            if (max_spaces - min_spaces) >= 4:
                if diff_spaces >= 6 or el.indent_level >= 2:
                    list_level = 2
                elif diff_spaces >= 4 or (el.indent_level >= 1 and diff_spaces > 0):
                    list_level = 1

            is_numbered = bool(re.match(r'^\s*(\d+|[a-zA-Z]|\(\d+\))[\.\)]', text_lstrip))
            has_prefix = bool(MANUAL_LIST_PREFIX_PATTERN.match(text_lstrip)) or is_numbered

            # Strip manual bullet/number text FIRST before applying list styles
            _strip_manual_bullet(block)

            # Apply style
            style_name = getattr(block.style, "name", None) if block.style else None
            if not has_prefix and (style_name and "Continue" in style_name or True):
                # If it doesn't have a bullet/number prefix, treat as list continuation
                style_name = 'List Continue 3' if list_level == 2 else ('List Continue 2' if list_level == 1 else 'List Continue')
            elif is_numbered:
                style_name = 'List Number 3' if list_level == 2 else ('List Number 2' if list_level == 1 else 'List Number')
            else:
                style_name = 'List Bullet 3' if list_level == 2 else ('List Bullet 2' if list_level == 1 else 'List Bullet')

            safe_set_style(block, style_name)

            # Enforce exact uniform alignment & hanging indent
            base_indent = 0.25 + (0.25 * list_level)
            block.paragraph_format.left_indent = Inches(base_indent)
            if not has_prefix:
                block.paragraph_format.first_line_indent = Inches(0)
            else:
                block.paragraph_format.first_line_indent = Inches(-0.25)
            block.paragraph_format.space_before = Pt(0)
            block.paragraph_format.space_after = Pt(2)
            block.alignment = WD_ALIGN_PARAGRAPH.LEFT


def _strip_manual_bullet(paragraph: Paragraph):
    """Removes manual bullet/number prefix from the paragraph text cleanly across runs."""
    full_text = paragraph.text
    match = MANUAL_LIST_PREFIX_PATTERN.match(full_text)
    if not match:
        return

    prefix_len = len(match.group(0))
    to_remove = prefix_len

    if paragraph.runs:
        for run in paragraph.runs:
            if to_remove <= 0:
                break
            r_text = run.text
            if not r_text:
                continue
            if len(r_text) <= to_remove:
                to_remove -= len(r_text)
                run.text = ""
            else:
                run.text = r_text[to_remove:]
                to_remove = 0
    else:
        paragraph.text = MANUAL_LIST_PREFIX_PATTERN.sub('', full_text, count=1)
