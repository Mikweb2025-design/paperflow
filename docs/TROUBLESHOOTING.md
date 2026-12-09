# Troubleshooting

## The original PDF is not shown in Review ("viewer blocked")

Paperflow shows the original file in a frame inside the app. If a card has no preview picture (the server has no `pdftoppm`), the original opens by itself.
When the frame is empty or refused, Paperflow says so and offers **Open the original in a new tab**.

Common causes
- A reverse proxy or the web server sends `X-Frame-Options: DENY` (or `SAMEORIGIN` on a different origin) or a `Content-Security-Policy` with `frame-ancestors 'none'`. Allow `SAMEORIGIN` and `'self'` for `/apps/paperflow/`.
- A browser without a built-in PDF viewer (many phone browsers): use **Open the original**.

Check it: **Settings, Scanning, Viewer check** loads a tiny test PDF the same way and lists the response headers (status, Content-Type, X-Frame-Options, Content-Security-Policy) and your browser. Use **Copy report for GitHub**.

Suggested text for a GitHub issue:

```
Paperflow viewer check
- Embedded view: <result>
- HTTP status: <200>
- Content-Type: <application/pdf>
- X-Frame-Options: <value or not sent>
- Content-Security-Policy: <value or not sent>
- Browser: <user agent>
Nextcloud <version>, Paperflow <version>, behind <nginx / Apache / Traefik / none>
Does "Open the original" work?  yes / no
```

## No preview pictures (grey placeholders)

Thumbnails need `pdftoppm` (poppler-utils). The reader and OCR also use `pdftotext`, `ocrmypdf` and `tesseract`; Paperflow works without them (built-in PDF reader) but scans stay unread and cards show a placeholder.
Debian/Ubuntu: `apt install poppler-utils ocrmypdf tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng`. Admin settings show which tools were found; a custom path can be set there.
Without `pdftoppm` the expense report PDF cannot embed receipt pages either: it lists them and the ZIP has the files.

## Poppler / OCR tools are installed but not found

PHP may run with `disable_functions` containing `proc_open`, or in a container without the tools. Install them in the container that runs PHP, not on the host. The admin page shows `canRun`.

## Stack Splitter does not cut

It needs `pdfseparate` and `pdfunite` (poppler) or `qpdf`. Without them the card stays one document ("keep as one"). See Settings, Scanning.

## Expense reports

- A receipt is missing from the proposal: it needs an amount and a date, type receipt or invoice (or an `expense` / `Spesen` tag, or a boarding pass), a date inside the period, and it must not be in another report.
- "Exchange rate missing": type the rate for each foreign currency; nothing is looked up online.
- Mileage and per diem amounts are guidance only: check the current rules for your country.
