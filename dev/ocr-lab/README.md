# Isolated OCR development lab

Run from the repository root. Docker Engine/Compose access is required. This lab exposes HTTP only on localhost and uses the disposable `proofadmin` account with a password supplied through `PAPERFLOW_TEST_PASSWORD`. It does not connect to a production Nextcloud.

```sh
docker --context default run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" composer:2 install --no-dev --prefer-dist --no-scripts --optimize-autoloader
npm ci --ignore-scripts
node bin/build-browser-ocr-assets.mjs
export PAPERFLOW_TEST_PASSWORD="$(openssl rand -hex 24)"
# Separate Compose projects/volumes, same app source:
docker --context default compose -f dev/ocr-lab/no-tools.compose.yaml up -d
docker --context default compose -f dev/ocr-lab/tools.compose.yaml up -d --build
# After initial Nextcloud installation has completed:
docker --context default exec -u www-data paperflow-browser-ocr-proof-nextcloud-1 php occ app:enable paperflow
docker --context default exec -u www-data paperflow-server-ocr-proof-nextcloud-1 php occ app:enable paperflow
# After changing the app XML version:
docker --context default exec -u www-data paperflow-browser-ocr-proof-nextcloud-1 php occ upgrade
docker --context default exec -u www-data paperflow-server-ocr-proof-nextcloud-1 php occ upgrade
```

Open <http://127.0.0.1:18087/apps/paperflow/#settings/scanning> or the same path on port 18088. Open the Scanning settings for the Browser OCR device check. Configure the upload method in Nextcloud → Administration → Paperflow. The normal upload starts after file selection. For a synthetic mixed-content scan use `tests/fixtures/ocr/mixed-page.pdf`. Keep the browser open during its OCR run.

These project/volume names also preserve the earlier local labs. Stop the old Compose definition before switching definitions; never run two app servers against the same volume at once. The existing no-tools volume is not deleted or replaced. `down` stops containers; **do not use `down -v` if you want to retain your test data**.

The server image pins the Nextcloud base digest. Debian package repositories are not snapshotted, so a later rebuild can install different package versions. The actual built image digest and `/usr/local/share/paperflow-ocr-versions.txt` belong in each acceptance report. Both current variants use Nextcloud 34.0.6/PHP 8.5.13; this does not establish compatibility with the production hosting versions.

## Verification

```sh
docker --context default exec -u www-data -w /var/www/html/custom_apps/paperflow paperflow-browser-ocr-proof-nextcloud-1 php tests/run.php
node tests/frontend/run.js
node tests/frontend/ocr-policy.test.js
node tests/frontend/browser-capabilities.test.js
python3 dev/ocr-lab/check-scanning.py --port 18088
node tests/frontend/modules-import.test.js
node tests/frontend/ocr-engine.test.js
node tests/frontend/stack-engine.test.js
PF_OCR_EVIDENCE_DIR=dev/ocr-lab/evidence/browser node tests/frontend/ocr-real.test.js
```

The real WASM test uses the installed Node canvas dependency from the lockfile. It must not be described as a substitute for a real browser run. Fixture regeneration needs Python/Pillow/ReportLab/pypdf and the system DejaVu Sans font: `python3 bin/ocr-fixtures.py`. The generated fixtures and their license are committed, so regeneration is optional.

For HTTP acceptance create the disposable test users `ocralice` and `ocrbob` in **both** containers (same demo password):

```sh
export OC_PASS="$PAPERFLOW_TEST_PASSWORD"
docker --context default exec -u www-data -e OC_PASS paperflow-browser-ocr-proof-nextcloud-1 php occ user:add --password-from-env ocralice
# Repeat for ocrbob and the server container.
python3 dev/ocr-lab/check-http.py --port 18087
python3 dev/ocr-lab/check-http.py --port 18088
```

The HTTP suite uploads synthetic files and temporarily changes OCR tool paths/admin OCR settings on these local instances, restoring them in `finally`. Run it sequentially, with no simultaneous manual OCR acceptance. It checks real queued server jobs, preserved originals, candidates, selection, idempotency, ownership, CSRF, unavailable tools, changes in permission/capability, cancellation and expiry. It creates additional synthetic documents on repeated runs. `faults.php` is a CLI-only disposable-test helper; `/proof` is outside the web root and none of these helpers are in the installable app package.

The no-tools variant has no cron container; interactive browser OCR needs none. Its unattended server-job/cleanup checks can be run with `docker exec -u www-data ... php -f /var/www/html/cron.php`. The server variant supplies a local cron loop. For production use the hosting provider's regular Nextcloud cron configuration.

## Coverage

```sh
docker --context default build -f dev/ocr-lab/Dockerfile.coverage -t paperflow-local-ocr-coverage:34 dev/ocr-lab
mkdir -p dev/ocr-lab/evidence/coverage-php dev/ocr-lab/evidence/coverage-js
chmod 777 dev/ocr-lab/evidence/coverage-php # disposable local coverage output only
# Do not run two cron loops for the same database.
docker --context default compose -f dev/ocr-lab/tools.compose.yaml stop cron
docker --context default compose -f dev/ocr-lab/tools.compose.yaml --profile coverage up -d coverage coverage-cron
NODE_V8_COVERAGE=dev/ocr-lab/evidence/coverage-js node tests/frontend/ocr-policy.test.js
node tests/frontend/browser-capabilities.test.js
python3 dev/ocr-lab/check-scanning.py --port 18088
docker --context default exec -u www-data -w /var/www/html/custom_apps/paperflow paperflow-server-ocr-proof-coverage-1 php tests/run.php
python3 dev/ocr-lab/check-http.py --port 18089
python3 dev/ocr-lab/coverage-report.py
docker --context default compose -f dev/ocr-lab/tools.compose.yaml --profile coverage stop coverage coverage-cron
docker --context default compose -f dev/ocr-lab/tools.compose.yaml up -d cron
```

Coverage is filtered to the new orchestration files; the report explicitly lists uncovered lines and measured branch/edge coverage. Disable opcode caching for coverage instrumentation. Start with empty generated coverage directories after changing source lines. Raw data and output PDFs are ignored by Git. Never mount or export an actual Nextcloud data volume as review evidence.
