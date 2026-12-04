# Mega domain: Savings, Retention, StackSplit, YearStory

Pure PHP in `lib/Domain` (namespace `OCA\Paperflow\Domain`), no Nextcloud dependencies, tests in `tests/Domain/*Test.php` (`php tests/run.php`).
All money is integer cents. Dates are `YYYY-MM-DD`. **None of this is legal, tax or financial advice**; every card and table row is a hint derived from the user's own documents.

## Record shapes

Document record (the same shape as `Recurrence`, `Cashflow`, `Stats`):

```json
{"id": 42, "type": "invoice", "correspondent": "Stadtwerke Nordhafen GmbH", "date": "2026-11-03", "amount": 9200, "currency": "EUR",
 "paid": false, "paidAt": null, "due": "2026-12-15", "dueKind": "payment", "text": "...", "category": "Strom", "pages": 2, "size": 183422,
 "legalHold": false, "contractEnd": null, "warrantyEnd": null, "taxRelevant": false, "matched": false, "direction": "out"}
```

Optional fields used by this module: `category` (free text; used for overlap/utility detection and money categories), `pages`, `size` (bytes), `paidAt`,
`legalHold`, `contractEnd`/`insuranceEnd`, `warrantyEnd`, `taxRelevant`, `matched`/`matchedPayment` (credit note was matched to a payment), `direction` (`in` = money received).
`subscriptions` is the result of `Recurrence::analyze()` (or just its `items`).

## 1. Savings

`Savings::find(array $docs, array $subscriptions, string $today, array $opts = []): array`

```json
{"total": {"perYearCents": 3600, "oneOffCents": 2000, "items": 2}, "currency": "EUR",
 "cards": [{"id": "029b828196db", "kind": "early_payment_discount", "titleKey": "savings.early_payment_discount.title",
   "explainKey": "savings.early_payment_discount.explain",
   "params": {"name": "Muster GmbH", "pct": 2.0, "deadline": "2026-12-12", "daysLeft": 8, "amountCents": 100000, "savingCents": 2000, "payCents": 98000, "currency": "EUR"},
   "evidenceDocIds": [5], "yearlyCents": null, "confidence": "high",
   "actions": [{"kind": "open_document", "params": {"docId": 5}}, {"kind": "pay_now", "params": {"docId": 5, "amountCents": 98000}}, {"kind": "add_reminder", "params": {"date": "2026-12-12"}}],
   "dismissible": true}]}
```

Card id = first 12 hex chars of `sha1(kind|key)`, where key is built from the evidence (subscription id + change date, document id + due date, category + senders ...), so it is stable across calls and a dismissal persists.
Cards are sorted by `yearlyCents` (desc, nulls last), confidence, id. `total.perYearCents` and `oneOffCents` ignore low-confidence cards. Amounts of other currencies than the archive's main currency never count.

Options: `dismissed` (card ids to hide), `cancelWindow` (30 days), `cancelMinYearly` (12000 cents), `overdueSoonDays` (3), `highBillPct` (130), `highBillMinHistory` (3),
`payments` (list of `{date, amount}` incoming payments to match credit notes), `cancelled` (subscription ids whose cancellation was sent).

| kind | Trigger | yearlyCents | Confidence |
|---|---|---|---|
| `price_increase` | active subscription whose last bill rose >= 1 % within 365 days (from `Recurrence`) | `delta x periodsPerYear` | high (>= 4 bills, regular, fixed price), else medium |
| `overlap` | 2+ different senders of the same insurance type (liability, household, car, legal, accident, life, travel, pet, building) or 2+ streaming / telecom subscriptions | cheapest member's yearly cost for insurance; `null` for streaming/telecom | medium (insurance), low (streaming/telecom) |
| `early_payment_discount` | unpaid invoice whose text has Skonto terms ("2 % Skonto bei Zahlung bis 12.12.2026", "sconto 3% entro il ...", "2% cash discount within 10 days") with the deadline still ahead; 0 < pct <= 10 | `null` (one-off, `params.savingCents`) | high |
| `overdue_fee_risk` | unpaid bill with payment due date past or within `overdueSoonDays` | `null` | high (<= 30 days late or not yet due), medium (31-90), low (> 90, probably stale) |
| `cancellation_window` | contract's `cancelBy` within `cancelWindow` days and (yearly cost >= `cancelMinYearly` or price hike) | price-hike effect or `null` (cancelling is the user's choice) | high if auto-renewing, else medium |
| `unmatched_credit` | document with Gutschrift / credit note / rimborso / refund / negative amount, 14-180 days old, no `matched`, no incoming payment of the same amount within 60 days | `null` | medium (amount known), low |
| `high_bill` | latest utility bill (category or sender looks like energy/water/gas) of the last 90 days > 130 % of the average of up to 12 earlier bills (>= 3); skipped if a bill ~1 year ago was about as high (seasonal) or if the sender already has a price-increase card | `null` | medium (>= 6 bills), low |

