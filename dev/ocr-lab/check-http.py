#!/usr/bin/env python3
"""Disposable localhost acceptance. Never prints cookies, credentials, or user documents."""
import argparse,html,re,json,os,time,pathlib,subprocess
import requests
parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=18088);parser.add_argument('--quick',action='store_true');args=parser.parse_args()
base=f'http://127.0.0.1:{args.port}';fixture=pathlib.Path(__file__).resolve().parents[2]/'tests/fixtures/ocr'
password=os.environ['PAPERFLOW_TEST_PASSWORD']
checks=[]
def check(value,label):
 assert value,label
 checks.append(label)
def login(uid):
 s=requests.Session();s.headers.update({'Origin':base,'Referer':base+'/login'})
 r=s.get(base+'/login',timeout=20);token=html.unescape(re.search(r'data-requesttoken="([^"]+)"',r.text).group(1))
 s.post(base+'/login',data={'user':uid,'password':password,'requesttoken':token},timeout=20)
 r=s.get(base+'/apps/paperflow/',timeout=20);check('pf-root' in r.text,'login '+uid)
 token=html.unescape(re.search(r'data-requesttoken="([^"]+)"',r.text).group(1));s.headers.update({'requesttoken':token,'X-Requested-With':'XMLHttpRequest'});return s
def api(s,method,path,**kwargs):return s.request(method,base+'/apps/paperflow'+path,timeout=30,**kwargs)
def create(s,name):
 with open(fixture/name,'rb') as f:r=api(s,'POST','/api/ocr/imports',files={'file':(name,f)},data={'language':'eng'})
 assert r.status_code==200,(r.status_code,r.text[:200]);return r.json()
a=login('ocralice');b=login('ocrbob')
cap=api(a,'GET','/api/ocr/capabilities?language=eng');check(cap.status_code==200,'capability endpoint');print(json.dumps(cap.json(),indent=2))
if args.quick:raise SystemExit(0)
check(cap.json()['server']['pdf']==(args.port in [18088,18089]),'server pipeline capability matches instance')
check(cap.json()['browser']['available'],'browser remains available')
inbox=api(a,'GET','/api/inbox').json();baseline=inbox['total']+len(inbox['pending'])
session=create(a,'mixed-page.pdf');id=session['id'];path='/api/ocr/imports/'+id
check(session['before']['pageResults'][0]['needsOcr'],'mixed page needs OCR despite digital text')
check(api(b,'GET',path).status_code==404,'owner isolation')
check(api(a,'POST',path+'/server',json={'force':'yes'}).status_code==400,'reject nonboolean force')
check(api(a,'GET','/api/ocr/capabilities?language=remote').status_code==400,'reject unsupported language')
check(api(a,'POST',path+'/server',json={'uid':'ocrbob'}).status_code==400,'reject owner injection')
token=a.headers.pop('requesttoken');check(api(a,'POST',path+'/server',json={'force':False}).status_code in (403,412),'CSRF enforced');a.headers['requesttoken']=token
check(api(a,'POST',path+'/accept',json={'attempt':'0000000000000000','confirmed':True}).status_code==404,'reject absent candidate')
if args.port==18087:
 check(api(a,'POST',path+'/server',json={'force':False}).status_code==409,'missing server returns unavailable')
 check(api(a,'POST',path+'/cancel',json={}).json()['status']=='cancelled','cancel no-tool session')
