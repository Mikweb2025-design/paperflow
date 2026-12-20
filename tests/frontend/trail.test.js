'use strict';
/* node tests/frontend/trail.test.js - pure helpers and strings of js/pf-trail.js (the view is checked in the browser by tests/e2e/harness_check_new.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const TR = require(path.join(root, 'js/pf-trail.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const T = '2026-12-20';

ok(TR.ms('2026-12-20') > 0 && isNaN(TR.ms('20.12.2026')) && isNaN(TR.ms(null)), 'only ISO dates are read');
ok(TR.days('2026-12-01', '2026-12-20') === 19, 'days between dates');
ok(TR.key('  Stadtwerke   Nord ') === 'stadtwerke nord', 'sender key is trimmed, lowercased and collapsed');

const docs = [
  { correspondent: 'Telekom', date: '2019-03-01', type: 'invoice', amount: 3000, currency: 'EUR' },
  { correspondent: 'telekom ', date: '2026-11-01', type: 'invoice', amount: 4000, currency: 'EUR' },
  { correspondent: 'Telekom', date: '2022-05-05', type: 'contract', amount: null },
  { correspondent: 'Old Insurer', date: '2018-01-10', type: 'insurance', amount: 12000 },
  { correspondent: 'Old Insurer', date: '2020-02-10', type: 'insurance', amount: 12000 },
  { correspondent: 'Newcomer', date: '2026-03-03', type: 'letter' },
  { correspondent: '', date: '2026-03-03', type: 'letter' },
  { correspondent: 'Broken', date: 'nope', type: 'letter' },
  { correspondent: 'Future', date: '2030-01-01', type: 'letter' }
];
const B = TR.build(docs, T);
ok(B.lanes.length === 3, 'three senders (blank, broken and far-future documents are skipped): ' + B.lanes.length);
const tel = B.lanes.find(l => l.key === 'telekom');
ok(tel.count === 3 && tel.first === '2019-03-01' && tel.last === '2026-11-01' && tel.total === 7000, 'Telekom: documents merged across spelling');
ok(tel.main === 'invoice' && tel.active && !tel.ended, 'Telekom: dominant type and still active');
const old = B.lanes.find(l => l.key === 'old insurer');
ok(old.ended && !old.active && old.span === TR.days('2018-01-10', '2020-02-10'), 'Old Insurer: ended with its span');
ok(B.lanes[0].key === 'old insurer' && B.lanes[2].key === 'newcomer', 'lanes are ordered by first document');
ok(B.stats.senders === 3 && B.stats.active === 2 && B.stats.ended === 1, 'counts: ' + JSON.stringify([B.stats.senders, B.stats.active, B.stats.ended]));
ok(B.stats.longest.key === 'telekom', 'longest relationship ignores one-document senders');
ok(B.stats.fresh.length === 1 && B.stats.fresh[0].key === 'newcomer', 'new this year');
ok(B.stats.quiet.length === 1 && B.stats.quiet[0].key === 'old insurer', 'went quiet needs more than one document');
ok(B.min === '2018-01-10' && B.max === T, 'range runs from the first document to today');
ok(TR.build([], T).lanes.length === 0 && TR.build(null, T).stats.longest === null, 'empty archive is fine');

/* a sender exactly at the quiet limit stays active */
const edge = TR.build([{ correspondent: 'X', date: '2025-12-01', type: 'other' }, { correspondent: 'Y', date: '2025-11-01', type: 'other' }], T);
ok(edge.lanes.find(l => l.key === 'x').active, 'about 13 months: still active');
ok(edge.lanes.find(l => l.key === 'y').ended || TR.days('2025-11-01', T) <= TR.QUIET_DAYS, 'quiet limit is applied from the last document');

ok(TR.duration(10).k === 'tr_dur_d' && TR.duration(0).p.d === 1, 'under a month: days (at least 1)');
ok(TR.duration(95).k === 'tr_dur_m' && TR.duration(95).p.m === 3, 'months');
ok(TR.duration(365 * 2 + 30 * 3 + 20).k === 'tr_dur_ym', 'years and months');
ok(TR.duration(365 * 3 + 5).k === 'tr_dur_y' && TR.duration(365 * 3 + 5).p.y === 3, 'whole years');

ok(TR.windowStart('2018-01-10', T, 0) === '2018-01-10' && TR.windowStart('2018-01-10', T, 5) === '2021-12-20' && TR.windowStart('2025-06-01', T, 5) === '2025-06-01', 'window start never goes before the first document');
ok(TR.pos('2026-12-20', '2018-01-10', T) === 1 && TR.pos('2018-01-10', '2018-01-10', T) === 0 && TR.pos('2000-01-01', '2018-01-10', T) === 0, 'positions are clamped to 0..1');
ok(TR.pos('2022-01-01', T, T) === 0, 'an empty window does not divide by zero');

const cl = TR.clip(old, '2021-01-01', T);
ok(cl === null, 'a lane that ended before the window is hidden');
const cl2 = TR.clip(tel, '2022-01-01', T);
ok(cl2.cut === true && cl2.left === 0 && cl2.width === 1 - 0 || (cl2.cut && cl2.left === 0), 'a lane that started earlier is cut at the left edge');
ok(TR.clip(tel, '2018-01-01', T).cut === false, 'a lane inside the window is not cut');

const ticks = TR.ticks('2018-01-10', T);
ok(ticks.length >= 8 && ticks[0].year === 2019 && ticks[ticks.length - 1].year === 2026, 'one tick per year: ' + ticks.map(x => x.year).join());
ok(TR.ticks('1990-01-01', T).every(x => x.year % 5 === 0), 'long ranges tick every five years');
ok(TR.ticks('2026-03-01', T).every(x => x.month), 'a window under two years ticks in months');

const river = TR.river(B.lanes, '2026-09-01', T);
ok(river.length === 4 && river[0].ym === '2026-09' && river[3].ym === '2026-12', 'river has one bin per month');
ok(river.find(r => r.ym === '2026-11').n === 1 && river.find(r => r.ym === '2026-09').n === 0, 'river counts documents per month');
const rp = TR.riverPath(river, 1000, 64);
ok(/^M/.test(rp.line) && /Z$/.test(rp.area) && rp.max === 1, 'river path is a smooth curve and a closed area');
ok(TR.riverPath([], 10, 10).line === '', 'no river without months');

ok(B.lanes.slice().sort(TR.sorters.docs)[0].key === 'telekom', 'sort by documents');
ok(B.lanes.slice().sort(TR.sorters.span)[0].key === 'telekom', 'sort by span');
ok(B.lanes.slice().sort(TR.sorters.start)[0].key === 'old insurer', 'sort by first document');

const S = require(path.join(root, 'js/pf-i18n.js'));
const en = TR.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every(k => TR.STRINGS[l][k]), l + ' has every English string');
  ok(Object.keys(TR.STRINGS[l]).every(k => en[k]), l + ' has no stray strings');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((TR.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, l + ' keeps the placeholders of ' + k); }
}
ok(S.de.tr_title && S.it.sub_trail && S.en.nvd_trail, 'strings are merged into the translator');

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
