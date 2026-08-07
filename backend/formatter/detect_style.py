"""
detect_style.py - Detects a document's native formatting style.

Instead of imposing an external template (Times New Roman, Calibri, etc.),
this module analyzes what the document ALREADY uses and builds a NativeStyleProfile.
The strict formatter then uses this profile to find and fix outlier paragraphs,
ensuring every paragraph conforms to the document's own dominant style.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from typing import Dict, Optional

import docx
from docx.document import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

from backend.parser.models import DocumentModel, ElementModel
from backend.parser.extractor import iter_block_items
from docx.text.paragraph import Paragraph


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------

@dataclass
class NativeStyleProfile:
    """The detected dominant style of a document."""

    # Body text
    body_font: Optional[str]           # Most common font across body paragraphs
    body_font_size_pt: Optional[float] # Most common font size
    body_line_spacing: Optional[float] # Most common line spacing value
    body_space_before_pt: float        # Dominant space-before (pt) on body paras
    body_space_after_pt: float         # Dominant space-after (pt) on body paras
    body_alignment: str                # "left" / "justify" / "center"
    body_first_line_indent_inches: float  # 0.0 if no indent pattern found

    # Heading styles per level
    heading_fonts: Dict[str, Optional[str]]      # {"heading_1": "Times New Roman", ...}
    heading_sizes_pt: Dict[str, Optional[float]] # {"heading_1": 14.0, ...}
    heading_bold: Dict[str, bool]                # {"heading_1": True, ...}
    heading_space_before_pt: Dict[str, float]
    heading_space_after_pt: Dict[str, float]

    # Page layout
    margins_inches: Dict[str, float]   # top/bottom/left/right as floats

    # Diagnostics
    body_para_count: int = 0
    detected_from: str = "run sampling + style chain"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_ALIGN_MAP = {
    WD_ALIGN_PARAGRAPH.LEFT: "left",
    WD_ALIGN_PARAGRAPH.CENTER: "center",
    WD_ALIGN_PARAGRAPH.RIGHT: "right",
    WD_ALIGN_PARAGRAPH.JUSTIFY: "justify",
}


def _resolve_font_name(para: Paragraph, doc: Document) -> Optional[str]:
    """
    Resolve the effective font name for a paragraph.
    Walks: run.font.name -> style.font.name -> 'Normal' style -> theme default.
    """
    # 1. Check runs first
    for run in para.runs:
        if run.text.strip() and run.font.name:
            return run.font.name

    # 2. Check paragraph style chain
    style = para.style
    while style:
        if style.font and style.font.name:
            return style.font.name
        style = style.base_style  # type: ignore[attr-defined]

    # 3. Fall back to Normal
    try:
        normal = doc.styles["Normal"]
        if normal.font.name:
            return normal.font.name
    except Exception:
        pass

    return None


def _resolve_font_size_pt(para: Paragraph, doc: Document) -> Optional[float]:
    """Resolve effective font size (pt) for a paragraph via run -> style chain."""
    for run in para.runs:
        if run.text.strip() and run.font.size is not None:
            return round(run.font.size.pt, 1)

    style = para.style
    while style:
        if style.font and style.font.size is not None:
            return round(style.font.size.pt, 1)
        style = style.base_style  # type: ignore[attr-defined]

    try:
        normal = doc.styles["Normal"]
        if normal.font.size is not None:
            return round(normal.font.size.pt, 1)
    except Exception:
        pass

    return None


def _resolve_line_spacing(para: Paragraph, doc: Document) -> Optional[float]:
    """Resolve effective line spacing for a paragraph (dimensionless ratio or pt value)."""
    pf = para.paragraph_format
    if pf.line_spacing is not None:
        # python-docx returns either an Emu length (pt-based) or a float ratio
        val = pf.line_spacing
        if hasattr(val, 'pt'):
            # It's an absolute Emu — convert to pt and return as ratio relative to body size
            return None  # Absolute spacing — skip for ratio comparison
        return round(float(val), 2)

    style = para.style
    while style:
        spf = style.paragraph_format
        if spf and spf.line_spacing is not None:
            val = spf.line_spacing
            if hasattr(val, 'pt'):
                return None
            return round(float(val), 2)
        style = style.base_style  # type: ignore[attr-defined]

    return None


def _resolve_space_pt(para: Paragraph, attr: str, doc: Document) -> Optional[float]:
    """Resolve space_before or space_after in pt for a paragraph."""
    pf = para.paragraph_format
    val = getattr(pf, attr, None)
    if val is not None:
        try:
            return round(val.pt, 1)
        except Exception:
            pass

    style = para.style
    while style:
        spf = style.paragraph_format
        if spf:
            val = getattr(spf, attr, None)
            if val is not None:
                try:
                    return round(val.pt, 1)
                except Exception:
                    pass
        style = style.base_style  # type: ignore[attr-defined]

    return None


def _resolve_alignment(para: Paragraph, doc: Document) -> str:
    align = para.alignment
    if align in _ALIGN_MAP:
        return _ALIGN_MAP[align]

    style = para.style
    while style:
        spf = style.paragraph_format
        if spf and spf.alignment in _ALIGN_MAP:
            return _ALIGN_MAP[spf.alignment]
        style = style.base_style  # type: ignore[attr-defined]

    return "left"


def _resolve_first_line_indent_inches(para: Paragraph) -> float:
    pf = para.paragraph_format
    if pf.first_line_indent is not None:
        try:
            return round(pf.first_line_indent.inches, 3)
        except Exception:
            pass
    return 0.0


def _mode(counter: Counter, default=None):
    """Return the most common value in a Counter, or default if empty."""
    if not counter:
        return default
    return counter.most_common(1)[0][0]


# ---------------------------------------------------------------------------
# Heading style detection
# ---------------------------------------------------------------------------

def _detect_heading_styles(doc: Document) -> tuple[
    Dict[str, Optional[str]],
    Dict[str, Optional[float]],
    Dict[str, bool],
    Dict[str, float],
    Dict[str, float],
]:
    """
    Read heading formatting from Word's built-in Heading 1/2/3 style definitions.
    Falls back to scanning actual heading paragraphs if style has no direct spec.
    """
    fonts: Dict[str, Optional[str]] = {}
    sizes: Dict[str, Optional[float]] = {}
    bold: Dict[str, bool] = {}
    space_before: Dict[str, float] = {}
    space_after: Dict[str, float] = {}

    level_map = {"heading_1": "Heading 1", "heading_2": "Heading 2", "heading_3": "Heading 3"}

    for role, style_name in level_map.items():
        try:
            style = doc.styles[style_name]
            fonts[role] = style.font.name if style.font else None
            sizes[role] = round(style.font.size.pt, 1) if (style.font and style.font.size) else None
            bold[role] = bool(style.font.bold) if style.font else True

            pf = style.paragraph_format
            space_before[role] = round(pf.space_before.pt, 1) if pf and pf.space_before else 12.0
            space_after[role] = round(pf.space_after.pt, 1) if pf and pf.space_after else 6.0
        except (KeyError, AttributeError):
            fonts[role] = None
            sizes[role] = None
            bold[role] = True
            space_before[role] = 12.0
            space_after[role] = 6.0

    return fonts, sizes, bold, space_before, space_after


# ---------------------------------------------------------------------------
# Main detection function
# ---------------------------------------------------------------------------

def detect_native_style(doc: Document, document_model: DocumentModel) -> NativeStyleProfile:
    """
    Analyze the document to build a NativeStyleProfile representing its
    dominant formatting characteristics.

    Algorithm:
    1. Separate body paragraphs from headings using the classified document model.
    2. For each body paragraph, collect: font, size, line_spacing, space_before,
       space_after, alignment, first_line_indent.
    3. Use Counter.most_common() to find the dominant (mode) value for each attribute.
    4. Read heading styles from Word's built-in Heading style definitions.
    5. Read page margins from doc.sections[0].
    """
    import re
    # Build set of body paragraph texts for fast lookup
    body_texts: set[str] = set()
    for el in document_model.elements:
        if el.role == "body_paragraph":
            txt = el.text.strip()
            if not re.match(r'^\s*([•\-\*o]|\d+[\.\)])\s+', txt):
                body_texts.add(txt[:120])

    # Collect stats from actual paragraphs
    font_counter: Counter = Counter()
    size_counter: Counter = Counter()
    spacing_counter: Counter = Counter()
    space_before_counter: Counter = Counter()
    space_after_counter: Counter = Counter()
    align_counter: Counter = Counter()
    indent_counter: Counter = Counter()

    body_para_count = 0

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        text_key = block.text.strip()[:120]
        if not text_key or text_key not in body_texts:
            continue

        body_para_count += 1

        fn = _resolve_font_name(block, doc)
        if fn:
            font_counter[fn] += 1

        fs = _resolve_font_size_pt(block, doc)
        if fs:
            size_counter[fs] += 1

        ls = _resolve_line_spacing(block, doc)
        if ls:
            spacing_counter[ls] += 1

        sb = _resolve_space_pt(block, "space_before", doc)
        if sb is not None:
            space_before_counter[sb] += 1

        sa = _resolve_space_pt(block, "space_after", doc)
        if sa is not None:
            space_after_counter[sa] += 1

        al = _resolve_alignment(block, doc)
        align_counter[al] += 1

        ind = _resolve_first_line_indent_inches(block)
        indent_counter[round(ind, 3)] += 1

    # Determine dominant values
    dominant_font = _mode(font_counter)
    dominant_size = _mode(size_counter)
    dominant_spacing = _mode(spacing_counter, default=1.5)
    dominant_space_before = _mode(space_before_counter, default=0.0)
    dominant_space_after = _mode(space_after_counter, default=0.0)
    dominant_align = _mode(align_counter, default="left")
    dominant_indent = _mode(indent_counter, default=0.0)

    # Heading styles
    h_fonts, h_sizes, h_bold, h_space_before, h_space_after = _detect_heading_styles(doc)

    # Page margins
    margins: Dict[str, float] = {"top": 1.0, "bottom": 1.0, "left": 1.25, "right": 1.25}
    try:
        section = doc.sections[0]
        margins["top"] = round(section.top_margin.inches, 3)
        margins["bottom"] = round(section.bottom_margin.inches, 3)
        margins["left"] = round(section.left_margin.inches, 3)
        margins["right"] = round(section.right_margin.inches, 3)
    except Exception:
        pass

    return NativeStyleProfile(
        body_font=dominant_font,
        body_font_size_pt=dominant_size,
        body_line_spacing=dominant_spacing,
        body_space_before_pt=dominant_space_before if dominant_space_before is not None else 0.0,
        body_space_after_pt=dominant_space_after if dominant_space_after is not None else 0.0,
        body_alignment=dominant_align,
        body_first_line_indent_inches=dominant_indent if dominant_indent is not None else 0.0,
        heading_fonts=h_fonts,
        heading_sizes_pt=h_sizes,
        heading_bold=h_bold,
        heading_space_before_pt=h_space_before,
        heading_space_after_pt=h_space_after,
        margins_inches=margins,
        body_para_count=body_para_count,
        detected_from="statistical run sampling + style chain resolution",
    )
