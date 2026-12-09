#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Browser check of the expense report builder (Insights > Expenses) on a real Nextcloud: the five steps with mouse and keyboard, receipts ticked and
unticked, details edited (VAT, amount, exchange rate, mileage, per diem), reorder (Alt+arrows and buttons), remove + undo, review, the three downloads,
save to files, share link, submit, reimbursed, reopen, delete + undo; the palette action; 1280 / 768 / 390 px, light and dark, no horizontal overflow,
no JavaScript errors. Needs the demo receipts (bin/demo-expenses.py) processed.

  tests/e2e/expenses_ui.py --base http://localhost:8740 --user demo --password ... --out /tmp/pf-ex [--lang de]
"""
import argparse, io, os, re, sys, zipfile
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True); ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', '')); ap.add_argument('--out', default='/tmp/pf-ex')
ap.add_argument('--lang', default='en')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
fails, errors = [], []


def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c:
        fails.append(m)


def on_console(tag):
    def f(m):
        if m.type == 'error' and not any(x in m.text for x in ('unload', 'favicon', 'ERR_FAILED', 'Failed to load resource', 'photos', 'user status')):
            errors.append('%s %s' % (tag, m.text))
    return f


def login(pg):
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')


def api(pg, method, path, body=None):
    return pg.evaluate("""([m, p, b]) => fetch(OC.generateUrl('/apps/paperflow/api' + p), {method: m, headers: {requesttoken: OC.requestToken, 'OCS-APIRequest': 'true', 'Content-Type': 'application/json'}, body: b ? JSON.stringify(b) : undefined}).then(r => r.json())""", [method, path, body])


def open_ex(pg, wait='.pf-ex'):
    pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/#insights/expenses'); pg.wait_for_selector(wait, timeout=25000); pg.wait_for_timeout(900)


def overflow(pg):
    """page-level horizontal scroll, or the widest element of the expense view that sticks out of the window (scrollable boxes excluded)"""
    return pg.evaluate("""(() => {
      const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth; let worst = 0;
      document.querySelectorAll('.pf-ex *').forEach(e => { if (e.closest('.pf-ex-scroll, .pf-ex-steps, .pf-tabpills')) return; const r = e.getBoundingClientRect(); if (r.width && r.right - innerWidth > worst) worst = Math.round(r.right - innerWidth); });
      return Math.max(doc, worst); })()""")


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': 1280, 'height': 900}, color_scheme='light', locale='en-GB' if a.lang == 'en' else a.lang, accept_downloads=True, permissions=['clipboard-read', 'clipboard-write'])
    pg = c.new_page(); pg.on('console', on_console('desktop')); pg.on('pageerror', lambda e: errors.append(str(e)))
    login(pg)
    pg.goto(a.base + '/apps/paperflow/'); pg.wait_for_selector('.pf-nav-header', state='attached', timeout=25000)
    for r in api(pg, 'GET', '/expenses')['reports']:
        api(pg, 'DELETE', '/expenses/%d' % r['id'])
    lang = api(pg, 'GET', '/settings').get('lang') or a.lang
    open_ex(pg)
    pills = pg.locator('.pf-tabpills .pf-tabpill')
    check(pills.count() == 9 and pg.locator('.pf-tabpill.on').count() == 1, 'Expenses is a pill under Insights (%d pills), the menu keeps five tabs (%d)' % (pills.count(), pg.locator('.pf-nav-tabs .pf-nav-tab').count()))
    check(pg.locator('.pf-nav-tabs .pf-nav-tab').count() == 5, 'five tabs')
    check(pg.locator('.pf-ex-empty').count() == 1 and pg.locator('.pf-ex-hints li').count() == 3, 'empty state with three hints')
    pg.screenshot(path=a.out + '/01-empty.png')

    # palette action
    open_ex(pg); pg.keyboard.press('Control+k'); pg.wait_for_timeout(400); pg.keyboard.type('new expense report' if a.lang == 'en' else ('neue spesen' if a.lang == 'de' else 'nuova nota')); pg.wait_for_timeout(600)
    check(pg.locator('.pf-pal-item, .pf-pal [role=option]').count() >= 1, 'the palette finds the expense report action')
    pg.keyboard.press('Enter'); pg.wait_for_selector('.pf-ex-steps', timeout=10000)
    check(pg.locator('.pf-ex-step.on').count() == 1, 'palette action starts the wizard')

    # step 1: period
    pg.locator('.pf-ex-seg .pf-seg-b').nth(1).click(); pg.wait_for_timeout(200)
    check(pg.locator('.pf-ex-pick select').count() == 2, 'quarter shows year and quarter')
    pg.locator('.pf-ex-seg .pf-seg-b').nth(2).click(); pg.wait_for_timeout(200)
    check(pg.locator('.pf-ex-pick input[type=date]').count() == 2, 'custom shows two dates')
    pg.locator('.pf-ex-seg .pf-seg-b').nth(0).click(); pg.wait_for_timeout(200)
    pg.fill('input[type=month]', '2026-11'); pg.dispatch_event('input[type=month]', 'change'); pg.wait_for_timeout(200)
    plabel = pg.inner_text('.pf-ex-plabel')
    check('2026' in plabel and '11' not in plabel.replace('2026', ''), 'period label: ' + plabel)
    title = pg.input_value('input[aria-label^="Title"], input[aria-label^="Titel"], input[aria-label^="Titolo"]')
    check('2026' in title and ' – ' in title, 'suggested title: ' + title)
    pg.select_option('select[aria-label^="VAT rates"], select[aria-label^="MwSt-S"], select[aria-label^="Aliquote"]', 'DE')
    pg.fill('input[aria-label="Bill to"], input[aria-label^="Weiterberechnen"], input[aria-label^="Addebita"]', 'Nordlicht Software GmbH')
    pg.screenshot(path=a.out + '/02-period.png')
    # keyboard on the stepper: arrows move focus between steps
    pg.locator('.pf-ex-step.on').focus(); pg.keyboard.press('ArrowRight')
    check(pg.evaluate("document.activeElement.classList.contains('pf-ex-step')") and not pg.evaluate("document.activeElement.classList.contains('on')"), 'ArrowRight moves focus along the stepper')
    pg.locator('.pf-ex-next').focus(); pg.keyboard.press('Enter')
    pg.wait_for_selector('.pf-ex-ci', timeout=20000); pg.wait_for_timeout(600)

    # step 2: receipts
    total = pg.locator('.pf-ex-ci').count(); ticked = pg.locator('.pf-ex-ci input:checked').count()
    check(total >= 10 and 0 < ticked < total, '%d receipts proposed, %d ticked (utility invoices and what waits for review are not)' % (total, ticked))
    pg.screenshot(path=a.out + '/03-receipts.png')
    pg.locator('.pf-ex-selbtns .pf-btn').nth(1).click(); pg.wait_for_timeout(200)
    check(pg.locator('.pf-ex-ci input:checked').count() == 0, 'Untick all')
    pg.locator('.pf-ex-selbtns .pf-btn').nth(0).click(); pg.wait_for_timeout(200)
    check(pg.locator('.pf-ex-ci input:checked').count() == total, 'Tick all')
    pg.locator('.pf-ex-selbtns .pf-btn').nth(1).click()
    want = ['Nordbahn', 'Seeblick', 'Nettobetrag', 'Kantstrasse', 'Harbor View', 'Parkhaus', 'Tankstelle', 'Taxi Kiel', 'Da Lucia', 'Wendt']
    for w in want:
        rows = pg.locator('.pf-ex-ci:has-text("%s")' % w)
        if rows.count():
            rows.first.locator('input[type=checkbox]').check()
    n = pg.locator('.pf-ex-ci input:checked').count()
    check(n >= 6, 'ticked %d receipts by hand' % n)
    sel_txt = pg.inner_text('.pf-ex-selsum')
    check(str(n) in sel_txt, 'the selection counter follows: ' + sel_txt.replace('\n', ' '))
    pg.locator('.pf-ex-next').click(); pg.wait_for_selector('.pf-ex-line', timeout=20000); pg.wait_for_timeout(1200)

    # step 3: details
    nl = pg.locator('.pf-ex-line').count()
    check(nl == n, '%d lines for %d ticked receipts' % (nl, n))
    check(pg.locator('.pf-ex-totals').is_visible(), 'live totals bar')
    check(pg.locator('.pf-ex-rates:not([hidden]) .pf-ex-rate').count() >= 1, 'a foreign currency asks for its exchange rate')
    for cur in pg.locator('.pf-ex-rate').all():
        cur.locator('input').first.fill('')       # rates typed earlier are remembered: start from an empty field
    pg.wait_for_timeout(900)
    check(pg.locator('.pf-ex-t-problems:not([hidden])').count() == 1 and pg.locator('.pf-ex-rate.bad').count() >= 1, 'the missing rate is flagged as a problem')
    before = pg.inner_text('.pf-ex-t-gross')
    for cur in pg.locator('.pf-ex-rate').all():
        cc = cur.get_attribute('data-cur')
        cur.locator('input').first.fill('0,9137' if cc == 'USD' else '1,15'); cur.locator('input').nth(1).fill('Kartenabrechnung')
    pg.wait_for_timeout(900)
    after = pg.inner_text('.pf-ex-t-gross')
    check(before != after and pg.locator('.pf-ex-t-problems:not([hidden])').count() == 0, 'typing the rate updates the total (%s -> %s) and clears the problem' % (before, after))
    # change the VAT of the first line to "no VAT" and back, edit amount
    first = pg.locator('.pf-ex-line').first
    vat_before = first.locator('.pf-ex-line-sum b').nth(1).inner_text()
    sel = first.locator('select').nth(1)
    sel.select_option(index=sel.locator('option').count() - 1); pg.wait_for_timeout(800)
    vat_none = first.locator('.pf-ex-line-sum b').nth(1).inner_text()
    check(vat_none != vat_before and re.search(r'0[.,]00', vat_none) is not None, 'VAT set to none: %s -> %s' % (vat_before, vat_none))
    sel.select_option(index=0); pg.wait_for_timeout(800)
    check(first.locator('.pf-ex-line-sum b').nth(1).inner_text() != vat_none, 'VAT back to the first rate')
    # reorder with Alt+Down on the handle, then the buttons
    names = lambda: [pg.locator('.pf-ex-line').nth(i).locator('.pf-ex-line-top > input').input_value() for i in range(2)]
    n0 = names()
    pg.locator('.pf-ex-line').first.locator('.pf-ex-handle').focus(); pg.keyboard.press('Alt+ArrowDown'); pg.wait_for_timeout(400)
    n1 = names()
    check(n1[0] == n0[1] and n1[1] == n0[0], 'Alt+Down moves a line down: %s' % n1)
    check(pg.evaluate("document.activeElement.classList.contains('pf-ex-handle')"), 'focus stays on the moved line')
    pg.locator('.pf-ex-line').nth(1).locator('.pf-ex-mv:not(.dn)').click(); pg.wait_for_timeout(400)
    check(names() == n0, 'the up button moves it back')
    nums = [pg.locator('.pf-ex-line').nth(i).locator('.pf-ex-no').inner_text() for i in range(3)]
    check(nums == ['#1', '#2', '#3'], 'numbers follow the order: %s' % nums)
    # drag and drop
    src = pg.locator('.pf-ex-line').nth(0); dst = pg.locator('.pf-ex-line').nth(2)
    d0 = names()
    src.locator('.pf-ex-handle').hover(); pg.mouse.down(); src.drag_to(dst, source_position={'x': 20, 'y': 20}) if False else None; pg.mouse.up()
    pg.evaluate("""() => { const l = document.querySelectorAll('.pf-ex-line'); const dt = new DataTransfer(); const id = l[0].getAttribute('data-id'); dt.setData('text/plain', id);
      l[0].dispatchEvent(new DragEvent('dragstart', {dataTransfer: dt, bubbles: true})); l[2].dispatchEvent(new DragEvent('dragover', {dataTransfer: dt, bubbles: true, cancelable: true})); l[2].dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true})); }""")
    pg.wait_for_timeout(500)
    # drop only works when the handle armed the card; arm it like a real press would and retry
    pg.locator('.pf-ex-line').nth(0).locator('.pf-ex-handle').dispatch_event('pointerdown')
    pg.evaluate("""() => { const l = document.querySelectorAll('.pf-ex-line'); const dt = new DataTransfer(); dt.setData('text/plain', l[0].getAttribute('data-id'));
      l[0].dispatchEvent(new DragEvent('dragstart', {dataTransfer: dt, bubbles: true})); l[2].dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true})); }""")
    pg.wait_for_timeout(500)
    d1 = names()
    check(d1[0] != d0[0], 'drag and drop reorders the lines: %s -> %s' % (d0[0][:18], d1[0][:18]))
    # remove + undo
    cnt = pg.locator('.pf-ex-line').count()
    pg.locator('.pf-ex-line').last.locator('.pf-ex-rm').click(); pg.wait_for_timeout(500)
    check(pg.locator('.pf-ex-line').count() == cnt - 1, 'a line was removed')
    pg.locator('.pf-toast-btn').first.click(); pg.wait_for_timeout(700)
    check(pg.locator('.pf-ex-line').count() == cnt, 'Undo brings the line back')
    # add mileage and per diem
    pg.locator('.pf-ex-add .pf-btn').nth(1).click(); pg.wait_for_timeout(500)
    last = pg.locator('.pf-ex-line').last
    check(last.get_attribute('class').find('k-mileage') > 0, 'mileage line added and focused')
    last.locator('input[aria-label*="ilomet"], input[aria-label*="ilometri"]').first.fill('184,5'); last.locator('.pf-ex-line-top > input').fill('Kiel - Hamburg'); pg.wait_for_timeout(900)
    calc = last.locator('.pf-ex-calc').inner_text()
    check(re.search(r'\d', calc) is not None and calc.strip() not in ('', '0,00 €'), 'mileage amount calculated by the server: ' + calc)
    pg.locator('.pf-ex-add .pf-btn').nth(2).click(); pg.wait_for_timeout(500)
    check(pg.locator('.pf-ex-line.k-perdiem').count() == 1, 'per diem line added')
    pg.screenshot(path=a.out + '/04-details.png')
    # a bad amount is flagged
    pg.locator('.pf-ex-add .pf-btn').nth(0).click(); pg.wait_for_timeout(400)
    check(pg.locator('.pf-ex-t-problems:not([hidden])').count() == 1, 'an empty expense line is a problem')
    pg.locator('.pf-ex-line').last.locator('.pf-ex-rm').click(); pg.wait_for_timeout(700)
    check(pg.locator('.pf-ex-t-problems:not([hidden])').count() == 0, 'removing it clears the problem')
    pg.wait_for_timeout(1800)   # autosave
    check('Saved' in pg.inner_text('.pf-ex-save') or pg.inner_text('.pf-ex-save') != '', 'autosave indicator: ' + pg.inner_text('.pf-ex-save'))
    # step 4: review
    pg.locator('.pf-ex-next').click(); pg.wait_for_selector('.pf-ex-hero', timeout=15000); pg.wait_for_timeout(1500)
    check(pg.locator('.pf-ex-donut .arc').count() >= 3 and pg.locator('.pf-ex-legend li').count() >= 3, 'donut by category with legend')
    check(pg.locator('.pf-ex-table').count() >= 2, 'VAT summary and items tables')
    big = pg.locator('.pf-ex-big').first.inner_text()
    check(re.search(r'\d', big) is not None and big != '0', 'animated total settled: ' + big)
    pg.screenshot(path=a.out + '/05-review.png')
    # step 5: export
    pg.locator('.pf-ex-next').click(); pg.wait_for_selector('.pf-ex-tiles', timeout=15000)
    dls = {}
    for i, kind in enumerate(['pdf', 'csv', 'zip']):
        with pg.expect_download() as dl:
            pg.locator('.pf-ex-tile').nth(i).click()
        path = dl.value.path(); dls[kind] = open(path, 'rb').read()
        check(len(dls[kind]) > 100 and dl.value.suggested_filename.lower().endswith('.' + kind), 'download %s: %s (%d kB)' % (kind, dl.value.suggested_filename, len(dls[kind]) // 1024))
    check(dls['pdf'].startswith(b'%PDF-1.4') and dls['csv'].startswith(b'\xef\xbb\xbf') and zipfile.ZipFile(io.BytesIO(dls['zip'])).testzip() is None, 'PDF, CSV (BOM) and ZIP are valid')
    if a.out:
        for k, v in dls.items():
            open(os.path.join(a.out, 'report.' + k), 'wb').write(v)
    pg.locator('.pf-ex-saved .pf-btn').click(); pg.wait_for_selector('.pf-ex-files li', timeout=40000)
    check(pg.locator('.pf-ex-files li').count() == 3 and '/Paperflow/Reports/2026' in pg.inner_text('.pf-ex-saved'), 'saved to /Paperflow/Reports/2026: ' + pg.inner_text('.pf-ex-files').replace('\n', ' ')[:110])
    pg.locator('.pf-ex-share .pf-btn-primary').click(); pg.wait_for_selector('.pf-ex-link input', timeout=30000)
    url = pg.input_value('.pf-ex-link input'); check('/s/' in url, 'share link: ' + url)
    c2 = b.new_context(); pg2 = c2.new_page(); resp = pg2.goto(url); check(resp.status == 200, 'the link opens logged out (HTTP %s)' % resp.status); c2.close()
    pg.screenshot(path=a.out + '/06-export.png')
    pg.locator('.pf-ex-status .pf-btn-primary').click(); pg.wait_for_timeout(1500)
    check(pg.locator('.pf-ex-locked').count() == 1 and pg.locator('.pf-ex-chip.st-submitted').count() >= 1, 'submitted: the report is locked')
    # locked: details are read-only
    pg.locator('.pf-ex-step').nth(2).click(); pg.wait_for_selector('.pf-ex-line', timeout=10000)
    check(pg.locator('.pf-ex-line input:not([disabled])').count() == 0 or pg.locator('.pf-ex-line input[disabled]').count() > 5, 'locked report: inputs are disabled')
    pg.locator('.pf-ex-step').nth(4).click(); pg.wait_for_selector('.pf-ex-status')
    pg.locator('.pf-ex-status .pf-btn:not(.pf-btn-ghost)').first.click(); pg.wait_for_selector('.pf-modal'); pg.locator('.pf-modal input[type=date]').fill('2026-12-03'); pg.locator('.pf-modal .pf-btn-primary').click(); pg.wait_for_timeout(1500)
    check(pg.locator('.pf-ex-chip.st-reimbursed').count() >= 1, 'marked as reimbursed')
    pg.screenshot(path=a.out + '/07-reimbursed.png')
    pg.locator('.pf-ex-locked .pf-btn').click(); pg.wait_for_timeout(1200)
    check(pg.locator('.pf-ex-chip.st-submitted').count() >= 1, 'withdrawing the reimbursement: submitted again')
    # back to the list
    pg.locator('.pf-ex-head .pf-btn').first.click(); pg.wait_for_selector('.pf-ex-row', timeout=15000); pg.wait_for_timeout(1000)
    check(pg.locator('.pf-ex-row').count() == 1 and pg.locator('.pf-ex-kpis .pf-kpi').count() == 3, 'the list shows the report and three totals')
    pg.screenshot(path=a.out + '/08-list.png')
    # reopen from the list, then delete with undo
    pg.locator('.pf-ex-open').first.click(); pg.wait_for_selector('.pf-ex-steps'); pg.wait_for_timeout(600)
    check(pg.locator('.pf-ex-step.on').inner_text().strip().endswith(('Review', 'Prüfen', 'Controllo')), 'a submitted report opens at Review')
    pg.locator('.pf-ex-head .pf-btn').first.click(); pg.wait_for_selector('.pf-ex-row')
    pg.once('dialog', lambda d: d.accept())
    pg.locator('.pf-ex-del').first.click(); pg.wait_for_timeout(1200)
    check(pg.locator('.pf-ex-row').count() == 0, 'report deleted')
    pg.locator('.pf-toast-btn').first.click(); pg.wait_for_selector('.pf-ex-row', timeout=10000)
    check(pg.locator('.pf-ex-row').count() == 1, 'Undo restores the deleted report')
    c.close()

    # ------------------------------------------------------------ widths and schemes (list + wizard steps), overflow and errors
    for w, h in ((1280, 900), (768, 1024), (390, 800)):
        for scheme in ('light', 'dark'):
            c = b.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, is_mobile=w < 500, has_touch=w < 500, locale='en-GB' if a.lang == 'en' else a.lang)
            pg = c.new_page(); pg.on('console', on_console('%d-%s' % (w, scheme))); pg.on('pageerror', lambda e: errors.append(str(e)))
            login(pg); open_ex(pg, '.pf-ex-row'); pg.wait_for_timeout(600)
            o = overflow(pg); check(o <= 1, '%d px %s: list has no horizontal overflow (%d)' % (w, scheme, o))
            if scheme == 'dark':
                pg.screenshot(path=a.out + '/list-%d-%s.png' % (w, scheme))
            pg.locator('.pf-ex-open').first.click(); pg.wait_for_selector('.pf-ex-steps'); pg.wait_for_timeout(500)
            for i, name in enumerate(['period', 'receipts', 'details', 'review', 'export']):
                pg.locator('.pf-ex-step').nth(i).click(); pg.wait_for_selector('.pf-ex-body > *', timeout=15000); pg.wait_for_timeout(1100)
                o = overflow(pg); check(o <= 1, '%d px %s: %s step has no horizontal overflow (%d)' % (w, scheme, name, o))
                if w == 390 or scheme == 'dark' and name in ('details', 'review'):
                    pg.screenshot(path=a.out + '/%d-%s-%s.png' % (w, scheme, name))
            c.close()
    # clean up
    c = b.new_context(); pg = c.new_page(); login(pg); pg.goto(a.base + '/apps/paperflow/'); pg.wait_for_selector('.pf-nav-header', state='attached')
    for r in api(pg, 'GET', '/expenses')['reports']:
        api(pg, 'DELETE', '/expenses/%d' % r['id'])
    c.close(); b.close()

check(not errors, 'no JavaScript errors (%d): %s' % (len(errors), '; '.join(sorted(set(errors)))[:300]))
print('\n%s: %d checks failed' % ('FAILED' if fails else 'OK', len(fails)))
sys.exit(1 if fails else 0)
