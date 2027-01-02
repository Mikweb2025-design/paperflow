# Payments: QR, EPC, bank statements, matching, duplicates

Pure PHP in `lib/Domain` (no OCP), plus one browser script. Tests: `php tests/run.php` (classes below) and
`node tests/frontend/qr.test.js`. Fixtures (fictional data only): `tests/fixtures/payments/`.

| File | Purpose |
|---|---|
| `lib/Domain/QrEncoder.php` | QR Code model 2, byte mode, versions 1-40, ECC L/M/Q/H, Reed-Solomon, 8 masks with penalty scoring, crisp SVG |
| `js/pf-qr.js` | Same encoder in JS (`window.PFQR`, CommonJS in node), same matrix and SVG as PHP, animated build-up |
| `lib/Domain/Epc.php` | EPC069-12 SEPA credit-transfer payload (GiroCode / QR-Bonifico) with validation codes |
| `lib/Domain/BankStatement.php` | Statement text (PDF), CSV and camt.053 XML -> transactions |
| `lib/Domain/PaymentMatcher.php` | Transactions <-> open invoices, scored, one-to-one, with reasons |
| `js/pf-paid-engine.js` | "Paid?": CSV, CAMT and MT940 reader plus matcher that runs in the browser only (`tests/frontend/paid.test.js`) |
| `lib/Domain/PaidCheck.php` | "Paid?": facts of a bill for the browser, validation and settlement of confirmed payments (`paid_tx`) |
| `lib/Domain/Duplicates.php` | Duplicate documents: hash, invoice number, amount+date, near-identical text (MinHash) |

`BankStatement` + `PaymentMatcher` + `Duplicates` supersede `BankMatch::lines/match/duplicateOf` (still there, untouched).

## QrEncoder

```php
$qr  = QrEncoder::encode(string $bytes, string $ecc = 'M', int $minVersion = 1, int $maxVersion = 40, ?int $mask = null);
// ['version' => 7, 'ecc' => 'M', 'mask' => 3, 'size' => 45, 'modules' => [[1,0,...], ...]]  modules[y][x], 1 = dark
$svg = QrEncoder::toSvg($qr, int $scale = 4, int $quiet = 4, string $fg = '#000', string $bg = '#fff', string $title = '');
$svg = QrEncoder::svg(string $data, int $scale = 4, string $ecc = 'M', string $title = '');
QrEncoder::capacity(13, 'M');   // 331 bytes = EPC maximum
QrEncoder::rows($qr);           // ["1111111010...", ...] for fixtures/debugging
```

- Throws `InvalidArgumentException` when the data does not fit `maxVersion`.
- SVG: `viewBox` in modules, one `<path>` with horizontal runs merged, `shape-rendering="crispEdges"`, white quiet zone of 4 modules, optional `<title>`/`aria-label` (escaped).
- Verified bit for bit against python-qrcode with forced masks (8 inputs, v1-v13, all fixtures in `qr-vectors.json`), and decoded with OpenCV (`tests/fixtures/payments/qr_decode.py`; the test skips itself when python3+cv2 are missing).

## js/pf-qr.js

```js
var qr = PFQR.encode(textOrBytes, 'M');            // same object as PHP
PFQR.toSvg(qr, 4, 4, '#000', '#fff', 'GiroCode');  // identical string to QrEncoder::toSvg
PFQR.render(el, qr, { scale: 5, duration: 900, fg: 'currentColor', animate: true }).then(function (svg) { ... });
PFQR.schedule(qr, 900);   // [[x, y, delayMs], ...] pure, tested
```

`render()` draws finders/timing/alignment first, then the data modules pop in along a diagonal sweep from the
top-left (Web Animations API, scale 0.2 -> 1.15 -> 1), and finally swaps the per-module rects for the single crisp
path. `prefers-reduced-motion` or `animate: false` renders the final SVG at once. Add `pf-qr` to the scripts loaded
by `PageController` to use it; nothing loads it yet. Server-rendered SVG (`doc.epc.svg`) stays the source of truth;
the JS version is for live preview (e.g. while the user edits amount/reference) and for the animation.

