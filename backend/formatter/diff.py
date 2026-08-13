"""
diff.py - Before/after change diff engine for the pixel-perfect formatter.

Takes snapshots of paragraph state before and after the formatting pipeline,
then produces a list of ChangeRecord objects describing exactly what changed
and why. This powers the "Changes Made" section in the Report page.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field, asdict
from typing import List, Optional, Dict

from docx.document import Document
from docx.text.paragraph import Paragraph
from docx.enum.text import WD_ALIGN_PARAGRAPH

from backend.parser.extractor import iter_block_items


# ---------------------------------------------------------------------------
# Data models
# ---------------------------------------------------------------------------

@dataclass
class ParaSnapshot:
    """State of a paragraph at a point in time."""
    index: int
    text_preview: str          # First 80 chars
    style_name: str
    font_name: Optional[str]
    font_size_pt: Optional[float]
    line_spacing: Optional[float]
    space_before_pt: Optional[float]
    space_after_pt: Optional[float]
    left_indent_pt: Optional[float]
    alignment: Optional[str]
    is_blank: bool

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class ChangeRecord:
    """A single formatting change that was applied."""
    paragraph_preview: str
    change_type: str           # "blank_removed", "font_fixed", "size_fixed",
                               # "spacing_fixed", "double_space", "heading_fixed", "indentation_fixed"
    old_value: str
    new_value: str
    rule: str                  # Human-readable explanation

    def to_dict(self) -> dict:
        return asdict(self)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_ALIGN_NAMES = {
    WD_ALIGN_PARAGRAPH.LEFT: "Left",
    WD_ALIGN_PARAGRAPH.CENTER: "Center",
    WD_ALIGN_PARAGRAPH.RIGHT: "Right",
    WD_ALIGN_PARAGRAPH.JUSTIFY: "Justified",
}

_CHANGE_TYPE_LABELS = {
    "blank_removed": "🗑️ Blank Line Removed",
    "font_fixed": "🔤 Font Corrected",
    "size_fixed": "📏 Font Size Fixed",
    "spacing_fixed": "↕️ Spacing Normalized",
    "double_space": "␣ Double Space Removed",
    "heading_fixed": "📌 Heading Normalized",
    "list_fixed": "• List Item Converted",
    "line_spacing_fixed": "📄 Line Spacing Fixed",
    "alignment_fixed": "⬛ Alignment Fixed",
    "indentation_fixed": "↳ Sub-point Indentation",
}


def _get_font_name(para: Paragraph) -> Optional[str]:
    for run in para.runs:
        if run.text.strip() and run.font.name:
            return run.font.name
    return None


def _get_font_size_pt(para: Paragraph) -> Optional[float]:
    for run in para.runs:
        if run.text.strip() and run.font.size is not None:
            try:
                return round(run.font.size.pt, 1)
            except Exception:
                pass
    return None


def _get_line_spacing(para: Paragraph) -> Optional[float]:
    pf = para.paragraph_format
    if pf.line_spacing is not None:
        val = pf.line_spacing
        if hasattr(val, 'pt'):
            return None
        return round(float(val), 2)
    return None


def _get_space_pt(para: Paragraph, attr: str) -> Optional[float]:
    pf = para.paragraph_format
    val = getattr(pf, attr, None)
    if val is not None:
        try:
            return round(val.pt, 1)
        except Exception:
            pass
    return None


def _get_left_indent_pt(para: Paragraph) -> Optional[float]:
    pf = para.paragraph_format
    if pf.left_indent is not None:
        try:
            return round(pf.left_indent.pt, 1)
        except Exception:
            pass
    return 0.0


def _get_alignment(para: Paragraph) -> Optional[str]:
    return _ALIGN_NAMES.get(para.alignment)


def _is_blank(para: Paragraph) -> bool:
    return not para.text.strip()


# ---------------------------------------------------------------------------
# Snapshot capture
# ---------------------------------------------------------------------------

def take_snapshots(doc: Document) -> List[ParaSnapshot]:
    """
    Capture the formatting state of every paragraph (including blank ones)
    in the document at the current moment.
    """
    snapshots: List[ParaSnapshot] = []
    idx = 0

    for block in iter_block_items(doc):
        if not isinstance(block, Paragraph):
            continue
        blank = _is_blank(block)
        snapshots.append(ParaSnapshot(
            index=idx,
            text_preview=block.text.strip()[:80] if not blank else "[BLANK]",
            style_name=getattr(block.style, "name", None) if block.style else "Normal",
            font_name=_get_font_name(block),
            font_size_pt=_get_font_size_pt(block),
            line_spacing=_get_line_spacing(block),
            space_before_pt=_get_space_pt(block, "space_before"),
            space_after_pt=_get_space_pt(block, "space_after"),
            left_indent_pt=_get_left_indent_pt(block),
            alignment=_get_alignment(block),
            is_blank=blank,
        ))
        idx += 1

    return snapshots


# ---------------------------------------------------------------------------
# Diff computation
# ---------------------------------------------------------------------------

def compute_diff(
    before: List[ParaSnapshot],
    after: List[ParaSnapshot],
) -> List[ChangeRecord]:
    """
    Compare before and after snapshots and produce a list of ChangeRecords.

    Strategy:
    - Match snapshots by text_preview (first 80 chars). Blank paragraphs in
      'before' that don't appear in 'after' are "blank_removed" changes.
    - For matched paragraphs, diff each attribute.
    """
    changes: List[ChangeRecord] = []

    # Index after snapshots by text_preview for fast lookup
    after_by_text: Dict[str, ParaSnapshot] = {}
    for snap in after:
        if not snap.is_blank and snap.text_preview not in after_by_text:
            after_by_text[snap.text_preview] = snap

    for b in before:
        # Blank paragraphs removed
        if b.is_blank:
            changes.append(ChangeRecord(
                paragraph_preview="[Empty Line]",
                change_type="blank_removed",
                old_value="[blank paragraph]",
                new_value="[removed]",
                rule="Blank paragraph deleted (pixel-perfect: no extra blank lines)",
            ))
            continue

        a = after_by_text.get(b.text_preview)
        if not a:
            continue  # Paragraph no longer exists (e.g. was a TOC placeholder) — skip

        preview = f'"{b.text_preview[:50]}…"' if len(b.text_preview) > 50 else f'"{b.text_preview}"'

        # Style name change (Heading / List item)
        if b.style_name != a.style_name:
            if "Heading" in a.style_name or "Title" in a.style_name:
                changes.append(ChangeRecord(
                    paragraph_preview=preview,
                    change_type="heading_fixed",
                    old_value=b.style_name,
                    new_value=a.style_name,
                    rule="Converted text to document Heading hierarchy style",
                ))
            elif "List" in a.style_name:
                changes.append(ChangeRecord(
                    paragraph_preview=preview,
                    change_type="list_fixed",
                    old_value=b.style_name,
                    new_value=a.style_name,
                    rule="Converted manual text list to native Word list style",
                ))

        # Font name
        if b.font_name and a.font_name and b.font_name != a.font_name:
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="font_fixed",
                old_value=b.font_name,
                new_value=a.font_name or "inherited",
                rule=f"Run font corrected to document's dominant font",
            ))

        # Font size
        if b.font_size_pt and a.font_size_pt and abs(b.font_size_pt - (a.font_size_pt or 0)) > 1.0:
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="size_fixed",
                old_value=f"{b.font_size_pt}pt",
                new_value=f"{a.font_size_pt}pt (inherited)" if a.font_size_pt else "inherited",
                rule="Font size deviation corrected to document dominant size",
            ))

        # Left Indentation (1 tab step = 18pt)
        if b.left_indent_pt is not None and a.left_indent_pt is not None:
            if abs((b.left_indent_pt or 0) - (a.left_indent_pt or 0)) > 3.0:
                old_str = f"{b.left_indent_pt or 0}pt"
                new_str = f"{a.left_indent_pt}pt" + (" (1 tab sub-point)" if a.left_indent_pt > 0 else " (Main axis)")
                rule_str = "Sub-point / sub-heading indented by 1 tab space from parent heading axis" if a.left_indent_pt > 0 else "Paragraph aligned to main left margin axis"
                changes.append(ChangeRecord(
                    paragraph_preview=preview,
                    change_type="indentation_fixed",
                    old_value=old_str,
                    new_value=new_str,
                    rule=rule_str,
                ))

        # Space before
        if (b.space_before_pt is not None and a.space_before_pt is not None and
                abs((b.space_before_pt or 0) - (a.space_before_pt or 0)) > 0.5):
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="spacing_fixed",
                old_value=f"Space before: {b.space_before_pt}pt",
                new_value=f"Space before: {a.space_before_pt}pt",
                rule="Paragraph spacing normalized to document dominant value",
            ))

        # Space after
        if (b.space_after_pt is not None and a.space_after_pt is not None and
                abs((b.space_after_pt or 0) - (a.space_after_pt or 0)) > 0.5):
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="spacing_fixed",
                old_value=f"Space after: {b.space_after_pt}pt",
                new_value=f"Space after: {a.space_after_pt}pt",
                rule="Paragraph spacing normalized to document dominant value",
            ))

        # Line spacing
        if (b.line_spacing and a.line_spacing and
                abs(b.line_spacing - a.line_spacing) > 0.05):
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="line_spacing_fixed",
                old_value=f"{b.line_spacing}x",
                new_value=f"{a.line_spacing}x",
                rule="Line spacing normalized to document dominant value",
            ))

        # Alignment
        if b.alignment and a.alignment and b.alignment != a.alignment:
            changes.append(ChangeRecord(
                paragraph_preview=preview,
                change_type="alignment_fixed",
                old_value=b.alignment,
                new_value=a.alignment,
                rule="Alignment normalized to document dominant alignment",
            ))

    return changes


# ---------------------------------------------------------------------------
# Persistence
# ---------------------------------------------------------------------------

def save_changes(session_dir: str, changes: List[ChangeRecord]) -> None:
    """Persist changes list as JSON to the session directory."""
    path = os.path.join(session_dir, "changes.json")
    with open(path, "w") as f:
        json.dump([c.to_dict() for c in changes], f, indent=2)


def load_changes(session_dir: str) -> List[dict]:
    """Load changes list from the session directory. Returns empty list if not found."""
    path = os.path.join(session_dir, "changes.json")
    if not os.path.exists(path):
        return []
    with open(path, "r") as f:
        return json.load(f)


def get_change_summary(changes: List[ChangeRecord]) -> Dict[str, int]:
    """Summarize change counts by type."""
    summary: Dict[str, int] = {}
    for c in changes:
        label = _CHANGE_TYPE_LABELS.get(c.change_type, c.change_type)
        summary[label] = summary.get(label, 0) + 1
    return summary
