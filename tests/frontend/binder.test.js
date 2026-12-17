'use strict';
/* node tests/frontend/binder.test.js - pure helpers and strings of js/pf-binder.js (the view is checked in the browser by tests/e2e/harness_check.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const BD = require(path.join(root, 'js/pf-binder.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(BD.tier(0) === 'start' && BD.tier(34) === 'start' && BD.tier(35) === 'base' && BD.tier(64) === 'base' && BD.tier(65) === 'good' && BD.tier(89) === 'good' && BD.tier(90) === 'ready' && BD.tier(100) === 'ready', 'tiers');
ok(BD.clampScore(-5) === 0 && BD.clampScore(140) === 100 && BD.clampScore('42.4') === 42 && BD.clampScore(null) === 0, 'score is clamped');
const r0 = BD.ring(0, 50), r100 = BD.ring(100, 50), r50 = BD.ring(50, 50);
ok(Math.abs(r0.off - r0.circ) < 1e-9 && Math.abs(r100.off) < 1e-9 && Math.abs(r50.off - r50.circ / 2) < 1e-9, 'ring offsets: empty, full, half');
ok(BD.ease(0) === 0 && BD.ease(1) === 1 && BD.ease(.5) > .5 && BD.ease(2) === 1, 'ease runs 0..1 and decelerates');

const ess = [
  { key: 'a', core: true, status: 'found' }, { key: 'b', core: true, status: 'missing' }, { key: 'c', core: false, status: 'check' },
  { key: 'd', core: false, status: 'missing' }, { key: 'e', core: true, status: 'check' }, { key: 'f', core: false, status: 'found' },
];
const sp = BD.split(ess);
ok(sp.core.map((e) => e.key).join('') === 'abe' && sp.optional.map((e) => e.key).join('') === 'cdf', 'core and optional are split in order');
ok(BD.sortByNeed(sp.core).map((e) => e.key).join('') === 'bea', 'gaps first: missing, then old, then found');
ok(BD.sortByNeed(sp.optional).map((e) => e.key).join('') === 'dcf', 'same for the optional ones');
ok(BD.sortByNeed(null).length === 0 && BD.split(null).core.length === 0, 'empty input');

ok(BD.noteValues({ trusted: '  Anna ', phone: 'x', wishes: null }).trusted === 'Anna' && BD.noteValues({}).wishes === '' && !('phone' in BD.noteValues({ phone: 'x' })), 'only the known note fields are sent, trimmed');
ok(BD.pdfUrl('/index.php/apps/paperflow', 'de') === '/index.php/apps/paperflow/api/binder/pdf?lang=de' && /lang=en$/.test(BD.pdfUrl('', '')), 'pdf url carries the language');
ok(['health', 'liability', 'home', 'bank', 'energy', 'tax', 'legal', 'household', 'life', 'disability', 'pension', 'car', 'telecom', 'employer'].every((k) => BD.ICONS[k] && BD.STRINGS.en['bd_e_' + k]), 'every essential has an icon and a label');
ok(BD.NOTE_KEYS.every((k) => BD.STRINGS.en['bd_n_' + k]), 'every note field has a label');
ok(['start', 'base', 'good', 'ready'].every((k) => BD.STRINGS.en['bd_tier_' + k]), 'every tier has a label');

// the app never asks for or stores a password: no field is named like one
ok(!BD.NOTE_KEYS.some((k) => /pass|pin|code|secret/i.test(k)), 'no password-like field');
ok(/no passwords/i.test(BD.STRINGS.en.bd_n_vault) && /keine Passwörter/.test(BD.STRINGS.de.bd_n_vault) && /nessuna password/.test(BD.STRINGS.it.bd_n_vault), 'the vault field says it is not for passwords in all languages');

// every string exists in all three languages with the same placeholders
const en = BD.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in BD.STRINGS[l]), l + ' misses keys');
  ok(Object.keys(BD.STRINGS[l]).every((k) => k in en), l + ' has extra keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((BD.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
