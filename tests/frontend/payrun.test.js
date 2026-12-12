'use strict';
/* node tests/frontend/payrun.test.js - pure helpers of js/pf-payrun.js (the view itself is checked in the browser by tests/e2e/harness_check.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const PR = require(path.join(root, 'js/pf-payrun.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(PR.maskIban('DE02 1203 0000 0000 2020 51') === 'DE02 … 2051', 'iban is masked to the first and last four');
ok(PR.maskIban('de89370400440532013000') === 'DE89 … 3000', 'lower case and no spaces');
ok(PR.maskIban('DE12') === 'DE12', 'short values stay');
ok(PR.groupIban('de89370400440532013000') === 'DE89 3704 0044 0532 0130 00', 'iban is grouped in fours');

const items = [
  { id: 1, amount: 1000, selected: true, flags: {} },
  { id: 2, amount: 250, selected: false, flags: { ibanChanged: true } },
  { id: 3, amount: 5, selected: true },
];
ok(JSON.stringify(PR.defaultTicks(items)) === '[1,3]', 'default ticks follow the server');
let t = PR.totals(items, new Set([1, 3]));
ok(t.n === 2 && t.cents === 1005 && t.risky.length === 0, 'sum of the ticked bills');
t = PR.totals(items, [1, 2]);
ok(t.n === 2 && t.cents === 1250 && t.risky.length === 1 && t.risky[0].id === 2, 'a ticked bill with a changed IBAN is reported as risky');
ok(PR.totals(items, {}).n === 0 && PR.totals(items, new Set()).cents === 0, 'nothing ticked');
ok(PR.totals(null, null).n === 0, 'no items');

ok(PR.payerErrors({ name: 'A', iban: 'DE89 3704 0044 0532 0130 00' }).length === 0, 'a plausible account passes');
ok(PR.payerErrors({ name: ' ', iban: 'x' }).join() === 'payer_name,payer_iban', 'name and iban are required');

// every pay run string exists in all three languages with the same placeholders
const en = PR.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in PR.STRINGS[l]), l + ' misses keys');
  ok(Object.keys(PR.STRINGS[l]).every((k) => k in en), l + ' has extra keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((PR.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
