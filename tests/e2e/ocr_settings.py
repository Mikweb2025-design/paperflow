#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""OCR upload preferences on a disposable Nextcloud account; actual browser probe, rotated Browser OCR upload, and background Server OCR when installed.

PF_PASS=... PF_ADMIN_PASS=... python3 tests/e2e/ocr_settings.py --base http://127.0.0.1:18088 --user disposable --server --out /tmp/ocr-settings
The disposable accounts must have completed Nextcloud onboarding. Central configuration is restored after the run.
"""
import argparse, hashlib, json, os, re, subprocess, time
from urllib.parse import quote
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser();p.add_argument('--base',required=True);p.add_argument('--user',required=True);p.add_argument('--server',action='store_true');p.add_argument('--out',required=True)
a=p.parse_args();out=Path(a.out);out.mkdir(parents=True,exist_ok=True);checks=[];errors=[]
def check(value,label):
    assert value,label
    checks.append(label)
def api(page,method,path,body=None,admin=False):
    prefix='/admin' if admin else '/api'
    return page.evaluate("""async ([method,path,body,prefix])=>{const r=await fetch(OC.generateUrl('/apps/paperflow'+prefix+path),{method,headers:{requesttoken:OC.requestToken,'Content-Type':'application/json'},body:body===null?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}""",[method,path,body,prefix])
def open_settings(page):
    page.goto('about:blank');page.goto(a.base+'/apps/paperflow/#settings/scanning');page.wait_for_selector('.pf-browser-card .pf-ocr-mode-summary');page.wait_for_selector('.pf-server-ocr-status .pf-sc-status')
def login(page, user, password):
    page.goto(a.base+'/login')
    page.fill('#user',user);page.fill('#password',password)
    page.click('button[type=submit]');page.wait_for_url('**/apps/**')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True);context=browser.new_context(viewport={'width':1544,'height':1800},locale='de-DE');page=context.new_page();page.on('pageerror',lambda e: errors.append(str(e)))
    login(page,a.user,os.environ['PF_PASS']);open_settings(page)
    admin_context=browser.new_context(viewport={'width':1544,'height':1800},locale='de-DE');adm=admin_context.new_page()
    login(adm,os.environ.get('PF_ADMIN_USER','proofadmin'),os.environ['PF_ADMIN_PASS']);adm.goto(a.base+'/settings/admin/paperflow');adm.wait_for_selector('#pf-a-ocr_import_mode')
    config=api(adm,'GET','/config',admin=True)['data']['config']
    original={key:config[key] for key in ['ocr_import_mode','ocr_browser_language','module_browser_ocr','ocr']}
    def save_admin():
        with adm.expect_response(lambda r:r.url.endswith('/apps/paperflow/admin/config') and r.request.method=='POST') as saved:adm.locator('#pf-admin .pf-actions button').click()
        check(saved.value.status==200,'administrator saves the OCR settings')
    def central(mode):
        adm.locator('#pf-a-ocr_import_mode').select_option(mode)
        save_admin()
        open_settings(page)
        check(api(page,'GET','/settings')['data']['ocrImportMode']==mode,'central '+mode+' applies to the ordinary user')
        check(page.locator('.pf-browser-card .pf-ocr-mode-summary b').text_content()==page.evaluate('(mode)=>PF.t("ocr_choice_"+mode)',mode),'central '+mode+' is displayed')
        check(page.locator('.pf-browser-card input[type=radio]').count()==0,'ordinary user sees the mode as text')
    try:
        card=page.locator('.pf-browser-card')
        check(card.locator('.pf-sc-status.'+('on' if a.server else 'off')).count()==1,'server status reflects actual server pipeline')
        check(card.locator('.pf-server-ocr-status .pf-note.warn').count()==(0 if a.server else 1),'missing OCR tools appear on their own card')
        if not a.server:
            check(all(tool in card.locator('.pf-server-ocr-status .pf-note.warn').text_content() for tool in ['tesseract','pdftotext','pdftoppm','ocrmypdf','qpdf']),'actual missing tools and PDF tool alternatives are named')
        check(card.locator('button').count()==1 and card.locator('select,input,details').count()==0,'ordinary settings contain one check and no language, permission or upload controls')
        check(page.locator('.pf-sc-stack .pf-note.warn').count()==(0 if a.server else 1),'stack tool warning remains in stack card')
        admin_card=adm.locator('.pf-admin-ocr')
        check(admin_card.count()==1,'one administration card for text recognition')
        check(admin_card.locator('.pf-sc-status.'+('on' if a.server else 'off')).count()==1,'admin displays actual server OCR availability')
        check(admin_card.locator('#pf-a-module_browser_ocr, #pf-a-searchable_pdf').count()==0,'no extension toggle or PDF replacement toggle')
        check(admin_card.locator('details').first.evaluate('(e)=>!e.open'),'tool details are collapsed initially')
        check(admin_card.locator('#pf-a-ocr').count()==int(a.server),'server OCR switch is offered only on a capable server')
        check(admin_card.locator('.pf-admin-ocr-limits input[type=number]').count()==4,'the two limit groups are outside the server tools group')
        check(all(admin_card.locator('#pf-a-'+key).input_value()==value for key,value in
                  [('upload_max_mb','40'),('upload_max_pages','20'),('max_mb','40'),('max_pages','20')]),'both groups start at 40 MiB and 20 pages')
        check(all(name in admin_card.locator('.pf-admin-browser-languages').inner_text() for name in ['Deutsch','Englisch']),'shows the bundled German and English browser models')
        server_languages=admin_card.locator('.pf-admin-server-languages').inner_text()
        check('OSD' not in server_languages,'OSD does not appear as a server language')
        if a.server:
            check(all(name in server_languages for name in ['Deutsch','Englisch']),'shows the installed server languages')
            check(admin_card.locator('.pf-admin-ocr-osd').count()==1,'OSD is labeled separately in tool details')
        else:
            check('Keine Sprachmodelle verfügbar' in server_languages,'unavailable server language data is explicit')
        server_option=admin_card.locator('option[value=server]')
        check(server_option.is_disabled()==(not a.server),'server upload option matches availability')
        central('none')
        if a.server:
            central('server')
            admin_card.locator('#pf-a-ocr').uncheck()
            check(server_option.is_disabled(),'switching server OCR off disables the upload option')
            check(admin_card.locator('#pf-a-ocr_import_mode').input_value()=='none','disabling selected server upload resets the selection')
            save_admin()
            check(api(adm,'GET','/config',admin=True)['data']['config']['ocr']=='0','server OCR switch is saved')
            admin_card.locator('#pf-a-ocr').check()
            check(server_option.is_enabled(),'enabling server OCR restores upload option')
        central('browser')
        invalid=api(page,'POST','/settings',{'ocrImportMode':'none'});check(invalid['status']==400,'user upload-mode override rejected')
        check(api(page,'POST','/config',{'ocr_import_mode':'none'},admin=True)['status']==403,'ordinary user cannot change the admin configuration')
        for invalid_mode in [True,{},'compare']:
            check(api(adm,'POST','/config',{'ocr_import_mode':invalid_mode},admin=True)['status']==400,'invalid central mode rejected')
        check(api(page,'GET','/settings')['data']['ocrImportMode']=='browser','invalid values cannot overwrite the central mode')
        admin_card.screenshot(animations='disabled',path=str(out/'admin-ocr-settings.png'))
        adm.set_viewport_size({'width':390,'height':900})
        check(admin_card.evaluate('(e)=>e.scrollWidth<=e.offsetWidth && e.getBoundingClientRect().right<=innerWidth'),'admin OCR card fits on a narrow screen')
        admin_card.screenshot(animations='disabled',path=str(out/'admin-ocr-settings-narrow.png'))
        adm.set_viewport_size({'width':1544,'height':1800})
        limits_panel=admin_card.locator('.pf-admin-ocr-limits')
        limits_panel.locator('summary').click()
        admin_card.screenshot(animations='disabled',path=str(out/'admin-ocr-limits.png'))
        limits_panel.locator('summary').click()
        check(api(page,'POST','/modules/browser_ocr',{'enabled':False})['status']==403,'per-account Browser OCR change is rejected')
        check(api(adm,'POST','/config',{'ocr_browser_language':'deu+eng','module_browser_ocr':'1'},admin=True)['status']==200,'administrator configures bilingual Browser OCR')
        open_settings(page)
        capability=api(page,'GET','/ocr/capabilities?flow=direct')['data']
        check(capability['browser']['language']=='deu+eng','direct upload and device check use central bilingual configuration')
        check(all(capability[engine]['maxBytes']==40*1024*1024 and capability[engine]['maxPages']==20 for engine in ['browser','server']),'both OCR engines report the live upload limits')
        saved_limits={key:config[key] for key in ['upload_max_mb','upload_max_pages','max_mb','max_pages']}
        original.update(saved_limits)
        check(api(adm,'POST','/config',{'upload_max_mb':'36','upload_max_pages':'18'},admin=True)['status']==200,'administrator changes only the upload limits')
        changed=api(page,'GET','/ocr/capabilities?flow=direct')['data']
        check(all(changed[engine]['maxBytes']==36*1024*1024 and changed[engine]['maxPages']==18 for engine in ['browser','server']),'both OCR engines receive their updated limits')
        background=api(adm,'GET','/config',admin=True)['data']['config']
        check(background['max_mb']=='40' and background['max_pages']=='20','changing upload limits preserves server inbox limits')
        stage_url=a.base+'/apps/paperflow/api/ocr/imports'
        stage_headers={'requesttoken':page.evaluate('OC.requestToken'),'OCS-APIRequest':'true'}
        fixture=Path(__file__).resolve().parents[1]/'fixtures/ocr'
        three_pages=(fixture/'mixed-sequence.pdf').read_bytes()
        def stage(name,pdf):
            return context.request.post(stage_url,headers=stage_headers,
                multipart={'flow':'direct','file':{'name':name,'mimeType':'application/pdf','buffer':pdf}})
        check(api(adm,'POST','/config',{'upload_max_mb':'1','upload_max_pages':'2'},admin=True)['status']==200,'administrator lowers upload limits for boundary tests')
        too_many=stage('three-pages.pdf',three_pages)
        check(too_many.status==400 and too_many.json()['error']=='too_many','staging enforces the configured page boundary')
        too_large=stage('large.pdf',(fixture/'digital.pdf').read_bytes()+b' '*(1024*1024))
        check(too_large.status==400 and too_large.json()['error']=='file','staging enforces the configured byte boundary')
        under_limit=stage('small.pdf',(fixture/'digital.pdf').read_bytes())
        check(under_limit.ok,'staging still accepts a document within both limits')
        session_id=under_limit.json()['id']
        check(api(page,'POST','/ocr/imports/'+session_id+'/cancel',{})['status']==200,'temporary staging check is cancelled')
        check(api(adm,'POST','/config',saved_limits,admin=True)['status']==200,'restores the original limits')
        model=context.request.get(a.base+'/apps/paperflow/ocr/data/osd.traineddata.gz')
        check(model.ok and model.body().startswith(b'\x1f\x8b'),'authenticated browser runner can load the bundled OSD model')
        card.locator('button').click()
        page.wait_for_selector('.pf-browser-status.pf-vc-verdict',timeout=120000)
        check(card.locator('.pf-browser-status.ok').count()==1,'browser probe passes with both workers')
        colour=page.locator('.pf-browser-status').evaluate('(e)=>({background:getComputedStyle(e).backgroundColor,colour:getComputedStyle(e).color})')
        check(colour['background'] not in ('rgba(0, 0, 0, 0)','transparent'),'successful actual bilingual OCR probe has a coloured success panel')
        check(page.evaluate("PF.browserOcr.status('deu+eng').state")=='ready','actual render/WASM/PDF device check succeeded')
        card.screenshot(animations='disabled',path=str(out/'browser-check-green.png'))
        # The same CSS verdict styles as Viewer check are used, not a second success palette.
        viewer=page.locator('.pf-viewercheck');viewer.locator('button').first.click();page.wait_for_selector('.pf-viewercheck .pf-vc-verdict.ok',timeout=15000)
        check(viewer.locator('.pf-vc-verdict').evaluate('(e)=>getComputedStyle(e).backgroundColor')==colour['background'],'browser and viewer success panels share the green colour')
        for width in [390,768,1544]:
            page.set_viewport_size({'width':width,'height':1000});page.wait_for_timeout(150)
            check(page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),'no horizontal page overflow at '+str(width))
        page.set_viewport_size({'width':1544,'height':1100});page.screenshot(animations='disabled',path=str(out/'scanning-settings.png'),full_page=True)
        page.goto(a.base+'/apps/paperflow/#inbox')
        page.wait_for_selector('.pf-sort-btn')
        upload=page.locator('#pf-main').get_by_role('button',name=page.evaluate("PF.t('upload')"),exact=True).first
        if a.server:
            # Upload to the Nextcloud inbox itself, the path also used by synced files.
            src=(Path(__file__).resolve().parents[1]/'fixtures/ocr/image.pdf').read_bytes()
            dav=a.base+'/remote.php/dav/files/'+quote(a.user)+'/'
            filename='background-original-check.pdf'
            headers={'requesttoken':page.evaluate('OC.requestToken'),'content-type':'application/pdf'}
            uploaded=context.request.put(dav+'Paperflow/Inbox/'+filename,data=src,headers=headers)
            check(uploaded.status==201,'synthetic scan uploaded directly to the inbox')
            processed=api(page,'POST','/process',{'limit':1})
            check(processed['status']==200,'background server OCR processing completed')
            deadline=time.monotonic()+30
            doc=None
            while time.monotonic()<deadline:
                docs=api(page,'GET','/docs?status=filed,review,error')['data']['docs']
                doc=next((d for d in docs if d['original']==filename),None)
                if doc: break
                time.sleep(0.5)
            check(doc and doc['status'] in ['filed','review'],'scan is present as a processed Paperflow document')
            sha=hashlib.sha256(src).hexdigest()
            backup=context.request.get(dav+'Paperflow%20Originals/server-ocr-'+str(doc['fileId'])+'-'+sha+'.pdf')
            check(backup.ok and backup.body()==src,'server OCR keeps a byte-exact original in Paperflow Originals')
            pdf=context.request.get(a.base+doc['viewUrl'])
            check(pdf.ok and pdf.body()!=src,'active PDF is the searchable result')
            extracted=subprocess.run(['pdftotext','-','-'],input=pdf.body(),check=True,capture_output=True).stdout
            check(b'IMAGEPARTMARKER' in extracted,'independent reader finds a text layer in the active PDF')
        rotated_name='orientation-proof.pdf'
        rotated_src=subprocess.run(['node','-e',
            "require('./tests/frontend/ocr-orientation-fixtures.js').scannedPdf([0,90,180,270]).then(p=>process.stdout.write(p))"],
            cwd=Path(__file__).resolve().parents[2],check=True,capture_output=True).stdout
        with page.expect_response(lambda r:r.request.method=='POST' and r.url.endswith('/accept'),timeout=120000) as accepted:
            with page.expect_file_chooser() as picker:upload.click()
            picker.value.set_files({'name':rotated_name,'mimeType':'application/pdf','buffer':rotated_src})
        check(accepted.value.ok,'normal upload accepts the Browser OCR result for rotated scans')
        receipt=accepted.value.json()
        session_id=accepted.value.url.split('/')[-2]
        dav=a.base+'/remote.php/dav/files/'+quote(a.user)+'/'
        original_pdf=context.request.get(dav+'Paperflow%20Originals/'+session_id+'-'+rotated_name)
        check(original_pdf.ok and original_pdf.body()==rotated_src,'Browser OCR preserves the rotated original byte for byte')
        deadline=time.monotonic()+40
        doc=None
        while time.monotonic()<deadline:
            docs=api(page,'GET','/docs?status=filed,review,error')['data']['docs']
            doc=next((d for d in docs if d['fileId']==receipt['fileId']),None)
            if doc: break
            time.sleep(0.5)
        check(doc and doc['status'] in ['filed','review'] and doc['fields']['ocrImport']['engine']=='tesseract.js',
              'rotated scan reaches Paperflow processing with Browser OCR provenance')
        result_pdf=context.request.get(a.base+doc['viewUrl'])
        check(result_pdf.ok,'download the processed PDF')
        text=subprocess.run(['pdftotext','-layout','-','-'],input=result_pdf.body(),check=True,capture_output=True).stdout
        page_texts=[b' '.join(content.split()) for content in text.split(b'\f') if content.strip()]
        check(len(page_texts)==4 and all(b'PAPERFLOW ORIENTATION 12345' in content for content in page_texts),
              'all four pages are present and independently searchable')
        geometry=subprocess.run(['pdfinfo','-f','1','-l','4','-'],input=result_pdf.body(),check=True,capture_output=True).stdout
        sizes=re.findall(rb'Page\s+\d+ size:\s+([0-9.]+) x ([0-9.]+) pts',geometry)
        check(len(sizes)==4 and all(float(h)>float(w) for w,h in sizes),'both sideways pages were physically reoriented')
        # The normal Inbox picker starts direct processing without an import dialog.
        page.route('**/apps/paperflow/api/ocr/imports', lambda route: route.abort())
        page.route('**/remote.php/dav/files/**', lambda route: route.abort() if route.request.method=='PUT' else route.continue_())
        with page.expect_request(lambda request: request.url.endswith('/api/ocr/imports') and request.method=='POST') as staged:
            with page.expect_file_chooser() as picker:upload.click()
            picker.value.set_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4\n%%EOF'})
        check('direct' in staged.value.post_data,'file selection immediately stages a direct upload')
        check(page.locator('.pf-import-modal').count()==0,'no upload dialog')
        check(not errors,'no JavaScript errors')
    finally:
        api(adm,'POST','/config',original,admin=True);admin_context.close();context.close();browser.close()
(out/'results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'server':a.server,'physicalDevice':'not tested'},indent=2)+'\n')
print('OK:',len(checks),'real-browser OCR settings checks; server=',a.server)
