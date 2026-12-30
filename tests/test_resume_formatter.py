"""
Automated tests for the Resume Formatting Feature (Mode A & Mode B).
"""
import os
import pytest
import docx
from docx.shared import Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from backend.resume.validator import extract_document_text_snapshot, validate_content_integrity
from backend.resume.ai_structure import extract_resume_structure_rule_based, validate_ai_resume_structure
from backend.resume.pipeline import run_resume_formatting_pipeline


def _build_messy_resume(path: str) -> None:
    doc = docx.Document()
    p_name = doc.add_paragraph("JANE DOE")
    p_name.runs[0].font.size = Pt(18)
    doc.add_paragraph("Senior Data Analyst")
    doc.add_paragraph("jane.doe@example.com | +1 555-0100 | Austin, TX")
    doc.add_paragraph("")
    doc.add_paragraph("")
    doc.add_paragraph("PROFESSIONAL SUMMARY")
    doc.add_paragraph("Detail-oriented analyst with 5+ years of SQL and Python experience.")
    doc.add_paragraph("EXPERIENCE")
    p_exp = doc.add_paragraph("Acme Corp — Analytics\tAustin, TX")
    p_exp.runs[0].bold = True
    doc.add_paragraph("Data Analyst | Jan 2021 - Present")
    doc.add_paragraph("• Built automated SQL pipelines reducing reporting time by 40%.")
    doc.add_paragraph("• Maintained data quality across 12 production tables.")
    doc.add_paragraph("EDUCATION")
    doc.add_paragraph("B.S. in Computer Science — State University\t2020")
    doc.save(path)


def test_mode_a_original_layout_preserves_content_and_cleans_blanks(tmp_path):
    in_path = str(tmp_path / "messy.docx")
    out_path = str(tmp_path / "out_a.docx")
    _build_messy_resume(in_path)

    res = run_resume_formatting_pipeline(in_path, out_path, resume_mode="original_layout", target_pages=1)
    assert res["template"] == "resume"
    assert res["resume_mode"] == "original_layout"
    assert res["content_preserved"] is True
    assert os.path.exists(out_path)

    out_doc = docx.Document(out_path)
    empty_count = sum(1 for p in out_doc.paragraphs if not p.text.strip())
    assert empty_count == 0


def test_mode_b_professional_template_styles_and_content(tmp_path):
    in_path = str(tmp_path / "messy.docx")
    out_path = str(tmp_path / "out_b.docx")
    _build_messy_resume(in_path)

    res = run_resume_formatting_pipeline(in_path, out_path, resume_mode="professional", target_pages=1)
    assert res["template"] == "resume"
    assert res["resume_mode"] == "professional"
    assert res["content_preserved"] is True
    if res["pagination_verified"]:
        assert res["page_count"] == 1

    out_doc = docx.Document(out_path)
    style_names = {s.name for s in out_doc.styles}
    assert "Resume Name" in style_names
    assert "Resume Section Heading" in style_names
    assert "Resume Bullet" in style_names


def test_content_integrity_validator_detects_missing_and_added_text(tmp_path):
    in_path = str(tmp_path / "orig.docx")
    mod_path = str(tmp_path / "mod.docx")
    _build_messy_resume(in_path)
    snap = extract_document_text_snapshot(in_path)

    doc = docx.Document(in_path)
    doc.paragraphs[-1].text = "Modified education text"
    doc.save(mod_path)

    is_valid, details = validate_content_integrity(snap, mod_path)
    assert is_valid is False
    assert details["missing_tokens_count"] > 0
    assert details["added_tokens_count"] > 0


def test_ai_structure_validation_rejects_invalid_and_duplicate_ids():
    valid_pids = {"p0", "p1", "p2", "p3"}
    raw = {
        "name_id": "p0",
        "title_id": "p0",  # duplicate
        "contact_ids": ["p1", "p999"],  # p999 unknown
        "sections": [{"type": "experience", "heading_id": "p2", "content_ids": ["p3", "p2"]}],
    }
    validated = validate_ai_resume_structure(raw, valid_pids)
    assert validated is not None
    assert validated["name_id"] == "p0"
    assert validated["title_id"] is None
    assert validated["contact_ids"] == ["p1"]
    assert validated["sections"][0]["content_ids"] == ["p3"]


def test_invalid_resume_mode_raises(tmp_path):
    in_path = str(tmp_path / "orig.docx")
    out_path = str(tmp_path / "out.docx")
    _build_messy_resume(in_path)
    with pytest.raises(ValueError):
        run_resume_formatting_pipeline(in_path, out_path, resume_mode="invalid_mode")
