# Changelog

## 0.37.0 - 2027-01-02

- **Paid? (Insights > Paid?, and a block in every bill).** Drop the export of your online banking and every payment is
  tied to the bill it belongs to: bills on the left, bank on the right, threads between. The loose ends are the point:
  bills without a payment, payments without a bill, paid twice, wrong amount, paid late, debits that came back.
  - Reads CSV of common German and Italian banks (separator, encoding, decimal style and columns are recognised),
    CAMT.052/053/054 and MT940, also several files at once; bookings that two exports share count once.
  - Every pair says why and how sure it is: bill or customer number in the purpose, exact amount, account, name, date.
    Also one payment for several bills, part payments, the cash discount printed on the bill, and refunds. What is not
    proven is a proposal: it counts only after "Belongs together", and "Cut" takes any pair apart.
  - No payment is only said when one account covers the time from the bill to five days after the due date (or 35 days
    after the bill). Older and newer bills, and bills that say they were paid another way, are listed as not judged.
  - **Private:** the file is read and compared in your browser. It is not uploaded, stored or logged. Saving keeps date,
    amount and, for a payment of several bills, its total on the bill; "Untie" or the history takes that back.
  - Shared spaces: members see the bills of their spaces, only editors can save results on them.
  - Limits: 12 MB and 20,000 bookings per file, the 3000 newest documents. Files without a known heading are read by
    their content and marked, so please check the amounts. Payments in another currency than the bill are not matched.
  No database change. New: `lib/Domain/PaidCheck.php`, `lib/Service/PaidChecks.php`, `js/pf-paid-engine.js`,
  `js/pf-paid.js`, `css/pf-paid.css`, `GET /api/paid`, `POST /api/paid`, `POST /api/doc/{id}/paid/forget`.

## 0.36.0 - 2026-12-30

- **Safe copy (button in every PDF or photo document, and Insights > Safe copy).** Pass a document on without passing on
  everything in it: a copy with the private details blacked out and the recipient's name, the date and a code stamped
  across every page.
  - Proposed by itself from the text of the page: bank account (IBAN) and card number (checksum), German tax id and
    Italian codice fiscale (checksum), social security number, date of birth, phone and e-mail, customer and staff numbers,
    and amounts. What is hidden to begin with depends on the purpose (flat application, warranty, office or insurer,
    someone else). Switch any bar, add a word of your own, or draw bars by hand.
  - The copy is rebuilt from page pictures, so nothing can be copied out from under a bar; Paperflow opens the finished
    file again and counts the selectable characters (0) before it is saved to `Paperflow/Outbox` and offered for download.
    The original is never changed.
  - **Who got what:** a register of every copy with recipient, purpose, date, code and what was hidden. Found a copy
    somewhere? Type its code.
  - Limits: names, addresses, photos and handwriting are not searched, and typical patterns can be missed, so every page
    has to be looked at before the copy can be made. Pages without readable text (photos, scans without recognised text)
    are blacked out by hand. Up to 20 pages and the 300 newest copies.
  No database change (the register is a user value, forgotten by "Start over"). New: `lib/Domain/SafeCopy.php`,
  `lib/Service/SafeCopies.php`, `js/pf-safecopy.js`, `css/pf-safecopy.css`, `GET /api/safecopies`, `POST /api/safecopy`,
  `POST /api/safecopy/forget`.

## 0.35.1 - 2026-12-28

