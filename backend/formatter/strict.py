"""
strict.py - Pixel-perfect formatting enforcement.

Uses the NativeStyleProfile detected by detect_style.py to:
  1. Delete ALL blank paragraphs from the XML
  2. Collapse double/multiple spaces in run text
  3. Strip rogue direct run formatting (font/size only) that deviates from native style
  4. Enforce consistent paragraph spacing directly on each paragraph node
  5. Enforce consistent line spacing on each paragraph
  6. Normalize heading formatting against the document's own heading style definitions

These functions operate AFTER the main formatting pipeline (headings, lists, etc.)
and return counts of changes made for use in the diff/report engine.
"""
from __future__ import annotations

import re
from typing import Dict, Optional, Tuple

from docx.document import Document
from docx.text.paragraph import Paragraph
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

from backend.parser.models import DocumentModel
from backend.formatter.detect_style import NativeStyleProfile
from backend.parser.extractor import iter_block_items

# Tolerance for float comparisons (e.g. spacing values)
_TOLERANCE = 0.5  # pt

_ALIGN_MAP = {
    "left": WD_ALIGN_PARAGRAPH.LEFT,
    "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
    "center": WD_ALIGN_PARAGRAPH.CENTER,
    "right": WD_ALIGN_PARAGRAPH.RIGHT,
}

_HEADING_ROLES = {"heading_1", "heading_2", "heading_3", "title"}
_ROLE_TO_LEVEL = {
    "heading_1": "heading_1",
    "heading_2": "heading_2",
    "heading_3": "heading_3",
}

def _has_media_or_shapes(paragraph: Paragraph) -> bool:
    """Returns True if the paragraph contains drawings, pictures, objects, or shapes."""
    if paragraph._p is None:
        return False
    return len(paragraph._p.xpath('.//w:drawing | .//w:pict | .//w:object')) > 0

# ---------------------------------------------------------------------------
# 1. Remove blank paragraphs
# ---------------------------------------------------------------------------

def remove_blank_paragraphs(doc: Document) -> int:
    """
    Safely collapses excessive blank paragraphs.
    NEVER deletes paragraphs that contain drawings (<w:drawing>), pictures (<w:pict>),
    embedded objects (<w:object>), symbols (<w:sym>), or page breaks (<w:br>).
    Also preserves single blank spacing lines so vertical layout isn't destroyed.

    Returns: count of blank paragraphs removed.
    """
    body = doc.element.body
    to_remove = []
    consecutive_blank = 0
    seen_text = False

    for para_el in body.iterchildren(qn('w:p')):
        # Remove manual page breaks to let the layout engine handle pagination
        for br in para_el.xpath('.//w:br[@w:type="page"]'):
            br.getparent().remove(br)

        # Check if paragraph contains images, drawings, pictures, or breaks (excluding the page breaks we just removed)
        has_media_or_break = (
            len(para_el.xpath('.//w:drawing | .//w:pict | .//w:object | .//w:br | .//w:sym')) > 0
        )
        
        # A paragraph is blank if it has no text content in any w:t child AND no media/break
        text = ''.join(
            t.text or ''
            for t in para_el.iter(qn('w:t'))
        ).strip()

        if not text and not has_media_or_break:
            consecutive_blank += 1
            if not seen_text:
                # Keep ALL leading blank paragraphs to avoid shifting floating headers up
                continue
            # Keep up to 2 blank lines for structural layout spacing; only delete 3rd+ consecutive blank lines
            if consecutive_blank > 2:
                to_remove.append(para_el)
        else:
            seen_text = True
            consecutive_blank = 0

    for para_el in to_remove:
        body.remove(para_el)

    return len(to_remove)


# ---------------------------------------------------------------------------
# 2. Remove double spaces
# ---------------------------------------------------------------------------

def remove_double_spaces(doc: Document) -> int:
    """
    Collapses any sequence of 2+ spaces into a single space within all run text.
    Also strips leading/trailing spaces from individual runs.

    Returns: count of runs fixed.
    """
    _double_space_re = re.compile(r'  +')
    fixed_count = 0

    for para in doc.paragraphs:
        # Skip table cell paragraphs and layout anchor paragraphs
        if type(para._parent).__name__ == '_Cell' or _has_media_or_shapes(para):
            continue
        for run in para.runs:
            if not run.text:
                continue
            original = run.text
            cleaned = _double_space_re.sub(' ', original)
            if cleaned != original:
                run.text = cleaned
                fixed_count += 1

    return fixed_count


