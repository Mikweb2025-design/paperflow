#!/usr/bin/env bash
# Renders the README / App Store screenshots from the real interface of a running test Nextcloud with demo data,
# and the sorting animation as docs/screenshots/sorting.gif.
#   bin/make-screenshots.sh <base-url> <user> <password> [doc-id] [sorting-files...]
# The user should already have the demo documents (bin/upload-demo.sh + occ paperflow:process). Needs python3 +
# playwright (Chrome) and ffmpeg for the GIF.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="${1:?base url}"; U="${2:?user}"; P="${3:?password}"; DOC="${4:-}"; shift 4 || shift $#
OUT=docs/screenshots; TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
B="python3 tests/e2e/browse.py --base $BASE --user $U --password $P --out $TMP"
$B --views inbox,overview,review,archive,subscriptions,warranties,tax ${DOC:+--doc $DOC} --wait 3 >/dev/null
cp "$TMP/inbox.png" "$OUT/1-inbox.png"; cp "$TMP/overview.png" "$OUT/2-overview.png"; cp "$TMP/review.png" "$OUT/3-review.png"
cp "$TMP/archive.png" "$OUT/4-archive.png"; [ -n "$DOC" ] && cp "$TMP/doc.png" "$OUT/5-document.png"
cp "$TMP/subscriptions.png" "$OUT/6-subscriptions.png"; cp "$TMP/warranties.png" "$OUT/8-warranties.png"; cp "$TMP/tax.png" "$OUT/9-tax.png"
$B --views overview --dark --wait 3 >/dev/null && cp "$TMP/overview-dark.png" "$OUT/10-dark.png"
$B --views inbox --phone --wait 3 >/dev/null && cp "$TMP/inbox-phone.png" "$OUT/7-phone.png"
if [ $# -gt 0 ] && command -v ffmpeg >/dev/null; then
  python3 tests/e2e/sort_demo.py --base "$BASE" --user "$U" --password "$P" --out "$TMP/sort" --frames 400 --interval 0 --width 1280 --height 820 "$@" >/dev/null || true
  ffmpeg -loglevel error -y -framerate 8 -i "$TMP/sort/frame-%03d.png" -vf "crop=1280:560:0:250,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer" "$OUT/sorting.gif"
fi
ls -la "$OUT"
