'use strict';
/* node tests/frontend/paid.test.js - reading bank exports and pairing bookings with bills (js/pf-paid-engine.js), strings and helpers of js/pf-paid.js.
 * All data is made up. Headers follow the exports of common German and Italian banks. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const PE = require(path.join(root, 'js/pf-paid-engine.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b));
const code = (fn, want, m) => { let c = 'nothing thrown'; try { fn(); } catch (e) { c = e.code || e.message; } ok(c === want, m + ': ' + c); };
const bytes = (s) => new TextEncoder().encode(s);
const latin = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
const parse = (s) => PE.parse(typeof s === 'string' ? bytes(s) : s, '2027-01-02');
const fixture = (f) => PE.parse(new Uint8Array(fs.readFileSync(path.join(root, 'tests/fixtures/payments', f))), '2027-01-02');
const brief = (r) => r.rows.map((x) => [x.date, x.amount, x.name, x.iban, x.ref]);

/* ---------- the fixtures of BankStatementTest.php give the same bookings */
let r = fixture('sparkasse.csv');
eq([r.format, r.account, r.from, r.to, r.stated], ['csv', 'DE46100500001234567890', '2026-11-03', '2026-11-10', false], 'sparkasse head');
eq(brief(r)[0], ['2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'], 'sparkasse row');
ok(r.rows.length === 3 && r.rows[1].amount === 285000, 'sparkasse rows');
r = fixture('ing.csv');
eq([r.account, r.from, r.to, r.stated], ['DE51500105175400001111', '2026-11-01', '2026-11-30', true], 'ing period and account from the preamble');
eq(r.rows.map((x) => x.amount), [-31240, 285000, -8635], 'ing: amount, not balance');
r = fixture('intesa-latin1.csv');
eq(r.rows.map((x) => x.amount), [-8635, 190000, -54000], 'italian debit/credit columns');
eq([r.rows[0].name, r.rows[0].ref, r.rows[2].iban, r.account], ['Energia Verde S.p.A.', 'Fattura EV-2026-778812 è addebitata', 'IT12A0542811101000000654321', null], 'windows-1252, name next to causale, IBAN in the text');
r = fixture('camt053.xml');
eq([r.format, r.account], ['camt', 'DE46100500001234567890'], 'camt head');
eq(brief(r), [
  ['2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'],
  ['2026-11-05', 285000, 'Muster Logistik GmbH', 'DE89370400440532013000', 'Gehalt November 2026'],
  ['2026-11-20', -125000, 'Hausverwaltung Lindenhof', 'DE23700202700015151515', 'Miete Dezember 2026 Whg 4'],
  ['2026-11-20', -31240, 'Alpen Versicherung AG', 'AT051100000123456789', 'RF18539007547034']], 'camt rows, batch split');

/* ---------- other banks */
r = parse('"Girokonto";"DE46100500001234567890"\n"Zeitraum:";"01.10.2026 - 31.10.2026"\n"Kontostand vom 31.10.2026:";"1.234,56 €"\n""\n"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)";"Gläubiger-ID"\n'
  + '"02.10.26";"02.10.26";"Gebucht";"Anna Berg";"Stadtwerke Nordhafen";"RE 4711-26";"Ausgang";"DE89370400440532013000";"-1.086,35";""\n"03.10.26";"";"Vorgemerkt";"Anna Berg";"Kiosk";"x";"Ausgang";"";"-5";""\n"04.10.26";"04.10.26";"Gebucht";"Muster Logistik";"Anna Berg";"Lohn";"Eingang";"";"2.000";""\n');
