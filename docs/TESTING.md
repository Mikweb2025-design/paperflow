# Testing

Current release gates and outstanding acceptance are recorded in [RELEASE_READINESS.md](RELEASE_READINESS.md). Results from earlier versions below are historical evidence.

For the integrated phone scanner, new workflow/DOM/QR tests, real two-page OCR and HTTPS acceptance commands see [dev/phone-lab](../dev/phone-lab/README.md). `bin/pack.sh` now gates these tests too. jsdom is a DOM/event test, Node WASM tests the actual packaged OCR engine, and the HTTP test checks real server processing. None substitutes for Safari/camera acceptance on a physical phone.

For the current OCR selection/comparison, synthetic fixtures, HTTP fault checks, real WASM and coverage commands see [dev/ocr-lab](../dev/ocr-lab/README.md) and [OCR_ORCHESTRATION.md](OCR_ORCHESTRATION.md). Historical counts below are not current coverage claims.


## OCR settings regression

`node tests/frontend/ocr-settings.test.js` checks central read-only routing, status/language/permission transitions, shared import controls and the original-upload path. `node tests/frontend/ocr-admin.test.js` checks the real admin DOM/save payload in EN/DE/IT. Both are package gates. `php tests/run.php OcrImportSettings` verifies shared administrator state, user override rejection and background OCR independence.

`tests/e2e/ocr_settings.py` uses disposable ordinary/admin accounts on real Nextcloud. Supply `PF_PASS` and `PF_ADMIN_PASS` through the environment and follow its usage comment. It restores the central mode, checks API authorization and enum validation, runs actual German WASM/PDF recognition, compares success colours with Viewer check, exercises the native file chooser without uploading a document, and checks keyboard focus and layout at 390/768/1544 px. It is not physical-device acceptance.

## Unit tests (no Nextcloud needed)

The Quality workflow runs `php tests/run.php` on PHP 8.1 and 8.5 and `bash tests/frontend/run-unit.sh` on Node 22. A separate Ubuntu job builds and validates the package on both PHP versions using `bin/pack.sh`. Run the Docker end-to-end checks separately using the commands below.

```sh
php tests/run.php                 # OK: 262 tests, 2940 checks, 0 failed
node tests/frontend/run.js        # OK: 3153 checks, 0 failed
node tests/frontend/fuzzy.test.js # OK: 50 checks (same numbers as lib/Domain/Fuzzy.php)
node tests/frontend/nav-palette.test.js   # OK: 125 checks (top bar and palette helpers)
node tests/frontend/workspace.test.js     # OK: 12 checks (saved views, filters)
node tests/frontend/qr.test.js    # OK: qr 56 checks, 0 failed
node tests/frontend/scan.test.js  # OK: 163 scan checks, 0 failed (detect 5.6 ms/frame)
```

Expense reports and the viewer (real Nextcloud; receipts from `bin/demo-expenses.py`):

```sh
node tests/frontend/expenses.test.js
python3 tests/e2e/expenses.py --base http://localhost:8740 --user demo --password <pw>      # API, real PDF/CSV/ZIP
python3 tests/e2e/expenses_ui.py --base http://localhost:8740 --user demo --password <pw>   # wizard, keyboard, 1280/768/390, light/dark
python3 tests/e2e/viewer.py --base http://localhost:8740 --user demo --password <pw>        # original viewer, blocked frame, viewer check
```

Covered: type detection in DE/IT/EN, dates in every common format, amounts (EU/US/CH), IBAN checksum, VAT ids,
invoice numbers, payment/cancellation/warranty deadlines, sender detection and the learned directory, the classifier
learning from corrections (and not from automatic filing), file name and folder patterns, rules engine, undo planner,
statistics, pure-PHP PDF reader, highlight boxes, products and billing periods, subscriptions radar, warranty wallet,
tax package, "ask your documents" (EN/DE/IT), EPC payload, QR encoder (bit-exact with python-qrcode, decoded with OpenCV),
bank statement parser (text, CSV, camt.053), payment matcher, duplicates (MinHash), the scanner's edge detection,
homography and PDF builder, i18n parity.

