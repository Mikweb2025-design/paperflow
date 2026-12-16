'use strict';
/* node tests/frontend/income.test.js - the numbers of the income-against-spending page (js/pf-income.js). The picture is checked by tests/e2e/harness_check.py. */
const path = require('path');
const I = require(path.join(__dirname, '..', '..', 'js/pf-income.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const d = (type, who, date, amount, extra) => Object.assign({ id: Math.floor(Math.random() * 1e6), name: who + '.pdf', type, correspondent: who, date, amount, currency: 'EUR', tags: [] }, extra || {});
const TODAY = '2026-12-12';

// what counts
ok(I.kind(d('payslip', 'A', '2026-01-31', 100)) === 'in', 'a payslip is income');
ok(I.kind(d('invoice', 'A', '2026-01-31', 100)) === 'out' && I.kind(d('tax', 'A', '2026-01-31', 100)) === 'out', 'bills and tax are spending');
ok(I.kind(d('invoice', 'Me', '2026-01-31', 100, { tags: ['Einnahme'] })) === 'in', 'a tag makes any document income, whatever its type');
ok(I.kind(d('letter', 'Me', '2026-01-31', 100, { tags: ['#income'] })) === 'in', 'the tag works with a hash and in English');
ok(I.kind(d('bank', 'Bank', '2026-01-31', 100)) === null && I.kind(d('warranty', 'X', '2026-01-31', 100)) === null && I.kind(d('contract', 'X', '2026-01-31', 100)) === null, 'statements, warranties and contracts are neither');
ok(I.kind(d('invoice', 'A', '2026-01-31', 0)) === null && I.kind(d('invoice', 'A', '2026-01-31', null)) === null && I.kind(null) === null, 'no amount, no count');
global.PF = { custom: { c1: { spending: true }, c2: { baseType: 'invoice', spending: false }, c3: { baseType: 'payslip', spending: false }, c4: { baseType: 'payslip', spending: true } } };
ok(I.kind(d('c1', 'A', '2026-01-31', 100)) === 'out' && I.kind(d('c2', 'A', '2026-01-31', 100)) === null, 'custom spending flag is independent of the invoice base type');
ok(I.kind(d('c3', 'A', '2026-01-31', 100)) === 'in' && I.kind(d('c4', 'A', '2026-01-31', 100)) === 'out', 'the spending switch overrides the payslip base');
delete global.PF;

const docs = [
  d('payslip', 'Arbeitgeber', '2026-10-31', 300000), d('payslip', 'Arbeitgeber', '2026-11-30', 300000), d('payslip', 'Arbeitgeber', '2026-12-10', 300000),
  d('invoice', 'Stadtwerke', '2026-10-05', 80000), d('insurance', 'Allianz', '2026-11-01', 450000), d('receipt', 'Bauhaus', '2026-11-20', 20000), d('invoice', 'Telekom', '2026-12-03', 5000),
  d('invoice', 'Freelance GmbH', '2026-11-15', 120000, { tags: ['income'] }),
  d('invoice', 'Zukunft', '2027-02-01', 99999), // dated in the future: not part of the picture
  d('invoice', 'Alt', '2025-06-01', 70000), d('payslip', 'Arbeitgeber', '2025-06-30', 250000), // before the 6 month range
  d('invoice', 'Foreign', '2026-11-02', 1000, { currency: 'CHF' }), d('bank', 'Sparkasse', '2026-11-30', 999999)
];
const m = I.build(docs, { months: 24, today: TODAY });
ok(!m.empty && m.currency === 'EUR', 'the currency with most money wins');
ok(m.months[0].ym === '2025-06' && m.months[m.months.length - 1].ym === '2026-12', 'the range starts at the first month with data and ends with this month');
ok(m.months.length === 19 && m.months.map((x) => x.ym).join().indexOf('2027') < 0, 'no month in the future');
const by = (ym) => m.months.find((x) => x.ym === ym);
ok(by('2026-11').in === 300000 + 120000 && by('2026-11').out === 450000 + 20000, 'a month sums income (payslip + tagged) and spending');
ok(by('2026-11').net === 420000 - 470000 && by('2026-12').net === 300000 - 5000, 'net = income - spending');
ok(m.months.every((x, i) => x.cum === m.months.slice(0, i + 1).reduce((a, y) => a + y.net, 0)), 'the running total adds the nets');
ok(m.totals.in === 250000 + 900000 + 120000 && m.totals.out === 70000 + 80000 + 450000 + 20000 + 5000, 'totals add up (foreign currency, statements and the future excluded)');
ok(m.totals.net === m.totals.in - m.totals.out && m.months[m.months.length - 1].cum === m.totals.net, 'total net equals the last running total');
ok(Math.abs(m.rate - m.totals.net / m.totals.in) < 1e-9 && m.hasIncome, 'savings rate');
ok(m.best && m.worst && m.best.net >= m.worst.net, 'best and toughest month');
ok(m.deficit === m.months.filter((x) => x.net < 0).length && m.deficit >= 1, 'months in the red');
ok(m.pace && m.pace.year === m.pace.perMonth * 12, 'the pace is the last three months times twelve');
ok(m.prev === null, 'no period before the first month with data');
ok(m.inSources[0].label === 'Arbeitgeber' && m.inSources[0].value === 250000 + 900000 && m.inSources[1].label === 'Freelance GmbH', 'income sources, biggest first');
ok(m.outTypes[0].key === 'insurance' && m.outTypes.map((x) => x.key).indexOf('payslip') < 0, 'spending by type, income excluded (the tagged invoice is not spending)');
ok(m.outSenders.reduce((a, s) => a + s.value, 0) === m.totals.out, 'senders add up to the spending');

// ranges: 6 months trim to this window and know the six before
const r6 = I.build(docs, { months: 6, today: TODAY });
ok(r6.months.length === 3 && r6.months[0].ym === '2026-10', 'leading empty months are cut (Oct to Dec)');
ok(r6.totals.in === 300000 * 3 + 120000 && r6.totals.nMonths === 3, 'a shorter range keeps only its months');
ok(r6.prev === null, 'the period before is only given when it holds documents');
const r12 = I.build(docs, { months: 12, today: TODAY });
ok(r12.prev && r12.prev.in === 250000 && r12.prev.out === 70000, 'the 12 months before are compared (June 2025 falls in them)');
ok(I.delta(r12.totals.in, r12.prev.in) === Math.round((r12.totals.in - 250000) / 250000 * 100), 'delta in percent');
ok(I.delta(5, 0) === null && I.delta(5, null) === null, 'no delta without a base');
const all = I.build(docs, { months: 0, today: TODAY });
ok(all.months[0].ym === '2025-06' && all.prev === null, '"all" starts at the first month and has no period before');

// edge cases
ok(I.build([], { today: TODAY }).empty === true && I.build(null, { today: TODAY }).empty === true, 'no documents -> empty');
ok(I.build([d('bank', 'B', '2026-01-01', 100)], { today: TODAY }).empty === true, 'only things that are neither -> empty');
const only = I.build([d('invoice', 'A', '2026-12-01', 5000)], { months: 6, today: TODAY });
ok(!only.empty && !only.hasIncome && only.rate === null && only.totals.net === -5000 && only.pace === null && only.best === null, 'spending without income: no rate, no pace');
ok(I.fill(null) === 0 && I.fill(-0.4) === 0 && I.fill(0.37) === 0.37 && I.fill(1.8) === 1, 'the piggy bank is as full as the savings rate, between empty and full');
ok(I.clip('Stadtwerke Nordhafen GmbH', 12).length <= 12 && I.clip('Kurz', 12) === 'Kurz', 'clip cuts at a word edge');

// the breakdown of one month
const bd = I.breakdown(by('2026-11').items, 6);
ok(bd.inSources.length === 2 && bd.outTypes.length === 2 && bd.outSenders[0].label === 'Allianz', 'a month breaks down the same way');
const many = []; for (let i = 0; i < 10; i++) { many.push({ kind: 'out', type: 'invoice', correspondent: 'S' + i, amount: 100 + i }); }
const bm = I.breakdown(many, 3);
ok(bm.outSenders.length === 4 && bm.outSenders[3].other && bm.outSenders[3].n === 7 && bm.outSenders.reduce((a, s) => a + s.value, 0) === many.reduce((a, s) => a + s.amount, 0), 'the long tail becomes "others" without losing money');

// the strings
const keys = Object.keys(I.STRINGS.en);
for (const l of ['de', 'it']) { ok(keys.every((k) => k in I.STRINGS[l]) && Object.keys(I.STRINGS[l]).length === keys.length, l + ' has the same keys'); }

if (failed) { console.error(failed + ' of ' + checks + ' checks failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks');
