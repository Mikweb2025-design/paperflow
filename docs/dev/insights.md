# Insights: subscriptions radar, warranty wallet, tax package, ask box

Four pure-PHP modules in `lib/Domain` (namespace `OCA\Paperflow\Domain`, no Nextcloud dependencies, tested by
`php tests/run.php`). They all take **plain arrays of document records** and return arrays ready for JSON.

## Record shape

| field | type | used by | DB column (`pf_docs`) |
|---|---|---|---|
| `id` | int/string | all | `id` |
| `type` | one of `DocTypes::ALL` | all | `type` |
| `correspondent` | string | all | `correspondent` |
| `date` | `YYYY-MM-DD` | all | `doc_date` |
| `amount` | int, **cents** | all | `amount` |
| `currency` | ISO 4217 | all | `currency` |
| `tags` | list<string> | Tax (overrides), Ask (categories) | `tags` (JSON) |
| `text` | string (OCR text, first ~6 KB is enough) | Recurrence (notice periods), Warranty (manufacturer warranty), Tax, Ask | `pf_text.content` |
| `due`, `dueKind`, `paid` | date, `payment/cancellation/end/warranty`, bool | Recurrence, Ask | `due_date`, `due_kind`, `paid` |
| `product` | string | Warranty (a receipt needs one to enter the wallet) | `product` |
| `category` | string, optional | Warranty (legal months per category), Ask (topic) | in `fields` JSON |
| `title`, `filename`/`ext` | string | Tax (matching, file extension in the ZIP) | `name` |
| `contractStart`, `contractEnd`, `noticeMonths`/`noticeDays`, `autoRenew`, `renewMonths` | optional manual overrides | Recurrence, Ask | in `fields` JSON |
| `warrantyMonths`, `deliveryDate` | optional manual overrides | Warranty | in `fields` JSON (`warranty_end` can cache the result) |

`tax_cat` (column) maps to an override tag: pass `tags[] = 'tax:' . tax_cat` (or `tax:none`).
`period` (column, from `Products::period`) is not needed by `Recurrence`, it detects the period from date gaps;
a contract without bills uses a "monatlich / al mese / per year" hint in its text.

## API

### `Recurrence::analyze(array $docs, string $today, array $opts = []): array`
Options: `minBills` (2), `months` (trend window, 12), `cancelWindow` (days for `cancel_soon` alerts, 60).

```
{ currency, months: ['2025-12', …],
  totals: {count, yearly, monthly, increases, missing, cancelSoon},          // active items in the main currency
  alerts: [{kind: missing|price_up|cancel_soon, itemId, correspondent, date, days?|pct?}],  // sorted by date
  items: [{ id, correspondent, type, period: weekly|monthly|bimonthly|quarterly|halfyearly|yearly, periodDays, perYear,
            amount (current or average when variable), lastAmount, currency, yearly, monthly, count, first, last, next,
            status: active|due|missing|ended|contract, daysLate, regularity, confidence, variable,
            priceChanges: [{date (first bill at the new price), from, to, delta, pct, docId}], lastChange, priceUp,
            contract: null | {start, end, cancelBy, notice:{n,unit}, autoRenew, renewMonths, termMonths, renewals,
                              status: running|locked|ended|unknown, daysLeft, urgency},
            trend: {months, values}, history: [{date, amount, id}], docIds }] }
```
Helpers: `period(days)`, `addPeriod(date, period)`, `contractTerms(text)`, `contractDeadline(terms, today)`, `priceChanges(bills)`.
Notice periods understood: "Kündigungsfrist 3 Monate zum Vertragsende", "sechs Wochen", "Frist von 1 Monat",
"disdetta con preavviso di 30 giorni", "3 mesi prima della scadenza", "3 months' notice", "notice period is two months".
Term: "Mindestlaufzeit 24 Monate", "durata 12 mesi", "minimum term of 12 months". Renewal: "verlängert sich automatisch um
12 Monate", "rinnovo tacito di 12 mesi", "renews automatically for successive 1-month periods".
The deadline rolls forward over automatic renewals until the next cancellation date that is still reachable.

### `Warranty::analyze(array $docs, string $today, array $opts = []): array`
Options: `legalMonths` (24), `types` (`['invoice' => 36]`), `categories` (`['used' => 12, 'software' => 0]`),
`remind` (`[90, 30, 7]`), `includeExpired` (true).

```
{ counts: {ok, soon, critical, expired}, covered (cents of active items), currency, next (first active item),
  reminders: [{date, daysBefore, itemId, product, end}],
  items: [{ id, product, seller, category, purchased, amount, currency, legalMonths, legalEnd, manufacturerMonths,
            manufacturerEnd, manufacturerSource, end, kind: legal|manufacturer, daysLeft, totalDays,
            remaining (0..1, ring fill), status: ok|soon(<=90)|critical(<=30)|expired, reminders, legalEndsFirst }] }
```
Entries: receipts/invoices with a `product`, and `warranty` documents (warranty cards). Manufacturer warranty from
"3 Jahre Herstellergarantie", "garanzia 5 anni", "3 anni di garanzia", "3-year warranty", "Garantie bis 31.12.2029";
it never shortens the legal guarantee.

### `TaxPackage::build(array $docs, int $year, string $country = 'DE', array $opts = []): array`
Countries: `DE` (also `AT`), `IT`, anything else = generic English rules. Options: `lang` (de/it/en, default from
country), `root` (ZIP root folder).

