/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Optional, sequential preprocessing. No OCR assets load on ordinary app startup.
 */
(function (root) {
  'use strict';
  var I = {};
  I.canProcess = function (file) { return /\.(pdf|jpe?g|png)$/i.test(file.name); };
  I.originalHash = async function (file, crypto) {
    // Server-only import does not require the browser's OCR/WebCrypto prerequisites.
    if (!crypto || !crypto.subtle) { return null; }
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  };
  I.acceptMessage = function (event, origin, source, id) {
    return event.origin === origin && event.source === source && !!event.data && event.data.channel === 'paperflow-ocr' && event.data.id === id;
  };
  // An in-flight PUT finishes before cancellation returns; confirmed uploads stay in the inbox.
  I.run = async function (files, options) {
    var uploaded = [], skipped = [], signal = options.signal;
    for (var i = 0; i < files.length && !signal.aborted; i++) {
      var file = files[i], finished = false, prepared = null, reviewed = false, phase = 'processing';
      while (!finished && !signal.aborted) {
        try {
          options.status(file, 'preparing', i, files.length);
          if (options.expand && /\.pdf$/i.test(file.name)) {
            var parts = await options.expand(file);
            if (signal.aborted) { break; }
            var batch = await I.run(parts, Object.assign({}, options, { expand: null }));
            uploaded.push.apply(uploaded, batch.uploaded); skipped.push.apply(skipped, batch.skipped); finished = true; continue;
          }
          phase = 'processing';
          var result = prepared || (options.ocr && I.canProcess(file) ? await options.process(file) : { file: file, ocrApplied: false });
          prepared = result;
          if (signal.aborted) { break; }
          if (result.skip) { skipped.push(file.name); break; }
          if (!reviewed && result.ocrApplied && !await options.review(file, result)) { skipped.push(file.name); break; }
          if (signal.aborted) { break; }
          reviewed = true; phase = 'uploading';
          options.status(file, result.warnings && result.warnings.includes('has_text') ? 'existing' : 'uploading', i, files.length);
          uploaded.push(await options.upload(result.file, result)); finished = true;
          options.status(file, 'uploaded', i, files.length);
        } catch (error) {
          if (signal.aborted || error.name === 'AbortError') { break; }
          var action = await options.error(file, error, { phase: phase, staged: prepared && prepared.staged });
          if (signal.aborted) { break; }
          if (action === 'original') {
            // Failure to upload the original also returns to the explicit error choices.
            try { uploaded.push(await options.upload(file)); finished = true; options.status(file, 'uploaded', i, files.length); }
            catch (uploadError) { if (!signal.aborted) { action = await options.error(file, uploadError); } }
          }
          if (action === 'skip') { skipped.push(file.name); finished = true; }
        }
      }
    }
    return { uploaded: uploaded, skipped: skipped, cancelled: signal.aborted };
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = I; return; }
  var PF = root.PF, h = PF.h, tr = function (k, p) { return PF.t(k, p); }, busy = false;
  PF.imports = I;
  I.createOcrProcessor = function () {
    return { canProcess: I.canProcess, process: function (file, options) {
      return new Promise(function (resolve, reject) {
        var id = crypto.randomUUID(), frame = h('iframe', { class: 'pf-ocr-runner', title: tr('module_browser_ocr'), src: PF.url('/ocr') + '?embedded=1' });
        var timer, settled = false, signal = options.signal;
        function done(error, result) {
          if (settled) { return; } settled = true;
          clearTimeout(timer); root.removeEventListener('message', receive);
          signal.removeEventListener('abort', cancel); frame.remove();
          error ? reject(error) : resolve(result);
        }
        function timeout() { clearTimeout(timer); timer = setTimeout(function () { done(new Error('runner_timeout')); }, 120000); }
        function cancel() { done(new DOMException('Cancelled', 'AbortError')); }
        function receive(event) {
          if (!I.acceptMessage(event, location.origin, frame.contentWindow, id)) { return; }
          var data = event.data;
          if (data.type === 'progress') { timeout(); if (options.onProgress) { options.onProgress(data.progress); } }
          if (data.type === 'error') { var error = new Error(data.code); error.code = data.code; done(error); }
          if (data.type === 'result') {
            var result = data.result;
            if (options.operation === 'probe') { if (!result || result.verified !== true) { done(new Error('probe_failed')); return; } done(null, result); return; }
            if (options.operation === 'pdf-evidence') {
              if (!result || !Array.isArray(result.pages) || !result.pages.length || result.pages.length > options.limits.maxPages) { done(new Error('invalid_result')); return; }
              done(null, result); return;
            }
            if (options.operation === 'stack-analyze') {
              if (!result || !Array.isArray(result.pages) || !result.pages.length || result.pages.length > 30) { done(new Error('invalid_result')); return; }
              done(null, result); return;
            }
            if (options.operation === 'stack-cut') {
              if (!result || !Array.isArray(result.files) || !result.files.length || result.files.length > 30 || result.files.some(function (f) { return !(f instanceof File) || f.size > 10 * 1024 * 1024; })) { done(new Error('invalid_result')); return; }
              done(null, result); return;
            }
            if (!result || !(result.file instanceof File) || result.file.size > (options.limits ? options.limits.maxBytes : 50 * 1024 * 1024) || typeof result.text !== 'string' || typeof result.ocrApplied !== 'boolean') { done(new Error('invalid_result')); return; }
            done(null, result);
          }
        }
        root.addEventListener('message', receive); signal.addEventListener('abort', cancel, { once: true });
        frame.addEventListener('load', function () { if (!settled) { frame.contentWindow.postMessage({ channel: 'paperflow-ocr', id: id, type: 'process', file: file, language: options.language, limits: options.limits, operation: options.operation, choices: options.choices, force: options.force === true, inspect: options.inspect === true }, location.origin); } });
        if (signal.aborted) { cancel(); return; }
        timeout(); document.body.appendChild(frame);
      });
    } };
  };
  I.form = async function (path, file, values, signal) {
    var body = new FormData(); body.append('file', file);
    Object.keys(values || {}).forEach(function (key) { body.append(key, values[key]); });
    var response = await fetch(PF.url(path), { method: 'POST', credentials: 'same-origin', headers: { requesttoken: PF.token(), 'OCS-APIRequest': 'true' }, body: body, signal: signal });
    var data = await response.json(); if (!response.ok) { throw new Error(data.error || ('HTTP ' + response.status)); } return data;
  };
  // Ordinary uploads start on file selection. The configured engine runs once per file.
  I.direct = async function (files, options) {
    if (busy) { PF.toast(tr('import_busy')); return { uploaded: [], fallback: [], review: [] }; }
    busy = true;
    var uploaded = [], fallback = [], review = [];
    var controller = new AbortController();
    try {
      options.status(tr('import_uploading'));
      var cap = null;
      if (files.some(I.canProcess)) {
        try { cap = await PF.api('GET', '/api/ocr/capabilities?flow=direct'); }
        catch (error) { /* The original upload remains available if OCR setup cannot be reached. */ }
      }
      var mode = cap ? cap.importMode : options.ocrImportMode;
      var language = cap && cap.browser.language || 'deu+eng';
      var limits = cap ? cap.browser : options.uploadLimits;

      for (var file of files) {
        var path = null, accepting = false;
        try {
          if (limits && file.size > limits.maxBytes) {
            options.error(file, new Error('upload_size_limit'), limits);
            continue;
          }
          var eligible = mode !== 'none' && I.canProcess(file);
          var pdf = /\.pdf$/i.test(file.name);
          var available = eligible && cap && root.PFOcrPolicy.choices(cap, pdf, 1, file.size)[mode];
          if (mode === 'browser' && !PF.browserOcr.support().supported) { available = false; }

          if (available) {
            options.status(tr('ocr_running_' + mode));
            try {
              var session = await I.form('/api/ocr/imports', file, { flow: 'direct' }, controller.signal);
              path = '/api/ocr/imports/' + session.id;
              if (session.directMode !== mode || !root.PFOcrPolicy.choices(cap, pdf, session.before.pages, file.size)[mode]) {
                throw new Error('ocr_unavailable');
              }
              var candidate;
              if (mode === 'browser') {
                var hash = await I.originalHash(file, root.crypto);
                if (hash !== session.inputSha256) { throw new Error('input_mismatch'); }
                await PF.modules.refresh();
                await PF.browserOcr.ensure(session.language || language);
                var began = performance.now();
                var result = await PF.modules.processor('browser_ocr').process(file, {
                  language: session.language || language, limits: limits, force: true, signal: controller.signal,
                });
                if (!result.ocrApplied) { throw new Error('ocr_no_engine'); }
                var stored = await I.form(path + '/browser', result.file, {
                  inputSha256: hash,
                  durationMs: Math.round(performance.now() - began),
                  blankPages: JSON.stringify(result.pages.filter(function (page) { return page.blank; }).map(function (page) { return page.page; })),
                }, controller.signal);
                candidate = stored.attempts[stored.latest];
              } else {
                var queued = await PF.api('POST', path + '/server', { force: true });
                var until = Date.now() + 15 * 60 * 1000;
                do {
                  var state = await PF.api('GET', path);
                  candidate = state.attempts[queued.latest];
                  if (!candidate || !['queued', 'running'].includes(candidate.status)) { break; }
                  if (Date.now() >= until) { throw new Error('server_wait_timeout'); }
                  await new Promise(function (resolve) { setTimeout(resolve, 1000); });
                } while (true);
              }
              if (!candidate || !['succeeded', 'needs_review'].includes(candidate.status)) {
                throw new Error('ocr_attempt_failed');
              }
              accepting = true;
              var body = { attempt: candidate.id, confirmed: false };
              var receipt;
              try { receipt = await PF.api('POST', path + '/accept', body); }
              catch (error) {
                var latest = await PF.api('GET', path);
                receipt = latest.status === 'accepted' ? latest.receipt : await PF.api('POST', path + '/accept', body);
              }
              uploaded.push(receipt.name);
              if (receipt.reviewRequired) { review.push(receipt.name); }
              continue;
            } catch (error) {
              // An uncertain commit can already own an inbox file. Never upload a second copy.
              if (accepting) { throw error; }
              if (path) { await PF.api('POST', path + '/cancel', {}).catch(function () {}); }
            }
          }
          options.status(tr('import_uploading'));
          var name = await PF.upload(options.davRoot, options.inbox, file);
          uploaded.push(name);
          if (eligible) { fallback.push(name); }
        } catch (error) { options.error(file, error); }
      }
      return { uploaded: uploaded, fallback: fallback, review: review };
    } finally { busy = false; options.status(''); }
  };
}(typeof window !== 'undefined' ? window : globalThis));
