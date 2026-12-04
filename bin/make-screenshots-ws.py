#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Renders the 0.3.0 App Store screenshots from the real UI (needs the demo data and an English test user):
   bin/make-screenshots-ws.py --base http://localhost:8740 --user demo --password ... --out docs/screenshots"""
import argparse, os
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--base', required=True); ap.add_argument('--user', required=True); ap.add_argument('--password', required=True); ap.add_argument('--out', default='docs/screenshots')
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
API = "(p,m,b)=>fetch(OC.generateUrl('/apps/paperflow'+p),{method:m||'GET',headers:{requesttoken:OC.requestToken,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined}).then(r=>r.json())"
with sync_playwright() as p:
    br = p.chromium.launch(channel='chrome', headless=True)
    c = br.new_context(viewport={'width': 1280, 'height': 800}, color_scheme='light'); pg = c.new_page()
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')
    def open_app(h):
        pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/' + h); pg.wait_for_selector('.pf-nav-header', state='attached'); pg.wait_for_timeout(1800)
    open_app('#overview')
    pg.evaluate("(" + API + ")('/api/views','POST',{name:'Open bills',icon:'euro',color:'amber',filters:{paid:false,hasDeadline:true}})")
    pg.evaluate("(" + API + ")('/api/views','POST',{name:'Tax 2026',icon:'briefcase',color:'indigo',filters:{types:['tax','medical'],year:2026}})")
    pg.evaluate("(" + API + ")('/api/prefs','POST',{theme:'light',density:'comfortable'})")
    open_app('#overview')
    pg.locator('.pf-nav-bar [aria-haspopup]').nth(1).click(); pg.wait_for_timeout(700); pg.screenshot(path=a.out + '/ws-menu.png'); pg.keyboard.press('Escape')
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(500); pg.keyboard.type('stadt'); pg.wait_for_timeout(900); pg.screenshot(path=a.out + '/ws-palette.png'); pg.keyboard.press('Escape')
    open_app('#archive'); pg.wait_for_selector('.pf-doc-wrap')
    for i in (0, 1, 2, 4): pg.locator('.pf-doc-wrap .pf-sel').nth(i).click()
    pg.wait_for_timeout(700); pg.mouse.move(600, 300); pg.screenshot(path=a.out + '/ws-bulk.png')
    open_app('#c/Stadtwerke%20Nordhafen%20GmbH'); pg.wait_for_selector('.pf-corr-hero'); pg.wait_for_timeout(1600); pg.screenshot(path=a.out + '/ws-sender.png')
    open_app('#archive'); pg.wait_for_selector('.pf-doc-wrap')
    pg.locator('.pf-doc-wrap .pf-sel').nth(0).click(); pg.locator('.pf-bb[data-act=send]').click(); pg.wait_for_selector('.pf-share-form'); pg.wait_for_timeout(500)
    pg.locator('.pf-share-form input[maxlength="80"]').fill('Receipts for the tax return'); pg.screenshot(path=a.out + '/ws-share.png')
    br.close()
