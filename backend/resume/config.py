"""
Centralized configuration for the Professional Resume Template.
"""
from dataclasses import dataclass, field
from typing import Dict, Any


@dataclass
class ResumeTemplateConfig:
    name: str = "Professional Resume"
    font_family: str = "Calibri"
    fallback_fonts: tuple = ("Carlito", "Arial", "Liberation Sans", "DejaVu Sans")
    body_font_size: float = 10.0
    bullet_font_size: float = 9.5
    name_font_size: float = 22.0
    title_font_size: float = 11.5
    section_heading_font_size: float = 11.0
    contact_font_size: float = 9.5
    meta_font_size: float = 9.5
    accent_color: str = "203E69"
    body_color: str = "222222"
    muted_color: str = "4B5563"
    margin_top: float = 0.45
    margin_bottom: float = 0.45
    margin_left: float = 0.6
    margin_right: float = 0.6
    line_spacing: float = 1.05
    paragraph_spacing: float = 2.0
    section_spacing: float = 5.0
    bullet_spacing: float = 1.5
    target_pages: int = 1
    page_width_inches: float = 8.5
    page_height_inches: float = 11.0

    # Readability floor limits for single-page optimization
    min_body_font_size: float = 8.5
    min_bullet_font_size: float = 8.5
    min_section_heading_font_size: float = 9.5
    min_margin_top_bottom: float = 0.32
    min_margin_left_right: float = 0.42
    min_line_spacing: float = 0.95

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "font_family": self.font_family,
            "body_font_size": self.body_font_size,
            "bullet_font_size": self.bullet_font_size,
            "name_font_size": self.name_font_size,
            "title_font_size": self.title_font_size,
            "section_heading_font_size": self.section_heading_font_size,
            "contact_font_size": self.contact_font_size,
            "accent_color": self.accent_color,
            "body_color": self.body_color,
            "margin_top": self.margin_top,
            "margin_bottom": self.margin_bottom,
            "margin_left": self.margin_left,
            "margin_right": self.margin_right,
            "line_spacing": self.line_spacing,
            "paragraph_spacing": self.paragraph_spacing,
            "section_spacing": self.section_spacing,
            "target_pages": self.target_pages,
        }


RESUME_TEMPLATE_CONFIG = ResumeTemplateConfig()