Actions are plain `{kind, params}`; the app maps kinds to UI (`open_document`, `open_subscription`, `open_subscriptions`, `cancel_letter`, `compare_offers`, `pay_now`, `mark_paid`, `add_reminder`, `match_payment`, `mark_matched`, `review_coverage`, `check_meter_reading`).

`Savings::summarize(array $dismissed, array $saved, array $cards = []): array`: `dismissed` = card ids, `saved` = `[{id, cents, date}]` the user marked as done.
Returns `{dismissed, saved, savedCents, savedByYear: {"2026": 3600}, open, openPerYearCents}` (open only if `$cards` is passed).

`Savings::skontoTerms(string $text, ?string $docDate): ?{pct, date}` is public for reuse.

## 2. Retention

`Retention::assess(array $doc, array $opts): array`, `opts`: `country` (`DE|AT|CH|IT|generic`, default generic), `context` (`private|business`, default private), `today`, `soonDays` (365),
`minimum` (use `minYears` of private guidance rules), `rules` (partial table overlay, same shape as `table()`).

```json
{"keepUntil": "2026-12-31", "status": "soon", "noteKey": "retention.note.soon", "ruleKey": "retention.DE.business.invoice",
 "years": 8, "basis": "yearEnd", "binding": true, "country": "DE", "context": "business", "legalHold": false}
```

Status: `keep` (more than `soonDays` left, no end known, no rule, legal hold), `soon`, `removable` (keepUntil strictly before today), `forever`.
**The period runs from the end of the calendar year of the document date**: `keepUntil = 31 Dec of (year(date) + years)`; a document of 2018-01-01 or 2018-12-31 with 8 years is kept until 2026-12-31 and removable on 2027-01-01.
Basis `contractEnd` uses the end year of the contract (`contractEnd`/`insuranceEnd`); without it the document is kept (`retention.note.contractRunning`). Basis `warrantyEnd` uses `warrantyEnd` (else date + `years`). A known `warrantyEnd` also extends the retention of any other type (the receipt). `taxRelevant` invoices/receipts/bank statements use the `tax` rule. `legalHold: true` always yields `keep` with `retention.note.legalHold`.

`Retention::summary(array $docs, string $today, array $opts): array`

```json
{"asOf": "2025-01-01", "disclaimerKey": "retention.disclaimer", "country": "DE", "context": "business", "total": 7,
 "counts": {"keep": 3, "soon": 1, "removable": 3, "forever": 0}, "bytes": {"keep": 0, "soon": 0, "removable": 1420000, "forever": 0},
 "byType": [{"type": "invoice", "count": 5, "bytes": 0, "keep": 1, "soon": 1, "removable": 2, "forever": 0}],
 "removable": [{"id": 2, "type": "invoice", "correspondent": "Alt GmbH", "date": "2013-02-01", "keepUntil": "2021-12-31", "daysOver": 1799, "bytes": 900000, "ruleKey": "retention.DE.business.invoice", "binding": true}],
 "removableBytes": 1420000, "timeline": [{"month": "2026-12", "date": "2026-12-31", "count": 1, "bytes": 100000, "types": {"invoice": 1}}], "nextExpiry": {"month": "2026-12", "date": "2026-12-31", "count": 1, "bytes": 100000, "types": {"invoice": 1}}}
```

`removable` is ranked by size, then days over; `limit` (100) and `timelineMonths` (36) are options. The UI must show `disclaimerKey` prominently and never delete automatically.

