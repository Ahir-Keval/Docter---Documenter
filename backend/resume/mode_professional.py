"""
Mode B: Professional Resume Template
Reproduces the clean, compact single-page visual design of the reference PDF
using reusable Word styles and strictly preserving all original resume content.
"""
import copy
import re
from typing import Dict, Any, List, Optional, Tuple
import docx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from .config import ResumeTemplateConfig, RESUME_TEMPLATE_CONFIG
from .pagination import verify_page_count


def _hex_to_rgb(hex_str: str) -> RGBColor:
    h = hex_str.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _ensure_resume_styles(doc: docx.Document, cfg: ResumeTemplateConfig) -> None:
    """Create reusable Word styles for the Professional Resume template."""
    styles = doc.styles
    accent = _hex_to_rgb(cfg.accent_color)
    body_rgb = _hex_to_rgb(cfg.body_color)

    style_defs = [
        ("Resume Name", cfg.name_font_size, True, accent, WD_ALIGN_PARAGRAPH.CENTER, 0, 2),
        ("Resume Professional Title", cfg.title_font_size, True, body_rgb, WD_ALIGN_PARAGRAPH.CENTER, 0, 2),
        ("Resume Contact Information", cfg.contact_font_size, False, _hex_to_rgb(cfg.muted_color), WD_ALIGN_PARAGRAPH.CENTER, 0, 4),
        ("Resume Section Heading", cfg.section_heading_font_size, True, accent, WD_ALIGN_PARAGRAPH.LEFT, cfg.section_spacing, 2),
        ("Resume Entry Heading", cfg.body_font_size, True, body_rgb, WD_ALIGN_PARAGRAPH.LEFT, 2, 1),
        ("Resume Entry Metadata", cfg.meta_font_size, False, _hex_to_rgb(cfg.muted_color), WD_ALIGN_PARAGRAPH.LEFT, 0, 1.5),
        ("Resume Body", cfg.body_font_size, False, body_rgb, WD_ALIGN_PARAGRAPH.LEFT, 0, cfg.paragraph_spacing),
        ("Resume Bullet", cfg.bullet_font_size, False, body_rgb, WD_ALIGN_PARAGRAPH.LEFT, 0, cfg.bullet_spacing),
        ("Resume Education Entry", cfg.body_font_size, False, body_rgb, WD_ALIGN_PARAGRAPH.LEFT, 1, 1.5),
        ("Resume Certification Entry", cfg.body_font_size, False, body_rgb, WD_ALIGN_PARAGRAPH.LEFT, 1, 1.5),
    ]

    for name, size_pt, bold, color, align, sb, sa in style_defs:
        if name in styles:
            st = styles[name]
        else:
            st = styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        st.font.name = cfg.font_family
        st.font.size = Pt(size_pt)
        st.font.bold = bold
        st.font.color.rgb = color
        st.paragraph_format.alignment = align
        st.paragraph_format.space_before = Pt(sb)
        st.paragraph_format.space_after = Pt(sa)
        st.paragraph_format.line_spacing = cfg.line_spacing


def _add_bottom_border(paragraph, color_hex: str = "203E69", sz: str = "6") -> None:
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = pPr.find(qn("w:pBdr"))
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.append(pBdr)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), sz)
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), color_hex)
    pBdr.append(bottom)


def _clear_direct_para_formatting(p, align=None) -> None:
    """Reset direct paragraph overrides so the assigned Resume style takes full effect."""
    pf = p.paragraph_format
    pf.alignment = align
    pf.left_indent = None
    pf.right_indent = None
    pf.first_line_indent = None
    pf.space_before = None
    pf.space_after = None
    pf.line_spacing = None
def _set_right_tab_stop(paragraph, width_inches: float) -> None:
    paragraph.paragraph_format.tab_stops.clear_all()
    paragraph.paragraph_format.tab_stops.add_tab_stop(
        Inches(width_inches), WD_TAB_ALIGNMENT.RIGHT
    )


def _style_runs(paragraph, font_family: str, size_pt: float, color: RGBColor, force_bold: Optional[bool] = None) -> None:
    for r in paragraph.runs:
        r.font.name = font_family
        r.font.size = Pt(size_pt)
        if force_bold is not None:
            r.font.bold = force_bold
        # Preserve hyperlink blue/underline if inside w:hyperlink
        if r._element.getparent().tag != qn("w:hyperlink"):
            r.font.color.rgb = color


