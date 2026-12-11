#!/usr/bin/env python3
"""Real no-tools acceptance over CA-verified LAN HTTPS. Synthetic documents only; no secrets in output."""
from pathlib import Path
import hashlib,html,json,os,re,secrets,subprocess,time
import requests
root=Path(__file__).resolve().parent
cfg=json.loads((root/'.local/setup.json').read_text());base=cfg['scanner'].split('/apps/')[0]
env=dict(line.split('=',1) for line in (root/'.env').read_text().splitlines() if '=' in line)
uid='scanproof_'+secrets.token_hex(4)
runenv=os.environ.copy();runenv['OC_PASS']=env['PHONE_PASSWORD']
subprocess.check_output(['docker','--context','default','exec','-u','www-data','-e','OC_PASS','paperflow-phone-proof-nextcloud-1','php','occ','user:add','--password-from-env',uid],env=runenv,text=True)
for key,value in [('threshold','0'),('autofile','1'),('notify_review','0')]:
 subprocess.check_output(['docker','--context','default','exec','-u','www-data','paperflow-phone-proof-nextcloud-1','php','occ','user:setting',uid,'paperflow',key,value],text=True)
s=requests.Session();s.verify=str(root/'.local/root.crt');s.headers.update(Origin=base,Referer=base+'/login')
checks=[]
def check(value,label):
 assert value,label
 checks.append(label)
def api(method,path,**kwargs):return s.request(method,base+'/apps/paperflow'+path,timeout=60,**kwargs)
guest=requests.get(cfg['scanner'],headers={'Accept':'text/html'},verify=s.verify,timeout=20)
check(guest.status_code==200 and '/login' in guest.url and 'id="pf-scan"' not in guest.text,'anonymous browser must sign in before scanner access')
guest=requests.get(cfg['scanner'],headers={'Accept':'application/json'},verify=s.verify,timeout=20)
check(guest.status_code==401,'anonymous API receives no scanner data')
r=s.get(base+'/login',timeout=20);r.raise_for_status();token=html.unescape(re.search(r'data-requesttoken="([^"]+)"',r.text).group(1))
s.post(base+'/login',data={'user':uid,'password':env['PHONE_PASSWORD'],'requesttoken':token},timeout=30)
r=s.get(cfg['scanner'],timeout=20);r.raise_for_status()
check('id="pf-scan"' in r.text,'authenticated scanner over CA-verified LAN HTTPS')
token=html.unescape(re.search(r'data-requesttoken="([^"]+)"',r.text).group(1));s.headers.update(requesttoken=token)
check('data-browser-ocr="1"' in r.text,'browser OCR enabled on scanner')
check('pf-scan-ocr.js' in r.text and 'pf-import.js' in r.text,'shared OCR workflow loaded')
check('tesseract.min.js' not in r.text,'no heavy OCR bundle on scanner startup')
check("frame-src 'self'" in r.headers.get('Content-Security-Policy',''),'same-origin isolated OCR frame allowed')
check('camera=(self)' in r.headers.get('Permissions-Policy',''),'camera permitted for same origin')
for src in re.findall(r'<script[^>]+src="([^"]+)"',r.text):
 check(s.get(base+html.unescape(src),timeout=20).status_code==200,'scanner script '+src.split('/')[-1])
cap=api('GET','/api/ocr/capabilities?language=eng').json()
check(not cap['server']['pdf'] and not cap['server']['image'],'no server OCR pipeline available')
check(cap['browser']['available'],'browser alternative available')
# Verify absence in precisely the app execution context, not on the host.
code="foreach(['pdftotext','pdftoppm','tesseract','ocrmypdf','qpdf'] as $x){exec('command -v '.escapeshellarg($x),$out,$rc);if($rc===0){exit(1);}}"
subprocess.check_call(['docker','--context','default','exec','-u','www-data','paperflow-phone-proof-nextcloud-1','php','-r',code])
check(True,'tools absent as www-data in phone container')
for name in ['manifest.webmanifest','sw.js','icon-180.png']:
 check(api('GET','/scan/'+name).status_code==200,'PWA '+name)
