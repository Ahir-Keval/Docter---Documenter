"""
Mode A: Keep Original Layout
Repairs a messy resume (alignment, spacing, typography, blank lines, pagination)
while preserving its original layout, columns, tables, colors, and design.
"""
import os
import re
from collections import Counter
from typing import Dict, Any, List
import docx
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from .pagination import verify_page_count


def _detect_dominant_font(doc: docx.Document) -> str:
    fonts = Counter()
    for p in doc.paragraphs:
        for r in p.runs:
            if r.font.name and r.text.strip():
                fonts[r.font.name] += len(r.text.strip())
    return fonts.most_common(1)[0][0] if fonts else "Calibri"


def _detect_layout_corruption(doc: docx.Document) -> bool:
    """
    Detect if the document layout is severely fragmented (e.g. majority of
    content trapped in floating textboxes) where original layout cannot be
    reliably preserved.
    """
    body_text_len = sum(len(p.text.strip()) for p in doc.paragraphs)
    txbx_elems = doc.element.body.findall(f".//{qn('w:txbxContent')}")
    txbx_text_len = 0
    for tb in txbx_elems:
        for t in tb.iter(qn("w:t")):
            txbx_text_len += len((t.text or "").strip())

    if body_text_len == 0 and txbx_text_len > 50:
        return True
    if txbx_text_len > 0 and body_text_len > 0 and (txbx_text_len / (body_text_len + txbx_text_len)) > 0.65:
        return True
    return False


def _remove_excessive_blank_paragraphs(doc: docx.Document, max_consecutive: int = 0) -> int:
    removed = 0
    consecutive = 0
    for p in list(doc.paragraphs):
        has_drawing = bool(p._element.findall(f".//{qn('w:drawing')}"))
        if not p.text.strip() and not has_drawing:
            consecutive += 1
            if consecutive > max_consecutive:
                p._element.getparent().remove(p._element)
                removed += 1
        else:
            consecutive = 0
    return removed


def _remove_manual_page_breaks(doc: docx.Document) -> int:
    removed = 0
    for p in doc.paragraphs:
        if p.paragraph_format.page_break_before:
            p.paragraph_format.page_break_before = False
            removed += 1
        for br in p._element.findall(f".//{qn('w:br')}"):
            if br.get(qn("w:type")) == "page":
                br.getparent().remove(br)
                removed += 1
    return removed


def _fix_orphaned_headings(doc: docx.Document) -> None:
    for p in doc.paragraphs:
        txt = p.text.strip()
        if not txt:
            continue
        is_heading = (
            (p.style and p.style.name and "heading" in p.style.name.lower())
            or (txt.isupper() and len(txt.split()) <= 5)
            or (len(txt.split()) <= 4 and all(r.bold for r in p.runs if r.text.strip()) and any(r.text.strip() for r in p.runs))
        )
        if is_heading:
            p.paragraph_format.keep_with_next = True


def _normalize_typography_and_spacing(doc: docx.Document, dominant_font: str) -> None:
    content_width = 7.3
    try:
        sec = doc.sections[0]
        pw = sec.page_width.inches if sec.page_width else 8.5
        lm = sec.left_margin.inches if sec.left_margin else 0.6
        rm = sec.right_margin.inches if sec.right_margin else 0.6
        content_width = max(5.0, pw - lm - rm)
    except Exception:
        pass

    for idx, p in enumerate(doc.paragraphs):
        pf = p.paragraph_format
        txt = p.text.strip()
        # Normalize excessive spacing
        if pf.space_before and pf.space_before.pt > 12:
            pf.space_before = Pt(6)
        if pf.space_after and pf.space_after.pt > 10:
            pf.space_after = Pt(3)
        if pf.line_spacing and isinstance(pf.line_spacing, float) and pf.line_spacing > 1.25:
            pf.line_spacing = 1.12

        # Fix stray right/center alignment on headings and body paragraphs
        if txt:
            is_heading = (
                (p.style and p.style.name and "heading" in p.style.name.lower())
                or (txt.isupper() and len(txt.split()) <= 5 and idx > 0)
                or (len(txt.split()) <= 3 and all(r.bold for r in p.runs if r.text.strip()) and any(r.text.strip() for r in p.runs))
            )
            if is_heading or (idx > 2 and pf.alignment in (WD_ALIGN_PARAGRAPH.RIGHT, WD_ALIGN_PARAGRAPH.CENTER)):
                pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            elif idx <= 2 and pf.alignment == WD_ALIGN_PARAGRAPH.RIGHT:
                pf.alignment = WD_ALIGN_PARAGRAPH.LEFT

            # Convert 3+ consecutive spaces in entry lines into a right-aligned tab
            if re.search(r"\S\s{3,}\S", p.text):
                for r in p.runs:
                    r.text = re.sub(r"\s{3,}", "\t", r.text)
                pf.tab_stops.clear_all()
                pf.tab_stops.add_tab_stop(Inches(content_width), WD_TAB_ALIGNMENT.RIGHT)

        # Normalize run font family and consistent heading/body sizes
        for r in p.runs:
            if r.font.name and r.font.name != dominant_font:
                r.font.name = dominant_font
            if txt and idx > 2:
                if is_heading:
                    r.font.size = Pt(12.0)
                    r.font.bold = True
                elif r.font.size and r.font.size.pt > 12.0:
                    r.font.size = Pt(10.5)


