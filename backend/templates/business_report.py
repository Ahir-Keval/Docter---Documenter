from .base import TemplateConfig

BUSINESS_REPORT_TEMPLATE = TemplateConfig(
    name="Business Report",
    font_family="Calibri",
    body_font_size_pt=11.5,
    heading_font_family="Segoe UI Semibold",
    heading_sizes_pt={
        "title": 26.0,
        "heading_1": 20.0,
        "heading_2": 16.0,
        "heading_3": 13.0
    },
    heading_colors={
        "title": "2563EB", # Modern Blue
        "heading_1": "1E293B", # Slate 800
        "heading_2": "334155", # Slate 700
        "heading_3": "475569"  # Slate 600
    },
    margins_inches={
        "top": 1.0,
        "bottom": 1.0,
        "left": 1.25,
        "right": 1.25
    },
    alignment="left",
    toc_depth=3,
    header_text="CONFIDENTIAL - Internal Business Report",
    footer_text="Page {page}"
)
