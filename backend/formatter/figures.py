from docx.document import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt
from backend.parser.models import DocumentModel
from docx.text.paragraph import Paragraph


def apply_figures(doc: Document, document_model: DocumentModel):
    """
    Center-aligns graphics/images, binds them physically to their figure captions
    (`keep_with_next = True` to prevent page-break orphans), and applies elegant caption styling.
    """
    paragraphs = doc.paragraphs
    for i, para in enumerate(paragraphs):
        p_xml = para._element
        drawings = p_xml.xpath('.//w:drawing')

        if drawings:
            # Skip logo images inside table cells (e.g. 2-column header tables) or explicit left alignment
            if type(para._parent).__name__ == '_Cell' or para.alignment == WD_ALIGN_PARAGRAPH.LEFT:
                continue
                
            # Skip if any drawing is floating (has wp:anchor), as centering the paragraph will break absolute positioning
            if p_xml.xpath('.//wp:anchor'):
                continue

            # Center-align standalone figure image paragraph
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            para.paragraph_format.space_before = Pt(6)
            para.paragraph_format.space_after = Pt(4)
            # Lock image to next element (prevent caption from breaking to next page)
            para.paragraph_format.keep_with_next = True

            # Check next paragraph for figure caption
            if i + 1 < len(paragraphs):
                next_para = paragraphs[i + 1]
                text = next_para.text.strip()
                text_lower = text.lower()
                if text_lower.startswith(('figure', 'fig.', 'image', 'chart', 'diagram', 'illustration')):
                    next_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    next_para.paragraph_format.space_before = Pt(2)
                    next_para.paragraph_format.space_after = Pt(12)
                    next_para.paragraph_format.keep_with_next = True

                    for run in next_para.runs:
                        run.italic = True
                        if run.font.size is None:
                            run.font.size = Pt(9.5)
