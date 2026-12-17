# SPDX-License-Identifier: AGPL-3.0-or-later
"""Browser checks for the emergency binder and the autopilot against the harness (fake API).
  python3 -m http.server 8766 &   # from the repository root
  python3 tests/e2e/harness_check_new.py [out-dir]
"""
import sys
from playwright.sync_api import sync_playwright
import os, tempfile
out=sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp(prefix='pf-harness-')
os.makedirs(out, exist_ok=True)
base='http://localhost:8766/tests/frontend/harness-app.html'
errors=[]; fails=[]
def ok(c,m):
    print(('ok   ' if c else 'FAIL ')+m)
    if not c: fails.append(m)
with sync_playwright() as p:
    try: b=p.chromium.launch(channel='chrome',headless=True)
    except Exception: b=p.chromium.launch(headless=True)
    pages=[]
    def page(w=1440,h=1000):
        [x.close() for x in pages]; pages.clear()
        pg=b.new_context(viewport={'width':w,'height':h}).new_page()
        pg.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        pg.on('pageerror',lambda e: errors.append(str(e)))
        pages.append(pg)
        return pg
    # binder
    pg=page(); pg.goto(base+'?lang=de#insights/binder'); pg.wait_for_selector('.pf-bd-card',timeout=20000); pg.wait_for_timeout(1700)
    ok(pg.locator('.pf-bd-card').count()==14,'14 essentials shown')
    ok(pg.locator('.pf-bd-card.missing').count()==7 and pg.locator('.pf-bd-card.check').count()==1,'7 missing, 1 old')
    ok(pg.inner_text('.pf-bd-num').strip()=='62','ring counts up to 62')
    ok(pg.get_attribute('a.pf-bd-make','download') is not None and 'api/binder/pdf?lang=de' in pg.get_attribute('a.pf-bd-make','href'),'pdf link with language')
    first=pg.locator('.pf-bd-card').first.get_attribute('class'); ok('missing' in first,'gaps are listed first')
    pg.screenshot(path=f'{out}/binder-de.png',full_page=True)
    pg.fill('textarea[aria-label="Wünsche und Hinweise"]','Bitte Marco zuerst anrufen.'); pg.click('.pf-bd-notes .pf-btn-primary'); pg.wait_for_timeout(400)
    ok('Marco' in (pg.evaluate('JSON.stringify(window.LAST_NOTES||{})')),'notes are sent')
    pg.locator('.pf-bd-list').first.locator('summary').click(); pg.wait_for_timeout(300)
    ok(pg.locator('.pf-bd-list').first.locator('li').count()==2,'insurance list opens with 2 rows')
    # dark phone + empty + it
    pg=page(390,844); pg.goto(base+'?lang=it&scheme=dark#insights/binder')
    try: pg.wait_for_selector('.pf-bd-card',timeout=6000)
    except Exception:
        print('body:', pg.inner_text('body')[:300].replace('\n',' | ')); print('errors:', errors[-3:]); print('url:', pg.url)
        raise
    pg.wait_for_timeout(1500)
    pg.screenshot(path=f'{out}/binder-phone.png',full_page=True)
    pg=page(); pg.goto(base+'?lang=en&empty=1#insights/binder'); pg.wait_for_selector('.pf-bd-hero',timeout=20000); pg.wait_for_timeout(500)
    ok(pg.locator('.pf-empty').count()==1 and pg.locator('.pf-bd-card').count()==0,'empty archive shows the hint')
    # insights pills contain binder
    pg=page(); pg.goto(base+'?lang=en#insights/payrun'); pg.wait_for_selector('.pf-pr-row',timeout=20000)
    ok(pg.locator('a[href="#insights/binder"]').count()>=1,'Binder pill exists in Insights')
    # settings: autopilot toggle + rule editor
    pg=page(); pg.goto(base+'?lang=en#settings/general'); pg.wait_for_timeout(1200)
    ok(pg.get_by_text('Autopilot',exact=True).count()>=1,'autopilot switch in Settings')
    pg.screenshot(path=f'{out}/settings-autopilot.png',full_page=True)
    pg=page(); pg.goto(base+'?lang=en#settings/rules'); pg.wait_for_timeout(1200)
    btn=pg.get_by_role('button',name='New rule')
    if btn.count()==0: btn=pg.locator('.pf-btn-primary').first
    btn.first.click(); pg.wait_for_selector('.pf-modal',timeout=5000)
    pg.click('.pf-modal >> text=+ Add action'); pg.wait_for_timeout(200)
    sel=pg.locator('.pf-modal select[aria-label="Action"]').last
    opts=sel.locator('option').all_inner_texts(); ok(any('add to case' in o for o in opts) and any('add task' in o for o in opts),'rule editor offers case and task actions')
    sel.select_option('task'); pg.wait_for_timeout(200)
    ok(pg.locator('.pf-ap-task').count()==1,'task action shows label + date')
    pg.fill('.pf-ap-task input[type=text]','Pay the invoice'); pg.wait_for_timeout(100)
    ok(not pg.locator('.pf-ap-hint').is_hidden(),'hint: a task needs a case')
    pg.screenshot(path=f'{out}/rule-task.png')
    # autopilot button
    pg=page(); pg.goto(base+'?lang=en#inbox'); pg.wait_for_timeout(1000)
    pg.evaluate("document.body.appendChild(PF.autopilot.runButton({undo:function(id){window.UNDONE=id}}))")
    pg.click('.pf-ap-run'); pg.wait_for_timeout(500)
    ok(pg.evaluate("JSON.stringify(window.LAST_AUTOPILOT)")=='{"full":true}','run button calls the autopilot with full')
    ok('4 documents handled' in pg.inner_text('#pf-toasts'),'result toast')
    pg.click('.pf-toast-btn'); pg.wait_for_timeout(300); ok(pg.evaluate('window.UNDONE')==99,'undo button undoes the whole run (log 99)')
    real=[e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
    ok(real==[],'no console errors '+str(real[:3]))
    b.close()
print('FAILED',len(fails)) if fails else print('ALL OK'); sys.exit(1 if fails else 0)
