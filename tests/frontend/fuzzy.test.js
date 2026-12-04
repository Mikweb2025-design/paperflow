/* PFFuzzy must give the numbers of lib/Domain/Fuzzy.php: the test vectors of docs/dev/archive-domain.md. Run: node tests/frontend/fuzzy.test.js */
const fs = require('fs'), path = require('path');
const F = require('../../js/pf-fuzzy.js');
let ok = 0, bad = 0;
const check = (c, m) => { if (c) { ok++; } else { bad++; console.log('FAIL', m); } };
const md = fs.readFileSync(path.join(__dirname, '../../docs/dev/archive-domain.md'), 'utf8');
const blk = md.split('### Test vectors')[1].split('```')[1];
let n = 0;
blk.split('\n').forEach((l) => {
  const m = l.match(/^(.+?)\s*\|\s*(.+?)\s*\|\s*(null|[\d.]+)\s*(\|\s*(\[\[.*\]\]))?/);
  if (!m) { return; }
  n++;
  const r = F.match(m[1].trim(), [m[2].trim()]);
  if (m[3] === 'null') { check(r === null, 'null: ' + m[1] + ' | ' + m[2]); return; }
  check(r !== null && Math.abs(r.score - parseFloat(m[3])) < 0.005, m[1] + ' | ' + m[2] + ' expected ' + m[3] + ' got ' + (r && r.score));
  if (m[5] && r) { check(JSON.stringify(r.ranges[0]) === m[5].replace(/\s/g, ''), 'ranges ' + m[1] + ' got ' + JSON.stringify(r.ranges[0])); }
});
check(n >= 20, 'vectors found: ' + n);
const mf = F.match('telekom rechnung', ['Telekom Deutschland GmbH', 'Rechnung Nr 5']);
check(mf && mf.score === 38.31 && JSON.stringify(mf.ranges) === '{"0":[[0,7]],"1":[[0,8]]}', 'multi field example ' + JSON.stringify(mf));
check(F.match('', ['x']).score === 0, 'empty query matches');
check(F.rank('tel', ['Telefon', 'Hotel', 'xyz']).map((x) => x.index).join() === '0,1', 'rank order');
check(F.fold('Straße Café') === 'strasse cafe', 'fold');
console.log(bad ? 'FAILED' : 'OK', ': fuzzy ' + ok + ' checks, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
