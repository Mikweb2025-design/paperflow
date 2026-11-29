'use strict';
/* Frontend checks without a browser: string parity, every used key exists, script syntax, pure helpers. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', '..');
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const S = require(path.join(root, 'js/pf-i18n.js'));
const keys = Object.keys(S.en);
for (const l of ['de', 'it']) {
  ok(keys.every((k) => k in S[l]), l + ' misses keys: ' + keys.filter((k) => !(k in S[l])).join(','));
  ok(Object.keys(S[l]).every((k) => k in S.en), l + ' has extra keys: ' + Object.keys(S[l]).filter((k) => !(k in S.en)).join(','));
  for (const k of keys) { const a = (S.en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((S[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}
const js = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js'));
const used = new Set();
for (const f of js) {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  try { new vm.Script(src, { filename: f }); } catch (e) { ok(false, 'syntax ' + f + ': ' + e.message); }
  if (f !== 'pf-admin.js') { for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_]+)'/g)) { used.add(m[1]); } }
}
for (const k of used) { if (!k.endsWith('_')) { ok(k in S.en, 'missing string ' + k); } }
// dynamic keys
const PF = require(path.join(root, 'js/pf-core.js'));
for (const ty of PF.TYPES) { ok(('type_' + ty) in S.en && ('types_' + ty) in S.en, 'type label ' + ty); }
for (const k of ['payment', 'cancellation', 'end', 'warranty']) { ok(('kind_' + k) in S.en, 'kind ' + k); }
for (const k of ['type', 'correspondent', 'date', 'amount', 'iban', 'due', 'invoiceNo', 'tags']) { ok(('f_' + k) in S.en, 'field ' + k); }
for (const k of ['is', 'is_not', 'contains', 'not_contains', 'starts', 'gt', 'lt']) { ok(('op_' + k) in S.en, 'op ' + k); }
for (const k of ['tag', 'type', 'correspondent', 'folder', 'name', 'autofile', 'review']) { ok(('ra_' + k) in S.en, 'action ' + k); }
for (const k of ['correspondent', 'type', 'text', 'filename', 'amount', 'iban', 'title']) { ok(('rf_' + k) in S.en, 'rule field ' + k); }

// helpers
ok(PF.parseAmount('1.234,56') === 123456 && PF.parseAmount('1,234.56') === 123456 && PF.parseAmount('12') === 1200 && PF.parseAmount('12,5') === 1250 && PF.parseAmount('') === null && PF.parseAmount('-3,10') === -310, 'parseAmount');
ok(PF.amountInput(123456, 'de') === '1234,56' && PF.amountInput(5, 'en') === '0.05', 'amountInput');
ok(PF.days('2026-11-29', '2026-12-02') === 3 && PF.addDays('2026-12-31', 1) === '2027-01-01', 'date math');
ok(PF.urgency('2026-11-28', '2026-11-29') === 'overdue' && PF.urgency('2026-12-01', '2026-11-29') === 'urgent' && PF.urgency('2026-12-10', '2026-11-29') === 'soon' && PF.urgency('2027-02-01', '2026-11-29') === 'later', 'urgency');
ok(PF.ibanFormat('DE89370400440532013000') === 'DE89 3704 0044 0532 0130 00', 'iban format');
ok(PF.t('n_docs', { n: 4 }) === '4 documents', 't() params');
PF.lang = 'de';
const doc = { date: '2026-11-03', correspondent: 'Stadtwerke Nordhafen GmbH', type: 'invoice', amount: 8635, currency: 'EUR', original: 'IMG_20261103_scan.pdf', tags: ['Strom'] };
// same result as lib/Domain/Pattern.php (tests/Domain/FilingTest)
ok(PF.pattern('{date} {correspondent} {type} {amount}', doc, false) === '2026-11-03 Stadtwerke Nordhafen GmbH Rechnung 86,35 EUR.pdf', 'pattern name: ' + PF.pattern('{date} {correspondent} {type} {amount}', doc, false));
ok(PF.pattern('Paperflow/Archive/{year}/{type}', doc, true) === 'Paperflow/Archive/2026/Rechnungen', 'pattern folder');
ok(PF.pattern('{date} {amount}', { type: 'letter', correspondent: 'ACME', original: 'scan.pdf' }, false) === 'scan.pdf', 'empty pattern -> original');
ok(PF.esc('<a href="x">') === '&lt;a href=&quot;x&quot;&gt;', 'escape');
PF.lang = 'en';

const A = require(path.join(root, 'js/pf-admin.js'));
for (const l of ['de', 'it']) { ok(Object.keys(A.en).every((k) => k in A[l]) && Object.keys(A[l]).every((k) => k in A.en), 'admin strings ' + l); }

if (fs.existsSync(path.join(__dirname, 'extra.js'))) { require('./extra.js')(ok, root, PF, S); }
console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
