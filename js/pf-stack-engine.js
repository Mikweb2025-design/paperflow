/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Foreground PDF stack analysis/cutting. No server executables or automatic uploads.
 */
(function (root) {
  'use strict';
  var S = { MAX_BYTES: 10 * 1024 * 1024, MAX_PAGES: 30 };
  function error(code) { var e = new Error(code); e.code = code; return e; }
  function check(signal) { if (signal && signal.aborted) { throw new DOMException('Cancelled', 'AbortError'); } }
  S.isSeparator = function (text, top, ink) { return /paperflow[\s_:\-]*separator/i.test(text) || (top >= 0.85 && ink >= 0.08 && ink <= 0.4); };
  // Every page has an explicit disposition; blank pages are retained by default.
  S.plan = function (choices, count) {
    if (!Array.isArray(choices) || choices.length !== count || count < 1 || count > S.MAX_PAGES) { throw error('stack_plan'); }
    var groups = [], current = [], excluded = [];
    function flush() { if (current.length) { groups.push(current); current = []; } }
    choices.forEach(function (choice, index) {
      if (!['keep', 'start', 'separator'].includes(choice)) { throw error('stack_plan'); }
      if (choice === 'separator') { flush(); excluded.push(index + 1); }
      else { if (choice === 'start') { flush(); } current.push(index + 1); }
    });
    flush(); if (!groups.length) { throw error('stack_empty'); }
    return { groups: groups, excluded: excluded };
  };
  S.create = function (cfg) {
    function validate(file) { if (!file || !/\.pdf$/i.test(file.name) || !file.size) { throw error('invalid'); } if (file.size > S.MAX_BYTES) { throw error('too_big'); } }
    return {
      analyze: async function (file, options) {
        options = options || {}; validate(file); check(options.signal);
        var pdfjs = await import(cfg.assets + '/pdfjs/pdf.mjs'); check(options.signal);
        pdfjs.GlobalWorkerOptions.workerSrc = cfg.assets + '/pdfjs/pdf.worker.mjs';
        var loading = null, canvas = null, render = null;
        var cancel = function () { if (render) { render.cancel(); } if (loading) { loading.destroy().catch(function () {}); } };
        if (options.signal) { options.signal.addEventListener('abort', cancel, { once: true }); }
        try {
          loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), standardFontDataUrl: cfg.fontAssets || (cfg.assets + '/pdfjs/standard_fonts/'), isEvalSupported: false, useWasm: false, useSystemFonts: false });
          var protectedPdf = new Promise(function (_, reject) { loading.onPassword = function () { reject(error('password')); }; });
          check(options.signal);
          var doc = await Promise.race([loading.promise, protectedPdf]);
          if (doc.numPages > S.MAX_PAGES) { throw error('stack_pages'); }
          var pages = [];
          for (var n = 1; n <= doc.numPages; n++) {
            check(options.signal); var page = await doc.getPage(n);
            var text = (await page.getTextContent()).items.map(function (item) { return item.str || ''; }).join(' ');
            var original = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: Math.min(1, 320 / Math.max(original.width, original.height)) });
            canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.ceil(viewport.width)); canvas.height = Math.max(1, Math.ceil(viewport.height));
            var ctx = canvas.getContext('2d'); render = page.render({ canvasContext: ctx, viewport: viewport }); await render.promise; render = null;
            check(options.signal);
            var pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data, dark = 0, topDark = 0, topRows = Math.max(1, Math.floor(canvas.height * 0.1));
            for (var i = 0; i < pixels.length; i += 4) {
              var grey = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
              if (grey < 215) { dark++; } if (i / 4 < topRows * canvas.width && grey < 128) { topDark++; }
            }
            var separator = S.isSeparator(text, topDark / (topRows * canvas.width), dark / (canvas.width * canvas.height));
            pages.push({ page: n, text: text.slice(0, 240), separator: separator, preview: canvas.toDataURL('image/jpeg', 0.65) });
            canvas.width = canvas.height = 0; canvas = null; page.cleanup();
            if (options.onProgress) { options.onProgress({ progress: n / doc.numPages }); }
          }
          return { pages: pages };
        } catch (e) { check(options.signal); if (!e.code || typeof e.code !== 'string') { e.code = 'invalid'; } throw e; }
        finally { if (options.signal) { options.signal.removeEventListener('abort', cancel); } if (canvas) { canvas.width = canvas.height = 0; } if (loading) { await loading.destroy(); } }
      },
      cut: async function (file, choices, options) {
        options = options || {}; validate(file); check(options.signal);
        var source = await root.PDFLib.PDFDocument.load(await file.arrayBuffer()); check(options.signal);
        var plan = S.plan(choices, source.getPageCount());
        if (!plan.excluded.length && plan.groups.length === 1) { return { files: [file] }; }
        var files = [], total = 0;
        for (var n = 0; n < plan.groups.length; n++) {
          check(options.signal); var doc = await root.PDFLib.PDFDocument.create();
          var pages = await doc.copyPages(source, plan.groups[n].map(function (p) { return p - 1; })); pages.forEach(function (page) { doc.addPage(page); });
          var bytes = await doc.save({ useObjectStreams: false }); check(options.signal); total += bytes.length;
          if (total > 2 * S.MAX_BYTES || bytes.length > S.MAX_BYTES) { throw error('too_big'); }
          files.push(new File([bytes], file.name.replace(/\.pdf$/i, '').slice(0, 120) + '-part-' + (n + 1) + '.pdf', { type: 'application/pdf' }));
        }
        return { files: files };
      },
    };
  };
  root.PFStackEngine = S;
  if (typeof module !== 'undefined' && module.exports) { module.exports = S; }
}(typeof window !== 'undefined' ? window : globalThis));
