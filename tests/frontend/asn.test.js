'use strict';
/* node tests/frontend/asn.test.js - pure helpers and strings of js/pf-asn.js (the UI is checked by tests/e2e/harness_check.py). */
const path = require('path');
const A = require(path.join(__dirname, '..', '..', 'js/pf-asn.js'));
const NAV = require(path.join(__dirname, '..', '..', 'js/pf-nav.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(A.pad(42) === '000042' && A.pad(1234567) === '1234567', 'numbers are padded to six digits');
ok(A.parse('42') === 42 && A.parse(' ASN 000042 ') === 42 && A.parse('#7') === 7, 'parse accepts 42, ASN 42, #7');
for (const bad of ['', 'abc', '0', '-1', '4.5', '12x', '2000000001', null, undefined]) { ok(A.parse(bad) === null, 'parse rejects ' + bad); }
ok(A.searchText({ asn: 42 }) === 'ASN 42 000042' && A.searchText({}) === '' && A.searchText(null) === '', 'palette search text');
ok(A.labelQuery({ from: '120', count: 24, skip: 3, layout: 'l65', guides: true }) === 'from=120&count=24&skip=3&layout=l65&guides=1', 'label query');
ok(A.labelQuery({ from: 'x', count: 9999, skip: -4, layout: 'weird' }) === 'from=0&count=480&skip=0&layout=l24', 'label query is clamped');

// the link a QR label holds must resolve to the document page
const r = NAV.resolveHash('#asn/42');
ok(r.page === 'asn' && r.arg === 42 && r.canonical === 'asn/42', 'hash #asn/42 resolves');
ok(NAV.resolveHash('#asn/abc').page === 'inbox', 'a broken asn link falls back to the inbox');

const en = A.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in A.STRINGS[l]) && Object.keys(A.STRINGS[l]).every((k) => k in en), l + ' has the same keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((A.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}
if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: asn ' + checks + ' checks, 0 failed');
