#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/browser-ocr');
const hashes = JSON.parse(await readFile(path.join(directory, 'SHA256SUMS.json'), 'utf8'));
for (const required of [
  'tesseract/tesseract.min.js', 'tesseract/worker.min.js', 'pdfjs/pdf.mjs', 'pdfjs/pdf.worker.mjs', 'pdf-lib/pdf-lib.min.js',
  'lang/deu.traineddata.gz', 'lang/eng.traineddata.gz', 'lang/osd.traineddata.gz',
  'core/tesseract-core.wasm.js', 'core/tesseract-core.wasm',
  'core/tesseract-core-lstm.wasm', 'core/tesseract-core-simd-lstm.wasm', 'core/tesseract-core-relaxedsimd-lstm.wasm',
]) {
  if (!hashes[required]) { throw Error('Missing required OCR asset: ' + required); }
}
for (const [file, hash] of Object.entries(hashes)) {
  if (path.isAbsolute(file) || file.split('/').includes('..')) { throw Error('Invalid asset path'); }
  if (createHash('sha256').update(await readFile(path.join(directory, file))).digest('hex') !== hash) { throw Error('Asset checksum mismatch: ' + file); }
}
console.log('OK: ' + Object.keys(hashes).length + ' browser OCR asset checksums');
