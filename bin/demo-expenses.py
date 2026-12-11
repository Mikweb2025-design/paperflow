#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Renders fictional business-trip receipts for the expense report demo and the screenshots: train, hotel, restaurant, taxi, fuel, parking,
a hotel in US dollars, an Italian scontrino, a long German name with two VAT rates, a photographed taxi receipt (JPG) and a second scan
of the restaurant receipt (a duplicate). All names, places and numbers are made up.

  bin/demo-expenses.py [outdir]     -> demo-docs/expenses/   (then: bin/upload-demo.sh <base> <user> <pw> demo-docs/expenses/*)
Needs: fpdf2, Pillow.
"""
import os, sys
from fpdf import FPDF
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'demo-docs', 'expenses')
os.makedirs(OUT, exist_ok=True)


def receipt(name, head, lines, foot, kind='Rechnung'):
    pdf = FPDF(format=(105, 148))
    pdf.set_margins(8, 8, 8)
    pdf.add_page()
    pdf.set_font('Helvetica', 'B', 13)
    pdf.multi_cell(0, 6, head[0], new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Helvetica', '', 8)
    for h in head[1:]:
        pdf.multi_cell(0, 4, h, new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)
    pdf.set_font('Helvetica', '', 6.5)
    pdf.multi_cell(0, 3.4, ' · '.join(head), new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Helvetica', '', 8.5)
    for r in ('Lena Fischer', 'Musterweg 5', '24103 Nordhafen'):
        pdf.multi_cell(0, 4, r, new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)
    pdf.set_font('Helvetica', 'B', 11)
    pdf.cell(0, 6, kind, new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Courier', '', 9)
    for l in lines:
        pdf.multi_cell(0, 4.6, l, new_x='LMARGIN', new_y='NEXT')
    pdf.ln(3)
    pdf.set_font('Helvetica', '', 7.5)
    for f in foot:
        pdf.multi_cell(0, 3.8, f, new_x='LMARGIN', new_y='NEXT')
    pdf.output(os.path.join(OUT, name))


receipt('Fahrkarte_Nordbahn_2026-11-03.pdf', ['Nordbahn Fernverkehr AG', 'Bahnhofstrasse 1 · 20095 Hamburg'], [
    'Datum: 03.11.2026', 'Fahrkarte Hamburg Hbf - Berlin Hbf, 2. Klasse', 'Zugbindung aufgehoben, Flexpreis', '', 'Gesamtbetrag 89,90 EUR', 'enthaelt MwSt 7 % 5,88 EUR'], ['USt-IdNr. DE111222331', 'Vielen Dank fuer Ihre Reise.'], 'Quittung')
receipt('Hotel_Seeblick_2026-11-05.pdf', ['Hotel Seeblick Berlin', 'Uferweg 4 · 10115 Berlin'], [
    'Rechnungsnummer: HS-2026-5521', 'Rechnungsdatum: 05.11.2026', '2 Uebernachtungen 04.-05.11.2026, Einzelzimmer', 'Nettobetrag 200,00 EUR', 'MwSt 7 % 14,00 EUR', 'Rechnungsbetrag 214,00 EUR', 'Bezahlt mit Karte.'], ['Hotel Seeblick Berlin GmbH · USt-IdNr. DE222333441'])
receipt('Bewirtung_Trattoria_Da_Marco_2026-11-04.pdf', ['Trattoria Da Marco', 'Kantstrasse 18 · 10623 Berlin'], [
    'Datum: 04.11.2026 20:14', '2x Pasta, 1x Salat, 2x Wein, 1x Wasser', 'Summe EUR 58,50', 'davon MwSt 19 % 9,34', 'Gegeben Karte', 'Vielen Dank fuer Ihren Besuch!'], ['USt-IdNr. DE333444551'], 'Kassenbon')
receipt('Bewirtung_Trattoria_Da_Marco_2026-11-04_Kopie.pdf', ['Trattoria Da Marco', 'Kantstrasse 18 · 10623 Berlin'], [
    'Datum: 04.11.2026 20:14', '2x Pasta, 1x Salat, 2x Wein, 1x Wasser', 'Summe EUR 58,50', 'davon MwSt 19 % 9,34', 'Gegeben Karte', 'Vielen Dank fuer Ihren Besuch!'], ['USt-IdNr. DE333444551'], 'Kassenbon')
receipt('Taxi_Berlin_2026-11-05.pdf', ['Taxi Berlin 030', 'Funkzentrale · 10243 Berlin'], [
    'Datum: 05.11.2026', 'Fahrt Hotel Seeblick - Flughafen BER', 'Fahrpreis 23,40 EUR', 'MwSt 7 % 1,53 EUR', 'Summe EUR 23,40'], ['Taxi-Nr. 4471'], 'Quittung')
receipt('Tankstelle_Nordstern_2026-11-12.pdf', ['Tankstelle Nordstern', 'Hafenallee 9 · 24103 Kiel'], [
    'Datum: 12.11.2026 07:55', 'Diesel 41,35 l  x 1,722', 'Summe EUR 71,20', 'MwSt 19 % 11,37', 'Gegeben Karte'], ['USt-IdNr. DE444555661'], 'Kassenbon')
receipt('Parkhaus_Zentrum_2026-11-12.pdf', ['Parkhaus Zentrum', 'Marktplatz 2 · 24103 Kiel'], [
    'Datum: 12.11.2026', 'Parkgebuehr 4 Stunden', 'Summe EUR 12,00', 'MwSt 19 % 1,92'], ['Danke fuer Ihren Besuch'], 'Quittung')
receipt('Hotel_Harbor_View_Boston_2026-11-18.pdf', ['Harbor View Hotel Boston', '12 Wharf Street · Boston MA 02110'], [
    'Invoice number: HV-88213', 'Invoice date: 18.11.2026', '3 nights, king room, 15.-18.11.2026', 'Total USD 312.00', 'No VAT, sales tax included', 'Paid by card'], ['Thank you for staying with us.'])
receipt('Bueroartikel_Wendt_2026-11-20.pdf', ['Buero und Papier Wendt', 'Marktplatz 7 · 24103 Kiel'], [
    'Datum: 20.11.2026', 'Druckerpapier A4, Toner schwarz', 'Summe EUR 34,90', 'MwSt 19 % 5,57', 'Bezahlt Bar'], ['USt-IdNr. DE555666771'], 'Kassenbon')
receipt('Scontrino_Ristorante_Da_Lucia_2026-11-22.pdf', ['Ristorante Da Lucia', 'Via Roma 15 · 20121 Milano'], [
    'Data: 22.11.2026', 'Coperto 2, antipasto, primo, secondo, vino', 'Totale EUR 42,00', 'IVA 10 % 3,82', 'Pagato con carta'], ['P.IVA IT01234567890', 'Grazie e arrivederci'], 'Scontrino')
receipt('Gasthaus_zum_Loewen_Weinstube_2026-11-24.pdf', ['Gasthaus zum Löwen & Söhne - Weinstube Ünterberg Gesellschaft mit beschränkter Haftung', 'Dorfstraße 3 · 88161 Lindenberg'], [
    'Rechnungsnummer: GL-2026-0044', 'Rechnungsdatum: 24.11.2026', 'Speisen 7 %: 36,00', 'Getraenke 19 %: 60,00', 'Rechnungsbetrag 96,00 EUR', 'davon MwSt 7 % 2,36 und 19 % 9,58'], ['Wir bedanken uns fuer Ihren Besuch.'])

# Negative control: appears in the receipt picker but is not preselected as a business expense.
receipt('Stromrechnung_2026-11-10.pdf', ['Stadtwerke Nordhafen', 'Hafenstrasse 2 · 24103 Nordhafen'], [
    'Rechnungsnummer: SW-2026-1101', 'Rechnungsdatum: 10.11.2026', 'Strom fuer die Privatwohnung',
    'Rechnungsbetrag 106,00 EUR', 'MwSt 19 % 16,92 EUR'], ['Abrechnungszeitraum November 2026'])

# a photographed taxi receipt (JPG): slightly rotated, noisy, like a phone picture
W, H = 900, 1300
img = Image.new('RGB', (W, H), (205, 198, 186))
d = ImageDraw.Draw(img)
d.rectangle((120, 90, 780, 1210), fill=(250, 248, 242))
try:
    f1 = ImageFont.truetype('/System/Library/Fonts/Supplemental/Courier New.ttf', 34); f2 = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 44)
except Exception:
    f1 = f2 = ImageFont.load_default()
y = 140
for txt, f in [('Taxi Kiel Zentrale', f2), ('Quittung', f2), ('', f1), ('Datum: 12.11.2026', f1), ('Fahrt Bahnhof - Hafenallee', f1), ('Fahrpreis EUR 18,60', f1), ('MwSt 7 % 1,22', f1), ('Summe EUR 18,60', f1), ('Taxi-Nr. 2230', f1)]:
    d.text((170, y), txt, fill=(30, 30, 40), font=f); y += 70
img = img.rotate(2.2, expand=True, fillcolor=(205, 198, 186)).filter(ImageFilter.GaussianBlur(0.6))
img.convert('RGB').save(os.path.join(OUT, 'IMG_5120_taxi.jpg'), quality=82)
print('written to', OUT, len(os.listdir(OUT)), 'files')
