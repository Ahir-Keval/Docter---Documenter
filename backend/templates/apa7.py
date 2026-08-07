from .base import TemplateConfig

APA7_TEMPLATE = TemplateConfig(
    name="APA 7th Edition",
    font_family="Times New Roman",
    body_font_size_pt=12.0,
    heading_font_family="Times New Roman",
    heading_sizes_pt={
        "title": 12.0,
        "heading_1": 12.0,
        "heading_2": 12.0,
        "heading_3": 12.0
    },
    heading_colors={
        "title": "000000",
        "heading_1": "000000",
        "heading_2": "000000",
        "heading_3": "000000"
    },
    margins_inches={
        "top": 1.0,
        "bottom": 1.0,
        "left": 1.0,
        "right": 1.0
    },
    alignment="left",
    toc_depth=3,
    header_text="",
    footer_text="{page}",
    line_spacing=2.0,
    strict_mode=True,
    body_space_before_pt=0.0,
    body_space_after_pt=0.0,
    first_line_indent_inches=0.5,
    preserve_bold_italic=True,
)
