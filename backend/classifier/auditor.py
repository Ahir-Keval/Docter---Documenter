import re
from typing import Dict, List, Any
import docx
from backend.parser.models import DocumentModel


def audit_document(doc_path: str, document_model: DocumentModel) -> Dict[str, Any]:
    """
    Scans the document before formatting and generates a diagnostic audit report
    including a Document Health Score (0-100) and specific flagged issues.
    """
    issues: List[Dict[str, Any]] = []
    deductions = 0

    try:
        doc = docx.Document(doc_path)
    except Exception as e:
        return {
            "health_score": 100,
            "issue_count": 0,
            "issues": [],
        }

    # 1. Check Font Family Consistency
    font_families = set()
    for p in doc.paragraphs:
        for run in p.runs:
            if run.font.name:
                font_families.add(run.font.name)

    if len(font_families) > 2:
        fonts_list = ", ".join(list(font_families)[:4])
        deductions += min(20, (len(font_families) - 1) * 5)
        issues.append({
            "id": "font_inconsistency",
            "severity": "warning",
            "title": "Mixed Typography & Fonts",
            "description": f"Found {len(font_families)} different font families ({fonts_list}). Best practice is 1-2 fonts.",
            "impact": "-15 Health Score",
        })

    # 2. Check Formatting Noise (Blank Paragraphs & Double Spaces)
    blank_paragraphs = sum(1 for p in doc.paragraphs if not p.text.strip())
    double_spaces = sum(1 for p in doc.paragraphs if "  " in p.text)

    if blank_paragraphs > 3 or double_spaces > 3:
        deductions += min(25, (blank_paragraphs // 2) * 3 + (double_spaces // 2) * 2)
        issues.append({
            "id": "spacing_noise",
            "severity": "warning",
            "title": "Unnecessary Spacing & Blank Lines",
            "description": f"Detected {blank_paragraphs} blank lines and {double_spaces} double spaces used for manual spacing.",
            "impact": "-15 Health Score",
        })

    # 3. Check Manual Bullet Lists vs Native Lists
    manual_bullets = 0
    bullet_symbols = set()
    for p in doc.paragraphs:
        text = p.text.strip()
        m = re.match(r"^([\*\-\•\>]|\d+[\.\)])\s+", text)
        if m:
            manual_bullets += 1
            bullet_symbols.add(m.group(1))

    if manual_bullets > 0:
        deductions += min(20, manual_bullets * 4)
        issues.append({
            "id": "manual_bullets",
            "severity": "info",
            "title": "Unformatted Manual Lists",
            "description": f"Found {manual_bullets} paragraphs typed with manual list symbols ({', '.join(bullet_symbols)}) instead of Word list styles.",
            "impact": "-10 Health Score",
        })

    # 4. Check Heading Hierarchy Gaps
    heading_levels = []
    for el in document_model.elements:
        if el.role and el.role.startswith("heading_"):
            try:
                lvl = int(el.role.split("_")[1])
                heading_levels.append(lvl)
            except ValueError:
                pass

    has_gap = False
    for i in range(len(heading_levels) - 1):
        if heading_levels[i + 1] > heading_levels[i] + 1:
            has_gap = True
            break

    if has_gap:
        deductions += 15
        issues.append({
            "id": "heading_gap",
            "severity": "warning",
            "title": "Skipped Heading Hierarchy Levels",
            "description": "Detected broken heading structure (e.g. Heading 1 followed directly by Heading 3).",
            "impact": "-15 Health Score",
        })

    # 5. Check Table Formatting
    unstyled_tables = 0
    for table in doc.tables:
        header_tr = table.rows[0]._tr.get_or_add_trPr() if table.rows else None
        if header_tr is None or not header_tr.xpath("w:tblHeader"):
            unstyled_tables += 1

    if unstyled_tables > 0:
        deductions += min(15, unstyled_tables * 5)
        issues.append({
            "id": "unstyled_tables",
            "severity": "info",
            "title": "Raw / Unstyled Tables",
            "description": f"Found {unstyled_tables} tables missing repeating headers and padded margins.",
            "impact": "-10 Health Score",
        })

    # Calculate final health score (capped between 25 and 100)
    health_score = max(25, 100 - deductions)

    return {
        "health_score": health_score,
        "issue_count": len(issues),
        "issues": issues,
    }
