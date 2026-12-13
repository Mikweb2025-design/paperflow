# Bundled modules and integrated browser OCR

Release candidate 0.6.1 integrates upstream 0.5.1. Current user behavior, limits, page handling and API states are described in [Browser OCR](BROWSER_OCR.md), [OCR orchestration](OCR_ORCHESTRATION.md) and [mobile capture](MOBILE_CAPTURE.md). Browser settings live under Settings → Scanning; old Extensions/module/OCR URLs redirect there. OCR is enabled initially for interactive imports, and browser results require confirmation.

## Module conventions

This is a small internal registry of trusted, bundled contributions. It does not
load third-party PHP/JavaScript from settings, install plugins or expose an SDK.

- `Domain/ModuleDefinition.php`: validated immutable metadata.
- `Module/BrowserOcr.php`: the bundled PHP definition.
- `Service/ModuleRegistry.php`: registration and effective per-user state.
- `Controller/ModulesController.php`: owner-scoped JSON API.
- `js/pf-modules.js`: client registry, settings UI and generic view mounting.
- `js/pf-module-browser-ocr.js`: lightweight contribution; no OCR libraries.
- `js/pf-import.js`: queue/review/error UI and isolated runner bridge.
- `js/pf-ocr-engine.js`: shared OCR/PDF processing, loaded only in the OCR page.
- `js/pf-upload.js`: shared WebDAV uploader with atomic no-overwrite preconditions.

A bundled module adds a definition and registration, a fixed client contribution,
translations in en/de/it, and an admin default/control when applicable. Generic contributions can use `#modules/{id}` and `mount(host, context)`; Browser OCR redirects that route to Scanning and exposes `createProcessor()` for imports.
No change to the central page router is needed for another registered module.
The dummy-module tests demonstrate registration, settings and mounting without
creating production placeholders. Disabling a module does not remove its data.

Nextcloud dependency injection, authenticated controllers, CSRF defaults, existing
`PF.h`/`PF.api`/workspace modal, plain JS and the existing test harness are retained.
No new database schema is introduced. User module preferences live in Nextcloud
user config JSON (`modules`); generic settings cannot accept a client-supplied UID.

Family/school functionality is deliberately not implemented. A future module can
add owner-scoped children, schools, contacts and appointments independently of
files, with optional document links. That will need its own migrations, endpoints,
permissions, validation and tests. The registry does not provide those domain rules.

## API and isolation

`GET /api/modules` returns bundled module descriptors and effective state.
`POST /api/modules/{id}` accepts only a boolean `enabled` for account-configurable modules. Browser OCR is centrally managed, so account updates to it return 403. Previously saved Browser OCR account preferences are ignored.
Unknown IDs return 404, malformed/extra parameters 400, an admin prohibition 403.
Nextcloud authentication and CSRF validation apply. Administrators change the global
`module_browser_ocr` value through the existing admin API/UI.

The main page loads lightweight contributions only. OCR/PDF libraries and language
models are local bundled assets, fetched only when the isolated OCR page is used.
Only that page permits `wasm-unsafe-eval`; JavaScript `unsafe-eval` is not enabled.
The bridge checks exact origin, iframe/parent source, channel and unique job ID.
File results and limits are checked again in the parent. Its iframe/listeners and
idle timeout are removed after result/error/cancel. No upload happens in the runner.
WASM isolation is a loading/CSP boundary, not a security sandbox for hostile code.

PUT requests use `If-None-Match: *`; collisions get `name (2).ext` etc., at most 20
attempts. Required folders are created once. There is no overwrite fallback.

## Quality gates and evidence

Run in the app checkout after installing pinned dependencies/building assets:

```bash
composer install --no-dev --prefer-dist --no-scripts --optimize-autoloader
npm ci --ignore-scripts
node bin/build-browser-ocr-assets.mjs
node bin/check-browser-ocr-assets.mjs
php tests/run.php
node tests/frontend/run.js
node tests/frontend/fuzzy.test.js
node tests/frontend/workspace.test.js
node tests/frontend/nav-palette.test.js
node tests/frontend/mega-widgets.test.js
node tests/frontend/browser-ocr.test.js
node tests/frontend/modules-import.test.js
node tests/frontend/ocr-engine.test.js
bash bin/pack.sh
```

Current acceptance status and outstanding release gates are in [RELEASE_READINESS.md](RELEASE_READINESS.md). The package gate runs the actual bundled OCR engine and checks asset hashes and runtime licences. Synthetic fixtures are not FairScan exports. Current entry points, page handling and limits are in [BROWSER_OCR.md](BROWSER_OCR.md); the former whole-document bypass no longer applies.

## Boundaries

The module registry is not a third-party plugin installer. Foreground browser processing requires an open tab and sufficient device memory. The runtime package is unsigned; local Docker acceptance does not establish managed-host installation or physical-device compatibility. No production config, repository push or App Store publication is part of this integration.
