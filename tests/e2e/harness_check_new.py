# SPDX-License-Identifier: AGPL-3.0-or-later
"""Browser checks for the emergency binder, the autopilot, the factory reset and the guide against the harness (fake API).
  # from the repository root; a deep listen queue, because the browser asks for ~60 scripts at once and a default server drops some
  python3 -c "import http.server as h; h.ThreadingHTTPServer.request_queue_size=256; h.test(HandlerClass=h.SimpleHTTPRequestHandler, ServerClass=h.ThreadingHTTPServer, port=8766)" &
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
        pg.on('pageerror',lambda e: errors.append(str(e)+' @ '+str(getattr(e,'stack',''))[:300]))
        pg.on('requestfailed',lambda r: errors.append('request failed '+r.url[-50:]))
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
    # expiry wallet
    pg=page(); pg.goto(base+'?lang=it#insights/expiry'); pg.wait_for_selector('.pf-exp-card',timeout=20000); pg.wait_for_timeout(1500)
    ok(pg.locator('.pf-exp-card').count()==5,'expiry: 4 live cards + 1 superseded')
    ok(pg.locator('.pf-exp-hero').count()==1,'expiry: next-to-expire hero')
    ok(pg.locator('.pf-exp-month').count()==12,'expiry: 12-month strip')
    ok(pg.locator('.pf-exp-card.superseded').count()==1,'expiry: superseded card is dimmed')
    ok(pg.locator('a[href="#insights/expiry"]').count()>=1,'Expiry pill exists in Insights')
    pg.screenshot(path=f'{out}/expiry-it.png',full_page=True)
    pg=page(390,844); pg.goto(base+'?lang=de&scheme=dark#insights/expiry'); pg.wait_for_selector('.pf-exp-card',timeout=20000); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{out}/expiry-phone-dark.png',full_page=True)
    pg=page(); pg.goto(base+'?lang=en&empty=1#insights/expiry'); pg.wait_for_selector('.pf-empty',timeout=20000); pg.wait_for_timeout(500)
    ok(pg.locator('.pf-exp-card').count()==0,'expiry: empty archive shows the hint')
    # listen: the document view speaks its brief (headless Chrome has the API; the utterance itself is not asserted)
    pg=page(); pg.goto(base+'?lang=it#insights/expiry'); pg.wait_for_selector('.pf-exp-card a[href="#doc/101"]',timeout=20000)
    pg.locator('.pf-exp-card a[href="#doc/101"]').first.click(); pg.wait_for_selector('.pf-listen',timeout=20000); pg.wait_for_timeout(600)
    pg.locator('.pf-listen').click(); pg.wait_for_timeout(400)
    ok(pg.get_attribute('.pf-listen','aria-pressed')=='true','listen: button starts speaking (aria-pressed)')
    pg.locator('.pf-listen').click(); pg.wait_for_timeout(300)
    ok(pg.get_attribute('.pf-listen','aria-pressed')=='false','listen: button stops again')
    pg.screenshot(path=f'{out}/listen-doc.png',full_page=True)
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
    # factory reset (issue #26)
    pg=page(); pg.goto(base+'?lang=en#settings/general'); pg.wait_for_selector('.pf-rs',timeout=20000)
    ok(pg.locator('.pf-rs-panel').is_hidden(),'reset: the panel starts closed')
    pg.click('.pf-rs-open'); pg.wait_for_selector('.pf-rs-warn',timeout=5000)
    ok('cannot be undone' in pg.inner_text('.pf-rs-warn'),'reset: strong warning')
    ok('Documents: 148' in pg.inner_text('.pf-rs-list') and 'Cases with checklists and tasks: 3' in pg.inner_text('.pf-rs-list'),'reset: real numbers in the warning')
    ok(pg.locator('.pf-rs-check input').nth(0).is_checked() and pg.locator('.pf-rs-check input').nth(1).is_checked(),'reset: settings and files are kept by default')
    ok(pg.locator('.pf-rs-go').is_disabled(),'reset: the red button is off without the word')
    pg.fill('.pf-rs-word','reset now'); ok(pg.locator('.pf-rs-go').is_disabled(),'reset: a wrong word keeps it off')
    pg.fill('.pf-rs-word','reset'); ok(pg.locator('.pf-rs-go').is_enabled(),'reset: the word turns it on (any case)')
    pg.locator('.pf-rs-check input').nth(1).uncheck(); pg.wait_for_timeout(100)
    ok(not pg.locator('.pf-rs-filenote').is_hidden() and 'Files moved to the Nextcloud trash: 140' in pg.inner_text('.pf-rs-filenote') and 'trash' in pg.inner_text('.pf-rs-filenote'),'reset: unchecking "keep files" says what happens (trash)')
    pg.locator('.pf-rs-check input').nth(0).uncheck(); pg.wait_for_timeout(100)
    ok('Rules: 4' in pg.inner_text('.pf-rs-list') and 'Mail accounts: 1' in pg.inner_text('.pf-rs-list'),'reset: unchecking "keep settings" names rules and mail accounts')
    pg.screenshot(path=f'{out}/reset-warning.png',full_page=True)
    pg.evaluate("window.BEFORE_RESET = 1")
    pg.click('.pf-rs-go'); pg.wait_for_timeout(500)
    ok(pg.evaluate("JSON.stringify(window.LAST_RESET)")=='{"keepSettings":false,"keepFiles":false,"confirm":"reset"}','reset: request carries both choices and the word')
    ok('Documents forgotten: 148' in pg.inner_text('#pf-toasts') and 'Files in the trash: 140' in pg.inner_text('#pf-toasts'),'reset: result toast')
    pg.wait_for_timeout(2500); pg.wait_for_selector('.pf-rs',timeout=20000); ok(pg.evaluate('window.BEFORE_RESET===undefined'),'reset: the page reloads afterwards')
    pg=page(390,844); pg.goto(base+'?lang=it&scheme=dark#settings/general'); pg.wait_for_selector('.pf-rs',timeout=20000); pg.click('.pf-rs-open'); pg.wait_for_selector('.pf-rs-warn',timeout=5000)
    ok(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),'reset: no sideways scroll on a phone')
    pg.locator('.pf-rs').scroll_into_view_if_needed(); pg.screenshot(path=f'{out}/reset-phone-dark.png',full_page=True)
    pg=page(); pg.goto(base+'?lang=de&empty=1#settings/general'); pg.wait_for_selector('.pf-rs',timeout=20000); pg.click('.pf-rs-open'); pg.wait_for_timeout(400)
    ok('nichts zurückzusetzen' in pg.inner_text('.pf-rs'),'reset: nothing to reset says so (German)')
    # guide (Settings > Guide)
    pg=page(); pg.goto(base+'?lang=en#settings/guide'); pg.wait_for_selector('.pf-gd',timeout=20000)
    ok(pg.locator('.pf-gd-sec').count()==6,'guide: six sections')
    ok(pg.locator('.pf-gd-sec[open]').count()==1,'guide: the first section is open, the others closed')
    pg.fill('.pf-gd-search','autopilot'); pg.wait_for_timeout(200)
    ok(pg.locator('.pf-gd-sec').count()>=2 and pg.locator('.pf-gd-sec[open]').count()==pg.locator('.pf-gd-sec').count(),'guide: searching opens the hits')
    ok(all('utopilot' in t for t in pg.locator('.pf-gd-item').all_inner_texts()),'guide: only matching entries stay')
    pg.fill('.pf-gd-search','zzzz'); pg.wait_for_timeout(200)
    ok('Nothing found' in pg.inner_text('.pf-gd-body'),'guide: nothing found says so')
    pg.fill('.pf-gd-search',''); pg.wait_for_timeout(200)
    pg.screenshot(path=f'{out}/guide.png',full_page=True)
    pg=page(390,844); pg.goto(base+'?lang=de&scheme=dark#settings/guide'); pg.wait_for_selector('.pf-gd',timeout=20000)
    ok(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),'guide: no sideways scroll on a phone')
    pg.screenshot(path=f'{out}/guide-phone-dark.png',full_page=True)
    real=[e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
    ok(real==[],'no console errors '+str(real[:3]))
    b.close()
print('FAILED',len(fails)) if fails else print('ALL OK'); sys.exit(1 if fails else 0)