## Epc

```php
$b = Epc::build(['name' => ..., 'iban' => ..., 'amount' => 8635 /* cents, optional */, 'currency' => 'EUR',
                 'bic' => '', 'reference' => '', 'text' => '', 'purpose' => '', 'info' => '']);
// ['ok' => bool, 'payload' => ?string, 'errors' => [...], 'warnings' => [...], 'fields' => [bic,name,iban,amount,purpose,reference,text,info]]
$b = Epc::fromDocument($doc, $text = '', $label = 'Rechnung');  // correspondent/payee, iban, amount, currency, invoiceNo, bic (or BIC read from $text)
$q = Epc::qr($b, 5);           // ['payload', 'svg', 'version'] or null; QR version <= 13, ECC M
Epc::parse($payload);          // fields back (round trip)
Epc::rfValid('RF18 5390 0754 7034');  // ISO 11649
Epc::payload(...); Epc::bic($text);  // old helpers, unchanged signatures
```

Payload: `BCD / 002 / 1 / SCT / BIC / name / IBAN / EUR12.34 / purpose / RF-reference / text / info`, trailing
empty lines dropped, max 331 bytes. A valid RF creditor reference goes into the structured field, anything else into
the unstructured text (they are exclusive).

Error codes (no payload): `iban_missing`, `iban_invalid`, `name_missing`, `currency_not_eur`, `amount_too_small`
(< 0.01), `amount_too_large` (> 999999999.99), `bic_invalid`, `purpose_invalid`, `payload_too_long`.
Warnings (payload still made): `name_truncated` (>70), `text_truncated` (>140), `info_truncated` (>70),
`reference_and_text`. Suggested i18n keys: `epc_err_<code>`, `epc_warn_<code>`.

## BankStatement

```php
$r = BankStatement::parse(string $content, ?string $statementDate = null);
// ['format' => 'text'|'csv'|'camt', 'bank' => 'sparkasse'|'volksbank'|'ing'|'dkb'|'commerzbank'|'n26'|'intesa'|'unicredit'|'fineco'|null,
//  'iban' => own account IBAN|null, 'transactions' => [tx, ...]]
// tx = ['date' => 'Y-m-d', 'valueDate' => ?'Y-m-d', 'amount' => -8635 /* signed cents, debit < 0 */, 'currency' => 'EUR',
//       'counterparty' => ?string, 'iban' => ?string, 'reference' => ?string, 'text' => full booking text (one line)]
BankStatement::parseText($text, $date); BankStatement::parseCsv($csv); BankStatement::parseCamt($xml);  // each ['iban', 'transactions']
BankStatement::detectFormat($content); BankStatement::detectBank($text); BankStatement::ibans($text);
```

Text (from `PdfText` / OCR): a booking starts with a date (`dd.mm.yyyy`, `dd.mm.yy`, `dd.mm.`, `dd/mm/yyyy`) at the
left margin, optionally a value date, and an amount; the following indented lines (up to 10) are its booking text.
Sign: explicit (`-86,35`, `86,35-`, `86,35 S` / `H`, `+45,00€`) > debit/credit column under a header like
`Soll Haben`, `Belastung Gutschrift`, `Addebiti Accrediti`, `Uscite Entrate` > booking keywords (Lastschrift,
Gutschrift, Addebito, Accredito, Bonifico a vostro favore ...) > credit. Balance lines (alter/neuer Kontostand,
Saldo iniziale/finale, Übertrag, page footers) are skipped; "Saldo fattura" in a booking text is not. Year of
`dd.mm.` dates comes from `$statementDate` or the latest full date in the text (December bookings on a January
statement go to the previous year). Reference: `SVWZ+`/`SVWZ:`, labels (Verwendungszweck, Referenz, Causale, Rif.),
else the free text after the payee line minus IBAN/BIC/mandate lines.

