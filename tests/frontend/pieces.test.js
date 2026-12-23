'use strict';
/* node tests/frontend/pieces.test.js - pure helpers and strings of js/pf-pieces.js (the view is checked in the browser). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const PC = require(path.join(root, 'js/pf-pieces.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const cell = (ym, state) => ({ ym, state, docs: [] });
const a = { id: 'a', muted: false, cells: [cell('2025-11', 'have'), cell('2025-12', 'missing'), cell('2026-01', 'have'), cell('2026-02', 'skipped'), cell('2026-03', 'late'), cell('2026-04', 'next')] };
const m = { id: 'm', muted: true, cells: [cell('2024-01', 'missing')] };
ok(PC.years([a]).join() === '2025,2026' && PC.years([]).length === 0, 'years, a next cell opens no year');
ok(PC.years([{ cells: [cell('2026-12', 'have'), cell('2027-01', 'next')] }]).join() === '2026', 'year end');
let t = PC.tally([a, m], '2026');
ok(t.have === 1 && t.holes === 1 && t.all === 2 && t.series === 1 && t.list[0].c.ym === '2026-03', 'tally ignores skipped, next and muted series');
ok(PC.tally([], '2026').all === 0 && PC.pickYear([]) === null, 'empty');
ok(PC.pickYear([a]) === '2026', 'newest year with a hole');
ok(PC.pickYear([{ muted: false, cells: [cell('2025-05', 'missing'), cell('2026-01', 'have')] }]) === '2025', 'last year when this one is complete');
const rows = PC.rows([a, m], '2026');
ok(rows.length === 1 && rows[0].months.length === 12 && rows[0].months[0].state === 'have' && rows[0].months[4] === null, 'rows');
ok(PC.rows([{ muted: false, cells: [cell('2027-01', 'next')] }], '2027').length === 0, 'a year with only the next one has no row');
ok(PC.piece(false, false) === 'M0 0H40V40H0Z' && PC.piece(true, true).indexOf('48 20') > 0 && PC.piece(true, false).indexOf('48') < 0, 'piece shapes');

const keys = Object.keys(S.en).filter((k) => /^(pc_|sub_pieces|nvd_pieces)/.test(k));
for (const l of ['de', 'it']) {
  for (const k of keys) {
    ok(S[l][k], l + ' ' + k);
    ok(String(S.en[k].match(/\{[a-z]+\}/g) && S.en[k].match(/\{[a-z]+\}/g).sort()) === String(S[l][k].match(/\{[a-z]+\}/g) && S[l][k].match(/\{[a-z]+\}/g).sort()), l + ' placeholders ' + k);
  }
}
console.log((failed ? 'FAILED' : 'OK') + ': pieces ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
