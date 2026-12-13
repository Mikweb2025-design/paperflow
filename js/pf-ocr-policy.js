/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Pure OCR selection and result assessment. Shared by importer and isolated runner.
 */
(function (root) {
  'use strict';
  var P = {};
  P.needsOcr = function (page, force) { return !page.blank && (force || !page.text.trim() || page.hasImage); };
  P.assess = function (before, after, targets) {
    var warnings = [];
    if (before.length !== after.length) { warnings.push('page_count'); }
    before.forEach(function (page, i) {
      if (page.uncertainCoverage) { warnings.push('coverage_uncertain_' + (i + 1)); }
      var out = after[i] || {}, text = String(out.text || '').trim(), normal = text.toLowerCase();
      if (targets.includes(i + 1) && !text && !out.blank) { warnings.push('empty_page_' + (i + 1)); }
      if (Array.from(new Set(String(page.text || '').trim().toLowerCase().split(/\s+/))).some(function (token) { return token && !normal.includes(token); })) { warnings.push('text_changed_' + (i + 1)); }
    });
    return { status: warnings.length ? 'needs_review' : 'succeeded', warnings: warnings, autoAccept: !warnings.length };
  };
  P.choices = function (cap, pdf, count, bytes) {
    return { server: !!cap.server[pdf ? 'pdf' : 'image'] && count <= cap.server.maxPages && bytes <= cap.server.maxBytes,
      browser: !!cap.browser.available && count <= cap.browser.maxPages && bytes <= cap.browser.maxBytes };
  };
  // No automatic fallback loop; a failed engine remains visible and the user chooses the next action.
  P.first = function (mode, available) {
    if (mode === 'browser') { return available.browser ? 'browser' : null; }
    if (mode === 'server') { return available.server ? 'server' : null; }
    return available.server ? 'server' : (available.browser ? 'browser' : null);
  };
  P.autoAccept = function (candidate, context) {
    return context.mode === 'auto' && context.attempts === 1 && candidate.source === 'server' && candidate.status === 'succeeded' && candidate.autoAccept === true;
  };
  P.diff = function (a, b) {
    var left = String(a).split(/(\s+)/), right = String(b).split(/(\s+)/);
    var ls = new Set(left), rs = new Set(right);
    return { left: left.map(function (s) { return { text: s, changed: !!s.trim() && !rs.has(s) }; }), right: right.map(function (s) { return { text: s, changed: !!s.trim() && !ls.has(s) }; }) };
  };
  root.PFOcrPolicy = P;
  if (typeof module !== 'undefined' && module.exports) { module.exports = P; }
}(typeof window !== 'undefined' ? window : globalThis));
