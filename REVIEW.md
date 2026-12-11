# Review: changes relative to upstream main

This branch integrates upstream `dcc1b15894d5226a5ac90b7d5c4bc42789822dda` (v0.5.1) with the OCR and mobile scanning work. The app manifest is 0.6.1. This is the unsigned release candidate. See [release readiness](docs/RELEASE_READINESS.md) before installation outside the development environments.

## Reproduce the comparison

```sh
git status --short
git merge-base --is-ancestor upstream/main HEAD
git log --oneline upstream/main..HEAD
git diff --stat upstream/main HEAD
git diff --name-status upstream/main HEAD
git diff upstream/main HEAD -- lib js templates appinfo
```

Use the two explicit revisions: plain `git diff` only shows uncommitted changes. The branch is based directly on GitHub main. It contains one release commit.

## Functional scope beyond main

| Area | Upstream main | This branch | Main review entry points |
|---|---|---|---|
| Existing PDF text | Native pdftotext or simple PHP reader | Bundled PHP parser also supports Unicode/CID/ToUnicode layers, with size/decoded-stream limits | `PdfText.php`, `Extractor.php`, `composer.lock`, `tests/fixtures/pdf-text` |
| Browser OCR | No integrated browser recognition | Packaged Tesseract WASM, German/English, per-page PDF/image recognition and searchable output, automatic orientation, 40 MiB and 20 pages at default upload limits | `pf-ocr-engine.js`, `PdfTextLayer.php`, `ocr-real.test.js` |
| Mixed PDFs and pages | Limited existing extraction/OCR path | Image-bearing pages can be rebuilt even with existing text; unchanged pages copied; uncertainty and lost text force review | `ServerOcr.php`, `OcrResult.php`, `pf-ocr-policy.js` |
| Direct upload | Existing upload/processing | Central method and languages; private staging; automatic acceptance of one candidate; original retained | `OcrImports.php`, `OcrWorkspace.php`, `OcrImportsController.php`, `pf-import.js` |
| Background processing | Existing server processing | Per-page completeness checks; selected browser result survives classification without another OCR pass | `Extractor.php`, `Processor.php`, `OcrAttemptJob.php`, `OcrCleanupJob.php` |
| Batch splitting | Server PDF tools | Browser splitting engine and tests; ordinary upload has no manual browser splitting action | `pf-stack-engine.js`, `pf-import.js`, `BROWSER_STACKS.md` |
| Phone scanner | Capture, crop, perspective correction and image PDF | OCR in the scanner, per-page text review, retry and searchable PDF; forced document review after upload | `pf-scan-ocr.js`, `pf-scan.js`, `ScanController.php`, `MOBILE_CAPTURE.md` |
| Scan settings | Server/tool settings and viewer diagnostics | Central admin-only upload method; read-only user display, green device-check verdict; dynamic phone URL/QR; old extension/OCR links redirect here | `pf-mega.js`, `pf-browser-capabilities.js`, `ScanAccess.php` |
| Bundled contributions | No registry | Trusted built-in module definitions and administrator-controlled Browser OCR | `ModuleRegistry.php`, `pf-modules.js`, `MODULES_AND_OCR.md` |
| Quality and packaging | Existing PHP/JS tests and pack script | PDF fixtures, policy/failure/security/DOM/real-WASM/HTTP tests, asset hashes/licences, CI PHP 8.1/8.5, stricter package gates | `tests`, `bin/pack.sh`, `.github/workflows/quality.yml`, `THIRD_PARTY.md` |

Expense reports, PDF/CSV/ZIP expense exports, the expense migration and viewer diagnostics come from upstream 0.5.0/0.5.1. They are preserved and regression-tested, not counted as our new features. Merge-specific UI regression tests render both upstream diagnostics and the OCR/QR controls in English, German and Italian. The viewer test now reflects upstream 0.5.1's rule that uncertain detection must keep the original frame visible.

## Review order and boundaries

1. Read `docs/OCR_ORCHESTRATION.md` and `docs/MOBILE_CAPTURE.md` for behavior and limits.
2. Inspect decision/completeness checks and the immutable-original/acceptance paths before the UI.
3. Inspect real-engine fixtures, fault tests, ownership/CSRF checks and generated coverage, including uncovered ranges.
4. Inspect the package manifest, dependency lockfiles, licences and release gates.

The Docker labs in `dev/ocr-lab` and `dev/phone-lab` use disposable accounts with locally supplied or generated passwords. The runtime package excludes these labs and uses normal Nextcloud authentication.

File selection starts upload directly. The central method and languages are set in Administration. Comparison, restarts and manual stack preparation are absent from ordinary uploads. Native iOS share intake, family/school/calendar/email functions and a native scanner app are not implemented. Existing camera/crop functions are upstream features; this work adds browser OCR to that scanner.

Code and technical documentation are English. User-facing text follows the existing English/German/Italian conventions. Historical proof reports retain their original scope; they are not current release acceptance evidence.
