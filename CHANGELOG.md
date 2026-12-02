# Changelog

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
