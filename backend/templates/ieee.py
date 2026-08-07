from .base import TemplateConfig

IEEE_TEMPLATE = TemplateConfig(
    name="IEEE Style",
    font_family="Times New Roman",
    body_font_size_pt=10.0,
    heading_font_family="Times New Roman",
    heading_sizes_pt={
        "title": 24.0,
        "heading_1": 12.0,
        "heading_2": 10.0,
        "heading_3": 10.0
    },
    heading_colors={
        "title": "000000",
        "heading_1": "000000",
        "heading_2": "000000",
        "heading_3": "000000"
    },
    margins_inches={
        "top": 0.75,
        "bottom": 0.75,
        "left": 0.75,
        "right": 0.75
    },
    alignment="left",
    toc_depth=3,
    header_text="",
    footer_text="{page}",
    line_spacing=1.15,
    strict_mode=True,
    body_space_before_pt=0.0,
    body_space_after_pt=4.0,
    first_line_indent_inches=0.25,
    preserve_bold_italic=True,
)
