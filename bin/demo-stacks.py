#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Two fictional batch scans for the Stack Splitter: one PDF with several documents separated by Paperflow separator sheets,
one without separators (sender changes and "page 1 of N" restarts only).  Needs fpdf2.
  bin/demo-stacks.py [outdir]   (default /tmp/pf-stacks)
"""
import os, sys
from fpdf import FPDF
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pf-stacks'
os.makedirs(out, exist_ok=True)

def letter(pdf, sender, street, title, lines, pg=None, total=None, amount=None):
    pdf.add_page()
    pdf.set_font('Helvetica', 'B', 17); pdf.set_xy(20, 18); pdf.cell(0, 9, sender)
    pdf.set_font('Helvetica', '', 10); pdf.set_xy(20, 28); pdf.cell(0, 5, street)
    pdf.set_font('Helvetica', 'B', 13); pdf.set_xy(20, 58); pdf.cell(0, 8, title)
    pdf.set_font('Helvetica', '', 11); pdf.set_xy(20, 72)
    for l in lines:
        pdf.set_x(20); pdf.multi_cell(170, 6, l); pdf.ln(1)
    if amount:
        pdf.set_font('Helvetica', 'B', 12); pdf.set_xy(20, 150); pdf.cell(0, 8, 'Total: ' + amount)
    if pg:
        pdf.set_font('Helvetica', '', 9); pdf.set_xy(20, 280); pdf.cell(0, 5, 'Page %d of %d' % (pg, total))

def separator(pdf):
    pdf.add_page(); pdf.set_fill_color(0, 0, 0); pdf.rect(0, 0, 210, 36, 'F')
    pdf.set_text_color(255, 255, 255); pdf.set_font('Helvetica', 'B', 26); pdf.set_xy(0, 12); pdf.cell(210, 12, 'PAPERFLOW SEPARATOR', align='C')
    pdf.set_text_color(0, 0, 0)

def blank(pdf): pdf.add_page()

def mk(name, build):
    pdf = FPDF(); pdf.set_auto_page_break(False); build(pdf); pdf.output(os.path.join(out, name)); print(os.path.join(out, name))

body = ['Dear customer,', 'please find below the statement of your account for the period. Payment is due within 14 days of the invoice date. Thank you for your business.']
def A(pdf):
    letter(pdf, 'Stadtwerke Nordhafen GmbH', 'Hafenstrasse 1, 20457 Hamburg', 'Invoice SW-2026-05001', body, 1, 2, '84,10 EUR')
    letter(pdf, 'Stadtwerke Nordhafen GmbH', 'Hafenstrasse 1, 20457 Hamburg', 'Invoice SW-2026-05001 (continued)', ['Consumption details: 312 kWh at 0.27 EUR.'], 2, 2)
    separator(pdf)
    letter(pdf, 'Helvara Versicherung AG', 'Bahnhofplatz 3, 8001 Zuerich', 'Insurance policy renewal', ['Your household insurance renews on 01.01.2027. Annual premium 189,40 EUR. Cancellation by 30.09.2026.'], 1, 1)
    separator(pdf)
    letter(pdf, 'Praxis Dr. med. Anna Roth', 'Marktweg 9, 80331 Muenchen', 'Medical invoice 2026-1188', ['Consultation and laboratory services.'], 1, 1, '86,43 EUR')
mk('Stack_with_separators.pdf', A)
def B(pdf):
    letter(pdf, 'Lumenia Energia S.p.A.', 'Via Roma 10, 20100 Milano', 'Fattura 2026/7781', ['Gentile cliente, in allegato la fattura per la fornitura di energia elettrica.'], 1, 2, '98,70 EUR')
    letter(pdf, 'Lumenia Energia S.p.A.', 'Via Roma 10, 20100 Milano', 'Dettaglio consumi', ['Consumi del periodo: 284 kWh.'], 2, 2)
    letter(pdf, 'Brightwave Internet Ltd', '12 Harbour Road, London', 'Your monthly bill', ['Broadband 100 Mbit/s, monthly fee.'], 1, 1, '29,99 EUR')
    letter(pdf, 'Autohaus Berger GmbH', 'Ringstrasse 5, 70173 Stuttgart', 'Rechnung Inspektion', ['Inspektion und Oelwechsel.'], 1, 1, '312,00 EUR')
mk('Stack_without_separators.pdf', B)
