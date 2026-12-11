# Release readiness: 0.6.1

This is the release candidate combining upstream main `dcc1b15894d5226a5ac90b7d5c4bc42789822dda` (v0.5.1) and the integrated OCR/mobile work. It is not a published release. [REVIEW.md](../REVIEW.md) describes the difference from main. The generated acceptance report records exact commits, commands, results, image identities and package hashes for this integration.

## Quality gates

| Gate | Implementation / acceptance |
|---|---|
| Repository conventions | Existing plain JS/PHP, Nextcloud controllers/DI/CSRF, existing test harness and translations retained; code and developer documents in English |
| PHP compatibility | Full suite executed on PHP 8.1 and PHP 8.5; environment-dependent checks reported separately |
| Central OCR configuration | Admin-only enum with shared read-only user display; user override rejected; real admin/user/API tests in both local variants |
| Frontend | Existing suites plus OCR policy, engine/worker failures, imports, scanner state, QR, module and merged Scan settings DOM checks |
| Actual OCR | Real bundled WASM against redistributable synthetic fixtures; independently extracted text, fields, page count/order and one text layer |
| HTTP integration | Both local tool-free and server-tools Nextcloud; real jobs, comparison/selection, fallback, cancellation, ownership, CSRF, limits, expiry and cleanup |
| Upstream integration | Expense API/export tests and browser wizard/viewer regression tests; no removal of upstream migration/assets |
| Coverage | Instrumented policy/scanner source ranges and PHP orchestration line/block/edge reports; uncovered paths remain review targets, not hidden by a percentage gate |
| Dependencies | Locked Composer/npm dependencies; runtime advisory checks; packaged third-party licences and OCR asset SHA-256 verification |
| Packaging | PHP/JS syntax and suites, real WASM, five-page scenario, App Store schema and runtime hygiene required by `bin/pack.sh`; schema-download failure stops packaging |
| CI | Workflow added for PHP 8.1/8.5 and Node 22. Check hosted execution on the intended release commit. |
| Local upgrade | Exercise the candidate in disposable instances. Earlier local builds used a higher version, so start with separate test data for candidate 0.6.1. |

Run the package gate after installing locked dependencies and building local OCR assets:

```sh
composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader
composer validate --strict
composer audit --locked --no-dev
npm ci --ignore-scripts
npm audit --omit=dev
node bin/build-browser-ocr-assets.mjs
bin/pack.sh dist
```

Local Docker recipes and acceptance commands are in [the OCR lab](../dev/ocr-lab/README.md) and [phone lab](../dev/phone-lab/README.md). For PHP 8.1 standalone compatibility:

```sh
docker build -f dev/ocr-lab/Dockerfile.php81 -t paperflow-release-php81 .
docker run --rm -v "$PWD:/app:ro" -w /app paperflow-release-php81 php tests/run.php
```

## Open UX TODO: accept the revised OCR settings

- [x] Remove the permanent inbox OCR notice and redundant administrator copy.
- [x] Use a compact dropdown in Administration and display the selected method in Scanning. Keep the green device-check result.
- [x] Start ordinary uploads directly after file selection. Remove the upload dialog and configure the OCR language in Administration.
- [ ] Review the replacement on desktop and iPad/narrow screens with the user before marking this TODO complete. Preserve central configuration, actual capability checks, stack-tool warnings and safe OCR fallback behavior.

## Required before publication or managed-host installation

- Complete the OCR settings UX TODO above; user acceptance of the revised presentation is pending.
- Resolve or explicitly accept content findings from the synthetic expense export: sender detection chose an address for one restaurant and a taxi was categorised as accommodation. Export layout and arithmetic passed; these field errors are not an OCR-quality pass and were not repaired by the upstream integration.
- Execute the new CI workflow on the intended release commit and review any reported failures.
- Independently review original retention, authenticated staging/preview/acceptance, concurrency and administrator restrictions.
- Accept the merged build on physical iPad/iOS and Android, including native camera/file picker, memory pressure, interrupted foreground OCR and image quality. Earlier iPad testing does not establish acceptance of this merge.
- Test an actual anonymised FairScan export. Synthetic Unicode/CID PDFs demonstrate that case only.
- Confirm the target Nextcloud/PHP versions and advertised Nextcloud version range; current full integration uses Nextcloud 34.0.6, not a complete supported-version matrix.
- Review performance/resource limits with representative documents. The default 40 MiB compressed upload limit and 20-page OCR limit do not bound peak memory. Check representative multi-page scans on physical devices.
- Validate the final installable archive, app signing, Nextcloud App Store requirements and managed-host installation/update path. No signing key or production-host access is assumed.

Hetzner has not been changed. Publication, a production installation and native-device acceptance remain separate actions. Do not equate a passing local package command with these gates.
