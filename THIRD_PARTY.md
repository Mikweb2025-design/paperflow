# Runtime dependencies

`composer.lock` fixes the exact sources. Build using `composer install --no-dev
--prefer-dist --no-scripts --optimize-autoloader`. Include the entire `vendor/`
directory, `composer.json`, `composer.lock`, `LICENSES/` and this notice in the app
archive. Composer is only needed at build time.

* **smalot/pdfparser 2.15.0**, source commit
  `5554d3d8e075332e591b6f16923ebc8bc0823e07`, LGPL-3.0.
  Upstream: <https://github.com/smalot/pdfparser>.
  Unmodified PHP source and copyright/license notices are redistributed in
  `vendor/smalot/pdfparser/`; its license is `LICENSE.txt` there.
  The GPL v3 incorporated by the LGPL is included in `LICENSES/GPL-3.0.txt`.
* **symfony/polyfill-mbstring**, exact version/source in `composer.lock`, MIT.
  Source and license in `vendor/symfony/polyfill-mbstring/`.

The app remains AGPL-3.0-or-later. Library sources stay separately replaceable in
`vendor/`; no obfuscation or license removal is applied. Include these sources
and the app modifications when distributing this experimental app build.

Runtime needs PHP >=8.1 and iconv, mbstring and zlib. Composer resolves against
PHP 8.1; this alone does not establish support across all Nextcloud/PHP versions.
Nextcloud's own Symfony classes may already be loaded: verify each target
Nextcloud release. The library itself uses the `Smalot\\PdfParser` namespace.

Synthetic PDF test data has a separate notice in `tests/fixtures/pdf-text/`.

## Browser OCR (build-time npm)

`package-lock.json` pins Tesseract.js 7.0.0, its Tesseract.js-core dependency,
PDF.js (`pdfjs-dist`) 6.5.438, pdf-lib 1.17.1 and the German, English and OSD (orientation) traineddata
packages 1.0.0. Run `npm ci --ignore-scripts` and
`node bin/build-browser-ocr-assets.mjs` to copy the required unmodified files to
`assets/browser-ocr/`. Node/npm are not required on the Nextcloud server.

Tesseract.js, Tesseract.js-core and PDF.js are Apache-2.0; pdf-lib is MIT.
The language npm package metadata declares MIT; the upstream tessdata repository
supplies Apache-2.0 for the model distribution. That text is preserved separately
in `LICENSES/tessdata-Apache-2.0.txt`. Transitive notices and bundled JS license
comments are copied into `assets/browser-ocr/licenses/`; the lockfile and
`assets/browser-ocr/packages.json` record package sources, versions and integrity.
`SHA256SUMS.json` records the generated asset hashes. Upstream JS, WASM and model files are copied unmodified.

Upstreams: <https://github.com/naptha/tesseract.js>,
<https://github.com/naptha/tesseract.js-core>, <https://github.com/naptha/tessdata>,
<https://github.com/mozilla/pdf.js>, <https://github.com/Hopding/pdf-lib>.

The dependencies are loaded only by the separate authenticated `/ocr` page.
Paperflow opens the page in an iframe when it runs Browser OCR.

PDF.js standard font files are also bundled unmodified under
`assets/browser-ocr/pdfjs/standard_fonts/`. Their `LICENSE_FOXIT` and
`LICENSE_LIBERATION` notices are retained in that directory. Liberation's font
licence includes its font embedding exception; the fonts are not represented as
being covered solely by PDF.js's Apache licence.
