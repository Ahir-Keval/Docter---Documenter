import docx
from docx.shared import Pt

doc = docx.Document()

# Messy title
p = doc.add_paragraph()
run = p.add_run("annual review 2024 - extremely messy document")
run.font.name = "Comic Sans MS"
run.font.size = Pt(24)
run.bold = True

# Messy heading 1
p2 = doc.add_paragraph()
run2 = p2.add_run("1.0 exEcutive SuMmarY")
run2.font.name = "Courier"
run2.font.size = Pt(18)
run2.bold = True

doc.add_paragraph("This is a normal paragraph but someone pasted it from a weird website so it has no formatting.")

# Messy list
doc.add_paragraph("- item one with a hyphen")
doc.add_paragraph("• item two with a bullet")
doc.add_paragraph("1. item three with a number")

# Messy heading 2
p3 = doc.add_paragraph()
run3 = p3.add_run("financial results")
run3.font.size = Pt(14)
run3.bold = True

# Messy table (just tabs or basic grid)
table = doc.add_table(rows=2, cols=2)
table.cell(0, 0).text = "Quarter"
table.cell(0, 1).text = "Revenue"
table.cell(1, 0).text = "Q1"
table.cell(1, 1).text = "$10,000"

doc.add_paragraph("End of document.")

doc.save("test_messy.docx")
print("test_messy.docx created.")
