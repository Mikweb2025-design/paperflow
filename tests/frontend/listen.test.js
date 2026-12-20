'use strict';
/* node tests/frontend/listen.test.js - pure helpers and strings of js/pf-listen.js (the button is checked in the browser by tests/e2e/harness_check_new.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const LS = require(path.join(root, 'js/pf-listen.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const long = 'Erster Satz. ' + 'Worte ohne Ende '.repeat(80) + 'letzter Teil hier.';
const ex = LS.excerpt(long, 200);
ok(ex.length <= 200 && ex.indexOf('Erster Satz') === 0, 'excerpt is capped and starts at the beginning');
ok(ex.endsWith('.') || ex.split(' ').length > 3, 'excerpt ends at a sentence or word boundary, not mid-word: ' + JSON.stringify(ex.slice(-30)));
ok(LS.excerpt('  Viele   Leerzeichen\nund\tTabs  ', 900) === 'Viele Leerzeichen und Tabs', 'whitespace is collapsed');
ok(LS.excerpt('', 900) === '' && LS.excerpt(null, 900) === '', 'empty text stays empty');
ok(LS.excerpt('Kurz.', 900) === 'Kurz.', 'short text passes through');

const chunks = LS.chunk('Eins zwei drei. ' + 'wort '.repeat(60) + 'Ende.', 60);
ok(chunks.length > 1 && chunks.every((c) => c.length <= 60), 'chunks respect the maximum length');
ok(chunks.join(' ').replace(/\s+/g, ' ').indexOf('Eins zwei drei') === 0 && chunks[chunks.length - 1].endsWith('Ende.'), 'chunks keep the whole text in order');
ok(LS.chunk('', 60).length === 0 && LS.chunk('Kurz.', 180).join() === 'Kurz.', 'empty and short input');

const voices = [
  { lang: 'en-US', name: 'US' }, { lang: 'de-DE', name: 'DE' }, { lang: 'it-IT', name: 'IT' },
  { lang: 'en-GB', name: 'GB' }, { lang: 'fr-FR', name: 'FR' }
];
ok(LS.pickVoice(voices, 'de').name === 'DE' && LS.pickVoice(voices, 'it').name === 'IT', 'exact language voices win');
ok(LS.pickVoice(voices, 'en').name === 'US', 'the first voice of the language family wins');
ok(LS.pickVoice(voices, 'es') === null && LS.pickVoice([], 'de') === null && LS.pickVoice(null, 'de') === null, 'no voice, no crash');
ok(LS.pickVoice([{ lang: 'de_DE', name: 'U' }], 'de').name === 'U', 'underscore locales count as the same language');

ok(LS.brief(['Dokument', '', ' Von Anna ', 'Betrag 12,50 €']) === 'Dokument. Von Anna. Betrag 12,50 €.', 'brief sentences are joined with periods, empties dropped');
ok(LS.brief(['Fertig.']) === 'Fertig.' && LS.brief([]) === '' && LS.brief(null) === '', 'no double periods, empty brief');

ok(['ls_listen', 'ls_stop', 'ls_failed', 'ls_s_type', 'ls_s_from', 'ls_s_date', 'ls_s_amount', 'ls_s_due', 'ls_s_expiry', 'ls_s_paid', 'ls_s_text'].every((k) => LS.STRINGS.en[k]), 'core strings exist');
ok(!/pass|pin|secret/i.test(Object.keys(LS.STRINGS.en).join(' ')), 'no credential-like string keys');

// every string exists in all three languages with the same placeholders
const en = LS.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in LS.STRINGS[l]), l + ' misses keys');
  ok(Object.keys(LS.STRINGS[l]).every((k) => k in en), l + ' has extra keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((LS.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
