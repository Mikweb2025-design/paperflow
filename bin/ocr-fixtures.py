#!/usr/bin/env python3
# SPDX-License-Identifier: CC0-1.0
"""Synthetic OCR fixtures. All text is fictional; raster font terms are in pdf-text/DEJAVU-LICENSE.txt."""
from pathlib import Path
from io import BytesIO
import json
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter
out=Path(__file__).resolve().parents[1]/'tests/fixtures/ocr';out.mkdir(parents=True,exist_ok=True)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',38)
lines=['Musterwerke Nord GmbH','Rechnung Nr MIXED-42','Datum 10.12.2026','Betrag 119,00 EUR','Zahlbar bis 24.12.2026','IMAGEPARTMARKER 67890']
image=Image.new('RGB',(1400,800),'white');draw=ImageDraw.Draw(image)
for i,line in enumerate(lines):draw.text((65,60+i*95),line,font=font,fill='black')
image.save(out/'image.png')
def page(c,kind):
 c.setFont('Helvetica',18)
 if kind=='digital':c.drawString(55,750,'DIGITALANCHOR 12345');c.drawString(55,710,'Invoice No DIGITAL-42 Amount 42.00 EUR')
 if kind in ['mixed','number']:c.drawString(55,750,'DIGITALANCHOR 12345' if kind=='mixed' else '1')
 if kind in ['image','mixed','number','hidden','hidden-partial']:c.drawImage(ImageReader(image),30,300,width=535,height=305)
 if kind in ['hidden','hidden-partial']:
  text=c.beginText(55,740);text.setTextRenderMode(3);text.setFont('Helvetica',18)
  for line in (lines if kind=='hidden' else ['Page 1']):text.textLine(line)
  c.drawText(text)
 c.showPage()
for name,kinds in {'digital':['digital'],'image':['image'],'mixed-page':['mixed'],'page-number-scan':['number'],'mixed-sequence':['digital','image','digital'],'blank':['blank'],'hidden-ocr':['hidden'],'hidden-partial':['hidden-partial']}.items():
 c=canvas.Canvas(str(out/(name+'.pdf')),pagesize=(595,842))
 for kind in kinds:page(c,kind)
 c.save()
r=PdfReader(out/'image.pdf');r.pages[0].rotate(90);w=PdfWriter();w.add_page(r.pages[0]);w.write(out/'rotated.pdf')
(out/'expected.json').write_text(json.dumps({'imageTokens':['Musterwerke','119,00','IMAGEPARTMARKER','67890'],'mixedTokens':['DIGITALANCHOR','12345','IMAGEPARTMARKER','67890'],'mixedSequencePages':3},indent=2)+'\n')
(out/'LICENSE.txt').write_text('Synthetic text, raster artwork and generator: CC0-1.0. No user documents. Not a FairScan export. Raster font: unmodified DejaVu Sans; see ../pdf-text/DEJAVU-LICENSE.txt.\n')
print(out)