`Retention::table()` returns the full data table (`country -> context -> type -> {years, basis, binding, minYears, note, source}`); `Retention::rule()` resolves one rule. Extend with `opts['rules']`.
`AS_OF = 2025-01-01` is the legal state the table describes (Bürokratieentlastungsgesetz IV in force); it is not an automatic update.

### Retention table (generated from `Retention::table()`)

Periods are "years after the end of the calendar year of the document date" (basis `yearEnd`) or after the end year of the contract (basis `contractEnd`).
Where unsure the table errs on the longer side. `unknown` types are always kept.

#### Germany (`DE`)

business

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 8 y | yearEnd | yes | § 147 Abs. 1 Nr. 4 AO, § 257 HGB (Buchungsbelege: 8 years since 1 Jan 2025 via BEG IV; before 10) |
| receipt | 8 y | yearEnd | yes | § 147 Abs. 1 Nr. 4 AO (Buchungsbelege, 8 years since 2025) |
| bank | 8 y | yearEnd | yes | § 147 Abs. 1 Nr. 4 AO (Kontoauszüge as Buchungsbelege) |
| tax | 10 y | yearEnd | yes | § 147 Abs. 1 Nr. 1, 5 AO (Bücher, Aufzeichnungen, Jahresabschlüsse 10 years; Steuerbescheide kept as long as open) |
| contract | 6 y | contractEnd | yes | § 147 Abs. 1 Nr. 2, 3 AO, § 257 HGB (Handels- und Geschäftsbriefe, 6 years after the end of the year) |
| letter | 6 y | yearEnd | yes | § 147 Abs. 1 Nr. 2, 3 AO, § 257 HGB (Handels- und Geschäftsbriefe, 6 years) |
| insurance | 6 y | contractEnd | yes | § 147 Abs. 1 Nr. 2, 3 AO (Geschäftsbriefe, 6 years) |
| payslip | 6 y | yearEnd | yes | § 41 Abs. 1 EStG, § 147 Abs. 1 Nr. 5 AO (Lohnkonto, 6 years) |
| medical | 10 y | yearEnd | guidance | guidance for business-related medical/occupational records |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

private

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 3 y (min 2) | yearEnd | guidance | § 195 BGB (regular limitation 3 years); craftsman invoices: § 14b Abs. 1 S. 5 UStG 2 years; keep longer if tax relevant |
| receipt | 3 y (min 2) | yearEnd | guidance | § 195 BGB, warranty § 438 BGB; keep until warranty ends |
| bank | 6 y (min 3) | yearEnd | guidance | guidance: statements support tax returns (Festsetzungsfrist 4 years + extensions) |
| tax | 10 y (min 6) | yearEnd | guidance | guidance: § 169 AO Festsetzungsfrist 4 years plus extensions; § 147a AO 6 years for high incomes |
| contract | 3 y | contractEnd | guidance | § 195 BGB (limitation 3 years after end of year) |
| letter | no rule (kept) | unknown | guidance | no rule known; kept |
| insurance | 3 y | contractEnd | guidance | § 195 BGB; claims limitation 3 years after the end of the year |
| payslip | forever | forever | guidance | guidance: keep until the pension record (Rentenversicherungsverlauf) is cleared; practically for life |
| medical | forever | forever | guidance | guidance: keep long-term (vaccinations, findings, discharge letters) |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

#### Austria (`AT`)

business

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 7 y | yearEnd | yes | § 132 BAO, § 212 UGB (7 years) |
| receipt | 7 y | yearEnd | yes | § 132 BAO (7 years) |
| bank | 7 y | yearEnd | yes | § 132 BAO (7 years) |
| tax | 7 y | yearEnd | yes | § 132 BAO (7 years) |
| contract | 7 y | contractEnd | yes | § 212 UGB (7 years) |
| letter | 7 y | yearEnd | yes | § 212 UGB (7 years) |
| insurance | 7 y | contractEnd | yes | § 212 UGB (7 years) |
| payslip | 7 y | yearEnd | yes | § 132 BAO, Lohnunterlagen |
| medical | 10 y | yearEnd | guidance | guidance |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

