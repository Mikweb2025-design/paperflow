# Archive domain: fuzzy search, bulk operations, correspondent profiles, saved views

Pure PHP in `lib/Domain` (no OCP). Tests: `php tests/run.php Fuzzy|BulkPlan|CorrespondentProfile|SavedView`.
Amounts are integer cents, dates are `YYYY-MM-DD`, all companies in the tests are fictional.

| File | Purpose |
|---|---|
| `lib/Domain/Fuzzy.php` | Server twin of the palette search: scoring, multi-token queries, amount/date/year tokens, match ranges |
| `lib/Domain/BulkPlan.php` | Validate and plan bulk operations, one undo entry, `inverse()` |
| `lib/Domain/CorrespondentProfile.php` | Identity, spend, payment delay, IBANs, deadlines, price change, merge suggestions |
| `lib/Domain/SavedView.php` | Saved archive views: schema, normalisation, stable JSON, query mapping |

Document record = what `Store::doc()` returns: `id, fileId, name, path, status (inbox|processing|review|filed|ignored|error), type, correspondent, date, amount, currency, invoiceNo, iban, due, paid, paidAt, tags[]`.

---

## 1. Fuzzy

```php
Fuzzy::score('telekom 2025', 'Telekom Rechnung 03/2025');   // 24.97 or null (no match); '' -> 0.0
Fuzzy::match($query, ['Telekom Deutschland GmbH', 'Rechnung 2025-03-01']);
// {"score":..., "ranges":{"0":[[0,7]],"1":[[9,13]]}}   field key => [start,end) code point ranges in the ORIGINAL text
Fuzzy::rank($query, $docs, fn ($d) => [$d['correspondent'], $d['name'], $d['date'], Amounts::format($d['amount'])], 20);
// [{"item":{...},"index":3,"score":31.99,"ranges":{...}}, ...]  best first; equal scores keep the input order
Fuzzy::tokens('telekom 2025 1.099,00'); // [{"raw":"telekom","kind":"text","value":"telekom"},{"kind":"year","value":2025},{"kind":"amount","value":109900}]
Fuzzy::fold('Straße Café'); // "strasse cafe"
```

`rank($query, $candidates, $textOf = '', $limit = 0)`: `$textOf` is an array key (candidate is an array), a callable returning `string | list<string> | array<key,string>`, or empty (candidate is a string). `$limit <= 0` returns all. An empty query matches everything with score 0 in input order.

### Scoring spec (the JS port must produce the same numbers)

All arithmetic is **integer points**; the public score is `points / 100`. Strings are handled as **code points**; ranges are code point offsets (UTF-16 surrogate pairs need translating in JS; names and filenames are BMP in practice).

**Folding.** Per original character: lowercase (`mb_strtolower`), then map: `ä ö ü -> a o u`, `ß -> ss`, `æ -> ae`, `œ -> oe`, `ø -> o`, `ł -> l`, other Latin accents (à á â ã å ā ă ą ç ć č ď è é ê ë ē ę ě ì í î ï ī ñ ń ň ò ó ô õ ő ř š ś ť ù ú û ū ů ű ý ÿ ž ź ż) to their base letter. A folded character remembers the index of the original character it came from (ß gives two folded chars, one origin). **German variant:** if the text contains `ä ö ü Ä Ö Ü`, the text is also folded a second time with `ä ö ü -> ae oe ue`; the better of the two results wins (ties: plain variant). So `mueller` finds `Müller` and `muller` finds both `Müller` and `Mueller`. The query is only folded plainly.

**Query -> tokens.** Split on whitespace, cut each token to 40 characters, keep the first 8. Classify in this order:

1. `date`: `D.M.YYYY`, `D/M/YYYY`, `D-M-YYYY` (day first, 1-2 digit day/month, 2 or 4 digit year, 2 digits = 20yy) or `YYYY-MM-DD`, and a real calendar date. Value = ISO date.
2. `amount`: matches `^(\d{1,3}([.,]\d{3})+([.,]\d{1,2})?|\d+[.,]\d{1,2})$`; value = cents by the same rules as `Amounts::parseNumber` ("1.099,00" = "1,099.00" = 109900).
3. `year`: exactly 4 digits, 1900..2100.
4. `number`: 1..10 digits.
5. `text`: everything else, value = folded token.

