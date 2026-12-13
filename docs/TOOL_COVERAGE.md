# External tool coverage and remaining gaps

Current local version: 0.5.2. See [OCR orchestration](OCR_ORCHESTRATION.md) for user-visible selection, comparison, preservation and review rules. This matrix distinguishes server/background capabilities from explicit foreground browser alternatives.

| Tool | Purpose in Paperflow | Implemented alternative / remaining gap |
|---|---|---|
| `pdftotext` (Poppler) | Reads already encoded PDF text. **It performs no OCR.** Also supplies word coordinates/highlights, server candidate verification and stack page text. | Packaged Smalot reads existing text without external binaries. Browser OCR outputs are re-read by PHP. Poppler remains required for independent server OCR output verification, background word coordinates and server stack analysis. |
| `pdftoppm` (Poppler) | Renders PDF pages to images for OCR, thumbnails and stack page/ink analysis. | PDF.js renders foreground browser pages and stack previews. Background rendering/thumbnails and server stack analysis still need the binary. |
| `tesseract` | Server recognition of image pixels, including requested language data. | Packaged Tesseract.js recognises PDF/JPG/PNG on the user's device in German/English. Browser processing needs an open session; it does not supply unattended folder/sync OCR or server word positions. |
| `ocrmypdf` | Orchestrates rendering/Tesseract/PDF output on the server. | The new server path targets selected pages with `--force-ocr`, checks each page and independently reads output. Browser OCR creates a searchable PDF while copying untargeted pages. Neither guarantees preservation of forms/signatures/vectors on rebuilt pages. |
| `pdfseparate` and `pdfunite` (Poppler) | Alternative server pair for page-range splitting and joining. | pdf-lib cuts and joins confirmed parts in the foreground browser stack flow. The existing background `Stacks` service still needs its tool pipeline. |
| `qpdf` | Preferred server page cutter; new server OCR fallback joins Tesseract pages and normalises PDF rotation. | pdf-lib handles foreground browser page copying/joining. The server fallback and rotation-normalisation path still need qpdf. It does not recognise text or render pixels. |
| `heif-convert` | Converts HEIC/HEIF before existing server image OCR. | No browser replacement in this work; interactive OCR accepts PDF/JPG/PNG. Convert phone photos or use the existing supported server conversion path. |

## Separator sheets and stacks

Printable separator generation is already pure PHP. Explicit browser imports can detect separator candidates, review page dispositions, remove confirmed separators and split a PDF without server binaries. Sequence: review split → build parts → OCR each part → confirm/accept. The limits remain thirty pages/10 MiB per stack and five pages/50 MiB per browser OCR part. Previously completed parts survive a later failure. See [BROWSER_STACKS.md](BROWSER_STACKS.md).

The background `Stacks` service retains its dependency checks: pdftotext and pdftoppm, plus qpdf or the pdfseparate/pdfunite pair. A file arriving by folder sync does not invoke browser code. Thus foreground stack functionality is implemented without server tools; unattended no-tool stack splitting is not.

On Debian/Ubuntu `poppler-utils` supplies pdftotext, pdftoppm, pdfseparate and pdfunite. Tesseract, its language packages, OCRmyPDF and qpdf are separate components. The local server lab installs and records their versions; this does not establish that managed hosting permits installing them.

## What the proof establishes

The synthetic mixed page contains ordinary digital text and rasterised invoice text on the same page. Both engines read both regions; no global “any PDF text” bypass remains. Image-bearing pages with hidden OCR are conservatively recognised and require review because complete coverage cannot be inferred. Pure digital pages remain copied unchanged unless full re-recognition is selected.

The isolated tool-free Nextcloud offers browser OCR, accepts one confirmed result, preserves the original and uses the ordinary classification flow. The second lab executes real queued server jobs and comparison. Full results, injected errors and coverage are reported separately; successful command exits are not treated as content acceptance. Actual FairScan exports, physical Android, native file picker/OS drag-and-drop and signed installation on Hetzner remain separate tests.
