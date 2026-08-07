import re
from docx.document import Document
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph


def apply_outline_numbering(doc: Document, document_model: DocumentModel):
    """
    Applies clean hierarchical numbering (1.0, 1.1, 1.1.1) to section headings.
    Only adds numbers if the heading text does not already start with digits.
    """
    element_map = {el.position_index: el for el in document_model.elements}
    
    h1_count = 0
    h2_count = 0
    h3_count = 0
    
    current_index = 0
    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            if type(block).__name__ == "Table":
                current_index += 1
            continue
            
        text = block.text.strip()
        if not text:
            continue
            
        element = element_map.get(current_index)
        role = element.role if element else "body_paragraph"
        current_index += 1
        
        # Skip titles, TOC, and body paragraphs
        if role not in ("heading_1", "heading_2", "heading_3"):
            continue
            
        # If heading already has numbering (e.g. "1. Introduction"), do not duplicate
        if re.match(r'^\d+(\.\d+)*\b', text):
            continue
            
        number_prefix = ""
        if role == "heading_1":
            h1_count += 1
            h2_count = 0
            h3_count = 0
            number_prefix = f"{h1_count}.0 "
        elif role == "heading_2":
            if h1_count == 0:
                h1_count = 1
            h2_count += 1
            h3_count = 0
            number_prefix = f"{h1_count}.{h2_count} "
        elif role == "heading_3":
            if h1_count == 0:
                h1_count = 1
            if h2_count == 0:
                h2_count = 1
            h3_count += 1
            number_prefix = f"{h1_count}.{h2_count}.{h3_count} "
            
        if number_prefix:
            _prepend_heading_prefix(block, number_prefix)


def _prepend_heading_prefix(paragraph: Paragraph, prefix: str):
    """Prepends prefix to the first run of the paragraph."""
    if paragraph.runs:
        paragraph.runs[0].text = prefix + paragraph.runs[0].text
    else:
        paragraph.add_run(prefix)