private

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 3 y (min 2) | yearEnd | guidance | § 1489 ABGB (3 years) |
| receipt | 3 y (min 2) | yearEnd | guidance | § 1489 ABGB |
| bank | 7 y (min 3) | yearEnd | guidance | guidance: § 132 BAO 7 years if tax relevant |
| tax | 10 y (min 7) | yearEnd | guidance | guidance: § 207 BAO limitation 5-10 years |
| contract | 3 y | contractEnd | guidance | § 1489 ABGB |
| letter | no rule (kept) | unknown | guidance | no rule known; kept |
| insurance | 3 y | contractEnd | guidance | § 12 VersVG / § 1489 ABGB |
| payslip | forever | forever | guidance | guidance: keep for the pension record |
| medical | forever | forever | guidance | guidance: keep long-term |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

#### Switzerland (`CH`)

business

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 10 y | yearEnd | yes | Art. 958f OR, Art. 70 MWSTG (10 years) |
| receipt | 10 y | yearEnd | yes | Art. 958f OR (10 years) |
| bank | 10 y | yearEnd | yes | Art. 958f OR (10 years) |
| tax | 10 y | yearEnd | yes | Art. 958f OR (10 years) |
| contract | 10 y | contractEnd | yes | Art. 958f OR / Art. 127 OR (10 years) |
| letter | 10 y | yearEnd | yes | practice: business correspondence 10 years |
| insurance | 10 y | contractEnd | yes | Art. 958f OR (10 years) |
| payslip | 10 y | yearEnd | yes | Art. 958f OR (10 years) |
| medical | 10 y | yearEnd | guidance | guidance |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

private

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 5 y (min 5) | yearEnd | guidance | Art. 128 OR (5 years limitation for many claims) |
| receipt | 5 y (min 2) | yearEnd | guidance | Art. 128 OR |
| bank | 10 y (min 5) | yearEnd | guidance | guidance: tax assessments; Art. 127 OR 10 years |
| tax | 10 y (min 6) | yearEnd | guidance | guidance: Steuerunterlagen 10 years |
| contract | 10 y | contractEnd | guidance | Art. 127 OR (10 years general limitation) |
| letter | no rule (kept) | unknown | guidance | no rule known; kept |
| insurance | 5 y | contractEnd | guidance | Art. 46 VVG (2 years) / Art. 128 OR |
| payslip | forever | forever | guidance | guidance: Lohnausweise until retirement (AHV record) |
| medical | forever | forever | guidance | guidance: keep long-term |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

#### Italy (`IT`)

business

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 10 y | yearEnd | yes | art. 2220 Codice civile (10 years), art. 22 DPR 600/1973 |
| receipt | 10 y | yearEnd | yes | art. 2220 c.c. |
| bank | 10 y | yearEnd | yes | art. 2220 c.c. |
| tax | 10 y | yearEnd | yes | art. 2220 c.c., art. 43 DPR 600/1973 (kept longer to be safe) |
| contract | 10 y | contractEnd | yes | art. 2946 c.c. (ordinary limitation 10 years) |
| letter | 10 y | yearEnd | yes | art. 2220 c.c. (corrispondenza) |
| insurance | 10 y | contractEnd | yes | art. 2946 c.c. |
| payslip | 10 y | yearEnd | yes | art. 2220 c.c.; Libro unico del lavoro 5 years minimum, TFR up to 10 (kept longer) |
| medical | 10 y | yearEnd | guidance | guidance |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

private

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 5 y (min 5) | yearEnd | guidance | art. 2948 c.c. (5 years for periodic utility payments), art. 43 DPR 600/1973 for deductions |
| receipt | 5 y (min 5) | yearEnd | guidance | art. 43 DPR 600/1973; keep until warranty ends |
| bank | 6 y (min 5) | yearEnd | guidance | guidance: accertamento 5 years (7 if no return filed) |
| tax | 7 y (min 6) | yearEnd | guidance | art. 43 DPR 600/1973: 5 years from the year after filing, 7 if omitted (rounded up) |
| contract | 10 y | contractEnd | guidance | art. 2946 c.c. (10 years) |
| letter | no rule (kept) | unknown | guidance | no rule known; kept |
| insurance | 2 y | contractEnd | guidance | art. 2952 c.c. (insurance claims 2 years; kept 2 after end) |
| payslip | forever | forever | guidance | guidance: keep for the pension record (INPS) |
| medical | forever | forever | guidance | guidance: keep long-term |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

#### Generic (`generic`)

