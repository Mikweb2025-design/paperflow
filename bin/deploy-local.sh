#!/usr/bin/env bash
# Copies the app into a local test container and enables it. Usage: bin/deploy-local.sh [container]
set -euo pipefail
cd "$(dirname "$0")/.."
C="${1:-nc-paperflow}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata --exclude='.git' --exclude='dist' --exclude='tests' --exclude='demo-docs' --exclude='docs' --exclude='node_modules' -czf "$TMP/pf.tgz" -C .. paperflow
docker cp "$TMP/pf.tgz" "$C:/tmp/paperflow-dev.tgz"
docker exec "$C" sh -c 'cd /var/www/html/custom_apps 2>/dev/null || { mkdir -p /var/www/html/custom_apps; cd /var/www/html/custom_apps; }; rm -rf paperflow && tar xzf /tmp/paperflow-dev.tgz && chown -R www-data:www-data paperflow && rm /tmp/paperflow-dev.tgz'
docker exec -u www-data "$C" php occ app:enable paperflow 2>&1 | tail -2
docker exec -u www-data "$C" php occ upgrade >/dev/null 2>&1 || true
docker exec -u www-data "$C" php occ config:app:set paperflow installed_version --value 0.0.1 >/dev/null
docker exec -u www-data "$C" php occ upgrade >/dev/null 2>&1 || true
docker exec -u www-data "$C" php occ app:list | grep -E '^  - paperflow'
docker exec "$C" sh -c "apachectl -k graceful 2>/dev/null || true"
