# Paperflow: existing PDF text layers without server OCR

Current OCR orchestration is documented in [OCR_ORCHESTRATION.md](OCR_ORCHESTRATION.md). Historical whole-document text skipping and the separate upload-only OCR page described in earlier proof sections are superseded: image-bearing mixed pages now enter per-page recognition, hidden-layer coverage is conservative, and interactive imports use staged selection. Original proof results below retain their original scope.


Historical local development proof, 9 December 2026. Not published or installed on Hetzner. Results and version numbers below describe that proof, not necessarily the current branch; see [MODULES_AND_OCR.md](MODULES_AND_OCR.md) for the later integration.

## Result

A synthetic file reproduced the failure and the new PHP path fixed that case. Its two raster pages carry an invisible Type0/CIDFontType2 layer with Identity-H, embedded DejaVu Sans, CIDToGIDMap and ToUnicode. It is **not a FairScan export**.

| Check | Original | Modified |
|---|---|---|
| Engine | `php` | `php-pdfparser` |
| Full text | empty | 489 characters, both pages |
| Type | `other` | `invoice` |
| Sender | not recognised | Musterwerke Nord GmbH |
| Invoice number | not recognised | PF-2026-0042 |
| Date / due date | not recognised | 09.12.2026 / 23.12.2026 |
| Amount | not recognised | 119.00 EUR |
| Status | `review` | `filed` |
| Location | `/Paperflow/Inbox/scan.pdf` | `/Paperflow/Archive/2026/Invoices/2026-12-09 Musterwerke Nord GmbH Invoice 119.00 EUR.pdf` |

The generic upload name contained none of the expected fields. Filing used unchanged defaults, no manual confirmation and no fixture-specific rule.

## Baseline and environment

* Repository <https://github.com/Mikweb2025-design/paperflow>, tag `v0.4.0` and commit `9d4c89542fab1952c10ffb0735423195c0221bb5`; `main` matched the tag at checkout. The installed Hetzner app version was not inspected.
* Official `nextcloud:34-apache` image, digest `sha256:143c5910670b7364debbbbe99a82924d96dfe0a5fcc00c2c8639b366ffc4916c`: Nextcloud 34.0.6 (34.0.6.2), PHP 8.5.13 and SQLite. The unknown Hetzner PHP version, database and configuration were not replicated.
* Paperflow's actual `ToolBox` reported `pdftotext`, `pdftoppm`, `ocrmypdf`, `tesseract`, `heif-convert`, `pdfseparate`, `pdfunite` and `qpdf` missing. Local OCR remained enabled; AI refinement and external classification were off, and no Nextcloud AI provider was configured.
* Loopback port and separate Docker projects and volumes were used with the explicit `default` context. Another process changed the global context to `desktop-linux`; an accidentally created extra proof project there was removed. Other containers, volumes and production data were not changed.
* The default sandbox could not resolve GitHub or access the Docker socket. Approved execution outside it enabled checkout and Docker without changing socket permissions or sandbox rules.

## Change and limits

`Extractor` retains the existing `pdftotext` path, options, page limit and command-error behaviour. Without that program, `PdfTextLayer` reads the existing layer with `smalot/pdfparser` 2.15.0. The earlier simple `PdfText` parser remains for existing domain tasks. Parser errors are logged; text stays empty and the existing optional OCR fallback may run. Errors are not reported as successful OCR.

`composer.lock` pins `smalot/pdfparser` v2.15.0, commit `5554d3d8e075332e591b6f16923ebc8bc0823e07`, and `symfony/polyfill-mbstring` v1.44.1. Composer is needed at build time; code, autoloader and licences are packaged. Runtime requires PHP >= 8.1 and iconv, mbstring and zlib. Composer resolves against PHP 8.1. Namespace and runtime path were tested in a real Nextcloud app context.

* Input limit: 30 MiB, checked before reading; a bounded second read also guards against file growth. Paperflow's earlier administrator limit remains in force.
* Decoded content is limited to 16 MiB per stream; content at that limit is rejected to avoid treating a truncated Flate fallback as success. Object contents are limited to 64 MiB after parsing, nesting to 256, and image contents are not retained.
* `max_pages` limits text extraction while preserving the true total page count. It does **not** prevent all PDF objects from being read and parsed.
* Existing 400,000-character limit remains; the document API displays at most 20,000. Existing `Text::clean()` normalises typographic dashes.
* There is no separate hard process timeout or guaranteed maximum total memory. The post-parse object budget does not bound every intermediate allocation; PHP/worker limits still apply. The small measurements below do not establish worst-case behaviour for large, damaged or adversarial files.