business

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 10 y | yearEnd | guidance | generic guidance, longest common statutory period |
| receipt | 10 y | yearEnd | guidance | generic guidance |
| bank | 10 y | yearEnd | guidance | generic guidance |
| tax | 10 y | yearEnd | guidance | generic guidance |
| contract | 10 y | contractEnd | guidance | generic guidance |
| letter | 10 y | yearEnd | guidance | generic guidance |
| insurance | 10 y | contractEnd | guidance | generic guidance |
| payslip | 10 y | yearEnd | guidance | generic guidance |
| medical | 10 y | yearEnd | guidance | generic guidance |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

private

| Type | Period | Basis | Binding | Source |
|---|---|---|---|---|
| invoice | 5 y (min 3) | yearEnd | guidance | generic guidance |
| receipt | 5 y (min 3) | yearEnd | guidance | generic guidance |
| bank | 7 y (min 3) | yearEnd | guidance | generic guidance |
| tax | 10 y (min 6) | yearEnd | guidance | generic guidance |
| contract | 3 y | contractEnd | guidance | generic guidance |
| letter | no rule (kept) | unknown | guidance | no rule known; kept |
| insurance | 3 y | contractEnd | guidance | generic guidance |
| payslip | forever | forever | guidance | generic guidance: until the pension record is cleared |
| medical | forever | forever | guidance | generic guidance: long-term |
| warranty | until warranty end (fallback 5 y) | warrantyEnd | guidance | warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years |
| other | no rule (kept) | unknown | guidance | no rule known; kept |

Notes on the German rules (the most important ones): since 1 Jan 2025 (BEG IV) Buchungsbelege (Rechnungen, Belege, Kontoauszüge as Belege) are kept 8 instead of 10 years (§ 147 Abs. 1 Nr. 4 AO, § 257 HGB);
Bücher, Aufzeichnungen, Inventare, Jahresabschlüsse stay at 10 years; Handels- und Geschäftsbriefe at 6 years. The shortening applies to documents whose old period had not ended on 31 Dec 2024.
The retention is suspended (Ablaufhemmung, § 147 Abs. 3 AO) while a tax assessment period is still open, which the table cannot know. Private persons: only craftsman invoices (§ 14b UStG, 2 years) and, above 500,000 EUR income, § 147a AO (6 years) are statutory; the rest is guidance.

## 3. StackSplit

`StackSplit::detect(array $pages, array $opts = []): array`. Page features (provided by the caller from OCR and image analysis):

```json
{"index": 0, "text": "Seite 1 von 2 ...", "inkRatio": 0.12, "words": 180, "hasSeparatorCode": false, "pageXofY": {"x": 1, "y": 2},
 "firstLines": ["Stadtwerke Nordhafen GmbH", "Hafenstraße 1"], "senderGuess": "Stadtwerke Nordhafen GmbH", "dateGuess": "2026-11-03", "amountGuess": 9200, "width": 595, "height": 842}
```

Missing `pageXofY` is parsed from the text ("Seite x von y", "Page x of y", "pagina x di y"; `StackSplit::pageXofY()`).

```json
{"documents": [{"from": 0, "to": 1, "confidence": 0.75, "reasons": ["stack_start", "page_sequence_consistent"], "pages": [0, 1]},
               {"from": 3, "to": 3, "confidence": 0.75, "reasons": ["blank_page"], "pages": [3]}],
 "separators": [2], "uncertain": [], "dropped": [], "duplex": false,
 "boundaries": [{"at": 3, "confidence": 0.75, "reasons": ["blank_page"], "split": true}]}
```

`from`/`to` are page `index` values (inclusive); `separators` are separator sheets (code sheets and blank sheets used as separator); `uncertain` are page indexes that might start a document but did not reach the split threshold;
`dropped` are blank pages removed when `dropBlankBacks` is on.

Signals for "page B starts a new document" and strengths (combined as noisy OR; `weak` ones are multiplied by 0.6 when sender is demonstrably the same and the date is the same or unknown):

