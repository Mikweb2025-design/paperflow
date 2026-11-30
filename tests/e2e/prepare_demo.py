#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Puts a demo account into a realistic state for screenshots: two rules, one bill marked paid by hand, onboarding done."""
import argparse, base64, json, urllib.request
ap = argparse.ArgumentParser(); ap.add_argument('--base', required=True); ap.add_argument('--user', required=True); ap.add_argument('--password', required=True)
a = ap.parse_args()
A = 'Basic ' + base64.b64encode((a.user + ':' + a.password).encode()).decode()
def r(m, p, b=None):
    req = urllib.request.Request(a.base + '/apps/paperflow/api' + p, data=json.dumps(b).encode() if b is not None else None, method=m,
                                 headers={'Authorization': A, 'OCS-APIRequest': 'true', 'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req).read())
for d in r('GET', '/docs?correspondent=Brightwave%20Internet%20Ltd')['docs']:
    if d['date'] == '2026-10-20' and not d['dupOf'] and not d['paid']:
        r('PUT', '/doc/%d' % d['id'], {'paid': True})
r('POST', '/rules', {'name': 'Electricity', 'match': 'all', 'conditions': [{'field': 'correspondent', 'op': 'is', 'value': 'Stadtwerke Nordhafen GmbH'}], 'actions': [{'action': 'tag', 'value': 'Strom'}, {'action': 'autofile'}]})
r('POST', '/rules', {'name': 'Car', 'match': 'any', 'conditions': [{'field': 'text', 'op': 'contains', 'value': 'RC Auto'}, {'field': 'text', 'op': 'contains', 'value': 'Kfz'}], 'actions': [{'action': 'tag', 'value': 'Auto'}]})
r('POST', '/settings', {'onboarded': True})
print('prepared')