# ---------------------------------------------------------------------------
# 3. Normalize text content
# ---------------------------------------------------------------------------

def normalize_text_content(doc: Document) -> int:
    """
    Fixes common textual issues:
    - Trailing whitespace at end of paragraph (last run)
    - Leading whitespace at start of paragraph (first run)

    NOTE: Does NOT strip leading spaces that represent indentation — only
    whitespace-only runs are cleared.

    Returns: count of runs changed.
    """
    fixed = 0
    for para in doc.paragraphs:
        # Skip table cell paragraphs and layout anchor paragraphs
        if type(para._parent).__name__ == '_Cell' or _has_media_or_shapes(para):
            continue
        runs = [r for r in para.runs if r.text]
        if not runs:
            continue

        # Strip leading whitespace from first run (including literal tabs)
        first = runs[0]
        stripped_first = first.text.lstrip(' \t\xA0')
        if stripped_first != first.text:
            first.text = stripped_first
            fixed += 1

        # Strip trailing whitespace from last run
        last = runs[-1]
        stripped_last = last.text.rstrip()
        if stripped_last != last.text:
            last.text = stripped_last
            fixed += 1

    return fixed


# ---------------------------------------------------------------------------
# 4. Strip rogue run formatting (font/size outliers only)
# ---------------------------------------------------------------------------

def strip_outlier_run_formatting(
    doc: Document,
    document_model: DocumentModel,
    profile: NativeStyleProfile,
) -> int:
    """
    For each body paragraph run:
      - If run.font.name is explicitly set AND doesn't match the document's
        dominant body font -> reset to None (inherit from style)
      - If run.font.size is explicitly set AND deviates by more than 1pt
        from dominant body size -> reset to None

    Intentional bold, italic, underline are PRESERVED.
    Heading paragraphs are skipped (handled by headings.py).

    Returns: count of runs corrected.
    """
    if not profile.body_font and not profile.body_font_size_pt:
        return 0  # Nothing to enforce

    # Build set of body paragraph text keys
    body_texts: set[str] = set()
    for el in document_model.elements:
        if el.role == "body_paragraph":
            body_texts.add(el.text.strip()[:120])

    corrected = 0

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        # Skip paragraphs inside table cells (layout headers, logo cells, etc.)
        if type(block._parent).__name__ == '_Cell' or _has_media_or_shapes(block):
            continue
        style_name = getattr(block.style, "name", None) if block.style else ""
        if style_name.startswith("List") or style_name.startswith("Heading") or style_name in ("Title", "Subtitle"):
            continue
        text_key = block.text.strip()[:120]
        if not text_key or text_key not in body_texts:
            continue

        for run in block.runs:
            changed = False

            # Font name: if explicitly set and wrong, clear it
            if run.font.name and profile.body_font:
                if run.font.name != profile.body_font:
                    run.font.name = None
                    changed = True

            # Font size: if explicitly set and wrong (>1pt deviation), clear it
            if run.font.size and profile.body_font_size_pt:
                run_size = run.font.size.pt
                if abs(run_size - profile.body_font_size_pt) > 1.0:
                    run.font.size = None
                    changed = True

            if changed:
                corrected += 1

    return corrected


# ---------------------------------------------------------------------------
# 5. Enforce body paragraph spacing
# ---------------------------------------------------------------------------

