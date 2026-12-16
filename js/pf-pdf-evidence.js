/* SPDX-License-Identifier: AGPL-3.0-or-later */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h, t = PF.t;
  var library;

  function pdfLibrary() {
    var config = document.getElementById('pf-root').dataset;
    if (!library) {
      library = import(config.pdfAssets + '/pdf.mjs').then(function (pdfjs) {
        pdfjs.GlobalWorkerOptions.workerSrc = config.pdfAssets + '/pdf.worker.mjs';
        return pdfjs;
      }).catch(function (error) { library = null; throw error; });
    }
    return library;
  }

  PF.pdfEvidence = function (doc) {
    if (doc.mime !== 'application/pdf' || !doc.viewUrl) { return null; }
    var path = '/api/doc/' + doc.id + '/pdf-evidence';
    var analysis, limits, bytes, loading, pdf, job, rendering, opened = false, disposed = false;
    var pageNo = 1, selected = null, loadVersion = 0, renderVersion = 0;
    var lifetime = new AbortController();
    var panel = h('div', { class: 'pf-evidence', id: 'pf-evidence-' + doc.id, hidden: true });
    var notice = h('p', { class: 'pf-muted', role: 'status' });
    var pageStatus = h('p', { class: 'pf-muted', role: 'status' });
    var canvas = h('canvas', { role: 'img' });
    var overlay = h('div', { class: 'pf-evidence-overlay', 'aria-hidden': 'true' });
    var page = h('div', { class: 'pf-evidence-page' }, canvas, overlay);
    var viewport = h('div', { class: 'pf-evidence-viewport', hidden: true }, page);
    var lines = h('div', { class: 'pf-evidence-lines', role: 'group', 'aria-label': t('pdf_evidence_text') });
    var pageLabel = h('span', { 'aria-live': 'polite' });
    var previous = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { changePage(-1); } }, t('pdf_evidence_previous'));
    var next = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { changePage(1); } }, t('pdf_evidence_next'));
    var nav = h('div', { class: 'pf-evidence-nav', hidden: true }, previous, pageLabel, next);
    var rerun = h('button', { type: 'button', class: 'pf-btn pf-btn-s', hidden: true, onclick: reanalyze }, PF.icon('refresh', 15), t('pdf_evidence_rerun'));
    var cancel = h('button', { type: 'button', class: 'pf-btn pf-btn-s', hidden: true, onclick: function () { job?.abort(); } }, t('cancel'));
    var toggle = h('button', { type: 'button', class: 'pf-btn pf-btn-s', 'aria-controls': panel.id, 'aria-expanded': 'false', onclick: function () {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden && !opened) { opened = true; load(); }
    } }, PF.icon('search', 15), t('pdf_evidence_open'));
    panel.append(h('div', { class: 'pf-evidence-nav' }, rerun, cancel), notice, nav, viewport, pageStatus, lines);

    function showMark(scroll) {
      overlay.replaceChildren();
      if (!selected) { return; }
      var [x0, y0, x1, y1] = selected.rect;
      overlay.appendChild(h('span', { style: {
        left: x0 * 100 + '%', top: y0 * 100 + '%', width: (x1 - x0) * 100 + '%', height: (y1 - y0) * 100 + '%',
      } }));
      if (scroll) {
        viewport.scrollTop = Math.max(0, y0 * page.clientHeight - viewport.clientHeight / 3);
      }
    }

    function showLines() {
      lines.replaceChildren();
      selected = null;
      showMark(false);
      var entries = analysis?.pages[pageNo - 1] || [];
      pageStatus.textContent = entries.length ? '' : t('pdf_evidence_no_lines');
      entries.forEach(function (line) {
        var button = h('button', { type: 'button', text: line.text, 'aria-pressed': 'false' });
        button.addEventListener('click', function () {
          lines.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          selected = line;
          showMark(true);
          if (root.matchMedia('(max-width: 700px)').matches) {
            viewport.scrollIntoView({ block: 'center' });
          }
        });
        lines.appendChild(button);
      });
    }

    async function renderPage() {
      if (!pdf) { return; }
      var version = ++renderVersion;
      if (rendering) { rendering.cancel(); }
      previous.disabled = pageNo === 1;
      next.disabled = pageNo === pdf.numPages;
      pageLabel.textContent = t('pdf_evidence_page', { n: pageNo, total: pdf.numPages });
      canvas.setAttribute('aria-label', pageLabel.textContent);
      viewport.scrollTop = 0;
      viewport.hidden = true;
      var number = pageNo;
      try {
        var pdfPage = await pdf.getPage(number);
        if (disposed || version !== renderVersion) { return; }
        var base = pdfPage.getViewport({ scale: 1 });
        var view = pdfPage.getViewport({ scale: Math.min(1150 / base.width, 1800 / base.height) });
        // A separate canvas keeps quick navigation safe while a previous render unwinds.
        var raster = document.createElement('canvas');
        raster.width = Math.ceil(view.width);
        raster.height = Math.ceil(view.height);
        var task = pdfPage.render({ canvasContext: raster.getContext('2d'), viewport: view });
        rendering = task;
        try { await task.promise; } finally { if (rendering === task) { rendering = null; } }
        if (disposed || version !== renderVersion) { return; }
        canvas.width = raster.width;
        canvas.height = raster.height;
        canvas.getContext('2d').drawImage(raster, 0, 0);
        viewport.hidden = false;
        showMark(false);
      } catch (error) {
        if (!disposed && version === renderVersion) { pageStatus.textContent = t('pdf_evidence_preview_error'); }
      }
    }

    function changePage(step) {
      if (!pdf) { return; }
      pageNo = Math.max(1, Math.min(pdf.numPages, pageNo + step));
      showLines();
      renderPage();
    }

    async function readPdf(revision, signal) {
      var response = await fetch(doc.viewUrl + '?revision=' + encodeURIComponent(revision), { signal: signal, cache: 'no-store' });
      if (!response.ok) {
        var error = new Error('pdf_fetch');
        error.status = response.status;
        throw error;
      }
      return new Uint8Array(await response.arrayBuffer());
    }

    function updateStatus() {
      notice.textContent = analysis.source === 'browser'
        ? t(analysis.partial ? 'pdf_evidence_partial' : 'pdf_evidence_browser')
        : t(analysis.pages.some(function (entries) { return entries.length; }) ? 'pdf_evidence_server' : 'pdf_evidence_no_server');
    }

    async function load() {
      var version = ++loadVersion;
      notice.textContent = t('vw_loading');
      viewport.hidden = true;
      try {
        analysis = await PF.api('GET', path);
        if (disposed || version !== loadVersion) { return; }
        limits = analysis.browser;
        rerun.hidden = !limits.available;
        bytes = await readPdf(analysis.revision, lifetime.signal);
        var pdfjs = await pdfLibrary();
        if (disposed || version !== loadVersion) { return; }
        var config = document.getElementById('pf-root').dataset;
        loading = pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: config.pdfFonts, isEvalSupported: false, useWasm: false, useSystemFonts: false });
        pdf = await loading.promise;
        if (disposed || version !== loadVersion) { return; }
        nav.hidden = false;
        updateStatus();
        changePage(0);
      } catch (error) {
        if (!disposed && version === loadVersion) { notice.textContent = t(error.status === 409 ? 'pdf_evidence_changed' : 'pdf_evidence_preview_error'); }
      }
    }

    async function reanalyze() {
      if (job || disposed) { return; }
      job = new AbortController();
      rerun.disabled = true;
      cancel.hidden = false;
      notice.textContent = t('ocr_running_browser');
      try {
        if (!PF.browserOcr.support().supported) { throw new Error('unavailable'); }
        var current = await PF.api('GET', path + '?browser=1');
        var options = current.browser;
        if (!options.available || job.signal.aborted) { throw new Error('unavailable'); }
        if (doc.size > options.maxBytes || (pdf && pdf.numPages > options.maxPages)) {
          notice.textContent = t('pdf_evidence_limit', { n: options.maxPages, size: PF.size(options.maxBytes) });
          return;
        }
        var input = bytes && analysis.revision === current.revision ? bytes : await readPdf(current.revision, job.signal);
        if (input.length > options.maxBytes) {
          notice.textContent = t('pdf_evidence_limit', { n: options.maxPages, size: PF.size(options.maxBytes) });
          return;
        }
        var result = await PF.imports.createOcrProcessor().process(new File([input], 'document.pdf', { type: 'application/pdf' }), {
          operation: 'pdf-evidence', language: options.language, limits: options, signal: job.signal,
          onProgress: function (progress) {
            if (progress.page > 0) { notice.textContent = t('pdf_evidence_progress', { n: progress.page, total: progress.total }); }
          },
        });
        if (job.signal.aborted) { return; }
        if (result.partial && result.pages.every(function (page) { return !page.length; })) { throw new Error('no_text'); }
        cancel.hidden = true;
        var saved = await PF.api('PUT', path, { revision: current.revision, pages: result.pages, partial: result.partial });
        if (disposed) { return; }
        if (!pdf || analysis.revision !== saved.revision) {
          await loading?.destroy();
          pdf = null;
          pageNo = 1;
          await load();
        } else {
          analysis = saved;
          updateStatus();
          showLines();
        }
      } catch (error) {
        if (!disposed) {
          notice.textContent = job.signal.aborted ? t('pdf_evidence_cancelled')
            : error.status === 409 ? t('pdf_evidence_changed')
              : ['too_many', 'too_big'].includes(error.code) ? t('pdf_evidence_limit', { n: limits.maxPages, size: PF.size(limits.maxBytes) })
                : t('pdf_evidence_error');
        }
      } finally {
        job = null;
        rerun.disabled = false;
        cancel.hidden = true;
      }
    }

    return { toggle: toggle, panel: panel, dispose: function () {
      disposed = true;
      lifetime.abort();
      job?.abort();
      rendering?.cancel();
      loading?.destroy().catch(function () {});
    } };
  };
}(window));
