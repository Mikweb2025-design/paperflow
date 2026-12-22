'use strict';
/* node tests/frontend/changes.test.js - pure helpers and strings of js/pf-changes.js (the view is checked in the browser). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const CH = require(path.join(root, 'js/pf-changes.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

/* tone: only money the reader pays is judged */
ok(CH.tone({ kind: 'amount', main: true, delta: 5 }, 'invoice') === 'up' && CH.tone({ kind: 'amount', main: true, delta: -5 }, 'invoice') === 'down', 'a higher bill is up, a lower one down');
ok(CH.tone({ kind: 'amount', main: true, delta: 5 }, 'payslip') === 'down' && CH.tone({ kind: 'amount', main: true, delta: 5 }, 'bank') === 'flat', 'more salary is good, a balance is neutral');
ok(CH.tone({ kind: 'amount', delta: 5 }, 'insurance') === 'flat', 'a higher sum insured is just a change');
ok(CH.tone({ kind: 'iban', level: 'warn' }) === 'bad' && CH.tone({ kind: 'iban', level: 'known' }) === 'flat' && CH.tone({ kind: 'notice', delta: 9 }) === 'flat', 'account and notice');

ok(CH.heroFacts([{ rolled: true }, { a: 1 }, { a: 2 }], 1).length === 1 && CH.heroFacts([{ rolled: true }]).length === 0 && CH.heroFacts(null).length === 0, 'hero facts leave out dates that moved on');

/* geometry */
ok(CH.ribbon(0, 10, 20, 100, 50, 30) === 'M0 10C50 10 50 50 100 50L100 80C50 80 50 30 0 30Z', 'ribbon: ' + CH.ribbon(0, 10, 20, 100, 50, 30));
ok(!/NaN/.test(CH.bracket(10, 5, 200, 14, 4)) && CH.bracket(10, 5, 200, 14, 4).endsWith('Z'), 'bracket');
const sp = CH.spread([10, 12, 100], 30);
ok(sp[1] - sp[0] >= 29.4 && sp[2] === 100 && Math.abs(sp[0] + sp[1] - 22) < 0.01, 'pills keep their distance: ' + sp);
ok(CH.spread([], 30).length === 0 && CH.spread([5], 30)[0] === 5 && CH.spread([7, 7], 10)[1] > 7, 'none, one, tie');

/* folding */
const same = ['=', '', 'a\nb\nc\nd\ne\nf\n'];
const f = CH.fold([['~', 'x ', 'y '], same, ['+', '', 'z']], 4);
ok(f.length === 5 && f[1].b === 'a\n' && f[2].op === 'fold' && f[2].n === 4 && f[2].b === 'b\nc\nd\ne\n' && f[3].b === 'f\n', 'long unchanged passage folds and keeps one line on each side');
ok(CH.fold([['=', '', 'a\nb'], ['-', 'x', '']], 4).length === 2, 'short passage stays');
ok(CH.fold([same], 4).length === 1 && CH.fold([], 4).length === 0, 'only unchanged text');

/* sums */
const y = CH.yearSum([{ doc: { type: 'insurance' }, yearly: { cents: 3000, cur: 'EUR' } }, { doc: { type: 'invoice' }, yearly: { cents: -1000, cur: 'EUR' } }, { doc: { type: 'payslip' }, yearly: { cents: 9999, cur: 'EUR' } }, { doc: { type: 'invoice' }, yearly: null }, { doc: { type: 'invoice', currency: 'CHF' }, yearly: { cents: 500 } }]);
ok(y.n === 3 && y.sums[0].cur === 'EUR' && y.sums[0].cents === 2000 && y.sums[1].cur === 'CHF', 'per currency, without salary: ' + JSON.stringify(y));
ok(CH.yearSum([]).sums.length === 0, 'nothing known');

ok(CH.mark('Beitrag 412,80 EUR im Jahr', '412,80 EUR').join('|') === 'Beitrag |412,80 EUR| im Jahr' && CH.mark('abc', 'x')[0] === 'abc' && CH.mark('abc', '')[1] === '', 'value inside its sentence');

for (const l of ['en', 'de', 'it']) {
  ok(S[l].sub_changes && S[l].nvd_changes, l + ' navigation strings');
  for (const p of Object.keys(CH.PER_YEAR)) { ok(S[l]['ch_p_' + p], l + ' period ' + p); }
  for (const k of ['amount', 'rate', 'percent', 'date', 'period', 'notice', 'term', 'renew', 'iban']) { ok(S[l]['ch_kind_' + k], l + ' kind ' + k); }
}
console.log((failed ? 'FAILED' : 'OK') + ': changes ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
