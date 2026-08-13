import copy
from docx.document import Document
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from backend.templates.base import TemplateConfig
from backend.parser.models import DocumentModel
from backend.parser.extractor import iter_block_items

def add_toc(doc: Document, depth: int = 3):
    """
    Inserts a Table of Contents field code right after the Title or at the top of the doc.
    Only applies to multi-section documents with at least 3 headings.
    """
    if depth <= 0:
        return

    # Count actual section headings in document
    heading_count = 0
    for p in doc.paragraphs:
        style_name = getattr(p.style, "name", None) if p.style else None
        if style_name and "heading" in style_name.lower() and p.text.strip():
            heading_count += 1

    if heading_count < 3:
        # Do not insert Table of Contents into single-page forms or short reports
        return
        
    # Find insertion point (after Title, or at beginning)
    insert_paragraph = None
    for p in doc.paragraphs:
        style_name = getattr(p.style, "name", None) if p.style else None
        if style_name == 'Title':
            insert_paragraph = p
            break
            
    if not insert_paragraph and doc.paragraphs:
        insert_paragraph = doc.paragraphs[0]
        
    if not insert_paragraph:
        return # Empty doc
        
    # We create a new paragraph for the TOC Title and the TOC field
    toc_title = OxmlElement('w:p')
    pPr = OxmlElement('w:pPr')
    pStyle = OxmlElement('w:pStyle')
    pStyle.set(qn('w:val'), 'TOCHeading')
    pPr.append(pStyle)
    toc_title.append(pPr)
    
    r = OxmlElement('w:r')
    t = OxmlElement('w:t')
    t.text = "Table of Contents"
    r.append(t)
    toc_title.append(r)
    
    # TOC field code
    toc_field = OxmlElement('w:p')
    # Use lxml to construct the complex field code:
    # <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    # <w:r><w:instrText xml:space="preserve"> TOC \o "1-3" \h \z \u </w:instrText></w:r>
    # <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    # <w:r><w:fldChar w:fldCharType="end"/></w:r>
    run_begin = OxmlElement('w:r')
    fld_begin = OxmlElement('w:fldChar')
    fld_begin.set(qn('w:fldCharType'), 'begin')
    run_begin.append(fld_begin)
    
    run_instr = OxmlElement('w:r')
    instr = OxmlElement('w:instrText')
    instr.set(qn('xml:space'), 'preserve')
    instr.text = f' TOC \\o "1-{depth}" \\h \\z \\u '
    run_instr.append(instr)
    
    run_sep = OxmlElement('w:r')
    fld_sep = OxmlElement('w:fldChar')
    fld_sep.set(qn('w:fldCharType'), 'separate')
    run_sep.append(fld_sep)
    
    run_end = OxmlElement('w:r')
    fld_end = OxmlElement('w:fldChar')
    fld_end.set(qn('w:fldCharType'), 'end')
    run_end.append(fld_end)
    
    toc_field.append(run_begin)
    toc_field.append(run_instr)
    toc_field.append(run_sep)
    toc_field.append(run_end)
    
    # Insert them into the XML tree
    parent = insert_paragraph._p.getparent()
    idx = parent.index(insert_paragraph._p) + 1
    parent.insert(idx, toc_title)
    parent.insert(idx + 1, toc_field)

def add_page_numbers(doc: Document):
    """
    Adds `{ PAGE }` field codes to the footer of all sections.
    """
    for section in doc.sections:
        footer = section.footer
        footer.is_linked_to_previous = False
        
        # We replace the text in the first paragraph, or add a new one
        if not footer.paragraphs:
            p = footer.add_paragraph()
        else:
            p = footer.paragraphs[0]
            p.text = "Page "
            
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        
        # Add PAGE field code to the paragraph
        run_begin = OxmlElement('w:r')
        fld_begin = OxmlElement('w:fldChar')
        fld_begin.set(qn('w:fldCharType'), 'begin')
        run_begin.append(fld_begin)
        
        run_instr = OxmlElement('w:r')
        instr = OxmlElement('w:instrText')
        instr.set(qn('xml:space'), 'preserve')
        instr.text = ' PAGE '
        run_instr.append(instr)
        
        run_sep = OxmlElement('w:r')
        fld_sep = OxmlElement('w:fldChar')
        fld_sep.set(qn('w:fldCharType'), 'separate')
        run_sep.append(fld_sep)
        
        run_end = OxmlElement('w:r')
        fld_end = OxmlElement('w:fldChar')
        fld_end.set(qn('w:fldCharType'), 'end')
        run_end.append(fld_end)
        
        p._p.append(run_begin)
        p._p.append(run_instr)
        p._p.append(run_sep)
        p._p.append(run_end)
