'use strict';
/* node tests/frontend/thread.test.js - pure helpers and strings of js/pf-thread.js (the view is checked in the browser). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const TH = require(path.join(root, 'js/pf-thread.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const knot = (o) => Object.assign({ docId: 1, date: '2026-10-01', role: 'letter', side: 'them', correspondent: 'A', amount: null, answered: null }, o);
const steps = TH.steps({ knots: [knot({ answered: '2026-10-01' }), knot({ docId: 2, date: '2026-12-01' })] });
ok(steps.map((s) => s.role).join() === 'letter,answered,letter' && steps[1].side === 'you', 'an answer on the same day follows its letter');
ok(TH.steps({ knots: [] }).length === 0 && TH.steps({}).length === 0, 'no knots');

ok(TH.pause(null, '2026-01-01') === null && TH.pause('2026-10-01', '2026-11-01') === null, 'short pauses are not named');
ok(TH.pause('2026-03-01', '2026-04-20').n === 50 && TH.pause('2025-12-01', '2026-04-01').k === 'th_later_m' && TH.pause('2025-12-01', '2026-04-01').n === 4, 'days, then months, over the year end and DST');

ok(TH.ball('you') === 'you' && TH.ball('them') === 'them' && TH.ball('done') === null && TH.ball('quiet') === null, 'the ball');
ok(TH.path([]) === '' && TH.path([{ x: 1, y: 2 }]) === 'M1 2' && TH.path([{ x: 0, y: 0 }, { x: 10, y: 100 }]) === 'M0 0 C0 50 10 50 10 100', 'path');

const sum = TH.summary({ kind: 'claim', ref: 'SF-1', sender: null, knots: [knot({ amount: 500 })] }, (k) => k, (d) => d, (c) => c + 'c');
ok(sum === 'th_kind_claim: SF-1\nth_unknown_sender\n2026-10-01  th_role_letter · A · 500c', 'summary: ' + sum);

for (const l of ['en', 'de', 'it']) {
  ok(S[l].sub_thread && S[l].nvd_thread, l + ' navigation strings');
  for (const k of ['claim', 'case', 'invoice', 'order', 'policy', 'contract', 'meter', 'customer', 'search']) { ok(S[l]['th_kind_' + k], l + ' kind ' + k); }
  for (const k of ['bill', 'reminder', 'credit', 'confirm', 'yours', 'payment', 'letter', 'answered']) { ok(S[l]['th_role_' + k], l + ' role ' + k); }
  for (const k of ['you', 'them', 'done', 'quiet']) { ok(S[l]['th_st_' + k], l + ' status ' + k); }
  ok(S[l].th_done_title && S[l].th_done_sub && S[l].th_quiet_title && S[l].th_quiet_sub, l + ' verdicts');
}
console.log((failed ? 'FAILED' : 'OK') + ': thread ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
