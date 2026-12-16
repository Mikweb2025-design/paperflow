'use strict';
/* node tests/frontend/flow.test.js - the numbers and the layout of the money flow (js/pf-flow.js). The picture is checked by tests/e2e/harness_check.py. */
const path = require('path');
const F = require(path.join(__dirname, '..', '..', 'js/pf-flow.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const d = (type, who, date, amount, currency) => ({ type, correspondent: who, date, amount, currency: currency || 'EUR' });

const docs = [
  d('invoice', 'Stadtwerke', '2026-01-10', 8000), d('invoice', 'Stadtwerke', '2026-02-10', 8000), d('insurance', 'Allianz', '2026-03-01', 125000), d('tax', 'Finanzamt', '2026-04-01', 40000),
  d('medical', 'Dr. Weber', '2026-05-01', 18020), d('receipt', 'Bauhaus', '2026-06-01', 5990), d('invoice', 'Telekom', '2026-07-01', 4999),
  d('payslip', 'Arbeitgeber', '2026-01-31', 300000), d('bank', 'Sparkasse', '2026-01-31', 99999), d('warranty', 'Bosch', '2026-02-02', 50000), // not spending
  d('invoice', 'Stadtwerke', '2025-01-10', 70000), d('invoice', 'Alt', '2025-03-10', 30000),
  d('invoice', 'Foreign', '2026-08-01', 1000, 'CHF'), d('invoice', 'NoAmount', '2026-08-02', null), d('invoice', 'Zero', '2026-08-03', 0), d('invoice', 'BadDate', 'soon', 500)
];
docs.push(Object.assign(d('invoice', 'Eigene Rechnung', '2026-03-03', 77700), { tags: ['Einnahme'] })); // money that came in: not spent
const m = F.build(docs, { year: 2026, top: 8 });
ok(m.year === 2026 && m.years.join() === '2026,2025', 'years, newest first');
ok(m.currency === 'EUR', 'the currency with most money wins');
ok(m.total === 8000 + 8000 + 125000 + 40000 + 18020 + 5990 + 4999, 'total counts only spending of the year and currency');
ok(m.count === 7, 'document count');
ok(m.sources[0].label === 'Allianz' && m.sources[1].label === 'Finanzamt', 'senders sorted by amount');
ok(m.sources.find((s) => s.label === 'Stadtwerke').value === 16000 && m.sources.find((s) => s.label === 'Stadtwerke').count === 2, 'a sender sums its documents');
ok(m.targets.map((x) => x.key).join() === 'insurance,tax,invoice,medical,receipt', 'categories sorted by amount, payslips and warranties excluded');
global.PF = { customList: [{ key: 'c1', spending: true }, { key: 'c2', baseType: 'invoice', spending: false }, { key: 'c3', baseType: 'payslip', spending: true }] };
const customFlow = F.build([d('c1', 'Bauhaus', '2026-06-02', 900), d('c2', 'Bauhaus', '2026-06-03', 800)]);
ok(customFlow.total === 900 && customFlow.targets[0].key === 'c1', 'spending flag controls totals and keeps the custom type label');
ok(F.build([d('c3', 'Employer', '2026-06-03', 800)]).total === 800, 'explicit spending takes precedence over the payslip base');
delete global.PF;
ok(m.links.reduce((a, l) => a + l.value, 0) === m.total, 'links add up to the total');
ok(m.sources.reduce((a, s) => a + s.value, 0) === m.total && m.targets.reduce((a, s) => a + s.value, 0) === m.total, 'both columns add up to the total');
ok(m.prevTotal === 100000 && F.delta(m) === Math.round((m.total - 100000) / 100000 * 100), 'previous year and the change in percent');
ok(F.build(docs, { year: 1999 }).year === 2026, 'an unknown year falls back to the newest');
ok(F.build(docs, { year: 2025 }).prevTotal === null, 'no previous year, no change');
ok(F.delta(F.build(docs, { year: 2025 })) === null, 'delta is null without a previous year');

// many senders: top N + "others"
const many = []; for (let i = 1; i <= 15; i++) { many.push(d('invoice', 'S' + i, '2026-01-' + String(i).padStart(2, '0'), i * 1000)); }
const mm = F.build(many, { year: 2026, top: 5 });
ok(mm.sources.length === 6 && mm.sources[5].other && mm.sources[5].n === 10, 'senders beyond the top five collapse into one "others" node');
ok(mm.sources[5].value === many.slice(0, 10).reduce((a, x) => a + x.amount, 0), 'the others node sums the smallest senders');
ok(mm.links.reduce((a, l) => a + l.value, 0) === mm.total, 'links still add up with an others node');
ok(F.build(many.slice(0, 6), { year: 2026, top: 5 }).sources.every((s) => !s.other), 'one sender over the limit is not worth an "others" node');
ok(F.build([], {}).year === null && F.build(null, {}).total === 0, 'no documents, no year, no crash');
ok(F.build([d('invoice', '', '2026-01-01', 100)], {}).sources[0].label === '', 'an empty sender name stays empty (the UI says "unknown")');

// layout
const lay = F.layout(m, { width: 900, height: 420, left: 210, right: 160 });
const within = (n) => n.y >= -0.001 && n.y + n.h <= 420.001;
ok(lay.left.every(within) && lay.right.every(within), 'every node fits the height');
const noOverlap = (col) => col.every((n, i) => i === 0 || n.y >= col[i - 1].y + col[i - 1].h - 0.001);
ok(noOverlap(lay.left) && noOverlap(lay.right), 'nodes do not overlap');
ok(lay.left.every((n, i) => Math.abs(n.h - m.sources[i].value * lay.k) < 0.001), 'node height is proportional to the amount');
// the ribbons of a node exactly fill it
const fill = (side, idx, key) => lay.links.filter((l) => l[key] === idx).reduce((a, l) => a + l.w, 0);
ok(lay.left.every((n, i) => Math.abs(fill('l', i, 's') - n.h) < 0.01), 'ribbons fill every sender exactly');
ok(lay.right.every((n, i) => Math.abs(fill('r', i, 't') - n.h) < 0.01), 'ribbons fill every category exactly');
ok(lay.links.every((l) => /^M[\d.]+,[\d.]+ C/.test(l.d) && l.x1 > l.x0), 'ribbons run left to right');
ok(lay.links.every((l) => l.y0 > 0 && l.y0 < 420 && l.y1 > 0 && l.y1 < 420), 'ribbons stay inside the picture');
const left = lay.left[0], right = lay.right[0];
ok(left.x < right.x && right.x + lay.nodeW <= 900 - 160 + lay.nodeW, 'columns are on the two sides');
ok(lay.links.length === m.links.length, 'one ribbon per link');
const tiny = F.layout(F.build([d('invoice', 'Big', '2026-01-01', 1000000), d('receipt', 'Tiny', '2026-01-02', 1)], {}), { height: 300 });
ok(tiny.links.every((l) => l.w >= 1) && tiny.left.every((n) => n.h >= 1), 'a tiny amount is still drawn one pixel thick');
const emptyLay = F.layout(F.build([], {}), {});
ok(emptyLay.links.length === 0 && emptyLay.k === 0, 'empty layout');

// clip
ok(F.clip('Stadtwerke Nordhafen GmbH', 40) === 'Stadtwerke Nordhafen GmbH', 'short names stay');
ok(F.clip('Stadtwerke Nordhafen Energie und Wasser GmbH', 28).endsWith('…') && F.clip('Stadtwerke Nordhafen Energie und Wasser GmbH', 28).length <= 28, 'long names are cut with an ellipsis');
ok(F.clip('', 5) === '' && F.clip(null, 5) === '', 'empty names');

// strings
const en = F.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in F.STRINGS[l]) && Object.keys(F.STRINGS[l]).every((k) => k in en), l + ' has the same keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((F.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}
if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: flow ' + checks + ' checks, 0 failed');
