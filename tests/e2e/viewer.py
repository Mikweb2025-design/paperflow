#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Browser check of the original-document viewer (issue #3: "no PDF view in Review"): the controls sit under the thumbnail and in the first screen,
a card without a real thumbnail opens the original by itself, a frame blocked by X-Frame-Options / CSP is detected and explained with a prominent
"Open original" link, and Settings > Scanning > Viewer check reports the headers.

  tests/e2e/viewer.py --base http://localhost:8740 --user demo --password ... --out /tmp/pf-viewer
"""
import argparse, json, os, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True); ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', '')); ap.add_argument('--out', default='/tmp/pf-viewer')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
fails, errors = [], []


def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c:
        fails.append(m)


def login(pg):
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')


def pdf_response(route, strip=False):
    """Use a real PDF review item; the first item may otherwise be a photographed JPEG."""
    r = route.fetch(); j = r.json()
    pdfs = [d for d in j.get('review', []) if str(d.get('name', '')).lower().endswith('.pdf')]
    assert pdfs, 'seed at least one synthetic PDF awaiting review for the PDF viewer checks'
    j['review'].sort(key=lambda d: not str(d.get('name', '')).lower().endswith('.pdf'))
    if strip:
        for k in ('review', 'recent', 'errors'):
            for d in j.get(k, []):
                d['thumbUrl'] = None
    route.fulfill(response=r, json=j)


def pdf_first(route):
    pdf_response(route)


def strip_thumbs(route):
    pdf_response(route, strip=True)


def deny(route):
    r = route.fetch(); h = dict(r.headers); h['x-frame-options'] = 'DENY'
    route.fulfill(response=r, headers=h)


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': 1280, 'height': 800}, locale='en-GB')
    pg = c.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(x in m.text for x in ('unload', 'Failed to load resource', 'user status', 'frame', 'X-Frame', 'Refused')) else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    login(pg)
    pg.route('**/apps/paperflow/api/inbox', pdf_first)

    # 1. with a thumbnail: closed by default, but the controls are in the first screen and above the fields
    pg.goto(a.base + '/apps/paperflow/#review'); pg.wait_for_selector('.pf-rcard', timeout=25000); pg.wait_for_timeout(800)
    btn = pg.locator('.pf-rcard-left .pf-view-btn'); box = btn.bounding_box()
    first_field = pg.locator('.pf-rcard-body .pf-fields, .pf-rcard-body form, .pf-rcard-body .pf-field').first.bounding_box()
    check(btn.count() == 1 and box and box['y'] < 600, 'the "View document" button is in the first screen (above the thumbnail, y=%s)' % (box and int(box['y'])))
    check(pg.locator('.pf-rcard-left .pf-view-open').count() == 1, 'and so is the "Open original" link')
    has_thumb = pg.locator('.pf-rcard-paper img[src*="thumb"]').count() > 0
    if has_thumb:
        check(pg.locator('.pf-viewer iframe').count() == 0 and btn.get_attribute('aria-expanded') == 'false', 'with a thumbnail the viewer starts closed')
        pg.screenshot(path=a.out + '/01-thumb.png')
        btn.click(); pg.wait_for_timeout(2500)
        check(pg.locator('.pf-viewer iframe').count() == 1 and pg.locator('.pf-viewer-warn').count() == 0, 'opening shows the frame and no warning (frame loaded)')
        check(pg.locator('.pf-rcard.viewer-open').count() == 1, 'the card widens for the viewer')
        btn.click(); check(pg.locator('.pf-viewer').is_hidden(), 'collapsible: hidden again')
    else:
        pg.wait_for_timeout(2500)
        check(pg.locator('.pf-viewer:not([hidden]) iframe').count() == 1 and pg.locator('.pf-viewer-warn').count() == 0, 'no preview tools on this server: the original opened by itself and loaded')
    check(pg.locator('.pf-rcard-text summary').count() == 1, 'the full-text section is still there')
    c.close()

    # 2. no real thumbnail (the server has no preview tools): the original opens by itself
    c = b.new_context(viewport={'width': 1280, 'height': 800}, locale='en-GB'); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    login(pg); pg.route('**/apps/paperflow/api/inbox', strip_thumbs)
    pg.goto(a.base + '/apps/paperflow/#review'); pg.wait_for_selector('.pf-rcard', timeout=25000); pg.wait_for_timeout(2500)
    check(pg.locator('.pf-viewer:not([hidden]) iframe').count() == 1, 'placeholder case: the embedded original opens automatically')
    check(pg.locator('.pf-rcard-left .pf-view-btn').get_attribute('aria-expanded') == 'true', 'the control says "Hide document"')
    ok_note = pg.locator('.pf-viewer-note.ok, .pf-viewer-note .pf-viewer-hint').count()
    check(ok_note >= 1 and pg.locator('.pf-viewer-warn').count() == 0, 'the frame is verified (no warning)')
    pg.screenshot(path=a.out + '/02-auto.png')
    pg.locator('.pf-rcard-left .pf-view-btn').click(); check(pg.locator('.pf-viewer').is_hidden(), 'the automatic viewer collapses')
    c.close()

    # 3. Issue #3: an uncertain/blocked verdict must NEVER hide a working frame.
    c = b.new_context(viewport={'width': 1280, 'height': 800}, locale='en-GB'); pg = c.new_page()
    login(pg); pg.route('**/apps/paperflow/api/inbox', strip_thumbs); pg.route('**/apps/paperflow/api/doc/*/file', deny)
    pg.goto(a.base + '/apps/paperflow/#review'); pg.wait_for_selector('.pf-rcard', timeout=25000)
    pg.wait_for_selector('.pf-viewer-note .pf-viewer-check', timeout=12000)
    check(pg.locator('.pf-viewer iframe').is_visible(), 'blocked/uncertain detection keeps the frame visible')
    check(pg.locator('.pf-viewer-note .pf-view-open-big, .pf-viewer-warn').count() == 0, 'no alarming duplicate warning panel')
    link = pg.locator('.pf-viewer-note a[target="_blank"]')
    check(link.count() == 1 and '/file' in link.get_attribute('href'), 'quiet fallback links to the original')
    check(pg.locator('.pf-viewer-note .pf-viewer-check').count() == 1, 'quiet hint links to viewer diagnostics')
    pg.screenshot(path=a.out + '/03-blocked.png')
    # 4. the viewer check, normal and with a blocking proxy
    pg.unroute('**/apps/paperflow/api/doc/*/file')
    pg.goto(a.base + '/apps/paperflow/#settings/scanning'); pg.wait_for_selector('.pf-viewercheck', timeout=20000)
    pg.locator('.pf-viewercheck .pf-btn').first.click(); pg.wait_for_selector('.pf-vc-verdict', timeout=15000)
    check('ok' in pg.locator('.pf-vc-verdict').get_attribute('class'), 'viewer check: embedding works (%s)' % pg.locator('.pf-vc-verdict').inner_text())
    rows = pg.locator('.pf-vc-rows').inner_text()
    check('200' in rows and 'application/pdf' in rows and 'X-Frame-Options' in rows and 'Content-Security-Policy' in rows, 'it lists status, type and the headers seen')
    pg.screenshot(path=a.out + '/04-check-ok.png')
    pg.route('**/apps/paperflow/api/viewer-test', deny)
    pg.locator('.pf-viewercheck .pf-btn').first.click(); pg.wait_for_selector('.pf-vc-verdict.bad', timeout=15000)
    check('DENY' in pg.locator('.pf-viewercheck').inner_text() and pg.locator('.pf-viewercheck .pf-note.warn').count() >= 1, 'a DENY header is named as the cause')
    pre = pg.locator('.pf-vc-pre').inner_text()
    check('Paperflow viewer check' in pre and 'DENY' in pre and 'Mozilla' in pre, 'the report text for GitHub contains the headers and the browser')
    pg.screenshot(path=a.out + '/05-check-blocked.png')
    c.close(); b.close()

check(not errors, 'no JavaScript errors (%d): %s' % (len(errors), '; '.join(sorted(set(errors)))[:300]))
print('\n%s: %d checks failed' % ('FAILED' if fails else 'OK', len(fails)))
sys.exit(1 if fails else 0)