| reason | strength | weak |
|---|---|---|
| `separator_code` (code sheet or text "PAPERFLOW SEPARATOR") | 1.0 (always splits) | |
| `page_one_restart` ("1 of N" after anything but a continuing sequence) | 0.8 | |
| `sender_change` (name keys differ, similarity < 60 %) | 0.65 | |
| `new_date_and_sender` (additional) | 0.25 / 0.2 | |
| `letterhead_change` (first two lines, sender unknown) | 0.45 | yes |
| `blank_page` / `multiple_blank_pages` | 0.75 / 0.85 | single blank only |
| `page_size_change` (> 5 % in width or height) | 0.5 | yes |
| `new_date`, `new_amount` (same sender) | 0.2, 0.15 | yes |
| `orphan_page`, `sequence_mismatch` | 0.35, 0.5 | |

A consistent sequence (x+1 of the same y) vetoes any split (`page_sequence_consistent`); only an explicit code sheet overrides it (`overrides_page_sequence`).
Thresholds (`aggressiveness`): `conservative` split >= 0.7, uncertain >= 0.4 (default); `balanced` 0.55 / 0.3; `aggressive` 0.4 / 0.25 (or `splitThreshold`, `uncertainThreshold`).
Blank pages: ink < `blankInk` (0.015) and <= `blankWords` (5) words. **Duplex**: if >= 70 % of the content pages are directly followed by exactly one blank page the stack is treated as double-sided (`duplex: true`, option `duplex` auto/true/false):
blanks are then backs, never separators. `dropBlankBacks: true` forces this and removes the blank pages from the documents (`dropped`, `documents[].pages`).

`StackSplit::separatorPayload(): string` returns `PAPERFLOW SEPARATOR` (print it as text and/or QR on the separator sheet).
`StackSplit::plan(array $docs, string $name): {parts:[{from,to,name}], ext}` names parts `<base> – part N` (en dash, base without extension, extension returned separately); a single document keeps the base name.

## 4. YearStory

`YearStory::build(array $docs, array $subscriptions, array $extra, int $year, string $lang): {year, lang, slides, totals}`. `$extra`: `name?`, `today?` (for the on-time rate), `savings?: {foundCents, savedCents}`, `opts?` (formula parameters).
`lang` is `de|it|en` (others fall back to `en`) and only affects formatted labels (`spentLabel`, `monthName`, type labels); texts come from translation keys.

Slides in order (those without honest data are omitted): `intro`, `volume`, `hoursSaved`, `money` (with bar `chart`), `biggest`, `topSender` (>= 2 documents), `busiestMonth` (>= 3 docs, with 12-month `chart`),
`onTime`, `savings`, `subscriptions`, `funFact`, `outro`. An empty year yields `intro`, `empty`, `outro`.

```json
{"kind": "hoursSaved", "key": "year.hoursSaved", "params": {"hours": 1.1, "minutes": 64, "minutesPerDocument": 2.5, "estimate": true}}
```

Formulas (all parameters in `$extra['opts']`, defaults in `YearStory::DEFAULTS`):

* documents of the year = documents whose `date` is in the year; pages = sum of `pages` (min 1)
* minutes saved = `docs x minutesFiling (1.5) + docs x findRate (0.25) x findMinutes (4.0) + docsWithDeadline x minutesDeadline (2.0)`; hours = minutes / 60 (1 decimal). This is an explicit estimate (`estimate: true`)
* money: spent = sum of amounts of invoice, receipt, insurance, medical, tax; received = payslips and `direction: in`; main currency only; categories by `category` or type
* on time = on time / (on time + late) for payment deadlines in the year: paid with `paidAt <= due` (or no `paidAt`) is on time; paid later, or unpaid and due before `min(today, 31 Dec)` is late; unpaid and still ahead is ignored; receipts ignored
* subscriptions: started = `first` in the year and >= 2 bills; ended = status `ended` and `last` in the year
* `daysInYear` is 365 or 366 (leap years), `perDay` = docs / days, `perWeek` = docs / (days / 7)
* fun fact (playful estimates, `playful: true`): stack height = pages x 0.1 mm; paper = pages x 5 g (A4, 80 g/m2); trees = pages / 8333 sheets per tree. Variant: `trees` from 4000 pages, `stack` from 500, else `paper`

