from docx.document import Document
from docx.shared import Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from backend.templates.base import TemplateConfig
from backend.parser.models import DocumentModel

def apply_layout(doc: Document, document_model: DocumentModel, template: TemplateConfig):
    """
    Applies margins, alignment, and page setup.
    """
    # 1. Margins
    for section in doc.sections:
        section.top_margin = Inches(template.margins_inches["top"])
        section.bottom_margin = Inches(template.margins_inches["bottom"])
        section.left_margin = Inches(template.margins_inches["left"])
        section.right_margin = Inches(template.margins_inches["right"])
        
        # 2. Header and Footer (Basic text insertion)
        # Note: True page numbers require field codes (handled in toc_fields.py)
        if template.header_text:
            header = section.header
            header.is_linked_to_previous = False
            if not header.paragraphs:
                header.add_paragraph()
            header.paragraphs[0].text = template.header_text
            
    # 3. Alignment
    alignment_map = {
        "left": WD_ALIGN_PARAGRAPH.LEFT,
        "center": WD_ALIGN_PARAGRAPH.CENTER,
        "right": WD_ALIGN_PARAGRAPH.RIGHT,
        "justify": WD_ALIGN_PARAGRAPH.JUSTIFY
    }
    
    align_val = alignment_map.get(template.alignment, WD_ALIGN_PARAGRAPH.LEFT)
    
    # We apply alignment to the Normal style
    normal_style = doc.styles['Normal']
    normal_style.paragraph_format.alignment = align_val

