from dataclasses import dataclass, field
from typing import Dict, Any, Optional

@dataclass
class TemplateConfig:
    name: str
    font_family: str
    body_font_size_pt: float
    heading_font_family: str
    heading_sizes_pt: Dict[str, float]
    heading_colors: Dict[str, str]
    margins_inches: Dict[str, float]
    alignment: str  # "left", "center", "right", "justify"
    toc_depth: int
    header_text: str = ""
    footer_text: str = "{page}"
    line_spacing: float = 1.5

    # Strict/pixel-perfect mode fields
    strict_mode: bool = False
    body_space_before_pt: float = 0.0     # Exact space BEFORE each body paragraph
    body_space_after_pt: float = 8.0      # Exact space AFTER each body paragraph
    first_line_indent_inches: float = 0.0 # First-line paragraph indent (0 = block style)
    preserve_bold_italic: bool = True     # Keep intentional bold/italic emphasis
