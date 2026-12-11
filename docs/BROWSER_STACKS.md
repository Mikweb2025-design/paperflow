# Browser separator sheets and stack splitting

The browser stack engine can analyse and cut PDFs without server commands. The 0.6.1 ordinary upload does not expose a manual stack preparation action. The existing server stack service remains available when its tools are installed. This page describes the engine and its earlier interactive proof.

## Use

Enable Browser OCR in Settings → Scanning. Ordinary import exposes stack preparation and OCR choices; OCR is initially enabled. Scanning settings retain the printable separator sheet.

PDF.js extracts page text and renders small previews in the isolated same-origin runner. `PAPERFLOW SEPARATOR` text or the existing separator-sheet dark-band thresholds produce suggestions. This is not a QR decoder and does not guarantee detection of rotated physical scans or arbitrary separator designs. No blank-page heuristic deletes pages automatically.

Review every page: keep it with the preceding page, start a new document, or remove it as a separator. The first retained page starts a document. The summary lists the document count and every removed page number. Confirmation is mandatory even for detected separators. All-separator layouts are rejected. Cancelling or skipping before confirmation uploads nothing for that input.

pdf-lib copies confirmed page groups to individual PDFs in original order, without rasterising the retained pages. A single unchanged group returns the original File. Actual splitting does not preserve signatures, interactive forms or document-level metadata. The local original remains unchanged. Each part uses the existing non-overwriting WebDAV uploader. If OCR was enabled, each supported part goes through the existing OCR engine and text review before upload. Already uploaded parts remain if later work fails or is cancelled. Uploads are not a transaction.

Limits: PDF only; 10 MiB input, 30 pages, 10 MiB per output part, 20 MiB combined output. Optional OCR retains its existing 5-page/50-MiB limit per OCR part (stack creation still limits parts to 10 MiB) and German/English support. Each part uses per-page OCR assessment; existing text does not hide image-bearing mixed pages. PHP's text-layer reader handles subsequent server extraction. Keeping the browser open is required; folder sync and Android share-target imports do not invoke this preparation. There is no tool-free server background splitting in this change.

## Implementation and verification

`js/pf-stack-engine.js` owns page analysis, explicit disposition planning and cutting; it loads only inside the isolated OCR runner. `js/pf-import.js` expands confirmed inputs into sequential part imports using the existing module, permissions and cancellation flow. No new server process or external runtime dependency is introduced. Administration/user disablement of the Browser OCR module also disables this browser stack path.

`node tests/frontend/stack-engine.test.js` tests marker/band recognition, a raster-only black-band page in an actual PDF, leading/consecutive/trailing separators, manual starts, invalid/all-excluded plans, real PDF cutting and independent PDF.js text/order checks, unchanged-file identity, page limits, password rejection, cancellation and import expansion. The existing OCR/import/frontend suites remain applicable. Node tests use PDF.js's legacy bootstrap for Node built-ins; optional standard-font diagnostics do not establish browser compatibility. The package gate includes the new test.

## Historical acceptance: 0.4.5

The local Chrome test used the existing synthetic two-page image PDF: enabled stack preparation, manually started a second document, confirmed the layout, reviewed OCR for both one-page parts and used the existing uploader. Automatic image-band detection is covered by the real-PDF engine test rather than this browser fixture. Native file picker/OS drag/drop, physical Android, skewed separator sheets and deployment on Hetzner remain separate acceptance work.

Observed local result: the first one-page OCR PDF was filed as an invoice (11900 cents); the second one-page OCR PDF went to review. Both used `php-pdfparser`. The second PUT initially returned 503 during an agent-triggered local app version upgrade; after upgrade and retry it succeeded. This is not a clean uninterrupted upload benchmark. No server tool was available in the inspected app context.
