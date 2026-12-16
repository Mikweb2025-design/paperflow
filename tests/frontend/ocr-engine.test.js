'use strict';
/* Actual PDF.js parsing through the shared engine, without OCR/network/browser automation.
 * PDF.js's own legacy bundle supplies modern built-ins to the Node 22 test environment.
 * This is not a claim about compatibility of old browsers with the production bundle.
 */
const assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path');
const { pathToFileURL } = require('node:url'), { PDFDocument } = require('pdf-lib');
const E = require('../../js/pf-ocr-engine.js');
(async () => {
  assert.equal(E.pdfRaster(595.28, 841.89).dpi, 300);
  const large = E.pdfRaster(1190.56, 1683.78);
  assert(large.width <= 3600 && large.height <= 3600);
  assert(large.width * large.height <= 9000000);
  assert.equal(large.dpi, Math.round(large.width * 72 / 1190.56));
  assert(large.dpi < 300, 'large pages use their actual bounded resolution');
  assert.equal(E.rotation({orientation_degrees:90,orientation_confidence:13.9}),0);
  assert.equal(E.rotation({orientation_degrees:180,orientation_confidence:14}),180);
  assert.equal(E.rotation({orientation_degrees:270,orientation_confidence:21}),270);
  assert.equal(E.rotation({orientation_degrees:45,orientation_confidence:21}),0);
  assert.equal(E.rotation(null),0);
  const tsv = [
    '5\t1\t1\t1\t1\t1\t10\t40\t10\t20\t96\tInvoice',
    '5\t1\t1\t1\t1\t2\t30\t40\t20\t20\t96\t42',
  ].join('\n');
  assert.deepEqual(E.tsvLines(tsv, 100, 200, 90), [{ text: 'Invoice 42', rect: [0.2, 0.5, 0.3, 0.9] }]);
  assert.deepEqual(E.tsvLines(tsv, 100, 200, 270), [{ text: 'Invoice 42', rect: [0.7, 0.1, 0.8, 0.5] }]);
  await import('pdfjs-dist/legacy/build/pdf.mjs');
  const {createCanvas} = require('@napi-rs/canvas'); globalThis.document = {createElement: () => createCanvas(1,1)};
  const engine = E.create({ fontAssets: path.resolve(__dirname, '../../assets/browser-ocr/pdfjs/standard_fonts') + '/', assets: pathToFileURL(path.resolve(__dirname, '../../assets/browser-ocr')).href });
  const fixture = async name => new File([await fs.readFile(path.join(__dirname, '../fixtures/pdf-text', name))], name, { type: 'application/pdf' });
  // Inspection must read existing layers without starting OCR; image coverage remains conservative.
  globalThis.Tesseract = { createWorker: () => { throw Error('unexpected OCR'); } };
  for (const name of ['simple.pdf', 'cid-ocr-layer.pdf']) {
    const file = await fixture(name), result = await engine.process(file, {inspect:true});
    assert.equal(result.file, file); assert.equal(result.ocrApplied, false); assert.deepEqual(result.warnings, name === 'simple.pdf' ? ['has_text'] : []);
    assert(result.text.includes(name === 'simple.pdf' ? 'SIMPLE-42' : 'SEITE-ZWEI-MARKER'));
  }
  const evidence = await engine.process(await fixture('simple.pdf'), {analyze:true});
  const anchor = evidence.pages[0].find(line => line.text.includes('SIMPLE-42'));
  assert(anchor && anchor.rect[0] < anchor.rect[2] && anchor.rect[1] < anchor.rect[3]);
  const mixed = await PDFDocument.create();
  for (const name of ['image-only.pdf', 'simple.pdf']) {
    const source = await PDFDocument.load(await (await fixture(name)).arrayBuffer());
    for (const page of await mixed.copyPages(source, source.getPageIndices())) { mixed.addPage(page); }
  }
  const mixedFile = new File([await mixed.save()], 'mixed.pdf', { type: 'application/pdf' });
  const result = await engine.process(mixedFile, {inspect:true}); assert.deepEqual(result.targets,[1,2]); assert.equal(result.file, mixedFile); assert.equal(result.pageCount, 3); assert(result.text.includes('SIMPLE-42'));
  const tooMany = await PDFDocument.create(); for (let i = 0; i < 6; i++) { tooMany.addPage(); }
  await assert.rejects(engine.process(new File([await tooMany.save()], 'six.pdf')), { code: 'too_many' });
  const settings = {maxPages:20,maxBytes:40*1024*1024};
  for (let n=6; n<20; n++) { tooMany.addPage(); }
  const twenty = new File([await tooMany.save()], 'twenty.pdf');
  assert.equal((await engine.process(twenty,{inspect:true,limits:settings})).pageCount,20);
  await assert.rejects(engine.process(twenty,{inspect:true,limits:{...settings,maxBytes:twenty.size-1}}),{code:'too_big'});
  tooMany.addPage();
  await assert.rejects(engine.process(new File([await tooMany.save()],'twenty-one.pdf'),{inspect:true,limits:{...settings,maxPages:21}}),{code:'too_many'});
  await assert.rejects(engine.process(await fixture('encrypted.pdf')), { code: 'password' });
  await assert.rejects(engine.process(await fixture('invalid.pdf')), { code: 'invalid' });
  await assert.rejects(engine.process(new File(['x'], 'large.pdf'), { language: 'remote' }), { code: 'language' });
  const ctrl = new AbortController(); ctrl.abort();
  await assert.rejects(engine.process(await fixture('simple.pdf'), { signal: ctrl.signal }), { name: 'AbortError' });
  // A failure/abort must not leave the reusable standalone engine busy.
  assert.equal((await engine.process(await fixture('simple.pdf'))).ocrApplied, false);
  console.log('OK: shared engine reads real CID/simple/mixed PDFs without rewriting; rejects limits/password/invalid; recovers after abort');
})().catch(error => { console.error(error); process.exitCode = 1; });
