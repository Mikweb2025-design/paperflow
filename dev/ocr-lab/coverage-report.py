#!/usr/bin/env python3
"""Merge Xdebug line/basic-block/edge hits and V8 policy decision ranges. No source contents embedded."""
import json,pathlib,hashlib
def items(d):return enumerate(d) if isinstance(d,list) else d.items()
root=pathlib.Path(__file__).parent/'evidence'; merged={}
repo=pathlib.Path(__file__).resolve().parents[1]/'paperflow-browser-ocr'
if not repo.is_dir():repo=pathlib.Path(__file__).resolve().parents[2]
for p in (root/'coverage-php').glob('*.json'):
 sample=json.loads(p.read_text())
 # PHP encodes an empty filtered array as []; unrelated Nextcloud requests have no app hits.
 if sample==[]:continue
 if not isinstance(sample,dict):raise ValueError('Invalid coverage sample: '+str(p))
 for path,data in sample.items():
  path=path.split('/paperflow/')[-1]
  if path not in ['lib/Domain/OcrResult.php','lib/Service/OcrImports.php','lib/Service/OcrWorkspace.php','lib/Service/ServerOcr.php','lib/Controller/OcrImportsController.php','lib/BackgroundJob/OcrAttemptJob.php','lib/BackgroundJob/OcrCleanupJob.php']:continue
  if p.stat().st_mtime < (repo/path).stat().st_mtime:continue # Ignore coverage captured before this source revision.
  m=merged.setdefault(path,{'lines':{},'branches':{},'edges':{}})
  for line,hit in data.get('lines',{}).items():
   if hit!=-2:m['lines'][line]=max(m['lines'].get(line,-1),hit)
  for func,fd in (data.get('functions') or {}).items():
   for branch,bd in items(fd.get('branches') or {}):
    key=func+':'+str(branch);m['branches'][key]=max(m['branches'].get(key,0),bd['hit'])
    for i,edge in enumerate(bd.get('out',[])):
     key2=key+'>'+str(edge);m['edges'][key2]=max(m['edges'].get(key2,0),bd['out_hit'][i])
def metric(d):
 return {'hit':sum(v>0 for v in d.values()),'total':len(d),'percent':round(sum(v>0 for v in d.values())/len(d)*100,2) if d else None}
expected=['lib/Domain/OcrResult.php','lib/Service/OcrImports.php','lib/Service/OcrWorkspace.php','lib/Service/ServerOcr.php','lib/Controller/OcrImportsController.php','lib/BackgroundJob/OcrAttemptJob.php','lib/BackgroundJob/OcrCleanupJob.php']
report={'php':{p:{**{k:metric(v) for k,v in m.items()},'uncoveredLines':[int(k) for k,v in m['lines'].items() if v<=0]} for p,m in merged.items()},'unobservedFiles':[p for p in expected if p not in merged]}
ranges={}
for p in (root/'coverage-js').glob('*.json'):
 for script in json.loads(p.read_text())['result']:
  if script['url'].endswith('/js/pf-ocr-policy.js'):
   for fun in script['functions']:
    # Exclude only the environment-export wrapper. Include every pure decision function/callback.
    if fun['functionName'].startswith('P.') or (not fun['functionName'] and fun['ranges'][0]['startOffset']>400):
     for r in fun['ranges']:ranges[str(r['startOffset'])+':'+str(r['endOffset'])]=max(ranges.get(str(r['startOffset'])+':'+str(r['endOffset']),0),r['count'])
report['javascriptPolicyDecisionRanges']=metric(ranges)
report['sourceSha256']={p:hashlib.sha256((repo/p).read_bytes()).hexdigest() for p in merged}
(root/'coverage-summary.json').write_text(json.dumps(report,indent=2)+'\n')
lines=['# OCR orchestration coverage','', 'Merged real HTTP/cron acceptance and PHP unit coverage (Xdebug 3.5.0). PHP metrics count executable lines, basic blocks, and outgoing edges; they do not prove semantic correctness. V8 counts ranges in pure policy functions and their callbacks, excluding the environment export wrapper. Raw data is kept separately. Samples older than the current source file are excluded; source hashes are in coverage-summary.json. Dense lines can contain several conditions, so line coverage is not branch coverage. Exit/exception edges can remain unhit.','', '| File | Lines | Blocks | Edges |','|---|---:|---:|---:|']
for p,m in report['php'].items():lines.append('| '+p+' | '+' | '.join(str(m[k]['hit'])+'/'+str(m[k]['total'])+' ('+str(m[k]['percent'])+'%)' for k in ['lines','branches','edges'])+' |')
lines+=['', 'Pure JavaScript decision ranges: '+str(report['javascriptPolicyDecisionRanges']), '', 'Uncovered PHP lines (review targets; not hidden by a percentage gate):']
for p,m in report['php'].items():lines.append('- '+p+': '+(', '.join(map(str,sorted(m['uncoveredLines']))) or 'none'))
lines+=['', 'Files without instrumented execution in this run: '+(', '.join(report['unobservedFiles']) or 'none')]
(root/'COVERAGE.md').write_text('\n'.join(lines)+'\n');print('\n'.join(lines))
