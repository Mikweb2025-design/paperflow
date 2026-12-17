'use strict';
/* node tests/frontend/cases.test.js - the numbers and rules of the Cases page (js/pf-cases.js). The pictures are checked by tests/e2e/harness_check.py. */
const path = require('path');
const C = require(path.join(__dirname, '..', '..', 'js/pf-cases.js'));
const S = require(path.join(__dirname, '..', '..', 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

// progress ring
ok(C.pct(0, 0) === 0 && C.pct(5, 9) === 56 && C.pct(9, 9) === 100 && C.pct(12, 9) === 100 && C.pct(-1, 9) === 0 && C.pct('x', 'y') === 0, 'percentages are bounded');
const r = C.ring(5, 9, 40);
ok(Math.abs(r.circ - 251.33) < 0.05 && r.pct === 56 && Math.abs(r.dash - 251.33 * 5 / 9) < 0.5, 'ring dash');
ok(C.ring(0, 0, 10).dash === 0 && C.ring(3, 3, 10).dash === C.ring(3, 3, 10).circ, 'empty and full ring');
ok(C.complete({ done: 9, total: 9 }) && !C.complete({ done: 0, total: 0 }) && !C.complete({ done: 4, total: 9 }) && !C.complete(null), 'complete');

// slots
ok(C.slotState({ kind: 'document', docId: 4 }) === 'filled' && C.slotState({ kind: 'document', docId: null, done: false }) === 'missing' && C.slotState({ kind: 'document', docId: null, done: true }) === 'skipped', 'document slot states');
ok(C.slotState({ kind: 'task', done: true }) === 'taskdone' && C.slotState({ kind: 'task', done: false }) === 'task' && C.slotState(null) === 'missing', 'task states');
ok(C.isOpenItem({ kind: 'task', done: false }) && C.isOpenItem({ kind: 'document', docId: null, done: false }) && !C.isOpenItem({ kind: 'document', docId: 3 }), 'open items');

// due dates
ok(C.dueState('2026-12-10', '2026-12-12').urgency === 'overdue' && C.dueState('2026-12-14', '2026-12-12').urgency === 'urgent' && C.dueState('2026-12-20', '2026-12-12').urgency === 'soon' && C.dueState('2027-03-01', '2026-12-12').urgency === 'later', 'urgency');
ok(C.dueState('nope', '2026-12-12') === null && C.days('2027-01-01', '2026-12-31') === 1, 'bad dates, year edge');

// sorting and counting
const list = [{ id: 1, status: 'done', updated: 900 }, { id: 2, status: 'open', updated: 100 }, { id: 3, status: 'open', updated: 500 }, { id: 4, status: 'open', updated: 500 }];
ok(C.sort(list).map((x) => x.id).join() === '4,3,2,1', 'open cases first, newest first, ties by id');
ok(list[0].id === 1, 'sort does not change the input');
ok(JSON.stringify(C.counts(list)) === '{"open":3,"done":1}', 'counts');

// the proposals line
ok(JSON.stringify(C.foundLine({ found: 3, filled: 2, total: 9 })) === '{"n":5,"found":3,"total":9}', 'found 5 of 9');
ok(C.confKey('high') === 'cs_conf_high' && C.confKey('medium') === 'cs_conf_medium' && C.confKey('whatever') === 'cs_conf_low', 'confidence keys');

// timeline with the today marker
const tl = [{ date: '2026-11-01', kind: 'system' }, { date: '2026-12-01', kind: 'doc' }, { date: '2026-12-20', kind: 'deadline' }, { date: null, kind: 'note' }];
let w = C.withToday(tl, '2026-12-12');
ok(w.map((e) => e.kind).join() === 'system,doc,today,deadline,note', 'marker between past and future');
w = C.withToday(tl.slice(0, 2), '2026-12-12');
ok(w[w.length - 1].kind === 'today', 'marker at the end when everything is in the past');
w = C.withToday([], '2026-12-12');
ok(w.length === 1 && w[0].kind === 'today', 'marker on an empty timeline');
w = C.withToday([{ date: '2026-12-12', kind: 'doc' }, { date: '2027-01-01', kind: 'doc' }], '2026-12-12');
ok(w.map((e) => e.kind).join() === 'doc,today,doc', 'today itself counts as the past');

// input cleaning (the server validates again)
ok(C.cleanTitle('  a \n\t b\u0000c  ') === 'a b c' && C.cleanTitle('x'.repeat(500)).length === 120 && C.cleanTitle(null) === '', 'titles are single-line text');
ok(C.cleanTitle('<img src=x onerror=alert(1)>') === '<img src=x onerror=alert(1)>', 'markup stays text (it is only ever shown with textContent)');
ok(C.hashFor('7') === '#case/7' && C.hashFor('7/../x') === '#case/7' && C.hashFor('evil') === '#case/0', 'hash only takes numbers');
ok(C.hex('blue') === C.COLORS.blue && C.hex('<script>') === C.COLORS.violet && C.icon('car') === 'car' && C.icon('../x') === 'folder', 'colour and icon fall back');

// the slot the user uploaded for
const mem = { v: null, setItem(k, x) { this.v = x; }, getItem() { return this.v; }, removeItem() { this.v = null; } };
C.pending.set(mem, 5, 12, 1000);
ok(C.pending.get(mem, 5, 1100).itemId === 12 && C.pending.get(mem, 6, 1100) === null && C.pending.get(mem, 5, 1000 + 90000) === null, 'pending slot: right case, not too old');
C.pending.clear(mem);
ok(C.pending.get(mem, 5, 1100) === null, 'pending cleared');
mem.v = '{broken'; ok(C.pending.get(mem, 5, 1100) === null, 'garbage in storage is ignored');
ok(C.pending.get(null, 5, 1100) === null, 'no storage is fine');

// too big messages
ok(C.tooBigKey('count') === 'cs_too_big_count' && C.tooBigKey('size') === 'cs_too_big_size' && C.tooBigKey('file') === 'cs_too_big_file' && C.tooBigKey('share') === 'cs_too_big_share', 'limit messages');
for (const k of ['cs_too_big_count', 'cs_too_big_size', 'cs_too_big_file', 'cs_too_big_share']) { ok(S.en[k] && S.de[k] && S.it[k], k + ' in every language'); }

// palette entries
const items = C.paletteItems([{ id: 1, title: 'Move', status: 'open', icon: 'home', progress: { done: 2, total: 9 } }, { id: 2, title: 'Old', status: 'done', icon: 'x', progress: { done: 1, total: 1 } }], (k, p) => k + JSON.stringify(p || {}));
ok(items.length === 1 && items[0].id === 'case:1' && items[0].group === 'cases' && items[0].icon === 'home', 'only open cases reach the palette');

// every string exists in three languages with the same placeholders
const keys = Object.keys(C.STRINGS.en);
for (const l of ['de', 'it']) {
  ok(keys.every((k) => k in C.STRINGS[l]) && Object.keys(C.STRINGS[l]).every((k) => k in C.STRINGS.en), l + ' string parity');
  for (const k of keys) { ok((C.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join() === ((C.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(), 'placeholders ' + k + ' ' + l); }
}
ok(/not legal advice/i.test(S.en.cs_disclaimer) && /keine Rechtsberatung/.test(S.de.cs_disclaimer) && /non costituiscono consulenza legale/.test(S.it.cs_disclaimer), 'the disclaimer is in every language');

console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
