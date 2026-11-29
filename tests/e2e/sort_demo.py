#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Live run of the sorting machine in a real browser: uploads documents to the inbox (WebDAV), opens Paperflow,
clicks "Sort", takes frames while the machine works and records a video. Fails on JavaScript errors or when
documents are left in the inbox.

  tests/e2e/sort_demo.py --base http://localhost:8740 --user lena --password ... --out /tmp/pf-sort demo-docs/a.pdf demo-docs/b.jpg
"""
import argparse, glob, json, os, sys, time, urllib.parse, urllib.request, base64
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True)
ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', ''))
ap.add_argument('--out', default='/tmp/pf-sort')
ap.add_argument('--dark', action='store_true')
ap.add_argument('--width', type=int, default=1440)
ap.add_argument('--height', type=int, default=900)
ap.add_argument('--frames', type=int, default=0, help='take up to N frames while sorting (for the README animation)')
ap.add_argument('--interval', type=float, default=0.5)
ap.add_argument('files', nargs='*')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
auth = 'Basic ' + base64.b64encode((a.user + ':' + a.password).encode()).decode()

def dav(method, path, data=None):
    req = urllib.request.Request(a.base + '/remote.php/dav/files/' + urllib.parse.quote(a.user) + '/' + urllib.parse.quote(path), data=data, method=method, headers={'Authorization': auth})
    try:
        return urllib.request.urlopen(req).status
    except urllib.error.HTTPError as e:
        return e.code

for d in ('Paperflow', 'Paperflow/Inbox'):
    dav('MKCOL', d)
for f in a.files:
    with open(f, 'rb') as fh:
        print(dav('PUT', 'Paperflow/Inbox/' + os.path.basename(f), fh.read()), os.path.basename(f))

errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    ctx = b.new_context(viewport={'width': a.width, 'height': a.height}, color_scheme='dark' if a.dark else 'light')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Permissions policy' not in m.text and 'user status' not in m.text else None)
    pg.goto(a.base + '/login')
    pg.fill('input[name=user]', a.user)
    pg.fill('input[name=password]', a.password)
    pg.keyboard.press('Enter')
    pg.wait_for_url(lambda u: '/login' not in u, timeout=30000)
    pg.goto(a.base + '/apps/paperflow/#inbox', wait_until='networkidle')
    pg.wait_for_selector('.pf-sort-btn')
    time.sleep(1.5)
    pg.screenshot(path=os.path.join(a.out, 'before.png'))
    pg.click('.pf-sort-btn')
    start = time.time()
    n = 0
    while time.time() - start < 600:
        if a.frames and n < a.frames:
            pg.screenshot(path=os.path.join(a.out, 'frame-%03d.png' % n), type='png')
            n += 1
        else:
            time.sleep(a.interval)
        if pg.evaluate("!document.querySelector('.pf-machine-host.running') && !document.querySelector('.pf-sort-btn.busy')") and time.time() - start > 3:
            break
    time.sleep(2.5)
    pg.screenshot(path=os.path.join(a.out, 'after.png'))
    left = pg.evaluate("PF.app.state.data.pending.length")
    review = pg.evaluate("PF.app.state.data.review.length")
    ctx.close()
    b.close()
print(json.dumps({'errors': errors, 'pending': left, 'review': review, 'seconds': round(time.time() - start, 1)}))
sys.exit(1 if errors or left else 0)
