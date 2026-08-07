import docx
doc = docx.Document("test_formatted.docx")
for p in doc.paragraphs:
    runs_info = ", ".join([f"({r.text[:10]}... f:{r.font.name} s:{r.font.size.pt if r.font.size else 'None'} b:{r.bold})" for r in p.runs])
    print(f"[{p.style.name}] {p.text[:30]} -> Runs: {runs_info}")
