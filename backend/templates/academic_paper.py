from .base import TemplateConfig

ACADEMIC_PAPER_TEMPLATE = TemplateConfig(
    name="Academic Paper",
    font_family="Times New Roman",
    body_font_size_pt=12.0,
    heading_font_family="Times New Roman",
    heading_sizes_pt={
        "title": 20.0,
        "heading_1": 16.0,
        "heading_2": 14.0,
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
    alignment="left", # Academic papers typically left-aligned
    line_spacing=2.0,
    toc_depth=0, # Academic papers often don't have TOCs unless very long
    header_text="",
    footer_text="{page}"
)
