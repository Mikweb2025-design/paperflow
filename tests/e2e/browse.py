#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Logs into a test Nextcloud with Playwright, opens every Paperflow view, takes screenshots and reports
JavaScript console errors. Usage:

  tests/e2e/browse.py --base http://localhost:8740 --user lena --password ... --out /tmp/shots [--dark] [--phone] [--views inbox,review,...]
"""
import argparse, json, os, sys, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True)
ap.add_argument('--user', required=True)
ap.add_argument('--password', default=os.environ.get('PF_PASS', ''))
ap.add_argument('--out', default='/tmp/pf-shots')
ap.add_argument('--dark', action='store_true')
ap.add_argument('--phone', action='store_true')
ap.add_argument('--views', default='inbox,review,overview,archive,rules,settings')
ap.add_argument('--doc', default='')
ap.add_argument('--wait', type=float, default=2.5)
ap.add_argument('--full', action='store_true')
ap.add_argument('--height', type=int, default=960)
ap.add_argument('--width', type=int, default=1440)
ap.add_argument('--script', default='', help='JS to run after each view loads')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    vp = {'width': 390, 'height': 844} if a.phone else {'width': a.width, 'height': a.height}
    ctx = b.new_context(viewport=vp, device_scale_factor=2 if a.phone else 1, color_scheme='dark' if a.dark else 'light', is_mobile=a.phone, has_touch=a.phone)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto(a.base + '/login', wait_until='networkidle')
    pg.fill('input[name=user]', a.user)
    pg.fill('input[name=password]', a.password)
    pg.keyboard.press('Enter')
    pg.wait_for_url(lambda u: '/login' not in u, timeout=30000)
    pg.wait_for_load_state('networkidle')

    def goto(url):
        for _ in range(3):
            try:
                pg.goto('about:blank')
                pg.goto(url, wait_until='load')
                pg.wait_for_load_state('networkidle')
                return
            except Exception as e:  # noqa
                time.sleep(1)
        raise RuntimeError('cannot open ' + url)
    suffix = ('-dark' if a.dark else '') + ('-phone' if a.phone else '')
    report = {}
    for v in [x for x in a.views.split(',') if x]:
        goto(a.base + '/apps/paperflow/#' + v)
        time.sleep(a.wait)
        if a.script:
            pg.evaluate(a.script)
            time.sleep(1)
        over = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        report[v] = {'hOverflow': over}
        pg.screenshot(path=os.path.join(a.out, v + suffix + '.png'), full_page=a.full)
    if a.doc:
        goto(a.base + '/apps/paperflow/#doc/' + a.doc)
        time.sleep(a.wait)
        pg.screenshot(path=os.path.join(a.out, 'doc' + suffix + '.png'))
    b.close()
NOISE = ('Permissions policy violation', 'Failed to load user status', 'user_status')
errors = [e for e in errors if not any(n in e for n in NOISE)]
print(json.dumps({'errors': errors, 'views': report}, indent=1))
sys.exit(1 if errors else 0)
