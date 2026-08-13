import docx
from docx.document import Document
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph
from docx.shared import Pt
import os

from .models import DocumentModel, ElementModel, RunModel

def iter_block_items(parent):
    """
    Yield each paragraph and table child within *parent*, in document order.
    Each returned value is an instance of either Table or Paragraph.
    """
    if isinstance(parent, Document):
        parent_elm = parent.element.body
    elif hasattr(parent, '_tc'):
        parent_elm = parent._tc
    else:
        raise ValueError("unsupported parent")

    for child in parent_elm.iterchildren():
        if isinstance(child, CT_P):
            yield Paragraph(child, parent)
        elif isinstance(child, CT_Tbl):
            yield Table(child, parent)

def extract_document(filepath: str) -> DocumentModel:
    doc = docx.Document(filepath)
    filename = os.path.basename(filepath)
    
    document_model = DocumentModel(filename=filename, elements=[])
    
    element_id = 1
    position_index = 0
    
    for block in iter_block_items(doc):
        if isinstance(block, Paragraph):
            # Skip completely empty paragraphs that have no text and no formatting significance
            text = block.text.strip()
            if not text:
                continue
                
            element = process_paragraph(block, element_id, position_index)
            if element:
                document_model.elements.append(element)
                element_id += 1
                position_index += 1
                
        elif isinstance(block, Table):
            element = process_table(block, element_id, position_index)
            if element:
                document_model.elements.append(element)
                element_id += 1
                position_index += 1
                
    return document_model

def get_font_size_pt(run):
    if run.font.size is not None:
        return run.font.size.pt
    # Fallback to style if not directly on run
    if run.style and run.style.font and run.style.font.size is not None:
        return run.style.font.size.pt
    return None

def process_paragraph(paragraph: Paragraph, element_id: int, position_index: int) -> ElementModel | None:
    text = paragraph.text
    style_name = "Normal"
    if paragraph.style and getattr(paragraph.style, "name", None):
        style_name = paragraph.style.name
    
    # Process runs and coalesce
    runs_models = []
    current_run = None
    
    for run in paragraph.runs:
        if not run.text:
            continue
            
        font_name = run.font.name
        font_size = get_font_size_pt(run)
        bold = bool(run.bold)
        italic = bool(run.italic)
        underline = bool(run.underline)
        
        # Check if we can coalesce
        if current_run is not None:
            if (current_run.font_name == font_name and
                current_run.font_size_pt == font_size and
                current_run.bold == bold and
                current_run.italic == italic and
                current_run.underline == underline):
                current_run.text += run.text
                continue
        
        # Start new run
        if current_run:
            runs_models.append(current_run)
            
        current_run = RunModel(
            text=run.text,
            font_name=font_name,
            font_size_pt=font_size,
            bold=bold,
            italic=italic,
            underline=underline
        )
        
    if current_run:
        runs_models.append(current_run)
        
    if not runs_models:
        return None
        
    # Heuristics
    char_count = len(text)
    is_all_caps = text.isupper() and any(c.isalpha() for c in text)
    
    # Check if the whole paragraph is bold (all runs are bold)
    is_bold = all(r.bold for r in runs_models if r.text.strip())
    
    # Calculate indent level (simplistic approach based on left_indent)
    indent_level = 0
    if paragraph.paragraph_format.left_indent:
        # Convert EMU to inches (approx), 1 inch = 914400 EMU
        indent_inches = paragraph.paragraph_format.left_indent.inches
        indent_level = int(indent_inches / 0.25) # Approx 0.25 inch per level
        
    return ElementModel(
        id=element_id,
        element_type="paragraph",
        text=text,
        runs=runs_models,
        style_name=style_name,
        indent_level=indent_level,
        char_count=char_count,
        is_bold=is_bold,
        is_all_caps=is_all_caps,
        position_index=position_index
    )

def process_table(table: Table, element_id: int, position_index: int) -> ElementModel | None:
    # A simplified extraction for tables.
    # We might just grab all the text in a structured way for the LLM or rules.
    rows_text = []
    for row in table.rows:
        cells_text = [cell.text.strip().replace('\n', ' ') for cell in row.cells]
        rows_text.append(" | ".join(cells_text))
        
    text = "\n".join(rows_text)
    if not text.strip():
        return None
        
    return ElementModel(
        id=element_id,
        element_type="table",
        text=text,
        runs=[], # Tables have complex inner runs, we simplify for now
        style_name=(table.style.name if (table.style and table.style.name) else "Table Grid"),
        char_count=len(text),
        position_index=position_index
    )
