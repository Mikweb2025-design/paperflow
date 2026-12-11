#!/usr/bin/env python3
"""Summarize optional V8 scanner coverage without conflating ranges with branch correctness."""
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parents[2];local=Path(__file__).resolve().parent/'.local'
source=root/'js/pf-scan-ocr.js';ranges={}
for f in (local/'coverage-js').glob('*.json'):
 for script in json.loads(f.read_text())['result']:
  if script['url'].endswith('/js/pf-scan-ocr.js'):
   for function in script['functions']:
    for r in function['ranges']:
     key=(r['startOffset'],r['endOffset']);ranges[key]=max(ranges.get(key,0),r['count'])
if not ranges:raise SystemExit('Run NODE_V8_COVERAGE=dev/phone-lab/.local/coverage-js node tests/frontend/scan-ocr.test.js first')
report={'metric':'V8 executable source ranges, including UMD environment exports; not branch/quality percentage','file':'js/pf-scan-ocr.js','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'hit':sum(v>0 for v in ranges.values()),'total':len(ranges),'uncoveredRanges':[list(k) for k,v in ranges.items() if not v]}
(local/'coverage-summary.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