CSV: `;`, tab or `,`; preamble lines skipped (ING); German/Italian/English headers (Buchungstag, Valuta,
Beguenstigter/Zahlungspflichtiger, Kontonummer/IBAN, Verwendungszweck, Betrag, Soll/Haben, Data contabile,
Addebiti/Accrediti, Descrizione, Causale, ...); Windows-1252 converted; `Auftragskonto` = own IBAN.
camt.053: any `.001.xx` namespace, `CdtDbtInd`, reversals, batch entries split per `TxDtls`, `Ustrd` joined,
structured `CdtrRefInf/Ref`, `Ultmt*` names preferred; loaded with `LIBXML_NONET`, no entity expansion.

## PaymentMatcher

```php
$r = PaymentMatcher::match(array $transactions, array $invoices, array $options = []);
// invoices: ['id', 'amount' (cents > 0), 'currency', 'invoiceNumber' (or 'invoiceNo'), 'correspondent', 'iban', 'dueDate' (or 'due'), 'date', 'direction' => 'payable'|'receivable']
// ['matches' => [['invoiceId', 'tx' => index, 'transaction', 'score' => 0..1, 'confidence' => 'high'|'medium'|'low',
//                 'reasons' => [['code' => 'amount', 'weight' => 0.4], ['code' => 'name', 'weight' => 0.2, 'detail' => 0.98], ...]]],
//  'ambiguous' => [['tx', 'candidates' => [invoiceIds], 'score']], 'unmatchedTransactions' => [index], 'unmatchedInvoices' => [id]]
PaymentMatcher::score($tx, $invoice); PaymentMatcher::nameSimilarity($a, $b); PaymentMatcher::normalizeName($n);
PaymentMatcher::numberMatch($invoiceNo, $text); PaymentMatcher::jaroWinkler($a, $b);
```

| reason code | weight | when |
|---|---|---|
| `amount` | 0.40 | paid amount = invoice amount |
| `amount_close` | 0.15 | paid less by <= 2,00 or <= 3 % (fees, Skonto) |
| `invoice_number` | 0.35 | invoice number in reference/text, separators ignored (short pure numbers must stand alone) |
| `invoice_number_partial` | 0.20 | its longest digit run (>= 4, not a year) stands alone in the text |
| `iban` | 0.25 | transaction IBAN = invoice IBAN |
| `name` / `name_similar` | 0.20 x sim / 0.10 | payee vs correspondent: legal forms (GmbH, AG, S.r.l., S.p.A., Ltd ...) and accents removed, Jaro-Winkler, word overlap, per-word Levenshtein (OCR typos), or all name words in the booking text |
| `name_mismatch` | -0.15 | a payee is given and clearly someone else |
| `date` | 0.10 / 0.05 | booking within 45 days before .. 60 days after due date (<= 7 days: full) |

Hard rules: direction (payables need debits, `direction: receivable` needs credits), same currency, not booked more
than 10 days before the invoice date, and never on name/IBAN alone (amount, almost-amount or invoice number needed).
`minScore` 0.5 (amount + date of a unique bill is still proposed, as `low`). Confidence: high >= 0.8, medium >= 0.6.
Assignment: greedy by score (ties: closest to due date), one transaction per invoice and vice versa; if another
free pair for the same transaction/invoice is within 0.05 and the score < 0.8 the pair goes to `ambiguous`.

## Duplicates

```php
Duplicates::find($doc, $others, 0.8);   // [['id', 'score', 'reasons' => [['code' => 'same_invoice', 'detail' => '2026/117'], ...]]]
Duplicates::groups($docs, 0.8);         // [['original' => id, 'copies' => [ids], 'score', 'reasons' => ['same_text', ...]]]
Duplicates::compare($a, $b);            // null or ['score', 'reasons']
Duplicates::signature($text);           // 684-char base64 MinHash (128 x 31 bit), '' for very short texts
Duplicates::minhash($text); Duplicates::similarity($sigA, $sigB); Duplicates::jaccard($textA, $textB); Duplicates::pack/unpack
```

