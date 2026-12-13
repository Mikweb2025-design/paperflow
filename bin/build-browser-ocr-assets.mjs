#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Build-time only: copy pinned, unmodified browser assets; no CDN at runtime.
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(root, 'assets/browser-ocr');
async function copy(src, target) {
  const out = path.join(dest, target);
  await mkdir(path.dirname(out), { recursive: true });
  await copyFile(path.join(root, 'node_modules', src), out);
}
await copy('tesseract.js/dist/tesseract.min.js', 'tesseract/tesseract.min.js');
await copy('tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js');
for (const suffix of ['', '-simd', '-relaxedsimd']) {
  for (const ext of ['wasm.js', 'wasm']) {
    const name = `tesseract-core${suffix}-lstm.${ext}`;
    await copy(`tesseract.js-core/${name}`, `core/${name}`);
  }
}
// The OSD worker uses a portable legacy-capable core and its own model.
await copy('tesseract.js-core/tesseract-core.wasm.js', 'core/tesseract-core.wasm.js');
await copy('tesseract.js-core/tesseract-core.wasm', 'core/tesseract-core.wasm');
await copy('@tesseract.js-data/osd/4.0.0/osd.traineddata.gz', 'lang/osd.traineddata.gz');
for (const lang of ['deu', 'eng']) {
  await copy(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, `lang/${lang}.traineddata.gz`);
}
for (const file of ['pdf.mjs', 'pdf.worker.mjs']) {
  await copy(`pdfjs-dist/build/${file}`, `pdfjs/${file}`);
}
for (const file of await readdir(path.join(root, 'node_modules/pdfjs-dist/standard_fonts'))) {
  await copy(`pdfjs-dist/standard_fonts/${file}`, `pdfjs/standard_fonts/${file}`);
}
await copy('pdf-lib/dist/pdf-lib.min.js', 'pdf-lib/pdf-lib.min.js');
await mkdir(path.join(dest, 'demo'), { recursive: true });
for (const file of ['image-only.pdf', 'LICENSE.txt', 'DEJAVU-LICENSE.txt']) {
  await copyFile(path.join(root, 'tests/fixtures/pdf-text', file), path.join(dest, 'demo', file));
}
await copyFile(path.join(root, 'tests/fixtures/ocr/mixed-page.pdf'), path.join(dest, 'demo/mixed-page.pdf'));
const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json'), 'utf8'));
const packages = [];
for (const [location, meta] of Object.entries(lock.packages)) {
  if (!location || meta.optional || meta.dev) { continue; }
  const dir = path.join(root, location);
  const name = location.replace(/^node_modules\//, '');
  packages.push({ name, version: meta.version, license: meta.license, resolved: meta.resolved, integrity: meta.integrity });
  for (const entry of await readdir(dir)) {
    if (/^(LICENSE|NOTICE|COPYING)/i.test(entry)) {
      await copy(path.join(name, entry), `licenses/${name}/${entry}`);
    }
  }
}
for (const file of ['tesseract.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt']) {
  await copy(`tesseract.js/dist/${file}`, `licenses/tesseract.js/${file}`);
}
await writeFile(path.join(dest, 'packages.json'), JSON.stringify(packages, null, 2) + '\n');
const hashes = {};
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (dir === dest && entry.name === 'SHA256SUMS.json') { continue; }
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { await walk(file); }
    else { hashes[path.relative(dest, file)] = createHash('sha256').update(await readFile(file)).digest('hex'); }
  }
}
await walk(dest);
await writeFile(path.join(dest, 'SHA256SUMS.json'), JSON.stringify(hashes, null, 2) + '\n');
console.log(`Copied ${Object.keys(hashes).length} local browser assets and notices to ${dest}`);
