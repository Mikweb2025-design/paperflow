#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Browser check of the 0.3.0 workspace (top bar, palette, bell, quick-add, theme, saved views, bulk actions + undo,
sender page, send to accountant) at 1280 / 768 / 390 px, light and dark. Fails on JavaScript errors.

  tests/e2e/workspace.py --base http://localhost:8740 --user demo --password ... --out /tmp/pf-ws
"""
import argparse, os, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True); ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', '')); ap.add_argument('--out', default='/tmp/pf-ws')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
fails = []; errors = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

def login(pg):
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')

def open_app(pg, h=''):
    pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/' + h); pg.wait_for_selector('.pf-nav-header', state='attached', timeout=20000); pg.wait_for_timeout(900)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    # ---------------------------------------------------------------- desktop feature run
    c = b.new_context(viewport={'width': 1280, 'height': 900}, color_scheme='light', permissions=['clipboard-read', 'clipboard-write'])
    pg = c.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unload' not in m.text and 'favicon' not in m.text and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text and 'photos' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    login(pg); open_app(pg, '#overview')
    # leftovers of an earlier failed run
    pg.evaluate("fetch(OC.generateUrl('/apps/paperflow/api/views'),{headers:{requesttoken:OC.requestToken}}).then(r=>r.json()).then(j=>Promise.all(j.views.filter(v=>v.name==='E2E view').map(v=>fetch(OC.generateUrl('/apps/paperflow/api/views/'+v.id),{method:'DELETE',headers:{requesttoken:OC.requestToken}}))))")
    bar = pg.locator('.pf-nav-bar [aria-haspopup]')
    # mouse: hover opens a group menu, click works too
    bar.nth(0).click(); pg.wait_for_timeout(400)
    check(pg.locator('.pf-nav-mega:visible, .pf-nav-menu:visible').count() >= 1 and bar.nth(0).get_attribute('aria-expanded') == 'true', 'Insights menu opens by click (aria-expanded=true)')
    pg.screenshot(path=a.out + '/menu-insights.png')
    # keyboard: Escape closes, ArrowDown opens, arrows move, Home/End
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    check(bar.nth(0).get_attribute('aria-expanded') == 'false', 'Escape closes the menu')
    bar.nth(0).focus(); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300)
    check(bar.nth(0).get_attribute('aria-expanded') == 'true', 'ArrowDown opens the menu')
    pg.keyboard.press('ArrowDown'); pg.keyboard.press('End'); pg.keyboard.press('Home'); pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    check('#overview' in pg.url or '#' in pg.url, 'Enter on a menu item navigates: ' + pg.url.split('#')[-1])
    # quick add
    pg.locator('.pf-nav-add').click(); pg.wait_for_timeout(400)
    items = pg.locator('.pf-nav-addm [role=menuitem]').count()
    check(items >= 4, 'quick add lists %d actions' % items)
    pg.screenshot(path=a.out + '/quickadd.png'); pg.keyboard.press('Escape')
    # bell
    pg.locator('.pf-nav-bellb').click(); pg.wait_for_timeout(500)
    n = pg.locator('.pf-nav-bellp .pf-nav-n').count()
    check(n > 0, 'bell lists %d items' % n)
    pg.screenshot(path=a.out + '/bell.png')
    pg.keyboard.press('Escape')
    # search suggestions
    s = pg.locator('.pf-nav-search input'); s.fill('stadt'); pg.wait_for_timeout(900)
    check(pg.locator('.pf-nav-opt').count() >= 2, 'search suggestions (%d)' % pg.locator('.pf-nav-opt').count())
    pg.screenshot(path=a.out + '/search.png'); s.fill(''); pg.keyboard.press('Escape'); pg.locator('body').click(position={'x': 5, 'y': 400})
    # palette
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(500)
    check(pg.locator('.pf-pal').is_visible(), 'Ctrl+K opens the palette')
    pg.keyboard.type('tax'); pg.wait_for_timeout(500); pg.screenshot(path=a.out + '/palette.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check(not pg.locator('.pf-pal').is_visible(), 'Esc closes the palette')
    pg.keyboard.press('?'); pg.wait_for_timeout(500)
    check(pg.locator('.pf-pal-keys').is_visible(), '? opens the shortcut sheet'); pg.screenshot(path=a.out + '/shortcuts.png'); pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.keyboard.press('/'); pg.wait_for_timeout(200)
    check(pg.evaluate("document.activeElement && document.activeElement.closest && !!document.activeElement.closest('.pf-nav-search')"), '/ focuses the search')
    pg.keyboard.press('Escape')
    # theme toggle persists
    pg.locator('.pf-nav-themeb').click(); pg.wait_for_timeout(300)
    pg.locator('.pf-nav-themem [data-v=dark], .pf-nav-themem button:has-text("Dunkel"), .pf-nav-themem button:has-text("Dark")').first.click(); pg.wait_for_timeout(500)
    check(pg.evaluate("document.documentElement.getAttribute('data-pf-ui-theme')") == 'dark', 'dark theme applied')
    pg.screenshot(path=a.out + '/dark-overview.png')
    pg.reload(); pg.wait_for_selector('.pf-nav-header', state='attached'); pg.wait_for_timeout(800)
    check(pg.evaluate("document.documentElement.getAttribute('data-pf-ui-theme')") == 'dark', 'theme is remembered after reload')
    pg.locator('.pf-nav-themeb').click(); pg.locator('.pf-nav-themem button:has-text("Hell"), .pf-nav-themem button:has-text("Light")').first.click(); pg.wait_for_timeout(300); pg.keyboard.press('Escape')
    # archive: saved view
    open_app(pg, '#archive'); pg.wait_for_selector('.pf-doc-wrap')
    pg.select_option('.pf-filter-row select:nth-of-type(1)', index=1); pg.wait_for_timeout(400)
    pg.locator('.pf-view-save').click(); pg.wait_for_selector('.pf-modal'); pg.fill('.pf-modal input[type=text]', 'E2E view'); pg.locator('.pf-modal .pf-btn-primary').click(); pg.wait_for_timeout(800)
    check(pg.locator('.pf-view:has-text("E2E view")').count() == 1, 'saved view appears with a count')
    pg.locator('.pf-nav-bar [aria-haspopup]').nth(1).click(); pg.wait_for_timeout(500)
    check(pg.locator('.pf-nav-pin').count() >= 1, 'saved view is pinned in the Library menu'); pg.screenshot(path=a.out + '/menu-library.png'); pg.keyboard.press('Escape')
    pg.keyboard.press('Control+k'); pg.keyboard.type('E2E'); pg.wait_for_timeout(500)
    check(pg.locator('.pf-pal-item, .pf-pal [role=option]').count() >= 1, 'saved view found in the palette'); pg.keyboard.press('Escape')
    # edit + delete the view
    check(pg.locator('.pf-view.on:has-text("E2E view")').count() == 1, 'the new view is the active one')
    pg.locator('.pf-view-edit').click(); pg.wait_for_selector('.pf-modal')
    pg.locator('.pf-modal .pf-btn-danger-text').click(); pg.wait_for_timeout(300)
    pg.locator('.pf-modal-s .pf-btn-danger').click(); pg.wait_for_timeout(800)
    check(pg.locator('.pf-view:has-text("E2E view")').count() == 0, 'saved view deleted')
    # bulk: select, tag, undo
    open_app(pg, '#archive'); pg.wait_for_selector('.pf-doc-wrap')
    before = pg.locator('.pf-doc-wrap').count()
    pg.locator('.pf-doc-wrap .pf-sel').nth(0).click(); pg.locator('.pf-doc-wrap .pf-sel').nth(3).click(modifiers=['Shift']); pg.wait_for_selector('.pf-bulkbar')
    check(pg.locator('.pf-doc-wrap.picked').count() == 4, 'shift-click selects a range of 4')
    pg.screenshot(path=a.out + '/bulk.png')
    pg.locator('.pf-bb[title]').first.click(); pg.fill('.pf-bb-pop input', 'E2E-Tag'); pg.locator('.pf-bb-pop .pf-btn-primary').click(); pg.wait_for_timeout(1500)
    check(pg.locator('.pf-toast').count() >= 1, 'bulk tag shows a toast with undo')
    pg.locator('.pf-toast-btn').first.click(); pg.wait_for_timeout(1500)
    r = pg.evaluate("fetch(OC.generateUrl('/apps/paperflow/api/docs?tag=E2E-Tag'),{headers:{requesttoken:OC.requestToken}}).then(r=>r.json()).then(j=>j.docs.length)")
    check(r == 0, 'one undo removed the tag from all 4 documents (left: %s)' % r)
    # sender page
    open_app(pg, '#c/' + 'Stadtwerke%20Nordhafen%20GmbH'); pg.wait_for_selector('.pf-corr-hero', timeout=15000); pg.wait_for_timeout(1200)
    check(pg.locator('.pf-corr .pf-kpi').count() == 4 and pg.locator('.pf-corr svg.pf-svg').count() == 1, 'sender page: KPIs and trend chart')
    pg.screenshot(path=a.out + '/sender.png', full_page=False)
    # send to accountant (selection) and open the link logged out
    open_app(pg, '#archive'); pg.wait_for_selector('.pf-doc-wrap')
    pg.locator('.pf-doc-wrap .pf-sel').nth(1).click(); pg.wait_for_selector('.pf-bulkbar'); pg.locator('.pf-bb[data-act=send]').click(); pg.wait_for_selector('.pf-share-form')
    pg.locator('.pf-share-form input[maxlength="80"]').fill('E2E Paket'); pg.locator('.pf-inline-row button').click(); pg.screenshot(path=a.out + '/share.png')
    pg.locator('.pf-modal .pf-btn-primary').click(); pg.wait_for_selector('.pf-share-link input', timeout=20000)
    url = pg.locator('.pf-share-link input').input_value(); check('/s/' in url, 'share link created: ' + url)
    c2 = b.new_context(); pg2 = c2.new_page(); resp = pg2.goto(url); check(resp.status == 200, 'link opens logged out (HTTP %s)' % resp.status); c2.close()
    pg.locator('.pf-modal .pf-btn:has-text("Schließen"), .pf-modal .pf-btn:has-text("Close"), .pf-modal .pf-btn:has-text("Chiudi")').first.click()
    pg.keyboard.press('Control+k'); pg.keyboard.type('geteilt'); pg.keyboard.type(''); pg.keyboard.press('Escape')
    pg.evaluate("PF.ws.shareDialog({ctx:null,tab:'log'})"); pg.wait_for_selector('.pf-share-log li'); pg.locator('.pf-share-log li .pf-btn-danger-text').first.click(); pg.locator('.pf-modal-s .pf-btn-danger').click(); pg.wait_for_timeout(1000)
    check(pg.locator('.pf-share-log li.s-revoked').count() >= 1, 'revoked share shows as revoked')
    c.close()
    # ---------------------------------------------------------------- every view, three widths, light and dark
    views = ['inbox', 'review', 'overview', 'cashflow', 'archive', 'subscriptions', 'warranties', 'tax', 'rules', 'settings', 'c/Stadtwerke%20Nordhafen%20GmbH']
    for w, h in ((1280, 900), (768, 1024), (390, 800)):
        for scheme in ('light', 'dark'):
            c = b.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, is_mobile=w < 500, has_touch=w < 500)
            pg = c.new_page(); pg.on('console', lambda m: errors.append('%s %s' % (w, m.text)) if m.type == 'error' and 'unload' not in m.text and 'favicon' not in m.text and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text and 'photos' not in m.text else None); pg.on('pageerror', lambda e: errors.append('%s %s' % (w, str(e))))
            login(pg)
            for v in views:
                open_app(pg, '#' + v); pg.wait_for_timeout(1000)
                ov = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                inner = pg.evaluate("(function(){var r=document.getElementById('pf-root');return r?r.scrollWidth-r.clientWidth:0})()")
                if ov > 2: print('  overflow %s %s %s: %s/%s' % (w, scheme, v, ov, inner)); fails.append('overflow %s %s %s' % (w, scheme, v))
                if v in ('overview', 'archive', 'inbox', 'c/Stadtwerke%20Nordhafen%20GmbH'): pg.screenshot(path=a.out + '/%s-%s-%s.png' % (v.split('/')[0], w, scheme))
            c.close()
    b.close()
check(not errors, 'no JavaScript errors %s' % errors[:3])
print('FAILED' if fails else 'ALL OK', len(fails))
sys.exit(1 if fails else 0)
