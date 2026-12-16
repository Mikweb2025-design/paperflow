#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
cd "$(dirname "$0")/../.."

suite="${1:-archive-naming}"
case "$suite" in
  archive-naming|custom-types) ;;
  *) echo "Usage: $0 [archive-naming|custom-types]" >&2; exit 2 ;;
esac

image="${PF_ARCHIVE_TEST_IMAGE:-paperflow-local-server-ocr:34}"
if ! docker image inspect "$image" >/dev/null 2>&1; then
  docker build -t "$image" dev/ocr-lab
fi

export NEXTCLOUD_ADMIN_PASSWORD
NEXTCLOUD_ADMIN_PASSWORD=$(openssl rand -hex 24)
export PF_ARCHIVE_TEST_CONTAINER
PF_ARCHIVE_TEST_CONTAINER=$(docker run --pull=never --rm -d -p 127.0.0.1::80 --cpus=2 --memory=1536m \
  -e SQLITE_DATABASE=nextcloud -e NEXTCLOUD_ADMIN_USER=archiveproof -e NEXTCLOUD_ADMIN_PASSWORD \
  -e 'NEXTCLOUD_TRUSTED_DOMAINS=localhost 127.0.0.1' \
  -v "$PWD:/var/www/html/custom_apps/paperflow:ro" "$image")
trap 'docker stop -t 3 "$PF_ARCHIVE_TEST_CONTAINER" >/dev/null' EXIT

export PF_ARCHIVE_TEST_URL
PF_ARCHIVE_TEST_URL="http://$(docker port "$PF_ARCHIVE_TEST_CONTAINER" 80/tcp)"
ready=false
for attempt in {1..60}; do
  if status=$(curl --max-time 4 -fs "$PF_ARCHIVE_TEST_URL/status.php") && node -e '
    try {
      const { installed, maintenance } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
      process.exit(installed && !maintenance ? 0 : 1);
    } catch { process.exit(1); }' <<< "$status"; then
    ready=true
    break
  fi
  sleep 2
done
if [ "$ready" = false ]; then
  docker logs --tail 30 "$PF_ARCHIVE_TEST_CONTAINER" >&2
  exit 1
fi

docker exec -u www-data "$PF_ARCHIVE_TEST_CONTAINER" php occ app:disable firstrunwizard
docker exec -u www-data "$PF_ARCHIVE_TEST_CONTAINER" php occ app:enable paperflow
if [ "$suite" = custom-types ]; then
  export PF_TYPES_TEST_URL="$PF_ARCHIVE_TEST_URL" PF_TYPES_TEST_USER=typesproof PF_TYPES_TEST_PASSWORD
  PF_TYPES_TEST_PASSWORD=$(openssl rand -hex 24)
  docker exec -u www-data -e OC_PASS="$PF_TYPES_TEST_PASSWORD" "$PF_ARCHIVE_TEST_CONTAINER" php occ user:add --password-from-env "$PF_TYPES_TEST_USER"
fi
node --test "tests/e2e/$suite.cjs"
