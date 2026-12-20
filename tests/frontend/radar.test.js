'use strict';
/* node tests/frontend/radar.test.js - the numbers of the deadline radar (js/pf-radar.js). The picture is checked by tests/e2e/harness_check.py. */
const path = require('path');
const R = require(path.join(__dirname, '..', '..', 'js/pf-radar.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const TODAY = '2026-12-12';

ok(R.daysUntil('2026-12-12', TODAY) === 0 && R.daysUntil('2026-12-13', TODAY) === 1 && R.daysUntil('2026-12-05', TODAY) === -7, 'days until');
ok(R.daysUntil('2027-01-01', '2026-12-31') === 1 && R.daysUntil('2026-03-01', '2026-02-28') === 1, 'days across month and year edges');
ok(R.daysUntil('', TODAY) === null && R.daysUntil('soon', TODAY) === null && R.daysUntil('2026-12-12', null) === null, 'bad dates give null');

ok(R.radius(0) === 0.16 && Math.abs(R.radius(180) - 1) < 1e-9 && R.radius(999) === R.radius(180), 'today is at the edge of the core, 180 days and beyond at the rim');
ok(R.radius(7) < R.radius(30) && R.radius(30) < R.radius(90) && R.radius(90) < R.radius(180), 'later is further out');
ok(R.radius(-1) < R.radius(0) && R.radius(-60) < R.radius(0) && R.radius(-1) < R.radius(-60), 'overdue lives in the core, older ones a little further out');
ok(R.radius(-500) === R.radius(-60), 'very old overdue is capped');
ok(R.bucket(-1) === 'overdue' && R.bucket(0) === 'week' && R.bucket(7) === 'week' && R.bucket(8) === 'month' && R.bucket(30) === 'month' && R.bucket(31) === 'later', 'buckets');

const list = [
  { id: 3, date: '2026-12-15', kind: 'payment', correspondent: 'Allianz', amount: 125000, currency: 'EUR' },
  { id: 1, date: '2026-12-05', kind: 'payment', correspondent: 'Stadtwerke', amount: 8635, currency: 'EUR' },
  { id: 2, date: '2026-12-12', kind: 'payment', correspondent: 'Telekom', amount: 4999, currency: 'EUR' },
  { id: 4, date: '2026-12-31', kind: 'cancellation', correspondent: 'Gym', amount: null },
  { id: 5, date: '2027-05-01', kind: 'warranty', correspondent: 'Bosch', amount: null },
  { id: 6, date: '2026-12-20', kind: 'payment', correspondent: 'Swiss', amount: 20000, currency: 'CHF' },
  { id: 9, date: 'garbage', kind: 'payment', correspondent: 'Bad' }
];
const b = R.build(list, TODAY);
ok(b.length === 6, 'a deadline without a valid date is dropped');
ok(b.map((x) => x.id).join() === '1,2,3,6,4,5', 'sorted by date: ' + b.map((x) => x.id).join());
ok(b[0].bucket === 'overdue' && b[1].bucket === 'week' && b[2].bucket === 'week' && b[4].bucket === 'month' && b[5].bucket === 'later', 'blips carry their bucket');
ok(b.every((x) => Math.abs(Math.hypot(x.x, x.y) - x.r) < 1e-9 && x.r <= 1.0001 && x.r > 0), 'position matches radius and stays on the radar');
const closest = b.reduce((m, x, i) => { for (let j = i + 1; j < b.length; j++) { m = Math.min(m, Math.hypot(x.x - b[j].x, x.y - b[j].y)); } return m; }, 9);
ok(closest > 0.1, 'blips do not stack (closest pair ' + closest.toFixed(3) + ')');
ok(b.find((x) => x.id === 3).size > b.find((x) => x.id === 1).size && b.find((x) => x.id === 4).size === 6, 'bigger amounts make bigger blips, no amount is the base size');
ok(JSON.stringify(R.build(list, TODAY).map((x) => [x.x, x.y])) === JSON.stringify(b.map((x) => [x.x, x.y])), 'the layout is deterministic');
ok(R.build(null, TODAY).length === 0 && R.build([], TODAY).length === 0, 'empty input');
ok(list[0].days === undefined, 'the input is not modified');

const s = R.summary(b);
ok(s.overdue === 1 && s.week === 2 && s.month === 2 && s.total === 6, 'summary counts');
ok(s.amount === 8635 + 4999 + 125000 && s.currency === 'EUR', 'money within 30 days in the commonest currency: ' + s.amount + ' ' + s.currency);
ok(R.summary([]).total === 0 && R.summary([]).amount === 0, 'empty summary');

const ex = R.fromExpiries([
  { id: 101, end: '2027-01-05', category: 'identity', title: 'Comune di Example', correspondent: 'Comune di Example', type: 'letter', amount: null, superseded: false },
  { id: 105, end: '2026-05-12', category: 'identity', title: 'Comune di Example', superseded: true },
  { id: 106, category: 'vehicle', title: 'ACI' }
]);
ok(ex.length === 1 && ex[0].kind === 'expiry' && ex[0].date === '2027-01-05' && ex[0].correspondent === 'Comune di Example' && ex[0].amount === 0, 'expiries become deadlines; superseded and dateless items stay out');
ok(R.fromExpiries(null).length === 0 && R.fromExpiries([]).length === 0, 'empty expiries');
const merged = R.build(list.concat(ex), TODAY);
ok(merged.some((x) => x.id === 101 && x.kind === 'expiry') && merged.length === 7, 'an expiry blip lands on the radar next to the deadlines');

const en = R.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in R.STRINGS[l]) && Object.keys(R.STRINGS[l]).every((k) => k in en), l + ' has the same keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), c = ((R.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === c, 'placeholders differ for ' + k + ' in ' + l); }
}
if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: radar ' + checks + ' checks, 0 failed');
