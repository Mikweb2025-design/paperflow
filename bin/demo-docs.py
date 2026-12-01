#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Renders realistic but entirely fictional documents (invoices, receipts, contracts, insurance, tax notices,
bank statements, payslips, medical, warranty, letters) in German, Italian and English.

  bin/demo-docs.py [outdir]          -> PDFs (digital and scanned), JPG/PNG photos in outdir (default: demo-docs/)
                                         and tests/fixtures/samples.json (the plain text + expected fields for the PHP tests)

All companies, people, addresses and numbers are made up. IBANs and VAT ids have valid checksums but
belong to nobody. Needs: fpdf2, Pillow.
"""
import json, os, random, sys, math, io
from datetime import date, timedelta

from fpdf import FPDF
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'demo-docs')
rnd = random.Random(42)

FONT_DIRS = ['/System/Library/Fonts/Supplemental', '/usr/share/fonts/truetype/dejavu', '/usr/share/fonts/truetype/liberation', '/Library/Fonts']
def font_path(names):
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return p
    return None
REG = font_path(['Arial.ttf', 'DejaVuSans.ttf', 'LiberationSans-Regular.ttf'])
BOLD = font_path(['Arial Bold.ttf', 'DejaVuSans-Bold.ttf', 'LiberationSans-Bold.ttf']) or REG
MONO = font_path(['Courier New.ttf', 'DejaVuSansMono.ttf', 'LiberationMono-Regular.ttf']) or REG


def iban(country, bban):
    num = ''.join(str(int(c, 36)) for c in (bban + country + '00'))
    return country + '%02d' % (98 - int(num) % 97) + bban

def piva(base10):
    s = 0
    for i, ch in enumerate(base10):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9: d -= 9
        s += d
    return base10 + str((10 - s % 10) % 10)

def fmt_iban(i):
    return ' '.join(i[k:k + 4] for k in range(0, len(i), 4))

def money(cents, lang):
    s = '{:,.2f}'.format(cents / 100)
    if lang in ('de', 'it'):
        s = s.replace(',', 'X').replace('.', ',').replace('X', '.')
    return s

def dfmt(d, lang, style='num'):
    if style == 'long':
        months = {'de': ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
                  'it': ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
                  'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']}[lang]
        if lang == 'en':
            return '%d %s %d' % (d.day, months[d.month - 1], d.year)
        return ('%d. %s %d' if lang == 'de' else '%d %s %d') % (d.day, months[d.month - 1], d.year)
    if lang == 'de':
        return d.strftime('%d.%m.%Y')
    if lang == 'it':
        return d.strftime('%d/%m/%Y')
    return d.strftime('%d/%m/%Y')

# ---------------------------------------------------------------------------------------------------------------
# fictional correspondents
C = {
    'stadtwerke': dict(name='Stadtwerke Nordhafen GmbH', street='Hafenstraße 12', city='24103 Nordhafen', web='www.stadtwerke-nordhafen.example', mail='service@stadtwerke-nordhafen.de',
                       iban=iban('DE', '20050550' + '1234567890'), vat='DE' + '298765431', color=(0, 112, 192), lang='de'),
    'finanzamt': dict(name='Finanzamt Lindenberg', street='Am Schlossgarten 3', city='88161 Lindenberg', web='', mail='', iban=iban('DE', '60050000' + '0001020304'), vat='', color=(60, 60, 60), lang='de'),
    'helvara': dict(name='Helvara Versicherung AG', street='Lindenallee 40', city='50667 Köln', web='www.helvara-versicherung.de', mail='kundenservice@helvara-versicherung.de',
                    iban=iban('DE', '37040044' + '0532013011'), vat='DE' + '311122233', color=(170, 20, 60), lang='de'),
    'baeckerei': dict(name='Brotzeit Bäckerei Wendt', street='Marktplatz 7', city='24103 Nordhafen', web='', mail='', iban='', vat='DE' + '145678912', color=(120, 70, 20), lang='de'),
    'praxis': dict(name='Praxis Dr. med. Anna Roth', street='Lindenweg 2', city='24105 Nordhafen', web='', mail='praxis@dr-roth-nordhafen.de', iban=iban('DE', '21050170' + '0099887766'), vat='', color=(0, 140, 120), lang='de'),
    'kontor': dict(name='Kontor Bank AG', street='Börsenplatz 1', city='20095 Hamburg', web='www.kontorbank.example', mail='', iban='', vat='DE' + '812345678', color=(0, 70, 140), lang='de'),
    'nordlicht': dict(name='Nordlicht Software GmbH', street='Speicherstadt 21', city='20457 Hamburg', web='', mail='personal@nordlicht-software.de', iban='', vat='DE' + '276543219', color=(90, 60, 170), lang='de'),
    'funknetz': dict(name='FunkNetz Mobil GmbH', street='Antennenring 5', city='40210 Düsseldorf', web='www.funknetz-mobil.de', mail='', iban=iban('DE', '30040000' + '0123456789'), vat='DE' + '264837591', color=(230, 90, 0), lang='de'),
    'lumenia': dict(name='Lumenia Energia S.p.A.', street='Via dei Mille 18', city='20121 Milano (MI)', web='www.lumenia-energia.it', mail='fatture@lumenia-energia.it',
                    iban=iban('IT', 'X' + '0306909606' + '100000012345'), vat='IT' + piva('0123456789'), color=(240, 160, 0), lang='it'),
    'fortezza': dict(name='Assicurazioni Fortezza S.p.A.', street='Corso Vittorio Emanuele 55', city='10121 Torino (TO)', web='www.fortezza-assicurazioni.it', mail='',
                     iban=iban('IT', 'K' + '0200801600' + '000101234567'), vat='IT' + piva('0987654321'), color=(20, 90, 60), lang='it'),
    'ottica': dict(name='Ottica Belvedere S.r.l.', street='Piazza Garibaldi 4', city='40121 Bologna (BO)', web='', mail='info@otticabelvedere.it', iban='', vat='IT' + piva('0246813579'), color=(0, 120, 170), lang='it'),
    'ferri': dict(name='Studio Medico Ferri', street='Viale Mazzini 9', city='50132 Firenze (FI)', web='', mail='', iban='', vat='', color=(150, 40, 110), lang='it'),
    'agenzia': dict(name='Agenzia delle Entrate', street='Direzione Provinciale', city='00144 Roma (RM)', web='', mail='', iban='', vat='', color=(30, 60, 120), lang='it'),
    'lucia': dict(name='Ristorante Da Lucia', street='Via del Porto 3', city='16128 Genova (GE)', web='', mail='', iban='', vat='IT' + piva('0135792468'), color=(150, 30, 30), lang='it'),
    'brightwave': dict(name='Brightwave Internet Ltd', street='14 Harbour Road', city='Bristol BS1 5TT', web='www.brightwave-internet.co.uk', mail='billing@brightwave-internet.co.uk',
                       iban=iban('GB', 'NWBK' + '60161331926819'), vat='GB' + '123456789', color=(0, 150, 200), lang='en'),
    'kestrel': dict(name='Kestrel Electronics Ltd', street='Unit 7, Riverside Park', city='Leeds LS1 4AP', web='www.kestrel-electronics.co.uk', mail='', iban='', vat='GB' + '987654321', color=(200, 50, 50), lang='en'),
    'harbor': dict(name='Harbor & Pine Property Management', street='88 Elm Street', city='Bristol BS2 8QD', web='', mail='office@harborpine.co.uk', iban='', vat='', color=(60, 110, 70), lang='en'),
    'cloudnest': dict(name='Cloudnest Hosting Inc.', street='500 Market St', city='San Francisco, CA 94105', web='www.cloudnest-hosting.com', mail='billing@cloudnest-hosting.com', iban='', vat='', color=(80, 80, 200), lang='en'),
}
ME = {'de': ['Lena Fischer', 'Musterweg 5', '24103 Nordhafen'], 'it': ['Giulia Ricci', 'Via Roma 21', '40121 Bologna (BO)'], 'en': ['Sam Taylor', '3 Willow Lane', 'Bristol BS3 1AB']}
MY_IBAN = {'de': iban('DE', '10010010' + '0987654321'), 'it': iban('IT', 'Z' + '0760101600' + '000012345678'), 'en': iban('GB', 'MIDL' + '40051512345678')}

docs = []

def add(key, kind, fname, lang, title, meta, body, items=None, totals=None, closing=None, expect=None, footer_extra=None, payto=True):
    c = C[key]
    docs.append(dict(key=key, kind=kind, file=fname, lang=lang, title=title, meta=meta, body=body, items=items or [], totals=totals or [],
                     closing=closing or [], expect=expect or {}, footer_extra=footer_extra or [], payto=payto, c=c))

L = {
    'de': dict(inv='Rechnungsnummer', date='Rechnungsdatum', cust='Kundennummer', qty='Menge', price='Preis', total='Gesamtbetrag', net='Nettobetrag', vat='zzgl. 19 % MwSt.',
               greet='Sehr geehrte Frau Fischer,', bye='Mit freundlichen Grüßen', pay='Bitte überweisen Sie den Betrag bis zum {d} auf das Konto IBAN {i}.', page='Seite 1 von 1'),
    'it': dict(inv='Numero fattura', date='Data fattura', cust='Codice cliente', qty='Quantità', price='Prezzo', total='Totale da pagare', net='Imponibile', vat='IVA 22%',
               greet='Gentile Sig.ra Ricci,', bye='Cordiali saluti', pay='Scadenza pagamento: {d}. Bonifico su IBAN {i}.', page='Pagina 1 di 1'),
    'en': dict(inv='Invoice number', date='Invoice date', cust='Customer number', qty='Qty', price='Price', total='Amount due', net='Subtotal', vat='VAT 20%',
               greet='Dear Sam Taylor,', bye='Kind regards', pay='Due date: {d}. Please pay by bank transfer to IBAN {i}.', page='Page 1 of 1'),
}

def invoice(key, lang, d, cents, num, months_txt, due_days, kind='pdf', fname=None, extra_body=None, vat_rate=None):
    c = C[key]
    l = L[lang]
    due = d + timedelta(days=due_days)
    rate = vat_rate if vat_rate is not None else {'de': 19, 'it': 22, 'en': 20}[lang]
    net = round(cents / (1 + rate / 100))
    tv = cents - net
    title = {'de': 'Rechnung', 'it': 'Fattura', 'en': 'Invoice'}[lang] + ' ' + months_txt
    body = [l['greet'], extra_body or {'de': 'für den Abrechnungszeitraum stellen wir Ihnen folgende Leistungen in Rechnung:',
                                       'it': 'Le inviamo la fattura per il periodo indicato:', 'en': 'please find below the charges for the period:'}[lang]]
    items = [(months_txt, '1', money(net, lang))]
    totals = [(l['net'], money(net, lang) + (' €' if c.get('iban', '').startswith(('DE', 'IT')) else ' £' if lang == 'en' else ' €')),
              ({'de': 'MwSt. %d %%' % rate, 'it': 'IVA %d%%' % rate, 'en': 'VAT %d%%' % rate}[lang], money(tv, lang)),
              (l['total'], money(cents, lang) + (' €' if lang != 'en' else ' GBP'))]
    pay = l['pay'].format(d=dfmt(due, lang), i=fmt_iban(c['iban']))
    cur = 'EUR' if lang != 'en' else 'GBP'
    add(key, kind, fname or '%s-%s.pdf' % (key, d.isoformat()), lang, title,
        [(l['inv'], num), (l['date'], dfmt(d, lang)), (l['cust'], str(rnd.randint(100000, 999999)))],
        body, items, totals, [pay, '', l['bye'], c['name']],
        dict(type='invoice', correspondent=c['name'], date=d.isoformat(), amount=cents, currency=cur, iban=c['iban'], invoiceNo=num, due=due.isoformat(), dueKind='payment'))

# Stadtwerke: six monthly electricity bills (spending chart), the last one due soon
amounts = [6420, 5980, 5510, 5890, 7240, 8635]
for k, m in enumerate(range(6, 12)):
    d = date(2026, m, 3)
    mt = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 2]
    invoice('stadtwerke', 'de', d, amounts[k], 'SW-2026-%05d' % (4100 + m * 7), 'Strom %s 2026' % mt, 14 if m < 11 else 37,
            fname='Scan_%s_%02d.pdf' % ('2026', m) if m != 11 else 'IMG_20261103_scan.pdf', kind='pdf' if m != 9 else 'scan')
# Lumenia gas (IT), three bills
for k, (m, cents) in enumerate([(8, 4310), (9, 4790), (10, 6125), (11, 9870)]):
    d = date(2026, m, 12)
    mt = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'][m - 2]
    invoice('lumenia', 'it', d, cents, 'FT/%d/2026' % (8800 + m * 13), 'gas %s 2026' % mt, 21 if m < 11 else 24, fname='fattura_lumenia_%02d.pdf' % m, kind='pdf' if m != 10 else 'scan')
# Brightwave broadband (EN), three bills
for k, (m, cents) in enumerate([(9, 3499), (10, 3499), (11, 3999)]):
    d = date(2026, m, 20)
    invoice('brightwave', 'en', d, cents, 'BW-%d-%04d' % (2026, 300 + m), 'Fibre 500 broadband, %s 2026' % ['', '', '', '', '', '', '', '', 'September', 'October', 'November'][m - 1],
            14 if m < 11 else 12, fname='brightwave_%02d.pdf' % m)

# tax notice (DE)
d = date(2026, 11, 9)
add('finanzamt', 'pdf', 'Bescheid_ESt_2025.pdf', 'de', 'Bescheid für 2025 über Einkommensteuer',
    [('Steuernummer', '127/456/78901'), ('Datum', dfmt(d, 'de'))],
    ['Sehr geehrte Frau Fischer,', 'die Einkommensteuer für 2025 wird festgesetzt auf 6.912,00 EUR.', 'Bereits gezahlt: 6.500,00 EUR.',
     'Nachzahlung 412,00 EUR', 'Der Betrag ist fällig am %s. Bitte überweisen Sie unter Angabe der Steuernummer.' % dfmt(date(2026, 12, 14), 'de')],
    closing=['Mit freundlichen Grüßen', 'Ihr Finanzamt Lindenberg', 'Bankverbindung: Bundesbank, IBAN ' + fmt_iban(C['finanzamt']['iban'])],
    expect=dict(type='tax', correspondent='Finanzamt Lindenberg', date=d.isoformat(), amount=41200, currency='EUR', due='2026-12-14', dueKind='payment'))

# insurance policy (DE)
d = date(2026, 1, 15)
add('helvara', 'pdf', 'Versicherungsschein_Hausrat.pdf', 'de', 'Versicherungsschein Hausratversicherung',
    [('Versicherungsnummer', 'HR-55120-88'), ('Datum', dfmt(d, 'de')), ('Versicherungsnehmer', 'Lena Fischer')],
    ['Sehr geehrte Frau Fischer,', 'wir freuen uns, Sie als Kundin begrüßen zu dürfen. Ihr Versicherungsschutz beginnt am 01.02.2026.',
     'Versicherungssumme: 65.000,00 EUR, Selbstbeteiligung: 150,00 EUR.', 'Jahresbeitrag 189,40 EUR (Abbuchung per Lastschrift).',
     'Vertragsende: 31.01.2028. Kündigungsfrist: 3 Monate zum Ablauf des Vertrages.'],
    closing=['Mit freundlichen Grüßen', 'Helvara Versicherung AG'],
    expect=dict(type='insurance', correspondent='Helvara Versicherung AG', date=d.isoformat(), amount=18940, currency='EUR', due='2027-10-31', dueKind='cancellation'), payto=False)

# receipt photo (DE)
d = date(2026, 11, 21)
add('baeckerei', 'photo', 'IMG_4821.jpg', 'de', 'Kassenbon',
    [('Bon-Nr', '0815'), ('Datum', dfmt(d, 'de') + ' 08:42')],
    [], [('2x Roggenbrötchen', '', '1,60'), ('1x Bauernbrot 750g', '', '4,95'), ('2x Franzbrötchen', '', '4,40'), ('1x Kaffee groß', '', '1,90')],
    [('Summe EUR', '12,85'), ('Gegeben Bar', '20,00'), ('Rückgeld', '7,15')], ['Vielen Dank für Ihren Einkauf!', 'MwSt 7 %: 0,84'],
    expect=dict(type='receipt', correspondent='Brotzeit Bäckerei Wendt', date=d.isoformat(), amount=1285, currency='EUR'), payto=False)

# medical invoice (DE)
d = date(2026, 11, 18)
add('praxis', 'pdf', 'Arztrechnung_Roth.pdf', 'de', 'Privatrechnung nach GOÄ',
    [('Rechnungsnummer', 'PR-2026-1184'), ('Datum', dfmt(d, 'de')), ('Patient', 'Lena Fischer')],
    ['Sehr geehrte Frau Fischer,', 'für die ärztliche Behandlung (Diagnose: J06.9) berechne ich Ihnen:'],
    [('Beratung, Ziff. 1', '1', '10,72'), ('Untersuchung, Ziff. 5', '1', '10,72'), ('Laborbefund', '1', '64,99')],
    [('Rechnungsbetrag', '86,43 €')],
    ['Zahlbar innerhalb von 30 Tagen ohne Abzug auf IBAN ' + fmt_iban(C['praxis']['iban']) + '.', 'Mit freundlichen Grüßen', 'Dr. med. Anna Roth'],
    expect=dict(type='medical', correspondent='Praxis Dr. med. Anna Roth', date=d.isoformat(), amount=8643, currency='EUR', due='2026-12-18', dueKind='payment'))

# bank statement scan (DE): pays several open invoices (paid-matching)
d = date(2026, 11, 26)
add('kontor', 'scan', 'Kontoauszug_2026_11.pdf', 'de', 'Kontoauszug Nr. 11/2026',
    [('Konto', fmt_iban(MY_IBAN['de'])), ('Datum', dfmt(d, 'de'))],
    ['Zeitraum 27.10.2026 - 25.11.2026', 'Alter Saldo per 26.10.2026: 2.418,22 EUR'],
    [('30.10. Lastschrift Lumenia Energia FT/8917/2026', '', '-47,90'), ('02.11. Überweisung Brightwave Internet BW-2026-0310', '', '-34,99'),
     ('05.11. Gehalt Nordlicht Software', '', '3.112,40'), ('06.11. Lastschrift Stadtwerke Nordhafen SW-2026-04170', '', '-72,40'),
     ('10.11. Lastschrift Lumenia Energia FT/8930/2026', '', '-61,25'), ('20.11. Dauerauftrag Miete', '', '-950,00'),
     ('21.11. Kartenzahlung Brotzeit Bäckerei', '', '-12,85')],
    [('Neuer Saldo per 25.11.2026', '4.351,23 EUR')], ['Bitte prüfen Sie Ihren Kontoauszug.'],
    expect=dict(type='bank', correspondent='Kontor Bank AG', date=d.isoformat()), payto=False)

# payslip (DE)
d = date(2026, 10, 30)
add('nordlicht', 'pdf', 'Gehaltsabrechnung_10_2026.pdf', 'de', 'Gehaltsabrechnung Oktober 2026',
    [('Personalnummer', '00421'), ('Datum', dfmt(d, 'de'))],
    ['Abrechnungszeitraum 01.10.2026 - 31.10.2026'],
    [('Bruttolohn', '', '4.850,00'), ('Lohnsteuer', '', '-712,33'), ('Sozialversicherung', '', '-1.025,27')],
    [('Auszahlungsbetrag', '3.112,40 EUR')], ['Überweisung auf IBAN ' + fmt_iban(MY_IBAN['de'])],
    expect=dict(type='payslip', correspondent='Nordlicht Software GmbH', date=d.isoformat(), amount=311240, currency='EUR'), payto=False)

# contract (DE)
d = date(2025, 3, 10)
add('funknetz', 'pdf', 'Vertrag_Mobilfunk.pdf', 'de', 'Ihr Mobilfunkvertrag',
    [('Vertragsnummer', 'FN-7781-2025'), ('Datum', dfmt(d, 'de'))],
    ['Sehr geehrte Frau Fischer,', 'vielen Dank für Ihren Auftrag. Vertragsbeginn: 15.03.2025, Mindestlaufzeit 24 Monate.',
     'Tarif FunkNetz Flex 20 GB, monatlicher Grundpreis 19,99 EUR.', 'Vertragsende: 14.03.2027. Kündigungsfrist: 1 Monat zum Ende der Laufzeit.'],
    closing=['Mit freundlichen Grüßen', 'FunkNetz Mobil GmbH'],
    expect=dict(type='contract', correspondent='FunkNetz Mobil GmbH', date=d.isoformat(), due='2027-02-14', dueKind='cancellation'), payto=False)

# IT insurance
d = date(2026, 3, 2)
add('fortezza', 'pdf', 'polizza_auto_2026.pdf', 'it', 'Polizza di assicurazione RC Auto',
    [('Numero polizza', 'RCA-449102'), ('Data emissione', dfmt(d, 'it')), ('Contraente', 'Giulia Ricci')],
    ['Gentile Sig.ra Ricci,', 'Le confermiamo la copertura assicurativa per il veicolo targato AB123CD.', 'Premio annuo: 612,00 EUR (franchigia 250,00 EUR).',
     'La polizza scade il 15/03/2027. Disdetta entro il 15/02/2027 tramite PEC.'],
    closing=['Cordiali saluti', 'Assicurazioni Fortezza S.p.A.'],
    expect=dict(type='insurance', correspondent='Assicurazioni Fortezza S.p.A.', date=d.isoformat(), amount=61200, currency='EUR', due='2027-02-15', dueKind='cancellation'), payto=False)

# IT warranty
d = date(2026, 5, 20)
add('ottica', 'pdf', 'garanzia_occhiali.pdf', 'it', 'Certificato di garanzia',
    [('Documento n', 'GA-2026-0331'), ('Data', dfmt(d, 'it'))],
    ['Prodotto: occhiali da vista, montatura titanio, numero di serie TX-99812.', 'Importo pagato: 349,00 €', 'Garanzia valida fino al 20/05/2028 per difetti di fabbricazione.'],
    closing=['Ottica Belvedere S.r.l.'],
    expect=dict(type='warranty', correspondent='Ottica Belvedere S.r.l.', date=d.isoformat(), amount=34900, currency='EUR', due='2028-05-20', dueKind='warranty'), payto=False)

# IT medical report (no amount)
d = date(2026, 10, 7)
add('ferri', 'scan', 'referto_analisi.pdf', 'it', 'Referto esami di laboratorio',
    [('Paziente', 'Giulia Ricci'), ('Data', dfmt(d, 'it'))],
    ['Gentile paziente,', 'si trasmette il referto degli esami del sangue. Emocromo nei limiti. Colesterolo totale 182 mg/dl.', 'Diagnosi: nessuna alterazione significativa.'],
    closing=['Il medico', 'Dott. Marco Ferri'],
    expect=dict(type='medical', correspondent='Studio Medico Ferri', date=d.isoformat()), payto=False)

# IT tax (F24)
d = date(2026, 11, 16)
add('agenzia', 'pdf', 'comunicazione_F24.pdf', 'it', 'Comunicazione di irregolarità - modello F24',
    [('Protocollo', '2026-RM-77120'), ('Data', dfmt(d, 'it'))],
    ['Gentile contribuente,', 'dal controllo della dichiarazione dei redditi risulta un importo IRPEF da versare.', 'Codice tributo 4001, anno 2025.',
     'Importo totale 230,00 €', 'Da pagare entro il 16/12/2026 con modello F24.'],
    closing=['Il Direttore Provinciale'],
    expect=dict(type='tax', correspondent='Agenzia delle Entrate', date=d.isoformat(), amount=23000, currency='EUR', due='2026-12-16', dueKind='payment'), payto=False)

# IT receipt photo
d = date(2026, 11, 14)
add('lucia', 'photo', 'IMG_20261114_2051.png', 'it', 'DOCUMENTO COMMERCIALE',
    [('di vendita o prestazione', ''), ('Data', dfmt(d, 'it') + ' 20:51')],
    [], [('Trofie al pesto', '', '14,00'), ('Fritto misto', '', '18,50'), ('Acqua minerale', '', '3,00'), ('Vino della casa 0,5l', '', '9,00'), ('Coperto x2', '', '4,00')],
    [('TOTALE COMPLESSIVO', '48,50'), ('di cui IVA', '4,41'), ('Pagamento elettronico', '48,50')], ['Grazie e arrivederci'],
    expect=dict(type='receipt', correspondent='Ristorante Da Lucia', date=d.isoformat(), amount=4850, currency='EUR'), payto=False)

# EN warranty
d = date(2026, 5, 20)
add('kestrel', 'pdf', 'warranty_kestrel.pdf', 'en', 'Warranty certificate',
    [('Serial number', 'KX-4K-77120'), ('Date of purchase', dfmt(d, 'en', 'long'))],
    ['Thank you for buying the Kestrel KX-4K monitor.', 'Price paid: £ 299.00', 'Warranty valid until 20 May 2028. Keep this certificate together with your receipt.'],
    closing=['Kestrel Electronics Ltd'],
    expect=dict(type='warranty', correspondent='Kestrel Electronics Ltd', date=d.isoformat(), amount=29900, currency='GBP', due='2028-05-20', dueKind='warranty'), payto=False)

# EN letter
d = date(2026, 11, 24)
add('harbor', 'pdf', 'letter_harbor_pine.pdf', 'en', 'Subject: Annual building inspection',
    [('Date', dfmt(d, 'en', 'long'))],
    ['Dear Sam Taylor,', 'we would like to inform you that the annual inspection of the heating system will take place in your building next month.',
     'Please make sure the radiators in your flat are accessible. No action is required otherwise.'],
    closing=['Yours sincerely', 'Harbor & Pine Property Management'],
    expect=dict(type='letter', correspondent='Harbor & Pine Property Management', date=d.isoformat()), payto=False)

# EN invoice in USD
d = date(2026, 11, 2)
add('cloudnest', 'pdf', 'cloudnest_invoice_nov.pdf', 'en', 'Invoice',
    [('Invoice number', 'CN-88412'), ('Invoice date', 'November 2, 2026')],
    ['Hosting plan Starter, November 2026.'], [('Starter plan', '1', '24.00')], [('Total', '$ 24.00')],
    ['Paid by credit card. Thank you for your business.'],
    expect=dict(type='invoice', correspondent='Cloudnest Hosting Inc.', date=d.isoformat(), amount=2400, currency='USD'), payto=False)


# purchases with a warranty (warranty wallet)
C['mediawelt'] = dict(name='MediaWelt Elektronik GmbH', street='Kaufhausplatz 2', city='24103 Nordhafen', web='www.mediawelt-elektronik.example', mail='', iban=iban('DE', '50010517' + '0648489890'), vat='DE' + '233445566', color=(220, 30, 40), lang='de')
d = date(2025, 1, 20)
add('mediawelt', 'pdf', 'Rechnung_Waschmaschine.pdf', 'de', 'Rechnung',
    [('Rechnungsnummer', 'MW-2025-118812'), ('Rechnungsdatum', dfmt(d, 'de'))],
    ['Sehr geehrte Frau Fischer,', 'vielen Dank für Ihren Einkauf. Lieferung und Anschluss am 22.01.2025.'],
    [('Waschmaschine AquaPro 8 kg, Seriennummer AQ8-55120934', '1', '549,00'), ('Lieferung und Anschluss', '1', '40,00')],
    [('Nettobetrag', '494,96 €'), ('MwSt. 19 %', '94,04'), ('Gesamtbetrag', '589,00 €')], ['Bezahlt per Karte.', 'Mit freundlichen Grüßen', 'MediaWelt Elektronik GmbH'],
    expect=dict(type='invoice', correspondent='MediaWelt Elektronik GmbH', date=d.isoformat(), amount=58900, currency='EUR', invoiceNo='MW-2025-118812'), payto=False)
d = date(2024, 12, 10)
add('mediawelt', 'pdf', 'Rechnung_Laptop.pdf', 'de', 'Rechnung',
    [('Rechnungsnummer', 'MW-2024-097731'), ('Rechnungsdatum', dfmt(d, 'de'))],
    ['Sehr geehrte Frau Fischer,', 'vielen Dank für Ihren Einkauf.'],
    [('Laptop Nordbook 14 Pro, Seriennummer NB14-7741', '1', '1.099,00')],
    [('Nettobetrag', '923,53 €'), ('MwSt. 19 %', '175,47'), ('Gesamtbetrag', '1.099,00 €')], ['Bezahlt per Karte.', 'MediaWelt Elektronik GmbH'],
    expect=dict(type='invoice', correspondent='MediaWelt Elektronik GmbH', date=d.isoformat(), amount=109900, currency='EUR', invoiceNo='MW-2024-097731'), payto=False)

# donation receipt (tax package)
C['tierhilfe'] = dict(name='Tierhilfe Nordhafen e.V.', street='Deichweg 9', city='24103 Nordhafen', web='', mail='info@tierhilfe-nordhafen.de', iban=iban('DE', '21050170' + '0012345678'), vat='', color=(40, 140, 90), lang='de')
d = date(2026, 2, 14)
add('tierhilfe', 'pdf', 'Spendenquittung_2026.pdf', 'de', 'Zuwendungsbestätigung',
    [('Datum', dfmt(d, 'de'))],
    ['Bestätigung über Geldzuwendungen an eine gemeinnützige Körperschaft.', 'Betrag der Zuwendung: 150,00 EUR (in Worten: einhundertfünfzig)', 'Tag der Zuwendung: 10.02.2026. Es handelt sich nicht um den Verzicht auf Erstattung von Aufwendungen.'],
    closing=['Tierhilfe Nordhafen e.V.'],
    expect=dict(type='tax', correspondent='Tierhilfe Nordhafen e.V.', date=d.isoformat()), payto=False)

# ---------------------------------------------------------------------------------------------------------------
def text_lines(doc):
    c = doc['c']
    lines = [c['name'], c['street'], c['city']]
    if c['web']:
        lines.append(c['web'])
    lines.append('%s · %s · %s' % (c['name'], c['street'], c['city']))
    lines += ME[doc['lang']]
    for k, v in doc['meta']:
        lines.append(('%s: %s' % (k, v)) if v else k)
    lines.append(doc['title'])
    lines += doc['body']
    for it in doc['items']:
        lines.append('  '.join(x for x in it if x))
    for k, v in doc['totals']:
        lines.append('%s %s' % (k, v))
    lines += [x for x in doc['closing'] if x]
    lines += footer(doc)
    return lines

def footer(doc):
    c = doc['c']
    f = []
    parts = [c['name'], c['street'], c['city']]
    f.append(' | '.join(parts))
    ids = []
    if c['vat']:
        ids.append({'de': 'USt-IdNr. ', 'it': 'P.IVA ', 'en': 'VAT No. '}[doc['lang']] + c['vat'])
    if c['iban'] and doc['payto']:
        ids.append('IBAN ' + fmt_iban(c['iban']))
    if c['mail']:
        ids.append(c['mail'])
    if ids:
        f.append(' | '.join(ids))
    return f + doc['footer_extra']


def render_pdf(doc, path):
    c = doc['c']
    pdf = FPDF(format='A4')
    pdf.set_auto_page_break(False)
    pdf.add_page()
    unicode_font = REG is not None and (doc['lang'] == 'it' or doc['key'] in ('praxis', 'kestrel', 'brightwave'))
    if unicode_font:
        pdf.add_font('U', '', REG)
        pdf.add_font('U', 'B', BOLD)
        fam = 'U'
    else:
        fam = 'helvetica'
    def t(s):
        return s if unicode_font else s.replace('€', 'EUR').replace('£', 'GBP').replace('·', '-').encode('latin-1', 'replace').decode('latin-1')
    r, g, b = c['color']
    pdf.set_fill_color(r, g, b)
    pdf.rect(20, 14, 9, 9, 'F')
    pdf.set_text_color(r, g, b)
    pdf.set_font(fam, 'B', 16)
    pdf.set_xy(32, 14)
    pdf.cell(0, 9, t(c['name']))
    pdf.set_text_color(90, 90, 90)
    pdf.set_font(fam, '', 9)
    pdf.set_xy(32, 22)
    pdf.cell(0, 5, t(c['street'] + ', ' + c['city'] + ((' - ' + c['web']) if c['web'] else '')))
    pdf.set_font(fam, '', 7)
    pdf.set_xy(20, 45)
    pdf.cell(0, 4, t('%s · %s · %s' % (c['name'], c['street'], c['city'])))
    pdf.set_text_color(20, 20, 20)
    pdf.set_font(fam, '', 10)
    y = 51
    for l in ME[doc['lang']]:
        pdf.set_xy(20, y)
        pdf.cell(0, 5, t(l))
        y += 5
    y2 = 45
    for k, v in doc['meta']:
        pdf.set_xy(120, y2)
        pdf.set_font(fam, '', 9)
        pdf.cell(38, 5, t(k + (':' if v else '')))
        pdf.set_font(fam, 'B', 9)
        pdf.cell(0, 5, t(v))
        y2 += 5.5
    y = max(y, y2) + 14
    pdf.set_font(fam, 'B', 14)
    pdf.set_xy(20, y)
    pdf.cell(0, 8, t(doc['title']))
    y += 13
    pdf.set_font(fam, '', 10)
    for p in doc['body']:
        pdf.set_xy(20, y)
        pdf.multi_cell(170, 5.2, t(p))
        y = pdf.get_y() + 2.5
    if doc['items']:
        y += 3
        pdf.set_fill_color(240, 242, 246)
        pdf.rect(20, y - 1, 170, 7, 'F')
        for it in doc['items']:
            pdf.set_xy(22, y)
            pdf.cell(110, 5, t(it[0]))
            pdf.cell(18, 5, t(it[1]), align='R')
            pdf.cell(38, 5, t(it[2]), align='R')
            y += 7
    if doc['totals']:
        y += 3
        pdf.set_draw_color(r, g, b)
        pdf.line(110, y, 190, y)
        y += 2
        for i, (k, v) in enumerate(doc['totals']):
            last = i == len(doc['totals']) - 1
            pdf.set_font(fam, 'B' if last else '', 11 if last else 10)
            pdf.set_xy(110, y)
            pdf.cell(45, 6, t(k))
            pdf.cell(35, 6, t(v), align='R')
            y += 6.5
    y += 6
    pdf.set_font(fam, '', 10)
    for l in doc['closing']:
        pdf.set_xy(20, y)
        if l:
            pdf.multi_cell(170, 5.2, t(l))
            y = pdf.get_y() + 1
        else:
            y += 4
    pdf.set_draw_color(200, 200, 200)
    pdf.line(20, 272, 190, 272)
    pdf.set_font(fam, '', 7.5)
    pdf.set_text_color(110, 110, 110)
    yy = 274
    for l in footer(doc):
        pdf.set_xy(20, yy)
        pdf.cell(170, 4, t(l), align='C')
        yy += 4
    pdf.output(path)


def render_image(doc, w=1240, receipt=False):
    """the page as a raster image (for scans and photos)"""
    c = doc['c']
    if receipt:
        W, H = 620, 1180
    else:
        W, H = w, int(w * 1.414)
    img = Image.new('RGB', (W, H), (252, 251, 247))
    d = ImageDraw.Draw(img)
    s = W / 1240 if not receipt else 1.0
    def F(size, bold=False, mono=False):
        p = MONO if mono else (BOLD if bold else REG)
        return ImageFont.truetype(p, int(size * s)) if p else ImageFont.load_default()
    if receipt:
        y = 40
        f = F(26, mono=True)
        fb = F(32, bold=True)
        for l in [c['name'], c['street'], c['city'], (('USt-IdNr. ' if doc['lang'] == 'de' else 'P.IVA ') + c['vat']) if c['vat'] else '']:
            if l:
                tw = d.textlength(l, font=fb if l == c['name'] else f)
                d.text(((W - tw) / 2, y), l, fill=(20, 20, 20), font=fb if l == c['name'] else f)
                y += 44 if l == c['name'] else 34
        y += 20
        tw = d.textlength(doc['title'], font=fb)
        d.text(((W - tw) / 2, y), doc['title'], fill=(10, 10, 10), font=fb)
        y += 56
        for k, v in doc['meta']:
            d.text((40, y), (k + ' ' + v).strip(), fill=(20, 20, 20), font=f)
            y += 34
        y += 10
        d.line((30, y, W - 30, y), fill=(60, 60, 60), width=2)
        y += 20
        for it in doc['items']:
            d.text((40, y), it[0], fill=(20, 20, 20), font=f)
            tw = d.textlength(it[2], font=f)
            d.text((W - 40 - tw, y), it[2], fill=(20, 20, 20), font=f)
            y += 36
        y += 10
        d.line((30, y, W - 30, y), fill=(60, 60, 60), width=2)
        y += 20
        for i, (k, v) in enumerate(doc['totals']):
            ff = fb if i == 0 else f
            d.text((40, y), k, fill=(10, 10, 10), font=ff)
            tw = d.textlength(v, font=ff)
            d.text((W - 40 - tw, y), v, fill=(10, 10, 10), font=ff)
            y += 46 if i == 0 else 36
        y += 30
        for l in doc['closing']:
            tw = d.textlength(l, font=f)
            d.text(((W - tw) / 2, y), l, fill=(20, 20, 20), font=f)
            y += 34
        return img
    r, g, b = c['color']
    d.rectangle((int(100 * s), int(80 * s), int(150 * s), int(130 * s)), fill=(r, g, b))
    d.text((int(170 * s), int(78 * s)), c['name'], fill=(r, g, b), font=F(46, True))
    d.text((int(170 * s), int(132 * s)), c['street'] + ', ' + c['city'], fill=(90, 90, 90), font=F(24))
    d.text((int(100 * s), int(250 * s)), '%s · %s · %s' % (c['name'], c['street'], c['city']), fill=(100, 100, 100), font=F(20))
    y = 285
    for l in ME[doc['lang']]:
        d.text((int(100 * s), int(y * s)), l, fill=(20, 20, 20), font=F(28))
        y += 34
    y2 = 250
    for k, v in doc['meta']:
        d.text((int(640 * s), int(y2 * s)), k + ':', fill=(40, 40, 40), font=F(24))
        d.text((int(880 * s), int(y2 * s)), v, fill=(10, 10, 10), font=F(24, True))
        y2 += 34
    y = max(y, y2) + 70
    d.text((int(100 * s), int(y * s)), doc['title'], fill=(10, 10, 10), font=F(40, True))
    y += 80
    import textwrap
    for p in doc['body']:
        for l in textwrap.wrap(p, 78):
            d.text((int(100 * s), int(y * s)), l, fill=(20, 20, 20), font=F(28))
            y += 38
        y += 12
    for it in doc['items']:
        d.text((int(110 * s), int(y * s)), it[0], fill=(20, 20, 20), font=F(26))
        tw = d.textlength(it[2], font=F(26))
        d.text((int(1130 * s - tw), int(y * s)), it[2], fill=(20, 20, 20), font=F(26))
        y += 38
    y += 20
    for i, (k, v) in enumerate(doc['totals']):
        last = i == len(doc['totals']) - 1
        d.text((int(640 * s), int(y * s)), k, fill=(10, 10, 10), font=F(28, last))
        tw = d.textlength(v, font=F(28, last))
        d.text((int(1130 * s - tw), int(y * s)), v, fill=(10, 10, 10), font=F(28, last))
        y += 40
    y += 30
    for l in doc['closing']:
        for ll in textwrap.wrap(l, 78) or ['']:
            d.text((int(100 * s), int(y * s)), ll, fill=(20, 20, 20), font=F(28))
            y += 38
    yy = 1650
    for l in footer(doc):
        tw = d.textlength(l, font=F(20))
        d.text(((W - tw) / 2, int(yy * s)), l, fill=(90, 90, 90), font=F(20))
        yy += 28
    return img

def scanify(img, angle):
    img = img.rotate(angle, resample=Image.BICUBIC, expand=False, fillcolor=(245, 244, 240))
    px = img.load()
    W, H = img.size
    for _ in range(W * H // 300):
        x, y = rnd.randrange(W), rnd.randrange(H)
        v = rnd.randint(150, 230)
        px[x, y] = (v, v, v)
    return img.filter(ImageFilter.GaussianBlur(0.6))

def photoify(img):
    W, H = img.size
    bg = Image.new('RGB', (W + 260, H + 300), (92, 78, 66))
    d = ImageDraw.Draw(bg)
    for i in range(0, bg.size[1], 6):
        shade = 80 + int(14 * math.sin(i / 23))
        d.line((0, i, bg.size[0], i), fill=(shade + 14, shade, shade - 12))
    shadow = Image.new('RGB', (W, H), (40, 32, 26))
    bg.paste(shadow, (140, 170))
    bg.paste(img, (120, 140))
    bg = bg.rotate(-2.2, resample=Image.BICUBIC, expand=False, fillcolor=(92, 78, 66))
    return bg.filter(ImageFilter.GaussianBlur(0.5))


def main():
    os.makedirs(OUT, exist_ok=True)
    samples = []
    for doc in docs:
        path = os.path.join(OUT, doc['file'])
        if doc['kind'] == 'pdf':
            render_pdf(doc, path)
        elif doc['kind'] == 'scan':
            img = scanify(render_image(doc), rnd.uniform(-0.8, 0.8))
            img.save(path, 'PDF', resolution=150)
        else:
            img = photoify(render_image(doc, receipt=True))
            if path.endswith('.png'):
                img.save(path, 'PNG', optimize=True)
            else:
                img.save(path, 'JPEG', quality=88)
        exp = dict(doc['expect'])
        samples.append({'file': doc['file'], 'kind': doc['kind'], 'lang': doc['lang'], 'text': '\n'.join(text_lines(doc)), 'expect': exp,
                        'ownIban': MY_IBAN[doc['lang']]})
    import shutil
    shutil.copyfile(os.path.join(OUT, 'brightwave_10.pdf'), os.path.join(OUT, 'brightwave_10 (copy).pdf'))
    einvoices()
    with open(os.path.join(ROOT, 'tests', 'fixtures', 'samples.json'), 'w', encoding='utf-8') as f:
        json.dump(samples, f, ensure_ascii=False, indent=1)
    print('%d documents in %s' % (len(docs), OUT))

def einvoices():
    """E-invoices: a ZUGFeRD / Factur-X PDF (the CII XML embedded) and a bare XRechnung (UBL) file."""
    fx = os.path.join(ROOT, 'tests', 'fixtures', 'einvoice')
    xml = open(os.path.join(fx, 'zugferd-cii.xml'), 'rb').read()
    pdf = FPDF(format='A4')
    pdf.add_font('R', '', REG)
    pdf.add_font('B', '', BOLD)
    pdf.add_page()
    pdf.set_fill_color(14, 116, 144)
    pdf.rect(0, 0, 210, 8, 'F')
    pdf.set_font('B', '', 18); pdf.set_xy(20, 18); pdf.cell(0, 8, 'Nordlicht Hosting GmbH')
    pdf.set_font('R', '', 9); pdf.set_xy(20, 27); pdf.cell(0, 5, 'Kaiserkai 12 · 20457 Hamburg · USt-IdNr. DE123456789')
    pdf.set_xy(20, 48); pdf.set_font('R', '', 11)
    for line in ['Lena Fischer', 'Musterweg 5', '24103 Nordhafen']:
        pdf.cell(0, 5.5, line, new_x='LMARGIN', new_y='NEXT'); pdf.set_x(20)
    pdf.set_xy(20, 80); pdf.set_font('B', '', 15); pdf.cell(0, 8, 'Rechnung NLH-2026-11873')
    pdf.set_font('R', '', 10)
    rows = [('Rechnungsdatum', '02.11.2026'), ('Kundennummer', 'K-204417'), ('Leistungszeitraum', '01.11.2026 - 30.11.2026')]
    y = 92
    for a, b in rows:
        pdf.set_xy(20, y); pdf.cell(50, 6, a); pdf.cell(0, 6, b); y += 6
    y += 6
    pdf.set_fill_color(236, 244, 247); pdf.rect(20, y, 170, 8, 'F')
    pdf.set_font('B', '', 10); pdf.set_xy(22, y + 1); pdf.cell(110, 6, 'Leistung'); pdf.cell(20, 6, 'Menge'); pdf.cell(0, 6, 'Betrag')
    pdf.set_font('R', '', 10); y += 10
    for a, q, b in [('Webhosting Pro (November 2026)', '1', '14,90 €'), ('Domain lena-fischer.example', '2', '2,50 €')]:
        pdf.set_xy(22, y); pdf.cell(110, 6, a); pdf.cell(20, 6, q); pdf.cell(0, 6, b); y += 7
    y += 4
    for a, b in [('Nettobetrag', '17,40 €'), ('USt 19 %', '3,31 €')]:
        pdf.set_xy(120, y); pdf.cell(40, 6, a); pdf.cell(0, 6, b); y += 6
    pdf.set_font('B', '', 11); pdf.set_xy(120, y); pdf.cell(40, 7, 'Gesamtbetrag'); pdf.cell(0, 7, '20,71 €')
    pdf.set_font('R', '', 10); pdf.set_xy(20, y + 16)
    pdf.multi_cell(170, 5.5, 'Zahlbar innerhalb von 14 Tagen ohne Abzug bis 16.11.2026 auf IBAN DE89 3704 0044 0532 0130 00.\n'
                   'Diese Rechnung ist eine E-Rechnung nach ZUGFeRD / Factur-X: die maschinenlesbaren Daten sind als factur-x.xml eingebettet.')
    pdf.embed_file(bytes=xml, basename='factur-x.xml', desc='Factur-X invoice data', compress=True)
    pdf.output(os.path.join(OUT, 'Rechnung_NLH-2026-11873.pdf'))
    shutil_copy = __import__('shutil').copyfile
    shutil_copy(os.path.join(fx, 'xrechnung-ubl.xml'), os.path.join(OUT, 'xrechnung_2026-4471.xml'))


if __name__ == '__main__':
    main()
