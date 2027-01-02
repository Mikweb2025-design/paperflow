# Paperflow

[![Donate with PayPal](https://img.shields.io/badge/Donate-PayPal-0070BA?style=for-the-badge&logo=paypal&logoColor=white)](https://www.paypal.com/donate/?business=info%40daniele-michelin.com&currency_code=EUR&no_recurring=1)

If this project helps you, you can support it with a **one-time donation** via PayPal (info@daniele-michelin.com). No subscription.

![Paperflow: paper in, order out](docs/screenshots/store-hero.png)

**A paperless document inbox that lives inside Nextcloud.** Drop invoices, receipts, contracts, tax notices,
bank statements or letters into a folder - Paperflow reads them (also scans and phone photos), understands
sender, date, amount, IBAN and deadlines, renames and files them, tags them, reminds you before payments and
cancellation deadlines, and finds every word again. No external server, no cloud service.

![The sorting machine at work](docs/screenshots/sorting.gif)

![Paid?: every payment tied to its bill, the loose ends left over](docs/screenshots/store-paid.png)

![Safe copy: private details blacked out, every copy carries its recipient](docs/screenshots/store-safecopy.png)

![Promised money: refunds from your letters, checked against your bank statements](docs/screenshots/store-promises.png)

![Missing pieces: a year of paperwork as a puzzle, with the holes](docs/screenshots/store-pieces.png)

![Red thread: one claim number through every letter, and whose turn it is](docs/screenshots/store-thread.png)

| | |
|---|---|
| ![Inbox with the sorting machine](docs/screenshots/1-inbox.png) | ![Overview with ask box and charts](docs/screenshots/2-overview.png) |
| ![Review queue](docs/screenshots/3-review.png) | ![Archive](docs/screenshots/11-archive.png) |
| ![Document with pay-by-QR](docs/screenshots/8-document.png) | ![Bank statement matched with bills (dark mode)](docs/screenshots/9-statement-dark.png) |
| ![Subscriptions & contracts radar](docs/screenshots/4-subscriptions.png) | ![Warranty wallet](docs/screenshots/5-warranty.png) |
| ![Tax package](docs/screenshots/10-tax.png) | ![Phone: document camera, inbox, overview](docs/screenshots/6-scan.png) |

<p><img src="docs/screenshots/7-phone.png" width="260" alt="Phone inbox"> <img src="docs/screenshots/12-overview-phone.png" width="260" alt="Phone overview"> <img src="docs/screenshots/6-scan.png" width="260" alt="Phone document camera"></p>

## What it does

**Inbox → understanding → archive**

* **Paid?** (0.37): drop a bank export and every payment is tied to its bill; paid twice, never paid, wrong amount, late and payments without a bill stay visible. The file is read in your browser only.
* **Safe copy** (0.36): pass a document on with the private details blacked out and the recipient stamped across every page; a register tells you who got which copy.
* **Promised money** (0.34): every refund and credit your letters announce, followed to your bank statements; what never arrived stays listed, with proof and a ready reminder.
* **Missing pieces** (0.32): payslips, bank statements and regular bills as one puzzle per year; the holes are the months that are not in your archive, with proof and a ready request for a copy.
* **Inbox folder** per user (`/Paperflow/Inbox`, configurable): upload in the app (drag & drop), from the desktop
  client, or point the phone's auto-upload at it. A file listener queues the new file at once, a background job
  checks every 5 minutes, and "Sort now" runs the animated sorting machine live.
* **Reading**: PDF text layer with `pdftotext` (or the packaged PHP text-layer reader), scans and photos with
  `ocrmypdf` / `tesseract` in German, Italian and English. Scanned PDFs become searchable PDFs (a file version keeps
  the original). Optional fallback to a Nextcloud AI OCR provider. Without any tool it still sorts digital PDFs and
  uses file names.
* **Phone scanner OCR**: capture/crop pages, recognise text on the device, review it and save a searchable PDF for document review without server OCR tools. Settings shows a phone QR for a valid HTTPS address. See [mobile capture](docs/MOBILE_CAPTURE.md) and the [isolated LAN phone lab](dev/phone-lab/README.md).
* **OCR selection and comparison**: interactive uploads offer server-first, Browser OCR and comparison on the same staged original. Image and mixed pages are recognised individually; incomplete or changed text requires review. Only one selected candidate is filed, and the original is retained separately. Missing server tools do not block foreground browser OCR. Browser prerequisites and an actual per-language check are shown under Settings → Scanning. See [mobile capture](docs/MOBILE_CAPTURE.md), [flow and limits](docs/OCR_ORCHESTRATION.md) and [local Docker setup](dev/ocr-lab/README.md).
* **Browser stack splitting**: optionally detect separator sheets, review every page and upload separate PDFs before server processing. Works without server PDF binaries for explicit browser imports; see [scope and limits](docs/BROWSER_STACKS.md).
* **Understanding** (pure PHP, unit tested): document type (invoice, receipt, contract, insurance, tax, bank
  statement, payslip, medical, warranty, letter) with multilingual keyword scoring; sender from the letterhead, the
  return address line, e-mail domains and identifiers learned before (IBAN, VAT id); document date (`31.12.2026`,
  `31 dicembre 2026`, `December 31, 2026` …), total amount and currency (`1.234,56 €`), invoice number, IBAN with
  checksum, VAT id with check digit, payment due dates (also "payable within 14 days"), cancellation deadlines (from
  contract end and notice period) and warranty ends.
* **Learns from corrections**: a small naive Bayes model per user (type, sender) and a directory of known senders
  improve the next suggestions. Automatic filing never trains the model, only what a person confirmed.
* **Filing**: renamed with a pattern (`{date} {correspondent} {type} {amount}` → `2026-11-03 Stadtwerke Rechnung
  86,35 EUR.pdf`) and moved to `/Paperflow/Archive/{year}/{type}/`, collaborative tags applied. Rules ("if sender is
  X → tag Y, folder Z, file directly"). Below a confidence threshold a document waits in the **review queue**
  (swipe right to file, left to skip, keyboard shortcuts, confidence bars). **Every action can be undone.**
* **Your own types and subcategories** (0.12): up to 20 document types of your own (name, colour, keywords for automatic recognition) next to the built-in ones, and a free
  subcategory per document with suggestions ("Flat 2026", "Car insurance"). Both work in review, filters, rules, bulk edit and the `{type}` / `{subcategory}` placeholders.
  File names can also use `{subject}` (the subject line of a letter) and `{status}` (done when paid); every placeholder is a button with an explanation in the settings.
* **Page count** (0.12): "Page 1 of N" in the review card and a "N p." badge on the thumbnails.
* **Deadlines**: notifications before payment and cancellation dates, optional private calendar "Paperflow",
  dashboard widget "Due soon".
* **Search**: full text (also of scans) in the app and in the Nextcloud unified search; filters by type, sender,
  tag, amount range and a month/year timeline scrubber.
* **Calm navigation** (0.4): five tabs (Inbox, Review, Archive, Insights, Settings), search and "+" on the right, a
  Ctrl/Cmd+K command palette, a bottom bar on phones. Saved views, bulk actions with one undo, a page per sender and
  "send to your accountant" as an expiring Nextcloud link live inside those pages.
* **Deadline radar** (0.8): all open deadlines as blips on an animated radar, the soonest in the middle, overdue ones in the red core.
* **Money flow** (0.7): an animated Sankey river of where the year's money went, from senders to kinds of document; hover to follow it, click to open the documents.
* **Income vs. spending** (0.9): a piggy bank that fills with what you save, monthly income/spending bars with a saved-in-total line, click a month for its sources, categories and documents. Payslips count as income, plus any document tagged "income".
* **Archive numbers and QR labels** (0.7): give your paper originals a number, print a sheet of QR stickers (Avery 3474-style or 65-up), stick one on each paper or folder; scanning the sticker with your phone opens the document in Paperflow.
* **Pay run** (0.6): tick your open bills and get one SEPA bank file (pain.001) for your online banking; you approve it with your TAN, Paperflow never moves money. Bills that name a new IBAN for a known sender are flagged and never ticked for you (invoice-fraud guard).
* **Cases** (0.15): a folder for every event (moving, car, claim, tax return, new job, baby, rental, renovation, estate) with a checklist that fills itself from your archive ("5 of 6 found", one click, one undo), deadlines in the radar, a timeline, a dossier (ZIP + index PDF, merged PDF when the server has pdfunite) and a read-only share link.
* **Calmer mobile scanning and sharper OCR** (0.20, thanks to Mario Meltzow): smoothed auto-capture with an Auto/Manual start mode, 300 dpi rendering and automatic page segmentation for small print, high-resolution PDF images saved correctly.
* **Sorting machine in glass** (0.19): tray, belts, scanner and drawers as one light studio, with a glowing lens, comets on the belts, read-out rows that light up per field and drawers that glow once filled.
* **Modern look** (0.18): glass cards, a drifting colour mesh, a segmented progress bar and a floating action bar in the Review, toolbar-style Archive filters and a segmented tab rail with bigger key figures in Insights.
* **Flow and motion** (0.17): a "what next?" card in the Inbox (review, sort or all caught up), `G` + `I/R/A/N/S` go-to chords and `J`/`K` through documents, entrances that follow the scroll, a scroll hairline, a pointer spotlight, button shock-waves and a confetti burst when a queue is cleared. Reduced-motion safe.
* **Mail-in** (0.16): connect an IMAP mailbox (Gmail, Outlook, iCloud, GMX, web.de, IONOS, Strato, Fastmail, Posteo, mailbox.org, Libero, Aruba, Proton Bridge or any custom server), test the connection live with TLS details and certificate pinning, preview what would be imported, choose sender/tag/attachment rules, and let Paperflow file the attachments every 10 minutes like any other upload. Bodies are never stored; attachments are checked by magic bytes; duplicates are skipped; a "From mail" chip shows where a document came from.
* **Expense reports** (0.5): pick a period, tick the proposed receipts, check VAT and categories, add mileage and per diem, export a PDF with the receipts, a CSV and a ZIP, share a link, track submitted and reimbursed (suggested from your bank statement). Rates for mileage and per diem are guidance only.
* **Savings Finder**: price increases, duplicate contracts, Skonto, fee risks, cancellation windows, unmatched credit
  notes and unusual bills, each with evidence and a one-click action.
* **Stack Splitter**: one scan with many documents is cut into separate documents (separator sheet, blank pages,
  sender change), with movable cut lines, the original kept and undo. Needs poppler and qpdf.
* **Retention Advisor**: how long to keep what (DE, AT, CH, IT, generic), what can go now, guarded clean-up with undo.
* **Your Paperwork Year**: an animated year-in-review story, shareable as an anonymised picture.
* **Share to Paperflow**: Android share sheet straight into the inbox.

**Things no other paperless tool does this way**

* **Phone document camera** (`/apps/paperflow/scan`, installable as an app): live edge detection, perspective
  correction, auto-capture when steady, black & white or colour enhancement, several pages → one PDF built in the
  browser, straight into the inbox.
* **Pay with one scan**: open bills with IBAN and amount show an EPC/GiroCode SEPA QR code - scan it with any
  European banking app, everything is filled in. QR generated locally (no external service).
* **Paid-matching**: import a bank statement and Paperflow matches its bookings to open invoices (amount, sender,
  invoice number) and marks them paid. Duplicate invoices are recognised.
* **Subscriptions & contracts radar**: recurring bills per sender (monthly … yearly), yearly cost, price increases
  with the percentage, missing bills and the next cancellation deadline of each contract.
* **Warranty wallet**: everything you bought with a countdown ring until the guarantee ends (24 months EU default
  or the warranty printed on the document), reminders 90/30/7 days before.
* **Expiry wallet** (0.23): identity card, passport, driving licence, health card, vehicle papers, inspection and
  policies with a countdown to the expiry date printed on the document, a next-12-months strip and a calendar file
  (.ics) per item. Only written dates count - an invoice's payment deadline never becomes an expiry - and an older
  card next to its replacement is marked superseded.
* **Red thread** (0.31): follow a claim, file, invoice or contract number through every letter that carries it, from all senders where it is a claim or file number; what arrived on one side, your side on the other, and a clear answer to whose turn it is (a bill not marked as paid, a written request with a date, or silence since your last step).
* **Shared spaces** (0.29): an archive you keep together with other Nextcloud users (Settings > Spaces) - create a space, invite members as editors or viewers, and documents scanned or uploaded into it show for everyone with the same categories, details and search. One copy of each file in the owner's folder, shared through Nextcloud's own sharing; personal documents stay private. Since 0.30 it also learns per sender whether documents belong in a space, routes them there on its own (or suggests it in review), reminds every member of due dates and warranty ends, and lets rules belong to one space or move documents into one.
* **What changed?** (0.28): a new version of a letter you already have, next to the one before it: two sheets with ribbons from old to new, every amount, unit price, percentage and notice period with its sentence, the effect per year where the period is known, a word by word text comparison and a warning when the bank account of a known sender changed.
* **Tempo** (0.27): how fast paper gets off your desk — median days from arrival to filing per month, the senders that take longest and what is still waiting.
* **Life trail** (0.26): every sender you ever had paperwork with as a bar from the first to the last document, a river of paper per month, active versus gone quiet, and one click to the sender.
* **Tax package**: one click per year → ZIP with all tax-relevant documents in category folders (e.g.
  Werbungskosten, Handwerkerleistungen, Spenden, Krankheitskosten, Versicherungen / spese sanitarie, …), a summary
  PDF and a CSV for the accountant. Rules for Germany, Austria, Italy, Switzerland and a generic set.
* **Ask your documents**: "Quanto ho speso di luce nel 2025?", "Wann kann ich meinen Handyvertrag kündigen?",
  "What is due next?" - answered from the extracted data by a deterministic parser in EN/DE/IT, with a mini chart.
  Optionally phrased by the Nextcloud Assistant (admin toggle, off by default, only totals are sent).
* **Hear your documents** (0.24): a Listen button in the document view reads a spoken brief - kind, sender, date,
  amount, due date, expiry - and the start of the text aloud, in the voice of your interface language. On the device
  itself; nothing leaves your Nextcloud. The deadline radar meanwhile also carries the expiry-wallet documents as blips.
* **Sign & return** (0.25): draw your signature on the document page (or stamp your typed name, with today's date),
  and a signed copy lands back in the Inbox - the original is never touched. Works in the browser, no server tools.
* **Reply to a letter** (0.25): four tones (accept, dispute, ask for an extension, ask for information), recipient and
  references prefilled from the document, your words editable, live preview, finished PDF in `/Paperflow/Outbox`.

**Interface**: an animated sorting machine (cards fly from the inbox tray through a scanner with a scan line,
fields type in, found values light up on the page, then the page flies into its drawer), interactive SVG charts
(spending per month by sender, documents per type, a scrollable deadline timeline, top senders; click a segment to
filter), FLIP-animated archive grid, onboarding, dark mode, phone layout down to 390 px, keyboard and screen reader
friendly, `prefers-reduced-motion` respected. All runtime dependencies are served by this Nextcloud; no CDN.

## Install

Requires Nextcloud 31-35 and PHP 8.1+. See [docs/INSTALL.md](docs/INSTALL.md) for the OCR tools
(`apt-get install poppler-utils ocrmypdf tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng`, Docker and Alpine
commands). The admin page shows which tools were found.

```sh
sudo -u www-data php occ app:enable paperflow
sudo -u www-data php occ paperflow:status            # tools found
sudo -u www-data php occ paperflow:process [user]    # process the inbox now
```

## Privacy

Everything stays on your server. See [docs/PRIVACY.md](docs/PRIVACY.md).

## Development

```sh
composer install --no-dev --prefer-dist --no-scripts --optimize-autoloader
npm ci --ignore-scripts
node bin/build-browser-ocr-assets.mjs # build-time only; required for the browser OCR
php tests/run.php              # domain tests (no Nextcloud needed)
node tests/frontend/run.js     # strings, syntax, pure frontend helpers
bin/demo-docs.py               # renders fictional demo documents (DE/IT/EN, PDFs, scans, photos)
bin/demo-stacks.py             # two fictional batch scans for the Stack Splitter
bin/demo-mega.py               # documents that trigger the Savings Finder and the Retention Advisor
bin/deploy-local.sh nc-paperflow   # copy into a local Docker Nextcloud
bin/pack.sh                    # dist/paperflow-<version>.tar.gz
```

End-to-end checks with Docker and a real browser are described in [docs/TESTING.md](docs/TESTING.md).
All demo companies, people, addresses, IBANs and numbers are fictional.

## Deutsch

Paperflow ist ein papierloser Posteingang direkt in Nextcloud: Dokumente in `/Paperflow/Inbox` legen (auch per
Handy-Upload oder mit der eingebauten Dokumentenkamera), Paperflow liest sie (auch Scans), erkennt Art, Absender,
Datum, Betrag, IBAN und Fristen, benennt sie um, legt sie ab, erinnert vor Zahlungs- und Kündigungsfristen und
findet jedes Wort wieder. Dazu: Bezahlen per GiroCode, Abgleich mit dem Kontoauszug, Abo- und Vertragsradar,
Garantie-Wallet, Steuerpaket als ZIP und „Frag deine Dokumente“. Alles bleibt auf dem eigenen Server.

## Italiano

Paperflow è una posta in arrivo senza carta dentro Nextcloud: metti i documenti in `/Paperflow/Inbox` (anche dal
telefono o con la fotocamera documenti integrata), Paperflow li legge (anche le scansioni), riconosce tipo,
mittente, data, importo, IBAN e scadenze, li rinomina, li archivia, ti avvisa prima di pagamenti e disdette e
ritrova ogni parola. In più: pagamento con QR (bonifico SEPA), riconciliazione con l’estratto conto, radar di
abbonamenti e contratti, portafoglio garanzie, pacchetto fiscale in ZIP e «Chiedi ai tuoi documenti». Tutto resta
sul tuo server.

## License

AGPL-3.0-or-later, see [LICENSE](LICENSE).