def _tighten_for_single_page(doc: docx.Document, step: int) -> None:
    """Apply progressive, bounded tightening steps without deleting content."""
    if step == 1:
        for p in doc.paragraphs:
            pf = p.paragraph_format
            pf.space_before = Pt(min(pf.space_before.pt if pf.space_before else 0, 2))
            pf.space_after = Pt(min(pf.space_after.pt if pf.space_after else 0, 2))
    elif step == 2:
        for p in doc.paragraphs:
            p.paragraph_format.line_spacing = 1.02
    elif step == 3:
        for s in doc.sections:
            s.top_margin = Inches(max(0.35, (s.top_margin.inches if s.top_margin else 0.5) - 0.12))
            s.bottom_margin = Inches(max(0.35, (s.bottom_margin.inches if s.bottom_margin else 0.5) - 0.12))
            s.left_margin = Inches(max(0.45, (s.left_margin.inches if s.left_margin else 0.6) - 0.12))
            s.right_margin = Inches(max(0.45, (s.right_margin.inches if s.right_margin else 0.6) - 0.12))
    elif step == 4:
        for p in doc.paragraphs:
            for r in p.runs:
                if r.font.size and r.font.size.pt > 9.0:
                    r.font.size = Pt(max(8.5, r.font.size.pt - 0.5))


def apply_resume_original_layout(
    input_path: str,
    output_path: str,
    target_pages: int = 1,
) -> Dict[str, Any]:
    """
    Execute Mode A (Keep Original Layout) on input_path and save to output_path.
    Returns metadata including page_count, pagination_verified, fallback_recommended, warnings.
    """
    doc = docx.Document(input_path)
    warnings: List[str] = []

    fallback_recommended = _detect_layout_corruption(doc)
    if fallback_recommended:
        warnings.append(
            "Original layout contains heavily fragmented floating elements that may not preserve reliably. "
            "Consider switching to the Professional Resume template."
        )

    dominant_font = _detect_dominant_font(doc)
    _remove_excessive_blank_paragraphs(doc, max_consecutive=0)
    _remove_manual_page_breaks(doc)
    _fix_orphaned_headings(doc)
    _normalize_typography_and_spacing(doc, dominant_font)

    doc.save(output_path)

    page_count, verified, method = verify_page_count(output_path)
    if verified and page_count > target_pages:
        for step in range(1, 5):
            _tighten_for_single_page(doc, step)
            doc.save(output_path)
            page_count, verified, method = verify_page_count(output_path)
            if page_count <= target_pages:
                break

    if verified and page_count > target_pages:
        warnings.append(
            "Your resume contains more content than can comfortably fit on one page. "
            "All original content has been preserved."
        )
    elif not verified:
        warnings.append(
            "Exact page count could not be verified in this environment; all original content was preserved."
        )

    return {
        "resume_mode": "original_layout",
        "page_count": page_count,
        "pagination_verified": verified,
        "pagination_method": method,
        "fallback_recommended": fallback_recommended,
        "warnings": warnings,
    }
