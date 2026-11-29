#!/usr/bin/env bash
# Recreates a test user in a local container, uploads the demo documents and processes them.
#   bin/e2e-reset-user.sh <container> <port> <user> <password> [lang]
set -euo pipefail
cd "$(dirname "$0")/.."
C="$1"; PORT="$2"; U="$3"; P="$4"; L="${5:-en}"
docker exec -u www-data "$C" php occ user:delete "$U" >/dev/null 2>&1 || true
docker exec -u www-data -e OC_PASS="$P" "$C" php occ user:add --password-from-env --display-name "Lena Fischer" "$U" >/dev/null
docker exec -u www-data "$C" php occ user:setting "$U" core lang "$L"
bin/upload-demo.sh "http://localhost:$PORT" "$U" "$P" | cut -c1-3 | sort | uniq -c
docker exec -u www-data "$C" php occ paperflow:process "$U" --remind | tail -2
