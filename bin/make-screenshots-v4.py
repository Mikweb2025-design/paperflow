#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Screenshots for the 0.4.0 App Store listing (palette-quantised PNGs under 150 kB).
   bin/make-screenshots-v4.py --base http://localhost:8740 --user lena --password ... [--out docs/screenshots]"""
import argparse, io, os
from playwright.sync_api import sync_playwright
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('--base', required=True); ap.add_argument('--user', required=True); ap.add_argument('--password', required=True); ap.add_argument('--out', default='docs/screenshots')
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)

def save(png, name, w=1200):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    for colors in (256, 192, 128, 96, 64):
        q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        buf = io.BytesIO(); q.save(buf, 'PNG', optimize=True)
        if buf.tell() <= 150 * 1024: break
    open(os.path.join(a.out, name), 'wb').write(buf.getvalue()); print(name, buf.tell() // 1024, 'kB', colors)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': 1280, 'height': 860}, color_scheme='light'); pg = c.new_page()
    pg.goto(a.base + '/login'); pg.fill('#user', a.user); pg.fill('#password', a.password); pg.click('button[type=submit]'); pg.wait_for_url('**/apps/**')
    def open_app(h, wait=2200):
        pg.goto('about:blank'); pg.goto(a.base + '/apps/paperflow/#' + h); pg.wait_for_selector('.pf-nav-header', state='attached', timeout=20000); pg.wait_for_timeout(wait)
    open_app('inbox'); save(pg.screenshot(), 'v4-menu.png')
    open_app('insights/savings', 3200); save(pg.screenshot(), 'v4-savings.png')
    open_app('review')
    for _ in range(8):
        if pg.locator('.pf-rcard-stack').count(): break
        pg.locator('.pf-rcard-actions button').first.click(); pg.wait_for_timeout(900)
    pg.wait_for_timeout(1800); pg.evaluate('window.scrollTo(0,0)'); pg.locator('.pf-rcard-stack').scroll_into_view_if_needed(); pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(300); save(pg.screenshot(), 'v4-stack.png')
    open_app('insights/retention', 2600); save(pg.screenshot(), 'v4-retention.png')
    open_app('insights/year'); pg.click('.pf-year-play'); pg.wait_for_selector('.pf-mega-story'); pg.wait_for_timeout(1500)
    for _ in range(3):
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(1700)
    save(pg.locator('.pf-mega-st-frame').first.screenshot(), 'v4-story.png', 520)
    b.close()
