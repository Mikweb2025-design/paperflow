#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Checks a user's Paperflow data after the demo documents were processed: types and filing, duplicate, paid-matching,
subscriptions radar, warranty wallet, tax package ZIP, ask, EPC QR (decoded with OpenCV when available),
unified search, notifications and undo. Prints a report and exits 1 on a failed check.

  tests/e2e/api_check.py --base http://localhost:8740 --user demo --password ...
"""
import argparse, base64, io, json, re, sys, urllib.error, urllib.parse, urllib.request, zipfile

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True)
ap.add_argument('--user', required=True)
ap.add_argument('--password', required=True)
ap.add_argument('--ocr', action='store_true', help='OCR tools are installed: expect scans and photos to be read')
ap.add_argument('--undo', action='store_true', help='also undo the filing of one document and file it again')
a = ap.parse_args()
AUTH = 'Basic ' + base64.b64encode((a.user + ':' + a.password).encode()).decode()
fails = []


def req(method, path, body=None, raw=False, ocs=False):
    url = a.base + path
    data = json.dumps(body).encode() if body is not None else None
    h = {'Authorization': AUTH, 'OCS-APIRequest': 'true', 'Accept': 'application/json'}
    if data:
        h['Content-Type'] = 'application/json'
    r = urllib.request.urlopen(urllib.request.Request(url, data=data, method=method, headers=h))
    b = r.read()
    return b if raw else json.loads(b)


def api(method, path, body=None, raw=False):
    return req(method, '/apps/paperflow/api' + path, body, raw)


def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond:
        fails.append(msg)


docs = api('GET', '/docs?status=filed,review')['docs']
by = {d['original']: d for d in docs}
check(len(docs) >= 30, '%d documents filed or in review' % len(docs))
filed = [d for d in docs if d['status'] == 'filed']
check(all(d['path'].startswith('/Paperflow/Archive/') for d in filed), 'every filed document is in /Paperflow/Archive')
d = by.get('IMG_20261103_scan.pdf')
check(d and d['type'] == 'invoice' and d['correspondent'] == 'Stadtwerke Nordhafen GmbH' and d['amount'] == 8635 and d['due'] == '2026-12-10', 'Stadtwerke invoice understood (type, sender, amount, due date)')
check(d and re.search(r'2026-11-03 Stadtwerke Nordhafen GmbH .* 86[.,]35 EUR\.pdf$', d['path']) is not None, 'renamed by pattern: ' + (d['path'] if d else '-'))
if a.ocr:
    k = by.get('Kontoauszug_2026_11.pdf')
    check(k and k['type'] == 'bank' and k['engine'] in ('ocrmypdf', 'tesseract'), 'scanned bank statement read by OCR (%s)' % (k and k['engine']))
    r = by.get('IMG_4821.jpg')
    check(r and r['type'] == 'receipt' and r['correspondent'] == 'Brotzeit Bäckerei Wendt', 'photo of a receipt read by OCR')
    check(any(x['fields'].get('boxes') for x in docs), 'highlight boxes found on page images')
    # paid-matching
    paid = [x for x in docs if x['paid'] and x.get('paidRef')]
    check(len(paid) >= 2, 'bank statement marked %d bills as paid: %s' % (len(paid), ', '.join(x['correspondent'] + ' ' + str(x['amount']) for x in paid)))
    st = api('GET', '/statement/%d' % k['id'])
    check(len(st['transactions']) >= 6, '%d bookings read from the statement' % len(st['transactions']))
dup = by.get('brightwave_10.pdf') if by.get('brightwave_10.pdf', {}).get('dupOf') else by.get('brightwave_10 (copy).pdf')
check(dup is not None and dup.get('dupOf') and dup['status'] == 'review', 'identical copy flagged as duplicate and kept for review')
# tags
names = {d['type'] for d in filed}
if not a.ocr:
    rev = [d for d in docs if d['status'] == 'review']
    check(len(rev) >= 5 and all(d['path'].startswith('/Paperflow/Inbox/') for d in rev), 'without OCR tools: %d unreadable documents wait in the review, nothing misfiled' % len(rev))
    check(all(d['engine'] in ('php', 'php-pdfparser', 'none', 'e-invoice', 'xml') for d in docs), 'without OCR tools only the PHP reader was used')
check(not a.ocr or {'invoice', 'receipt', 'insurance', 'tax', 'contract', 'warranty'} <= names, 'all main types present: ' + ', '.join(sorted(names)))
# insights
subs = api('GET', '/subscriptions')
cs = {i['correspondent']: i for i in subs['items']}
check('Stadtwerke Nordhafen GmbH' in cs and cs['Stadtwerke Nordhafen GmbH']['period'] == 'monthly', 'subscriptions: Stadtwerke monthly')
check(not a.ocr or any(i.get('priceUp') for i in subs['items']), 'subscriptions: price increase detected')
check(any((i.get('contract') or {}).get('cancelBy') for i in subs['items']), 'subscriptions: cancellation deadline of a contract')
war = api('GET', '/warranties')
prods = [(i['product'], i['status']) for i in war['items']]
check(len(war['items']) >= (3 if a.ocr else 2), 'warranty wallet: %s' % prods)
tax = api('GET', '/tax?year=2026')
check(len(tax['categories']) >= (2 if a.ocr else 1), 'tax package 2026: ' + ', '.join('%s %d' % (c['label'], c['total']) for c in tax['categories']))
z = zipfile.ZipFile(io.BytesIO(api('GET', '/tax/2026/package', raw=True)))
names = z.namelist()
check(any(n.endswith('.csv') for n in names) and any(n.endswith('.pdf') and '/00 ' in n for n in names) and len(names) >= (4 if a.ocr else 3), 'tax ZIP with %d files (CSV + summary PDF)' % len(names))
for q, want in [('Wie viel habe ich 2026 für Strom bezahlt?', 'Strom'), ('Quando posso disdire il contratto del telefono?', 'FunkNetz'), ('What is due next?', '')]:
    r = api('POST', '/ask', {'q': q})
    check(r.get('ok') and want in r.get('text', ''), 'ask: %s -> %s' % (q, r.get('text')))
# EPC QR
inv = by.get('IMG_20261103_scan.pdf')
one = api('GET', '/doc/%d' % inv['id'])
epc = one.get('epc') or {}
check(epc.get('payload', '').startswith('BCD\n002\n1\nSCT') and 'DE34200505501234567890' in epc.get('payload', '') and 'EUR86.35' in epc.get('payload', ''), 'EPC payload for the open invoice')
try:
    import cv2, numpy as np
    svg = epc['svg']
    n = int(re.search(r'viewBox="0 0 (\d+)', svg).group(1))
    img = np.full((n, n), 255, np.uint8)
    for x, y, w, hh in re.findall(r'M(\d+) (\d+)h(\d+)v(\d+)', re.search(r'<path[^>]* d="([^"]+)"', svg).group(1)):
        img[int(y):int(y) + int(hh), int(x):int(x) + int(w)] = 0
    txt, _, _ = cv2.QRCodeDetector().detectAndDecode(cv2.resize(img, (n * 8, n * 8), interpolation=cv2.INTER_NEAREST))
    check(txt == epc['payload'], 'EPC QR decodes to the payload (OpenCV)')
except ImportError:
    print('skip QR decode (no OpenCV)')
# unified search (OCS)
s = req('GET', '/ocs/v2.php/search/providers/paperflow/search?term=Nachzahlung&format=json')
entries = s['ocs']['data']['entries']
check(any('Finanzamt' in (e.get('subline', '') + e.get('title', '')) for e in entries), 'unified search finds "Nachzahlung" (%d hits)' % len(entries))
# notifications
api('GET', '/inbox')
n = req('GET', '/ocs/v2.php/apps/notifications/api/v2/notifications?format=json')['ocs']['data']
pn = [x['subject'] for x in n if x['app'] == 'paperflow']
check(len(pn) >= 1, 'notifications: ' + ' | '.join(pn[:4]))
# undo
if a.undo:
    h = api('GET', '/history')['history']
    log = next(l for l in h if l['kind'] == 'file' and not l['undone'])
    before = api('GET', '/doc/%d' % log['docId'])
    r = api('POST', '/undo/%d' % log['id'])
    after = r['doc']
    check(after['status'] == 'review' and after['path'].startswith('/Paperflow/Inbox/'), 'undo: %s went back to %s' % (before['name'], after['path']))
    again = api('POST', '/doc/%d/accept' % log['docId'], {})
    check(again['status'] == 'filed' and again['path'] == before['path'], 'filed again to the same place')
# ---- 0.4.0: savings, retention, year story, stack splitter, share target
sv = api('GET', '/savings')
check(isinstance(sv['cards'], list) and 'summary' in sv and all('id' in c and 'titleKey' in c and c['confidence'] in ('high', 'medium', 'low') for c in sv['cards']), 'savings: %d cards, total %s' % (len(sv['cards']), sv['total']))
if sv['cards']:
    cid = sv['cards'][0]['id']
    sv2 = api('POST', '/savings/action', {'action': 'dismiss', 'id': cid})
    check(all(c['id'] != cid for c in sv2['cards']) and cid in sv2['summary'].get('dismissed', 0) * [cid] or all(c['id'] != cid for c in sv2['cards']), 'savings: a dismissed card is gone')
    api('POST', '/savings/action', {'action': 'restore', 'id': cid})
rt = api('GET', '/retention')
check(rt['counts'].keys() >= {'keep', 'soon', 'removable', 'forever'} and rt['disclaimerKey'] == 'retention.disclaimer' and rt['settings']['context'] == 'private', 'retention: %s' % rt['counts'])
rs = api('POST', '/retention/settings', {'country': 'DE', 'context': 'business'})
check(rs['settings']['country'] == 'DE' and rs['settings']['context'] == 'business', 'retention: country and context are saved')
api('POST', '/retention/settings', {'country': 'generic', 'context': 'private'})
yr = api('GET', '/year')
check(yr['slides'][0]['kind'] == 'intro' and yr['slides'][-1]['kind'] == 'outro' and yr['totals']['documents'] > 0, 'year story: %d slides, %d documents' % (len(yr['slides']), yr['totals']['documents']))
sh = api('GET', '/year/%d/share' % yr['year'])
check('topSender' not in sh and 'spentCents' not in sh and 'biggestCents' not in sh, 'year share carries no private details by default')
sh2 = api('GET', '/year/%d/share?ticks=amounts,senders' % yr['year'])
check('spentCents' in sh2 and 'topSender' in sh2 and 'biggestCents' not in sh2, 'year share adds only the ticked facts')
st = api('GET', '/stacks')
check('available' in st and 'missing' in st, 'stack splitter: available=%s cutter=%s missing=%s' % (st['available'], st['cutter'], st['missing']))
r = urllib.request.Request(a.base + '/apps/paperflow/api/separator', headers={'Authorization': AUTH, 'OCS-APIRequest': 'true'})
pdf = urllib.request.urlopen(r).read()
check(pdf.startswith(b'%PDF') and b'PAPERFLOW SEPARATOR' in pdf, 'separator sheet is a PDF with the magic words (%d bytes)' % len(pdf))
# share target: a cross-site POST is refused, a same-site one lands in the inbox
def share(site):
    boundary = 'pfb123'
    body = ('--%s\r\nContent-Disposition: form-data; name="files"; filename="shared_test.pdf"\r\nContent-Type: application/pdf\r\n\r\n' % boundary).encode() + pdf + ('\r\n--%s--\r\n' % boundary).encode()
    rq = urllib.request.Request(a.base + '/apps/paperflow/scan/share', data=body, method='POST', headers={'Authorization': AUTH, 'Content-Type': 'multipart/form-data; boundary=' + boundary, 'Sec-Fetch-Site': site})
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *x, **k): return None
    try:
        return urllib.request.build_opener(NoRedirect).open(rq).status
    except urllib.error.HTTPError as e:
        return e.code
check(share('cross-site') == 403, 'share target refuses a cross-site POST')
check(share('same-origin') in (302, 303), 'share target accepts a same-origin POST and redirects to the app')
check(any(x['name'].startswith('shared_test') for x in api('GET', '/inbox')['pending']), 'the shared file waits in the inbox')
mf = json.loads(urllib.request.urlopen(a.base + '/apps/paperflow/scan/manifest.webmanifest').read())
check(mf['share_target']['method'] == 'POST' and mf['share_target']['params']['files'][0]['name'] == 'files' and mf['share_target']['action'].endswith('/scan/share'), 'manifest declares the share target')
print('\n%d checks failed' % len(fails) if fails else '\nall checks passed')
sys.exit(1 if fails else 0)
