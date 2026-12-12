#!/usr/bin/env bash
# Builds dist/paperflow-<version>.tar.gz (top level folder "paperflow") ready to unpack into custom_apps/.
# Usage: bin/pack.sh [output-dir]
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
OUT="${1:-$ROOT/dist}"
VERSION="$(sed -n 's:.*<version>\(.*\)</version>.*:\1:p' appinfo/info.xml | head -n1)"
[ -n "$VERSION" ] || { echo "cannot read version" >&2; exit 1; }

# refuse to pack broken PHP/JS or failing tests
find lib appinfo -name '*.php' -print0 | xargs -0 -n1 php -l >/dev/null
for f in js/*.js; do node --check "$f"; done
php tests/run.php >/dev/null
node tests/frontend/run.js >/dev/null
node tests/frontend/fuzzy.test.js >/dev/null
node tests/frontend/workspace.test.js >/dev/null
node tests/frontend/nav-palette.test.js >/dev/null
node tests/frontend/mega-widgets.test.js >/dev/null
node tests/frontend/expenses.test.js >/dev/null
node tests/frontend/payrun.test.js >/dev/null
node tests/frontend/asn.test.js >/dev/null
node tests/frontend/flow.test.js >/dev/null
node tests/frontend/income.test.js >/dev/null
node tests/frontend/radar.test.js >/dev/null
# the App Store rejects a <summary> longer than 128 characters (any language)
python3 - <<'PY' || exit 1
import re, sys
x = open('appinfo/info.xml', encoding='utf-8').read()
bad = [(m.group(1).strip(), len(m.group(2))) for m in re.finditer(r'<summary([^>]*)>(.*?)</summary>', x, re.S) if len(m.group(2).strip()) > 128]
if bad:
    print('summary longer than 128 characters:', bad, file=sys.stderr); sys.exit(1)
PY
XSD="$(mktemp)"
if curl -sf -m 20 -o "$XSD" https://apps.nextcloud.com/schema/apps/info.xsd; then xmllint --noout --schema "$XSD" appinfo/info.xml || exit 1; fi
rm -f "$XSD"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
DEST="$STAGE/paperflow"
mkdir -p "$DEST" "$OUT"
for item in appinfo lib l10n js css img templates LICENSE README.md CHANGELOG.md; do
	[ -e "$item" ] && cp -R "$item" "$DEST/"
done
find "$DEST" -name '.DS_Store' -delete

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
(cd "$STAGE" && COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata -czf "$TGZ" paperflow)
echo "$TGZ"
