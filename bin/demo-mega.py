#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Fictional documents that exercise the 0.4.0 features: a subscription with price increases, an invoice with early payment discount (Skonto),
overlapping insurances, an unusually high utility bill, a contract with a cancellation window, an unmatched credit note and old documents
for the Retention Advisor.  Dates are relative to today.  Needs fpdf2.     bin/demo-mega.py [outdir]   (default /tmp/pf-mega)
"""
import os, sys
from datetime import date, timedelta
from fpdf import FPDF
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pf-mega'
os.makedirs(out, exist_ok=True)
T = date.today()
def d(n): return (T + timedelta(days=n))
def fmt(x): return x.strftime('%d.%m.%Y')
def doc(name, sender, street, title, lines, when, amount=None, iban=None, due=None):
    pdf = FPDF(); pdf.set_auto_page_break(False); pdf.add_page()
    pdf.set_font('Helvetica', 'B', 17); pdf.set_xy(20, 18); pdf.cell(0, 9, sender)
    pdf.set_font('Helvetica', '', 10); pdf.set_xy(20, 28); pdf.cell(0, 5, street)
    pdf.set_xy(130, 50); pdf.cell(0, 5, 'Datum: ' + fmt(when))
    pdf.set_font('Helvetica', 'B', 13); pdf.set_xy(20, 62); pdf.cell(0, 8, title)
    pdf.set_font('Helvetica', '', 11); pdf.set_xy(20, 76)
    for l in lines:
        pdf.set_x(20); pdf.multi_cell(170, 6, l); pdf.ln(1)
    y = 140
    if amount:
        pdf.set_font('Helvetica', 'B', 12); pdf.set_xy(20, y); pdf.cell(0, 8, 'Gesamtbetrag: %s EUR' % amount); y += 9
    if due:
        pdf.set_font('Helvetica', '', 11); pdf.set_xy(20, y); pdf.cell(0, 7, 'Zahlbar bis: ' + fmt(due)); y += 8
    if iban:
        pdf.set_xy(20, y); pdf.cell(0, 7, 'IBAN: ' + iban)
    pdf.output(os.path.join(out, name))
IB = 'DE89 3704 0044 0532 0130 00'
IB_STREAM = 'DE03 7007 0010 0904 1827 36'
IB_TOOL = 'DE45 2505 0180 0009 9088 11'
IB_NORD = 'DE33 3002 0900 0033 4455 66'
IB_FIT = 'DE10 1002 0030 0044 5566 77'
IB_RHEIN = 'DE75 5121 0800 1245 1261 99'
IB_ALT = 'DE44 7605 0101 0044 5566 77'
# 1. streaming subscription, price rises
for i, (m, a) in enumerate([(-170, '12,99'), (-140, '12,99'), (-110, '12,99'), (-80, '12,99'), (-50, '15,99'), (-20, '15,99')]):
    doc('StreamFlix_%d.pdf' % i, 'StreamFlix Entertainment GmbH', 'Medienallee 4, 50667 Koeln', 'Rechnung SF-%d' % (4100 + i), ['Monatliches Streaming-Abonnement Premium.', 'Der Betrag wird von Ihrem Konto eingezogen.'], d(m), a, IB_STREAM, d(m + 14))
# 2. early payment discount
doc('Rechnung_Werkzeug_Skonto.pdf', 'Muster Werkzeuge GmbH', 'Industriestr. 9, 70173 Stuttgart', 'Rechnung RW-2026-0815', ['Lieferung Akkuschrauber-Set und Zubehoer.', '2 %% Skonto bei Zahlung bis %s, danach netto.' % fmt(d(8))], d(-3), '1.000,00', IB_TOOL, d(24))
# 3. overlapping liability insurances (monthly premiums from two providers)
for i, m in enumerate([-64, -34, -4]):
    doc('Haftpflicht_Helvara_%d.pdf' % i, 'Rheinland Direkt Versicherung AG', 'Rheinufer 12, 50668 Koeln', 'Privathaftpflichtversicherung Beitragsrechnung', ['Ihre Haftpflichtversicherung, Monatsbeitrag.'], d(m), '7,00', IB_RHEIN, d(m + 14))
    doc('Haftpflicht_Nordlicht_%d.pdf' % i, 'Nordlicht Versicherungen AG', 'Elbchaussee 2, 22765 Hamburg', 'Haftpflichtversicherung Beitragsrechnung', ['Ihre Haftpflichtversicherung, Monatsbeitrag.'], d(m + 5), '8,05', IB_NORD, d(m + 19))
# 4. high utility bill
for i, (m, a) in enumerate([(-300, '61,20'), (-240, '63,80'), (-180, '59,40'), (-120, '62,10'), (-70, '60,50')]):
    doc('Strom_%d.pdf' % i, 'Stadtwerke Nordhafen GmbH', 'Hafenstr. 1, 20457 Hamburg', 'Stromrechnung Abschlag', ['Strom, Abschlagszahlung.'], d(m), a, IB, d(m + 14))
doc('Strom_hoch.pdf', 'Stadtwerke Nordhafen GmbH', 'Hafenstr. 1, 20457 Hamburg', 'Stromrechnung Jahresabrechnung', ['Strom, Jahresabrechnung mit Nachzahlung.'], d(-12), '168,40', IB, d(18))
# 5. contract with a cancellation window
doc('Vertrag_FitLife.pdf', 'FitLife Studio GmbH', 'Sportweg 7, 80331 Muenchen', 'Mitgliedsvertrag', ['Vertragsbeginn %s. Vertragsende: %s. Kuendigungsfrist: 4 Wochen zum Vertragsende. Der Vertrag verlaengert sich automatisch um 12 Monate.' % (fmt(d(-325)), fmt(d(40))), 'Monatlicher Beitrag 39,90 EUR.'], d(-325), None)
for i, m in enumerate([-90, -60, -30]):
    doc('FitLife_Beitrag_%d.pdf' % i, 'FitLife Studio GmbH', 'Sportweg 7, 80331 Muenchen', 'Monatsbeitrag Mitgliedschaft', ['Mitgliedsbeitrag fuer den Monat.'], d(m), '39,90', IB_FIT, d(m + 10))
# 6. credit note without payment
doc('Gutschrift_Lumenia.pdf', 'Lumenia Energia S.p.A.', 'Via Roma 10, 20100 Milano', 'Gutschrift / nota di credito', ['Rueckerstattung wegen Zaehlerkorrektur.', 'Betrag zu Ihren Gunsten: 42,00 EUR'], d(-60), '42,00')
# 7. old documents (retention)
for i, y in enumerate([2013, 2015, 2016, 2018]):
    doc('Alt_%d.pdf' % y, 'Alt Handwerk GmbH', 'Weg 1, 10115 Berlin', 'Rechnung %d-%03d' % (y, 10 + i), ['Reparaturarbeiten.'], date(y, 3 + i, 12), '%d,50' % (120 + 30 * i), IB_ALT, date(y, 4 + i, 1))
print('written to', out)