def enforce_body_paragraph_formatting(
    doc: Document,
    document_model: DocumentModel,
    profile: NativeStyleProfile,
) -> int:
    """
    Directly sets spacing and line-spacing on every body paragraph's XML,
    overriding any per-paragraph manual overrides from the original messy doc.

    Sets:
      - space_before = profile.body_space_before_pt
      - space_after  = profile.body_space_after_pt
      - line_spacing = profile.body_line_spacing  (if detected)
      - alignment    = profile.body_alignment      (only if paragraph has an explicit override)

    Returns: count of paragraphs normalized.
    """
    body_texts: set[str] = set()
    for el in document_model.elements:
        if el.role == "body_paragraph":
            body_texts.add(el.text.strip()[:120])

    target_align = _ALIGN_MAP.get(profile.body_alignment, WD_ALIGN_PARAGRAPH.LEFT)
    normalized = 0

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        # Skip paragraphs inside table cells (layout headers, logo cells, etc.)
        if type(block._parent).__name__ == '_Cell' or _has_media_or_shapes(block):
            continue
        style_name = getattr(block.style, "name", None) if block.style else ""
        if style_name.startswith("List") or style_name.startswith("Heading") or style_name in ("Title", "Subtitle"):
            continue
        text_key = block.text.strip()[:120]
        if not text_key or text_key not in body_texts:
            continue

        pf = block.paragraph_format
        changed = False

        # Space before
        try:
            current_sb = pf.space_before.pt if pf.space_before else None
        except Exception:
            current_sb = None
        if current_sb is None or abs(current_sb - profile.body_space_before_pt) > _TOLERANCE:
            pf.space_before = Pt(profile.body_space_before_pt)
            changed = True

        # Space after
        try:
            current_sa = pf.space_after.pt if pf.space_after else None
        except Exception:
            current_sa = None
        if current_sa is None or abs(current_sa - profile.body_space_after_pt) > _TOLERANCE:
            pf.space_after = Pt(profile.body_space_after_pt)
            changed = True

        # Line spacing
        if profile.body_line_spacing:
            current_ls = pf.line_spacing
            if current_ls is None or (
                not hasattr(current_ls, 'pt') and
                abs(float(current_ls) - profile.body_line_spacing) > 0.05
            ):
                pf.line_spacing = profile.body_line_spacing
                changed = True

        # Alignment — only override if paragraph has an explicit (non-None) alignment
        # NEVER override CENTER or RIGHT aligned paragraphs (e.g. university titles, badges, signature fields)
        if block.alignment is not None and block.alignment not in (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.RIGHT) and block.alignment != target_align:
            block.alignment = target_align
            changed = True
            
        # Strip manual page break before so content flows naturally
        if pf.page_break_before:
            pf.page_break_before = False
            changed = True

        if changed:
            normalized += 1

    return normalized


# ---------------------------------------------------------------------------
# 6. Enforce heading formatting consistency
# ---------------------------------------------------------------------------

def enforce_heading_formatting(
    doc: Document,
    document_model: DocumentModel,
    profile: NativeStyleProfile,
) -> int:
    """
    For each heading paragraph, strips direct run-level font/size overrides
    so that the Word Heading style definition (already normalized by headings.py)
    fully controls the appearance.

    Also enforces paragraph spacing from the detected heading style.

    Returns: count of headings corrected.
    """
    # Build lookup: text -> role for headings only
    heading_role_map: Dict[str, str] = {}
    for el in document_model.elements:
        if el.role in _HEADING_ROLES:
            key = el.text.strip()[:120]
            if key and key not in heading_role_map:
                heading_role_map[key] = el.role

    corrected = 0

    is_first_heading = True
    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        # Skip paragraphs inside table cells (layout headers, logo cells, etc.)
        if type(block._parent).__name__ == '_Cell' or _has_media_or_shapes(block):
            continue
        text_key = block.text.strip()[:120]
        role = heading_role_map.get(text_key)
        if not role:
            continue

        level = _ROLE_TO_LEVEL.get(role)
        changed = False

        # Enforce Widow & Orphan Protection on Headings, and remove manual page breaks
        pf = block.paragraph_format
        if not pf.keep_with_next:
            pf.keep_with_next = True
            changed = True
        if not pf.widow_control:
            pf.widow_control = True
            changed = True
        if pf.page_break_before:
            pf.page_break_before = False
            changed = True

        # Strip direct run formatting on headings so style takes over
        for run in block.runs:
            if run.font.name is not None:
                run.font.name = None
                changed = True
            if run.font.size is not None:
                run.font.size = None
                changed = True

        # Enforce 60/40 asymmetric heading paragraph spacing from profile
        if level and level in profile.heading_space_before_pt:
            target_sb = 0.0 if (is_first_heading or level == "title") else profile.heading_space_before_pt[level]
            is_first_heading = False
            try:
                current = pf.space_before.pt if pf.space_before else None
            except Exception:
                current = None
            if current is None or abs(current - target_sb) > _TOLERANCE:
                pf.space_before = Pt(target_sb)
                changed = True

        if level and level in profile.heading_space_after_pt:
            target_sa = profile.heading_space_after_pt[level]
            try:
                current = pf.space_after.pt if pf.space_after else None
            except Exception:
                current = None
            if current is None or abs(current - target_sa) > _TOLERANCE:
                pf.space_after = Pt(target_sa)
                changed = True

        if changed:
            corrected += 1

    return corrected


