from typing import Dict, Any
from backend.parser.models import DocumentModel

def generate_summary(document_model: DocumentModel, elapsed_time_s: float = 0.0) -> Dict[str, Any]:
    stats = {}
    for el in document_model.elements:
        role = el.role or "unknown"
        stats[role] = stats.get(role, 0) + 1
        
    total_headings = sum(stats.get(k, 0) for k in ["title", "heading_1", "heading_2", "heading_3"])
    
    return {
        "pages_processed": -1, # We don't accurately know pagination without rendering, could count pdftoppm outputs
        "paragraphs_formatted": stats.get("body_paragraph", 0) + total_headings,
        "headings_detected": total_headings,
        "tables_improved": stats.get("table", 0),
        "lists_fixed": stats.get("list_item", 0),
        "formatting_time_s": round(elapsed_time_s, 2)
    }
