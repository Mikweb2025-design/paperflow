'use strict';
/* node tests/frontend/sign.test.js - pure helpers and strings of js/pf-sign.js (the desk is checked in the browser by tests/e2e/harness_check_new.py). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const SG = require(path.join(root, 'js/pf-sign.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

ok(SG.fileName('Rechnung.pdf', 'de') === 'Rechnung - unterschrieben.pdf', 'German signed name');
ok(SG.fileName('Rechnung - unterschrieben.pdf', 'en') === 'Rechnung - signed.pdf', 'an old suffix is replaced, not doubled');
ok(SG.fileName('fattura.PDF', 'it') === 'fattura - firmato.pdf', 'Italian signed name, extension case folded');
ok(SG.fileName('/ordner/tiefe/brief.pdf', 'en') === 'brief - signed.pdf', 'paths are stripped');
ok(SG.fileName('', 'en') === 'document - signed.pdf' && SG.fileName(null, 'xx') === 'document - signed.pdf', 'empty names fall back');
ok(SG.fileName('x'.repeat(200) + '.pdf', 'de').length <= 80 + ' - unterschrieben.pdf'.length, 'long names are bounded');

ok(SG.bbox([], null) === null && SG.bbox(null, null) === null, 'unsigned page has no box');
const bb = SG.bbox([{ pts: [[0.2, 0.3], [0.6, 0.8]] }], null);
ok(bb.x === 0.2 && bb.y === 0.3 && bb.x1 === 0.6 && bb.y1 === 0.8, 'stroke box');
const bb2 = SG.bbox([], { text: 'Anna', x: 0.5, y: 0.8 });
ok(Math.abs(bb2.x - 0.34) < 1e-9 && Math.abs(bb2.y - 0.75) < 1e-9 && Math.abs(bb2.x1 - 0.66) < 1e-9 && Math.abs(bb2.y1 - 0.85) < 1e-9, 'typed signature box');
const bb3 = SG.bbox([{ pts: [[-0.2, 1.4]] }], null);
ok(bb3.x === 0 && bb3.y1 === 1, 'box is clamped to the page');

ok(SG.smooth([]).length === 0 && SG.smooth([[0, 0]]).length === 1 && SG.smooth([[0, 0], [1, 1]]).length === 2, 'short strokes pass through');
const sm = SG.smooth([[0, 0], [2, 2], [4, 0], [6, 2]]);
ok(sm.length === 4 && sm[1][0] === 3 && sm[1][1] === 1 && sm[3][0] === 6 && sm[3][1] === 2, 'midpoints smooth the path, ends stay exact');

ok(SG.isSignable({ mime: 'application/pdf' }) && SG.isSignable({ mime: 'image/png' }) && SG.isSignable({ name: 'scan.JPG' }), 'pdf and images are signable');
ok(!SG.isSignable({ mime: 'text/plain', name: 'brief.txt' }) && !SG.isSignable({}) && !SG.isSignable(null), 'other files are not');
ok(SG.MAX_PAGES === 20, 'page cap');

ok(['sg_sign', 'sg_title', 'sg_save', 'sg_empty', 'sg_error', 'sg_stamp', 'sg_date_stamp'].every((k) => SG.STRINGS.en[k]), 'core strings exist');
const en = SG.STRINGS.en;
for (const l of ['de', 'it']) {
  ok(Object.keys(en).every((k) => k in SG.STRINGS[l]) && Object.keys(SG.STRINGS[l]).every((k) => k in en), l + ' has the same keys');
  for (const k of Object.keys(en)) { const a = (en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((SG.STRINGS[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}

if (failed) { console.error('FAILED: ' + checks + ' checks, ' + failed + ' failed'); process.exit(1); }
console.log('OK: ' + checks + ' checks, 0 failed');