## Fixtures and independent verification

`bin/pdf-text-fixtures.py` creates redistributable synthetic fixtures: `cid-ocr-layer.pdf` (two raster pages with invisible Unicode/CID text), `simple.pdf` (simple digital text), `image-only.pdf` (same pages with no text), `invalid.pdf`, `malformed.pdf`, `encrypted.pdf`, and `decode-limit.pdf` (small compressed file with an oversized decoded stream).

`pypdf` independently matched the complete CID layer to the expected text for both pages and extracted no text from either image-only page. Poppler rendered both visible pages outside the app container for visual inspection; those host tools were not available to the app container or used for its extraction.

Fixture content and generator: CC0-1.0; embedded DejaVu Sans: Bitstream Vera licence and DejaVu notices, included with the fixture. Runtime licences: smalot LGPL-3.0 and Symfony polyfill MIT; source and notices, including GPL v3, are packaged. See `THIRD_PARTY.md`.

## Automated tests

* At this historical stage the complete PHP suite passed **235 tests, 2,252 checks** on PHP 8.5.13 in Nextcloud and PHP 8.1.34 in a separate container.
* Seven new domain tests covered exact Unicode, reproduction of the original failure, page and total counts, simple/image-only/invalid/damaged/encrypted files, file size and decoded stream limits.
* Nine app-context checks in `lab/verify-extractor.php` covered path selection, missing tools, no OCR for existing text, logging, native priority and OCR fallback. Native/OCR path selection used `ToolBox` doubles rather than installed tools.
* `bin/pack.sh` passed PHP lint and the PHP suite, existing JS tests and syntax checks, and package hygiene. `composer validate --strict` passed; Composer reported no known advisories for the resolved dependencies at that time.

## End-to-end evidence

The repeatable flow used WebDAV MKCOL/PUT into the real Nextcloud inbox, Paperflow listeners and upload-triggered background jobs. `occ background-job:execute --force-execute` made the comparison deterministic; neither processing nor filing was simulated. Normal five-minute cron timing was not tested.

After initial CLI activation, the replay script restarted the container and waited for HTTP readiness. In a fresh replay, upload jobs were not registered before the restart but were registered afterwards; the cause was not investigated separately.

Separate fresh users avoided learned state and duplicate detection affecting the before/after comparison. Assertions checked stored full text, fields, status, path and hash. Original and stored SHA-256 matched in both cases: `4c077587321f3da9240c0664f31f514dec61bfc4b92c56cd4eea436fb7a2d419`.

Another import succeeded using the **unpacked app archive** rather than the checkout, confirming the Composer files and libraries were included. The browser displayed full text, detected fields and filed status; a screenshot was included in the handoff.

## Resource measurements

Three fresh PHP CLI processes per fixture, PHP text extraction only, excluding Nextcloud boot and total process RSS. Peak is `memory_get_peak_usage(true)`, including the initial 2 MiB allocation; two CPU cores and a 512 MiB PHP configuration.

| Fixture | Size | Pages | Duration | PHP peak |
|---|---:|---:|---:|---:|
| Simple text | 1,439 bytes | 1 | 4.90–5.59 ms | 2 MiB |
| Invisible CID layer | 855,751 bytes | 2 | 6.23–7.10 ms | 4 MiB |
| Ten repeats of the same two pages | 887,571 bytes | 20 | 9.01–10.08 ms | 4 MiB |

The repeated document shares page resources and is not an independent 20-page scan. Real phone scans with many distinct high-resolution images require separate measurement.

## FairScan and Hetzner remain open

No real anonymised FairScan PDF was available. Neither the cause for Mario's document nor this parser's compatibility with it is established. The next acceptance step is to inspect and import an original export locally and compare expected content and fields.

The local proof does not establish access to Hetzner's app directory or a supported upload path for a custom app. [Hetzner's additional-app guidance](https://docs.hetzner.com/storage/storage-share/faq/additional-apps/) describes the app manager and excludes technical support for additional apps. [Nextcloud code-signing documentation](https://docs.nextcloud.com/server/stable/developer_manual/app_publishing_maintenance/code_signing.html) describes re-signing changed signed apps and keeping signed apps signed in later releases.

The examined checkout and historical local package had no `appinfo/signature.json`; that experimental build was unsigned and retained manifest version 0.4.0. A maintainer's signing and release process needs separate investigation. Nothing was published, no PR opened and no production configuration changed. Start, comparison and stop instructions were included in the proof bundle README.