All test documents are fictional and rendered by `bin/demo-docs.py` (`tests/fixtures/samples.json` holds their text
and the expected fields).

## End-to-end with Docker

The local archive naming suite runs on a disposable Nextcloud with Browser and Server OCR. It checks final archive paths over WebDAV, filename rules, review previews, and immediate inbox processing. Run it after installing the app dependencies and building the browser assets:

```sh
playwright_dir=$(mktemp -d)
npm install --prefix "$playwright_dir" --no-save playwright@1.63.0
"$playwright_dir/node_modules/.bin/playwright" install chromium
NODE_PATH="$playwright_dir/node_modules" bash tests/e2e/run-archive-naming.sh
```

The runner starts and stops its own container using a loopback port and synthetic documents. The PHP and JavaScript naming tests are also part of `bin/pack.sh`.

Run the custom document type browser test with the same setup. It checks colours when creating and
editing a type, invoice processing, and the independent effect of the spending switch. The runner
creates an empty test account.

```sh
NODE_PATH="$playwright_dir/node_modules" bash tests/e2e/run-archive-naming.sh custom-types
```

```sh
docker run -d --name nc-paperflow -p 8740:80 -e SQLITE_DATABASE=nc -e NEXTCLOUD_ADMIN_USER=admin \
  -e NEXTCLOUD_ADMIN_PASSWORD=<pw> -e NEXTCLOUD_TRUSTED_DOMAINS="localhost 127.0.0.1" nextcloud:32
docker exec -u 0 nc-paperflow sh -c "apt-get update && apt-get install -y poppler-utils ocrmypdf tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng"
python3 bin/demo-docs.py
bin/deploy-local.sh nc-paperflow
bin/e2e-reset-user.sh nc-paperflow 8740 demo <pw>          # WebDAV upload of 32 documents + occ paperflow:process --remind
python3 tests/e2e/api_check.py --base http://localhost:8740 --user demo --password <pw> --ocr --undo
python3 tests/e2e/browse.py --base http://localhost:8740 --user demo --password <pw> --out /tmp/shots \
  --views inbox,review,overview,archive,subscriptions,warranties,tax,rules,settings [--dark] [--phone]
python3 tests/e2e/sort_demo.py --base http://localhost:8740 --user demo --password <pw> new-docs/*.pdf
```

`api_check.py` verifies: recognition, renaming and filing, OCR of scans and photos, highlight boxes, the duplicate
going to review, paid-matching from the bank statement, subscriptions (monthly, price increase, cancellation
deadline), warranty wallet, tax package ZIP (documents + CSV + summary PDF), three questions in DE/IT/EN, the EPC
payload and its QR decoded with OpenCV, unified search, notifications, undo and filing again.
`browse.py` opens every view logged in (Playwright + Chrome), fails on JavaScript errors and reports horizontal overflow.

Workspace in the browser (top bar, palette, bell, quick add, theme, saved views, bulk + undo, sender page, share link opened logged out, 1280/768/390 px, light and dark):

```sh
python3 tests/e2e/workspace.py --base http://localhost:8740 --user demo --password <pw> --out /tmp/pf-ws
```

Results for 0.3.0 (2026-12-04): NC 32.0.x and 35.0.x, 26 checks each, no JavaScript errors, no horizontal overflow, `nextcloud.log` without Paperflow warnings; `api_check.py` all checks passed.

## Results for 0.1.0 (2026-11-30)

| Nextcloud | OCR tools | api_check | Browser (light, dark, 390 px phone, phone dark) | nextcloud.log |
|---|---|---|---|---|
| 32.0.15 | poppler, ocrmypdf 16.7, tesseract 5.5 (deu, ita, eng) | 26/26 passed | 9 views each, no JS errors, no overflow | no warnings or errors |
| 35.0.3 | none (built-in PHP reader only) | 21/21 passed (unreadable scans wait in the review) | 9 views, no JS errors, no overflow | no warnings or errors |

Scanner page `/apps/paperflow/scan` on both: 200, own CSP with nonces, `Permissions-Policy: camera=(self)`, manifest and
service worker registered; with a fake camera (Chrome `--use-file-for-fake-video-capture`) the page is detected and
captured automatically.
