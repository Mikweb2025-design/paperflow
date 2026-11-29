#!/usr/bin/env bash
# Uploads the demo documents into a user's Paperflow inbox via WebDAV.
# Usage: bin/upload-demo.sh <base-url> <user> <password> [files...]   (password also from PF_PASS)
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="${1:?base url}"; U="${2:?user}"; P="${3:-${PF_PASS:-}}"; shift 3 || shift $#
FILES=("$@"); [ ${#FILES[@]} -gt 0 ] || FILES=(demo-docs/*)
DAV="$BASE/remote.php/dav/files/$U"
for d in Paperflow Paperflow/Inbox; do curl -s -o /dev/null -u "$U:$P" -X MKCOL "$DAV/$d" || true; done
for f in "${FILES[@]}"; do
  enc=$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$(basename "$f")")
  code=$(curl -s -o /dev/null -w '%{http_code}' -u "$U:$P" -T "$f" "$DAV/Paperflow/Inbox/$enc" || echo ERR)
  echo "$code $(basename "$f")"
done