Document: `id, created?, correspondent, invoiceNo, amount, date, hash? (file content), text? or signature?`.
Codes: `same_file` 1.0, `same_invoice` (same correspondent + number) 0.95, `same_amount_date` (same correspondent)
0.85, `same_text` 0.80-0.90 (word 3-shingles, estimated Jaccard >= 0.85). A different invoice number or amount on
both sides vetoes `same_text` below 0.98 (on the sample archive monthly bills of one supplier reach at most 0.72,
an OCR re-scan 0.94). `groups()` compares only pairs sharing a blocking key (correspondent+number,
correspondent+amount+date, hash) or one of 32 LSH bands, so it stays fast on thousands of documents. The original
is the oldest (`created`, else smallest id).

## What the owner needs to wire

DB (`oc_paperflow_docs`, existing columns marked *):
- `paid`* / `paid_at`* (booking date) / `paid_ref`* (`reference` or a short "IBAN · counterparty") set when a match is confirmed.
- `paid_tx` TEXT (optional): JSON of the matched transaction (date, amount, counterparty, reference) for the detail view and undo.
- `dup_of`* : set from `Duplicates::find()` on new documents (score >= 0.85 automatically, 0.8-0.85 as a suggestion).
- `minhash` VARCHAR(684) (optional): `Duplicates::signature($text)` at processing time, so duplicate checks do not need the texts.
- `file_hash` VARCHAR(64) (optional): sha256 of the file for `same_file`.
- `oc_paperflow_statements` (optional): `id, uid, file_id, bank, iban, period_from, period_to, imported_at` + `tx_hash` per transaction
  (sha1 of date|amount|iban|reference) to avoid importing the same booking twice.

Routes (suggestion):
- `POST /api/statements/parse` `{fileId}` or upload -> `BankStatement::parse(PdfText or file content)` + `PaymentMatcher::match(tx, open invoices)` -> proposals (nothing written).
- `POST /api/payments/confirm` `{docId, tx}` -> `paid=1, paid_at=tx.date, paid_ref, paid_tx`; `POST /api/payments/{docId}/undo`.
- `GET /api/docs/{id}/epc` (already inside `doc()` as `epc`) and optionally `POST /api/epc/preview` `{name, iban, amount, reference}` -> `Epc::build()` errors for live validation.
- `GET /api/duplicates` -> `Duplicates::groups(docs)`; `POST /api/docs/{id}/not-duplicate` (clear `dup_of`, remember the pair).
- Automatic: when a document of type `bank` is processed, run parse + match and notify "3 invoices look paid".

## UI suggestions

- **QR panel on the invoice detail** (exists as `PF.epcBlock`): render with `PFQR.render(el, PFQR.encode(payload), {scale: 5})` for the
  sweep animation on first open, server SVG as fallback; show `warnings` (truncated name/text) under the code;
  "Mark as paid" button -> confirm route; after paying, the QR collapses into a green check.
- **Matches view** after importing a statement: two columns, bookings left, open invoices right; each proposal is a
  card with the reason chips (`amount`, `invoice no.`, `IBAN`, `name 98 %`, `date`) and the confidence colour;
  "Accept" makes the booking card slide over and click into place on the invoice (FLIP transform + small scale
  bounce, 250 ms), then both fade into a "paid" stack; "Accept all high" for the batch. `ambiguous` entries get a
  picker with the candidates; unmatched bookings stay greyed out at the bottom.
- **Duplicates**: banner on the copy ("Looks like a copy of ... · same invoice no.") with Keep both / Delete copy;
  a review list from `groups()` side by side with the original.

## Limitations

- Text statements: one transaction per booking line with an amount; layouts that print the amount on a later line
  than the date are not supported (N26/ING variants in the fixtures are); single-spaced OCR without column gaps
  leaves the reference glued to the payee (the full `text` is always kept, and the matcher searches it).
- Debit/credit columns need the header line in the same text; without it and without signs the booking keywords decide.
- QR: byte mode only (no numeric/alphanumeric/Kanji segments, so codes are a bit denser than optimal), no ECI header (EPC needs none).
- PaymentMatcher is greedy, not a global optimum (Hungarian); in practice ties are routed to `ambiguous` instead.
- No real bank documents were used: all fixtures are synthetic.