```
{ year, country, lang, root: "Steuer 2025", currency, total, skipped,
  categories: [{key, label, folder: "02 Handwerkerleistungen_35a", count, total, other: {CUR: cents}, docIds, note}],
  files: [{id, path: "Steuer 2025/05 Krankheitskosten/2025-05-12_Linden-Apotheke_18.90EUR.pdf", category, date,
           correspondent, amount, currency, source: tag|rules, matched}, …,
          {path: "Steuer 2025/Steuerunterlagen_2025.csv", generated: "csv"},
          {path: "Steuer 2025/00 Steuerunterlagen_2025.pdf", generated: "summary"}],
  csv: "…",            // ';' + decimal comma for de/it, ',' for en, CRLF, one row per document then totals
  summary: {title, subtitle, lang, columns, rows: [{key, label, count, total, totalText, note, share}], total, totalText,
            totalLabel, createdLabel, currency, notes} }
```
Categories — DE: werbungskosten, handwerker (§35a), haushaltsnah, spenden, krankheit, vorsorge, kinderbetreuung,
arbeitszimmer. IT: spese_mediche, interessi_mutuo, ristrutturazioni, assicurazioni, istruzione, donazioni, veterinarie.
EN: work, medical, donations, insurance, home, childcare. Overrides: tag `tax:<key>` (`steuer:`/`fisco:` work too),
a tag equal to a label ("Spenden"), `tax:none` excludes. Payslips are never included; bank statements and letters only
with strong evidence. `TaxPackage::categorize($doc, $country)` exposes the single decision (for a "why?" tooltip).

### `AskParser::parse(string $q, string $today, array $opts = []): array` and `AskParser::answer($qOrQuery, $docs, $today, $opts = [])`
Options: `correspondents` (names for the fuzzy match; `answer()` takes them from the records), `lang` (fallback
language), `threshold` (0.5).

```
parse → { intent: sum|count|list|next_deadline|last_document|compare, measure (compare: sum|count),
          filters: {correspondent?, type?, category?, period: {from, to, kind, arg} | null},
          compare: {from, to, kind, arg} | null, groupBy: month|year|correspondent|null,
          deadlineKind: end|cancellation|payment|null, lang, confidence, understood, suggestion? }
answer → { ok, text, value, unit: money|count|date|document, currency, query, items: [brief docs],
           chart: {kind: bar|line|compare|timeline, labels, values, unit, currency?} | null }
```
Periods: years, "marzo 2025", "im März", this/last month/quarter/year (IT/DE/EN), "seit Januar", "da gennaio",
"seit 2024", "negli ultimi 6 mesi", "in den letzten 10 Tagen", "in the last 2 weeks". Topics (`AskParser::TOPICS`):
energy, gas, water, telecom, rent, car (categories matched on `category`/tags, known provider names, text keywords)
and insurance, medical, tax (mapped to document types). A matched correspondent beats a topic.

## Routes (already declared in `appinfo/routes.php`)

| route | controller should call |
|---|---|
| `GET /api/subscriptions` | `Recurrence::analyze(filedDocs + text, today)` |
| `GET /api/warranties` | `Warranty::analyze(docs, today, settings.warranty)`; persist `warranty_end`, use `reminders` for notifications (`w_reminded`) |
| `GET /api/tax?year=&country=` | `TaxPackage::build(...)` without the files (preview for the wizard) |
| `GET /api/tax/{year}/package` | `build()` then stream a ZIP: copy each `files[].id` to `path`, add `csv`, render `summary` with `MiniPdf` |
| `POST /api/ask {q}` | `AskParser::answer(q, docs, today, ['lang' => userLang])` |

Settings worth adding: tax country (DE/IT), legal warranty months per category, cancellation alert window.
Load `text` lazily (only contracts/insurance for the radar, only receipts/invoices for warranties) to keep requests cheap.

## UI suggestions

- **Subscriptions radar**: cards sorted by yearly cost, each with a 12-month sparkline (`trend`), a period chip,
  a red ▲ arrow with "+15,4 % since 03.06.2026" when `priceUp`, a grey "variable" chip for metered bills,
  "bill didn't arrive (45 days late)" banner for `missing`, and a countdown pill "cancel by 28.11." coloured by
  `contract.urgency`. Header: monthly/yearly totals, a radial "radar" where distance = days to next bill.
- **Warranty wallet**: grid of product tiles with a countdown ring (`remaining`, colour by `status`), days left in the
  centre, a small "+12 months manufacturer" badge, filter chips (ok/soon/critical/expired) with `counts`, a
  "value covered" figure, and one-click "remind me" using `reminders`.
- **Tax package wizard**: 1) year + country, 2) category columns with drag & drop between categories (writes
  `tax_cat`) and an "excluded" lane, 3) summary table with totals and notes, 4) download ZIP (CSV + PDF summary inside).
- **Ask box**: a single input with example chips in the user's language; the answer types itself in, the number counts
  up, and a mini chart (bars / line / two-bar compare / deadline timeline) fades in; low confidence shows the
  `suggestion` and keeps the question editable. Clicking a bar filters the document list (`items`).

## Limitations

- Deterministic keyword rules: unusual phrasing, other languages or OCR noise lower recall; `confidence` and the
  suggestion make this visible instead of guessing.
- Recurrence needs ≥ 2 bills (3+ for good confidence); the German rule that contracts become monthly-cancellable after
  the minimum term (since 03/2022) is not modelled — use `renewMonths = 1` as an override.
- Warranty: business purchases (no legal guarantee B2B) and the Italian 26-month reporting window are not distinguished;
  configure via `types`/`categories`.
- Tax categories are hints for a human, not tax advice; amounts are the document totals (e.g. §35a counts only labour).
- Ask: one correspondent/topic/type per question, no "and"/"or" combinations, no currency conversion.
