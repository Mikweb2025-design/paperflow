'use strict';
/* node tests/frontend/promises.test.js - pure helpers and strings of js/pf-promises.js (the view is checked in the browser). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const PM = require(path.join(root, 'js/pf-promises.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const p = (status, days, currency) => ({ status, days, date: '2026-12-20', deadline: '2027-01-09', currency: currency || 'EUR' });
ok(PM.progress(p('arrived', 3)) === 1 && PM.progress(p('got', 0)) === 1 && PM.progress(p('settled', 0)) === 1, 'arrived sits in the account');
ok(PM.progress(p('waiting', 0)) === 0.04 && Math.abs(PM.progress(p('waiting', 10)) - 0.41) < 1e-9 && PM.progress(p('overdue', 400)) === 0.82, 'position across the year end');
ok(PM.progress({ status: 'waiting', days: 1, date: '2026-01-01', deadline: '2026-01-01' }) === 0.82, 'no span');
const c = PM.coins([p('arrived'), p('overdue'), p('maybe'), p('waiting', 1, 'CHF')], 'EUR', 12);
ok(c.inside.length === 1 && c.outside.join() === 'overdue,check', 'coins per currency');
ok(PM.coins([], 'EUR', 12).inside.length === 0 && PM.coins(Array(30).fill(p('arrived')), 'EUR', 12).inside.length === 12, 'empty and capped');
ok(['overdue', 'maybe', 'unchecked', 'waiting', 'offset', 'arrived', 'got', 'settled'].every((s) => PM.GROUP[s] && S.en['pm_st_' + s] && S.en['pm_g_' + PM.GROUP[s]]), 'every status has words');

const keys = Object.keys(S.en).filter((k) => /^(pm_|sub_promises|nvd_promises)/.test(k));
for (const l of ['de', 'it']) {
  for (const k of keys) {
    ok(S[l][k], l + ' ' + k);
    ok(String(S.en[k].match(/\{[a-z]+\}/g) && S.en[k].match(/\{[a-z]+\}/g).sort()) === String(S[l][k] && S[l][k].match(/\{[a-z]+\}/g) && S[l][k].match(/\{[a-z]+\}/g).sort()), l + ' placeholders ' + k);
  }
}
console.log((failed ? 'FAILED' : 'OK') + ': promises ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
