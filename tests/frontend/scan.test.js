'use strict';
/* Phone scanner: pure functions (homography, quad detection, enhancement, orientation, tracker, PDF writer).
 * Standalone: node tests/frontend/scan.test.js
 * From the frontend runner: require('./scan.test.js')(ok) - same signature as extra.js (ok, root, PF, S). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const V = require(path.join(root, 'js/pf-scan.js'));
const PFPdf = require(path.join(root, 'js/pf-pdfbuild.js'));

function run(ok) {
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const quadNear = (q, ref, tol) => q && ref.every((p, i) => near(q[i][0], p[0], tol) && near(q[i][1], p[1], tol));
  const fmt = (q) => q ? q.map((p) => '(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')').join(' ') : 'null';

  /* ---------- strings ---------- */
  const keys = Object.keys(V.STRINGS.en);
  for (const l of ['de', 'it']) {
    ok(keys.every((k) => k in V.STRINGS[l]) && Object.keys(V.STRINGS[l]).length === keys.length, 'scan strings parity ' + l);
    for (const k of keys) {
      const a = (V.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join(), b = (V.STRINGS[l][k].match(/\{\w+\}/g) || []).sort().join();
      ok(a === b, 'scan placeholders ' + k + ' ' + l);
    }
  }
  V.lang = 'de'; ok(V.L('pages_n', { n: 3 }) === '3 Seiten', 'L() params'); V.lang = 'en';

  /* ---------- linear solve + homography ---------- */
  const x = V.solve([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3]);
  ok(x && near(x[0], 2, 1e-9) && near(x[1], 3, 1e-9) && near(x[2], -1, 1e-9), 'solve 3x3');
  ok(V.solve([[1, 2], [2, 4]], [1, 2]) === null, 'solve singular -> null');

  const src = [[0, 0], [1239, 0], [1239, 1753], [0, 1753]];
  const dst = [[212.5, 140.25], [1630, 205], [1710.75, 1890], [130, 1802]];
  const H = V.homography(src, dst);
  ok(H && H.length === 9, 'homography 9 values');
  src.forEach((p, i) => { const m = V.applyH(H, p[0], p[1]); ok(near(m[0], dst[i][0], 1e-6) && near(m[1], dst[i][1], 1e-6), 'homography maps corner ' + i); });
  // inverse composition is identity on an inner point
  const Hi = V.homography(dst, src), mid = V.applyH(H, 600, 900), back = V.applyH(Hi, mid[0], mid[1]);
  ok(near(back[0], 600, 1e-6) && near(back[1], 900, 1e-6), 'homography inverse round trip');
  // affine special case: pure translation
  const T = V.homography([[0, 0], [10, 0], [10, 10], [0, 10]], [[5, 7], [15, 7], [15, 17], [5, 17]]);
  ok(near(T[2], 5, 1e-9) && near(T[5], 7, 1e-9) && near(T[6], 0, 1e-12) && near(T[7], 0, 1e-12), 'homography translation');

  /* ---------- warp ---------- */
  const W = 64, Hh = 48, img = { width: W, height: Hh, data: new Uint8ClampedArray(W * Hh * 4) };
  for (let y = 0; y < Hh; y++) { for (let xx = 0; xx < W; xx++) { const j = (y * W + xx) * 4; img.data[j] = xx * 4; img.data[j + 1] = y * 5; img.data[j + 2] = 77; img.data[j + 3] = 255; } }
  const same = V.warp(img, [[0, 0], [W - 1, 0], [W - 1, Hh - 1], [0, Hh - 1]], W, Hh);
  let maxDiff = 0;
  for (let i = 0; i < same.data.length; i++) { maxDiff = Math.max(maxDiff, Math.abs(same.data[i] - img.data[i])); }
  ok(maxDiff <= 1, 'warp identity (max diff ' + maxDiff + ')');
  const sub = V.warp(img, [[10, 8], [40, 8], [40, 38], [10, 38]], 31, 31);
  const ins5 = V.warp(img, [[10, 8], [40, 8], [40, 38], [10, 38]], 31, 31, 0.05); // trims ~1.5 px per side
  ok(ins5.data[0] > 40 && ins5.data[0] < 50 && ins5.data[1] > 40 && ins5.data[1] < 55, 'warp inset trims the border (' + ins5.data[0] + ',' + ins5.data[1] + ')');
  ok(sub.data[0] === 40 && sub.data[1] === 40 && sub.data[(30 * 31 + 30) * 4] === 160 && sub.data[(30 * 31 + 30) * 4 + 1] === 190, 'warp crop samples the quad');

  /* ---------- quad detection on synthetic edge maps ---------- */
  const edgeMap = (w, h, quad, opt) => {
    const e = new Uint8Array(w * h);
    const line = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let k = 0; k <= n; k++) { const xx = Math.round(a[0] + (b[0] - a[0]) * k / n), yy = Math.round(a[1] + (b[1] - a[1]) * k / n); if (xx >= 0 && yy >= 0 && xx < w && yy < h) { e[yy * w + xx] = 1; } } };
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      if (opt && opt.gaps) { // broken edges (shadows, low contrast)
        for (let s = 0; s < 6; s++) { if (s % 3 !== 1) { line([a[0] + (b[0] - a[0]) * s / 6, a[1] + (b[1] - a[1]) * s / 6], [a[0] + (b[0] - a[0]) * (s + 1) / 6, a[1] + (b[1] - a[1]) * (s + 1) / 6]); } }
      } else { line(a, b); }
    }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (opt && opt.noise) { for (let k = 0; k < opt.noise; k++) { e[Math.floor(rnd() * w * h)] = 1; } }
    if (opt && opt.text) { // short horizontal strokes inside the sheet ("text lines")
      for (let r = 0; r < 10; r++) { const yy = 70 + r * 12, x0 = 110 + Math.floor(rnd() * 10), len = 40 + Math.floor(rnd() * 60); line([x0, yy], [x0 + len, yy + 1]); }
    }
    return e;
  };
  const Q1 = [[62, 38], [258, 52], [272, 214], [48, 201]];
  let r = V.detectQuadInEdges(edgeMap(320, 240, Q1), 320, 240);
  ok(r && quadNear(r.quad, Q1, 1.6), 'edge map: clean quad found ' + fmt(r && r.quad));
  r = V.detectQuadInEdges(edgeMap(320, 240, Q1, { noise: 900, text: true }), 320, 240);
  ok(r && quadNear(r.quad, Q1, 2), 'edge map: quad with noise and text lines ' + fmt(r && r.quad));
  r = V.detectQuadInEdges(edgeMap(320, 240, Q1, { gaps: true }), 320, 240);
  ok(r && quadNear(r.quad, Q1, 2), 'edge map: quad with broken edges ' + fmt(r && r.quad));
  const Q2 = [[100, 20], [230, 30], [300, 225], [20, 215]]; // strong perspective (trapezoid)
  r = V.detectQuadInEdges(edgeMap(320, 240, Q2), 320, 240);
  ok(r && quadNear(r.quad, Q2, 2), 'edge map: strong perspective ' + fmt(r && r.quad));
  ok(V.detectQuadInEdges(edgeMap(320, 240, [[0, 0], [1, 0], [1, 1], [0, 1]], { noise: 1500 }), 320, 240) === null, 'edge map: only noise -> null');

  /* ---------- full pipeline on a synthetic photo ---------- */
  const photo = (w, h, quad, opt) => {
    opt = opt || {};
    const d = new Uint8ClampedArray(w * h * 4);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const inside = (px, py) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = quad[i], b = quad[j]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) { c = !c; } } return c; };
    const Hp = V.homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad), Hinv = V.homography(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    void Hp;
    for (let y = 0; y < h; y++) {
      for (let xx = 0; xx < w; xx++) {
        let acc = 0, ink = 0;
        for (let s = 0; s < 4; s++) { // 2x2 supersampling for anti-aliased edges
          const px = xx + (s % 2) * 0.5 + 0.25, py = y + (s >> 1) * 0.5 + 0.25;
          if (inside(px, py)) {
            acc++;
            const uv = V.applyH(Hinv, px, py);
            if (opt.text && uv[1] > 0.12 && uv[1] < 0.85 && uv[0] > 0.1 && (uv[1] * 30) % 1 < 0.35 && uv[0] < 0.25 + ((Math.floor(uv[1] * 30) * 7919) % 60) / 100) { ink++; }
          }
        }
        const j = (y * w + xx) * 4, bg = 70 + ((xx >> 3) + (y >> 3)) % 2 * 10 + rnd() * 18, paper = 225 - 120 * ink / 4 + rnd() * 6;
        const v = (bg * (4 - acc) + paper * acc) / 4;
        d[j] = v + (acc ? 0 : 12); d[j + 1] = v; d[j + 2] = v - (acc ? 6 : 0); d[j + 3] = 255;
      }
    }
    return { width: w, height: h, data: d };
  };
  const P1 = [[70.4, 30.2], [262.7, 48.9], [281.3, 222.1], [44.8, 210.6]];
  r = V.detect(photo(320, 240, P1, { text: true }));
  ok(r && quadNear(r.quad, P1, 2.5), 'photo: document found with sub-pixel refinement ' + fmt(r && r.quad));
  const P2 = [[40, 60], [180, 20], [300, 150], [130, 228]]; // rotated ~30 degrees
  r = V.detect(photo(320, 240, P2, { text: true }));
  ok(r && quadNear(r.quad, P2, 2.5), 'photo: rotated document ' + fmt(r && r.quad));
  const empty = photo(320, 240, [[-5, -5], [-4, -5], [-4, -4], [-5, -4]]);
  ok(V.detect(empty) === null, 'photo: background only -> null');

  /* ---------- geometry helpers ---------- */
  ok(JSON.stringify(V.orderQuad([[300, 220], [20, 10], [20, 230], [310, 5]])) === JSON.stringify([[20, 10], [310, 5], [300, 220], [20, 230]]), 'orderQuad TL TR BR BL');
  ok(V.isConvex([[0, 0], [10, 0], [10, 10], [0, 10]]) && !V.isConvex([[0, 0], [10, 0], [2, 2], [0, 10]]), 'isConvex');
  ok(V.area([[0, 0], [10, 0], [10, 10], [0, 10]]) === 100, 'area');
  const os = V.outputSize([[0, 0], [210, 0], [210, 297], [0, 297]]), ol = V.outputSize([[0, 0], [297, 0], [297, 210], [0, 210]]);
  ok(os.width === 1240 && os.height === 1754 && ol.width === 1754 && ol.height === 1240, 'A4 output size portrait/landscape');

  ok(V.captureOutputSize([[0,0],[2100,0],[2100,3000],[0,3000]]).height === 2600, 'large capture retains detail within the limit');
  ok(V.captureOutputSize([[0,0],[1400,0],[1400,2000],[0,2000]]).height === 2000, 'capture output follows available source detail');
  ok(V.captureOutputSize([[0,0],[700,0],[700,1000],[0,1000]]).height === 1754, 'small captures retain the previous minimum size');

  /* ---------- enhancement ---------- */
  const doc = photo(120, 160, [[0, 0], [120, 0], [120, 160], [0, 160]], { text: true });
  const bw = V.enhance({ width: doc.width, height: doc.height, data: doc.data.slice() }, 'bw');
  let binary = true, black = 0;
  for (let i = 0; i < bw.data.length; i += 4) { if (bw.data[i] !== 0 && bw.data[i] !== 255) { binary = false; } if (!bw.data[i]) { black++; } }
  ok(binary && black > 50 && black < doc.width * doc.height * 0.5, 'bw: binary output with some ink (' + black + ')');
  const gr = V.enhance({ width: doc.width, height: doc.height, data: doc.data.slice() }, 'gray');
  ok(gr.data[0] === gr.data[1] && gr.data[1] === gr.data[2], 'gray: equal channels');
  const co = V.enhance({ width: doc.width, height: doc.height, data: doc.data.slice() }, 'color');
  let white = 0;
  for (let i = 0; i < co.data.length; i += 4) { if (co.data[i] > 245 && co.data[i + 1] > 245 && co.data[i + 2] > 245) { white++; } }
  ok(white > doc.width * doc.height * 0.4, 'color: paper becomes white (' + white + ')');

  /* ---------- orientation ---------- */
  const textPage = (w, h) => { // left-aligned "words": x-height blocks, frequent ascenders, rare descenders (like Latin text)
    const lum = new Uint8Array(w * h).fill(235);
    const box = (x0, y0, x1, y1) => { for (let y = y0; y < y1 && y < h; y++) { for (let xx = x0; xx < x1 && xx < w; xx++) { lum[y * w + xx] = 30; } } };
    for (let l = 0; l < 12; l++) {
      const y0 = 18 + l * 18, len = 60 + ((l * 37) % 80);
      for (let k = 0, xx = 16; xx < 16 + len; k++, xx += 5) {
        if (k % 7 === 6) { continue; } // word gap
        box(xx, y0 + 5, xx + 4, y0 + 11);                       // x-height
        if (k % 3 === 0) { box(xx, y0, xx + 2, y0 + 5); }       // ascender
        if (k % 11 === 4) { box(xx + 2, y0 + 11, xx + 4, y0 + 14); } // descender
      }
    }
    return lum;
  };
  const rotLum = (lum, w, h, deg) => {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = lum[i]; rgba[i * 4 + 3] = 255; }
    const o = V.rotate({ width: w, height: h, data: rgba }, deg), out = new Uint8Array(o.width * o.height);
    for (let i = 0; i < out.length; i++) { out[i] = o.data[i * 4]; }
    return { lum: out, w: o.width, h: o.height };
  };
  const base = textPage(170, 240);
  ok(V.orientation(base, 170, 240) === 0, 'orientation: upright -> 0');
  for (const deg of [90, 180, 270]) {
    const t = rotLum(base, 170, 240, deg), need = (360 - deg) % 360;
    const got = V.orientation(t.lum, t.w, t.h);
    ok(got === need, 'orientation: page turned ' + deg + ' -> rotate ' + need + ' (got ' + got + ')');
  }
  const blank = new Uint8Array(100 * 140).fill(240);
  ok(V.orientation(blank, 100, 140) === 0, 'orientation: blank page -> 0');

  /* ---------- quality of the captured image ---------- */
  const focusW = 170, focusH = 240, focusQuad = V.insetQuad(focusW, focusH, 0.02);
  const focusPage = (lum, dx, dy) => {
    const data = new Uint8ClampedArray(lum.length * 4);
    for (let y = 0; y < focusH; y++) {
      for (let x = 0; x < focusW; x++) {
        let value = 0;
        // Weighted motion streaks along either axis, or the original image with dx=dy=0.
        for (let k = -6; k <= 6; k++) {
          const xx = Math.max(0, Math.min(focusW - 1, x + k * dx));
          const yy = Math.max(0, Math.min(focusH - 1, y + k * dy));
          value += lum[yy * focusW + xx] * (7 - Math.abs(k));
        }
        const i = (y * focusW + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = value / 49;
        data[i + 3] = 255;
      }
    }
    return { data, width: focusW, height: focusH };
  };
  ok(V.captureQuality(focusPage(base, 0, 0), focusQuad) === 'clear', 'capture quality: sharp text');
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    ok(V.captureQuality(focusPage(base, dx, dy), focusQuad) === 'blur', 'capture quality: detects motion blur along either axis');
  }
  const borderOnly = base.map((value, i) => (i % focusW < 10 || i % focusW > focusW - 10 || i < 10 * focusW || i > (focusH - 10) * focusW) ? 20 : 235);
  ok(V.captureQuality(focusPage(borderOnly, 0, 0), focusQuad) === 'low_detail', 'capture quality: a sharp outer border cannot qualify a blank page');

  /* Camera movement must be checked separately from the captured image's sharpness. */
  const movementFrame = (shift, light) => {
    const w = 96, h = 96, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ink = ((x + shift) % 19 < 5 && y % 16 < 8);
      const value = (ink ? 25 : 205) + light, i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = value; data[i + 3] = 255;
    }
    return { width: w, height: h, data };
  };
  const movement = new V.MotionTracker();
  movement.update(movementFrame(0, 0), 1000);
  ok(!movement.recent(1000), 'motion: first frame does not imply movement');
  movement.update(movementFrame(0, 10), 1100);
  ok(!movement.recent(1100), 'motion: uniform exposure change is not movement');
  movement.update(movementFrame(5, 10), 1200);
  ok(!movement.recent(1200), 'motion: a single movement while framing does not trigger a capture warning');
  movement.update(movementFrame(10, 10), 1300);
  ok(movement.recent(1300), 'motion: sustained movement is detected even if captured frame is sharp');
  movement.update(movementFrame(10, 10), 1400);
  movement.update(movementFrame(10, 10), 1500);
  ok(!movement.recent(1500), 'motion: warning expires shortly after the camera settles');
  movement.update(movementFrame(0, 0), 3000);
  ok(!movement.recent(3000), 'motion: a stale frame is not compared after a pause');

  /* ---------- rotate ---------- */
  const r1 = V.rotate(img, 90), r2 = V.rotate(r1, 270);
  ok(r1.width === Hh && r1.height === W && r2.width === W && r2.data.every((v, i) => v === img.data[i]), 'rotate 90 + 270 = identity');
  ok(r1.data[(0 * Hh + (Hh - 1)) * 4] === img.data[0], 'rotate 90: top-left goes to top-right');

  /* ---------- tracker ---------- */
  const tr = new V.Tracker({ frames: 5 }), q = [[10, 10], [200, 12], [205, 150], [8, 148]], diag = 400;
  let st, t = 0;
  for (let i = 0; i < 6; i++) { st = tr.update(V.scaleQuad(q, 1 + (i % 2) * 0.002), diag, t += 100); }
  ok(st.ready && st.progress === 1, 'tracker: ready after stable frames');
  tr.captured(t);
  for (let i = 0; i < 25; i++) { st = tr.update(q, diag, t += 100); }
  ok(!st.ready, 'tracker: same sheet is not captured twice');
  for (let i = 0; i < 10; i++) { st = tr.update(null, diag, t += 100); }
  ok(st.quad === null && st.progress === 0, 'tracker: lost after hold time');
  for (let i = 0; i < 8; i++) { st = tr.update(q, diag, t += 100); }
  ok(st.ready, 'tracker: new sheet after a gap can be captured');
  const tr2 = new V.Tracker({ frames: 5 });
  for (let i = 0; i < 8; i++) { st = tr2.update(V.scaleQuad(q, 1 + i * 0.05), diag, i * 100); }
  ok(!st.ready, 'tracker: moving quad never becomes ready');

  const noisy = new V.Tracker({ frames: 5 });
  const shifted = (dx) => q.map(([x, y]) => [x + dx, y]);
  const sequence = [q, shifted(1), shifted(2), shifted(35), shifted(1), null, shifted(-1), shifted(1), shifted(0), shifted(1), shifted(0)];
  let captured = false;
  sequence.forEach((frame, i) => { const result = noisy.update(frame, diag, i * 100); if (!frame) ok(!result.ready, 'tracker: never captures on a missing frame'); captured ||= result.ready; });
  ok(captured, 'tracker: isolated bad corner and brief lost detection do not prevent capture');
  const jump = new V.Tracker({ frames: 5 });
  for (let i = 0; i < 5; i++) jump.update(q, diag, i * 100);
  st = jump.update(shifted(60), diag, 500);
  ok(!st.ready && V.quadDistance(st.quad, q) < 1, 'tracker: isolated incorrect document outline is not displayed or captured');
  st = jump.update(shifted(60), diag, 600);
  ok(!st.ready && V.quadDistance(st.quad, shifted(60)) < 1, 'tracker: a consistently moved document becomes the new target');
  const drift = new V.Tracker({ frames: 5 });
  for (let i = 0; i < 15; i++) { st = drift.update(shifted(i * 5), diag, i * 100); ok(!st.ready, 'tracker: continuous drift does not count as stable'); }

  /* ---------- names / urls ---------- */
  ok(V.safeName('Rechnung: März/April') === 'Rechnung März April.pdf' && V.safeName('x.PDF') === 'x.pdf' && /^Scan \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.pdf$/.test(V.safeName('')), 'safeName');
  ok(V.davUrl('/remote.php/dav/files/lena maier', 'Paperflow/Inbox', 'Scan 1.pdf') === '/remote.php/dav/files/lena maier/Paperflow/Inbox/Scan%201.pdf', 'davUrl');

  /* ---------- PDF writer ---------- */
  const fakeJpeg = (w, h, comps) => { // SOI, APP0 (skipped), SOF0 with size, minimal tail, EOI
    const b = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0xFF, 0xC0, 0x00, 8 + 3 * comps, 0x08, h >> 8, h & 255, w >> 8, w & 255, comps];
    for (let c = 0; c < comps; c++) { b.push(c + 1, 0x11, 0x00); }
    b.push(0xFF, 0xD9);
    return new Uint8Array(b);
  };
  const info = PFPdf.jpegInfo(fakeJpeg(1240, 1754, 3));
  ok(info && info.width === 1240 && info.height === 1754 && info.components === 3, 'jpegInfo reads SOF');
  ok(PFPdf.jpegInfo(new Uint8Array([1, 2, 3, 4])) === null, 'jpegInfo rejects non-JPEG');
  const pdf = PFPdf.build([{ jpeg: fakeJpeg(1240, 1754, 3) }, { jpeg: fakeJpeg(1754, 1240, 3) }, { jpeg: fakeJpeg(1240, 1754, 1) }], { title: 'Rechnung März', date: new Date(Date.UTC(2026, 10, 29, 12, 0, 0)) });
  const head = Buffer.from(pdf.slice(0, 8)).toString('latin1'), text = Buffer.from(pdf).toString('latin1');
  ok(head === '%PDF-1.4', 'pdf starts with %PDF');
  ok(/%%EOF\n$/.test(text), 'pdf ends with %%EOF');
  const ins = PFPdf.inspect(pdf);
  ok(ins.ok, 'pdf xref offsets valid ' + JSON.stringify(ins.errors));
  ok(ins.objects === 3 + 3 * 3 && ins.size === ins.objects + 1 && ins.pages === 3, 'pdf object count and /Count (' + ins.objects + ', ' + ins.pages + ')');
  ok((text.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || []).length === 2 && (text.match(/\/MediaBox \[0 0 841\.89 595\.28\]/g) || []).length === 1, 'pdf A4 portrait + landscape pages');
  ok(/\/Width 1754 \/Height 1240 \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/Filter \/DCTDecode/.test(text) && /\/ColorSpace \/DeviceGray/.test(text), 'pdf image XObjects with DCTDecode');
  ok(/\/CreationDate \(D:20261129120000Z\)/.test(text) && /\/Title <FEFF0052/.test(text), 'pdf info dictionary');
  // stream /Length must match the bytes between "stream\n" and "\nendstream"
  let lenOk = true;
  for (const m of text.matchAll(/\/Length (\d+) >>\nstream\n/g)) { const start = m.index + m[0].length, end = text.indexOf('\nendstream', start); if (end - start !== +m[1]) { lenOk = false; } }
  ok(lenOk, 'pdf stream lengths match');
  let threw = false; try { PFPdf.build([]); } catch (e) { threw = true; } ok(threw, 'pdf: no pages throws');
  threw = false; try { PFPdf.build([{ jpeg: new Uint8Array([1, 2, 3]) }]); } catch (e) { threw = true; } ok(threw, 'pdf: non-JPEG throws');

  /* ---------- timing (detection must be real-time on a phone; node is a rough proxy) ---------- */
  const big = photo(320, 240, P1, { text: true }), t0 = Date.now();
  for (let i = 0; i < 10; i++) { V.detect(big); }
  const ms = (Date.now() - t0) / 10;
  ok(ms < 60, 'detect 320x240 in ' + ms.toFixed(1) + ' ms');
  return ms;
}

module.exports = run;
if (require.main === module) {
  let failed = 0, checks = 0;
  const ms = run((c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } else if (process.env.VERBOSE) { console.log('ok  ', m); } });
  console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' scan checks, ' + failed + ' failed (detect ' + ms.toFixed(1) + ' ms/frame)');
  process.exit(failed ? 1 : 0);
}
