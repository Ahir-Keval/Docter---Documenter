import docx
import os
from typing import Dict, Any, Optional

from backend.parser.models import DocumentModel
from backend.parser.extractor import extract_document
from backend.classifier.rule_based import classify_elements
from backend.templates import get_template
from backend.formatter.pre_process import split_merged_paragraphs
from backend.formatter.typography import apply_typography
from backend.formatter.headings import apply_headings
from backend.formatter.lists import apply_lists
from backend.formatter.tables import apply_tables
from backend.formatter.layout import apply_layout
from backend.formatter.toc_fields import add_toc, add_page_numbers

from backend.formatter.outline import apply_outline_numbering
from backend.formatter.figures import apply_figures
from backend.formatter.containers import apply_containers


def run_formatting_pipeline(
    input_path: str,
    output_path: str,
    document_model: DocumentModel,
    plan: Dict[str, Any],
    template_name: str,
    strict_mode: bool = False,
    session_dir: Optional[str] = None,
    custom_template: Optional[Any] = None,
):
    """
    Executes the approved formatting plan against the document.
    """
    doc = docx.Document(input_path)
    if custom_template is not None:
        template = custom_template
    else:
        template = get_template(template_name)  # None = native mode
    use_native = (template is None or template_name == "Native" or (hasattr(template, 'name') and template.name == "Native"))

    enabled_items = {item["id"] for item in plan.get("items", []) if item.get("enabled", True)}

    from backend.formatter.diff import (
        take_snapshots,
        compute_diff,
        save_changes,
    )

    # 0. Snapshot BEFORE any transformations
    snapshot_before = take_snapshots(doc)

    # 1. Detect native style profile (needed for both strict + native template modes)
    from backend.formatter.detect_style import detect_native_style, NativeStyleProfile
    native_profile = detect_native_style(doc, document_model)

    # 2. Apply heading styles (structural — apply when explicit template is used or fix_headings enabled)
    if not use_native and "fix_headings" in enabled_items:
        apply_headings(doc, document_model)

    # 2b. Optional: Multi-level outline numbering (1.0, 1.1, 1.1.1)
    if "auto_number_headings" in enabled_items or "outline_numbering" in enabled_items:
        apply_outline_numbering(doc, document_model)

    # 3. Apply list styles
    if "fix_lists" in enabled_items:
        apply_lists(doc, document_model)

    # 4. Table styles, Figure centering, and Containers (Callouts, Quotes, References)
    apply_tables(doc, document_model, template)
    apply_figures(doc, document_model)
    apply_containers(doc, document_model)

    # 5. Strict/pixel-perfect cleanup
    is_strict = strict_mode or ("strict_cleanup" in enabled_items)
    if is_strict:
        from backend.formatter.strict import (
            remove_blank_paragraphs,
            remove_double_spaces,
            normalize_text_content,
            strip_outlier_run_formatting,
            enforce_body_paragraph_formatting,
            enforce_heading_formatting,
            enforce_text_alignment_and_indentation,
        )

        remove_blank_paragraphs(doc)
        remove_double_spaces(doc)
        normalize_text_content(doc)

        if template is not None and not use_native:
            active_profile = NativeStyleProfile(
                body_font=template.font_family,
                body_font_size_pt=template.body_font_size_pt,
                body_line_spacing=template.line_spacing,
                body_space_before_pt=template.body_space_before_pt,
                body_space_after_pt=template.body_space_after_pt,
                body_alignment=template.alignment,
                body_first_line_indent_inches=0.0,
                heading_fonts={"title": template.heading_font_family, "heading_1": template.heading_font_family, "heading_2": template.heading_font_family, "heading_3": template.heading_font_family},
                heading_sizes_pt=template.heading_sizes_pt,
                heading_bold={"title": True, "heading_1": True, "heading_2": True, "heading_3": True},
                heading_space_before_pt={"title": 0.0, "heading_1": 16.0, "heading_2": 12.0, "heading_3": 10.0},
                heading_space_after_pt={"title": 12.0, "heading_1": 6.0, "heading_2": 4.0, "heading_3": 4.0},
                margins_inches=template.margins_inches,
            )
        else:
            active_profile = native_profile

        if not use_native:
            strip_outlier_run_formatting(doc, document_model, active_profile)
            enforce_body_paragraph_formatting(doc, document_model, active_profile)
            enforce_heading_formatting(doc, document_model, active_profile)
        enforce_text_alignment_and_indentation(doc, document_model, active_profile)

    # 6. Apply external template typography + layout (AFTER ALL CLEANUP SO FONT SIZES REMAIN FINAL!)
    if not use_native and "apply_template" in enabled_items and template is not None:
        apply_typography(doc, document_model, template)
        apply_layout(doc, document_model, template)
    elif use_native:
        _apply_native_layout(doc, native_profile)

    # Snapshot AFTER and compute diff
    snapshot_after = take_snapshots(doc)
    changes = compute_diff(snapshot_before, snapshot_after)

    if session_dir:
        save_changes(session_dir, changes)

    # 7. Table of Contents
    toc_depth = template.toc_depth if template else 3
    if "add_toc" in enabled_items:
        add_toc(doc, depth=toc_depth)

    # 8. Page numbers
    doc.save(output_path)

    # 9. Pre-generate PDF for instant downloads
    if session_dir and os.path.exists(output_path):
        try:
            from backend.exporter.converter import convert_docx_to_pdf
            pdf_path = os.path.join(session_dir, "formatted.pdf")
            convert_docx_to_pdf(output_path, pdf_path)
        except Exception as e:
            print(f"PDF pre-generation notice: {e}")


def _apply_native_layout(doc, native_profile) -> None:
    """
    In native mode, apply ONLY the margins that were already in the document
    (so they remain unchanged). This is effectively a no-op unless we detect
    the margins need fixing, but we keep this as an extension point.
    """
    from docx.shared import Inches
    try:
        for section in doc.sections:
            section.top_margin = Inches(native_profile.margins_inches.get("top", 1.0))
            section.bottom_margin = Inches(native_profile.margins_inches.get("bottom", 1.0))
            section.left_margin = Inches(native_profile.margins_inches.get("left", 1.25))
            section.right_margin = Inches(native_profile.margins_inches.get("right", 1.25))
    except Exception:
        pass  # Margin application is best-effort in native mode
