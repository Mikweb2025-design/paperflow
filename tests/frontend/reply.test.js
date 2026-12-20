'use strict';
/* node tests/frontend/reply.test.js - pure helpers and strings of js/pf-reply.js (the wizard is checked in the browser by tests/e2e/harness_check_new.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const RP = require(path.join(root, 'js/pf-reply.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(RP.TONES.join() === 'accept,dispute,extend,info', 'the four tones');
ok(RP.TONES.every((k) => RP.ICONS[k] && RP.STRINGS.en['rp_tone_' + k]), 'every tone has an icon and a label');
ok(RP.splitBody('Eins.\n\nZwei.\n\n\nDrei.').join('|') === 'Eins.|Zwei.|Drei.', 'paragraphs split on blank lines');
ok(RP.joinBody(['Eins.', 'Zwei.']) === 'Eins.\n\nZwei.', 'paragraphs join back');
ok(RP.splitBody(RP.joinBody(['A', 'B'])) .join() === 'A,B', 'round trip');
ok(RP.splitBody('').length === 0 && RP.splitBody(null).length === 0 && RP.joinBody(null) === '', 'empty input');

ok(['rp_reply', 'rp_title', 'rp_create', 'rp_subject', 'rp_body', 'rp_note', 'rp_done'].every((k) => RP.STRINGS.en[k]), 'core strings exist');
const en = RP.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in RP.STRINGS[l]) && Object.keys(RP.STRINGS[l]).every((k) => k in en), l + ' has the same keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((RP.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
