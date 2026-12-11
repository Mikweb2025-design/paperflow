# Browser OCR

Browser OCR runs on the user's device with packaged Tesseract WASM, PDF.js and pdf-lib. It does not require pdftotext, Tesseract or OCRmyPDF on the Nextcloud server. Recognised text and the selected searchable PDF are uploaded to the authenticated user's Paperflow; the OCR computation and language models stay local to the browser.

## Entry points

- **Nextcloud → Administration → Paperflow → Text recognition**: administrators can allow server OCR when the necessary tools and language data are available, and choose the upload method. Server OCR is selectable for uploads when enabled and supported for at least one format. The Browser OCR choice enables the browser engine. The upload choice applies to every account.
- **Settings → Scanning → Text recognition**: display the central method and the server status, including missing tools. Run the device check with the centrally configured Browser OCR language. A successful check uses the same green verdict style as Viewer check.
- **Upload** starts after file selection. The configured method processes the file and sends the result to the inbox. OCR covers all nonblank pages. If the configured method cannot process a file, the original is uploaded and Paperflow reports the fallback.
- **Phone scanner**: capture/crop pages, recognise text, and confirm the searchable PDF in the scanner. The uploaded document awaits review.

Browser OCR uses German and English together by default. In Administration, an administrator can also choose German or English alone. Server OCR uses the configured language list, filtered to installed Tesseract models. The list `deu+eng` enables both in the same recognition pass when both are installed. The phone scanner retains its language control. Without OCR uploads the original directly. Inbox and synchronized files follow the server OCR switch. When server processing produces a searchable PDF, Paperflow saves the original bytes in `Paperflow Originals` before replacing the inbox file.

## Recognition and review

Ordinary uploads use one OCR engine. The original is retained separately when OCR produces a new PDF. Uncertain OCR results are routed to Review. The comparison and manual stack preparation panels are no longer part of Upload. Full-page OCR can change the text or PDF structure. Keep the original when a signature or interactive form matters.

Before recognition, the browser checks raster content with a bundled Tesseract OSD worker. When orientation confidence reaches 14, Paperflow applies the clockwise quarter-turn correction to the rendered page, then generates the PDF from that corrected image. Sparse or uncertain results keep their current orientation. The extra worker starts only for image inputs and PDF pages that need OCR on raster content. Both workers are stopped on cancellation. OSD models and WASM are served by the same Nextcloud instance.

## Limits and mobile operation

The administration card separates the upload limits from server inbox limits. Each defaults to 40 MiB and 20 PDF pages. Both upload OCR engines use the upload limits for the source and searchable output. When a PDF exceeds the OCR page limit, ordinary upload can store the original. The next inbox processing pass uses its own settings. The dedicated phone scanner retains its 50 MiB and five-page bounds.

Rendered pages target 180 DPI, capped at 2600 pixels per side and six million pixels. Compressed file size does not bound peak image-decoding or WASM memory. Keep the browser open; suspended tabs cannot guarantee completion.

Capture uses the existing scanner's crop/perspective functions. Camera APIs require a secure context; trusted HTTPS is needed for a LAN phone URL. The QR is derived from the validated Nextcloud/configured scanner URL, not a hard-coded address. Home Screen installation and iOS/Android sharing have different platform constraints; see [mobile capture](MOBILE_CAPTURE.md).

## Quality assurance

The package gate executes the real bundled OCR engine on freely redistributable synthetic fixtures: digital/image/mixed pages, page-number scans, invisible OCR and rotated pages, plus two ordered camera-style JPEG pages. DOM/state tests cover capabilities, scanner review/retry/cancel, errors, comparisons and QR generation. HTTP tests independently re-extract browser-generated PDF text on Nextcloud, verify document fields and selected-byte identity, and exercise owner isolation and duplicate-free acceptance.

These checks do not establish OCR quality for arbitrary photos, actual FairScan exports or every phone/browser. See [release readiness](RELEASE_READINESS.md), [testing](TESTING.md) and [third-party notices](../THIRD_PARTY.md).
