import os
from backend.parser.extractor import extract_document
from backend.classifier.rule_based import classify_elements
from backend.formatter.engine import run_formatting_pipeline

doc_path = "test_messy.docx"
out_path = "test_formatted.docx"

document_model = extract_document(doc_path)
document_model.elements = classify_elements(document_model.elements)

for el in document_model.elements:
    print(f"Role: {el.role}, Text: {el.text[:30]}")

plan = {
    "items": [
        {"id": "apply_template", "enabled": True},
        {"id": "fix_headings", "enabled": True},
        {"id": "fix_lists", "enabled": True},
        {"id": "add_toc", "enabled": True},
        {"id": "add_page_numbers", "enabled": True}
    ]
}

run_formatting_pipeline(
    input_path=doc_path, 
    output_path=out_path, 
    document_model=document_model, 
    plan=plan, 
    template_name="Business Report"
)
print("Formatting complete.")
