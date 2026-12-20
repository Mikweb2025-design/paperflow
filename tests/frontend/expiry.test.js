'use strict';
/* node tests/frontend/expiry.test.js - pure helpers and strings of js/pf-expiry.js (the view is checked in the browser by tests/e2e/harness_check_new.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const EX = require(path.join(root, 'js/pf-expiry.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(EX.bucket(-1) === 'expired' && EX.bucket(0) === 'critical' && EX.bucket(30) === 'critical' && EX.bucket(31) === 'soon' && EX.bucket(90) === 'soon' && EX.bucket(91) === 'ok', 'status buckets match the server');
const r0 = EX.ring(0, 34), r1 = EX.ring(1, 34), rh = EX.ring(.5, 34);
ok(Math.abs(r0.off - r0.circ) < 1e-9 && Math.abs(r1.off) < 1e-9 && Math.abs(rh.off - rh.circ / 2) < 1e-9, 'ring offsets: empty, full, half');
ok(EX.ring(9, 34).off === 0 && EX.ring(-2, 34).off > 0, 'ring share is clamped');

ok(EX.icsDate('2027-01-05') === '20270105' && EX.icsDate('05.01.2027') === '' && EX.icsDate(null) === '', 'ics dates are YYYYMMDD only');
const ics = EX.icsFor({ id: 7, end: '2027-01-05' }, 'Identity document: Comune; piano, due', EX.icsStamp(new Date(Date.UTC(2026, 11, 20, 10, 30, 15))));
ok(ics.indexOf('BEGIN:VCALENDAR') === 0 && ics.indexOf('DTSTART;VALUE=DATE:20270105') > 0, 'ics carries the all-day date');
ok(ics.indexOf('DTSTAMP:20261220T103015Z') > 0, 'ics stamp is UTC');
ok(ics.indexOf('UID:paperflow-expiry-7-20270105@paperflow') > 0, 'ics uid is stable per document and date');
ok(ics.indexOf('SUMMARY:Identity document: Comune\\; piano\\, due') > 0, 'ics text is escaped');
ok((ics.match(/BEGIN:VALARM/g) || []).length === 2 && ics.indexOf('TRIGGER:-P30D') > 0 && ics.indexOf('TRIGGER:-P7D') > 0, 'two alarms: 30 and 7 days before');
ok(EX.icsFor({ id: 1, end: 'nope' }, 'x', new Date()) === '', 'no ics without a valid date');
ok(EX.icsStamp(new Date(Date.UTC(2027, 0, 2, 3, 4, 5))) === '20270102T030405Z', 'stamp pads every field');

const months = EX.months([
  { end: '2026-12-25', daysLeft: 5, superseded: false },
  { end: '2027-01-10', daysLeft: 21, superseded: false },
  { end: '2027-01-20', daysLeft: 31, superseded: false },
  { end: '2027-02-01', daysLeft: 43, superseded: true },
  { end: '2025-01-01', daysLeft: -100, superseded: false }
], '2026-12-20');
ok(months.length === 12 && months[0].key === '2026-12' && months[11].key === '2027-11', 'twelve months from the current month');
ok(months[0].count === 1 && months[0].urgent === 1 && months[1].count === 2 && months[1].urgent === 1, 'counts and urgent (<=30d) per month');
ok(months[2].count === 0, 'superseded items and past expiries are not counted in the months');
ok(EX.months([], 'nope').length === 0 && EX.months(null, '2026-12-20')[0].count === 0, 'empty input stays safe');

const sp = EX.split([{ superseded: false, id: 1 }, { superseded: true, id: 2 }, { superseded: false, id: 3 }]);
ok(sp.live.map((x) => x.id).join() === '1,3' && sp.old.map((x) => x.id).join() === '2', 'live and superseded are split in order');
ok(EX.split(null).live.length === 0 && EX.split(null).old.length === 0, 'empty input');

ok(EX.CATEGORIES.every((k2) => EX.ICONS[k2] && EX.STRINGS.en['ex_cat_' + k2] && EX.STRINGS.en['ex_renew_' + k2]), 'every category has an icon, a label and a renewal hint');
ok(['ex_title', 'ex_sub', 'ex_empty', 'ex_empty_text', 'ex_next', 'ex_until', 'ex_issued', 'ex_open_doc', 'ex_calendar', 'ex_note', 'ex_superseded', 'sub_expiry', 'nvd_expiry'].every((k) => EX.STRINGS.en[k]), 'core strings exist');
ok(/never renews/i.test(EX.STRINGS.en.ex_note) && /erneuert nichts/i.test(EX.STRINGS.de.ex_note) && /non rinnova nulla/i.test(EX.STRINGS.it.ex_note), 'the note says Paperflow renews nothing, in all languages');

// every string exists in all three languages with the same placeholders
const en = EX.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in EX.STRINGS[l]), l + ' misses keys');
  ok(Object.keys(EX.STRINGS[l]).every((k) => k in en), l + ' has extra keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((EX.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
