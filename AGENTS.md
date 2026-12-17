# Paperflow repository instructions

## Project conventions

- Keep code and developer documentation in English. Follow the existing PHP and plain JavaScript patterns, Nextcloud controller and dependency-injection conventions, CSRF and access checks, and translation keys.
- Every new feature must include meaningful automated tests. Test-first development is optional. Add focused regression coverage for bug fixes where the faulty behavior can be reproduced.
- Use the existing test runners and fixtures. Keep regression tests active and preserve the behavior they check. Report failures with the failing case and the observed result.

## UI standard

- Follow [Paperflow UI standard](docs/UI_STANDARD.md) for all frontend design and implementation, including the standalone scanner and administrative views. Treat the standard as the target even when existing screens differ.
- The page-by-page review described in that document is pending; do not report it as completed without carrying it out.

## Test commands

Run commands from the repository root. [Testing](docs/TESTING.md) documents the suites and local setup. [.github/workflows/quality.yml](.github/workflows/quality.yml) and [bin/pack.sh](bin/pack.sh) define the automated gates and exact test list.

| Check | Command |
| --- | --- |
| PHP suite | `php tests/run.php` |
| Focused PHP tests | `php tests/run.php <class-name-fragment>` |
| Frontend unit tests | `bash tests/frontend/run-unit.sh` |
| Full frontend suite | `node tests/frontend/run.js` and all `tests/frontend/*.test.js` commands listed in `bin/pack.sh` |
| Archive naming with real Nextcloud and OCR | `bash tests/e2e/run-archive-naming.sh` with Playwright and Chromium set up as described in `docs/TESTING.md` |
| Release package | `bash bin/pack.sh dist` |

The Quality workflow runs PHP unit tests on PHP 8.1 and 8.5 and frontend unit tests on Node 22. Run packaging and the archive naming suite separately when validating a release or a change to the filing flow. For a local PHP-only run with Docker, use the images and commands in [Release readiness](docs/RELEASE_READINESS.md) and the [OCR lab](dev/ocr-lab/README.md).

## Build and release checks

- Use the committed Composer and npm lockfiles. Install runtime PHP dependencies with `composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader` and JavaScript dependencies with `npm ci --ignore-scripts`. Run `composer validate --strict`, `composer audit --locked --no-dev`, and `npm audit --omit=dev` as part of release validation.
- Build the browser OCR assets with `node bin/build-browser-ocr-assets.mjs` after installing the dependencies. The package gate checks the asset hashes and third-party files, PHP and JavaScript syntax, the test suites, the Nextcloud App Store manifest, and package contents.
- Treat a failing gate as a failing gate. If one failure stops packaging, run independent suites separately to report their results. Identify checks affected by unavailable dependencies or infrastructure. Historical results in the documentation apply to their recorded runs.

## Integration and OCR acceptance

- Use disposable local Nextcloud instances and synthetic fixtures for HTTP, OCR, and archive checks. Keep real documents, credentials, production data volumes, and generated evidence out of the repository and release package.
- Match the test environment to the behavior under test. The [OCR lab](dev/ocr-lab/README.md) provides setups with and without server OCR tools. The [phone lab](dev/phone-lab/README.md) covers the phone scanner. Use [Release readiness](docs/RELEASE_READINESS.md) for managed-host, device, and publishing checks.
- Document which environment and suites actually ran. DOM tests, real OCR in Node, browser tests against Nextcloud, and physical-device acceptance each provide different evidence. Describe coverage by the paths exercised and retain untested paths as review targets.
