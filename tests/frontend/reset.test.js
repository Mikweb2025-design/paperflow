/* Paperflow - tests for the factory reset helpers and strings (js/pf-reset.js). Run: node tests/frontend/reset.test.js */
'use strict';
const path = require('path');
const root = path.join(__dirname, '..', '..');
const S = require(path.join(root, 'js/pf-i18n.js'));
const RS = require(path.join(root, 'js/pf-reset.js'));
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' -> ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));

/* the word */
ok(RS.WORD === 'RESET', 'the word matches the server (Domain\\Reset::TOKEN)');
ok(RS.canConfirm('RESET') && RS.canConfirm(' reset ') && RS.canConfirm('Reset'), 'case and blanks do not matter');
['', 'rese', 'RESETT', 'yes', 'RE SET', null, undefined, 0].forEach(v => ok(!RS.canConfirm(v), 'not accepted: ' + v));

/* the lines of the warning show only what exists */
eq(RS.lines({}), [], 'nothing -> no lines');
eq(RS.lines({ docs: 12, cases: 0, events: 0, links: 0 }), [{ key: 'rs_n_docs', n: 12 }, { key: 'rs_n_learned', n: 0 }], 'documents only');
eq(RS.lines({ docs: 0, cases: 2 }).map(l => l.key), ['rs_n_cases', 'rs_n_learned'], 'cases alone still forget what was learned');
eq(RS.lines({ docs: 3, cases: 1, events: 4, links: 2 }).map(l => l.key), ['rs_n_docs', 'rs_n_cases', 'rs_n_events', 'rs_n_links', 'rs_n_learned'], 'order of the lines');
eq(RS.settingsLines({ rules: 3, mailAccounts: 1 }, true), [], 'settings kept -> nothing more is lost');
eq(RS.settingsLines({ rules: 3, mailAccounts: 1 }, false), [{ key: 'rs_n_rules', n: 3 }, { key: 'rs_n_mail', n: 1 }], 'settings go -> rules and mail accounts are named');
eq(RS.settingsLines({ rules: 0, mailAccounts: 0 }, false), [], 'no rules, no accounts');

/* the request keeps everything unless it is switched off */
eq(RS.payload(true, true, ' RESET '), { keepSettings: true, keepFiles: true, confirm: 'RESET' }, 'default payload');
eq(RS.payload(false, false, 'reset'), { keepSettings: false, keepFiles: false, confirm: 'reset' }, 'both off');
eq(RS.payload(undefined, undefined, ''), { keepSettings: true, keepFiles: true, confirm: '' }, 'missing values keep the data');

/* outcome */
eq(RS.outcome({ docs: 5, files: { trashed: 4, missing: 1, failed: 2 } }), { docs: 5, trashed: 4, failed: 2 }, 'outcome');
eq(RS.outcome(null), { docs: 0, trashed: 0, failed: 0 }, 'outcome of nothing');

/* strings: every key in en, de and it, same placeholders */
const keys = Object.keys(RS.STRINGS.en);
['de', 'it'].forEach(l => {
  eq(Object.keys(RS.STRINGS[l]).sort(), keys.slice().sort(), 'same keys in ' + l);
  keys.forEach(k => {
    const ph = s => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(',');
    ok(ph(RS.STRINGS[l][k]) === ph(RS.STRINGS.en[k]), 'same placeholders: ' + l + '.' + k);
    ok(String(RS.STRINGS[l][k]).trim() !== '', 'not empty: ' + l + '.' + k);
  });
});
['en', 'de', 'it'].forEach(l => keys.forEach(k => ok(S[l][k] === RS.STRINGS[l][k], 'merged into the app strings: ' + l + '.' + k)));
/* the warning says that it cannot be undone and where the files go */
['en', 'de', 'it'].forEach(l => { ok(/trash|Papierkorb|cestino/i.test(RS.STRINGS[l].rs_files_gone), 'trash named in ' + l); });
ok(/RESET|\{word\}/.test(RS.STRINGS.en.rs_type), 'the word is shown');

console.log((bad ? 'FAILED' : 'OK') + ': ' + n + ' checks, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