eq(r.rows.map((x) => [x.amount, x.name]), [[-108635, 'Stadtwerke Nordhafen'], [200000, 'Muster Logistik']], 'dkb: payee by direction, pending left out, whole numbers');
eq([r.from, r.to, r.stated, r.skipped], ['2026-10-01', '2026-10-31', true, 1], 'dkb period');
r = parse('Buchungstag;Wert;Umsatzart;Begünstigter / Auftraggeber;Verwendungszweck;IBAN;BIC;Kundenreferenz;Betrag;Soll;Haben;Währung\n2.10.2026;2.10.2026;SEPA-Überweisung;Praxis Lang;Rechnung 88-12;DE23700202700015151515;;;;-45,10;;EUR\n5.10.2026;5.10.2026;Gutschrift;Praxis Lang;zurück;;;;;;45,10;EUR\n9.10.2026;;;;;;;;;;;\n');
eq(r.rows.map((x) => x.amount), [-4510, 4510], 'deutsche bank: debit and credit columns next to an empty amount');
r = parse('"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";\n"05.10.2026";"05.10.2026";"Übertrag / Überweisung";"Empfänger: Hausverwaltung Lindenhof Kto/IBAN: DE23700202700015151515 BLZ/BIC: X Buchungstext: Miete 10/26";"-950,00";\n"06.10.2026";"06.10.2026";"Lastschrift";"Auftraggeber: Alpen AG Buchungstext: POL 1";"-12,00";\n');
eq([r.rows[0].amount, r.rows[0].name, r.rows[0].iban], [-95000, 'Hausverwaltung Lindenhof Kto/IBAN: DE23700202700015151515 BLZ/BIC: X'.split(' Kto')[0], 'DE23700202700015151515'], 'comdirect: payee out of the text');
r = parse('"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)","Original Amount"\n2026-10-05,2026-10-05,"Alpen, Versicherung AG",AT051100000123456789,Debit,"POL ""A"" 7",Main,-312.4,\n2026-10-06,2026-10-06,Bar,,Card,,Main,-7,\n');
eq([r.rows[0].amount, r.rows[0].name, r.rows[0].ref, r.rows[1].amount], [-31240, 'Alpen, Versicherung AG', 'POL "A" 7', -700], 'n26: comma separated, quotes, decimal point');
r = parse('Data_Operazione;Data_Valuta;Entrate;Uscite;Descrizione;Descrizione_Completa;Stato\n04/11/2026;04/11/2026;;-312,40;SEPA Direct Debit;Addebito SDD Alpen Versicherung AG POL-AT-998877;Contabilizzato\n05/11/2026;05/11/2026;;-9;Visa;Bar;Non contabilizzato\n');
eq([r.rows.length, r.rows[0].amount, r.skipped], [1, -31240, 1], 'fineco');
r = parse('Data Registrazione;Data valuta;Descrizione;Importo (EUR)\n04.11.2026;04.11.2026;BONIFICO A Ditta Rossi CAUSALE SALDO FATT 2026/117;-540,00\n04.11.2026;04.11.2026;DISPOSIZIONE;1.540,00\n');
eq([r.rows[0].amount, r.rows[0].name, r.rows[1].amount], [-54000, 'Ditta Rossi', 154000], 'unicredit');
r = parse('Data;Operazione;Dettagli;Conto o carta;Contabilizzazione;Categoria;Valuta;Importo\n04/11/2026;Ditta Rossi;Fattura 117;Conto;CONTABILIZZATO;Casa;EUR;-540,00\n05/11/2026;Bar;;Conto;CONTABILIZZATO;;CHF;-3,20\n');
eq(r.rows.map((x) => [x.amount, x.cur, x.name]), [[-54000, 'EUR', 'Ditta Rossi'], [-320, 'CHF', 'Bar']], 'intesa: "Valuta" is the currency here');
r = parse('Buchungstag;Empfänger;Verwendungszweck;Umsatz; \n05.10.2026;Praxis;R1;45,10;S\n06.10.2026;Praxis;R1;45,10;H\n');
eq(r.rows.map((x) => x.amount), [-4510, 4510], 'S and H in a column without a name');
r = parse('05.10.2026|Praxis Lang|RE-1|-45,10|900,00\n06.10.2026|Kiosk|x|-4,00|896,00\n07.10.2026|Lohn|y|100,00|996,00\n');
eq([r.guessed, r.rows.map((x) => x.amount)], [true, [-4510, -400, 10000]], 'no heading: columns found by content, balance ignored');
ok(parse('Date,Description,Amount\n10/05/2026,Gym,-10.00\n10/25/2026,Gym,-10.00\n').rows[0].date === '2026-10-05', 'month first only when a day above 12 proves it');
eq(parse('Datum;Name;Betrag\n05.10.2026;"Zeile 1\nZeile 2; mit Semikolon";-1,00\n').rows[0].name, 'Zeile 1 Zeile 2; mit Semikolon', 'line break inside quotes');
eq(parse(new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Datum;Empfänger;Betrag\n05.10.2026;Müller;-1,00\n', 'utf16le')]))).rows[0].name, 'Müller', 'utf-16');
eq(parse(latin('Datum;Empfänger;Betrag\n05.10.2026;Müller;-1,00\n')).rows[0].name, 'Müller', 'latin-1 heading');
ok(parse('Umsatzanzeige;Datei erstellt am: 10.12.2026\nZeitraum;01.12.2026 - 31.12.2026\n\nBuchung;Empfänger;Betrag\n05.12.2026;A;-1,00\n').to === '2026-12-10', 'a period that runs past the day the file was made ends there');

/* ---------- MT940 */
r = parse(':20:STARTUMS\n:25:50010517/0123456789\n:28C:1/1\n:60F:C261001EUR1000,00\n:61:2610051005DR86,35N051NONREF\n:86:105?00FOLGELASTSCHRIFT?20EREF+SW1?21SVWZ+SW-2026-0?224177 Strom?30COBADEFFXXX?31DE89370400440532013000?32Stadtwerke Nord?33hafen\n:61:2612310102C12,5N\n:86:166?00GUTSCHRIFT?20Zinsen?32Bank\n:61:261007RD10,00N\n:86:109?00RETOURE?20x\n:62F:C261231EUR900,00\n-\n');
eq(r.rows.map((x) => [x.date, x.amount, x.name]), [['2026-10-05', -8635, 'Stadtwerke Nordhafen'], ['2027-01-02', 1250, 'Bank'], ['2026-10-07', 1000, null]], 'mt940: year of the booking day, reversed debit');
eq([r.from, r.to, r.rows[0].iban, r.rows[0].ref], ['2026-10-01', '2027-01-02', 'DE89370400440532013000', 'SW-2026-04177 Strom'], 'mt940 fields');

/* ---------- hostile and wrong files */
code(() => parse('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><Document>&a;</Document>'), 'xml_entity', 'external entity');
code(() => parse('<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY l2 "&lol;&lol;">]><Document>&l2;</Document>'), 'xml_entity', 'entity bomb');
code(() => parse('<Document><Stmt><Ntry>&evil;</Ntry></Stmt></Document>'), 'xml_entity', 'unknown entity');
code(() => parse('<a>' + '<b>'.repeat(100)), 'xml', 'too deep');
code(() => parse('<Document><Stmt></Document>'), 'xml', 'not closed');
code(() => parse('<html><body>x</body></html>'), 'not_camt', 'some other xml');
code(() => parse('%PDF-1.7 x'), 'pdf', 'pdf');
code(() => parse('PK\x03\x04aaaa'), 'zip', 'zip');
code(() => parse(''), 'no_columns', 'empty');
code(() => parse('hello\nworld'), 'no_columns', 'text');
code(() => parse('Datum;Name;Betrag\n'), 'no_rows', 'heading only');
code(() => PE.decode(new Uint8Array(PE.MAX_BYTES + 1)), 'too_big', 'too big');
code(() => parse('Datum;Name;Betrag\n' + '05.10.2026;A;-1,00\n'.repeat(PE.MAX_ROWS + 1)), 'too_many', 'too many rows');
ok(parse('Datum;Name;Betrag\n05.10.2026;"' + 'A'.repeat(300000) + ';-1,00\n06.10.2026;B;-1,00\n05.10.2026;C";x\n05.10.2026;D;-2,00\n').rows.every((x) => (x.name || '').length <= 140), 'endless quote');
ok(PE.xml('<a b="1"><!-- <x> --><c>1 &amp; 2 &#x41;&#0;</c><d/></a>').c[0].c[0].t === '1 & 2 A ', 'xml text');

/* ---------- names and numbers: the vectors of PaymentMatcherTest.php */
ok(PE.name('Ditta Rossi S.r.l.') === 'rossi' && PE.name('ENERGIA VERDE S.P.A.') === 'energia verde', 'legal forms');
ok(PE.sim('Ditta Rossi S.r.l.', 'DITTA ROSSI SRL') === 1 && PE.sim('Stadtwerke Nordhafen GmbH', 'STADTWERKE NORDHAFN') > 0.9, 'same name');
ok(PE.sim('Alpen Versicherung AG', 'Muster Logistik GmbH') < 0.6 && PE.sim('Erika Musterfrau', '', 'Gutschrift von ERIKA MUSTERFRAU Miete') >= 0.9, 'other name, name in the text');
ok(Math.abs(PE.jaro('martha', 'marhta') - 0.961) < 0.001, 'jaro-winkler');
ok(PE.readings('Ref SW 2026 04177').SW202604177 && PE.readings('RNR2026-04177')['202604177'] && !PE.readings('Rechnung 2026117')['117'], 'readings');
ok(PE.ibanOk('DE89 3704 0044 0532 0130 00') && !PE.ibanOk('DE88370400440532013000'), 'iban');

/* ---------- pairing */
let seq = 0;
const bill = (o) => Object.assign({ id: ++seq, name: 'x.pdf', sender: 'Stadtwerke Nordhafen GmbH', type: 'invoice', date: '2026-10-01', due: '2026-10-15', amount: 8635, currency: 'EUR', invoiceNo: null, iban: null, refs: [], kind: 'bill', discounts: [], elsewhere: false, paid: false, payments: [] }, o);
const row = (date, amount, name, ref, o) => Object.assign({ date, amount, cur: 'EUR', name: name || null, iban: null, ref: ref || null, text: ref || '', type: '' }, o);
const run = (bills, rows, o) => {
  o = o || {};
  const files = o.files || [{ account: null, from: o.from || '2026-09-01', to: o.to || '2026-12-31', rows }];
  const j = PE.join(files, '2027-01-02'), m = PE.match(j.txs, bills, { accounts: j.accounts, cut: o.cut });
  return { j, m, v: PE.judge(bills, j.txs, m, j.cover, o) };
};
const kinds = (x) => x.m.ties.map((t) => t.kind + t.level).join();
const N = 'Stadtwerke Nordhafen GmbH', I = 'DE89370400440532013000';
let b, c, x;

x = run([], []); ok(x.m.ties.length === 0 && PE.strangers(x.j.txs, x.m, []).length === 0, 'nothing at all');
b = bill({ invoiceNo: 'SW-2026-04177' });
x = run([b], [row('2026-10-14', -8635, N, 'SW 2026 0 4177')]);
ok(kinds(x) === 'one3' && x.v[b.id].state === 'paid' && x.v[b.id].late === 0, 'number and amount are sure');
x = run([b], [row('2026-10-20', -8635, N, 'SW-2026-04177')]);
ok(x.v[b.id].state === 'paid' && x.v[b.id].late === 5, 'late');
x = run([b], [row('2026-10-14', -8635, N, 'Strom')]);
ok(kinds(x) === 'one2' && x.v[b.id].state === 'check', 'amount and name only: a proposal, not a fact');
x = run([b], [row('2026-10-14', -8635, N, 'Strom')], { sure: { [x.m.ties[0].id]: true } });
ok(x.v[b.id].state === 'paid', 'confirmed by the user');
x = run([b], [row('2026-10-14', -8635, N, 'Strom')], { cut: { [b.id + '~' + x.j.txs[0].key]: true } });
ok(kinds(x) === '' && x.v[b.id].state === 'missing', 'cut by the user');
x = run([b], [row('2026-10-14', -8635, 'Muster Logistik GmbH', 'x')]);
ok(kinds(x) === '', 'same amount, somebody else');
x = run([b], [row('2026-10-14', 8635, N, 'SW-2026-04177')]);
ok(kinds(x) === '' && x.v[b.id].state === 'missing', 'a credit pays nothing');
x = run([bill({ currency: 'CHF', invoiceNo: 'SW-2026-04177' })], [row('2026-10-14', -8635, N, 'SW-2026-04177')]);
ok(kinds(x) === '', 'other currency');
b = bill({ iban: I });
x = run([b], [row('2026-10-14', -8635, 'PayPal', '', { iban: I })]); ok(kinds(x) === 'one3', 'IBAN and amount');
x = run([b], [row('2026-09-10', -8635, N, '', { iban: I })]); ok(kinds(x) === '', 'paid before the bill existed');
b = bill({ invoiceNo: 'SW-2026-04177', iban: I });
x = run([b], [row('2026-10-14', -8635, 'Fremder Name', 'SW-2026-04177', { iban: 'DE23700202700015151515' })]);
ok(kinds(x) === 'one2' && x.m.ties[0].why.some((w) => w.code === 'iban_other'), 'right number, other account and other name: ask');

/* monthly bills of one amount: each to its month, the hole stays a hole */
const months = ['01', '02', '03', '04'].map((m) => bill({ date: '2026-' + m + '-01', due: '2026-' + m + '-10', iban: I }));
x = run(months, ['01', '02', '04'].map((m) => row('2026-' + m + '-09', -8635, N, 'Abschlag', { iban: I })), { from: '2026-01-01' });
eq(months.map((q) => x.v[q.id].state), ['paid', 'paid', 'missing', 'paid'], 'twins by date');
c = [bill({}), bill({})];
x = run(c, [row('2026-10-14', -8635, N, '')]);
ok(x.m.ties.length === 1 && x.m.ties[0].level === 2 && x.m.ties[0].why.some((w) => w.code === 'rival'), 'a tie between two bills is never sure');
x = run([bill({ sender: null }), bill({ sender: null })], [row('2026-10-14', -8635, null, '')]);
ok(x.m.ties.length === 0, 'amount only, two candidates: nothing');

/* several at once */
c = [bill({ amount: 1000, invoiceNo: 'RE-10001' }), bill({ amount: 2500, invoiceNo: 'RE-10002' }), bill({ amount: 700, invoiceNo: 'RE-10003', kind: 'credit' })];
x = run(c, [row('2026-10-14', -2800, N, 'RE-10001, RE-10002 abzgl. RE-10003')]);
ok(kinds(x) === 'group3' && x.v[c[1].id].state === 'paid' && x.v[c[1].id].payments[0].of === 2800, 'collective payment minus credit note');
x = run(c.slice(0, 2), [row('2026-10-14', -3000, N, 'RE-10001 RE-10002')]);
ok(x.m.hints[0].code === 'multi' && x.m.hints[0].diff === -500 && x.v[c[0].id].state === 'check', 'quotes two, adds up to none');
c = [1000, 2500, 4100].map((a) => bill({ amount: a, iban: I }));
x = run(c, [row('2026-10-14', -3500, N, 'div. Rechnungen', { iban: I })]);
ok(kinds(x) === 'group2' && x.v[c[2].id].state === 'missing' && x.v[c[0].id].state === 'check', 'only one selection fits: proposal');
c = [1000, 2000, 1500, 1500].map((a) => bill({ amount: a, iban: I }));
ok(kinds(run(c, [row('2026-10-14', -3000, N, '', { iban: I })])) === '', 'two selections fit: silent');
b = bill({ amount: 30000, invoiceNo: 'RE-20001' });
x = run([b], ['10', '11', '12'].map((m) => row('2026-' + m + '-05', -10000, N, 'Rate RE-20001')));
ok(kinds(x) === 'parts3' && x.v[b.id].state === 'paid' && x.v[b.id].at === '2026-12-05', 'instalments with the number');
b = bill({ amount: 30000, iban: I });
ok(kinds(run([b], ['10', '11', '12'].map((m) => row('2026-' + m + '-05', -10000, N, 'Rate', { iban: I })))) === 'parts2', 'equal instalments without the number');
b = bill({ amount: 30000, invoiceNo: 'RE-20001', payments: [{ date: '2026-08-05', amount: 20000, kind: 'pay' }] });
x = run([b], [row('2026-10-05', -10000, N, 'Rate RE-20001')]);
ok(x.v[b.id].state === 'paid' && x.v[b.id].fresh.length === 1, 'last instalment after earlier ones were saved');

/* differences */
b = bill({ amount: 10000, invoiceNo: 'RE-30001' });
x = run([b], [row('2026-10-05', -9800, N, 'RE-30001')]); ok(x.v[b.id].state === 'short' && x.v[b.id].diff === -200, 'too little');
x = run([b], [row('2026-10-05', -9800, N, 'RE-30001')], { fine: { [b.id]: true } }); ok(x.v[b.id].state === 'accepted', 'accepted by the user');
x = run([b], [row('2026-10-05', -10500, N, 'RE-30001')]); ok(x.v[b.id].state === 'over' && x.v[b.id].diff === 500, 'too much');
b = bill({ amount: 10000, invoiceNo: 'RE-30001', discounts: [{ permille: 20, days: 10 }] });
x = run([b], [row('2026-10-09', -9800, N, 'RE-30001')]); ok(x.v[b.id].state === 'accepted' && x.v[b.id].disc && kinds(x) === 'one3', 'printed cash discount, in time');
x = run([b], [row('2026-10-25', -9800, N, 'RE-30001')]); ok(x.v[b.id].state === 'short' && x.m.ties[0].why.some((w) => w.code === 'discount_late'), 'discount taken too late');

/* twice, and back again */
b = bill({ invoiceNo: 'RE-40001', iban: I });
x = run([b], [row('2026-10-05', -8635, N, 'RE-40001'), row('2026-10-12', -8635, N, 'RE-40001')]);
ok(kinds(x) === 'one3,twice3' && x.v[b.id].state === 'twice' && x.v[b.id].diff === 8635, 'paid twice');
x = run([b], [row('2026-10-05', -8635, N, 'RE-40001'), row('2026-10-05', -8635, N, 'RE-40001')]);
ok(x.v[b.id].state === 'twice', 'twice on one day in one file');
x = run([b], [row('2026-10-05', -8635, N, 'RE-40001'), row('2026-10-12', -8635, N, 'RE-40001'), row('2026-10-20', 8635, N, 'RE-40001 Erstattung')]);
ok(x.v[b.id].state === 'paid', 'twice, one came back');
x = run([b], [row('2026-10-05', -8635, N, 'RE-40001', { iban: I }), row('2026-10-07', 8635, N, '', { iban: I, type: 'Retoure', text: 'Rücklastschrift' })]);
ok(kinds(x) === 'one3,back3' && x.v[b.id].state === 'returned', 'returned debit: open again');
b = bill({});
x = run([b], [row('2026-10-05', -8635, N, 'Kundennr 5'), row('2026-10-09', -8635, N, 'Kundennr 5')]);
ok(kinds(x).includes('twice2') || x.m.ties.length === 1, 'same words, days apart: at most a question');
b = bill({ invoiceNo: 'RE-40002', iban: I });
x = run([b], [row('2026-10-05', -8635, N, 'RE-40002'), row('2026-11-05', -8635, N, 'RE-40099', { iban: I })]);
ok(x.v[b.id].state === 'paid', 'the next bill of the same amount is not a second payment');
b = bill({ invoiceNo: 'RE-40003', paid: true, payments: [{ date: '2026-08-05', amount: 8635, kind: 'pay' }] });
x = run([b], [row('2026-10-05', -8635, N, 'RE-40003')]);
ok(x.v[b.id].state === 'twice', 'first payment confirmed from an older export');
x = run([Object.assign(b, { payments: [{ date: '2026-10-05', amount: 8635, kind: 'pay' }] })], [row('2026-10-05', -8635, N, 'RE-40003')]);
ok(kinds(x) === 'known3' && x.v[b.id].state === 'paid' && !x.v[b.id].fresh.length, 'the same export again changes nothing');
ok(run([bill({ kind: 'receipt', due: null, sender: 'Kiosk', amount: 350 })], [row('2026-10-02', -350, 'Kiosk', ''), row('2026-10-02', -350, 'Kiosk', '')]).m.ties.length <= 1, 'two coffees are two coffees');

/* nothing is called open beyond the export */
b = bill({ date: '2026-10-01', due: '2026-10-15' });
const state = (from, to) => run([b], [row('2026-10-05', -1, 'x', '')], { from, to }).v[b.id].state;
eq([state('2026-10-01', '2026-10-20'), state('2026-10-02', '2026-12-31'), state('2026-09-01', '2026-10-19')], ['missing', 'early', 'later'], 'period');
x = run([b], [], { files: [{ account: 'A', from: '2026-09-01', to: '2026-10-05', rows: [] }, { account: 'B', from: '2026-10-05', to: '2026-12-31', rows: [] }] });
ok(x.v[b.id].state !== 'missing', 'two halves of two accounts prove nothing');
x = run([b], [], { files: [{ account: 'A', from: '2026-09-01', to: '2026-10-05', rows: [] }, { account: 'A', from: '2026-10-06', to: '2026-12-31', rows: [] }] });
ok(x.v[b.id].state === 'missing' && x.j.cover.length === 1, 'two halves of one account do');
eq([bill({ elsewhere: true }), bill({ kind: 'paper' }), bill({ date: null, due: null }), bill({ paid: true })].map((q) => run([q], []).v[q.id].state), ['elsewhere', 'quiet', 'quiet', 'done'], 'never claimed open');

/* files that overlap, own accounts, leftovers */
const f1 = { account: 'DE46100500001234567890', from: '2026-10-01', to: '2026-10-31', rows: [row('2026-10-05', -500, 'Kiosk', 'a'), row('2026-10-05', -500, 'Kiosk', 'a')] };
x = run([], [], { files: [f1, Object.assign({}, f1, { rows: f1.rows.concat(row('2026-10-06', -700, 'Bar', 'b')) })] });
ok(x.j.txs.length === 3, 'overlap counts once, equal bookings of one file stay');
x = run([bill({ amount: 50000, iban: 'DE51500105175400001111' })], [], { files: [{ account: 'DE46100500001234567890', from: '2026-10-01', to: '2026-10-31', rows: [row('2026-10-05', -50000, 'Anna', 'Übertrag', { iban: 'DE51500105175400001111' })] }, { account: 'DE51500105175400001111', from: '2026-10-01', to: '2026-10-31', rows: [] }] });
ok(x.m.ties.length === 0 && PE.strangers(x.j.txs, x.m, []).length === 0, 'between own accounts');
c = [bill({ amount: 1 })];
x = run(c, [row('2026-10-05', -900, N, 'z'), row('2026-10-06', -5000, 'Kiosk', ''), row('2026-10-07', -5000, 'KIOSK', ''), row('2026-10-08', -20000, 'Geldautomat', 'Bargeldauszahlung')]);
const g = PE.strangers(x.j.txs, x.m, c);
eq(g.map((q) => [q.name, q.sum, q.txs.length, q.known]), [[N, 900, 1, N], ['Kiosk', 10000, 2, null]], 'payments without a bill, known senders first, no cash');
ok(PE.late(PE.day('2026-10-19'), PE.day('2026-10-17')) === 0 && PE.late(PE.day('2026-10-20'), PE.day('2026-10-17')) === 3 && PE.late(PE.day('2027-01-02'), PE.day('2026-12-30')) === 3, 'weekend and year end');

/* a big account stays quick */
const many = []; for (let i = 0; i < 3000; i++) { many.push(bill({ amount: 1000 + i % 400, invoiceNo: 'RX-' + (100000 + i), iban: I, date: PE.fromDay(20000 + i % 700), due: null })); }
const rows = []; for (let i = 0; i < 8000; i++) { rows.push(row(PE.fromDay(20000 + i % 700), -(1000 + i % 500), 'Firma ' + i % 300, i % 3 ? 'Einkauf ' + i : 'RX-' + (100000 + i % 3000))); }
const t0 = Date.now(); x = run(many, rows, { from: '2024-01-01' }); PE.strangers(x.j.txs, x.m, many);
const ms = Date.now() - t0; ok(ms < 8000, 'big account took ' + ms + ' ms');

module.exports = { ok, eq };
if (fs.existsSync(path.join(root, 'js/pf-paid.js'))) {
  const PA = require(path.join(root, 'js/pf-paid.js'));
  const S = require(path.join(root, 'js/pf-i18n.js'));
  const keys = Object.keys(S.en).filter((k) => /^(pa_|sub_paid$|nvd_paid$)/.test(k));
  ok(keys.length > 80, 'strings are there');
  for (const l of ['de', 'it']) { for (const k of keys) { const ph = (v) => String((v || '').match(/\{[a-z]+\}/g) ? v.match(/\{[a-z]+\}/g).sort() : ''); ok(S[l][k] && ph(S.en[k]) === ph(S[l][k]), l + ' ' + k); } }
  const src = fs.readFileSync(path.join(root, 'js/pf-paid.js'), 'utf8');
  for (const m of src.matchAll(/[^\w.]t\('(pa_[a-z0-9_]*[a-z0-9])'/g)) { ok(S.en[m[1]], 'string ' + m[1]); }
  ok(!/innerHTML\s*=\s*[^'\s]|localStorage|sessionStorage|console\./.test(src + fs.readFileSync(path.join(root, 'js/pf-paid-engine.js'), 'utf8')), 'no html from data, nothing stored or logged');
  if (PA.test) { PA.test(ok, eq); }
}
console.log((failed ? 'FAILED' : 'OK') + ': paid ' + checks + ' checks, ' + failed + ' failed (big account ' + ms + ' ms)');
process.exit(failed ? 1 : 0);
