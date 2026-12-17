'use strict';
/* node tests/frontend/autopilot.test.js - pure helpers and strings of js/pf-autopilot.js (the buttons are checked in the browser by tests/e2e/harness_check.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const AP = require(path.join(root, 'js/pf-autopilot.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' got ' + JSON.stringify(a));

same(AP.parseTask('Pay the invoice|2026-12-31'), { label: 'Pay the invoice', due: '2026-12-31' }, 'task with a date');
same(AP.parseTask(' Check meter '), { label: 'Check meter', due: '' }, 'task without a date');
same(AP.parseTask('x|31.12.2026'), { label: 'x', due: '' }, 'a date that is not ISO is dropped');
same(AP.parseTask(null), { label: '', due: '' }, 'empty value');
ok(AP.joinTask('Pay ', '2026-12-31') === 'Pay|2026-12-31' && AP.joinTask('Pay', '') === 'Pay' && AP.joinTask('', '2026-12-31') === '' && AP.joinTask('Pay', 'soon') === 'Pay', 'label and date are joined for the rule');
ok(AP.joinTask(AP.parseTask('A|2027-01-02').label, AP.parseTask('A|2027-01-02').due) === 'A|2027-01-02', 'parse and join round-trip');

ok(AP.taskWithoutCase([{ action: 'task', value: 'x' }]) === true, 'a task alone is flagged');
ok(AP.taskWithoutCase([{ action: 'task', value: 'x' }, { action: 'case', value: '3' }]) === false, 'a task with a case is fine');
ok(AP.taskWithoutCase([{ action: 'task', value: '  ' }]) === false && AP.taskWithoutCase([]) === false && AP.taskWithoutCase(null) === false, 'empty task or no actions');
ok(AP.taskWithoutCase([{ action: 'task', value: 'x' }, { action: 'case', value: '' }]) === true, 'an unchosen case does not count');

same(AP.outcome({ processed: 0 }), { kind: 'none', params: {} }, 'nothing done');
same(AP.outcome(null), { kind: 'none', params: {} }, 'no answer');
same(AP.outcome({ processed: 5, filed: 3, cases: 2, tasks: 1, skipped: 4, logId: 77 }), { kind: 'done', params: { n: 5, f: 3, c: 2, t: 1 }, skipped: 4, logId: 77 }, 'a run');
ok(AP.outcome({ processed: 1 }).logId === null && AP.outcome({ processed: 1 }).params.f === 0, 'missing counters are zero');

const en = AP.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in AP.STRINGS[l]), l + ' misses keys');
  ok(Object.keys(AP.STRINGS[l]).every((k) => k in en), l + ' has extra keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((AP.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