else:
 for name in ['mixed-page.pdf','page-number-scan.pdf','mixed-sequence.pdf','blank.pdf','rotated.pdf','image.png','hidden-ocr.pdf','hidden-partial.pdf']:
  if name!='mixed-page.pdf':session=create(a,name);id=session['id'];path='/api/ocr/imports/'+id
  r=api(a,'POST',path+'/server',json={'force':False});check(r.status_code==200,'queue '+name);key=r.json()['latest']
  # Real cron in the second container executes the job. No HTTP request executes OCR synchronously.
  until=time.monotonic()+180
  while True:
   data=api(a,'GET',path).json();candidate=data['attempts'][key]
   if candidate['status'] not in ['queued','running']:break
   assert time.monotonic()<until,'job timeout '+name
   time.sleep(1)
  print(name,candidate['status'],candidate.get('warnings'),candidate.get('error'))
  check(candidate['status'] in ['succeeded','needs_review'],'valid result '+name)
  check(candidate['inputSha256']==session['inputSha256'],'same original '+name)
  if name!='blank.pdf':check('IMAGEPARTMARKER' in candidate['text'],'scan marker '+name)
  if name=='mixed-page.pdf':check('DIGITALANCHOR' in candidate['text'],'existing digital anchor kept in result');check('12345' in candidate['text'],'existing number preserved')
  if name.startswith('hidden-'):check(candidate['status']=='needs_review','hidden coverage requires explicit review '+name)
  if name=='mixed-sequence.pdf':check(len(candidate['pages'])==3,'all pages accounted');check(candidate['targets']==[2],'only scanned page targeted')
  inbox=api(a,'GET','/api/inbox').json();before=inbox['total']+len(inbox['pending']);check(before==baseline,'candidate not filed prematurely')
  check(api(b,'GET',path+'/candidate/'+key).status_code==404,'candidate owner isolation')
  pdf=api(a,'GET',path+'/candidate/'+key);check(pdf.status_code==200 and pdf.content.startswith(b'%PDF'),'PDF candidate '+name)
  evidence=pathlib.Path(__file__).parent/'evidence/server';evidence.mkdir(parents=True,exist_ok=True);(evidence/(name+'.pdf')).write_bytes(pdf.content)
  if name=='mixed-page.pdf':
   receipt=api(a,'POST',path+'/accept',json={'attempt':key,'confirmed':True});check(receipt.status_code==200,'accept selected result')
   same=api(a,'POST',path+'/accept',json={'attempt':key,'confirmed':True});check(same.status_code==200 and same.json()==receipt.json(),'idempotent acceptance')
   check(api(a,'POST',path+'/accept',json={'attempt':'0000000000000000','confirmed':True}).status_code==409,'cannot select another result after acceptance')
   original=requests.get(base+'/remote.php/dav/files/ocralice/Paperflow%20Originals/'+id+'-mixed-page.pdf',auth=('ocralice',password),timeout=20);check(original.status_code==200,'original retained separately');check(original.content==(fixture/'mixed-page.pdf').read_bytes(),'original byte identity')
  else:
   check(api(a,'POST',path+'/cancel',json={}).json()['status']=='cancelled','cancel completed candidate')
  # The first result is imported; subsequent candidates must not create additional documents.
  if name=='mixed-page.pdf':
   baseline+=1
  # Rewrite total check for the following iterations through the expected baseline below.

# Cross-source comparison and fault coverage use real browser-WASM-produced PDFs.
admin_session=login('proofadmin')
def configure(values):
 r=api(admin_session,'POST','/admin/config',json=values);assert r.status_code==200,(r.status_code,r.text);return r.json()
def wait_for(path,key):
 until=time.monotonic()+180
 while True:
  r=api(a,'GET',path);assert r.status_code==200,r.text
  state=r.json();c=state['attempts'][key]
  if c['status'] not in ['queued','running']:return c
  assert time.monotonic()<until,'job timeout'
  time.sleep(1)
def fault(id,action):
 container='paperflow-browser-ocr-proof-nextcloud-1' if args.port==18087 else ('paperflow-server-ocr-proof-coverage-1' if args.port==18089 else 'paperflow-server-ocr-proof-nextcloud-1')
 if args.port==18087:
  code=pathlib.Path(__file__).with_name('faults.php').read_text().replace('<?php','',1)
  command=['docker','--context','default','exec','-u','www-data',container,'php','-r',code,'ocralice',id,action]
 else:command=['docker','--context','default','exec','-u','www-data',container,'php','/proof/faults.php','ocralice',id,action]
 return subprocess.check_output(command,text=True).strip()
def browser_upload(session,hash=None,filename='mixed-page.pdf.pdf'):
 with open(pathlib.Path(__file__).parent/'evidence/browser'/filename,'rb') as f:
  return api(a,'POST','/api/ocr/imports/'+session['id']+'/browser',files={'file':('result.pdf',f)},data={'inputSha256':hash or session['inputSha256'],'blankPages':'[]','durationMs':'123'})
