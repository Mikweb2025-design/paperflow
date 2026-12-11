#!/usr/bin/env python3
"""Read-only localhost PWA contract checks. This is not a physical Android installation test."""
import requests,json,argparse
from urllib.parse import urlparse
p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=18088);a=p.parse_args()
base=f'http://127.0.0.1:{a.port}/apps/paperflow';r=requests.get(base+'/scan/manifest.webmanifest',timeout=20);r.raise_for_status();m=r.json();checks=[]
def check(value,label):
 assert value,label
 checks.append(label)
check(m['display']=='standalone','standalone app display')
check(m['start_url']==m['scope'],'scanner is app start and scope')
check(m['share_target']['action'].startswith(m['scope']+'/'),'share action inside scanner worker scope')
check(m['share_target']['method']=='POST' and m['share_target']['enctype']=='multipart/form-data','multipart file share target')
for icon in m['icons']:
 response=requests.get('http://127.0.0.1:'+str(a.port)+icon['src'],timeout=20);check(response.status_code==200 and response.content.startswith(b'\x89PNG'),'valid icon '+icon['sizes'])
r=requests.get(base+'/scan/sw.js',timeout=20);r.raise_for_status()
check(r.headers.get('Service-Worker-Allowed')==m['scope'],'worker may control scanner/share scope')
check(m['share_target']['action'] in r.text and "r.method === 'POST'" in r.text,'worker includes file-share handler')
check('pf-share' in r.text,'worker retains received files for authenticated inbox import')
print(json.dumps({'port':a.port,'passed':len(checks),'checks':checks,'androidInstallation':'not tested'},indent=2))
