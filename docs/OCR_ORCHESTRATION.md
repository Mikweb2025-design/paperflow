# OCR upload processing and recovery

Release candidate 0.6.1 integrates upstream 0.5.1. This replaces the earlier whole-PDF text-layer shortcut. Existing proof reports describe historical runs; this document describes the current implementation. See [release readiness](RELEASE_READINESS.md) for completed and outstanding gates.

## User flow

Pick or drop files into Paperflow to start the upload. Administration selects the normal method (Without OCR, Browser or Server), the browser language (German or English), and the list of server languages. The server combines requested and installed models. The upload uses one method, performs full recognition within the selected engine’s limits, and keeps the original when OCR replaces the upload. The browser tab should stay open until the upload finishes. The phone scanner continues to confirm its own result.

A direct stage binds the engine and language to the app configuration on the server. It allows one attempt with that engine. The validated candidate enters the inbox without manual confirmation. Results marked uncertain go to Review. When an engine cannot process a file, the UI uploads the original and shows a notice. A lost acceptance response is checked against the existing receipt and does not trigger a second upload. Older scanner and OCR API calls still use explicit confirmation rules.

## Page handling

PDF.js and the PHP reader inspect pages separately. Pure digital pages without image content are copied unchanged. Image-bearing pages are conservatively selected for OCR, even if they contain a page number, ordinary text, or an invisible text layer. Detecting some hidden text cannot establish complete scan coverage. Such hidden-layer pages are marked uncertain and require review. This can unnecessarily re-recognise a fully OCRed scan; disable OCR to retain its exact existing layer. This conservative policy prevents an incomplete OCR layer from hiding additional scan content.

For selected pages, the visible content is rendered and rebuilt with one new OCR layer. Old digital text is not overlaid on new text. Untargeted pages are copied in order. Server OCR uses OCRmyPDF `--force-ocr --pages ...`, or Tesseract plus qpdf; it does not use `--skip-text` for this path. PDF rotation metadata is normalised for recognition. Physically sideways/complex rotated content can still need review; recognition accuracy is not guaranteed.

Every requested page must yield text or an explicit failure/review condition. No-text alone is not evidence of a blank page; the engines use a low-resolution white-page check. The server independently extracts candidate text using Poppler; browser candidates are re-read with the PHP parser. Page counts and original text tokens are checked. Conservative token checks may flag harmless OCR spelling or punctuation changes. They cannot establish that all originally unencoded image text was recognised correctly. Non-white blank-looking pages may require review.

Whole-page rebuilding can change exact text, vectors, forms, signatures and layout. The selected original is retained separately under `Paperflow Originals`; OCR output is not a preservation substitute. Existing text extraction is identified as `existing-text` with `ocrApplied=false`.

Browser and Server OCR use the configurable upload limits, defaulting to 40 MiB and twenty pages. Browser OCR supports German and English, including both in one run. Stacks are inspected and split first, up to thirty pages/10 MiB, with OCR per part. Completed parts survive a later failure or cancellation. No automatic re-upload of the whole stack occurs.

Open an existing Paperflow PDF and select **Text locations in PDF** to see the lines the server can locate in the PDF text layer, including a searchable layer created by server OCR. Selecting a line marks its location on that page. **Analyse again in browser** also works for files originally received through the Nextcloud inbox. It reads digital pages and runs OCR on scans during the open session. Paperflow saves the resulting lines and positions for the displayed file revision. The archived PDF and its filing are unaffected.

## Capabilities and integration boundaries

On Linux with POSIX process signals and `setsid`, cancellation/timeout stops the OCR process group, including child workers; other environments can only guarantee parent termination and need separate acceptance.

Server PDF OCR requires Tesseract, the requested installed language, pdftoppm, pdftotext and either OCRmyPDF or qpdf. Image OCR needs Tesseract and its language. A failed language probe, administrator prohibition or missing pipeline component makes the corresponding capability unavailable. Rotated PDF normalization additionally needs qpdf and fails explicitly if unavailable. Browser availability is independent of server OCR and respects the bundled module's administrator and owner controls.

The normal server PDF extractor now applies the same per-page check. Incomplete/missing OCR forces review rather than silently filing a partly readable mixed PDF. Folder sync and Android share/camera uploads retain their existing entry points. They do not execute browser OCR in the background. The old standalone `/ocr`, `#modules/browser_ocr` and `#settings/extensions` URLs lead to Scanning settings; `?embedded=1` is the isolated runner.

## API and storage

All `/api/ocr/*` operations require an authenticated, allowed owner; mutations keep Nextcloud CSRF protection. No request can choose another owner. Candidate preview permits ordinary authenticated links and still checks ownership. Responses containing document data are not cached.

- `GET /api/ocr/capabilities?language=deu` (device check), or `?flow=direct` (admin method and languages)
- `POST /api/ocr/imports` (multipart file/language, or file and `flow=direct`)
- `GET /api/ocr/imports/{id}`
- `POST /api/ocr/imports/{id}/server` (boolean force)
- `POST /api/ocr/imports/{id}/browser` (candidate PDF, original hash, blank flags, duration)
- `POST /api/ocr/imports/{id}/browser-failure` (bounded error code)
- `POST /api/ocr/imports/{id}/cancel`
- `GET /api/ocr/imports/{id}/candidate/{attempt}`
- `POST /api/ocr/imports/{id}/accept` (attempt, boolean confirmed)

Imports and attempts have random identifiers and owner-hashed private directories. Limits: twenty open imports per owner and eight attempts per import. Worker and metadata locks protect concurrent execution/updates. A per-owner acceptance lock serialises the provenance receipt map. Selection persists the final file identity before its inbox move; a retry returns the existing receipt instead of creating another document. Only the chosen PDF enters classification/filing. Its output SHA-256 binds provenance to the exact selected bytes; classification reads that layer without silently running a different OCR engine. A later content edit invalidates this shortcut. The original and provenance remain separately addressable.

Unselected blobs are removed after acceptance. Other imports expire after 24 hours; access is denied after expiry and cleanup runs on the next regular cleanup job (five-minute interval) or new import. Cleanup also recovers a selected file stranded before its inbox move. A stopped cron cannot guarantee timely physical deletion. Accepted originals are permanent user files, not temporary staging. Configure Nextcloud cron for unattended jobs and cleanup.

## Local development and review

See [the lab instructions](../dev/ocr-lab/README.md), [review guide](../REVIEW.md) and [tool matrix](TOOL_COVERAGE.md). The lab has isolated volumes and loopback ports for tool-free Nextcloud (18087) and server OCR (18088), with the same app source mounted read-only. Source edits are reflected after reload; XML app-version changes require `occ upgrade`.

Tests use synthetic CC0 documents, real Tesseract WASM, real server tools, independent extraction, HTTP ownership/CSRF checks and controlled fault injection. Coverage reports distinguish pure policy decision ranges from broader orchestration line/block/edge coverage. They do not claim complete application coverage. FairScan exports, physical Android, native picker/OS drag-and-drop, managed-host installation and app signing remain separate acceptance cases. Hetzner was not modified.
