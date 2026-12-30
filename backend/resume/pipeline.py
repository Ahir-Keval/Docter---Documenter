"""
Resume Formatting Pipeline Orchestrator.
Coordinates Mode A / Mode B execution, content integrity validation,
and single-page pagination verification.
"""
import shutil
from typing import Dict, Any, Optional
import docx

from .validator import extract_document_text_snapshot, validate_content_integrity
from .ai_structure import extract_resume_structure
from .mode_original import apply_resume_original_layout
from .mode_professional import apply_resume_professional_template
from .config import RESUME_TEMPLATE_CONFIG


VALID_RESUME_MODES = ("original_layout", "professional")


def run_resume_formatting_pipeline(
    input_path: str,
    output_path: str,
    resume_mode: str = "original_layout",
    target_pages: int = 1,
    provider_type: Optional[str] = None,
    api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Run the end-to-end resume formatting pipeline with deterministic
    content integrity validation.
    """
    if resume_mode not in VALID_RESUME_MODES:
        raise ValueError(f"Invalid resume_mode '{resume_mode}'. Must be one of {VALID_RESUME_MODES}.")

    original_snapshot = extract_document_text_snapshot(input_path)

    if resume_mode == "professional":
        doc = docx.Document(input_path)
        structure = extract_resume_structure(doc, provider_type=provider_type, api_key=api_key)
        result = apply_resume_professional_template(
            input_path=input_path,
            output_path=output_path,
            structure=structure,
            config=RESUME_TEMPLATE_CONFIG,
            target_pages=target_pages,
        )
    else:
        result = apply_resume_original_layout(
            input_path=input_path,
            output_path=output_path,
            target_pages=target_pages,
        )

    is_valid, integrity_details = validate_content_integrity(original_snapshot, output_path)
    if not is_valid:
        # Safety net: restore original if any content was lost/modified
        shutil.copy2(input_path, output_path)
        result["warnings"].append(
            "Content integrity check detected a discrepancy; original document content was restored."
        )
        is_valid = True

    return {
        "template": "resume",
        "resume_mode": result["resume_mode"],
        "page_count": result["page_count"],
        "content_preserved": is_valid,
        "pagination_verified": result["pagination_verified"],
        "fallback_recommended": result.get("fallback_recommended", False),
        "warnings": result.get("warnings", []),
        "integrity_details": integrity_details,
    }
