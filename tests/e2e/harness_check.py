#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Opens the harness (real app against a fake API) and checks the pages that broke before: the Insights year page must use the full
width (regression: .pf-year { max-width: 120px }), and the pay run must tick, warn, create the file and mark it paid.

  python3 -m http.server 8766 &   # from the repository root
  tests/e2e/harness_check.py [--out /tmp/pf-harness] [--base http://localhost:8766]
"""
import argparse, os, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:8766')
ap.add_argument('--out', default='/tmp/pf-harness')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
fails, errors = [], []
def ok(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    def page(w=1440, h=1000):
        pg = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True).new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        return pg
    url = lambda hash_, q='': f'{a.base}/tests/frontend/harness-app.html{q}#{hash_}'

    # --- year page: full width
    pg = page(); pg.goto(url('insights/year', '?lang=de')); pg.wait_for_selector('.pf-year-hero', timeout=8000); pg.wait_for_timeout(900)
    w = pg.evaluate("() => ({hero: document.querySelector('.pf-year-hero').getBoundingClientRect().width, body: document.querySelector('.pf-subbody').getBoundingClientRect().width})")
    ok(w['hero'] > 600 and w['hero'] >= w['body'] * 0.9, f"year hero uses the page width ({w['hero']:.0f}px of {w['body']:.0f}px)")
    pg.screenshot(path=f'{a.out}/year.png')

    # --- pay run
    pg = page(); pg.goto(url('insights/payrun', '?lang=en')); pg.wait_for_selector('.pf-pr-row', timeout=8000); pg.wait_for_timeout(800)
    ok(pg.locator('.pf-pr-row').count() == 5, 'five open bills listed')
    ok(pg.locator('.pf-pr-cb:checked').count() == 2, 'only overdue / soon, clean bills are ticked')
    ok(pg.locator('.pf-pr-row.risk .pf-pr-tag.bad').count() >= 1 and 'New IBAN' in pg.locator('.pf-pr-row.risk').inner_text(), 'changed IBAN is flagged in red')
    ok(pg.locator('.pf-pr-bar .pf-btn-hero').is_disabled(), 'button stays off until the account is saved')
    pg.screenshot(path=f'{a.out}/payrun-1-account.png')
    inputs = pg.locator('.pf-pr-fields input')
    inputs.nth(0).fill('Lena Hofmann'); inputs.nth(1).fill('DE00 1234'); pg.click('.pf-pr-acct .pf-btn-primary'); pg.wait_for_timeout(300)
    ok(pg.locator('.pf-pr-err').is_visible(), 'a wrong IBAN shows an error')
    inputs.nth(1).fill('DE89 3704 0044 0532 0130 00'); pg.click('.pf-pr-acct .pf-btn-primary'); pg.wait_for_timeout(500)
    ok('Lena Hofmann' in pg.locator('.pf-pr-acct').inner_text(), 'account saved and shown compact')
    ok(not pg.locator('.pf-pr-bar .pf-btn-hero').is_disabled(), 'button is on once the account exists')
    ok('€' in pg.locator('.pf-pr-sum').inner_text(), 'sum shows euro')
    # risky one ticked -> confirmation first
    pg.locator('.pf-pr-row.risk .pf-pr-cb').check()
    pg.click('.pf-pr-bar .pf-btn-hero'); pg.wait_for_selector('.pf-pr-warnbox', timeout=3000)
    ok(not any('/payrun/file' in c for c in pg.evaluate('FAKE_CALLS')), 'nothing is created before the IBAN warning is answered')
    pg.screenshot(path=f'{a.out}/payrun-2-warning.png')
    pg.click('.pf-pr-warnbtns .pf-btn-primary'); pg.wait_for_timeout(200)  # leave them out
    ok(pg.locator('.pf-pr-row.risk .pf-pr-cb:checked').count() == 0, 'leaving them out unticks the risky bill')
    with pg.expect_download(timeout=5000) as dl:
        pg.click('.pf-pr-bar .pf-btn-hero')
    ok(dl.value.suggested_filename.endswith('.xml'), 'an .xml file is downloaded: ' + dl.value.suggested_filename)
    pg.wait_for_selector('.pf-pr-donecard', timeout=4000)
    req = pg.evaluate('window.LAST_FILE_REQUEST')
    ok(sorted(req['ids']) == [1, 2], f"the file request carries exactly the ticked ids {req['ids']}")
    pg.wait_for_timeout(600); pg.screenshot(path=f'{a.out}/payrun-3-done.png')
    pg.click('.pf-pr-donecard .pf-btn-primary'); pg.wait_for_timeout(600)
    ok(any('/payrun/paid' in c for c in pg.evaluate('FAKE_CALLS')), 'mark as paid calls the server')
    pg.screenshot(path=f'{a.out}/payrun-4-after.png', full_page=True)

    # --- money teaser, empty state, dark phone, other languages
    pg = page(); pg.goto(url('insights/money', '?lang=de')); pg.wait_for_selector('.pf-pr-cta', timeout=8000)
    ok('Rechnungen' in pg.locator('.pf-pr-cta').inner_text(), 'Money page teaser in German')
    pg.click('.pf-pr-cta'); pg.wait_for_selector('.pf-pr-body', timeout=5000)
    ok('#insights/payrun' in pg.url, 'teaser opens the pay run')
    pg = page(); pg.goto(url('insights/payrun', '?empty=1&lang=it')); pg.wait_for_selector('.pf-empty', timeout=8000)
    ok('Nessuna fattura' in pg.locator('.pf-pr-body').inner_text(), 'empty state in Italian')
    pg.screenshot(path=f'{a.out}/payrun-empty.png')
    pg = page(w=390, h=844); pg.goto(url('insights/payrun', '?lang=de&scheme=dark')); pg.wait_for_selector('.pf-pr-row', timeout=8000); pg.wait_for_timeout(700)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'no horizontal scroll on a phone')
    pg.screenshot(path=f'{a.out}/payrun-phone-dark.png', full_page=True)
    b.close()

bad = [e for e in errors if 'favicon' not in e]
ok(not bad, 'no console errors' + (': ' + '; '.join(bad[:3]) if bad else ''))
print('\n%d failed' % len(fails) if fails else '\nall ok')
sys.exit(1 if fails else 0)