`YearStory::shareable(array $story, array $ticks = []): array` returns only anonymised aggregates: `year`, `documents`, `pages`, `hoursSaved`, `busiestMonth` (number), `onTimeRate`, `subscriptionsNet`, `topSenderShare` (percent, no name), `funFact`.
Ticks (all off by default): `amounts` adds `currency`, `spentCents`, `receivedCents`, `savingsFoundCents`, `savingsSavedCents`; `biggest` adds `biggestCents`; `senders` adds `topSender` (name). Nothing else (no ids, IBANs, document names) ever leaves.

## Translation keys (suggested English texts)

```
savings.price_increase.title      "{name} got more expensive"
savings.price_increase.explain    "The bill rose from {from} to {to} ({pct} %). Over a year that is {yearly} more."
savings.overlap.title             "Possible duplicate: {category}"
savings.overlap.explain           "You pay {count} providers for the same kind of cover or service. This may be intended: please check."
savings.early_payment_discount.title    "Save {saving} by paying early"
savings.early_payment_discount.explain  "{name} grants {pct} % discount if you pay by {deadline} ({daysLeft} days left)."
savings.overdue_fee_risk.title    "Payment due: {name}"
savings.overdue_fee_risk.explain  "Not marked as paid and due {due}. Pay in time to avoid reminder fees."
savings.cancellation_window.title "Cancellation window closes {cancelBy}"
savings.cancellation_window.explain "{name} costs {yearlyCost} a year. After the deadline it renews."
savings.unmatched_credit.title    "Credit note without payment"
savings.unmatched_credit.explain  "{name} issued a credit of {amount} on {date}; no matching payment was found."
savings.high_bill.title           "{name}: higher than usual"
savings.high_bill.explain         "{pct} % of your average of the last {basedOn} bills."
retention.disclaimer              "Retention periods are guidance, not legal advice. Check them with your tax adviser before deleting anything. Paperflow never deletes automatically."
retention.note.keep               "Within the retention period."
retention.note.soon               "The retention period ends soon."
retention.note.removable          "The retention period is over; you may delete this document."
retention.note.forever            "Keep permanently."
retention.note.legalHold          "Legal hold: do not delete."
retention.note.unknown            "No rule known for this document type: kept."
retention.note.noDate             "No document date: kept."
retention.note.contractRunning    "Contract end unknown or still running: kept."
retention.<COUNTRY>.<context>.<type>   rule title, e.g. "Booking vouchers: 8 years (§ 147 AO)"; texts come from table()['source']
year.intro  "Your {year} in paperwork"            year.empty "Nothing was filed in {year} yet."
year.volume "{documents} documents, {pages} pages, about {perWeek} a week"
year.hoursSaved "About {hours} hours saved (estimate)"
year.money  "You paid {spentLabel} and received {receivedLabel}"
year.biggest "Biggest bill: {amountLabel} from {name}"
year.topSender "{name} wrote to you {count} times ({share} %)"
year.busiestMonth "{monthName} was your busiest month ({count})"
year.onTime "{rate} % of your bills paid on time"
year.savings "Found {foundLabel}, saved {savedLabel}"
year.subscriptions "{started} subscriptions started, {ended} ended (net {net})"
year.funFact.paper "{pages} pages are about {paperKg} kg of paper you did not have to keep (playful estimate)"
year.funFact.stack "Printed, your documents would be {stackCm} cm tall (playful estimate)"
year.funFact.trees "About {trees} trees worth of paper (playful estimate)"
year.outro  "Thanks for a well-filed {year}"
```

## Limitations

* Not legal, tax or financial advice. The retention table is data compiled from the law as understood at the time of writing (state: 2025-01-01); laws change, transition rules (BEG IV), suspension of the retention while tax proceedings are open (§ 147 Abs. 3 AO), industry-specific duties and individual cases are not modelled. Non-German rows (AT, CH, IT) are less certain than DE. Longer periods are preferred where unsure.
* Savings are indications from the user's own archive: price increases need >= 2 recognised periodic bills; overlap is a prompt to check, never a promised saving; Skonto parsing handles the common phrasings only; high-bill ignores consumption and weather.
* Amounts are only compared within the main currency. The text heuristics are DE/IT/EN.
* StackSplit needs reasonable OCR and sender guesses; without them only blank sheets, code sheets and page numbers work. Same-sender stacks without numbering or separator sheets cannot be split reliably and are reported as `uncertain`.
* YearStory hours and fun facts are rough estimates and are labelled as such.
