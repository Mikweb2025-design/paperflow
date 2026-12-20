'use strict';
/* node tests/frontend/tempo.test.js - pure helpers and strings of js/pf-tempo.js (the view is checked in the browser harness). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const TM = require(path.join(root, 'js/pf-tempo.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const T = '2026-12-20';
const D = (day, h) => Date.parse(day + 'T' + String(h || 0).padStart(2, '0') + ':00:00Z') / 1000;

ok(TM.median([]) === null && TM.median([5, 1, 3]) === 3 && TM.median([4, 1, 3, 2]) === 2.5, 'median');
ok(TM.months(T).length === 12 && TM.months(T)[0] === '2026-01' && TM.months(T)[11] === '2026-12', 'twelve months ending at today');
ok(TM.isoOf(D('2026-03-04')) === '2026-03-04', 'unix seconds to ISO date');

const docs = [
  /* filed after 2 days in March */
  { id: 1, correspondent: 'Telekom', status: 'filed', createdAt: D('2026-03-10'), filedAt: D('2026-03-12') },
  /* filed after 10 days in December */
  { id: 2, correspondent: 'Telekom', status: 'filed', createdAt: D('2026-12-01'), filedAt: D('2026-12-11') },
  /* filed after 6 days in December */
  { id: 3, correspondent: 'Stadtwerke', status: 'filed', createdAt: D('2026-12-02'), filedAt: D('2026-12-08') },
  /* filed same day */
  { id: 4, correspondent: 'Stadtwerke', status: 'filed', createdAt: D('2026-11-05'), filedAt: D('2026-11-05', 6) },
  /* broken timestamps are ignored */
  { id: 5, correspondent: 'Broken', status: 'filed', createdAt: 0, filedAt: D('2026-12-01') },
  { id: 6, correspondent: 'Broken', status: 'filed', createdAt: D('2026-12-10'), filedAt: D('2026-12-01') },
  /* still waiting to review: 9 days and 2 days */
  { id: 7, correspondent: 'Allianz', status: 'review', createdAt: D('2026-12-11'), filedAt: null },
  { id: 8, correspondent: '', name: 'Scan.pdf', status: 'review', createdAt: D('2026-12-18'), filedAt: null },
  /* filed older than the 12-month chart range counts in the overall median only */
  { id: 9, correspondent: 'Old', status: 'filed', createdAt: D('2025-01-01'), filedAt: D('2025-01-21') }
];
const B = TM.build(docs, T);
ok(B.filedCount === 5, 'five valid filed documents: ' + B.filedCount);
ok(B.openCount === 2, 'two waiting documents: ' + B.openCount);
ok(Math.abs(B.stats.median - 6) < 0.01, 'overall median is 6 days (2, 6, 10, 20, 0.25): ' + B.stats.median);
ok(Math.abs(B.stats.thisMonth - 8) < 0.01 && B.stats.thisMonthCount === 2, 'December median is 8 days from two documents');
ok(B.stats.oldest && B.stats.oldest.id === 7 && Math.round(B.stats.oldest.waiting) === 9, 'oldest waiting is Allianz from 11 December');
ok(B.months.length === 12 && B.months[2].month === '2026-03' && Math.round(B.months[2].median) === 2 && B.months[2].count === 1, 'March median 2 days');
ok(B.months[9].median === null && B.months[10].count === 1 && B.months[11].count === 2, 'empty month is null, November one, December two');
ok(B.senders.length === 2 && B.senders[0].name === 'Telekom' && Math.round(B.senders[0].median) === 6, 'slowest sender first: ' + JSON.stringify(B.senders));
ok(B.senders[1].name === 'Stadtwerke' && Math.round(B.senders[1].median) === 3, 'second slowest sender');
ok(B.open[0].id === 7 && B.open[1].id === 8 && B.open[1].name === 'Scan.pdf', 'waiting list ordered oldest first');
ok(TM.build([], T).filedCount === 0 && TM.build(null, T).stats.median === null, 'empty archive is fine');
for (const l of ['de', 'it']) {
  ok(Object.keys(S.en).filter((k) => k.startsWith('tm_')).every((k) => k in S[l] && S[l][k].trim()), l + ' has every tempo string');
}
ok(S.de.sub_tempo === 'Tempo' && S.it.tm_title === 'Tempo' && S.en.nvd_tempo.length > 10, 'strings are merged into the translator');
console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
