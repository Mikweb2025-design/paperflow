/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Shared OCR engine. Loaded only inside the isolated OCR page, never by the main app.
 */
(function (root) {
  'use strict';
  var Policy = root.PFOcrPolicy || (typeof require === 'function' ? require('./pf-ocr-policy.js') : null);
  var E = { MAX_BYTES: 50 * 1024 * 1024, MAX_PAGES: 5, MAX_SIDE: 2600, MAX_PIXELS: 6000000 };
  E.supports = function (file) { return !!file && /\.(pdf|jpe?g|png)$/i.test(file.name); };
  E.validate = function (file, maxBytes) {
    if (!file) { return 'no_file'; }
    if (file.size > (maxBytes || E.MAX_BYTES)) { return 'too_big'; }
    if (!E.supports(file)) { return 'unsupported'; }
    return file.size > 0 ? null : 'invalid';
  };
  E.size = function (w, h) {
    var scale = Math.min(1, E.MAX_SIDE / Math.max(w, h), Math.sqrt(E.MAX_PIXELS / (w * h)));
    return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
  };
  // PDF viewport dimensions at 72 dpi define the page size in points.
  E.pdfRaster = function (width, height) {
    var targetDpi = 300;
    var targetWidth = width * targetDpi / 72, targetHeight = height * targetDpi / 72;
    var scale = Math.min(1, 3600 / Math.max(targetWidth, targetHeight), Math.sqrt(9000000 / (targetWidth * targetHeight)));
    var rasterWidth = Math.max(1, Math.floor(targetWidth * scale));
    return { width: rasterWidth, height: Math.max(1, Math.floor(targetHeight * scale)), dpi: Math.round(rasterWidth * 72 / width) };
  };
  E.outputName = function (name) { return String(name).replace(/[/\\\x00-\x1f]/g, '_').replace(/\.[^.]*$/, '').slice(0, 130) + '-ocr.pdf'; };
  function failure(code) { var e = new Error(code); e.code = code; return e; }
  function abortError() { return new DOMException('Cancelled', 'AbortError'); }
  // OSD returns the clockwise correction. A conservative margin avoids turning short or ambiguous pages.
  E.rotation = function (result) {
    return result && result.orientation_confidence >= 14 && [90, 180, 270].includes(result.orientation_degrees)
      ? result.orientation_degrees : 0;
  };
  function rotateCanvas(canvas, degrees) {
    var rotated = document.createElement('canvas'), swap = degrees % 180 !== 0;
    rotated.width = swap ? canvas.height : canvas.width;
    rotated.height = swap ? canvas.width : canvas.height;
    var ctx = rotated.getContext('2d');
    ctx.translate(rotated.width / 2, rotated.height / 2);
    ctx.rotate(degrees * Math.PI / 180);
    ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    canvas.width = canvas.height = 0;
    return rotated;
  }

  function boundedRect(x0, y0, x1, y1) {
    var rect = [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
    return rect[2] > rect[0] && rect[3] > rect[1] ? rect : null;
  }

  function appendLine(lines, text, rect) {
    if (rect && text.trim() && lines.length < 500) {
      lines.push({ text: Array.from(text.trim()).slice(0, 1000).join(''), rect: rect });
    }
  }

  // Tesseract saw the rotated raster. Convert its line positions back to the displayed PDF.
  E.tsvLines = function (tsv, width, height, rotation) {
    var lines = [], words = [], box = null, lineKey = '';
    function finish() {
      if (!box) { return; }
      var [x0, y0, x1, y1] = box;
      if (rotation === 90) { box = [y0, 1 - x1, y1, 1 - x0]; }
      if (rotation === 180) { box = [1 - x1, 1 - y1, 1 - x0, 1 - y0]; }
      if (rotation === 270) { box = [1 - y1, x0, 1 - y0, x1]; }
      appendLine(lines, words.join(' '), boundedRect(...box));
      words = [];
      box = null;
    }
    tsv.split('\n').forEach(function (row) {
      var cells = row.split('\t');
      if (cells[0] !== '5' || !cells[11] || !cells[11].trim()) { return; }
      var key = cells.slice(1, 5).join(':'), x = Number(cells[6]), y = Number(cells[7]);
      var rect = [x / width, y / height, (x + Number(cells[8])) / width, (y + Number(cells[9])) / height];
      if (box && key !== lineKey) { finish(); }
      box = box ? [Math.min(box[0], rect[0]), Math.min(box[1], rect[1]), Math.max(box[2], rect[2]), Math.max(box[3], rect[3])] : rect;
      lineKey = key;
      words.push(cells[11]);
    });
    finish();
    return lines;
  };

  function layerLines(pdfjs, content, viewport) {
    var lines = [], text = '', rect = null, previous = null;
    function finish() {
      if (rect) { appendLine(lines, text, boundedRect(...rect)); }
      text = ''; rect = null; previous = null;
    }
    content.items.forEach(function (item) {
      if (item.str && item.str.trim()) {
        var m = pdfjs.Util.transform(viewport.transform, item.transform);
        var height = Math.hypot(m[2], m[3]);
        var width = item.width * Math.hypot(viewport.transform[0], viewport.transform[1]);
        var along = Math.hypot(m[0], m[1]);
        if (height > 0 && width > 0 && along > 0) {
          var dx = m[0] / along, dy = m[1] / along;
          var font = content.styles[item.fontName] || {};
          var ascent = font.ascent ?? (font.descent == null ? 0.8 : 1 + font.descent);
          var x = m[4] + m[2] * ascent, y = m[5] + m[3] * ascent;
          var vx = dx * width, vy = dy * width;
          var xs = [x, x + vx, x - m[2], x + vx - m[2]];
          var ys = [y, y + vy, y - m[3], y + vy - m[3]];
          var itemRect = [Math.min(...xs) / viewport.width, Math.min(...ys) / viewport.height,
            Math.max(...xs) / viewport.width, Math.max(...ys) / viewport.height];
          if (previous && (Math.abs(dx * previous.dy - dy * previous.dx) > 0.1
            || Math.abs((m[4] - previous.x) * dy - (m[5] - previous.y) * dx) > height * 0.45
            || Math.hypot(m[4] - previous.x, m[5] - previous.y) > height * 3)) {
            finish();
          }
          text += (text ? ' ' : '') + item.str.trim();
          rect = rect ? [Math.min(rect[0], itemRect[0]), Math.min(rect[1], itemRect[1]), Math.max(rect[2], itemRect[2]), Math.max(rect[3], itemRect[3])] : itemRect;
          previous = { x: m[4] + vx, y: m[5] + vy, dx: dx, dy: dy };
        }
      }
      if (item.hasEOL) { finish(); }
    });
    finish();
    return lines;
  }
  E.create = function (cfg) {
    var pdfjs = null, active = null;
    return {
      canProcess: E.supports,
      process: async function (file, options) {
        options = options || {};
        if (active) { throw failure('busy'); }
        var limits = options.limits || {};
        var maxBytes = Number.isSafeInteger(limits.maxBytes) && limits.maxBytes > 0 ? Math.min(E.MAX_BYTES, limits.maxBytes) : E.MAX_BYTES;
        var maxPages = Number.isSafeInteger(limits.maxPages) && limits.maxPages > 0 ? Math.min(20, limits.maxPages) : E.MAX_PAGES;
        var invalid = E.validate(file, maxBytes);
        if (invalid) { throw failure(invalid); }
        var language = options.language || 'deu';
        if (!['deu+eng', 'deu', 'eng'].includes(language)) { throw failure('language'); }
        var run = { worker: null, orientation: null, loading: null, render: null, canvas: null, cancelled: false };
        active = run;
        var signal = options.signal, doc = null, total = 1, pageNo = 0, pageInfo = [], targets = [], evidence = [];
        var analyze = options.analyze === true;
        if (analyze && !/\.pdf$/i.test(file.name)) { active = null; throw failure('unsupported'); }
        var rejectAbort;
        var aborted = new Promise(function (_, reject) { rejectAbort = reject; });
        aborted.catch(function () {});
        var stopWorkers = function () {
          var workers = [run.worker, run.orientation].filter(Boolean);
          run.worker = run.orientation = null;
          return Promise.allSettled(workers.map(function (worker) { return worker.terminate(); }));
        };
        var cancel = function () {
          run.cancelled = true; rejectAbort(abortError());
          if (run.render) { run.render.cancel(); }
          stopWorkers();
        };
        var check = function () { if (run.cancelled || (signal && signal.aborted)) { throw abortError(); } };
        var race = function (promise) { return Promise.race([promise, aborted]); };
        var progress = function (stage, fraction) {
          if (!run.cancelled && options.onProgress) { options.onProgress({ stage: stage, progress: fraction, page: pageNo, total: total }); }
        };
        if (signal) { signal.addEventListener('abort', cancel, { once: true }); }
        try {
          check(); progress('loading', 0);
          if (/\.pdf$/i.test(file.name)) {
            if (!pdfjs) {
              pdfjs = await race(import(cfg.assets + '/pdfjs/pdf.mjs'));
              pdfjs.GlobalWorkerOptions.workerSrc = cfg.assets + '/pdfjs/pdf.worker.mjs';
            }
            check();
            run.loading = pdfjs.getDocument({ data: new Uint8Array(await race(file.arrayBuffer())), standardFontDataUrl: cfg.fontAssets || (cfg.assets + '/pdfjs/standard_fonts/'), isEvalSupported: false, useWasm: false, useSystemFonts: false });
            var protectedPdf = new Promise(function (_, reject) { run.loading.onPassword = function () { reject(failure('password')); }; });
            doc = await race(Promise.race([run.loading.promise, protectedPdf])); total = doc.numPages;
            if (total > maxPages) { throw failure('too_many'); }
            // Inspect per page. A text item or page number must not hide another scanned page/region.
            for (var p = 1; p <= total; p++) {
              check(); var originalPage = await race(doc.getPage(p));
              var content = await race(originalPage.getTextContent()), ops = await race(originalPage.getOperatorList());
              var mode = 0, modes = [], hidden = false, images = false;
              ops.fnArray.forEach(function (op, index) {
                if (op === pdfjs.OPS.save) { modes.push(mode); }
                if (op === pdfjs.OPS.restore) { mode = modes.pop() || 0; }
                if (op === pdfjs.OPS.setTextRenderingMode) { mode = ops.argsArray[index][0]; }
                if ((op === pdfjs.OPS.showText || op === pdfjs.OPS.showSpacedText) && mode === 3) { hidden = true; }
                if ([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject, pdfjs.OPS.paintImageXObjectRepeat, pdfjs.OPS.paintImageMaskXObjectRepeat].includes(op)) { images = true; }
              });
              var pt = content.items.map(function (item) { return item.str || ''; }).join(' ').trim(), blank = false;
              if (!pt) {
                var small = originalPage.getViewport({ scale: 1 }), cv = document.createElement('canvas'); run.canvas = cv;
                var vp = originalPage.getViewport({ scale: Math.min(1, 200 / Math.max(small.width, small.height)) });
                cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
                run.render = originalPage.render({ canvasContext: cv.getContext('2d'), viewport: vp }); await race(run.render.promise); run.render = null;
                var pix = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, dark = 0;
                for (var k = 0; k < pix.length; k += 4) { if (pix[k] + pix[k + 1] + pix[k + 2] < 690) { dark++; } }
                blank = dark / (cv.width * cv.height) < 0.0005; cv.width = cv.height = 0; run.canvas = null;
              }
              var info = { page: p, text: pt, hasImage: images, hasHiddenText: hidden, uncertainCoverage: images && hidden, blank: blank };
              info.needsOcr = Policy.needsOcr(info, options.force === true); pageInfo.push(info); originalPage.cleanup();
              if (analyze) { evidence.push(layerLines(pdfjs, content, originalPage.getViewport({ scale: 1 }))); }
            }
            if (pageInfo.reduce(function (n, p) { return n + p.text.length; }, 0) > 400000) { throw failure('text_limit'); }
            targets = pageInfo.filter(function (page) { return page.needsOcr; }).map(function (page) { return page.page; });
            if (analyze && !targets.length) { return { pages: evidence, partial: false }; }
            if (options.inspect || !targets.length) {
              return { file: file, text: pageInfo.map(function (p) { return p.text; }).join('\n\n').slice(0, 400000), pageCount: total, pages: pageInfo, targets: targets, ocrApplied: false, warnings: targets.length ? [] : ['has_text'], status: 'succeeded', source: 'browser', engine: 'existing-text', searchablePdf: true };
            }
          } else {
            pageInfo = [{ page: 1, text: '', hasImage: true, hasHiddenText: false, blank: false, needsOcr: true }]; targets = [1];
          }
          check();
          var workerOptions = {
            workerPath: cfg.assets + '/tesseract/worker.min.js', corePath: cfg.assets + '/core',
            errorHandler: function () { /* Worker promises are handled by the enclosing attempt. */ },
            langPath: cfg.dataAssets.replace(/\/[^/]*$/, ''), workerBlobURL: false, cacheMethod: 'none', gzip: true,
          };
          function startWorker(key, languages, mode, extra) {
            return root.Tesseract.createWorker(languages, mode, Object.assign({}, workerOptions, extra)).then(function (worker) {
              if (run.cancelled) { worker.terminate(); throw abortError(); }
              run[key] = worker;
              return worker;
            });
          }
          var worker = await race(startWorker('worker', language.split('+'), 1, {
            logger: function (event) { if (event.status === 'recognizing text') { progress('recognizing', 0.1 + 0.8 * ((pageNo - 1 + event.progress) / total)); } },
          }));
          await race(worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '3' }));
          var parts = [], texts = [], resultPages = [], partial = false;
          var originalPdf = doc && !analyze ? await race(root.PDFLib.PDFDocument.load(await race(file.arrayBuffer()))) : null;
          for (pageNo = 1; pageNo <= total; pageNo++) {
            check();
            if (doc && !targets.includes(pageNo)) {
              parts.push(null); texts.push(pageInfo[pageNo - 1].text); resultPages.push(Object.assign({}, pageInfo[pageNo - 1], { status: pageInfo[pageNo - 1].blank ? 'blank' : 'existing' })); continue;
            }
            progress('preparing', 0.1 + 0.8 * (pageNo - 1) / total);
            var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); run.canvas = canvas;
            var pageDpi = 180;
            if (doc) {
              var page = await race(doc.getPage(pageNo));
              var viewRotation = analyze ? page.rotate : 0;
              var original = page.getViewport({ scale: 1, rotation: viewRotation }), bounds = E.pdfRaster(original.width, original.height);
              canvas.width = bounds.width; canvas.height = bounds.height;
              pageDpi = bounds.dpi;
              run.render = page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: bounds.width / original.width, rotation: viewRotation }) });
              await race(run.render.promise); run.render = null; page.cleanup();
            } else {
              var bitmap = await race(createImageBitmap(file).then(function (image) { if (run.cancelled) { image.close(); throw abortError(); } return image; }));
              try {
                check(); var size = E.size(bitmap.width, bitmap.height); canvas.width = size.width; canvas.height = size.height;
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bitmap, 0, 0, size.width, size.height);
              } finally { bitmap.close(); }
            }
            var rotation = 0;
            if (pageInfo[pageNo - 1].hasImage || !pageInfo[pageNo - 1].text) {
              progress('orienting', 0.1 + 0.8 * (pageNo - 1) / total);
              var orientation = run.orientation || await race(startWorker('orientation', 'osd', 0, {
                corePath: cfg.assets + '/core/tesseract-core.wasm.js',
              }));
              var detected = await race(orientation.detect(canvas));
              check();
              rotation = E.rotation(detected.data);
              if (rotation) { canvas = run.canvas = rotateCanvas(canvas, rotation); }
            }
            await race(worker.setParameters({ user_defined_dpi: String(pageDpi) }));
            progress('recognizing', 0.1 + 0.8 * (pageNo - 1) / total);
            if (options.onPreview) { options.onPreview(canvas); }
            if (analyze) {
              var analyzed = await race(worker.recognize(canvas, {}, { text: false, tsv: true }));
              var lines = E.tsvLines(analyzed.data.tsv || '', canvas.width, canvas.height, rotation);
              if (lines.length) { evidence[pageNo - 1] = lines; } else { partial = true; }
              canvas.width = canvas.height = 0; run.canvas = null;
              continue;
            }
            var recognized = await race(worker.recognize(canvas, { pdfTitle: file.name, pdfTextOnly: false }, { text: true, pdf: true }));
            canvas.width = canvas.height = 0; run.canvas = null;
            if (!recognized.data.pdf) { throw failure('invalid'); }
            texts.push((recognized.data.text || '').trim()); parts.push(new Uint8Array(recognized.data.pdf));
            resultPages.push({ page: pageNo, text: (recognized.data.text || '').trim(), rotationApplied: rotation, blank: false, status: (recognized.data.text || '').trim() ? 'recognized' : 'failed' });
          }
          if (analyze) { return { pages: evidence, partial: partial }; }
          // Empty or partial OCR is a reviewable candidate, never a successful automatic acceptance.
          progress('building', 0.95);
          var merged = await race(root.PDFLib.PDFDocument.create());
          for (var i = 0; i < parts.length; i++) {
            check(); var part = parts[i] ? await race(root.PDFLib.PDFDocument.load(parts[i])) : originalPdf;
            var copies = await race(merged.copyPages(part, parts[i] ? part.getPageIndices() : [i])); copies.forEach(function (page) { merged.addPage(page); });
          }
          var bytes = await race(merged.save({ useObjectStreams: false })); check();
          if (bytes.length > maxBytes) { throw failure('too_big'); }
          progress('done', 1);
          return Object.assign({ file: new File([bytes], E.outputName(file.name), { type: 'application/pdf' }), text: texts.join('\n\n').slice(0, 400000), pageCount: total, pages: resultPages, targets: targets, ocrApplied: true, source: 'browser', engine: 'tesseract.js', searchablePdf: true }, Policy.assess(pageInfo, resultPages, targets));
        } catch (e) {
          if (run.cancelled || (signal && signal.aborted)) { throw abortError(); }
          if (!e.code || typeof e.code !== 'string') { e.code = 'invalid'; }
          throw e;
        } finally {
          if (signal) { signal.removeEventListener('abort', cancel); }
          if (run.canvas) { run.canvas.width = run.canvas.height = 0; }
          try {
            await stopWorkers();
          } finally {
            try { if (run.loading) { await run.loading.destroy(); } } finally { active = null; }
          }
        }
      },
    };
  };
  // Exercise the real render -> worker -> PDF -> text-read pipeline without user documents or uploads.
  E.probe = async function (engine, options) {
    var canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 240;
    try {
      var ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000'; ctx.font = 'bold 64px sans-serif'; ctx.fillText('PAPERFLOW 12345', 40, 140);
      var png = await new Promise(function (resolve, reject) { canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('probe_image')); }, 'image/png'); });
      var pdf = await root.PDFLib.PDFDocument.create(), image = await pdf.embedPng(await png.arrayBuffer());
      pdf.addPage([750, 180]).drawImage(image, { x: 0, y: 0, width: 750, height: 180 });
      var file = new File([await pdf.save()], 'browser-check.pdf', { type: 'application/pdf' });
      var output = await engine.process(file, options), read = await engine.process(output.file, Object.assign({}, options, { inspect: true }));
      if (!output.ocrApplied || read.pageCount !== 1 || !read.text.toUpperCase().replace(/\s/g, '').includes('PAPERFLOW12345')) { throw new Error('probe_text'); }
      return { verified: true };
    } finally { canvas.width = canvas.height = 0; }
  };
  root.PFOcrEngine = E;
  if (typeof module !== 'undefined' && module.exports) { module.exports = E; }
}(typeof window !== 'undefined' ? window : globalThis));