# A browser failure is durable, bounded, and owner-isolated; server fallback remains possible.
session=create(a,'image.pdf');path='/api/ocr/imports/'+session['id']
check(api(b,'POST',path+'/browser-failure',json={'error':'worker_failed'}).status_code==404,'owner isolation for browser failures')
check(api(a,'POST',path+'/browser-failure',json={'error':'private arbitrary message'}).status_code==400,'reject arbitrary browser error payload')
failed=api(a,'POST',path+'/browser-failure',json={'error':'worker_failed'});check(failed.status_code==200,'browser failure persisted')
check(api(a,'GET',path).json()['attempts'][failed.json()['latest']]['status']=='failed','browser failure survives polling')
if args.port!=18087:
 queued=api(a,'POST',path+'/server',json={'force':False}).json();candidate=wait_for(path,queued['latest'])
 check(candidate['status']=='succeeded','server available after failed browser attempt')
 check(api(a,'POST',path+'/accept',json={'attempt':candidate['id'],'confirmed':False}).status_code==409,'fallback after browser failure requires confirmation')
 check(api(a,'POST',path+'/accept',json={'attempt':candidate['id'],'confirmed':True}).status_code==200,'confirmed server fallback accepted')
else:api(a,'POST',path+'/cancel',json={})

session=create(a,'mixed-page.pdf');path='/api/ocr/imports/'+session['id']
check(browser_upload(session,'0'*64).status_code==400,'reject browser original-hash mismatch')
check(browser_upload(session,filename='mixed-sequence.pdf.pdf').status_code==400,'reject browser page-count mismatch')
check(api(a,'POST','/api/modules/browser_ocr',json={'enabled':False}).status_code==403,'owner cannot disable centrally managed browser OCR')
check(api(a,'GET','/api/ocr/capabilities').json()['browser']['available'],'browser capability remains available')
r=browser_upload(session);check(r.status_code==200,'save actual browser-WASM PDF candidate');data=r.json();browser_key=data['latest'];browser=data['attempts'][browser_key]
check('IMAGEPARTMARKER' in browser['text'] and 'DIGITALANCHOR' in browser['text'],'browser mixed-page text independently read on server')
check(not browser['autoAccept'],'browser always requires confirmation')
check(api(a,'POST',path+'/accept',json={'attempt':browser_key,'confirmed':False}).status_code==409,'browser cannot auto-accept')
check(api(b,'POST',path+'/accept',json={'attempt':browser_key,'confirmed':True}).status_code==404,'owner cannot accept another user candidate')
check(api(a,'POST',path+'/accept',json={'attempt':browser_key,'confirmed':'yes'}).status_code==400,'reject nonboolean confirmation')
if args.port!=18087:
 queued=api(a,'POST',path+'/server',json={'force':False}).json();server=wait_for(path,queued['latest'])
 check(server['status']=='succeeded','server comparison candidate completed')
 check(server['inputSha256']==browser['inputSha256'],'both sources use same immutable original')
 check(server['fields']['amount']==browser['fields']['amount']==11900,'both candidates expose amount for comparison')
 check(server['fields']['invoiceNo']==browser['fields']['invoiceNo']=='MIXED-42','both candidates expose invoice number')
 check(api(a,'POST',path+'/accept',json={'attempt':server['id'],'confirmed':False}).status_code==409,'comparison prevents automatic acceptance')
 # Keep server-side comparison candidate for review but choose browser as the single accepted result.
