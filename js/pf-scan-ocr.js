/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Capture review -> device OCR -> text review -> staged, idempotent acceptance.
 * No inbox write occurs during recognition. Dependencies are injected for meaningful failure tests.
 */
(function (root) {
  'use strict';
  function error(code) { var e = new Error(code); e.code = code; return e; }
  function create(deps) {
    var result = null, original = null, stage = null, candidate = null, receipt = null, busy = false;
    function check(signal) { if (signal && signal.aborted) { throw new DOMException('Cancelled', 'AbortError'); } }
    return {
      result: function () { return result; },
      recognize: async function (file, options) {
        options = options || {}; if (stage) { throw error('cancel_previous_first'); } if (busy) { throw error('busy'); } busy = true;
        try {
          check(options.signal);
          if (file.size > 52428800) { throw error('too_big'); }
          result = original = null;
          var output = await deps.recognize(file, options); check(options.signal);
          if (!output || !output.file || !Array.isArray(output.pages) || output.pages.length < 1 || output.pages.length > 5 || output.file.size > 52428800) { throw error('invalid_result'); }
          if (!output.pages.some(function (p) { return String(p.text || '').trim(); })) { output.status = 'needs_review'; output.warnings = (output.warnings || []).concat(['empty_document']); }
          result = output; original = file; stage = candidate = receipt = null;
          result.language = options.language || 'deu'; return result;
        } finally { busy = false; }
      },
      commit: async function (options) {
        options = options || {}; if (!result) { throw error('recognize_first'); }
        if (options.confirmed !== true) { throw error('confirmation_required'); }
        if (result.status !== 'succeeded' && options.allowPartial !== true) { throw error('partial_confirmation_required'); }
        if (receipt) { return receipt; }
        if (busy) { throw error('busy'); } busy = true;
        try {
          check(options.signal);
          // Retry retains the stage/candidate. A lost acceptance response is resolved by its durable receipt.
          if (!stage) {
            var next = await deps.upload('/api/ocr/imports', original, { language: result.language }, options.signal);
            var digest = await deps.hash(original); if (digest !== next.inputSha256) { throw error('input_mismatch'); } stage = next;
          }
          check(options.signal);
          var base = '/api/ocr/imports/' + stage.id, state = await deps.request('GET', base);
          if (state.status === 'accepted') { receipt = state.receipt; return receipt; }
          if (!candidate) {
            var candidates = Object.values(state.attempts).filter(function (a) { return a.source === 'browser' && ['succeeded','needs_review'].includes(a.status); });
            candidate = candidates[candidates.length - 1] || null;
          }
          if (!candidate) {
            var saved = await deps.upload(base + '/browser', result.file, { inputSha256: stage.inputSha256, durationMs: result.durationMs || 0,
              blankPages: JSON.stringify(result.pages.filter(function (p) { return p.blank; }).map(function (p) { return p.page; })) }, options.signal);
            candidate = saved.attempts[saved.latest];
          }
          check(options.signal);
          if (!candidate || !['succeeded', 'needs_review'].includes(candidate.status)) { candidate = null; throw error('invalid_candidate'); }
          if (candidate.status === 'needs_review' && options.allowPartial !== true) { result.serverReview = candidate; throw error('server_review_required'); }
          receipt = await deps.request('POST', base + '/accept', { attempt: candidate.id, confirmed: true, reviewRequired: true }); return receipt;
        } finally { busy = false; }
      },
      cancel: async function () {
        if (busy) { throw error('busy'); }
        if (stage && !receipt) { await deps.request('POST', '/api/ocr/imports/' + stage.id + '/cancel', {}); }
        result = original = stage = candidate = receipt = null;
      },
    };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { create: create }; return; }
  root.PFScanOcr = { create: create };
  var host = document.getElementById('pf-scan'); if (!host) { return; }
  var PF = root.PF;
  PF.lang = host.dataset.lang || 'en';
  PF.url = function (path) { return host.dataset.app.replace(/\/$/, '') + path; };
  PF.token = function () { return host.dataset.requesttoken; };
  root.PFScanOcr.browser = function () { return create({
    recognize: async function (file, options) {
      await PF.modules.refresh();
      if (!PF.modules.enabled('browser_ocr')) { throw error('browser_disabled'); }
      if (!PF.browserOcr.support().supported) { throw error('browser_unsupported'); }
      if (PF.browserOcr.status(options.language).state !== 'ready') {
        await PF.browserOcr.check(options.language, function () { return PF.imports.createOcrProcessor().process(null, { operation: 'probe', language: options.language, signal: options.signal }); });
      }
      if (options.signal && options.signal.aborted) { throw new DOMException('Cancelled', 'AbortError'); }
      var start = performance.now();
      var output = await PF.imports.createOcrProcessor().process(file, options); output.durationMs = Math.round(performance.now() - start); return output;
    },
    hash: function (file) { return PF.imports.originalHash(file, root.crypto); },
    request: PF.api, upload: PF.imports.form,
  }); };
}(typeof window !== 'undefined' ? window : globalThis));
