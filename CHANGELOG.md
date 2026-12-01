# Changelog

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