receipt=api(a,'POST',path+'/accept',json={'attempt':browser_key,'confirmed':True});check(receipt.status_code==200,'choose browser result')
check(api(a,'POST',path+'/accept',json={'attempt':browser_key,'confirmed':True}).json()==receipt.json(),'browser acceptance idempotent')
processed=json.loads(fault(session['id'],'process-'+str(receipt.json()['fileId'])))
check(processed['engine']=='tesseract.js','classification preserves selected browser engine without re-OCR')
check(processed['scan'] and processed['digital'] and processed['amount']==11900,'selected browser result reaches full classification')
check(processed['assessment']['accepted'] and processed['ocrImport']['outputSha256']==processed['sha256'],'selected candidate remains byte-identical through processing')
raw=json.loads(fault(session['id'],'raw'))
check(raw['digital'],'normal mixed PDF extraction preserves digital text')
check(raw['scan']==(args.port!=18087),'normal mixed PDF path uses available server OCR only')
if args.port==18087:check(raw['status']=='review' and raw['assessment']['status']=='needs_review','unprocessed scan regions force background review')
if args.port!=18087:
 session=create(a,'mixed-sequence.pdf');path='/api/ocr/imports/'+session['id']
 try:
  configure({'path_ocrmypdf':'/missing-local-test-ocrmypdf'})
  queued=api(a,'POST',path+'/server',json={'force':False}).json();fallback=wait_for(path,queued['latest'])
  check(fallback['status']=='succeeded' and fallback['engine']=='tesseract','real Tesseract/qpdf PDF fallback')
  check(fallback['targets']==[2] and len(fallback['pages'])==3,'fallback preserves order and untargeted pages')
 finally:configure({'path_ocrmypdf':''})
 api(a,'POST',path+'/cancel',json={})
 session=create(a,'image.pdf');path='/api/ocr/imports/'+session['id']
 try:
  configure({'path_pdftoppm':'/bin/false'})
  queued=api(a,'POST',path+'/server',json={'force':False});check(queued.status_code==200,'queue faulted server attempt')
  failed=wait_for(path,queued.json()['latest']);check(failed['status']=='failed','tool failure preserved as failed attempt')
  check(api(a,'POST',path+'/accept',json={'attempt':failed['id'],'confirmed':True}).status_code==409,'failed attempt cannot be accepted')
 finally:configure({'path_pdftoppm':''})
 queued=api(a,'POST',path+'/server',json={'force':False}).json();good=wait_for(path,queued['latest']);check(good['status']=='succeeded','retry succeeds after tool restoration')
 check(len(api(a,'GET',path).json()['attempts'])==2,'failed and successful attempts retained together')
 try:
  configure({'ocr':'0'})
  check(not api(a,'GET','/api/ocr/capabilities').json()['server']['pdf'],'server admin disable reflected')
  check(api(a,'POST',path+'/accept',json={'attempt':good['id'],'confirmed':True}).status_code==409,'admin disable enforced at acceptance')
 finally:configure({'ocr':'1'})
 api(a,'POST',path+'/cancel',json={})
 try:
  configure({'path_tesseract':'/bin/false'})
  cap=api(a,'GET','/api/ocr/capabilities?language=eng').json()
  check(not cap['server']['image'] and cap['browser']['available'],'failed language probe disables server but keeps browser')
 finally:configure({'path_tesseract':''})
 session=create(a,'image.pdf');path='/api/ocr/imports/'+session['id']
 queued=api(a,'POST',path+'/server',json={'force':False});check(queued.status_code==200,'queued cancellation setup')
 check(api(a,'POST',path+'/cancel',json={}).json()['status']=='cancelled','queued/running job cancellation recorded')
 check(api(a,'POST',path+'/server',json={'force':False}).status_code==409,'cancelled import cannot start fallback')
 check(api(a,'GET',path).json()['status']=='cancelled','cancellation remains terminal')
session=create(a,'image.pdf');path='/api/ocr/imports/'+session['id'];fault(session['id'],'stale')
check(api(a,'GET',path).json()['attempts']['1111111111111111']['error']=='worker_lost','stale worker becomes explicit failure')
api(a,'POST',path+'/cancel',json={})
session=create(a,'image.pdf');path='/api/ocr/imports/'+session['id'];fault(session['id'],'expire')
check(api(a,'GET',path).status_code==404,'expired import inaccessible')
check(api(a,'POST',path+'/server',json={'force':False}).status_code==404,'expired import cannot run')
fault(session['id'],'cleanup');check(fault(session['id'],'exists')=='no','expired original and candidates removed')

session=create(a,'image.pdf');fault(session['id'],'pending');fault(session['id'],'expire');fault(session['id'],'cleanup')
check(fault(session['id'],'pending-exists')=='no','interrupted pending commit cleaned on expiry')

print(json.dumps({'passed':len(checks),'checks':checks},indent=2))
