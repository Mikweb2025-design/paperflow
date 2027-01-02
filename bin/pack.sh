#!/usr/bin/env bash
# Builds dist/paperflow-<version>.tar.gz (top level folder "paperflow") ready to unpack into custom_apps/.
# Usage: bin/pack.sh [output-dir]
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
OUT="${1:-$ROOT/dist}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
VERSION="$(sed -n 's:.*<version>\(.*\)</version>.*:\1:p' appinfo/info.xml | head -n1)"
[ -n "$VERSION" ] || { echo "cannot read version" >&2; exit 1; }
test -f vendor/autoload.php || { echo "Run composer install --no-dev --prefer-dist --optimize-autoloader first" >&2; exit 1; }
test -f assets/browser-ocr/SHA256SUMS.json || { echo "Run npm ci --ignore-scripts and node bin/build-browser-ocr-assets.mjs first" >&2; exit 1; }
php -r 'require "vendor/autoload.php"; if (!class_exists(Smalot\PdfParser\Parser::class)) { exit(1); }'

# refuse to pack broken PHP/JS or failing tests
node bin/check-browser-ocr-assets.mjs >/dev/null
find lib appinfo -name '*.php' -print0 | xargs -0 -n1 php -l >/dev/null
for f in js/*.js; do node --check "$f"; done
test_status=0
php tests/run.php || test_status=1
node tests/frontend/run.js || test_status=1
[ "$test_status" -eq 0 ] || exit "$test_status"
node tests/frontend/fuzzy.test.js >/dev/null
node tests/frontend/workspace.test.js >/dev/null
node tests/frontend/nav-palette.test.js >/dev/null
node tests/frontend/mega-widgets.test.js >/dev/null
node tests/frontend/browser-ocr.test.js >/dev/null
node tests/frontend/browser-capabilities.test.js >/dev/null
node tests/frontend/modules-import.test.js >/dev/null
node tests/frontend/ocr-engine.test.js >/dev/null
node tests/frontend/ocr-policy.test.js >/dev/null
node tests/frontend/ocr-real.test.js >/dev/null
node tests/frontend/scan-ocr.test.js >/dev/null
node tests/frontend/scan-ui.test.js >/dev/null
node tests/frontend/qr.test.js >/dev/null
node tests/frontend/phone-qr.test.js >/dev/null
node tests/frontend/scanning-link.test.js >/dev/null
node tests/frontend/scan.test.js >/dev/null
node tests/frontend/stack-engine.test.js >/dev/null
node tests/frontend/expenses.test.js >/dev/null
node tests/frontend/payrun.test.js >/dev/null
node tests/frontend/binder.test.js >/dev/null
node tests/frontend/expiry.test.js >/dev/null
node tests/frontend/trail.test.js >/dev/null
node tests/frontend/tempo.test.js >/dev/null
node tests/frontend/changes.test.js >/dev/null
node tests/frontend/thread.test.js >/dev/null
node tests/frontend/pieces.test.js >/dev/null
node tests/frontend/promises.test.js >/dev/null
node tests/frontend/paid.test.js >/dev/null
node tests/frontend/listen.test.js >/dev/null
node tests/frontend/sign.test.js >/dev/null
node tests/frontend/safecopy.test.js >/dev/null
node tests/frontend/reply.test.js >/dev/null
node tests/frontend/autopilot.test.js >/dev/null
node tests/frontend/reset.test.js >/dev/null
node tests/frontend/spaces.test.js >/dev/null
node tests/frontend/guide.test.js >/dev/null
node tests/frontend/asn.test.js >/dev/null
node tests/frontend/flow.test.js >/dev/null
node tests/frontend/income.test.js >/dev/null
node tests/frontend/radar.test.js >/dev/null
node tests/frontend/cases.test.js >/dev/null
node tests/frontend/release-integration.test.js >/dev/null
node tests/frontend/ocr-settings.test.js >/dev/null
node tests/frontend/ocr-admin.test.js >/dev/null
node tests/frontend/five-page-investigation.test.js >/dev/null
# the App Store rejects a <summary> longer than 128 characters (any language)
python3 - <<'PY' || exit 1
import re, sys
x = open('appinfo/info.xml', encoding='utf-8').read()
bad = [(m.group(1).strip(), len(m.group(2))) for m in re.finditer(r'<summary([^>]*)>(.*?)</summary>', x, re.S) if len(m.group(2).strip()) > 128]
if bad:
    print('summary longer than 128 characters:', bad, file=sys.stderr); sys.exit(1)
PY
XSD="$(mktemp)"
curl -fsS --retry 2 -m 20 -o "$XSD" https://apps.nextcloud.com/schema/apps/info.xsd || { rm -f "$XSD"; echo "Cannot verify App Store manifest schema" >&2; exit 1; }
xmllint --noout --schema "$XSD" appinfo/info.xml || { rm -f "$XSD"; exit 1; }
rm -f "$XSD"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
DEST="$STAGE/paperflow"
mkdir -p "$DEST" "$OUT"
for item in appinfo lib l10n js css img templates assets vendor composer.json composer.lock package.json package-lock.json LICENSE LICENSES THIRD_PARTY.md README.md CHANGELOG.md; do
	[ -e "$item" ] && cp -R "$item" "$DEST/"
done
find "$DEST" \( -name '.DS_Store' -o -name '._*' \) -delete   # an AppleDouble "._X.php" in lib/Controller breaks the routes of the whole server

# hygiene: no personal names, hosts or health exports in the package
REPO_URL="https://github.com/Mikweb2025-design/paperflow"   # the only allowed public reference
PATTERN="$(printf 'dan%s|mich%s|mik%s|strato%s' iele elin web server)"
LEAK=0
while IFS= read -r -d '' f; do
	if LC_ALL=C sed -e "s#$REPO_URL##g" -e "s#https://raw.githubusercontent.com/Mikweb2025-design/paperflow##g" -e "s#https://daniele-michelin.com[^) ]*##g" -e "s#\[daniele-michelin.com\]##g" "$f" | grep -qiaE "$PATTERN"; then echo "forbidden reference in: $f" >&2; LEAK=1; fi
	case "$f" in *.zip|*.key|*.csr) echo "forbidden file: $f" >&2; LEAK=1;; esac
done < <(find "$DEST" -type f -print0)
[ "$LEAK" = 0 ] || exit 1

TGZ="$OUT/paperflow-$VERSION.tar.gz"
rm -f "$TGZ"
# bsdtar (macOS) writes extended attributes and AppleDouble files unless told not to; GNU tar (Linux, CI) does not know those options.
TAR_OPTS=""
if tar --version 2>/dev/null | grep -qi bsdtar; then TAR_OPTS="--no-xattrs --no-mac-metadata"; fi
(cd "$STAGE" && COPYFILE_DISABLE=1 tar $TAR_OPTS -czf "$TGZ" paperflow)
if tar -tzf "$TGZ" | grep -qE '(^|/)\._'; then echo "AppleDouble files in $TGZ" >&2; rm -f "$TGZ"; exit 1; fi
echo "$TGZ"