- **Shared spaces sit in the same place for everybody (#39).** Invited members now find a space under
  `Paperflow/Spaces/<name>`, like its owner, instead of in the root of Files. Existing spaces are moved once during the
  update; a space a member has moved somewhere else stays where it is.

## 0.35.0 - 2026-12-28

- **Move filed documents into a changed folder structure (#37).** Settings > General now has "Move filed documents into this
  structure": it shows what would move, moves it on your click, keeps the file names, never overwrites, removes the folders
  that became empty and can be undone in one step. Folders set by a rule or with "move to folder" are respected. For big
  archives there is also `occ paperflow:relocate <user> --yes`.

## 0.34.1 - 2026-12-27

- **Review shows the folder a document really goes to (#36).** The path in Review said "Rechnungen" (or "Invoices"), while
  the file was put into "Rechnung" ("Invoice"). Documents are filed as before since 0.12.0; only the preview changes, so an
  existing archive is not split in two.
- **Starting over removes the empty folders too (#35).** With "keep the files" switched off, the folders Paperflow made for
  its archive go to the trash as well when nothing is left in them. Inboxes, watched folders, shared spaces and folders you
  made yourself stay.

## 0.34.0 - 2026-12-26

- **Promised money (Insights > Promised money, and a block in every letter that promises something).** Refunds, credit
  balances and credit notes that letters announce are followed to the bank statements in the archive: a jar with what is
  still owed to you, and one card per promise with the way of the money from the letter to your account.
  - A promise needs a sentence with an amount and a currency (German, Italian, English). Conditions ("if", "falls", "se")
    and negations do not count.
  - "Arrived" needs a booking of exactly this amount from this sender, or quoting a number of the letter. An equal amount
    from someone else is only asked about ("Is this it?").
  - "Not found" is said only when the statements reach past the expected date (the date in the letter, else 6 weeks);
    otherwise "Cannot check yet". Then a reminder text can be copied.
  - Amounts that are set off against a later bill are looked for in the sender's later bills.
  - "It arrived", "Not money for me" and "No, another booking" can be set by hand (user value; taken back any time,
    except "another booking").
  - Limits: fixed phrasings, so some promises are missed; only filed statements are checked (newest 36), a missing
    month in between is not noticed; newest 3000 documents; partial payments are not added up.
  No database change. New: `lib/Domain/Promises.php`, `lib/Service/PromisedMoney.php`, `js/pf-promises.js`,
  `css/pf-promises.css`, `GET /api/promises`, `GET /api/doc/{id}/promises`, `POST /api/doc/{id}/promise`.

## 0.33.0 - 2026-12-23

- **Review: choose the space before filing (#34).** A document waiting in review shows where it is (personal or one of
  your shared spaces) and can be moved there before you accept it. What you already typed stays.
- **Archive labels can be created again (#33).** The label PDF link answered "Access denied (CSRF check failed)".
- **Mail import: subject filter and no images (#32).** Optionally import only mails whose subject contains one of your
  words (for example invoice, receipt), and ignore image attachments such as logos and photos.
- **Mail import: mails without a Message-ID.** After the first one, further mails without this header were wrongly
  skipped as duplicates.

## 0.32.0 - 2026-12-23

- **Missing pieces (Insights > Missing pieces).** Paperwork that comes in a rhythm (payslips, bank statements, regular
  bills, insurance and tax letters) is drawn as one puzzle per year; a hole is a month that should be there and is not.
  - A sender becomes a series only when its dates show a clear monthly, quarterly, half-yearly or yearly rhythm (four
    documents for monthly, three otherwise). Payslips and bank statements count for the month they say they are for.
  - Nothing is assumed before the first document. Holes between two documents are "missing", overdue ones at the end
    "not arrived yet"; a series with too many of those is taken as ended and reports nothing further.
  - Every hole links the piece before and after, names the usual amount when it is stable, shows the gap in the printed
    statement numbers where there is one, and copies a short request for a copy.
  - "I do not need this" per month, or stop watching a whole series; both can be taken back.
  - Limits: a change of rhythm (monthly to quarterly) can show false holes until marked; series need the sender to be
    set; the newest 3000 documents are read.
  No database change (the marks are a user value). New: `lib/Domain/Gaps.php`, `lib/Service/Pieces.php`,
  `js/pf-pieces.js`, `css/pf-pieces.css`, `GET /api/pieces`, `POST /api/pieces/skip`.

## 0.31.0 - 2026-12-23

- **Red thread (Insights > Red thread, and a pointer in every document).** A reference number that stands in more than one
  letter becomes one story, woven between what arrived and your side.
  - Claim, file, order, invoice, policy, contract, meter and customer numbers. Claim and file numbers join letters of
    different senders (insurer, garage, lawyer); the others stay with their sender. Bank statements join a thread when they
    quote its number. Every letter shows the line the number was found in.
  - Whose turn: an unpaid due date, or a written request with a date ("please reply within 14 days", "entro il ..."),
    puts the ball with you; your own letter or "I have answered this" puts it with them, with the days since.
  - Type any number to find it, and copy the whole thread as a few lines for a phone call.
  - Limits: a request is recognised from fixed phrasings in German, Italian and English, so some are missed; "paid" is the
    paid mark of the document.
  No database change (the answered marks are a user value). New: `lib/Domain/Thread.php`, `lib/Service/Threads.php`,
  `js/pf-thread.js`, `css/pf-thread.css`, `GET /api/threads`, `GET /api/doc/{id}/threads`, `POST /api/doc/{id}/answered`.

## 0.30.0 - 2026-12-22

- **Shared spaces learn where a document belongs (issue #30, phase 2).** Paperflow counts, per sender (and per type),
  whether confirmed documents ended up personal or in a space. When the next document of that sender arrives in the
  personal inbox and the learned scope is clear (at least 3 documents, 80% one way), it is routed into the space on
  its own. The type alone never moves a document: a new sender only gets a suggestion. When it is unsure, the document waits in review with a suggestion on it, and the document view offers the
  move. Manually moving a document teaches the counts too; undoing a filing takes the lesson back.
- **Rules and memory per scope.** A rule now applies either to personal documents or to one space (Settings > Rules,
  "Applies to"), and a rule action can move matching documents into a space. The learned memory (senders, classifiers)
  is kept per scope: a space learns from its own confirmed documents, shared by its members through the owner.
  Personal rules no longer touch space documents.
- **Reminders reach every member (issue #30, phase 3).** Due dates and warranty ends of a shared document notify
  the owner and all members, each after their own reminder setting; who already got which reminder is tracked per
  user. The calendar entry stays in the owner's calendar.
- **Cases, expenses, insights and the tax package include shared documents** the user may see (marked as shared,
  read-only for viewers); the overview statistics count them too.
- **Duplicates across scopes.** A new personal document is also compared with the shared ones; a shared document is
  only compared inside its space, so members never learn about documents they cannot open.
- **Audit trail.** The history records who acted (`actor` on the log), shown as "by …" when a member changed a
  shared document.
- **Admin switch.** Administrators can turn shared spaces off entirely (Nextcloud administration, "Allow shared
  spaces"); members then see neither the spaces nor their documents, and nothing can be created or invited.
- Database change: `actor` on the log, new tables
  `pf_space_memory` and `pf_reminder_sent`. Routing by learning only applies to spaces the scanning user owns; dropping a file into a
  shared inbox always wins over every suggestion.

## 0.29.0 - 2026-12-22

- **Shared spaces (Settings > Spaces; issue #30, phase 1).** An archive you keep together with other Nextcloud users:
  create a space (for example "Home"), invite a user as editor or viewer, and documents scanned or uploaded into it
  appear for all members with the same categories, details, search and archive numbers. There is one copy of each
  file, in the owner's `Paperflow/Spaces/<name>` folder, shared through Nextcloud's own sharing. Personal documents
  stay private; the archive gains an All / Personal / Shared filter, documents carry a space badge, and the owner
  can move an own document into a space or back from the document view. Viewers see shared documents read-only.
  The upload destination in the inbox and the destination on the phone scanner page can be set per space.
- **Fix: "No document" no longer leaves files in the inbox (issue #31).** A dismissed file that still waits in an
  inbox moves to `Paperflow/Removed` at once (with Undo), instead of staying behind as a leftover the inbox page
  does not show. Files that older versions left behind are swept out of the inbox once when Paperflow next runs.
- Database change: new tables `pf_spaces` and `pf_space_members`, a `space_id` column on documents, rules and
  memory. New: `lib/Service/Spaces.php`, `lib/Db/SpaceStore.php`, `lib/Domain/SpaceRules.php`, `js/pf-spaces.js`,
  `css/pf-spaces.css`, `GET|POST|DELETE /api/spaces...`, `POST /api/doc/{id}/space`.

## 0.28.0 - 2026-12-22

- **What changed? (Insights > What changed?, and a block in every document).** When a company sends a new version of a letter
  you already have, Paperflow puts it next to its predecessor: two sheets of paper with ribbons from old to new.
  - The predecessor is found by sender, type, contract/policy/meter/customer number and text similarity. When two earlier
    letters fit equally well there is no pair; you can choose the predecessor yourself, or say that there is none.
  - Amounts, unit prices (ct/kWh), percentages, notice period, minimum term, dates and bank account: old, new, difference and
    percent, each with the sentence it was found in on both sides. The effect per year appears only when the letter names the
    period or at least three regular bills show it.
  - The text word by word, without line breaks, hyphenation, page numbers, the date of the letter and typical scanning mistakes.
  - Another bank account of a known sender leads to a calm warning, shown above the payment code of the document.
- A letter that the duplicate check marks as a copy because its text is alike still counts as a new version here when its date
  is a different one.
- `bin/pack.sh` leaves out macOS `._*` files and refuses a package that contains one.
  No database change. New: `lib/Domain/LetterFacts.php`, `lib/Domain/Predecessor.php`, `lib/Domain/TextDiff.php`,
  `lib/Service/Changes.php`, `js/pf-changes.js`, `css/pf-changes.css`, `GET /api/changes`, `GET|POST /api/doc/{id}/changes`.

## 0.27.0 - 2026-12-20

- **Tempo (Insights > Tempo).** How fast paper gets off your desk: for every filed document the time from arrival to filing,
  the median per month for the last 12 months as a bar chart, the senders whose paper takes longest, and what is still
  waiting right now (oldest first, click to open). Four key figures (overall median, this month, waiting now, oldest
  waiting). Computed in the browser from the slim document index; `/api/index` now also carries `createdAt` and `filedAt`.
  New: `js/pf-tempo.js`, `css/pf-tempo.css`, `tests/frontend/tempo.test.js`.

## 0.26.1 - 2026-12-20

- **Fix: archive count after "No document" (issue 29).** The number "in archive" on the inbox counted every document that
  was not ignored - including those that failed or were still being read - and it was not updated when you marked a
  document in the review as "No document". The archive page, which lists filed and in-review documents only, then showed
  a smaller number. The inbox count now matches the archive list (filed + in review), goes down at once when you
  press "No document", goes up when the sorting machine delivers a new document, and the cached archive list and
  overview are refreshed. Regression check in `tests/e2e/harness_check_new.py` (it fails without the fix).

## 0.26.0 - 2026-12-20

- **Life trail.** New Insights page that draws every sender you ever had paperwork with as a bar from its first to its
  last document, with a dot for each document and a river of paper per month along the top. Four key figures (senders,
  still active, quiet for over a year, longest relationship), a time window (everything to one year), a filter
  (all, active, ended) and three sort orders. Hover a bar for the story (from, to, how long, documents, total), click it
  to open the sender. "New this year" and "Went quiet" list what changed. A sender counts as quiet when its last
  document is older than about 13 months. Computed in the browser from the slim document index, no server code.
  New: `js/pf-trail.js`, `css/pf-trail.css`, `tests/frontend/trail.test.js`.
- **New store pictures.** A headline image that says what Paperflow does at a glance ("Paper in. Order out."), plus
  fresh screenshots of the life trail and the expiry wallet. Sources in `docs/screenshots/src/`.

## 0.25.0 - 2026-12-20

- **Sign & return.** The document view gains a Sign button: the page opens on a signing desk, you draw your signature
  with mouse or finger (blue or black ink, undo per stroke, clear per page, every page can carry its own signature)
  or stamp your typed name in script - draggable to the right spot, optionally with today's date printed underneath.
  Saving renders every page, stamps the signatures and puts the signed copy (`... - signed.pdf`) back into the Inbox
  through the normal upload, where it is sorted like any other document. The original is never changed. Pages are
  rendered in the browser with the bundled pdf.js, so it also works on servers without OCR tools, up to 20 pages.
  New: `js/pf-sign.js`, `css/pf-sign.css` (the unit tests cover the name, box and smoothing helpers; the desk is
  checked in the browser harness, where the fake file shows the error state instead of a crash).
- **Reply to a letter.** The Reply button in the document view opens a wizard that writes the answer for you: four
  tones (accept, dispute, ask for an extension, ask for information) in German, Italian and English, recipient
  address and references (customer, contract, policy, phone, meter) read from the document itself, your own address
  from the last letter or your profile, subject and body freely editable, with a live letter preview served by
  `POST /api/reply/preview`. Saving writes the PDF into `/Paperflow/Outbox` through the same letter machinery as the
  cancellation assistant - sending it stays yours. New: `lib/Domain/Reply.php`, `lib/Service/Replies.php`,
  `GET /api/reply/draft/{docId}`, `POST /api/reply/preview`, `POST /api/reply`, `js/pf-reply.js`, `css/pf-reply.css`.
  Tests: `ReplyTest`, `sign.test.js`, `reply.test.js`, browser checks for both flows.
- `bin/appstore.sh` (like the other apps): publishes a release to the Nextcloud App Store API with a token from
  https://apps.nextcloud.com/account/token (`APPSTORE_TOKEN=... bin/appstore.sh`, `verify` only checks).
- Not checked: signing a real multi-page PDF on a real Nextcloud (the desk is checked against the fake file of the
  harness; the pdf.js rendering is the same one the PDF text view already uses), a real letter sent by post or mail.

## 0.24.0 - 2026-12-20

- **Listen: hear the document.** The document view gains a Listen button that reads a short spoken brief aloud -
  kind and sender, date, amount, payment due date, "already paid", and the expiry date when the expiry wallet knows
  one for this document - followed by the beginning of the extracted text. The voice follows the interface language
  (German, Italian, English), everything is spoken by the device itself with the browser's speech synthesis; no text
  leaves your Nextcloud. Long texts are read in pieces so no engine stalls, and Stop halts at once.
  New: `js/pf-listen.js`, `css/pf-listen.css`, `listen`/`stop`/`id` icons. Tests: `listen.test.js`, browser checks
  in `tests/e2e/harness_check_new.py` (the utterance itself is not asserted, the button state is).
- **Deadline radar meets the expiry wallet.** The radar now also fetches `/api/expiries` and shows identity documents,
  vehicle papers and policies as blips with their expiry date ("Document expiry"), next to payments, cancellations
  and case tasks; superseded copies stay out. `RD.fromExpiries` is unit tested; the harness radar counts include them.
- **Expiry wallet hero.** The "next to expire" card is now a hero with a large countdown ring, the renewal hint and
  both actions (open, calendar file), a soft colour mesh behind it and a confetti burst when nothing is urgent; the
  12-month strip shows the count on every bar.
- Not checked: real speech output on a phone (headless Chrome only proves the button and its state), a real Nextcloud
  with real identity documents.

## 0.23.0 - 2026-12-20

- **Expiry wallet (Insights > Expiry).** The documents that run out one day - identity card, passport, driving licence,
  health card, residence permit, vehicle registration, inspection and car tax, insurance policies - now have their own
  place with a countdown ring per document, a "next to expire" hero, the next 12 months as a strip and one calendar
  file (.ics, with 30-day and 7-day alarms) per item. Only a date written on the document after an expiry label counts
  ("scadenza", "gültig bis", "expires", "valid until", ... in German, Italian and English); nothing is guessed from the
  issue date, and an invoice's payment deadline never becomes an expiry. An older document of the same kind and sender
  next to a newer one is marked superseded and stays out of the numbers. New: `lib/Domain/Expiry.php`,
  `GET /api/expiries`, `js/pf-expiry.js`, `css/pf-expiry.css`. Tests: `ExpiryTest` (PHP), `expiry.test.js`, browser
  checks in `tests/e2e/harness_check_new.py`.
- Not checked: a real Nextcloud with real identity documents (the planner is unit tested, the page runs against the
  fake API of the harness).

## 0.22.4 - 2026-12-18

- **Mail-in: mails rejected by the rules are looked at again (#28).** The check moved its saved position past mails that the sender, tag, date or unread rules had
  rejected, so adding a sender afterwards found the mail in the preview but a check imported nothing. Changing the rules (account form or the "allow this sender"
  shortcut) now sends the check back to the start of the folder, and an update does the same once for existing accounts. Mails already imported are still
  recognised by message ID and attachment hash and are not imported twice. The first rejection is now counted in the "skipped" figure of the result.
- **Viewer: one preview, and no false "blocked" (#27).** When the app has no thumbnail it opens the original in the browser's PDF viewer; the empty placeholder page
  is now hidden while it is open, so there are no two previews. Firefox's own PDF viewer cannot be read by the page, which the check wrongly took for a block.
  The viewer and the Viewer check in Settings > Scanning now also look at the response headers: if they allow embedding (as in the report), it counts as working.

## 0.22.3 - 2026-12-17

- **Tidier settings.** General is now two even columns (Appearance and Filing on the left, types, automation and reminders on the right) instead of three
  cards of very different height with large empty areas. Every card has the same header line and divided rows, the placeholder buttons are smaller, the
  Save button floats at the bottom edge, and Start over spans the full width. Scanning flows in two balanced columns, its label form is a 2 x 2 grid and
  the "Default capture mode" label no longer sticks to its help text. Mail-in no longer splits into a left and a right half. Phone and dark mode checked.

## 0.22.2 - 2026-12-17

- **App Store picture fixed.** The animated tour (0.22.1) was 3.1 MB and the store refuses pictures over about 1 MB ("Image exceeds file size limit"). It is now 0.6 MB
  (`docs/screenshots/paperflow-tour-small.gif`, new file name so the store fetches it again). No code change.

## 0.22.1 - 2026-12-17

- **Animated tour in the App Store.** The first picture of the store page is now a short animated GIF (`docs/screenshots/paperflow-tour.gif`): deadline radar,
  emergency binder with its ring, pay run, the guide with its search and the factory reset warning. The mail wizard picture was dropped to stay within six
  pictures. No code change.

## 0.22.0 - 2026-12-17

- **Factory reset (issue #26, thank you MegaV0lt).** Settings > General > "Start over". A strong warning lists what Paperflow will forget (documents,
  cases, calendar entries, open "send to accountant" links, learned data), with the real numbers. Two choices, both on by default:
  *Keep my settings* (preferences, rules, custom types, saved views, notes, mail accounts with their read position so old mails are not imported again)
  and *Keep my files in Nextcloud* (switch it off and the files Paperflow knows of move to the Nextcloud trash, not erased for good).
  The red button needs the word RESET typed, and the server checks it again. Other users are never touched.
  Also from the command line: `occ paperflow:reset <user> [--no-keep-settings] [--no-keep-files] --yes` (without `--yes` it only shows what would go).
- **Guide.** Settings > Guide is a built-in manual: the five areas, every Insights page, every function (cases, stack splitter, rules, autopilot, ask your
  documents, send to accountant, phone scanner, Mail-in, OCR, own types, paper archive number, saved views, reminders, undo, emergency binder, reset, command
  palette), every setting one by one, and the keyboard keys. Searchable, German, Italian and English. Page and setting texts come from the strings the screens
  use, so the guide cannot drift from them. A test fails when a new Insights or Settings page is not documented.
- New: `lib/Domain/Reset.php`, `lib/Service/Resets.php`, `lib/Controller/ResetController.php`, `lib/Command/Reset.php`, `js/pf-reset.js`, `js/pf-guide.js`.
  Tests: `ResetTest`, `ResetsTest` (PHP, with fakes), `reset.test.js`, `guide.test.js`, browser checks in `tests/e2e/harness_check_new.py`.
- Not checked: a real Nextcloud (the reset service is tested with fakes for the database, files, calendar and shares).

## 0.21.0 - 2026-12-17

- **Emergency binder (Insights > Binder, "Notfallmappe", "Cartella d'emergenza").** If something happened to you, who would know where the
  insurances, accounts and contracts are? A ring shows how ready your paperwork is (7 core essentials count double: health insurance, personal
  liability, home, bank account, utilities, tax notice, power of attorney / living will / will; 7 optional ones: household contents, life,
  disability, pension, car, phone and internet, employer). Each essential shows the documents it was found in, an "old, please check" flag for
  stale ones and a plain "not found" for gaps; nothing is guessed. One click makes a PDF in DE/IT/EN: insurances with policy numbers, contracts and
  regular payments with cancellation dates, bank accounts, open deadlines and your own notes (person to call, doctor, where the originals and the
  password manager are). No password is ever asked for or stored. New: `lib/Domain/Binder.php`, `lib/Service/Binders.php`, `js/pf-binder.js`.
- **Autopilot.** Rules got two new actions: *add to case* and *add task* (with an optional due date). A new switch in Settings > General lets
  the autopilot file every readable document of a known type right after it arrives, even below the confidence threshold, and Review has a
  "Run autopilot" button for what is waiting now. It never touches duplicates, uncut stacks or failed documents, never files a document of unknown
  type, does not create a task twice and skips rules that point to a deleted case. Every run is one entry in the history: one **Undo** takes back
  the filing, the case assignments and the tasks. New: `lib/Domain/Autopilot.php`, `js/pf-autopilot.js`, `POST /api/autopilot`.
- Tests: 24 new PHP tests (Binder, Autopilot, rule actions), 2 new frontend suites, browser checks in `tests/e2e/harness_check_new.py`.
- Not checked: a real Nextcloud with real documents (the planners are unit tested, the pages run against the fake API of the harness).

## 0.20.0 - 2026-12-17

Contributed by Mario Meltzow (pull requests #24 and #25), thank you.

- **Mobile scanning is calmer.** The automatic capture smooths the live page outline and tolerates isolated detection errors, while still
  requiring a current, stable detection and guarding against duplicate captures. The animated scan line and pulsing outline are gone, and you can
  choose Auto or Manual as the startup mode (new setting `scanAuto`).
- **One workflow in the scanner.** Capture, page tools, transfer, OCR review and completion share one layout, with photo import, zoom, cropping,
  page ordering and saving with or without browser OCR kept.
- **More detail for small print.** The captured page keeps up to 2,600 pixels, PDF pages are rendered at up to 300 dpi within explicit pixel and
  dimension limits, the real raster resolution is passed to Tesseract, and automatic page segmentation reads mixed text sizes.
- **Fix.** A searchable PDF from Tesseract whose image stream has no explicit `/Type /XObject` was rejected at the 16 MiB stream limit; the image
  form is now recognised before decoding, the limits for text and other streams stay.
- **Shared standards.** `AGENTS.md` and `docs/UI_STANDARD.md` record the repository conventions and the UI rules for contributors.
- Higher resolution costs browser memory and time; phone acceptance of the 300 dpi path is still open.

## 0.19.0 - 2026-12-17

- **The sorting machine on the Inbox matches the rest.** The dark scanner box is gone: tray, belts, scanner and drawers are now one light glass
  studio with a softly drifting colour mesh, in the same language as Review, Archive and Insights (and it follows the dark theme through the
  theme colours).
- **Scanner.** A frosted panel with a glowing lens that breathes inside a slowly turning dashed ring, a status pill that turns violet while
  reading, green when filed and amber when it needs a look, read-out rows that slide in and light up in the colour of their field with a
  coloured edge, a scan line with a soft glow and a ring that pulses while it works.
- **Tray and belts.** The top sheet gently bobs, the empty tray pulses, and the belts carry comets towards the scanner that speed up while the
  machine works.
- **Drawers.** Coloured glass tiles that glow once they hold something, rise in one after the other when the page opens, and keep their 3D open
  movement (flat in Firefox).
- **Dark theme.** The shared glass highlights and shadows of the 0.18 look now have proper dark values.
- Only transform, translate, rotate, scale and opacity animate; the old animated filter and blend mode on the scan line and flying page are
  switched off; everything stops with `prefers-reduced-motion`. 176 checks in `motion.test.js`.

## 0.18.0 - 2026-12-17

- **A more modern look across Review, Archive and Insights.** Softer glass cards with a hairline highlight and layered shadows, a slowly
  drifting colour mesh behind the pages, bigger and tighter headings, springy hover and press feedback on cards, chips, tabs and buttons.
- **Review.** A segmented progress bar (one segment per document of the sitting, filing one fills its segment), the picture sits on a
  dotted "desk" with a gently floating paper, and a floating action bar keeps Skip, Not a document and File it in reach with their keys
  (S, X, Enter) shown on the buttons. On phones the bar rides above the bottom navigation.
- **Archive.** Toolbar-style filters: a taller search field, quieter select boxes and slimmer year bars.
- **Insights.** The tab rail is now a segmented control, the key figures are bigger and sit on richer tiles, and the bell on "due soon" and
  "overdue" rings now and then.
- **Fix.** A sticky bottom-bar rule of an older view left a white patch behind the action buttons in page headings (Archive, Review).
- Only transform, translate, rotate, scale and opacity animate; no filters, blend modes or clip-paths; everything stops with
  `prefers-reduced-motion`. Tests: step bar, new CSS safety rules (169 checks in `motion.test.js`).

## 0.17.0 - 2026-12-17

- **"What next?" card in the Inbox.** One calm card right under the heading says the single thing worth doing now: documents that could not be
  read, documents that need a quick look (with the count and one button into the review), mail waiting to be sorted (runs the sorter), or
  "Everything is filed". It follows the counts live and has en/de/it texts.
- **Go-to chords and list keys.** `G` then `I`, `R`, `A`, `N` or `S` jumps to Inbox, Review, Archive, Insights or Settings (a small hint
  shows the five targets while you wait), `J` / `K` move through document cards. Nothing fires while you type, while a dialog or the command
  palette is open, or in the review, whose own keys (`A`, `S`, `X`, `E`, Enter) are untouched. All of it is listed in the shortcut sheet (`?`).
- **Motion.** Pages and cards rise in as they scroll into view, in a short capped stagger; a thin gradient hairline at the top shows how far
  you have scrolled; a soft spotlight follows the pointer over cards; primary buttons send out a small shock-wave; clearing the review queue
  or the Inbox sets off a confetti burst. Only transform, translate and opacity move (no filters, blend modes or clip-paths, so Firefox
  renders it like the rest). Everything is skipped with `prefers-reduced-motion`.
- Tests: 148 new checks for the helpers, the card, the chords, the entrances, the confetti and the CSS safety rules.

## 0.16.0 - 2026-12-17

- **Mail-in: connect an IMAP mailbox and Paperflow files the attachments like any other document.** A setup wizard (Settings → Mail-in)
  offers presets for Gmail, Outlook/Microsoft 365, iCloud, GMX, web.de, IONOS, Strato, Fastmail, Posteo, mailbox.org, Libero, Aruba and
  Proton Bridge (local) or any custom server, fills host, port and encryption, and says honestly when a provider needs an app password
  or only supports OAuth (which Paperflow does not use). A live checklist shows the resolved server, the TLS version, cipher, issuer and
  validity (with a SHA-256 fingerprint pin for self-signed certificates), the login and the folder with its mail count. Before anything is
  imported, a preview of the last mails tells you per mail whether it will be imported or skipped (sender not allowed, duplicate, too
  small, too big, no document), with a one-tap "allow this sender".
- **Rules you choose.** Per account: only mails from allowed senders/domains (the default, starts empty), only mails to a tag address
  (`name+paperflow@domain`), or every mail with a document attachment; only mails newer than setup (or the last 7/30/90 days); optional
  unread-only, maximum mails per run. After import a mail is marked read (default), can be moved to a folder (created if missing) or
  deleted (opt-in with a warning, off by default). Mails without a usable attachment can be kept as a clearly labelled text PDF.
- **Safe and quiet.** Pure-PHP hardened IMAP4rev1 client (no ext-imap): implicit TLS or STARTTLS only (never plaintext), credentials
  encrypted per user with Nextcloud's crypto and never sent back to the browser, strict host validation against private, reserved,
  loopback, link-local and CGNAT addresses and numeric tricks (admin switches for local servers, ports and host allowlist; off by
  default), strict line/literal/time/byte budgets, never logs passwords or mail content. Attachments are imported only when their magic
  bytes are PDF, JPEG, PNG, TIFF, WebP or HEIC; executables, archives, winmail.dat, calendar invites, inline images and oversize files are
  skipped and reported. Duplicates are detected by Message-ID and attachment SHA-256 against imported and archived documents. Only a
  cursor (UIDVALIDITY + last UID) and counters are stored, never bodies.
- **Background and feedback.** A timed job checks every 10 minutes with per-run limits and jitter; "Check now" is rate limited (1/min,
  10/h). A wrong password disables the account and tells you once; persistent errors notify at most once a day; transient failures retry
  quietly with backoff. The Inbox shows a slim "Mail-in · last check … · n new" chip and a "recent mail imports" strip; envelopes glide
  into the tray while a check imports documents. Documents carry a small "From mail: sender · date" provenance chip in Review, Archive
  and the document view, and the mail date is used only when the document has no date of its own.
- **Verified for real.** Tested against a local Python IMAP test server (TLS, STARTTLS, hostile modes) and a synthetic mailbox in
  Nextcloud 35, including UIDVALIDITY reset, wrong password, SSRF attempts, user deletion, two-user isolation and upgrade from 0.15.0.

## 0.15.0 - 2026-12-17

- **Cases (Vorgänge, Pratiche): one folder for every event in your life.** A case bundles the documents, a smart checklist of what is still
  missing, deadlines, notes and a timeline of a moving house, a car purchase, an insurance claim, a tax return, a new job, a baby, a rental,
  a renovation or an estate. Ten templates with 6 to 12 items each (en, de, it), with a note that the lists are indicative and not legal advice.
- **Auto-fill from your archive.** For every open slot Paperflow looks through your documents (type, keywords, sender, the words of the case, the
  date window, amounts) and proposes the best ones: "5 of 6 found". Nothing is attached until you click; "accept all" has one undo. A document
  you scan or upload for a missing slot is offered for that slot the moment it arrives, including documents still waiting in review.
- **Deadlines.** Items with a due date appear in the deadline radar, the calendar and the reminders, and leave them when the case is closed.
- **Dossier.** One button builds a ZIP with the numbered original files and an `index.pdf` (cover, table of contents, checklist status,
  timeline); a single merged PDF as well when `pdfunite` or `qpdf` is on the server. Limited to 6 per 10 minutes. A case can also be shared
  read-only with the existing time-limited links.
- **Where to find it.** A "Documents | Cases" switch in the Archive tab (still five tabs), the command palette (Ctrl/Cmd+K), and
  "Add to case" in the document view and in the bulk actions.
- **Safe by design.** Every user only sees their own cases and can only attach their own documents (a second user got 404 on 17 endpoints
  and with foreign document ids), writes need the request token, text is plain and escaped, file names in the ZIP are sanitised, and deleting a
  case never deletes a document.

## 0.14.3 - 2026-12-16

Reported by MegaV0lt (#23).

- **Everything now lives inside the "Paperflow" folder (#23).** Versions up to 0.14.2 created two extra folders in the root of your files when OCR was used: "Paperflow Originals" (the untouched originals) and ".paperflow-imports" (a short-lived staging folder). The originals now go to `Paperflow/Originals` (where the split originals already were) and the staging file to the hidden `Paperflow/.imports`.
- **Existing folders are moved for you.** The first time Paperflow opens your inbox after the update, the files of the two old folders are moved into the new places (same files, nothing overwritten, nothing copied) and the old folders are removed once they are empty. If a file with the same name is already there it stays where it was and the old folder is kept.

## 0.14.2 - 2026-12-16

Reported by MegaV0lt (#22).

- **Inbox: the category tiles no longer go black in Firefox (#22).** The drawers were drawn in 3D (depth and rotation); in Firefox the front face could disappear after a hover and leave only the dark inside. Firefox now gets a flat version of the same movement (the front slides, no perspective), and in all browsers the inside is explicitly placed behind the front. I could only test Chromium; the Firefox fix is based on the cause, not on a reproduction in Firefox.

## 0.14.1 - 2026-12-16

Reported by MegaV0lt (#19, #20, #21).

- **About (#20).** A small line at the bottom of every page shows the version and links to the project page and to "Report a problem". New settings tab **About** with the version, the project page, the release notes, the App Store page, the licence and a button that copies the version, your browser and the language for a bug report.
- **Subcategories you used before (#21).** Under the Subcategory field there are now clickable chips with the values you already used: first those of the same type, then those of all other types (at most six chips; the list in the field itself keeps up to 50). A type without history is no longer empty.
- **Counters in the Inbox (#19).** I could not reproduce the mismatch between the number above the machine and the "Needs a look" drawer with three PDFs added at once on 0.14.0 (both showed 2 after reading and after a reload); the cause was most probably the stale Inbox fixed in 0.13.1.

## 0.14.0 - 2026-12-16

Reported by MegaV0lt (#8, #16, #17, #18).

- **Real page previews when checking a stack for splitting (#17).** The pages of a scanned stack are drawn from the original PDF (with the pdf.js that is already bundled, no new library, no network). They load lazily, two at a time. A click or Enter on a page opens a larger view with previous/next, arrow keys and Esc.
- **Why a page is left out (#18).** Every page Paperflow leaves out shows the reason (blank page or Paperflow separator sheet) on its card, in its tooltip and in a list under the strip. "Keep this page" and "Drop this page again" let you decide; a kept page becomes its own document. Stacks analysed before this version always show the "blank page" wording.
- **Where to undo a split (#16).** The Scanning settings and the split review now say where: Activity on the Inbox, Undo next to the split entry. A split that can still be undone always stays visible in Activity. After splitting, a banner with Undo and "Show Activity" stays for 60 seconds instead of 8.
- **Keys inside the splitter** (arrows, Enter, a, s, x, e) no longer reach the review shortcuts underneath.
- **Folder name for your own document types (#8).** New optional field "Folder name": with the type "Anleitung" and the folder name "Anleitungen" the folder pattern gives `.../Anleitungen/...`. It is used for `{type}` in folder patterns only; file names keep the singular, like the built-in types. Existing documents keep their path until they are filed again.

## 0.13.1 - 2026-12-16

Two fixes for issues reported by MegaV0lt (#13 and #14).

- **A new upload no longer "disappears" (#13).** A document that is read in the background was counted in the archive but showed up neither under "sorted" nor under "to review" until the page was reloaded. The inbox now says "Reading 1 document in the background", looks again every few seconds and then updates the numbers, the review list and the toast by itself. The counters above the machine are also refreshed after "Sort now".
- **Documents stuck in "processing" are picked up again.** If a request was interrupted while a file was being read (time limit, restart), the document stayed in that state forever and never appeared again. After 15 minutes it is read again.
- **Archive search field (#14).** Focusing the full-text search showed a second, misfitting frame inside the field. The frame now belongs to the field only.

## 0.13.0 - 2026-12-16

Both changes come from pull requests by meltzow (#11 and #12). They are related to the issues #8 and #10.

- **Base type for your own document types** (#12). A custom type such as *Service invoice* can choose a built-in type as its base. It keeps its own name, colour and key for filters and file names, and the checks that depend on the type use the base: Pay run, the SEPA payment QR, subscription detection, bank matching, warranty, expense reports and tax packages.
- **"Counts as spending" is respected everywhere** (#12). Cashflow, Money Flow and Income & Expenses used fixed lists of built-in types, so an amount could appear in the overview and be missing in the other views.
- **Colour swatches** (#12) of the custom types are visible again in the add and edit form (the Nextcloud button theme drew over them).
- **Scan quality** (#11). The scanner starts in manual mode and warns when a photo may be too blurry or too poor for OCR; you can retake it or use it anyway.
- **Page by page review** (#11). Compare the captured photo and the recognized text page by page, with a zoomable photo and a retake for every page.
- **Text locations in a PDF** (#11). Review shows where the recognized lines are in the PDF and highlights the selected line. A PDF can be analysed again in the browser, also an inbox import. The locations belong to the exact file revision: if the PDF changes they are no longer used, and they are removed with the document.
- **Account deletion** now also removes the thumbnails and the stored text locations of the user from the app data folder (before, only the database rows were removed).

## 0.12.0 - 2026-12-16

Everything in this release answers requests from users (issues #5, #7, #8 and #9) and a pull request from meltzow (#6).

* **Your own document types (issue #8).** Settings → *Document types*: add up to 20 types of your own with a name, a colour and optional keywords. Documents that contain
  those keywords are recognised automatically, the type appears everywhere the built-in types do (review, filters, rules, bulk edit, charts, `{type}` in file names and
  folders). A type can be flagged "counts as spending". Deleting one asks first, shows how many documents and rules use it, and moves the documents to *Other*.
* **Subcategories (issue #8).** A free field next to the type ("Flat 2026", "Car insurance") with suggestions from what you used before for the same type. It is shown as a
  small chip, can be filtered on, set by a rule or in bulk edit, and used in file names and folders with `{subcategory}`.
* **Subject and status in file names (issue #9).** New placeholders `{subject}` (the subject line of a letter: Betreff, Oggetto, Subject; falls back to the title) and
  `{status}` ("done" / "erledigt" / "fatto" when the document was marked as paid or done at the time it is filed). Example: `{date}_{correspondent}_{subject}_{status}`
  gives `2026-03-14_Stadtwerke_Jahresabrechnung_erledigt.pdf`. The name is worked out once, when the file is archived.
* **Placeholders you can see (issue #5).** Under the file name and folder patterns every placeholder is a button with a short explanation (`{original}` is the name of the
  uploaded file, `{title}` is a title found in the text and may be empty). A gentle note appears for unknown placeholders or ones that are empty in the example.
* **Page count (issue #7).** "Page 1 of 3" in the review card and the document view, a small "3 p." badge on the thumbnails in *Recently sorted* and the archive, and
  "3 pages" as a tooltip.
* **The original file name survives OCR (issue #5, pull request #6 by meltzow).** After browser or server OCR the file name pattern, the folder pattern, exact file name
  rules and the `{original}` placeholder use the name you uploaded, not the name of the processed file; instant filing over WebDAV runs after the upload has been
  answered; the continuous test job (PHP 8.1 and 8.5, JavaScript, package gate) runs on every push.
* New API: `GET/POST /api/types`, `GET /api/types/{key}/usage`, `DELETE /api/types/{key}`; documents accept `subcategory`, lists filter with `?subcategory=`.
* Needs no database migration. Documents that were analysed before this version have no `{subject}` and use their title; "Re-read" fills it in.

## 0.11.0 - 2026-12-13

* **New: OCR for scans and photos, in the browser or on the server.** Contributed by meltzow (pull request #4). Bundled German and English models (Tesseract.js, no CDN, no outside traffic) read scanned and mixed PDFs and photos on the user's device; sideways and upside-down pages are turned upright first, and the result is rebuilt as a searchable PDF. The administrator chooses the upload method (browser, server tools or off); upload and inbox limits are set separately, 40 MiB and 20 pages by default.
* Existing Unicode and CID text layers of PDFs are read in PHP when Poppler is not installed (bundled smalot/pdfparser, LGPL-3.0).
* The original file is always kept; uncertain results go to Review. Staging is private per user (24 hours), server jobs can be cancelled, and accepting a result is one-way and repeat-safe.
* Settings show which server tools and languages are present, a device check for browser OCR, and a validated HTTPS QR code for the phone scanner with a searchable review before saving.

## 0.10.0 - 2026-12-13

* **New: watch more folders.** Settings → Filing → "More folders to watch automatically": one folder per line. Every new document that lands in one of them
  is read and filed on its own, exactly like in the inbox (the folders are created if missing, never the inbox twice, at most 20).
* **New: scan right after the upload.** A document is picked up as soon as the upload request is answered instead of at the next background run
  (switch "Scan right after the upload" in Settings; cron and the queued job stay as safety net).
* A lock per file and per user keeps the instant pickup, the background job and "Process now" from taking the same file twice.

## 0.9.0 - 2026-12-12

* **New: Income (Einnahmen / Entrate) under Insights, income against spending with a piggy bank.** A piggy bank fills up to your savings rate while a coin drops in;
  next to it what you saved, what came in, what went out and how much of your income stays.
* Interactive chart: income and spending as pairs of bars per month, plus the saved-in-total line on its own scale. Hover for the numbers of a month, click a month to see
  its income sources, spending by category, biggest senders and its documents (click one to open it). Switch each series on and off, pick 6 / 12 / 24 months or all.
* Best and toughest month, months in the red, the pace of the last three months over a year, and the change against the period before.
* Income = payslips plus every document you tag "income" (also "Einnahme", "entrata"). A tagged document counts as income whatever its type, and the money flow no longer counts it as spent.
* All in the browser from the document index: no new server code. German, English, Italian; dark theme, phone layout and reduced motion are covered.

## 0.8.3 - 2026-12-12

* **Fix: payslips of different months were taken for copies of each other.** They share their template (and often the net amount), and the
  duplicate check judged by text alone, so most of a year of payslips was hidden as "copies" (the sender page counted 5 of 12, spend and
  profile were wrong). Two documents with different dates are never copies any more; the same date and text still are.
* `occ paperflow:redate <user>` also checks the payslips that are marked as copies again and frees the false ones.

## 0.8.2 - 2026-12-12

* **Payslips are dated by the month they are for.** The "Datum:" in the header of a payroll export is the day the PDF was printed,
  which is the day it is uploaded, so every payslip got the upload date (and the wrong folder and name). The scan now reads the pay
  period ("Im November 2026", "Abrechnungsmonat 11/2026", "Mese di competenza: Novembre 2026", "Pay period: November 2026") and dates the
  document on the last day of that month. Other document types are unchanged.
* **`occ paperflow:redate <user> [--dry-run] [--force]`** reads the date of the payslips that are already filed again from the saved
  text and moves/renames them like an edit does (undo from the document history). A date you set by hand is kept unless `--force`.

## 0.8.1 - 2026-12-12

* **Fix: the last Insights tab (Retention) was cut off at the right edge.** With the new Money flow, Deadline radar and Pay run pages the row of tabs is longer than a laptop screen. On wide screens the tabs now wrap onto a second line so every one is visible; on a phone the row still scrolls sideways and the current tab is brought into view. Regression test added.

## 0.8.0 - 2026-12-12

* **Deadline radar** (Insights, Deadline radar): every open deadline (payments, cancellation dates, contract ends, warranties) as a blip on an animated radar. The closer to the middle, the sooner it is due; overdue ones glow in the red core, urgent ones pulse, a light beam sweeps round. Hover for the sender, amount and days left, click to open the document; the "Next up" list lights the matching blip. Four numbers on top: overdue, next 7 days, next 30 days and the money due within 30 days. No server code, it reads the deadlines Paperflow already has.

## 0.7.0 - 2026-12-12

* **Money flow** (Insights, Money flow): your year's spending as an animated river. Senders on the left, kinds of document on the right, ribbons as thick as the amounts, with light flowing through them. Hover to follow the money from a sender or a category, click to open its documents, switch the year, see the change against the year before. Computed in the browser from the document index, nothing leaves your Nextcloud.
* **Archive numbers (ASN) and QR labels for the paper originals.** Keep the paper in a binder? Give each document a number (document sheet, "Give the next number", or type your own) and print the sticker: Settings > Scanning > Archive labels makes an A4 sheet of QR labels (24 per sheet, 70 x 36 mm, or 65 per sheet, 38.1 x 21.2 mm), starts at the next free number and can skip labels you already used. Scan a sticker with the phone camera and Paperflow opens that document (`#asn/42`); the number is also found in the Ctrl+K palette ("asn 42").
* A number belongs to one document per user (a taken number is refused), can be changed or removed, and every change goes through the normal undoable history. Numbers up to 2 billion; labels show them padded (`000042`).
* The label PDF is made on the server without any library; the QR codes were decoded back with an independent reader to be sure they hold the right link.

## 0.6.0 - 2026-12-12

* **Pay run** (Insights, Pay run): all open bills in one SEPA bank file. Tick the bills (overdue and soon-due ones are ticked for you), pick the date, and Paperflow makes a standard ISO 20022 `pain.001.001.03` file that any online banking imports as a bulk transfer. You approve it with your TAN; Paperflow never touches your money. The file is checked against the official schema in the tests.
* **Invoice-fraud guard**: a bill that names another IBAN than the sender used before is marked "New IBAN", is never ticked for you, and asks for a second look before it goes into a file. Bills already in an earlier file, bills still waiting in Review and first payments to a sender are marked too.
* After the bank approved the transfers, one click marks every bill of that file as paid (each one can still be undone in its history). Earlier files are listed.
* The Money page links to the pay run.
* **Fix: the "Your paperwork year" page was squeezed into a 120 px column** (Insights, Year). The page shared a style class with the narrow year selector of the archive filters. Regression test added.

## 0.5.1 - 2026-12-11

* **Fix: the embedded original in Review is back and can no longer disappear** (issue #3). 0.5.0 hid the PDF frame whenever its new "is it blocked?" check was unsure, which is wrongly the case in privacy-hardened browsers (for example Waterfox or Firefox with strict protection) even though they show PDFs fine. The frame is now always shown, as before 0.5.0. If a proxy or a missing PDF viewer really keeps it empty, a single quiet line under it links to the original and to the viewer check. Thanks to andreasloeffl for the clear reports.
* The viewer check in Settings stays as a diagnostic, but its verdict no longer changes what Review shows.

## 0.5.0 - 2026-12-10

* **Expense reports** (Insights, Expenses): turn receipts and invoices into an expense claim for your employer, a client or your own books. A calm five-step flow (Period, Receipts, Details, Review, Export): pick a month, quarter or custom period (optionally a tag or sender), tick the receipts Paperflow proposes, check category, VAT and payment per line, review the totals by category with an animated donut, export. VAT is read from the document when it is printed (also from e-invoices), otherwise taken from the rates of your country (DE, AT, CH, IT presets); VAT is calculated per receipt in whole cents, rounded correctly. Foreign currencies use a rate you type in (nothing is looked up online). Mileage (km x rate) and per diem lines need no receipt (rates are guidance: check the current rules). Drag or use the buttons to reorder, everything works with the keyboard, light and dark, down to 390 px.
* **PDF, CSV and ZIP**: a cover sheet with totals per category and a VAT summary, the itemised table, and (with poppler on the server) the receipts themselves with their number stamped on every page; a CSV for Excel or LibreOffice (`;` and decimal comma in German and Italian, UTF-8, safe against formula injection); a ZIP with the receipt files named `NN_date_vendor_amount`. Saved to `Paperflow/Reports/<year>/` and downloadable; optionally a read-only link with expiry for your accountant or employer.
* **Lifecycle**: draft, submitted, reimbursed (with date and note). Receipts show "in report ER-2026-001" and cannot be claimed twice; duplicate receipts are flagged; removing a receipt frees it; deleting a report can be undone. When a bank statement shows the reimbursement, Paperflow suggests marking the report as reimbursed.
* **Fix: the original PDF is now always within reach in Review** (issue #3). The controls sit at the top of the card, a card without a preview picture opens the original by itself, and a frame blocked by a proxy header (X-Frame-Options, CSP) or a browser without PDF viewer is detected and explained with a prominent "Open the original in a new tab". New **Viewer check** in Settings, Scanning shows what your browser and server do and copies a report for GitHub. New `docs/TROUBLESHOOTING.md`.
* Fix: Italian and German strings, smaller polish.

## 0.4.0 - 2026-12-04

* **A much calmer menu.** One slim bar with five plain tabs (Inbox, Review, Archive, Insights, Settings), a search icon (opens the command palette; Ctrl/Cmd+K and `/` too) and one "+" button (upload, scan with phone). No dropdowns, no bell, no toggles. On phones a bottom bar with four tabs and the "+" in the middle; Settings is the gear in the header. What was a top-level tab is now a page: **Insights** has pills (Overview, Money, Subscriptions, Warranties, Tax, Savings, Year, Retention), **Settings** has General, Rules and Scanning. Theme and density moved to Settings, due dates and review items to a "Needs attention" card at the top of the Inbox. Old links (`#overview`, `#cashflow`, `#subscriptions`, `#warranties`, `#tax`, `#rules`) still work.
* **Savings Finder** (Insights, Savings): scans your archive for money you could keep, with an animated yearly total and cards with their evidence: price increases, duplicate insurances or subscriptions, early payment discounts (Skonto) you can still reach, bills that will cost fees, cancellation windows, credit notes without a payment, unusually high utility bills. Dismiss, snooze or mark as done; a counter shows what you saved so far. Weak ideas never count in the total.
* **Stack Splitter**: an office scanner often produces one PDF with many documents. Paperflow finds the boundaries (printed separator sheet, blank pages, new sender or letterhead, "page 1 of N" restarts) and cuts the stack into separate documents. Separator sheets cut automatically; everything else is shown in Review as a fan of pages with cut lines you can move before you confirm. The original stays in `Paperflow/Originals` and every split can be undone. Print the separator sheet once from Settings, Scanning. Needs poppler (and qpdf or pdfseparate + pdfunite) on the server; without them the feature is off and Settings says what is missing.
* **Retention Advisor** (Insights, Retention): how long each kind of document should be kept for Germany, Austria, Switzerland, Italy or in general, private or business, counted from the end of the document's year. Shows what can be removed now and how much space it takes, a timeline of ending periods, a "keep forever" flag per document and a guarded clean-up that moves documents to `Paperflow/Removed` with a preview and undo. Guidance, not legal advice; nothing is ever deleted automatically.
* **Your Paperwork Year** (Insights, Year): a tap-through story with documents, pages, hours saved (explained estimate), money in and out, biggest bill, busiest month, on-time payments, savings, subscriptions and a fun fact. Share it as a picture made in your browser with only the anonymised totals you tick. A notification announces it at the end of December (can be switched off).
* **Share to Paperflow** (Android): install the phone scanner as an app and share PDFs and photos from any app straight into your inbox. iPhone and iPad do not support this; Settings explains the alternatives.
* Fix: German and Italian texts of the command palette and menu were shown in English.

## 0.3.0 - 2026-12-03

* **New top bar.** Frosted, sticky header with an animated logo and grouped navigation: Inbox and Review with live counts, an "Insights" menu (Overview, Money, Subscriptions, Warranties, Tax) and a "Library" menu (Archive, Rules, Settings and your pinned views). Accessible menus (arrows, Home/End, Esc), a gliding active indicator, a quick-add "+" (upload, scan with phone, new rule, ask), a notification bell (deadlines, documents waiting for review, failed documents) with direct actions, global search with live suggestions, and a light/dark and density switch that is remembered per user. On phones: bottom tab bar with a "More" sheet and a header that hides while you scroll down.
* **Command palette** (Ctrl/Cmd+K, `/` to search, `?` for the shortcut sheet): fuzzy search over pages, actions, documents (title, sender, number, amount) and saved views, with recent items.
* **Saved views.** Save the Archive filters (type, sender, tag, year, amount, status, text) as a named view with icon and colour, pinned in the Library menu and the palette, with live counts.
* **Bulk actions** in the Archive: select with checkboxes, shift-click ranges or "select all in filter", then tag, change type, set sender, mark paid, move to a folder, read again or remove. One request, a result per document and a single undo.
* **Sender pages.** Click any sender: total spend and trend, payment behaviour, documents, subscriptions, next and last deadlines, IBANs, notes, and a safe preview to merge duplicate senders ("Telekom" / "Deutsche Telekom AG").
* **Send to your accountant.** Selected documents or a tax year become a ZIP with a cover sheet behind a read-only Nextcloud link with expiry and optional password (optionally mailed); a log shows what was shared and lets you revoke it.
* Polish: skeleton loaders, richer empty states, smoother chart entrances, consistent card elevation.

## 0.2.2 - 2026-12-02

* Review card: new "Full text" section with everything the built-in PHP reader / OCR found in the document (and which engine read it), loaded when you open it. Same text as in the document sheet; the review shortcuts do not fire while you read it (idea and patch by @andreasloeffl)

## 0.2.1 - 2026-12-02

* Fix: the Review card and the document sheet showed only a placeholder instead of the PDF when the server has no preview or OCR tools (thanks @andreasloeffl, issue #1). New "View document" button shows the original PDF or image in the browser's own viewer, plus "Open original"; Nextcloud's own preview is tried first for PDFs

## 0.2.0 - 2026-12-01

* **Cash flow forecast.** Weekly money in and out around a zero line and the running balance as an animated line; how far the money reaches (runway) from your documents and the subscriptions the radar found.
* **Cancellation assistant.** Pick a subscription or contract from the radar and get a letter draft with your own name and address (the Nextcloud profile, or what you used last time), as PDF in `/Paperflow/Outbox`; every cancellation you sent is followed up in a short list, and ended subscriptions drop out of the forecast.
* **E-invoices.** ZUGFeRD / Factur-X (the XML inside the PDF), XRechnung and Peppol, in both syntaxes (UN/CEFACT CII and OASIS UBL, invoice and credit note). The XML carries exact values, so seller, VAT id, IBAN, number, dates, totals, tax breakdown and every line are read instead of guessed; a detail view shows them.
* Money formatting per language and currency in the interface, new tests for cash flow, cancellations and e-invoices.

## 0.1.1 - 2026-12-01

* App Store listing: fewer screenshots so the store can fetch and show all of them

## 0.1.0 - 2026-11-29

First release.

* Inbox folder per user with background job, file listener and "Sort now"; uploads by drag & drop
* Text extraction: pdftotext / built-in PHP reader, ocrmypdf and tesseract (deu, ita, eng), searchable PDFs, optional Nextcloud AI OCR
* Understanding: document type, sender, date, amount, invoice number, IBAN, VAT id, payment / cancellation / warranty deadlines (DE, IT, EN)
* Learning from corrections (per-user naive Bayes and sender directory)
* Filing with name and folder patterns, rules, collaborative tags, review queue, undo of every action
* Deadline notifications, private "Paperflow" calendar, dashboard widget "Due soon", unified search provider
* Phone document camera (PWA) with edge detection, perspective correction and multi-page PDF
* Pay with one scan (EPC/GiroCode QR), paid-matching with bank statements, duplicate detection
* Subscriptions & contracts radar, warranty wallet, tax package (ZIP + PDF + CSV), "Ask your documents"
* Admin page with tool detection and install hints; occ `paperflow:process`, `paperflow:status`
* Interface in English, German and Italian, dark mode, phone layout, reduced motion
