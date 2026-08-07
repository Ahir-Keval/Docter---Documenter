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
    For every paragraph that contains embedded newlines (\\n or \\v/VT characters),
    split it into multiple individual paragraphs inserted at the same position in the body.
    Also handles soft line breaks (<w:br/>) inside runs.
    """
    body = doc.element.body
    # Collect all paragraph elements first (avoid modifying while iterating)
    para_elements = list(body.iterchildren(qn('w:p')))

    for para_el in para_elements:
        lines = _extract_lines_from_para(para_el)
        if len(lines) <= 1:
            continue  # Nothing to split

        # Find the parent and insertion position
        parent = para_el.getparent()
        idx = list(parent).index(para_el)

        # Build a new paragraph element for each line, cloning the pPr (paragraph properties)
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

        # Replace original paragraph with the split ones
        parent.remove(para_el)
        for i, new_p in enumerate(new_paras):
            parent.insert(idx + i, new_p)


import re

KNOWN_SECTION_KEYWORDS = [
    'conclusion', 'introduction', 'abstract', 'summary', 'discussion',
    'results', 'objectives', 'methodology', 'background', 'overview',
    'issues found', 'intro', 'recommendations', 'future work', 'acknowledgements'
]

_KW_RE = re.compile(r'^(' + '|'.join(KNOWN_SECTION_KEYWORDS) + r')\b[\s:\-]*', re.IGNORECASE)
_GENERIC_LEADIN_RE = re.compile(r'^([A-Za-z0-9\s]{2,30}\s*[:\-]\s+)')


def _extract_lines_from_para(para_el) -> list[str]:
    """
    Extract all text lines from a paragraph element, splitting on:
    - Embedded \n / \r characters in w:t text nodes
    - <w:br/> (soft line break) or <w:br w:type="textWrapping"/> elements
    - Inline lead-in section headers (e.g. "intro : body text", "Methodology   body text")
    """
    lines = ['']
    for el in para_el.iter():
        tag = el.tag.split('}')[-1] if '}' in el.tag else el.tag
        if tag == 't' and el.text:
            # Split on newlines within the text node
            parts = el.text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
            lines[-1] += parts[0]
            for part in parts[1:]:
                lines.append(part)
        elif tag == 'br':
            # Soft line break — treat as a new line
            lines.append('')

    return _split_lead_in_headers(lines)


def _split_lead_in_headers(lines: list[str]) -> list[str]:
    """
    Splits lead-in section headers (e.g. 'intro : body text', 'Methodology  body text')
    into separate heading and body text lines.
    """
    final_lines = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        m_kw = _KW_RE.match(stripped)
        m_gen = _GENERIC_LEADIN_RE.match(stripped)
        m = m_kw or m_gen

        # Only split if there is substantial body text following the lead-in heading (> 5 chars)
        if m and len(stripped) > len(m.group(0)) + 5:
            heading_text = m.group(1).title() if m_kw else m.group(1).rstrip(' :-').title()
            body_text = stripped[m.end():].strip()
            final_lines.append(heading_text)
            if body_text:
                final_lines.append(body_text)
        else:
            final_lines.append(stripped)

    return final_lines


def _make_paragraph(text: str, pPr=None) -> etree._Element:
    """
    Create a new <w:p> element with the given text, optionally copying paragraph properties.
    """
    nsmap = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

    p = etree.Element(f'{{{W}}}p')

    # Copy paragraph properties (style, indent, etc.)
    if pPr is not None:
        p.append(copy.deepcopy(pPr))

    # Create a run with the text
    r = etree.SubElement(p, f'{{{W}}}r')
    t = etree.SubElement(r, f'{{{W}}}t')
    t.text = text
    # Preserve leading/trailing whitespace
    t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')

    return p
