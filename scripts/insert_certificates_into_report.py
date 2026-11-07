import os
import pypdfium2 as pdfium
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

# 1. Render certificates from PDF to high-res PNG
cert_dir = 'certificates'
png_dir = 'certificates/rendered_png'
os.makedirs(png_dir, exist_ok=True)

cert_files = {
    'saket_hcf': '1RUA24CSE0395_HCF_CERTIFICATE.pdf',
    'saket_hcda': '1RUA24CSE0395_HCDA_CERTIFICATE.pdf',
    'shreyash_hcf': '1RUA24CSE0447_HCF_Certificate.pdf',
    'shreyash_hcda': '1RUA24CSE0447_HCDA_Certificate_of_Completion.pdf',
    'skanda_hcf': 'HCF-certificate.pdf',
    'skanda_hcda': 'HCDA Ceritificate.pdf'
}

rendered_paths = {}
for key, fname in cert_files.items():
    pdf_path = os.path.join(cert_dir, fname)
    out_path = os.path.join(png_dir, f'{key}.png')
    pdf = pdfium.PdfDocument(pdf_path)
    img = pdf[0].render(scale=2.5).to_pil()
    img.save(out_path, format='PNG')
    rendered_paths[key] = os.path.abspath(out_path)
    print(f'Rendered {key}: {out_path} ({img.size})')

# 2. Open Bondflow_Report.docx
docx_path = 'documentsForCIE3/Bondflow_Report.docx'
doc = docx.Document(docx_path)

def set_cell_image(cell, img_path, width=Inches(3.0)):
    cell.text = ''
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run()
    r.add_picture(img_path, width=width)

def set_cell_caption(cell, caption_text):
    cell.text = ''
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(6)
    r = p.add_run(caption_text)
    r.font.name = 'Calibri'
    r.font.size = Pt(9.5)
    r.font.bold = True
    r.font.color.rgb = RGBColor(0x20, 0x20, 0x20)

# Table 18: Saket M (395)
t18 = doc.tables[18]
set_cell_image(t18.cell(0, 0), rendered_paths['saket_hcf'])
set_cell_image(t18.cell(0, 2), rendered_paths['saket_hcda'])
set_cell_caption(t18.cell(1, 0), "Figure 6: Hedera Certified Foundation (HCF) – Saket M")
set_cell_caption(t18.cell(1, 2), "Figure 7: Hedera Certified Developer Associate (HCDA) – Saket M")

# Table 19: Skanda C H
t19 = doc.tables[19]
set_cell_image(t19.cell(0, 0), rendered_paths['skanda_hcf'])
set_cell_image(t19.cell(0, 2), rendered_paths['skanda_hcda'])
set_cell_caption(t19.cell(1, 0), "Figure 8: Hedera Certified Foundation (HCF) – Skanda C H")
set_cell_caption(t19.cell(1, 2), "Figure 9: Hedera Certified Developer Associate (HCDA) – Skanda C H")

# Table 20: Shreyash A (447)
t20 = doc.tables[20]
set_cell_image(t20.cell(0, 0), rendered_paths['shreyash_hcf'])
set_cell_image(t20.cell(0, 2), rendered_paths['shreyash_hcda'])
set_cell_caption(t20.cell(1, 0), "Figure 10: Hedera Certified Foundation (HCF) – Shreyash A")
set_cell_caption(t20.cell(1, 2), "Figure 11: Hedera Certified Developer Associate (HCDA) – Shreyash A")

# Update student name headings above tables
for p in doc.paragraphs:
    if p.text.strip() == "Student 1: Saket":
        p.text = "Student 1: Saket M (1RUA24CSE0395)"
        p.runs[0].font.bold = True
        p.runs[0].font.name = "Calibri"
        p.runs[0].font.size = Pt(11)
    elif p.text.strip() == "Student 2: Skanda":
        p.text = "Student 2: Skanda C H (1RUA24CSE0463)"
        p.runs[0].font.bold = True
        p.runs[0].font.name = "Calibri"
        p.runs[0].font.size = Pt(11)
    elif p.text.strip() == "Student 3: Shreyash":
        p.text = "Student 3: Shreyash A (1RUA24CSE0447)"
        p.runs[0].font.bold = True
        p.runs[0].font.name = "Calibri"
        p.runs[0].font.size = Pt(11)

doc.save(docx_path)
print(f"Successfully inserted all 6 certificates into {docx_path}!")