def _apply_template_styles_to_doc(
    doc: docx.Document,
    structure: Dict[str, Any],
    cfg: ResumeTemplateConfig,
) -> None:
    _ensure_resume_styles(doc, cfg)

    # Configure page size and margins
    content_width = cfg.page_width_inches - cfg.margin_left - cfg.margin_right
    for section in doc.sections:
        section.page_width = Inches(cfg.page_width_inches)
        section.page_height = Inches(cfg.page_height_inches)
        section.top_margin = Inches(cfg.margin_top)
        section.bottom_margin = Inches(cfg.margin_bottom)
        section.left_margin = Inches(cfg.margin_left)
        section.right_margin = Inches(cfg.margin_right)

    # Remove empty paragraphs and manual page breaks first
    for p in list(doc.paragraphs):
        has_drawing = bool(p._element.findall(f".//{qn('w:drawing')}"))
        if not p.text.strip() and not has_drawing:
            p._element.getparent().remove(p._element)
            continue
        if p.paragraph_format.page_break_before:
            p.paragraph_format.page_break_before = False
        for br in p._element.findall(f".//{qn('w:br')}"):
            if br.get(qn("w:type")) == "page":
                br.getparent().remove(br)

    # Build pid -> paragraph map from remaining paragraphs?
    # Note: structure pids were indexed before removing blank paragraphs,
    # so we map by text or re-index carefully. Let's map by original index if possible,
    # or match via structure. Better: apply styles BEFORE removing blank paragraphs!
    # Wait: we already removed blank paragraphs above. Let's re-extract structure if needed,
    # or simply match by paragraph object. Let's use structure on the cleaned doc!
    from .ai_structure import extract_resume_structure_rule_based
    clean_struct = extract_resume_structure_rule_based(doc)

    accent = _hex_to_rgb(cfg.accent_color)
    body_rgb = _hex_to_rgb(cfg.body_color)
    muted_rgb = _hex_to_rgb(cfg.muted_color)

    p_map = {f"p{i}": p for i, p in enumerate(doc.paragraphs)}

    # Name
    if clean_struct.get("name_id") in p_map:
        p = p_map[clean_struct["name_id"]]
        p.style = doc.styles["Resume Name"]
        _clear_direct_para_formatting(p, WD_ALIGN_PARAGRAPH.CENTER)
        _style_runs(p, cfg.font_family, cfg.name_font_size, accent, force_bold=True)

    # Professional Title
    if clean_struct.get("title_id") in p_map:
        p = p_map[clean_struct["title_id"]]
        p.style = doc.styles["Resume Professional Title"]
        _clear_direct_para_formatting(p, WD_ALIGN_PARAGRAPH.CENTER)
        _style_runs(p, cfg.font_family, cfg.title_font_size, body_rgb, force_bold=True)

    # Contact Info
    for cid in clean_struct.get("contact_ids", []):
        if cid in p_map:
            p = p_map[cid]
            p.style = doc.styles["Resume Contact Information"]
            _clear_direct_para_formatting(p, WD_ALIGN_PARAGRAPH.CENTER)
            _style_runs(p, cfg.font_family, cfg.contact_font_size, muted_rgb)

    # Sections
    for sec in clean_struct.get("sections", []):
        hid = sec.get("heading_id")
        if hid and hid in p_map:
            hp = p_map[hid]
            hp.style = doc.styles["Resume Section Heading"]
            _clear_direct_para_formatting(hp, WD_ALIGN_PARAGRAPH.LEFT)
            hp.paragraph_format.keep_with_next = True
            _add_bottom_border(hp, cfg.accent_color, sz="6")
            _style_runs(hp, cfg.font_family, cfg.section_heading_font_size, accent, force_bold=True)
            for r in hp.runs:
                r.font.all_caps = True

        sec_type = sec.get("type", "other")
        for cid in sec.get("content_ids", []):
            if cid not in p_map:
                continue
            cp = p_map[cid]
            txt = cp.text.strip()
            has_numPr = cp._p.pPr is not None and cp._p.pPr.find(qn("w:numPr")) is not None
            is_bullet = bool(re.match(r"^[•\-\*\u2022]\s+", txt)) or has_numPr or (
                cp.style and cp.style.name and "list" in cp.style.name.lower()
            )
            if is_bullet:
                cp.style = doc.styles["Resume Bullet"]
                _clear_direct_para_formatting(cp, WD_ALIGN_PARAGRAPH.LEFT)
                cp.paragraph_format.left_indent = Inches(0.22)
                cp.paragraph_format.first_line_indent = Inches(-0.14)
                # Ensure visible bullet dot if Word numbering (w:numPr) was used
                if has_numPr and cp._p.pPr is not None:
                    numPr = cp._p.pPr.find(qn("w:numPr"))
                    if numPr is not None:
                        cp._p.pPr.remove(numPr)
                if not re.match(r"^[•\-\*\u2022]\s+", cp.text.strip()) and cp.runs:
                    cp.runs[0].text = "• " + cp.runs[0].text.lstrip()
                _style_runs(cp, cfg.font_family, cfg.bullet_font_size, body_rgb)
            elif sec_type == "education":
                cp.style = doc.styles["Resume Education Entry"]
                _clear_direct_para_formatting(cp, WD_ALIGN_PARAGRAPH.LEFT)
                _set_right_tab_stop(cp, content_width)
                _style_runs(cp, cfg.font_family, cfg.body_font_size, body_rgb)
            elif sec_type == "certifications":
                cp.style = doc.styles["Resume Certification Entry"]
                _clear_direct_para_formatting(cp, WD_ALIGN_PARAGRAPH.LEFT)
                cp.paragraph_format.keep_with_next = False
                _style_runs(cp, cfg.font_family, cfg.body_font_size, body_rgb)
            else:
                cp.style = doc.styles["Resume Body"]
                _clear_direct_para_formatting(cp, WD_ALIGN_PARAGRAPH.LEFT)
                # Convert 3+ consecutive spaces in entry lines into a right-aligned tab
                if re.search(r"\S\s{3,}\S", cp.text):
                    for r in cp.runs:
                        r.text = re.sub(r"\s{3,}", "\t", r.text)
                if "\t" in cp.text:
                    _set_right_tab_stop(cp, content_width)
                _style_runs(cp, cfg.font_family, cfg.body_font_size, body_rgb)


