"""
pre_process.py - Splits merged/bloated paragraphs in-place within the Word document XML.

Many poorly structured documents have content like:
    "Objectives\n- reduce manual work\n- better reports"

crammed into a single Word paragraph. This module rewrites those into separate paragraphs
so the rest of the formatting pipeline can classify and style them independently.
"""
import copy
from docx.document import Document
from docx.oxml.ns import qn
from lxml import etree


def split_merged_paragraphs(doc: Document) -> None:
    """
    For paragraphs containing explicit embedded bullet lists or double newlines (\\n),
    split them safely into separate paragraphs while preserving drawings and logos.
    """
    body = doc.element.body
    para_elements = list(body.iterchildren(qn('w:p')))

    for para_el in para_elements:
        # 1. Skip paragraphs containing images, drawings, or objects
        if len(para_el.xpath('.//w:drawing | .//w:pict | .//w:object')) > 0:
            continue

        lines = _extract_lines_from_para(para_el)
        if len(lines) <= 1:
            continue  # Nothing to split

        parent = para_el.getparent()
        if parent is None:
            continue
        try:
            idx = list(parent).index(para_el)
        except ValueError:
            continue

        pPr = para_el.find(qn('w:pPr'))
        new_paras = []
        for line in lines:
            stripped = line.strip()
            if not stripped:
                continue
            new_p = _make_paragraph(stripped, pPr)
            new_paras.append(new_p)

        if not new_paras:
            continue

        parent.remove(para_el)
        for i, new_p in enumerate(new_paras):
            parent.insert(idx + i, new_p)


def _extract_lines_from_para(para_el) -> list[str]:
    """
    Extract text lines from a paragraph element ONLY when it contains explicit \\n newlines
    or soft breaks (<w:br/>) between distinct bullet points or sections.
    NEVER splits form field key-values (e.g. 'Date: 27 Jan', 'Department: CS').
    """
    lines = ['']
    for el in para_el.iter():
        tag = el.tag.split('}')[-1] if '}' in el.tag else el.tag
        if tag == 't' and el.text:
            parts = el.text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
            lines[-1] += parts[0]
            for part in parts[1:]:
                lines.append(part)
        elif tag == 'br':
            lines.append('')

    cleaned = [l.strip() for l in lines if l.strip()]
    return cleaned


def _make_paragraph(text: str, pPr=None) -> etree._Element:
    """
    Create a new <w:p> element with the given text, optionally copying paragraph properties.
    """
    W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    p = etree.Element(f'{{{W}}}p')

    if pPr is not None:
        p.append(copy.deepcopy(pPr))

    r = etree.SubElement(p, f'{{{W}}}r')
    t = etree.SubElement(r, f'{{{W}}}t')
    t.text = text
    t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')

    return p
