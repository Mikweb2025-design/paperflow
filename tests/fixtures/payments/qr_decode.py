# SPDX-License-Identifier: AGPL-3.0-or-later
# Decodes QR matrices with OpenCV (independent decoder) for tests/Domain/QrEncoderTest.php.
# stdin: JSON list of {hex: expected payload as hex, rows: ["0101...", ...]}; stdout: "<ok> <total>"
import sys, json, cv2, numpy as np
# input: list of {rows:[...], expect_hex}
cases = json.load(sys.stdin); ok = 0; det = cv2.QRCodeDetector()
for c in cases:
    rows = c['rows']; n = len(rows); q = 4; val = ''
    for s in (8, 5, 11, 4, 7):
      for d in (det, cv2.QRCodeDetectorAruco()):
        img = np.full(((n + 2*q)*s, (n + 2*q)*s), 255, np.uint8)
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch == '1': img[(y+q)*s:(y+q+1)*s, (x+q)*s:(x+q+1)*s] = 0
        val, pts, _ = d.detectAndDecode(img)
        if val: break
      if val: break
    good = val.encode('utf-8') == bytes.fromhex(c['hex'])
    ok += good
    if not good: print('FAIL', len(rows), repr(val[:40]), file=sys.stderr)
print(ok, len(cases))