inbox=api('GET','/api/inbox').json();check(inbox['phoneScanUrl']==cfg['scanner'],'configured QR destination reaches this scanner')
def count():
 data=api('GET','/api/inbox').json();return data['total']+len(data['pending'])
before=count();check(before==0,'fresh acceptance account has no potential duplicate');original=root/'.local/evidence/phone-capture.pdf';searchable=root/'.local/evidence/phone-searchable.pdf'
with original.open('rb') as f:r=api('POST','/api/ocr/imports',files={'file':('phone-capture.pdf',f)},data={'language':'eng'})
check(r.status_code==200,'stage captured PDF');stage=r.json();path='/api/ocr/imports/'+stage['id']
check(stage['inputSha256']==hashlib.sha256(original.read_bytes()).hexdigest(),'captured original hash matches')
check(count()==before,'original staged outside inbox')
with searchable.open('rb') as f:r=api('POST',path+'/browser',files={'file':('phone-capture.pdf',f)},data={'inputSha256':stage['inputSha256'],'durationMs':'1000','blankPages':'[]'})
check(r.status_code==200,'upload real browser-produced searchable PDF');state=r.json();key=state['latest'];candidate=state['attempts'][key]
check(candidate['status'] in ['succeeded','needs_review'],'server independently validates browser PDF')
check(len(candidate['pages'])==2,'two pages retained')
check(candidate['text'].count('IMAGEPARTMARKER')==2,'scan content once per page')
check(count()==before,'candidate not filed before confirmation')
check(api('POST',path+'/accept',json={'attempt':key,'confirmed':True,'reviewRequired':'yes'}).status_code==400,'reject nonboolean review flag')
# Enable automatic filing deliberately: scanner provenance must still force document review.
def setting(key,value):
 subprocess.check_output(['docker','--context','default','exec','-u','www-data','paperflow-phone-proof-nextcloud-1','php','occ','user:setting',uid,'paperflow',key,value],text=True)
setting('autofile','1')
try:
 r=api('POST',path+'/accept',json={'attempt':key,'confirmed':True,'reviewRequired':True});check(r.status_code==200,'accept reviewed scanner result');receipt=r.json()
 check(receipt['reviewRequired'],'receipt requires document review')
 again=api('POST',path+'/accept',json={'attempt':key,'confirmed':True,'reviewRequired':False})
 check(again.status_code==200 and again.json()==receipt,'retry cannot duplicate or remove persisted review requirement')
 check(count()==before+1,'exactly one inbox document after acceptance')
 dav=base+'/remote.php/dav/files/'+uid+'/Paperflow%20Originals/'+stage['id']+'-phone-capture.pdf'
 original_saved=s.get(dav,timeout=20);check(original_saved.content==original.read_bytes(),'captured original retained byte-identically')
 # Use the same authenticated processing endpoint as the inbox UI.
 processed=api('POST','/api/process',json={'limit':10});check(processed.status_code==200,'normal processor accepts scanner result')
 data=api('GET','/api/inbox').json()
 document=next((x for x in data['review'] if x.get('fileId')==receipt['fileId']),None)
 check(document is not None,'scanner stays in document review even with automatic filing enabled')
 check(document['type']=='invoice','recognized invoice fields reach classification')
 check(document.get('amount')==11900,'recognized invoice amount is 119.00 EUR')
 check(not document.get('dupOf') and not document.get('fields',{}).get('stack'),'review gate proven without duplicate or stack interference')
 detail=api('GET','/api/doc/'+str(document['id'])).json()
 check(detail['text'].count('IMAGEPARTMARKER')==2,'full text retained after ordinary processing')
 check(detail['invoiceNo']=='MIXED-42' and detail['date']=='2026-12-10','invoice number and date reach review')
 stored=api('GET','/api/doc/'+str(document['id'])+'/file')
 check(stored.status_code==200 and stored.content==searchable.read_bytes(),'saved searchable PDF is byte-identical to selected browser output')
finally:setting('autofile','0')
report={'testOwner':uid,'passed':len(checks),'checks':checks,'scanner':cfg['scanner'],'candidateStatus':candidate['status'],'physicalIPhone':'not tested','desktopUI':'not tested: desktop window backend unavailable'}
(root/'.local/http-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
