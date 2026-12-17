#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Builds a synthetic mailbox of .eml files for the Mail-in end-to-end tests (fpdf + Pillow, no network).

  tests/e2e/make_mail_fixture.py --out /tmp/pf-mail-fixture

Writes <out>/mailbox/*.eml, <out>/mailbox/mailbox.json and <out>/fixture.json (expected facts).
Everything is synthetic; no real persons, invoices or addresses.
"""
import argparse
import base64
import datetime
import email.policy
import email.utils
import hashlib
import io
import json
import os
import quopri
import random
from email.message import EmailMessage

from fpdf import FPDF
from PIL import Image, ImageDraw


def make_pdf(title, lines):
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font('Helvetica', 'B', 16)
    pdf.cell(0, 10, title, new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Helvetica', '', 11)
    for line in lines:
        pdf.cell(0, 7, line, new_x='LMARGIN', new_y='NEXT')
    return bytes(pdf.output())


def make_jpeg_scan():
    w, h = 900, 1200
    img = Image.new('RGB', (w, h), (248, 246, 240))
    d = ImageDraw.Draw(img)
    d.rectangle([40, 40, w - 40, 180], outline=(60, 60, 60), width=4)
    d.text((70, 70), 'QUITTUNG', fill=(20, 20, 20))
    d.text((70, 120), 'Brotzeit Bäckerei Wendt', fill=(20, 20, 20))
    d.text((70, 220), 'Datum: 17.12.2026   Betrag: 12,40 EUR', fill=(20, 20, 20))
    rnd = random.Random(4711)
    px = img.load()
    for _ in range(45000):
        x = rnd.randrange(w)
        y = rnd.randrange(h)
        px[x, y] = (rnd.randrange(200, 256), rnd.randrange(200, 256), rnd.randrange(200, 256))
    buf = io.BytesIO()
    img.save(buf, format='JPEG', quality=86)
    return buf.getvalue()


def make_tiny_png():
    img = Image.new('RGBA', (120, 40), (20, 90, 160, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([6, 6, 114, 34], outline=(255, 255, 255, 255), width=2)
    buf = io.BytesIO()
    img.save(buf, format='PNG')
    data = buf.getvalue()
    assert len(data) < 30720, len(data)
    return data


def sha(b):
    return hashlib.sha256(b).hexdigest()


def addr(name, email_addr):
    return email.utils.formataddr((name, email_addr))


def base_msg(subject, frm, to, mid, when, body=''):
    m = EmailMessage(policy=email.policy.SMTP)
    m['From'] = frm
    m['To'] = to
    m['Subject'] = subject
    m['Date'] = email.utils.format_datetime(when)
    m['Message-ID'] = mid
    if body:
        m.set_content(body)
    return m


def add_attachment(m, data, filename, maintype, subtype):
    m.add_attachment(data, maintype=maintype, subtype=subtype, filename=filename)


def raw_message(headers, body):
    lines = []
    for k, v in headers:
        lines.append(k + ': ' + v)
    return ('\r\n'.join(lines) + '\r\n\r\n').encode('utf-8') + body


def build(out):
    mb = os.path.join(out, 'mailbox')
    os.makedirs(mb, exist_ok=True)
    today = datetime.date.today()
    tz = datetime.timezone.utc
    def dt(h, mi=0):
        return datetime.datetime(today.year, today.month, today.day, h, mi, 0, tzinfo=tz)

    sw = 'billing@stadtwerke-nord.example'
    kfz = 'rechnungen@kfz-versicherung.example'
    cloud = 'invoices@cloudhost.example'
    me = 'alice@example.test'
    tag = 'alice+paperflow@example.test'

    pdf_sw = make_pdf('Rechnung Dezember 2026', ['Stadtwerke Nord GmbH', 'Kundennummer 4711', 'Rechnungsnummer RE-2026-12-889', 'Betrag: 86,35 EUR', 'Faellig am 31.12.2026', 'Abschlag Strom und Wasser'])
    pdf_kfz = make_pdf('Beitragsrechnung Q1 2027', ['KFZ Versicherung AG', 'Vertrag KFZ-2027-441', 'Betrag: 142,50 EUR', 'Faellig am 15.01.2027', 'Haftpflicht und Teilkasko'])
    pdf_police = make_pdf('Versicherungspolice 2027', ['KFZ Versicherung AG', 'Police POL-2027-778', 'Gueltig ab 01.01.2027', 'Deckungssumme 100.000.000 EUR'])
    pdf_fake_jpg = make_pdf('PDF als JPG getarnt', ['Stadtwerke Nord GmbH', 'Anhang mit falscher Endung', 'Inhalt ist ein echtes PDF', 'Betrag: 19,90 EUR'])
    pdf_nested = make_pdf('Rahmenvertrag Nested', ['KFZ Versicherung AG', 'Rahmenvertrag RV-2027-2', 'Laufzeit 24 Monate', 'Monatlich kuendbar'])
    pdf_maerz = make_pdf('Rechnung Maerz 2027', ['Stadtwerke Nord GmbH', 'Rechnungsnummer RE-2027-03-101', 'Betrag: 77,10 EUR', 'Maerz Abschlag'])
    pdf_chinese = make_pdf('Invoice 2027', ['KFZ Versicherung AG', 'Invoice CN-2027-5', 'Amount: 55,00 EUR', 'Chinese filename test'])
    pdf_cloud = make_pdf('Cloud Rechnung 2027', ['Cloudhost GmbH', 'Rechnung CH-2027-9', 'Betrag: 23,40 EUR', 'Server Hosting Januar'])
    pdf_bezahlt = make_pdf('Bezahlt Rechnung', ['KFZ Versicherung AG', 'Bereits gelesene Mail', 'Betrag: 11,00 EUR'])
    scan_jpg = make_jpeg_scan()
    logo_png = make_tiny_png()

    msgs = []  # (file, flags, raw)
    facts = {'senders': {'sw': sw, 'kfz': kfz, 'cloud': cloud}, 'allowed': [sw, 'kfz-versicherung.example'],
             'hashes': {}, 'files': {}, 'subjects': {}, 'today': today.isoformat(), 'uidvalidity': 4111}

    def add(fn, raw, flags=None):
        with open(os.path.join(mb, fn), 'wb') as f:
            f.write(raw)
        msgs.append({'file': fn, 'flags': list(flags or [])})
        facts['files'][fn] = len(raw)
        return raw

    # 1: Stadtwerke invoice PDF (unread)
    m = base_msg('Rechnung Dezember 2026', addr('Stadtwerke Nord', sw), me, '<sw-2026-12@stadtwerke-nord.example>', dt(8, 1), 'Anbei Ihre Rechnung fuer Dezember.')
    add_attachment(m, pdf_sw, 'Rechnung_Dezember.pdf', 'application', 'pdf')
    add('01_stadtwerke_invoice.eml', m.as_bytes())
    facts['hashes']['pdf_sw'] = sha(pdf_sw)
    facts['subjects']['01'] = 'Rechnung Dezember 2026'

    # 2: KFZ invoice PDF (unread)
    m = base_msg('Beitragsrechnung Q1 2027', addr('KFZ Versicherung', kfz), me, '<kfz-2027-q1@kfz-versicherung.example>', dt(8, 5), 'Ihre Beitragsrechnung.')
    add_attachment(m, pdf_kfz, 'Beitrag_Q1.pdf', 'application', 'pdf')
    add('02_kfz_invoice.eml', m.as_bytes())
    facts['hashes']['pdf_kfz'] = sha(pdf_kfz)

    # 3: image-only JPEG scan (unread)
    m = base_msg('Scan Quittung', addr('Stadtwerke Nord', sw), me, '<scan-1@stadtwerke-nord.example>', dt(8, 10), 'Eingescannte Quittung.')
    add_attachment(m, scan_jpg, 'quittung_scan.jpg', 'image', 'jpeg')
    add('03_scan_jpeg.eml', m.as_bytes())
    facts['hashes']['scan_jpg'] = sha(scan_jpg)

    # 4: tiny inline logo + big PDF (unread), multipart/related
    boundary = 'BOUNDARY_LOGO_4'
    raw4 = raw_message([
        ('From', addr('KFZ Versicherung', kfz)), ('To', me), ('Subject', 'Police mit Logo'),
        ('Date', email.utils.format_datetime(dt(8, 15))), ('Message-ID', '<police-logo@kfz-versicherung.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/related; boundary="' + boundary + '"'),
    ], (
        ('--' + boundary + '\r\n'
         'Content-Type: text/plain; charset=utf-8\r\n'
         'Content-Transfer-Encoding: quoted-printable\r\n\r\n'
         'Bitte entnehmen Sie die Police dem Anhang.\r\n\r\n'
         '--' + boundary + '\r\n'
         'Content-Type: image/png; name="logo.png"\r\n'
         'Content-Disposition: inline; filename="logo.png"\r\n'
         'Content-ID: <logo@kfz-versicherung.example>\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(logo_png).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + boundary + '\r\n'
         'Content-Type: application/pdf; name="Police_2027.pdf"\r\n'
         'Content-Disposition: attachment; filename="Police_2027.pdf"\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(pdf_police).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + boundary + '--\r\n').encode('utf-8')))
    add('04_inline_logo.eml', raw4)
    facts['hashes']['pdf_police'] = sha(pdf_police)

    # 5: lying extensions: exe renamed .pdf + PDF renamed .jpg
    exe_bytes = b'MZ\x90\x00\x03\x00\x00\x00' + b'\x00' * 120 + b'This is not a PDF' * 20
    boundary = 'BOUNDARY_LIES_5'
    raw5 = raw_message([
        ('From', addr('Stadtwerke Nord', sw)), ('To', me), ('Subject', 'Anhang Test'),
        ('Date', email.utils.format_datetime(dt(8, 20))), ('Message-ID', '<lies-5@stadtwerke-nord.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/mixed; boundary="' + boundary + '"'),
    ], (
        ('--' + boundary + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nAnbei zwei Anhaenge.\r\n\r\n'
         '--' + boundary + '\r\n'
         'Content-Type: application/pdf; name="trojan.pdf"\r\n'
         'Content-Disposition: attachment; filename="trojan.pdf"\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(exe_bytes).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + boundary + '\r\n'
         'Content-Type: image/jpeg; name="scan_fake.jpg"\r\n'
         'Content-Disposition: attachment; filename="scan_fake.jpg"\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(pdf_fake_jpg).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + boundary + '--\r\n').encode('utf-8')))
    add('05_lying_extensions.eml', raw5)
    facts['hashes']['pdf_fake_jpg'] = sha(pdf_fake_jpg)

    # 6: nested multipart/alternative + nested multipart/mixed with attachment
    b1, b2, b3 = 'B1_NESTED', 'B2_ALT', 'B3_MIX'
    raw6 = raw_message([
        ('From', addr('KFZ Versicherung', kfz)), ('To', me), ('Subject', 'Nested multipart'),
        ('Date', email.utils.format_datetime(dt(8, 25))), ('Message-ID', '<nested-6@kfz-versicherung.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/mixed; boundary="' + b1 + '"'),
    ], (
        ('--' + b1 + '\r\nContent-Type: multipart/alternative; boundary="' + b2 + '"\r\n\r\n'
         '--' + b2 + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nVertrag im Anhang.\r\n\r\n'
         '--' + b2 + '\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<html><body><p>Vertrag im Anhang.</p></body></html>\r\n\r\n'
         '--' + b2 + '--\r\n\r\n'
         '--' + b1 + '\r\nContent-Type: multipart/mixed; boundary="' + b3 + '"\r\n\r\n'
         '--' + b3 + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nHinweis.\r\n\r\n'
         '--' + b3 + '\r\nContent-Type: application/pdf; name="Vertrag_Nested.pdf"\r\n'
         'Content-Disposition: attachment; filename="Vertrag_Nested.pdf"\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(pdf_nested).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + b3 + '--\r\n\r\n'
         '--' + b1 + '--\r\n').encode('utf-8')))
    add('06_nested_alt.eml', raw6)
    facts['hashes']['pdf_nested'] = sha(pdf_nested)

    # 7: RFC 2231 filename with umlaut, quoted-printable attachment body
    b7 = 'B7_QP'
    qp_pdf = quopri.encodestring(pdf_maerz).decode('ascii').replace('\n', '\r\n')
    raw7 = raw_message([
        ('From', addr('Stadtwerke Nord', sw)), ('To', me), ('Subject', '=?UTF-8?Q?Rechnung_M=C3=A4rz?='),
        ('Date', email.utils.format_datetime(dt(8, 30))), ('Message-ID', '<maerz-7@stadtwerke-nord.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/mixed; boundary="' + b7 + '"'),
    ], (
        ('--' + b7 + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nRechnung Maerz.\r\n\r\n'
         '--' + b7 + '\r\n'
         "Content-Type: application/pdf\r\n"
         "Content-Disposition: attachment; filename*=UTF-8''Rechnung_M%C3%A4rz.pdf\r\n"
         'Content-Transfer-Encoding: quoted-printable\r\n\r\n' + qp_pdf + '\r\n'
         '--' + b7 + '--\r\n').encode('utf-8')))
    add('07_umlaut_qp.eml', raw7)
    facts['hashes']['pdf_maerz'] = sha(pdf_maerz)

    # 8: RFC 2047 encoded-word filename with Chinese characters
    b8 = 'B8_CN'
    cn_b64 = base64.b64encode('发票.pdf'.encode('utf-8')).decode('ascii')
    raw8 = raw_message([
        ('From', addr('KFZ Versicherung', kfz)), ('To', me), ('Subject', '=?UTF-8?B?' + base64.b64encode('发票附件'.encode('utf-8')).decode('ascii') + '?='),
        ('Date', email.utils.format_datetime(dt(8, 35))), ('Message-ID', '<cn-8@kfz-versicherung.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/mixed; boundary="' + b8 + '"'),
    ], (
        ('--' + b8 + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nInvoice attached.\r\n\r\n'
         '--' + b8 + '\r\n'
         'Content-Type: application/pdf; name="=?UTF-8?B?' + cn_b64 + '?="\r\n'
         'Content-Disposition: attachment; filename="=?UTF-8?B?' + cn_b64 + '?="\r\n'
         'Content-Transfer-Encoding: base64\r\n\r\n' + base64.encodebytes(pdf_chinese).decode('ascii').replace('\n', '\r\n') + '\r\n'
         '--' + b8 + '--\r\n').encode('utf-8')))
    add('08_chinese_2047.eml', raw8)
    facts['hashes']['pdf_chinese'] = sha(pdf_chinese)

    # 9: duplicate invoice by Message-ID (same as #1) and same attachment
    m = base_msg('Rechnung Dezember 2026 (Kopie)', addr('Stadtwerke Nord', sw), me, '<sw-2026-12@stadtwerke-nord.example>', dt(8, 40), 'Kopie der Rechnung.')
    add_attachment(m, pdf_sw, 'Rechnung_Dezember.pdf', 'application', 'pdf')
    add('09_duplicate_messageid.eml', m.as_bytes())

    # 10: duplicate attachment by SHA-256 with a new Message-ID
    m = base_msg('Nochmal Rechnung', addr('Stadtwerke Nord', sw), me, '<sw-2026-12-copy@stadtwerke-nord.example>', dt(8, 45), 'Noch einmal dieselbe Rechnung.')
    add_attachment(m, pdf_sw, 'Rechnung_Dezember_nochmal.pdf', 'application', 'pdf')
    add('10_duplicate_attachment.eml', m.as_bytes())

    # 11: text-only invoice mail (no attachment)
    m = base_msg('Textrechnung', addr('Stadtwerke Nord', sw), me, '<text-11@stadtwerke-nord.example>', dt(8, 50),
                 'Rechnung ohne Anhang\nRechnungsnummer RE-2026-12-990\nBetrag: 33,00 EUR\nFaellig am 20.01.2027\nBitte ueberweisen Sie den Betrag.')
    add('11_text_only.eml', m.as_bytes())

    # 12: calendar invite
    b12 = 'B12_CAL'
    ics = ('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:evt-12@kfz-versicherung.example\r\n'
           'DTSTART:20261220T100000Z\r\nSUMMARY:Termin Versicherung\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n')
    raw12 = raw_message([
        ('From', addr('KFZ Versicherung', kfz)), ('To', me), ('Subject', 'Termin Versicherung'),
        ('Date', email.utils.format_datetime(dt(8, 55))), ('Message-ID', '<cal-12@kfz-versicherung.example>'),
        ('MIME-Version', '1.0'), ('Content-Type', 'multipart/mixed; boundary="' + b12 + '"'),
    ], (
        ('--' + b12 + '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nEinladung zum Termin.\r\n\r\n'
         '--' + b12 + '\r\nContent-Type: text/calendar; method=REQUEST; charset=utf-8\r\n'
         'Content-Disposition: attachment; filename="invite.ics"\r\n\r\n' + ics + '\r\n'
         '--' + b12 + '--\r\n').encode('utf-8')))
    add('12_calendar_invite.eml', raw12)

    # 13: already read invoice
    m = base_msg('Schon gelesen', addr('KFZ Versicherung', kfz), me, '<seen-13@kfz-versicherung.example>', dt(9, 0), 'Bereits gelesen.')
    add_attachment(m, pdf_bezahlt, 'Bezahlt.pdf', 'application', 'pdf')
    add('13_seen_invoice.eml', m.as_bytes(), flags=['\\Seen'])
    facts['hashes']['pdf_bezahlt'] = sha(pdf_bezahlt)

    # 14: sender not allowed initially
    m = base_msg('Cloud Rechnung 2027', addr('Cloudhost Billing', cloud), me, '<cloud-14@cloudhost.example>', dt(9, 5), 'Ihre Cloud Rechnung.')
    add_attachment(m, pdf_cloud, 'Cloud_Rechnung.pdf', 'application', 'pdf')
    add('14_not_allowed.eml', m.as_bytes())
    facts['hashes']['pdf_cloud'] = sha(pdf_cloud)

    # 15: attachment over 25 MB (raw mail ~35 MB base64, still under the 60 MB run budget)
    big_size = 25 * 1024 * 1024 + 1024
    big_pdf = b'%PDF-1.4\n' + b'X' * big_size + b'\n%%EOF\n'
    m = base_msg('Riesiger Anhang', addr('Stadtwerke Nord', sw), me, '<big-15@stadtwerke-nord.example>', dt(9, 10), 'Zu grosser Anhang.')
    add_attachment(m, big_pdf, 'Riesig.pdf', 'application', 'pdf')
    add('15_too_big.eml', m.as_bytes())
    facts['hashes']['big_pdf'] = sha(big_pdf)

    # 16: tag-address mail (for tag rule test; sender not allowed in senders mode)
    m = base_msg('Rechnung per Tag', addr('Cloudhost Billing', cloud), tag, '<tag-16@cloudhost.example>', dt(9, 15), 'An die Tag-Adresse.')
    add_attachment(m, pdf_cloud, 'Cloud_Tag.pdf', 'application', 'pdf')
    add('16_tag_address.eml', m.as_bytes())

    # extra mail written to disk but not in the initial manifest; appended later for the UIDVALIDITY reset test
    pdf_reset = make_pdf('Rechnung April 2027', ['Stadtwerke Nord GmbH', 'Rechnungsnummer RE-2027-04-202', 'Betrag: 64,20 EUR', 'Nach UIDVALIDITY-Wechsel'])
    m = base_msg('Rechnung April 2027', addr('Stadtwerke Nord', sw), me, '<sw-2027-04@stadtwerke-nord.example>', dt(9, 20), 'Neue Rechnung nach Reset.')
    add_attachment(m, pdf_reset, 'Rechnung_April.pdf', 'application', 'pdf')
    with open(os.path.join(mb, '17_new_after_reset.eml'), 'wb') as f:
        f.write(m.as_bytes())
    facts['hashes']['pdf_reset'] = sha(pdf_reset)
    facts['reset_file'] = '17_new_after_reset.eml'

    with open(os.path.join(mb, 'mailbox.json'), 'w', encoding='utf-8') as f:
        json.dump({'uidvalidity': facts['uidvalidity'], 'messages': msgs}, f, ensure_ascii=False, indent=1)
    facts['messages'] = msgs
    with open(os.path.join(out, 'fixture.json'), 'w', encoding='utf-8') as f:
        json.dump(facts, f, ensure_ascii=False, indent=1)
    print('fixture written to %s: %d mails' % (out, len(msgs)))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    build(a.out)
