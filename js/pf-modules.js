/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Registry of trusted bundled client contributions. Metadata never executes code.
 */
(function (root) {
  'use strict';
  function createRegistry() {
    var definitions = Object.create(null), descriptors = Object.create(null);
    var registry = {
      register: function (id, contribution) {
        if (!/^[a-z][a-z0-9_]{0,39}$/.test(id) || definitions[id]) { throw new Error('invalid_module_registration'); }
        definitions[id] = contribution;
      },
      configure: function (list) {
        descriptors = Object.create(null);
        (list || []).forEach(function (item) { if (/^[a-z][a-z0-9_]{0,39}$/.test(item.id)) { descriptors[item.id] = item; } });
      },
      all: function () { return Object.keys(descriptors).map(function (id) { return descriptors[id]; }); },
      get: function (id) { return descriptors[id] || null; },
      enabled: function (id) { return !!(descriptors[id] && descriptors[id].enabled && definitions[id]); },
      navigation: function () { return registry.all().filter(function (d) { return registry.enabled(d.id) && typeof definitions[d.id].mount === 'function'; }); },
      mount: function (id, host, context) {
        if (!registry.enabled(id) || typeof definitions[id].mount !== 'function') { return false; }
        definitions[id].mount(host, context); return true;
      },
      processor: function (id) {
        if (!registry.enabled(id) || typeof definitions[id].createProcessor !== 'function') { throw new Error('module_unavailable'); }
        return definitions[id].createProcessor();
      },
    };
    return registry;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { createRegistry: createRegistry }; return; }
  var PF = root.PF, h = PF.h, tr = function (k, p) { return PF.t(k, p); };
  var M = PF.modules = createRegistry();
  M.refresh = function () { return PF.api('GET', '/api/modules').then(function (r) { M.configure(r.modules); return r.modules; }); };
  PF.ocrModeLabel = function (mode) {
    return tr('ocr_choice_' + (['none', 'browser', 'server'].includes(mode) ? mode : 'none'));
  };
  M.scanning = function (host, context) {
    var d = M.get('browser_ocr'), B = PF.browserOcr;
    var settings = context.S.data.settings || {};
    if (!d) { return; }
    var language = settings.ocrBrowserLanguage || 'deu+eng';
    var browserAvailable = M.enabled('browser_ocr');
    var mode = h('b', { text: PF.ocrModeLabel(settings.ocrImportMode) });
    var server = h('div', { class: 'pf-server-ocr-status', role: 'status', text: tr('ocr_checking') });
    var status = h('div', { class: 'pf-browser-status', role: 'status' });
    var check = h('button', { type: 'button', class: 'pf-btn', disabled: true, text: tr('browser_check'), onclick: async function () {
      var pending = B.ensure(language, true); paint();
      try { await pending; } catch (e) { /* The device check retains the error. */ }
      if (card.isConnected) { paint(); }
    } });
    var card = h('section', { class: 'pf-card pf-sc-card pf-browser-card' },
      h('h3', null, PF.icon('scan', 18), ' ', tr('ocr_settings_title')),
      h('p', { class: 'pf-muted', text: tr('ocr_settings_intro') }),
      h('p', { class: 'pf-ocr-mode-summary' }, tr('ocr_choice_title'), ' · ', mode), server, status, check);
    function paint() {
      var state = B.status(language).state;
      var ready = browserAvailable && state === 'ready', failed = browserAvailable && ['failed', 'unsupported'].includes(state);
      status.className = 'pf-browser-status ' + (ready || failed ? 'pf-vc-verdict ' + (ready ? 'ok' : 'bad') : 'pf-note');
      status.replaceChildren(PF.icon(ready ? 'check' : failed ? 'alert' : 'info', 18),
        h('b', { text: tr(browserAvailable ? 'browser_check_' + state : 'module_admin_blocked') }));
      check.disabled = !browserAvailable || state === 'unsupported' || state === 'checking';
    }
    function renderServer(cap) {
      var label = cap.pdf ? 'ocr_server_on' : cap.image ? 'ocr_server_images_only' : 'ocr_server_off';
      server.replaceChildren(h('div', { class: 'pf-sc-status ' + (cap.pdf ? 'on' : 'off') },
        h('i', { 'aria-hidden': 'true' }), h('b', { text: tr(label) })));
      var hints = [];
      if (cap.reason === 'admin_disabled') {
        hints.push(tr('ocr_server_admin_off'));
      } else {
        var tools = (cap.missingTools || []).map(function (tool) {
          return tool === 'ocrmypdf_or_qpdf' ? tr('ocr_server_pdf_tool') : tool;
        });
        if (tools.length) { hints.push(tr('ocr_server_missing', { tools: tools.join(', ') })); }
        if (cap.languageDataMissing) { hints.push(tr('ocr_server_language_missing')); }
      }
      if (hints.length) {
        server.appendChild(h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: hints.join(' ') })));
      }
    }
    host.appendChild(card);
    PF.api('GET', '/api/ocr/capabilities?flow=direct').then(function (cap) {
      mode.textContent = PF.ocrModeLabel(cap.importMode || settings.ocrImportMode);
      if (cap.browser) {
        language = cap.browser.language || language;
        browserAvailable = cap.browser.available;
      }
      renderServer(cap.server);
    }).catch(function () {
      server.textContent = tr('ocr_cap_failed');
    }).finally(paint);
  };
}(typeof window !== 'undefined' ? window : globalThis));
