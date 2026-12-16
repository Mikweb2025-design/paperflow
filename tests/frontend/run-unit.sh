#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
cd "$(dirname "$0")/../.."

status=0
node tests/frontend/run.js || status=1
for suite in tests/frontend/*.test.js; do
  case "$suite" in
    # These suites load generated PDF.js or OCR assets and run in the package gate.
    */ocr-engine.test.js|*/ocr-real.test.js|*/five-page-investigation.test.js|*/stack-engine.test.js) continue ;;
  esac
  printf '\n%s\n' "$suite"
  node "$suite" || status=1
done
exit "$status"
