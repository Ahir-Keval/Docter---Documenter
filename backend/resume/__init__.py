"""
Resume Formatting Module
Supports Mode A (Keep Original Layout) and Mode B (Professional Resume Template)
with strict content preservation and single-page pagination verification.
"""
from .config import RESUME_TEMPLATE_CONFIG, ResumeTemplateConfig
from .validator import extract_document_text_snapshot, validate_content_integrity
from .pagination import verify_page_count

__all__ = [
    "RESUME_TEMPLATE_CONFIG",
    "ResumeTemplateConfig",
    "extract_document_text_snapshot",
    "validate_content_integrity",
    "verify_page_count",
]
