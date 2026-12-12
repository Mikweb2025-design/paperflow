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
    # --- archive numbers: the link in a QR label opens the document, the sheet gives numbers, Settings > Scanning makes label sheets
    pg = page(); pg.goto(url('asn/42', '?lang=en')); pg.wait_for_selector('.pf-sheet', timeout=8000); pg.wait_for_timeout(500)
    ok('#doc/7' in pg.url, f'#asn/42 resolves to the document ({pg.url.split("#")[-1]})')
    ok(pg.locator('.pf-asn').count() == 1 and pg.locator('.pf-asn-chip').count() == 0, 'the sheet offers an archive number block, no number yet')
    pg.screenshot(path=f'{a.out}/asn-1-none.png')
    pg.click('.pf-asn .pf-btn-primary'); pg.wait_for_selector('.pf-asn-chip', timeout=4000)
    ok(pg.locator('.pf-asn-chip b').inner_text() == '000043', 'the next number is given and shown padded')
    ok(any('/api/asn/assign' in c for c in pg.evaluate('FAKE_CALLS')), 'assign calls the server')
    href = pg.locator('.pf-asn a.pf-btn').get_attribute('href')
    ok('/api/asn/labels?' in href and 'from=43' in href and 'count=1' in href, f'single label link ({href})')
    pg.screenshot(path=f'{a.out}/asn-2-given.png')
    pg.click('.pf-asn .pf-btn-ghost'); pg.wait_for_selector('.pf-asn-in', timeout=4000)
    pg.fill('.pf-asn-in', '5'); pg.click('.pf-asn .pf-btn:not(.pf-btn-primary)'); pg.wait_for_timeout(400)
    ok('belongs to another document' in pg.locator('body').inner_text(), 'a number that is taken is refused with a clear message')
    pg.fill('.pf-asn-in', 'abc'); pg.click('.pf-asn .pf-btn:not(.pf-btn-primary)'); pg.wait_for_timeout(300)
    ok('whole number' in pg.locator('body').inner_text(), 'garbage is refused in the browser')
    pg = page(); pg.goto(url('asn/999', '?lang=de')); pg.wait_for_timeout(1500)
    ok('999' in pg.locator('body').inner_text() and 'Archivnummer' in pg.locator('body').inner_text(), 'an unknown number gives a message in German, not a blank page')
    pg = page(); pg.goto(url('settings/scanning', '?lang=it')); pg.wait_for_selector('.pf-asn-card', timeout=8000); pg.wait_for_timeout(500)
    ok(pg.input_value('.pf-asn-form input >> nth=0') == '43', 'the label maker starts at the next free number')
    pg.fill('.pf-asn-form input >> nth=1', '48'); pg.fill('.pf-asn-form input >> nth=2', '3')
    ok('Etichette d' in pg.locator('.pf-asn-card').inner_text(), 'label maker in Italian')
    pg.screenshot(path=f'{a.out}/asn-3-labels.png', full_page=True)
    pg = page(w=390, h=844); pg.goto(url('settings/scanning', '?lang=de&scheme=dark')); pg.wait_for_selector('.pf-asn-card', timeout=8000); pg.wait_for_timeout(500)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'label maker: no horizontal scroll on a phone')
    pg.screenshot(path=f'{a.out}/asn-4-phone.png', full_page=True)
    # --- income against spending: the piggy bank and the monthly bars
    pg = page(); pg.goto(url('insights/income', '?lang=en')); pg.wait_for_selector('.pf-ie-col', timeout=8000); pg.wait_for_timeout(1800)
    ok(pg.locator('.pf-ie-col').count() >= 6 and pg.locator('.pf-ie-bin').count() >= 6 and pg.locator('.pf-ie-bout').count() >= 6, 'monthly income and spending bars are drawn')
    ok(pg.locator('.pf-ie-pig').count() == 1 and pg.locator('.pf-ie-line').count() == 1 and pg.locator('.pf-ie-dot').count() >= 6, 'the piggy bank and the saved-in-total line are there')
    ok(pg.locator('.pf-ie-stat').count() == 3 and 'savings rate' in pg.locator('.pf-ie-stats').inner_text().lower(), 'income, spent and savings rate')
    ok('€' in pg.locator('.pf-ie-big').inner_text() and 'saved' in pg.locator('.pf-ie-cap').inner_text().lower(), 'the saved amount counts up')
    iw = pg.evaluate("() => ({svg: document.querySelector('.pf-ie-svg').getBoundingClientRect().width, body: document.querySelector('.pf-subbody').getBoundingClientRect().width})")
    ok(iw['svg'] >= iw['body'] * 0.85, f"the chart uses the page width ({iw['svg']:.0f}px of {iw['body']:.0f}px)")
    ok(pg.locator('.pf-ie-lists .pf-ie-row').count() >= 5 and 'Whole period' in pg.locator('.pf-ie-dhead').inner_text(), 'whole-period breakdown shows sources and categories')
    ok('STRATO' in pg.locator('.pf-ie-lists').inner_text() and 'Freelance' in pg.locator('.pf-ie-lists').inner_text(), 'payslips and the tagged invoice are income sources')
    pg.screenshot(path=f'{a.out}/income-1.png', full_page=True)
    pg.locator('.pf-ie-col').nth(5).hover(); pg.wait_for_timeout(400)
    ok(pg.locator('.pf-tip.on').count() == 1 and 'Left over' in pg.locator('.pf-tip.on').inner_text(), 'hovering a month shows income, spending and what is left')
    pg.locator('.pf-ie-col').nth(5).click(); pg.wait_for_timeout(500)
    ok(pg.locator('.pf-ie-col.sel').count() == 1 and 'Whole period' not in pg.locator('.pf-ie-dhead').inner_text() and pg.locator('.pf-ie-doc').count() >= 1, 'clicking a month shows its own breakdown and documents')
    pg.screenshot(path=f'{a.out}/income-2-month.png', full_page=True)
    pg.click('.pf-ie-dhead .pf-btn'); pg.wait_for_timeout(300)
    ok(pg.locator('.pf-ie-col.sel').count() == 0 and 'Whole period' in pg.locator('.pf-ie-dhead').inner_text(), 'the button goes back to the whole period')
    pg.click('.pf-ie-sw.cum'); pg.wait_for_timeout(300)
    ok(pg.locator('.pf-ie-line').count() == 0 and pg.locator('.pf-ie-bin').count() >= 6, 'switching the line off keeps the bars')
    pg.click('.pf-ie-ranges .pf-chip >> nth=0'); pg.wait_for_timeout(1200)
    ok(pg.locator('.pf-ie-col').count() <= 6, 'the 6 months chip shortens the chart')
    ok(pg.locator('.pf-ie-note').count() == 0, 'no warning when there is income and spending')
    errs = []
    pg = page(w=390, h=844); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url('insights/income', '?lang=de&scheme=dark')); pg.wait_for_selector('.pf-ie-col', timeout=8000); pg.wait_for_timeout(1500)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'income page: no horizontal scroll on a phone')
    ok('sparquote' in pg.locator('.pf-ie-stats').inner_text().lower() and not errs, 'German labels in the dark theme and no script error')
    pg.screenshot(path=f'{a.out}/income-3-phone.png', full_page=True)
    # --- money flow: the animated Sankey diagram
    pg = page(); pg.goto(url('insights/flow', '?lang=en')); pg.wait_for_selector('.pf-flow-link', timeout=8000); pg.wait_for_timeout(1500)
    ok(pg.locator('.pf-flow-link').count() >= 8 and pg.locator('.pf-flow-node').count() >= 10, 'the diagram draws ribbons and nodes')
    ok(pg.locator('.pf-fl-kpi').count() == 4 and 'spent in 2026' in pg.locator('.pf-fl-kpi-main').inner_text().lower(), 'four headline numbers')
    fw = pg.evaluate("() => ({svg: document.querySelector('.pf-flow').getBoundingClientRect().width, body: document.querySelector('.pf-subbody').getBoundingClientRect().width})")
    ok(fw['svg'] > 600 and fw['svg'] >= fw['body'] * 0.85, f"the diagram uses the page width ({fw['svg']:.0f}px of {fw['body']:.0f}px)")
    pg.screenshot(path=f'{a.out}/flow-1.png')
    pg.locator('.pf-flow-node').first.hover(); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelector('.pf-flow').classList.contains('hl')") and pg.locator('.pf-flow-link.on').count() >= 1, 'hovering a node highlights its ribbons')
    ok(pg.locator('.pf-tip.on').count() == 1, 'a tooltip with the amount appears')
    pg.screenshot(path=f'{a.out}/flow-2-hover.png')
    pg.mouse.move(5, 5); pg.wait_for_timeout(400)
    ok(not pg.evaluate("document.querySelector('.pf-flow').classList.contains('hl')"), 'moving away clears the highlight')
    pg.click('.pf-fl-years .pf-chip:not(.on)'); pg.wait_for_timeout(900)
    ok('spent in 2025' in pg.locator('.pf-fl-kpi-main').inner_text().lower(), 'the year chips switch the year')
    pg = page(); pg.goto(url('insights/flow', '?lang=de')); pg.wait_for_selector('.pf-flow-link', timeout=8000); pg.wait_for_timeout(1200)
    ok('ausgegeben 2026' in pg.locator('.pf-fl-kpi-main').inner_text().lower(), 'German strings')
    pg.locator('.pf-flow-node.go').last.click(); pg.wait_for_timeout(700)
    ok('#archive' in pg.url, 'clicking a category opens the archive')
    pg = page(w=390, h=844); pg.goto(url('insights/flow', '?lang=it&scheme=dark')); pg.wait_for_selector('.pf-flow-link', timeout=8000); pg.wait_for_timeout(1200)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'money flow: no horizontal scroll of the page on a phone')
    pg.screenshot(path=f'{a.out}/flow-3-phone-dark.png', full_page=True)

    # --- the Insights pill row: every pill is reachable (regression: the last one, Retention, was cut off at the right edge)
    pg = page(); pg.goto(url('insights/retention', '?lang=de')); pg.wait_for_selector('.pf-tabpills .pf-tabpill.on', timeout=8000); pg.wait_for_timeout(500)
    pr = pg.evaluate("() => { const n = document.querySelector('.pf-tabpills'), r = n.getBoundingClientRect(); return {all: [...n.children].every(c => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }), n: n.children.length}; }")
    ok(pr['all'] and pr['n'] >= 12, f"all {pr['n']} Insights pills are fully visible on a wide screen")
    pg = page(w=390, h=844); pg.goto(url('insights/retention', '?lang=de')); pg.wait_for_selector('.pf-tabpills .pf-tabpill.on', timeout=8000); pg.wait_for_timeout(500)
    ok(pg.evaluate("() => { const n = document.querySelector('.pf-tabpills'), r = n.getBoundingClientRect(), b = n.querySelector('.on').getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }"), 'on a phone the current pill is scrolled into view')
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'the pill row does not make the phone page scroll sideways')

    # --- deadline radar
    pg = page(); pg.goto(url('insights/radar', '?lang=en')); pg.wait_for_selector('.pf-rd-blip', timeout=8000); pg.wait_for_timeout(900)
    ok(pg.locator('.pf-rd-blip').count() == 7 and pg.locator('.pf-rd-next li').count() == 7, 'seven deadlines: seven blips and seven list rows')
    kp = pg.locator('.pf-rd-kpi b').all_inner_texts()
    ok(kp[0] == '1' and kp[1] == '2' and kp[2] == '1', f'overdue / week / month counts {kp[:3]}')
    ok(pg.locator('.pf-rd-pulse').count() >= 2, 'urgent blips pulse')
    ok(pg.evaluate("() => { const r = document.querySelector('.pf-radar').getBoundingClientRect(); return r.width > 400 && Math.abs(r.width - r.height) < 4; }"), 'the radar is a square, large enough')
    pg.screenshot(path=f'{a.out}/radar-1.png')
    pg.locator('.pf-rd-blip').first.hover(); pg.wait_for_timeout(450)
    ok(pg.locator('.pf-tip.on').count() == 1 and pg.evaluate("document.querySelector('.pf-radar').classList.contains('hl')"), 'hovering a blip shows a tooltip and dims the rest')
    pg.screenshot(path=f'{a.out}/radar-2-hover.png')
    pg.locator('.pf-rd-next li').nth(2).hover(); pg.wait_for_timeout(300)
    ok(pg.locator('.pf-rd-blip.on').count() == 1, 'hovering a list row lights its blip')
    pg.locator('.pf-rd-blip').first.click(); pg.wait_for_timeout(600)
    ok('#doc/7' in pg.url, 'clicking a blip opens the document')
    pg = page(); pg.goto(url('insights/radar', '?lang=de')); pg.wait_for_selector('.pf-rd-blip', timeout=8000)
    ok('überfällig' in pg.locator('.pf-rd-kpi').first.inner_text().lower(), 'German strings')
    pg = page(w=390, h=844); pg.goto(url('insights/radar', '?lang=it&scheme=dark')); pg.wait_for_selector('.pf-rd-blip', timeout=8000); pg.wait_for_timeout(900)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'radar: no horizontal scroll on a phone')
    pg.screenshot(path=f'{a.out}/radar-3-phone-dark.png', full_page=True)

    # palette finds a document by its number
    pg = page(); pg.goto(url('insights/flow', '?lang=en')); pg.wait_for_selector('.pf-flow-link', timeout=8000); pg.wait_for_timeout(600)
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(400); pg.keyboard.type('asn 42'); pg.wait_for_timeout(700)
    ok('Stadtwerke' in pg.locator('body').inner_text(), 'the palette finds the document by "asn 42"')
    pg.screenshot(path=f'{a.out}/asn-5-palette.png')
    b.close()

bad = [e for e in errors if 'favicon' not in e and 'net::ERR_' not in e]  # the one-thread test server now and then drops a connection
ok(not bad, 'no console errors' + (': ' + '; '.join(bad[:3]) if bad else ''))
print('\n%d failed' % len(fails) if fails else '\nall ok')
sys.exit(1 if fails else 0)
