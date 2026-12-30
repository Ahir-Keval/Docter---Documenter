from typing import Optional, List, Dict
from .base import TemplateConfig
from .business_report import BUSINESS_REPORT_TEMPLATE
from .academic_paper import ACADEMIC_PAPER_TEMPLATE
from .apa7 import APA7_TEMPLATE
from .ieee import IEEE_TEMPLATE
from .mla9 import MLA9_TEMPLATE

# Sentinel name for "use native/detected style" mode
NATIVE_TEMPLATE_NAME = "Native"


def get_template(name: str) -> Optional[TemplateConfig]:
    """
    Return a TemplateConfig for the given name.
    Returns None when name is 'Native' — signals the engine to detect
    and use the document's own native style instead.
    """
    if not name or name == NATIVE_TEMPLATE_NAME or "native" in name.lower():
        return None  # Native mode: detect from document

    name_lower = name.lower()
    if "apa" in name_lower:
        return APA7_TEMPLATE
    elif "ieee" in name_lower:
        return IEEE_TEMPLATE
    elif "mla" in name_lower:
        return MLA9_TEMPLATE
    elif "academic" in name_lower:
        return ACADEMIC_PAPER_TEMPLATE
    return BUSINESS_REPORT_TEMPLATE


def build_custom_template(
    font_family: str = "Calibri",
    line_spacing: float = 1.15,
    margin_inches: float = 1.0,
    accent_color: str = "1E3A8A",
    heading_font_family: Optional[str] = None,
    body_font_size_pt: float = 11.0,
    h1_size_pt: float = 16.0,
    h2_size_pt: float = 13.0,
) -> TemplateConfig:
    """Builds a dynamic TemplateConfig instance from custom user overrides."""
    h_font = heading_font_family or font_family
    clean_hex = accent_color.replace("#", "")
    h3_size = max(10.0, h2_size_pt - 1.5)
    return TemplateConfig(
        name="Custom Style",
        font_family=font_family,
        body_font_size_pt=body_font_size_pt,
        heading_font_family=h_font,
        heading_sizes_pt={"heading_1": h1_size_pt, "heading_2": h2_size_pt, "heading_3": h3_size},
        heading_colors={"heading_1": clean_hex, "heading_2": clean_hex, "heading_3": "374151"},
        margins_inches={"top": margin_inches, "bottom": margin_inches, "left": margin_inches, "right": margin_inches},
        alignment="left",
        toc_depth=3,
        line_spacing=line_spacing,
        strict_mode=True,
        body_space_before_pt=0.0,
        body_space_after_pt=6.0,
    )


def list_templates() -> List[Dict]:
    """Return metadata for all available templates (for API/frontend)."""
    return [
        {
            "id": NATIVE_TEMPLATE_NAME,
            "name": "Native (Keep My Style)",
            "description": "Detects your document's own fonts and spacing, then enforces them consistently. No external style imposed.",
            "available": True,
            "badge": "✨ Preserves Your Style",
        },
        {
            "id": "Business Report",
            "name": "Business Report",
            "description": "Professional Calibri-based styling with deep navy accents for corporate environments.",
            "available": True,
        },
        {
            "id": "APA 7th Edition",
            "name": "APA 7th Edition",
            "description": "Strict 1-inch margins, Times New Roman 12pt, double spacing, and standard APA heading levels.",
            "available": True,
            "badge": "🎓 Academic",
        },
        {
            "id": "IEEE Style",
            "name": "IEEE Style",
            "description": "Standard engineering publication format with compact spacing and Roman numbered headings.",
            "available": True,
            "badge": "⚡ Engineering",
        },
        {
            "id": "MLA 9th Edition",
            "name": "MLA 9th Edition",
            "description": "Humanities standard with 1-inch margins, 12pt Times New Roman, and half-inch paragraph indents.",
            "available": True,
            "badge": "📚 Humanities",
        },
        {
            "id": "Academic Paper",
            "name": "Academic Paper (General)",
            "description": "Classic Times New Roman layout adhering to standard university submission rules.",
            "available": True,
        },
        {
            "id": "Resume",
            "name": "Resume",
            "description": "Format your resume with Keep Original Layout or our compact single-page Professional Resume template.",
            "available": True,
            "badge": "📄 2 Modes",
        },
        {
            "id": "Technical Documentation",
            "name": "Technical Documentation",
            "description": "Monospace code block support with clear technical hierarchy.",
            "available": False,
        },
    ]
