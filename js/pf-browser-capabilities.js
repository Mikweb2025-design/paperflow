/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Device checks are separate from server permission. A passed probe is not document-quality assurance.
 */
(function (root) {
  'use strict';
  function support(env) {
    var missing = [];
    if (!env.isSecureContext) { missing.push('secure_context'); }
    ['WebAssembly', 'Worker', 'File', 'Blob', 'AbortController', 'createImageBitmap'].forEach(function (key) { if (!env[key]) { missing.push(key); } });
    if (!env.crypto || !env.crypto.subtle || typeof env.crypto.randomUUID !== 'function') { missing.push('crypto'); }
    try { var canvas = env.document.createElement('canvas'); if (!canvas.getContext('2d') || typeof canvas.toBlob !== 'function') { missing.push('canvas'); } } catch (e) { missing.push('canvas'); }
    return { supported: missing.length === 0, missing: missing };
  }
  function create(env, clock) {
    var states = {}, running = {}; clock = clock || Date.now;
    return {
      support: function () { return support(env); },
      status: function (language) {
        if (!support(env).supported) { return { state: 'unsupported' }; }
        var state = states[language];
        if (state && state.state === 'ready' && clock() - state.checkedAt > 600000) { delete states[language]; state = null; }
        return state || { state: 'unchecked' };
      },
      check: function (language, run) {
        if (!['deu+eng', 'deu', 'eng'].includes(language)) { return Promise.reject(new Error('language')); }
        if (!support(env).supported) { return Promise.reject(new Error('browser_unsupported')); }
        if (running[language]) { return running[language]; }
        states[language] = { state: 'checking' };
        running[language] = Promise.resolve().then(run).then(function (result) {
          if (!result || result.verified !== true) { throw new Error('probe_failed'); }
          states[language] = { state: 'ready', checkedAt: clock() }; return states[language];
        }).catch(function (error) { states[language] = { state: 'failed' }; throw error; }).finally(function () { delete running[language]; });
        return running[language];
      },
    };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { support: support, create: create }; return; }
  var B = root.PF.browserOcr = create(root);
  B.ensure = function (language, retry) {
    if (!root.PF.modules.enabled('browser_ocr')) { return Promise.reject(new Error('browser_disabled')); }
    if (!retry && B.status(language).state === 'ready') { return Promise.resolve(B.status(language)); }
    return B.check(language, function () { return root.PF.imports.createOcrProcessor().process(null, { operation: 'probe', language: language, signal: new AbortController().signal }); });
  };
}(typeof window !== 'undefined' ? window : globalThis));