**Text token in one field** (`textMatch`). Text is cut to the first **256 code points**. `q` = folded token chars, `t` = folded text chars (both variants as above). A match is a subsequence of `t` equal to `q`. Points of an alignment `p_0 < p_1 < ... < p_{n-1}`:

| Term | Points |
|---|---|
| every matched char | +100 |
| char at a word start (`p = 0` or `t[p-1]` is not a letter/digit, Unicode `\p{L}\p{N}`) | +200 |
| char at position 0 of the text | +100 (on top of the word start, so +300 total) |
| char directly after the previous matched char (`p_i = p_{i-1}+1`) | +150 |
| first match at `p_0`: leading gap | `-min(100, 5*p_0)` |
| gap of `g > 0` skipped chars between two matches | `-min(150, 50 + 10*g)` |

The result is the **maximum over all alignments** (dynamic programming). Ties: smallest predecessor position, then smallest end position (this fixes the ranges). Then, for the best alignment:

- `+500` if the folded text equals the folded token exactly,
- `-min(50, floor(len(t) / 8))` length penalty (`len` = folded chars),
- the result is clamped to at least 1.

A token that is not a subsequence does not match. Ranges = the original indices of the matched folded chars, merged when overlapping or touching.

**Other token kinds** (matched on the original text, not folded):

| Kind | Matches when | Points | Range |
|---|---|---|---|
| `date` | the field contains a date (ISO `YYYY-MM-DD`, or `D.M.YYYY`/`D/M/YYYY`/`D-M-YYYY`, 2 or 4 digit year, not touching other digits) equal to the token's ISO date | 900 | the date as written |
| `amount` | the field contains an amount (see the amount regex, dates blanked out first) with the same cents; otherwise: the raw token is a **contiguous** substring (text rules, no gaps) | 900 / text points | the amount / the substring |
| `year` | `(?<!\d)YYYY(?!\d)` in the field | 600 | the 4 digits |
| `number` | `(?<!\d)DIGITS` in the field (a prefix of a digit run is fine) | `400 + 20*min(10, len)` | the digits |

Amount in a field: `(?<![\d.,])(\d{1,3}([.,]\d{3})+([.,]\d{1,2})?|\d+[.,]\d{1,2})(?!\d)`.

**Query = all tokens.** For every token take its best field; every token must match somewhere. The points of field number `f` (0-based, order of the list) are scaled `floor(points * max(60, 100 - 10*f) / 100)`. Query score = sum over tokens. Ranges per field are the union of the ranges of the tokens assigned to it (token goes to the field with the highest scaled points, ties: first field).

**Rank.** Sort by score descending, then by input index ascending.

### Test vectors

`query | text | score | ranges` (single field; also in `tests/Domain/FuzzyTest.php`):

```
tel         | Telekom                   |  9.00 | [[0,3]]
tel         | Telekom Deutschland GmbH  |  8.97 | [[0,3]]
tdg         | Telekom Deutschland GmbH  |  7.27 | [[0,1],[8,9],[20,21]]
telekom     | Telekom                   | 24.00 | [[0,7]]
telekom     | Deutsche Telekom AG       | 17.53 | [[9,16]]
dtag        | Deutsche Telekom AG       |  9.98 | [[0,1],[9,10],[17,19]]
mueller     | Müller GmbH               | 18.99 | [[0,6]]      (German variant "mueller gmbh")
muller      | Mueller                   | 14.40 | [[0,2],[3,7]]
strasse     | Hauptstraße 5             | 15.74 | [[5,11]]     (ß is ONE original char)
abc         | abc                       | 14.00 | [[0,3]]
abc         | a-b-c                     |  8.80 | [[0,1],[2,3],[4,5]]
abc         | xabcx                     |  5.95 | [[1,4]]
abc         | a1b2c                     |  4.80 | [[0,1],[2,3],[4,5]]
rechnung 2025 | Rechnung 03/2025        | 27.48 | [[0,8],[12,16]]
1.099,00    | Betrag 1.099,00 EUR       |  9.00 | [[7,15]]
1099,00     | Betrag 1.099,00 EUR       |  9.00 | [[7,15]]     (same cents)
10.12.2024  | Frist 2024-12-10          |  9.00 | [[6,16]]
10.12.24    | Datum 10.12.2024          |  9.00 | [[6,16]]
12345       | RE-2025-12345             |  5.00 | [[8,13]]
citta       | Città di Roma             | 13.99 | [[0,5]]
ae          | Ärzte                     |  6.50 | [[0,1]]      (German variant "aerzte")
ba          | abc                       | null
2025        | Rechnung 10.12.2024       | null          (2025 is not in the text)
2025        | RE 20250042               | null          (adjacent digits)
```

