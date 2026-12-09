#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Screenshots for the 0.5.0 App Store listing (palette-quantised PNGs under 150 kB), synthetic demo data only.
   Needs the demo documents and bin/demo-expenses.py receipts processed.
   bin/make-screenshots-v5.py --base http://localhost:8740 --user demo --password ... [--out docs/screenshots]"""
import argparse, io, os
from playwright.sync_api import sync_playwright
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('--base', required=True); ap.add_argument('--user', required=True); ap.add_argument('--password', required=True); ap.add_argument('--out', default='docs/screenshots')
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)

def save(png, name, w=1200):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    for colors in (256, 192, 128, 96, 64, 48):
        q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        buf = io.BytesIO(); q.save(buf, 'PNG', optimize=True)
        if buf.tell() <= 150 * 1024: break
    open(os.path.join(a.out, name), 'wb').write(buf.getvalue()); print(name, buf.tell() // 1024, 'kB', colors)

def api(pg, m, p, b=None):
    return pg.evaluate("""([m, p, b]) => fetch(OC.generateUrl('/apps/paperflow/api' + p), {method: m, headers: {requesttoken: OC.requestToken, 'OCS-APIRequest': 'true', 'Content-Type': 'application/json'}, body: b ? JSON.stringify(b) : undefined}).then(r => r.json())""", [m, p, b])

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': 1280, 'height': 860}, color_scheme='light', locale='en-GB'); pg = c.new_page()
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')
    pg.goto(a.base + '/apps/paperflow/'); pg.wait_for_selector('.pf-nav-header', state='attached', timeout=20000)
    for r in api(pg, 'GET', '/expenses')['reports']: api(pg, 'DELETE', '/expenses/%d' % r['id'])
    c0 = api(pg, 'POST', '/expenses/candidates', {'from': '2026-11-01', 'to': '2026-11-30'})
    names = ('Nordbahn', 'Seeblick', 'Nettobetrag', 'Kantstrasse', 'Harbor', 'Parkhaus', 'Tankstelle', 'Taxi Kiel', 'Da Lucia', 'Wendt')
    lines = []
    for i in c0['items']:
        if not any(n in i['vendor'] for n in names): continue
        v = i['vat'] or {}
        l = {'kind': 'receipt', 'docId': i['docId'], 'date': i['date'], 'vendor': 'Hotel Seeblick Berlin' if 'Nettobetrag' in i['vendor'] else ('Trattoria Da Marco' if 'Kantstrasse' in i['vendor'] else i['vendor']),
             'category': i['category'], 'currency': i['currency'] or 'EUR', 'amount': i['amount'], 'vatBp': v.get('bp', 1900), 'vatCents': v.get('cents'), 'vatSource': v.get('source', 'default'), 'payment': 'private'}
        if l['currency'] == 'USD': l.update(vatBp=0, vatCents=None, vatSource='manual')
        lines.append(l)
    lines.append({'kind': 'mileage', 'date': '2026-11-12', 'vendor': 'Kiel - Hamburg', 'km': '184,5', 'rateMil': 300})
    lines.append({'kind': 'perdiem', 'date': '2026-11-05', 'vendor': 'Per diem, more than 8 hours', 'qty': 2, 'unit': 1400})
    body = {'person': 'Lena Fischer', 'billableTo': 'Nordlicht Software GmbH', 'employer': 'Nordlicht Software GmbH', 'country': 'DE', 'lang': 'en', 'currency': 'EUR', 'period': {'from': '2026-11-01', 'to': '2026-11-30', 'kind': 'month'},
            'rates': {'USD': {'rate': '0.9137', 'note': 'card statement'}}, 'lines': lines}
    rep = api(pg, 'POST', '/expenses', body)
    api(pg, 'POST', '/expenses/%d/export' % rep['id'])
    def go(step):
        pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/#insights/expenses'); pg.wait_for_selector('.pf-ex-row', timeout=20000); pg.wait_for_timeout(800)
        pg.locator('.pf-ex-open').first.click(); pg.wait_for_selector('.pf-ex-steps'); pg.locator('.pf-ex-step').nth(step).click(); pg.wait_for_timeout(2200)
    go(3); pg.evaluate("document.getElementById('pf-root').scrollTop = 0"); pg.wait_for_timeout(300); save(pg.screenshot(), 'v5-expenses.png')
    go(2); pg.evaluate("document.getElementById('pf-root').scrollTop = 330"); pg.wait_for_timeout(500); save(pg.screenshot(), 'v5-details.png')
    go(4); pg.evaluate("document.getElementById('pf-root').scrollTop = 200"); pg.wait_for_timeout(400); save(pg.screenshot(), 'v5-export.png')
    # the receipts as pages of the PDF
    import subprocess, tempfile
    pdf = pg.evaluate("fetch(OC.generateUrl('/apps/paperflow/api/expenses/%d/download/pdf')).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))" % rep['id'])
    t = tempfile.mkdtemp(); open(t + '/r.pdf', 'wb').write(bytes(pdf))
    subprocess.run(['pdftoppm', '-png', '-r', '80', '-f', '1', '-l', '2', t + '/r.pdf', t + '/p'], check=True)
    ims = [Image.open(t + '/p-%02d.png' % i).convert('RGB') for i in (1, 2)]
    w, h = ims[0].size; sheet = Image.new('RGB', (w * 2 + 30, h + 20), (238, 238, 246)); [sheet.paste(im, (10 + i * (w + 10), 10)) for i, im in enumerate(ims)]
    bio = io.BytesIO(); sheet.save(bio, 'PNG'); save(bio.getvalue(), 'v5-pdf.png')
    # the original in Review, opened by itself (no preview picture)
    pg.route('**/apps/paperflow/api/inbox', lambda route: (lambda r: route.fulfill(response=r, json={**r.json(), 'review': [dict(d, thumbUrl=None) for d in r.json()['review']]}))(route.fetch()))
    pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/#review'); pg.wait_for_selector('.pf-rcard', timeout=20000); pg.wait_for_timeout(3500); save(pg.screenshot(), 'v5-viewer.png')
    api(pg, 'DELETE', '/expenses/%d' % rep['id'])
    b.close()
