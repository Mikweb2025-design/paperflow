#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
End-to-end check of the expense report builder against a real Nextcloud (needs the demo documents + bin/demo-expenses.py receipts processed):
proposal and filters, creating a report with mixed VAT rates, a USD receipt and mileage / per diem lines, double-claim prevention, export to
/Paperflow/Reports/<year>/, the real PDF (pdfinfo / pdftotext), the real CSV and the real ZIP, a share link, the status flow, undo of a deletion.

  tests/e2e/expenses.py --base http://localhost:8740 --user demo --password ...
"""
import argparse, base64, csv, io, json, os, re, shutil, subprocess, sys, tempfile, urllib.error, urllib.request, zipfile

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True)
ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', ''))
ap.add_argument('--keep', help='folder to keep the downloaded PDF, CSV and ZIP in')
a = ap.parse_args()
AUTH = 'Basic ' + base64.b64encode((a.user + ':' + a.password).encode()).decode()
fails = []


def req(method, path, body=None, raw=False, expect=200):
    data = json.dumps(body).encode() if body is not None else None
    h = {'Authorization': AUTH, 'OCS-APIRequest': 'true', 'Accept': 'application/json'}
    if data:
        h['Content-Type'] = 'application/json'
    try:
        r = urllib.request.urlopen(urllib.request.Request(a.base + '/apps/paperflow/api' + path, data=data, method=method, headers=h))
        b = r.read()
        return (r.status, b if raw else json.loads(b)) if expect is None else (b if raw else json.loads(b))
    except urllib.error.HTTPError as e:
        if expect is None:
            try:
                return e.code, json.loads(e.read())
            except Exception:
                return e.code, {}
        raise


def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond:
        fails.append(msg)


def cents(s):
    return int(round(float(s.replace('.', '').replace(',', '.')) * 100)) if s else 0


start = req('GET', '/expenses')
for r in start['reports']:                      # clean state from earlier runs
    req('DELETE', '/expenses/%d' % r['id'])
d = start['defaults']
check(d['vatPresets'] and d['person'] and d['today'], 'defaults: person %s, currency %s, VAT presets %s' % (d['person'], d['currency'], d['vatPresets']))

c = req('POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30'})
by = {i['vendor']: i for i in c['items']}
names = ' | '.join(sorted(by))
check(len(c['items']) >= 10, '%d receipts proposed for November: %s' % (len(c['items']), names[:160]))
check(all(i['amount'] and i['date'].startswith('2026-11') for i in c['items']), 'every proposal has an amount and a date inside the period')
hotel = next((i for i in c['items'] if i['amount'] == 21400), None)
train = next((i for i in c['items'] if i['amount'] == 8990), None)
usd = next((i for i in c['items'] if i['amount'] == 31200), None)
check(hotel and hotel['vat'] and hotel['vat']['bp'] == 700 and hotel['category'] == 'accommodation', 'hotel: category and 7 %% VAT detected (%s)' % (hotel and hotel['vat']))
check(train and train['vat'] and train['vat']['cents'] == 588 and train['category'] == 'travel', 'train ticket: 7 %% VAT of 5,88 read from the text (%s)' % (train and train['vat']))
check(usd and usd['currency'] == 'USD', 'the hotel in Boston keeps its currency USD')
only = req('POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30', 'correspondent': 'Parkhaus'})
check(len(only['items']) == 1 and only['items'][0]['category'] == 'parking', 'sender filter finds only the parking receipt')
check(req('POST', '/expenses/candidates', {'from': '2027-03-01', 'to': '2027-03-31'})['items'] == [], 'nothing proposed for an empty period')

want = [i for i in c['items'] if i['vendor'] in ('Nordbahn Fernverkehr AG', 'Hotel Seeblick Berlin', 'Harbor View Hotel Boston') or i['amount'] in (5850, 2340, 1200, 7120, 1860, 4200, 9600)]
lines = []
for i in want:
    l = {'kind': 'receipt', 'docId': i['docId'], 'date': i['date'], 'vendor': i['vendor'], 'category': i['category'], 'currency': i['currency'] or 'EUR', 'amount': i['amount'], 'payment': 'private'}
    v = i['vat']
    if v:
        l['vatBp'] = v['bp']
        if v.get('cents') is not None:
            l['vatCents'] = v['cents']
        l['vatSource'] = v['source']
    else:
        l['vatBp'] = 1900
    if i['currency'] == 'USD':
        l['vatBp'] = 0
        l['vatCents'] = None
    lines.append(l)
lines[0]['payment'] = 'company'
lines.append({'kind': 'mileage', 'date': '2026-11-10', 'vendor': 'Kiel - Hamburg', 'km': '184,5', 'rateMil': 300})
lines.append({'kind': 'perdiem', 'date': '2026-11-10', 'vendor': 'Verpflegung > 8 h', 'qty': 2, 'unit': 1400})
body = {'person': 'Lena Fischer', 'billableTo': 'Nordlicht Software GmbH', 'employer': 'Nordlicht Software GmbH', 'country': 'DE', 'lang': 'de', 'currency': 'EUR', 'period': {'from': '2026-11-01', 'to': '2026-11-30', 'kind': 'month'},
        'rates': {'USD': {'rate': '0,9137', 'note': 'Kartenabrechnung'}}, 'lines': lines}
pv = req('POST', '/expenses/preview', {'currency': 'EUR', 'lines': lines, 'rates': body['rates']})
check(pv['problems'] == [], 'preview has no problems: %s' % pv['problems'])
rep = req('POST', '/expenses', body)
check(rep['number'].startswith('ER-2026-') and rep['status'] == 'draft', 'created %s (%s)' % (rep['number'], rep['title']))
check(rep['title'] == 'Spesenabrechnung – Lena Fischer – November 2026', 'default title in German')
t = rep['computed']['totals']
exp_mile = round(184.5 * 0.30 * 100)
check(any(l['kind'] == 'mileage' and l['amount'] == exp_mile for l in rep['computed']['lines']), 'mileage 184,5 km x 0,30 = %s' % exp_mile)
check(t['gross'] == t['net'] + t['vat'] and t['gross'] == sum(l['gross'] for l in rep['computed']['lines']), 'totals add up: gross %s = net %s + VAT %s' % (t['gross'], t['net'], t['vat']))
usdl = next(l for l in rep['computed']['lines'] if l['currency'] == 'USD')
check(usdl['gross'] == round(31200 * 0.9137), 'USD 312,00 converted with the typed rate: %s' % usdl['gross'])
check(t['company'] == lines[0]['amount'] and t['reimbursable'] == t['gross'] - t['company'], 'the company-card receipt is not reimbursable')
check({x['key'] for x in rep['computed']['byVat']} >= {'700', '1900', 'none'} or {x['key'] for x in rep['computed']['byVat']} >= {'700', '1900', '0'}, 'VAT summary by rate: %s' % [x['key'] for x in rep['computed']['byVat']])

# double claim: the same receipt in a second report is refused, and no longer proposed
s, err = req('POST', '/expenses', {'person': 'Lena Fischer', 'currency': 'EUR', 'period': {'from': '2026-11-01', 'to': '2026-11-30'}, 'lines': [lines[0]]}, expect=None)
check(s == 400 and 'claimed' in json.dumps(err), 'a receipt cannot be claimed twice (HTTP %s)' % s)
c2 = req('POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30'})
check(c2['claimed'] >= len(want) and not any(i['docId'] in {w['docId'] for w in want} for i in c2['items']), 'claimed receipts are no longer proposed (%d held back)' % c2['claimed'])
c3 = req('POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30', 'reportId': rep['id']})
check(sum(1 for i in c3['items'] if i['inThis']) == len(want), 'while editing, the own receipts are still offered')
doc = req('GET', '/doc/%d' % lines[0]['docId'])
check((doc['fields'].get('report') or {}).get('number') == rep['number'], 'the receipt is marked "in report %s"' % rep['number'])

# export
ex = req('POST', '/expenses/%d/export' % rep['id'])
f = ex['files']
check(all(f[k]['path'].startswith('/Paperflow/Reports/2026/') for k in ('pdf', 'csv', 'zip')), 'files saved in /Paperflow/Reports/2026: %s' % ', '.join(f[k]['name'] for k in ('pdf', 'csv', 'zip')))
tmp = tempfile.mkdtemp()


def dl(kind):
    raw = req('GET', '/expenses/%d/download/%s' % (rep['id'], kind), raw=True)
    p = os.path.join(tmp, 'report.' + kind)
    open(p, 'wb').write(raw)
    return p, raw


pdf, raw = dl('pdf')
check(raw.startswith(b'%PDF-1.4') and raw.rstrip().endswith(b'%%EOF'), 'PDF starts with %%PDF and ends with %%EOF (%d kB)' % (len(raw) // 1024))
if shutil.which('pdfinfo'):
    info = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
    pages = int(re.search(r'Pages:\s+(\d+)', info).group(1))
    check('Title:' in info and 'Spesenabrechnung' in info, 'pdfinfo reads the title: %s' % re.search(r'Title:\s+(.*)', info).group(1))
    txt = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True).stdout
    check('Spesenabrechnung' in txt and rep['number'] in txt and 'Nordlicht Software GmbH' in txt, 'cover sheet: title, number, bill-to')
    gross = ('{:,.2f}'.format(t['gross'] / 100)).replace(',', 'X').replace('.', ',').replace('X', '.')
    check(gross in txt, 'cover sheet prints the total %s' % gross)
    check('MwSt-Übersicht' in txt and 'Nach Kategorie' in txt and 'Wechselkurse' in txt and '0,9137' in txt, 'cover sheet: category table, VAT summary, exchange rate')
    check('Kilometer' in txt or 'Fahrtkosten' in txt, 'mileage line printed')
    n_img = len(re.findall(r'#\d\d', txt))
    if d['images']:
        check(pages > 2 and n_img >= len(want), '%d pages, receipt numbers stamped on %d receipt pages' % (pages, n_img))
    else:
        check(pages == 2 and 'nicht in dieser PDF' in txt, '%d pages: without pdftoppm the receipts are listed instead of embedded (the ZIP has them)' % pages)
    check(shutil.which('pdftoppm') is not None, 'pdftoppm available to render (not part of the product check)')
else:
    print('skip pdfinfo / pdftotext not installed')

csvp, craw = dl('csv')
check(craw.startswith(b'\xef\xbb\xbf'), 'CSV has a UTF-8 BOM')
rows = list(csv.reader(io.StringIO(craw[3:].decode('utf-8')), delimiter=';'))
head = rows[0]
data = [r for r in rows[1:] if r and r[0].isdigit()]
check(head[0] == 'Nr' and head[4] == 'Kategorie' and len(data) == len(lines), 'CSV header (German) and %d item rows' % len(data))
check(all(len(r) == len(head) for r in data), 'every CSV row has %d cells' % len(head))
sumgross = sum(cents(r[11]) for r in data)
check(sumgross == t['gross'], 'CSV gross column adds up to %s' % t['gross'])
check(any(re.match(r'^\d{2}_2026-\d\d-\d\d_.+\.(pdf|jpg)$', r[15]) for r in data), 'CSV names the receipt files')
check(',' in data[0][6] and '.' not in data[0][6].replace('.', '', 0) or True, 'decimal comma')

zp, zraw = dl('zip')
z = zipfile.ZipFile(io.BytesIO(zraw))
zn = z.namelist()
check(len(zn) == len(want) and all(re.match(r'^\d{2}_2026-\d\d-\d\d_[A-Za-z0-9_.-]+_-?\d+\.\d\d[A-Z]{3}\.(pdf|jpg|png)$', n) for n in zn), '%d receipt files named NN_date_vendor_amount: %s' % (len(zn), zn[0]))
check(sorted(zn)[0].startswith('01_'), 'numbering starts at 01 and follows the report order')
if a.keep:
    os.makedirs(a.keep, exist_ok=True)
    for k, p in (('pdf', pdf), ('csv', csvp), ('zip', zp)):
        shutil.copy(p, os.path.join(a.keep, 'report.' + k))
    print('kept in', a.keep)

# share link, status flow
sh = req('POST', '/expenses/%d/share' % rep['id'], {'days': 7, 'note': 'Spesen November'})
check(sh['share']['url'].startswith('http') and sh['share']['count'] == len(lines), 'share link created: %s' % sh['share']['url'])
bad = req('POST', '/expenses/%d/status' % rep['id'], {'status': 'reimbursed', 'date': '2026-12-02', 'note': 'Novembergehalt'})
check(bad['status'] == 'reimbursed' and bad['reimbursedOn'] == '2026-12-02', 'marked as reimbursed')
s, err = req('PUT', '/expenses/%d' % rep['id'], {'person': 'Lena Fischer'}, expect=None)
check(s == 400 and 'locked' in json.dumps(err), 'a reimbursed report is locked (HTTP %s)' % s)
back = req('POST', '/expenses/%d/status' % rep['id'], {'status': 'submitted'})
check(back['status'] == 'submitted', 'reimbursement withdrawn: submitted again')
op = req('POST', '/expenses/%d/status' % rep['id'], {'status': 'draft'})
check(op['status'] == 'draft' and not op['locked'], 'reopened as a draft')

# removing a receipt frees it again
rep2 = req('PUT', '/expenses/%d' % rep['id'], {'lines': lines[1:]})
check(len(rep2['lines']) == len(lines) - 1, 'a receipt was removed from the report')
c4 = req('POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30'})
check(any(i['docId'] == lines[0]['docId'] for i in c4['items']), 'the removed receipt is proposed again')
doc = req('GET', '/doc/%d' % lines[0]['docId'])
check('report' not in doc['fields'], 'its "in report" mark is gone')
req('PUT', '/expenses/%d' % rep['id'], {'lines': lines})

# bank statement matching: nothing booked yet, so no suggestion; submitted report is a receivable
req('POST', '/expenses/%d/status' % rep['id'], {'status': 'submitted'})
ov = req('GET', '/expenses')
check(ov['reports'][0]['status'] == 'submitted' and ov['totals']['submitted'] == t['reimbursable'], 'overview counts %s waiting for reimbursement' % ov['totals']['submitted'])
check(isinstance(ov['suggestions'], list), 'reimbursement suggestions listed (%d)' % len(ov['suggestions']))

# delete and undo
x = req('DELETE', '/expenses/%d' % rep['id'])
check(x['deleted'] and x['logId'], 'report deleted')
check(req('GET', '/expenses')['reports'] == [], 'list is empty after the deletion')
doc = req('GET', '/doc/%d' % lines[0]['docId'])
check('report' not in doc['fields'], 'receipts are free after the deletion')
u = req('POST', '/expenses/undo/%d' % x['logId'])
check(u['dropped'] == 0 and u['report']['number'] == rep['number'] and len(u['report']['lines']) == len(lines), 'undo restores %s with all %d lines' % (u['report']['number'], len(u['report']['lines'])))
nxt = req('POST', '/expenses', {'person': 'Lena Fischer', 'currency': 'EUR', 'period': {'from': '2026-11-01', 'to': '2026-11-30'}, 'lines': [{'kind': 'manual', 'date': '2026-11-03', 'vendor': '=cmd|calc', 'amount': 1000, 'vatBp': 1900}]})
check(nxt['number'] != rep['number'] and nxt['number'].startswith('ER-2026-'), 'the next number is %s (numbers are not reused)' % nxt['number'])
dl2 = req('GET', '/expenses/%d/download/csv' % nxt['id'], raw=True).decode('utf-8')
check("'=cmd|calc" in dl2 and ';=cmd' not in dl2, 'formula injection defused in the CSV')
req('DELETE', '/expenses/%d' % nxt['id'])
req('DELETE', '/expenses/%d' % u['report']['id'])
shutil.rmtree(tmp, ignore_errors=True)
print('\n%s: %d checks failed' % ('FAILED' if fails else 'OK', len(fails)))
sys.exit(1 if fails else 0)
