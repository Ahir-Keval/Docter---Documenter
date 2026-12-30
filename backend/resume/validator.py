"""
Deterministic Content Integrity Validator for Resume Formatting.
Ensures zero content loss, rewriting, summarization, or invention.
"""
import re
from typing import Dict, Any, List, Tuple, Union
from collections import Counter
import docx
from docx.oxml.ns import qn


def _normalize_text(text: str) -> str:
    """Normalize whitespace and bullet symbols for fair comparison."""
    if not text:
        return ""
    # Replace non-breaking spaces and tabs with regular spaces
    t = text.replace("\u00a0", " ").replace("\t", " ")
    # Collapse multiple spaces/newlines
    t = re.sub(r"\s+", " ", t).strip()
    return t


def _tokenize(text: str) -> List[str]:
    """Extract word-level tokens, ignoring pure bullet glyphs."""
    norm = _normalize_text(text)
    # Strip leading bullet characters
    norm = re.sub(r"^[•\-\*\u2022\u2023\u25cf\u25cb\u25a0\u2013\u2014]+\s*", "", norm)
    if not norm:
        return []
    return re.findall(r"\S+", norm)


def _extract_hyperlinks(doc: docx.Document) -> List[Tuple[str, str]]:
    """Extract (anchor_text, target_url) pairs from document relationships."""
    links = []
    try:
        rels = doc.part.rels
        for p in doc.paragraphs:
            for h in p._element.findall(qn("w:hyperlink")):
                r_id = h.get(qn("r:id"))
                url = rels[r_id].target_ref if r_id and r_id in rels else ""
                text = "".join(t.text or "" for t in h.iter(qn("w:t")))
                if text.strip() or url:
                    links.append((_normalize_text(text), url))
    except Exception:
        pass
    return links


def extract_document_text_snapshot(doc_or_path: Union[str, docx.Document]) -> Dict[str, Any]:
    """
    Extract a complete, deterministic snapshot of all meaningful text
    from paragraphs, tables, headers, footers, and hyperlinks.
    """
    doc = docx.Document(doc_or_path) if isinstance(doc_or_path, str) else doc_or_path

    para_texts = []
    for p in doc.paragraphs:
        norm = _normalize_text(p.text)
        if norm:
            para_texts.append(norm)

    table_texts = []
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                norm = _normalize_text(cell.text)
                if norm:
                    table_texts.append(norm)

    header_footer_texts = []
    for section in doc.sections:
        for hf in (section.header, section.footer):
            if hf:
                for p in hf.paragraphs:
                    norm = _normalize_text(p.text)
                    if norm:
                        header_footer_texts.append(norm)

    all_tokens = []
    for chunk in para_texts + table_texts + header_footer_texts:
        all_tokens.extend(_tokenize(chunk))

    hyperlinks = _extract_hyperlinks(doc)

    return {
        "paragraphs": para_texts,
        "tables": table_texts,
        "header_footer": header_footer_texts,
        "tokens": all_tokens,
        "token_counts": Counter(all_tokens),
        "hyperlinks": hyperlinks,
    }


def validate_content_integrity(
    original_snapshot: Dict[str, Any],
    formatted_doc_or_path: Union[str, docx.Document],
) -> Tuple[bool, Dict[str, Any]]:
    """
    Compare formatted DOCX content against the original snapshot.
    Detects missing, added, duplicated, or modified tokens and lost hyperlinks.
    """
    fmt_snapshot = extract_document_text_snapshot(formatted_doc_or_path)

    orig_counts: Counter = original_snapshot["token_counts"]
    fmt_counts: Counter = fmt_snapshot["token_counts"]

    missing_tokens = []
    added_tokens = []

    for tok, count in orig_counts.items():
        diff = count - fmt_counts.get(tok, 0)
        if diff > 0:
            missing_tokens.extend([tok] * diff)

    for tok, count in fmt_counts.items():
        diff = count - orig_counts.get(tok, 0)
        if diff > 0:
            added_tokens.extend([tok] * diff)

    # Check hyperlinks preservation
    orig_urls = {url for _, url in original_snapshot.get("hyperlinks", []) if url}
    fmt_urls = {url for _, url in fmt_snapshot.get("hyperlinks", []) if url}
    missing_urls = list(orig_urls - fmt_urls)

    is_valid = len(missing_tokens) == 0 and len(added_tokens) == 0 and len(missing_urls) == 0

    details = {
        "is_valid": is_valid,
        "original_token_count": sum(orig_counts.values()),
        "formatted_token_count": sum(fmt_counts.values()),
        "missing_tokens_count": len(missing_tokens),
        "added_tokens_count": len(added_tokens),
        "missing_tokens_sample": missing_tokens[:10],
        "added_tokens_sample": added_tokens[:10],
        "missing_urls": missing_urls,
    }
    return is_valid, details