Worked example `tel | Telekom Deutschland GmbH`: `t`=0 start of text 100+200+100, `e`=1 consecutive 100+150, `l`=2 100+150 = 900; folded length 24 -> `-floor(24/8) = -3`; result 897 = 8.97.
Multi field: `telekom rechnung` on `['Telekom Deutschland GmbH', 'Rechnung Nr 5']` = 38.31, ranges `{0:[[0,7]], 1:[[0,8]]}` (second field counts 90%).


Limitations: not a typo-tolerant search (no transpositions); only Latin letters are folded; the 256 character cap means long OCR texts must be searched by SQL first and only names/fields ranked here; ranges are code points, not UTF-16 units.

---

## 2. BulkPlan

```php
$plan = BulkPlan::plan($ops, $docs, ['today' => '2025-03-05', 'archiveRoot' => '/Archive', 'maxBatch' => 500, 'exists' => fn ($path) => $fs->exists($path)]);
```

Ops (`ids` missing = all documents in `$docs`; the same id twice in one op is counted in `summary.duplicates`):

| op | params | change |
|---|---|---|
| `tag_add` / `tag_remove` | `tag` (1..64 chars, no control chars, no `< > , " \`, case-insensitive) | `{op, tag}` |
| `set_type` | `type` in `DocTypes::ALL` | `{op, before, after}` |
| `set_correspondent` | `correspondent` (1..190 chars) | `{op, before, after}` |
| `mark_paid` / `mark_unpaid` | none; `limits.today` becomes `paidAt` | `{op, before:{paid,paidAt}, after:{paid,paidAt}}` |
| `move` | `folder` below the archive root, e.g. `Steuer/2025` | `{op, from, to, fileId, renamed?}` |
| `reprocess` | none | `{op}` (not undoable) |
| `delete` | `confirm: true` required | `{op, path, name}` (not undoable here) |

Path safety for `folder`: relative only, no leading `/`, `\`, `C:`, `~`; no empty, `.` or `..` segments; no segment starting or ending with `.`; no control chars or `: * ? " < > |`; no `CON/PRN/AUX/NUL/COMn/LPTn`; segment <= 200 bytes, depth <= 8, whole path <= `maxPathLen` (240). Collisions (against all document paths, `limits.exists` and moves planned earlier in the batch, case-insensitive) become `name (2).pdf`.

Result:

```json
{"ok": true,
 "items": [
  {"docId": 1, "noop": false, "changes": [
    {"op": "move", "from": "/Archive/Inbox/r.pdf", "to": "/Archive/Steuer/2025/r.pdf", "fileId": 101},
    {"op": "tag_add", "tag": "2025"},
    {"op": "mark_paid", "before": {"paid": false, "paidAt": null}, "after": {"paid": true, "paidAt": "2025-03-05"}}]},
  {"docId": 2, "noop": false, "changes": [], "error": {"code": "not_payable", "op": "mark_paid", "message": "this document has no amount or due date"}}],
 "summary": {"requested": 2, "ok": 1, "noop": 0, "failed": 1, "changes": {"move": 1, "tag_add": 1, "mark_paid": 1}, "errors": {"not_payable": 1}, "duplicates": 0, "renamed": 0},
 "opErrors": [],
 "undo": {"kind": "bulk", "entries": [...], "irreversible": []}}
```

* **A document is atomic**: if one of its ops fails, none of its changes are planned and `error` says why; other documents are unaffected. Nothing to do = `noop: true`.
* Error codes (item): `not_found`, `unknown_op`, `invalid_tag`, `invalid_type`, `invalid_correspondent`, `invalid_folder`, `confirm_required`, `too_many_tags`, `not_payable`, `no_file`, `path_too_long`, `not_reprocessable`, `conflict`.
* `conflict`: two different values for `set_type`/`set_correspondent`/`move`; `mark_paid`+`mark_unpaid`; the same tag added and removed; `delete` with anything else; `reprocess` with `set_type`/`set_correspondent`. The same op with the same value twice is applied once.
* Refused as a whole (`ok:false`, `error:{code,...}`, no items): `no_ops`, `too_many_ops` (default 20), `batch_too_large` (distinct documents > `maxBatch`, default 500).
* `opErrors` lists invalid ops once (`index, op, code, message`); every document that op targets also gets the item error.
* `plan()` is pure; `BulkPlan::simulate($docs, $items)` applies the changes to document records (preview, tests).

### Undo entry

One log row per batch, same vocabulary as `UndoPlanner` (it ignores unknown keys, so `UndoPlanner::plan($undo['entries'], $exists)` works on it too), every entry additionally carries `docId`:

```json
{"kind": "bulk", "entries": [
  {"op": "move",   "docId": 1, "fileId": 101, "from": "/Archive/Inbox/r.pdf", "to": "/Archive/Steuer/2025/r.pdf"},
  {"op": "tag",    "docId": 1, "tag": "2025"},
  {"op": "untag",  "docId": 1, "tag": "Steuer"},
  {"op": "fields", "docId": 1, "before": {"type": "invoice"}, "after": {"type": "tax"}}],
 "irreversible": [{"docId": 2, "op": "delete"}, {"docId": 3, "op": "reprocess"}]}
```

`fields` covers `type`, `correspondent`, and `paid`+`paidAt`. `irreversible` only lists what cannot be undone.

```php
$inv = BulkPlan::inverse($undo, fn ($path) => $fs->exists($path));
// {"steps": [{"op":"move","docId":1,"from":"/Archive/Steuer/2025/r.pdf","to":"/Archive/Inbox/r.pdf","fileId":101},
//            {"op":"untag","docId":1,"tag":"2025"}, {"op":"fields","docId":1,"set":{"type":"invoice"}}, {"op":"tag",...}],
//  "problems": [{"op":"move","docId":3,"path":"...","reason":"missing"}], "irreversible": [...]}
```

Steps come newest first. A file that is gone is a `problem` (not undone), an occupied original name gets `name (2).pdf`. `BulkPlan::applySteps($docs, $steps)` applies steps to records (tests). Tag order is not restored (tags are a set).

Limitations: no per-op partial success inside one document; `mark_paid` only needs an amount, a due date or a payable type; delete undo (trash restore) is up to the caller; `exists` is only consulted for destination and undo paths; moves between archive roots are not possible by design.

---

## 3. CorrespondentProfile

```php
$id = CorrespondentProfile::identity('Müller GmbH & Co. KG');
// {"display":"Müller GmbH & Co. KG","key":"mueller","tokens":["mueller"],"legalForm":"GmbH & Co. KG","legalKey":"gmbh co kg"}
$p = CorrespondentProfile::build('Nordstrom Strom GmbH', $docs, ['today' => '2026-11-29', 'months' => 12]);
$c = CorrespondentProfile::mergeCandidates($names, $countsByName, ['min' => 0.55, 'limit' => 50]);
```

Identity: lowercase, `ä ö ü -> ae oe ue`, `ß -> ss`, other accents dropped, `s.r.l.` style dots removed, punctuation and `&` to spaces, then legal forms **at the end of the name only** are stripped (GmbH, mbH, AG, KG, OHG, UG (haftungsbeschränkt), SE, e.V., eG, GbR, S.r.l.(s), S.p.A., S.a.s., S.n.c., Ltd/Limited, Inc, LLC, PLC, Corp, Co, B.V., N.V., S.A., S.A.R.L., Oy, AB, Kft, Pty, Sp. z o.o.; "GmbH & Co. KG" is one form). At least one word always stays. `legalKey` unifies synonyms (Ltd = Limited).

`build()` keeps documents whose identity key equals the name's key (`strict: true` = exact name). Output (abridged):

```json
{"name": "Nordstrom Strom GmbH", "identity": {...}, "aliases": ["Nordstrom Strom GmbH"], "docCount": 8,
 "first": "2025-09-03", "last": "2026-11-03", "byType": {"invoice": 7, "letter": 1},
 "spend": {"currency": "EUR", "total": 39800, "byYear": {"2025": 15000, "2026": 24800}, "byMonth": {"2026-11": 6200},
           "trend": [{"month": "2025-12", "total": 0, "count": 0}, "... months entries, zero filled, ending with the month of today"],
           "direction": "up|down|flat|none", "yearOverYear": {"year": 2026, "total": 24800, "previous": 15000, "pct": 65.3}, "otherCurrencies": 0},
 "payment": {"samples": 5, "avgDelayDays": 2.2, "medianDelayDays": 0.0, "lateCount": 2, "onTimeRate": 0.6, "maxDelayDays": 10},
 "ibans": [{"iban": "DE02120300000000202051", "count": 3, "last": "2025-11-03"}],
 "deadlines": {"last": {"date": "2026-10-17", "docId": 6, "amount": 6200, "paid": false}, "next": {"date": "2026-12-17", "docId": 7, "daysLeft": 18, "...": "..."}, "overdue": [{"daysOverdue": 43, "...": "..."}]},
 "invoices": {"count": 7, "avgAmount": 5686, "medianAmount": 6200, "min": 5000, "max": 6200, "last": {"date": "2026-11-03", "amount": 6200, "docId": 7},
              "priceChange": {"from": 5000, "to": 6200, "deltaCents": 1200, "pct": 24.0, "since": "2026-01-03", "docsAtNewLevel": 4}}}
```

* Spend counts `DocTypes::SPENDING` types with amount > 0 and a date, in the most frequent currency only (others counted in `otherCurrencies`). `direction`: average per month of the second half of the window vs the first (+-10%).
* Delay = paid date minus due date in days (negative = early), only documents with `paid`, `due` and `paidAt`.
* `deadlines.last` = latest due date up to today, `next` = earliest unpaid due date from today, `overdue` = unpaid in the past.
* `priceChange` (invoice and insurance documents, by date): the last step of at least max(1.00, 3%) after three amounts that agree within 3%, with everything after it within 3% of the new level. One-off spikes and varying amounts give `null`. Threshold: `options.priceChangePct`.

### Merge suggestions

```json
{"a": "Telekom Shop Berlin", "b": "Telekom Deutschland GmbH", "canonical": "Telekom Deutschland GmbH", "other": "Telekom Shop Berlin",
 "confidence": 0.67, "level": "low", "reason": "shared_words", "legalFormConflict": false, "autoMerge": false,
 "signals": {"jw": 0.851, "tokenSet": 0.375, "soft": 0.679}}
```

Confidence (words of the key, sorted; legal form stripped):

| Case | Confidence | reason |
|---|---|---|
| same key and same legal form (or none) | 0.99 | `same_name_ignoring_case_punctuation_legal_form` |
| same words, different order | 0.9 | `same_words_reordered` |
| same key, one has no legal form | 0.88 | `legal_form_missing` |
| same key, different legal forms | 0.6, `legalFormConflict:true` | `legal_form_differs` |
| otherwise | `min(0.89, 0.5*soft + 0.3*jw + 0.2*tokenScore)`, x0.9 on a legal form conflict | `similar_spelling` (no shared word), `one_name_contains_the_other`, `shared_words` |

`jw` = best Jaro-Winkler of the keys (as written and word-sorted); `tokenScore` = 0.5*Jaccard + 0.5*containment of the word sets; `soft` = mean over the words of the best Jaro-Winkler partner, the lower of both directions. Names whose digit words differ ("Hotel 1" / "Hotel 2") are never suggested. `level`: high >= 0.9, medium >= 0.75, low >= 0.55 (default `min`). **Nothing is merged automatically**; `autoMerge` is always `false` and the UI must ask. Canonical name: most documents (`$counts`), then the one with a legal form, then the longer, then alphabetical. At most 300 names are compared (45k pairs).

Limitations: no address/IBAN/VAT evidence in the suggestions (callers can add it); surnames shared by different companies ("Müller GmbH" / "Müller KG" / "Müller") are suggested at low to medium level only; legal-form words in the middle of a name are kept.

---

## 4. SavedView

```json
{"name": "Offene Rechnungen", "icon": "euro", "color": "red",
 "filters": {"types": ["invoice"], "status": ["filed"], "paid": false},
 "sort": {"by": "due", "dir": "asc"}}
```

Optional `id` (`[A-Za-z0-9_-]{1,40}`). `name`: 1..40 characters (code points) after trimming and collapsing spaces; **rejected** (error): empty, too long, control or bidi characters, and XSS-ish text (`< > \` &# &lt; javascript: data: vbscript: on...= {{ ${ \`). `icon` whitelist: `SavedView::ICONS` (20 keys, default `filter`); `color`: `SavedView::COLORS` (gray red orange amber green teal blue indigo purple pink, default `blue`) or `#rgb` / `#rrggbb` (stored lowercase `#rrggbb`). Invalid icon/color are replaced by the default and reported as warnings.

Filters (all optional, empty ones are dropped, unknown keys dropped with a warning):

| key | shape | rules |
|---|---|---|
| `q` | string | trimmed, spaces collapsed, <= 200 |
| `types` | list | values of `DocTypes::ALL`, deduplicated, sorted |
| `correspondents` | list | <= 190 chars each, case-insensitive dedupe (first spelling), sorted |
| `tags` | list | <= 64 chars, no `< > , "`, dedupe, sorted |
| `status` | list | `inbox processing review filed ignored error` |
| `year` | int | 1900..2100 |
| `from`, `to` | `YYYY-MM-DD` | real dates, swapped when reversed |
| `min`, `max` | int cents | 0..10^12, swapped when reversed |
| `paid`, `hasDeadline` | bool | `true/false/1/0/"true"...` |

Lists keep at most 20 entries. `sort.by` in `date amount name correspondent due created type` (default `date`), `sort.dir` `asc|desc` (default `desc`).

```php
$r = SavedView::normalize($input);   // {ok, view, errors:[{path,code}], warnings:[{path,code}]}; view is null when not ok
SavedView::validate($input);         // the errors only
SavedView::normalizeList($list);     // {views, errors:[{index,path,code}]}; max 30 views (too_many_views), names unique case-insensitively (duplicate_name)
SavedView::toJson($view);            // stable: fixed key order, sorted lists, no \u escapes, "filters":{} when empty
SavedView::signature($view);         // sha1 of filters+sort: same query whatever the name
SavedView::toQuery($view);           // see below
SavedView::unsupportedByApi($view);  // parts ApiController::docs() ignores today
```

`toQuery()` (and `toQueryString()`): `q`, `year`, `from`, `to`, `min`, `max`, `status` (comma separated), `paid` (`1|0`), `deadline` (`1|0`), `sort`, `dir`. A list with **one** entry uses the existing parameter (`type`, `correspondent`, `tag`); with several it uses the arrays `types[]`, `correspondents[]`, `tags[]` (`http_build_query`: `types%5B0%5D=...`).

The current `ApiController::docs()` understands only `q, type, correspondent, tag, year, min, max, status`; `unsupportedByApi()` returns what has to be filtered elsewhere (`types`, `correspondents`, `tags` with several values, `from`, `to`, `paid`, `deadline`, non-default `sort`).

Limitations: `year` and `from/to` are independent (both apply); names are not translated; the stored list is the caller's job (e.g. `pf_memory` or a user preference).