def apply_resume_professional_template(
    input_path: str,
    output_path: str,
    structure: Dict[str, Any],
    config: Optional[ResumeTemplateConfig] = None,
    target_pages: int = 1,
) -> Dict[str, Any]:
    """
    Execute Mode B (Professional Resume Template) on input_path and save to output_path.
    Runs controlled single-page optimization and verifies page count.
    """
    cfg = copy.deepcopy(config or RESUME_TEMPLATE_CONFIG)
    cfg.target_pages = target_pages
    warnings: List[str] = []

    doc = docx.Document(input_path)
    _apply_template_styles_to_doc(doc, structure, cfg)
    doc.save(output_path)

    page_count, verified, method = verify_page_count(output_path)

    # Controlled optimization sequence if overflowing
    opt_steps = [
        {"paragraph_spacing": 1.0, "bullet_spacing": 0.5, "section_spacing": 3.5},
        {"line_spacing": 1.0},
        {"margin_top": 0.35, "margin_bottom": 0.35, "margin_left": 0.48, "margin_right": 0.48},
        {"body_font_size": 9.5, "bullet_font_size": 9.0, "section_heading_font_size": 10.5},
        {"body_font_size": 9.0, "bullet_font_size": 8.5, "section_heading_font_size": 10.0, "line_spacing": 0.96},
    ]

    if verified and page_count > target_pages:
        for overrides in opt_steps:
            for k, v in overrides.items():
                setattr(cfg, k, v)
            doc = docx.Document(input_path)
            _apply_template_styles_to_doc(doc, structure, cfg)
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
        "resume_mode": "professional",
        "page_count": page_count,
        "pagination_verified": verified,
        "pagination_method": method,
        "fallback_recommended": False,
        "warnings": warnings,
    }
