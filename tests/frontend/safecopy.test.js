'use strict';
/* node tests/frontend/safecopy.test.js - pure helpers and strings of js/pf-safecopy.js (the desk is checked in the browser). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const SC = require(path.join(root, 'js/pf-safecopy.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const found = (s) => SC.detect(s).map((m) => m.cat + ':' + s.slice(m.start, m.end));
const one = (s, want) => ok(found(s).join('|') === want, s + ' -> ' + found(s).join('|'));

/* checksums */
ok(SC.iban('DE89 3704 0044 0532 0130 00') && !SC.iban('DE88 3704 0044 0532 0130 00'), 'iban');
ok(SC.luhn('4111 1111 1111 1111') && !SC.luhn('4111 1111 1111 1112') && !SC.luhn('0000000000000000'), 'card');
ok(SC.taxId('86 095 742 719') && !SC.taxId('86 095 742 718') && !SC.taxId('06095742719'), 'german tax id');
ok(SC.codiceFiscale('RSSMRA85T10A562S') && !SC.codiceFiscale('RSSMRA85T10A562T'), 'codice fiscale');

/* finds: each with its own words around it */
one('IBAN: DE89 3704 0044 0532 0130 00 BIC COBADEFFXXX', 'iban:DE89 3704 0044 0532 0130 00');
one('IT60X0542811101000000123456', 'iban:IT60X0542811101000000123456');
one('Karte 4111 1111 1111 1111', 'card:4111 1111 1111 1111');
one('Steuer-ID: 86 095 742 719', 'taxid:86 095 742 719');
one('Steuernummer 143/815/08154', 'taxid:143/815/08154');
one('Codice fiscale RSSMRA85T10A562S', 'taxid:RSSMRA85T10A562S');
one('SV-Nummer: 65 170839 J 003', 'social:65 170839 J 003');
one('Geburtsdatum: 17.08.1985', 'birth:17.08.1985');
one('nato il 3 marzo 1990 a Roma', 'birth:3 marzo 1990');
one('E-Mail anna.berg@example.org', 'contact:anna.berg@example.org');
one('Tel.: 030 1234567', 'contact:030 1234567');
one('Kundennummer: KN-4471-09', 'reference:KN-4471-09');
one('Matricola 004512', 'reference:004512');
one('Netto 2.431,80 € Brutto 3.500,00', 'amount:2.431,80 €|amount:3.500,00');
/* what must stay untouched */
one('Rechnung vom 17.08.2025, Seite 1 von 2', '');
one('Hotel Seeblick, Postfach 12, 10115 Berlin', '');
one('Kunde seit 2019', '');
one('', '');

/* words the user types */
ok(SC.findWord('Anna Berg und ANNA', 'anna').length === 2 && SC.findWord('abc', 'a').length === 0, 'custom word');

/* text pieces become a line, a value split over pieces is still found and covered in every piece */
const items = [{ s: 'IBAN: DE89 3704', x: 100, y: 200, w: 150, h: 10 }, { s: '0044 0532 0130 00', x: 258, y: 201, w: 170, h: 10 }, { s: 'other line', x: 100, y: 300, w: 80, h: 10 }];
const lines = SC.lines(items);
ok(lines.length === 2 && lines[0].text === 'IBAN: DE89 3704 0044 0532 0130 00', 'lines: ' + lines.map((l) => l.text).join(' / '));
const boxes = SC.boxes(items, 1000, 1000, []);
ok(boxes.length === 2 && boxes.every((b) => b.cat === 'iban'), 'one bar per piece');
ok(boxes[0].x < 0.16 && boxes[0].x > 0.14 && boxes[0].x + boxes[0].w > 0.25 && boxes[1].x + boxes[1].w > 0.428, 'the label stays, the number is covered to its end');
ok(boxes[0].y < 0.2 && boxes[0].y + boxes[0].h > 0.21, 'a little higher than the text');
ok(SC.boxes([{ s: 'x@y.de', x: 0, y: 0, w: 60, h: 10 }], 100, 100, [])[0].x === 0, 'clamped at the edge');
ok(SC.boxes([], 10, 10, []).length === 0, 'empty page');
const whole = SC.boxes([{ s: 'Tel. 030 1234567', x: 10, y: 10, w: 20, h: 80, whole: true }], 100, 100, []);
ok(whole[0].x + whole[0].w >= 0.3, 'rotated text is covered as a whole');

/* presets, code, register */
ok(SC.preset('office').indexOf('amount') < 0 && SC.preset('other').indexOf('amount') >= 0 && SC.preset('nonsense').join() === SC.preset('other').join() && SC.preset('rental').indexOf('manual') >= 0, 'presets');
const code = SC.code(new Uint8Array([0, 1, 2, 3, 250, 251, 252, 253]));
ok(/^SC-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/.test(code), 'code ' + code);
const reg = [{ code: 'SC-AAAA-BBBB', recipient: 'Roth', title: 'Payslip', hidden: { iban: 2, birth: 1 } }, { code: 'SC-CCCC-DDDD', recipient: 'roth', hidden: {} }];
ok(SC.find(reg, '').length === 2 && SC.find(reg, 'scaaaabbbb').length === 1 && SC.find(reg, 'cccc dddd').length === 1 && SC.find(reg, 'ROTH').length === 2 && SC.find(reg, 'payslip').length === 1 && SC.find(reg, 'zz').length === 0, 'find');
const tot = SC.totals(reg);
ok(tot.copies === 2 && tot.hidden === 3 && tot.people === 1, 'totals');
ok(SC.totals([]).copies === 0, 'empty totals');
ok(SC.mask('DE89 3704 0044') === 'DE89 ••• 44' && SC.mask('4711') === '47••', 'mask');
ok(SC.isCopyable({ mime: 'application/pdf' }) && SC.isCopyable({ name: 'a.JPG' }) && !SC.isCopyable({ name: 'a.docx' }), 'copyable');

/* strings */
const en = Object.keys(SC.STRINGS.en);
for (const l of ['de', 'it']) {
  ok(en.every((k) => k in SC.STRINGS[l]) && Object.keys(SC.STRINGS[l]).length === en.length, l + ' keys');
  ok(en.every((k) => (SC.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join() === (String(SC.STRINGS[l][k]).match(/\{\w+\}/g) || []).sort().join()), l + ' placeholders');
}
for (const c of SC.CATEGORIES) { ok(('sc2_c_' + c) in SC.STRINGS.en, 'category ' + c); }
for (const p of SC.PURPOSES) { ok(('sc2_p_' + p) in SC.STRINGS.en, 'purpose ' + p); }

console.log(failed ? 'FAILED ' + failed + '/' + checks : 'OK ' + checks + ' checks');
process.exit(failed ? 1 : 0);
