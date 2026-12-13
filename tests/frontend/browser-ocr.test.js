'use strict';
/* SPDX-License-Identifier: AGPL-3.0-or-later */
const assert = require('node:assert/strict');
const O = require('../../js/pf-browser-ocr.js');
for (const lang of ['de', 'it']) {
  assert.deepEqual(Object.keys(O.STRINGS[lang]).sort(), Object.keys(O.STRINGS.en).sort());
  for (const key of Object.keys(O.STRINGS.en)) {
    assert.deepEqual((O.STRINGS[lang][key].match(/\{\w+\}/g) || []).sort(), (O.STRINGS.en[key].match(/\{\w+\}/g) || []).sort(), key);
  }
}
assert.equal(O.validate({ name: 'scan.pdf', size: O.MAX_BYTES }), null);
assert.equal(O.validate({ name: 'scan.pdf', size: O.MAX_BYTES + 1 }), 'too_big');
assert.equal(O.validate({ name: 'scan.html', size: 12 }), 'type');
assert.equal(O.validate(null), 'no_file');
assert.equal(O.outputName('../Rechnung.png'), '.._Rechnung-ocr.pdf');
assert.equal(O.davUrl('/remote.php/dav/files/a', 'Paperflow/Mein Eingang', 'Öl & Gas.pdf'), '/remote.php/dav/files/a/Paperflow/Mein%20Eingang/%C3%96l%20%26%20Gas.pdf');
for (const [w, h] of [[1200, 1700], [10000, 20000], [100000, 1]]) {
  const s = O.size(w, h);
  assert(s.width <= O.MAX_SIDE && s.height <= O.MAX_SIDE);
  assert(s.width * s.height <= O.MAX_PIXELS);
  assert(s.width > 0 && s.height > 0);
}
console.log('OK: browser OCR translations, file limits, pixel limits and WebDAV path encoding');

// The isolated runner needs distinct runtime and authenticated data URLs in actual HTML.
const template = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../templates/browser-ocr.php'), 'utf8');
const attributes = Array.from(template.matchAll(/\b(data-[a-z-]+)=/g), m => m[1]);
assert.equal(new Set(attributes).size, attributes.length, 'duplicate bootstrap attributes');
assert(attributes.includes('data-data-assets'), 'language/example URL missing from runner bootstrap');