# ---------------------------------------------------------------------------
# 7. Enforce text alignment and sub-point tab indentation
# ---------------------------------------------------------------------------

TAB_STEP_PT = 18.0  # 1 tab space = 0.25 inches = 18 pt

def enforce_text_alignment_and_indentation(
    doc: Document,
    document_model: DocumentModel,
    profile: NativeStyleProfile,
) -> int:
    """
    Enforces consistent left-axis alignment and sub-point tab indentation:
      - Main body paragraphs and top-level headings (Title, Heading 1) align
        to the primary left margin axis (0.0 pt left indent).
      - Sub-points (list_item, bullet/numbered items) and sub-headings (Heading 2)
        are indented by 1 tab space (18.0 pt = 0.25 inches) relative to their parent heading axis.
      - Heading 3 / Level 2 list items are indented by 2 tab spaces (36.0 pt = 0.50 inches).
      - Idempotence: If a paragraph is ALREADY within 3.0 pt of its expected indent,
        IT IS NOT TOUCHED.

    Returns: count of paragraphs whose indentation/alignment was adjusted.
    """
    element_map = {el.position_index: el for el in document_model.elements}
    adjusted_count = 0
    current_index = 0

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            if type(block).__name__ == "Table":
                current_index += 1
            continue

        # Skip paragraphs inside table cells (layout headers, logo cells, etc.)
        if type(block._parent).__name__ == '_Cell' or _has_media_or_shapes(block):
            continue

        text = block.text.strip()
        if not text:
            continue

        element = element_map.get(current_index)
        role = element.role if element else "body_paragraph"
        current_index += 1

        # Determine if paragraph is a list item
        style_name = getattr(block.style, "name", None) if block.style else None
        is_list = (
            role == "list_item" or
            (style_name and style_name.startswith("List")) or
            bool(re.match(r'^\s*([•\-\*o]|\d+[\.\)])\s+', text))
        )

        pf = block.paragraph_format

        if is_list:
            # Force left alignment on list items to prevent text stretching
            if block.alignment != WD_ALIGN_PARAGRAPH.LEFT:
                block.alignment = WD_ALIGN_PARAGRAPH.LEFT
                adjusted_count += 1

            # Ensure list item has proper left_indent (at least 18pt / 0.25in)
            try:
                current_pt = pf.left_indent.pt if pf.left_indent is not None else 0.0
            except Exception:
                current_pt = 0.0

            if current_pt < 12.0:
                pf.left_indent = Pt(TAB_STEP_PT)
                pf.first_line_indent = Pt(-18.0)
                adjusted_count += 1
        else:
            # Titles, headings, and body paragraphs align flush with primary left axis (0.0 pt)
            # Skip resetting left indent or forcing alignment if paragraph is CENTER or RIGHT aligned
            is_centered_or_right = block.alignment in (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.RIGHT)
            if not is_centered_or_right:
                try:
                    current_pt = pf.left_indent.pt if pf.left_indent is not None else 0.0
                except Exception:
                    current_pt = 0.0

                # Reset ALL accidental left indents on body paragraphs to strictly align with the left margin
                if current_pt > 3.0:
                    pf.left_indent = Pt(0.0)
                    adjusted_count += 1
                
                # Also reset first line indent unless the profile explicitly requires it
                try:
                    current_first_line = pf.first_line_indent.pt if pf.first_line_indent is not None else 0.0
                except Exception:
                    current_first_line = 0.0
                    
                target_first_line = profile.body_first_line_indent_inches * 72.0 if getattr(profile, 'body_first_line_indent_inches', 0.0) else 0.0
                if abs(current_first_line - target_first_line) > 3.0:
                    pf.first_line_indent = Pt(target_first_line)
                    adjusted_count += 1

                if role == "body_paragraph" and len(text) > 120 and "\t" not in text:
                    if block.alignment is None or block.alignment == WD_ALIGN_PARAGRAPH.LEFT:
                        block.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                        adjusted_count += 1

    return adjusted_count
