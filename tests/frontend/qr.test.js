'use strict';
/* node tests/frontend/qr.test.js - js/pf-qr.js against the reference vectors and against lib/Domain/QrEncoder.php (when php is on PATH). */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..', '..');
const QR = require(path.join(root, 'js/pf-qr.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const V = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/payments/qr-vectors.json'), 'utf8'));
for (const c of V.forced) {
  const q = QR.encode(c.text, 'M', 1, 40, c.mask);
  ok(q.version === c.version, 'version ' + c.version);
  ok(JSON.stringify(QR.rows(q)) === JSON.stringify(c.rows), 'forced matrix v' + c.version + ' mask ' + c.mask);
}
for (const c of V.auto) {
  const q = QR.encode(c.text);
  ok(q.mask === c.mask && JSON.stringify(QR.rows(q)) === JSON.stringify(c.rows), 'auto matrix ' + JSON.stringify(c.text.slice(0, 20)));
}
ok(QR.capacity(13, 'M') === 331 && QR.encode('a'.repeat(331)).version === 13, 'EPC max in v13');
ok(QR.encode(new Uint8Array([0xc3, 0xa9])).version === 1, 'byte arrays accepted');
let threw = false;
try { QR.encode('a'.repeat(332), 'M', 1, 13); } catch (e) { threw = true; }
ok(threw, 'too long throws');
ok(JSON.stringify(QR.rsRemainder([0x10, 0x20, 0x0C, 0x56, 0x61, 0x80, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11], 10)) === JSON.stringify([0xA5, 0x24, 0xD4, 0xC1, 0xED, 0x36, 0xC7, 0x87, 0x2C, 0x55]), 'RS vector');

// animation schedule: every dark module exactly once, function patterns before data, delays within duration
const q = QR.encode(V.auto[0].text);
const sch = QR.schedule(q, 1000);
const dark = q.modules.reduce((s, r) => s + r.reduce((a, b) => a + b, 0), 0);
ok(sch.length === dark, 'schedule covers all dark modules');
ok(sch.every((s) => s[2] >= 0 && s[2] <= 1000), 'delays in range');
const fn = QR.functionMask(q.version);
const maxFn = Math.max(...sch.filter((s) => fn[s[1]][s[0]]).map((s) => s[2]));
const minData = Math.min(...sch.filter((s) => !fn[s[1]][s[0]]).map((s) => s[2]));
ok(maxFn <= minData, 'finders/timing land before data');

// parity with PHP for random inputs (auto mask + SVG)
let php = null;
try { php = cp.execFileSync('php', ['-v'], { stdio: 'pipe' }) && 'php'; } catch (e) { php = null; }
if (php) {
  const texts = ['Paperflow', 'Grüße – città €', 'x'.repeat(100)];
  for (let i = 0; i < 12; i++) { texts.push(Array.from({ length: 5 + i * 27 }, (_, k) => String.fromCharCode(33 + ((k * 7 + i * 13) % 90))).join('')); }
  const script = "require " + JSON.stringify(path.join(root, 'tests/bootstrap.php')) + "; $o=[]; foreach (json_decode(stream_get_contents(STDIN), true) as $t) { $q=\\OCA\\Paperflow\\Domain\\QrEncoder::encode($t); $o[]=['mask'=>$q['mask'],'svg'=>\\OCA\\Paperflow\\Domain\\QrEncoder::toSvg($q, 3, 4, '#111', '#fff', 'Pay')]; } echo json_encode($o);";
  const res = JSON.parse(cp.execFileSync('php', ['-r', script], { input: JSON.stringify(texts) }).toString());
  texts.forEach((t, i) => {
    const qq = QR.encode(t);
    ok(qq.mask === res[i].mask, 'same mask as PHP for #' + i);
    ok(QR.toSvg(qq, 3, 4, '#111', '#fff', 'Pay') === res[i].svg, 'same SVG as PHP for #' + i);
  });
}
console.log((failed ? 'FAILED' : 'OK') + ': qr ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
