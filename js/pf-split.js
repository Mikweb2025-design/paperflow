/* Paperflow - Stack Splitter UI (PFSplit): the scanned stack as pages fanning out into separate documents, with draggable / clickable / keyboard-operable cut lines.
 * Self-contained, no dependencies, no build step. Browser: window.PFSplit. Node: require() gives mount + the pure editing model (tests/frontend/mega-widgets.test.js).
 * Styles: css/pf-mega.css. Data shapes, events, translation keys: docs/dev/mega-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var SP = {};

  SP.STRINGS = {
    en: {
      sp_title: 'Split this stack', sp_hint: 'Click between two pages to cut. Drag a cut to move it, click it to remove it.', sp_hint_kb: 'Keyboard: arrows move between gaps or move a selected cut, Enter adds a cut, Delete removes it.',
      sp_strip: 'Pages of the scanned stack', sp_page: 'Page {n}', sp_page_n: '{n} pages', sp_page_1: '1 page', sp_pages_range: 'Pages {a} to {b}', sp_pages_one: 'Page {a}',
      sp_summary: '{docs} documents · {unsure} uncertain', sp_summary_ok: '{docs} documents', sp_summary_1: '1 document', sp_summary_1u: '1 document · 1 uncertain', sp_summary_u: '{docs} documents · 1 uncertain', sp_dropped_n: '{n} blank pages dropped', sp_dropped_1: '1 blank page dropped',
      sp_doc: 'Document {n}', sp_dropped: 'dropped', sp_blank_sep: 'Blank separator page', sp_conf_high: 'Confident', sp_conf_low: 'Uncertain', sp_conf_pct: '{p}%',
      sp_cut_add: 'Add a cut between page {a} and page {b}', sp_cut_value: 'Cut between page {a} and page {b}, {conf}. {reasons} Arrow keys move it, Delete removes it.', sp_cut_hint: 'Drag to move · click to remove',
      sp_starts_because: 'Starts here because', sp_manual_cut: 'You added this cut',
      sp_reason_letterhead: 'new letterhead', sp_reason_blank_page: 'blank separator', sp_reason_blank: 'blank separator', sp_reason_barcode: 'separator code', sp_reason_date_change: 'different date', sp_reason_sender_change: 'different sender',
      sp_reason_page_one: 'page 1 of a document', sp_reason_invoice_no: 'new invoice number', sp_reason_layout: 'layout change', sp_reason_manual: 'added by you', sp_reason_size: 'page size change',
      sp_added: 'Cut added between page {a} and page {b}. {docs} documents.', sp_removed: 'Cut removed. {docs} documents.', sp_moved: 'Cut moved between page {a} and page {b}.', sp_blocked: 'The cut cannot go further.',
      sp_undo: 'Undo', sp_reset: 'Back to detected', sp_cancel: 'Cancel', sp_confirm: 'Split into {n} documents', sp_confirm_1: 'Keep as 1 document', sp_confirm_none: 'Nothing to split',
      sp_legend_sure: 'Confident cut', sp_legend_unsure: 'Uncertain cut'
    },
    de: {
      sp_title: 'Stapel teilen', sp_hint: 'Klicke zwischen zwei Seiten, um zu schneiden. Ziehe einen Schnitt zum Verschieben, klicke ihn zum Entfernen.', sp_hint_kb: 'Tastatur: Pfeiltasten wechseln zwischen Lücken oder verschieben einen gewählten Schnitt, Enter setzt einen Schnitt, Entf entfernt ihn.',
      sp_strip: 'Seiten des gescannten Stapels', sp_page: 'Seite {n}', sp_page_n: '{n} Seiten', sp_page_1: '1 Seite', sp_pages_range: 'Seiten {a} bis {b}', sp_pages_one: 'Seite {a}',
      sp_summary: '{docs} Dokumente · {unsure} unsicher', sp_summary_ok: '{docs} Dokumente', sp_summary_1: '1 Dokument', sp_summary_1u: '1 Dokument · 1 unsicher', sp_summary_u: '{docs} Dokumente · 1 unsicher', sp_dropped_n: '{n} Leerseiten entfernt', sp_dropped_1: '1 Leerseite entfernt',
      sp_doc: 'Dokument {n}', sp_dropped: 'entfernt', sp_blank_sep: 'Leere Trennseite', sp_conf_high: 'Sicher', sp_conf_low: 'Unsicher', sp_conf_pct: '{p} %',
      sp_cut_add: 'Schnitt zwischen Seite {a} und Seite {b} setzen', sp_cut_value: 'Schnitt zwischen Seite {a} und Seite {b}, {conf}. {reasons} Pfeiltasten verschieben ihn, Entf entfernt ihn.', sp_cut_hint: 'Ziehen zum Verschieben · klicken zum Entfernen',
      sp_starts_because: 'Beginnt hier wegen', sp_manual_cut: 'Diesen Schnitt hast du gesetzt',
      sp_reason_letterhead: 'neuer Briefkopf', sp_reason_blank_page: 'leere Trennseite', sp_reason_blank: 'leere Trennseite', sp_reason_barcode: 'Trenncode', sp_reason_date_change: 'anderes Datum', sp_reason_sender_change: 'anderer Absender',
      sp_reason_page_one: 'Seite 1 eines Dokuments', sp_reason_invoice_no: 'neue Rechnungsnummer', sp_reason_layout: 'anderes Layout', sp_reason_manual: 'von dir gesetzt', sp_reason_size: 'anderes Seitenformat',
      sp_added: 'Schnitt zwischen Seite {a} und Seite {b} gesetzt. {docs} Dokumente.', sp_removed: 'Schnitt entfernt. {docs} Dokumente.', sp_moved: 'Schnitt verschoben, jetzt zwischen Seite {a} und Seite {b}.', sp_blocked: 'Der Schnitt kann nicht weiter.',
      sp_undo: 'Rückgängig', sp_reset: 'Zurück zur Erkennung', sp_cancel: 'Abbrechen', sp_confirm: 'In {n} Dokumente teilen', sp_confirm_1: 'Als 1 Dokument behalten', sp_confirm_none: 'Nichts zu teilen',
      sp_legend_sure: 'Sicherer Schnitt', sp_legend_unsure: 'Unsicherer Schnitt'
    },
    it: {
      sp_title: 'Dividi questo plico', sp_hint: 'Clicca tra due pagine per tagliare. Trascina un taglio per spostarlo, cliccalo per rimuoverlo.', sp_hint_kb: 'Tastiera: le frecce passano da uno spazio all’altro o spostano un taglio selezionato, Invio aggiunge un taglio, Canc lo rimuove.',
      sp_strip: 'Pagine del plico scansionato', sp_page: 'Pagina {n}', sp_page_n: '{n} pagine', sp_page_1: '1 pagina', sp_pages_range: 'Pagine da {a} a {b}', sp_pages_one: 'Pagina {a}',
      sp_summary: '{docs} documenti · {unsure} incerti', sp_summary_ok: '{docs} documenti', sp_summary_1: '1 documento', sp_summary_1u: '1 documento · 1 incerto', sp_summary_u: '{docs} documenti · 1 incerto', sp_dropped_n: '{n} pagine bianche scartate', sp_dropped_1: '1 pagina bianca scartata',
      sp_doc: 'Documento {n}', sp_dropped: 'scartata', sp_blank_sep: 'Pagina bianca di separazione', sp_conf_high: 'Sicuro', sp_conf_low: 'Incerto', sp_conf_pct: '{p}%',
      sp_cut_add: 'Aggiungi un taglio tra la pagina {a} e la pagina {b}', sp_cut_value: 'Taglio tra la pagina {a} e la pagina {b}, {conf}. {reasons} Le frecce lo spostano, Canc lo rimuove.', sp_cut_hint: 'Trascina per spostare · clicca per rimuovere',
      sp_starts_because: 'Inizia qui perché', sp_manual_cut: 'Hai aggiunto tu questo taglio',
      sp_reason_letterhead: 'nuova intestazione', sp_reason_blank_page: 'pagina bianca', sp_reason_blank: 'pagina bianca', sp_reason_barcode: 'codice separatore', sp_reason_date_change: 'data diversa', sp_reason_sender_change: 'mittente diverso',
      sp_reason_page_one: 'pagina 1 di un documento', sp_reason_invoice_no: 'nuovo numero fattura', sp_reason_layout: 'layout diverso', sp_reason_manual: 'aggiunto da te', sp_reason_size: 'formato pagina diverso',
      sp_added: 'Taglio aggiunto tra la pagina {a} e la pagina {b}. {docs} documenti.', sp_removed: 'Taglio rimosso. {docs} documenti.', sp_moved: 'Taglio spostato tra la pagina {a} e la pagina {b}.', sp_blocked: 'Il taglio non può andare oltre.',
      sp_undo: 'Annulla', sp_reset: 'Torna al rilevato', sp_cancel: 'Annulla', sp_confirm: 'Dividi in {n} documenti', sp_confirm_1: 'Tieni come 1 documento', sp_confirm_none: 'Niente da dividere',
      sp_legend_sure: 'Taglio sicuro', sp_legend_unsure: 'Taglio incerto'
    }
  };
  function fill(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  SP.mkL = function (ext, lang) {
    return function (k, p) {
      var v = typeof ext === 'function' ? ext(k, p) : null;
      if (v == null || v === k) { v = fill((SP.STRINGS[lang] && SP.STRINGS[lang][k]) || SP.STRINGS.en[k] || k, p); }
      return v;
    };
  };
  SP.humanize = function (s) { s = String(s || '').replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

  /* ------------------------------------------------------------------ pure editing model
   * Positions are 0-based places in the page list. A cut at position c sits between page c-1 and page c (1 <= c <= n-1).
   * model: {n, ids[], blank{pos:true}, cuts[] sorted, meta{pos:{confidence, reasons[], manual?}}, threshold} - never mutated, every edit returns a new model (or null when invalid). */
  SP.THRESHOLD = 0.75;
  function sortNum(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function cloneMeta(m) { var o = {}; Object.keys(m).forEach(function (k) { o[k] = m[k]; }); return o; }
  function normConf(c) { c = +c; if (!isFinite(c)) { return 1; } return c > 1 ? Math.min(1, c / 100) : Math.max(0, c); }
  SP.build = function (data, threshold) {
    data = data || {};
    var docs = data.documents || [], seps = data.separators || [], pages = data.pages;
    var ids = pages && pages.length ? pages.map(function (p) { return p.index; }) : null;
    if (!ids) {
      var all = []; docs.forEach(function (d) { all.push(d.from, d.to); }); seps.forEach(function (s) { all.push(s); });
      if (!all.length) { ids = []; } else { var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); ids = []; for (var i = lo; i <= hi; i++) { ids.push(i); } }
    }
    var pos = {}; ids.forEach(function (id, p) { pos[id] = p; });
    var n = ids.length, blank = {}, cuts = {}, meta = {};
    seps.forEach(function (s) { if (pos[s] != null) { blank[pos[s]] = true; } });
    docs.forEach(function (d) {
      var s = pos[d.from]; if (s == null || s <= 0) { return; }
      cuts[s] = true; meta[s] = { confidence: normConf(d.confidence), reasons: (d.reasons || []).slice() };
    });
    Object.keys(blank).forEach(function (k) {
      var s = +k, after = meta[s + 1];
      if (s > 0 && !cuts[s]) { cuts[s] = true; meta[s] = { confidence: after ? after.confidence : 1, reasons: ['blank'].concat(after ? after.reasons.filter(function (r) { return r !== 'blank' && r !== 'blank_page'; }) : []) }; }
      if (s + 1 < n && !cuts[s + 1]) { cuts[s + 1] = true; meta[s + 1] = { confidence: 1, reasons: ['blank'] }; }
    });
    return { n: n, ids: ids, blank: blank, cuts: sortNum(Object.keys(cuts).map(Number)), meta: meta, threshold: threshold == null ? SP.THRESHOLD : threshold };
  };
  function withCuts(m, cuts, meta) { return { n: m.n, ids: m.ids, blank: m.blank, cuts: sortNum(cuts), meta: meta, threshold: m.threshold }; }
  SP.hasCut = function (m, c) { return m.cuts.indexOf(c) >= 0; };
  SP.canAdd = function (m, c) { return c >= 1 && c <= m.n - 1 && !SP.hasCut(m, c); };
  SP.addCut = function (m, c) {
    if (!SP.canAdd(m, c)) { return null; }
    var meta = cloneMeta(m.meta); meta[c] = { confidence: 1, reasons: ['manual'], manual: true };
    return withCuts(m, m.cuts.concat([c]), meta);
  };
  SP.removeCut = function (m, c) {
    if (!SP.hasCut(m, c)) { return null; }
    var meta = cloneMeta(m.meta); delete meta[c];
    return withCuts(m, m.cuts.filter(function (x) { return x !== c; }), meta);
  };
  /* range a cut may move inside: it cannot reach its neighbours or the ends */
  SP.moveRange = function (m, c) {
    var i = m.cuts.indexOf(c); if (i < 0) { return null; }
    return { min: i === 0 ? 1 : m.cuts[i - 1] + 1, max: i === m.cuts.length - 1 ? m.n - 1 : m.cuts[i + 1] - 1 };
  };
  SP.canMove = function (m, c, to) { var r = SP.moveRange(m, c); return !!r && to !== c && to >= r.min && to <= r.max; };
  SP.clampMove = function (m, c, to) { var r = SP.moveRange(m, c); if (!r) { return c; } return Math.max(r.min, Math.min(r.max, to)); };
  SP.moveCut = function (m, c, to) {
    if (!SP.canMove(m, c, to)) { return null; }
    var meta = cloneMeta(m.meta); delete meta[c]; meta[to] = { confidence: 1, reasons: ['manual'], manual: true };
    return withCuts(m, m.cuts.map(function (x) { return x === c ? to : x; }), meta);
  };
  /* runs of pages between cuts: [{from, to (positions), n, blank (every page blank), start (cut position or 0)}] */
  SP.groups = function (m) {
    var out = [], bounds = [0].concat(m.cuts, [m.n]);
    for (var i = 0; i < bounds.length - 1; i++) {
      var a = bounds[i], b = bounds[i + 1] - 1; if (b < a) { continue; }
      var allBlank = true; for (var p = a; p <= b; p++) { if (!m.blank[p]) { allBlank = false; break; } }
      out.push({ from: a, to: b, n: b - a + 1, blank: allBlank, start: a });
    }
    return out;
  };
  /* the real documents: a group trimmed of blank pages at both ends; fully blank groups vanish */
  SP.docs = function (m) {
    var out = [];
    SP.groups(m).forEach(function (g) {
      if (g.blank) { return; }
      var a = g.from, b = g.to; while (m.blank[a]) { a++; } while (m.blank[b]) { b--; }
      out.push({ from: a, to: b, n: b - a + 1, start: g.from, meta: m.meta[g.from] || (m.meta[a] ? m.meta[a] : null) });
    });
    return out;
  };
  SP.parts = function (m) { return SP.docs(m).map(function (d) { return { from: m.ids[d.from], to: m.ids[d.to] }; }); };
  SP.dropped = function (m) {
    var d = {}, docs = SP.docs(m), keep = {};
    docs.forEach(function (x) { for (var p = x.from; p <= x.to; p++) { keep[p] = true; } });
    for (var p = 0; p < m.n; p++) { if (m.blank[p] && !keep[p]) { d[p] = true; } }
    return d;
  };
  SP.isUncertain = function (m, meta) { return !!meta && !meta.manual && meta.confidence < m.threshold; };
  SP.summary = function (m) {
    var docs = SP.docs(m), unsure = 0;
    docs.forEach(function (d, i) { var mt = d.meta; if (i > 0 && SP.isUncertain(m, mt)) { unsure++; } else if (i === 0 && d.start > 0 && SP.isUncertain(m, mt)) { unsure++; } });
    return { documents: docs.length, uncertain: unsure, dropped: Object.keys(SP.dropped(m)).length, pages: m.n };
  };
  SP.gapDistance = function (a, b) { var dx = a.x - b.x, dy = (a.y - b.y) * 2.2; return Math.sqrt(dx * dx + dy * dy); };
  /* nearest gap to a pointer among [{pos, x, y}] */
  SP.nearestGap = function (gaps, x, y) {
    var best = null, bd = Infinity;
    gaps.forEach(function (g) { var d = SP.gapDistance(g, { x: x, y: y }); if (d < bd) { bd = d; best = g; } });
    return best ? best.pos : null;
  };
  SP.confText = function (c) { return Math.round(normConf(c) * 100); };

  /* ------------------------------------------------------------------ DOM helpers */
  function svgEl(tag, attrs) {
    var e = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) { e.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { if (arguments[i]) { e.appendChild(arguments[i]); } }
    return e;
  }
  function el(tag, attrs) {
    var e = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { e.className = v; } else if (k === 'text') { e.textContent = v; }
        else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (s) { if (s.indexOf('-') >= 0) { e.style.setProperty(s, v[s]); } else { e.style[s] = v[s]; } }); }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { e.addEventListener(k.slice(2), v); }
        else { e.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { app(e, arguments[i]); }
    return e;
  }
  function app(p, c) {
    if (c == null || c === false) { return p; }
    if (Array.isArray(c)) { c.forEach(function (x) { app(p, x); }); return p; }
    p.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    return p;
  }
  var ICONS = { scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12', plus: 'M12 5v14M5 12h14', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4', reset: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', check: 'M5 12l5 5 9-11', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', file: 'M14 3H6v18h12V7zM14 3v4h4', close: 'M6 6l12 12M18 6L6 18' };
  function icon(name, size) { var s = svgEl('svg', { viewBox: '0 0 24 24', width: size || 16, height: size || 16, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }); s.appendChild(svgEl('path', { d: ICONS[name] })); return s; }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  var GROUP_HUES = [252, 190, 330, 38, 152, 275, 12, 215];
  SP.groupHue = function (i) { return GROUP_HUES[i % GROUP_HUES.length]; };

  /* ------------------------------------------------------------------ mount */
  SP.mount = function (host, opts) {
    opts = opts || {};
    var lang = opts.lang || 'en', L = SP.mkL(opts.t, lang);
    var data = null, model = null, detected = null, history = [], cursor = 1, drag = null, destroyed = false, timers = [], popGap = null;
    var root_ = el('section', { 'class': 'pf-mega pf-mega-split', 'aria-label': L('sp_title') });
    if (opts.theme) { root_.setAttribute('data-theme', opts.theme); }

    var sumMain = el('div', { 'class': 'pf-mega-sp-sum' }), sumSub = el('div', { 'class': 'pf-mega-sp-sub' });
    var legend = el('div', { 'class': 'pf-mega-sp-legend', 'aria-hidden': 'true' }, el('span', null, el('i', { 'class': 'pf-mega-lg-line' }), L('sp_legend_sure')), el('span', null, el('i', { 'class': 'pf-mega-lg-line is-dash' }), L('sp_legend_unsure')));
    var head = el('div', { 'class': 'pf-mega-sp-head' }, el('div', { 'class': 'pf-mega-sp-sums' }, sumMain, sumSub), legend);
    var hint = el('p', { 'class': 'pf-mega-sp-hint' }, el('span', { text: L('sp_hint') }), el('span', { 'class': 'pf-mega-sp-kb', text: ' ' + L('sp_hint_kb') }));
    var strip = el('div', { 'class': 'pf-mega-sp-strip', role: 'group', 'aria-label': L('sp_strip') });
    var docsBox = el('div', { 'class': 'pf-mega-sp-docs' });
    var live = el('div', { 'class': 'pf-mega-sr', role: 'status', 'aria-live': 'polite' });
    var undoBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-quiet', onclick: function () { undo(); } }, icon('undo', 15), el('span', { text: L('sp_undo') }));
    var resetBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-quiet', onclick: function () { reset(); } }, icon('reset', 15), el('span', { text: L('sp_reset') }));
    var cancelBtn = el('button', { type: 'button', 'class': 'pf-mega-btn', onclick: function () { if (opts.onCancel) { opts.onCancel(); } } }, el('span', { text: L('sp_cancel') }));
    var confirmBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-primary pf-mega-btn-lg', onclick: function () { if (opts.onConfirm && model) { opts.onConfirm(SP.parts(model)); } } }, icon('check', 17), el('span', { 'class': 'pf-mega-confirm-t' }));
    var bar = el('div', { 'class': 'pf-mega-sp-bar' }, el('div', { 'class': 'pf-mega-sp-bar-l' }, undoBtn, resetBtn), el('div', { 'class': 'pf-mega-sp-bar-r' }, cancelBtn, confirmBtn));
    root_.appendChild(head); root_.appendChild(hint); root_.appendChild(strip); root_.appendChild(docsBox); root_.appendChild(bar); root_.appendChild(live);
    host.appendChild(root_);

    var pageEls = [], gapEls = [];
    function later(fn, ms) { var id = setTimeout(fn, ms); timers.push(id); return id; }
    function say(msg) { live.textContent = ''; later(function () { live.textContent = msg; }, 30); }
    function pageNo(pos) { return pos + 1; }

    /* ---- build once per data set ---- */
    function placeholder(pos) {
      var seed = (model.ids[pos] * 2654435761) >>> 0, rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      var ph = el('div', { 'class': 'pf-mega-ph', 'aria-hidden': 'true' }, el('i', { 'class': 'pf-mega-ph-head' }));
      if (model.blank[pos]) { return ph; }
      for (var i = 0; i < 7; i++) { ph.appendChild(el('i', { 'class': 'pf-mega-ph-l', style: { '--w': (38 + Math.floor(rnd() * 56)) + '%' } })); }
      return ph;
    }
    function buildThumb(pos, cls) {
      var wrap = el('div', { 'class': cls || 'pf-mega-thumb' }, placeholder(pos));
      if (opts.pageThumb && !model.blank[pos]) {
        var u = opts.pageThumb(model.ids[pos]);
        if (u) { var img = el('img', { src: u, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }); img.addEventListener('error', function () { img.remove(); }); img.addEventListener('load', function () { wrap.classList.add('has-img'); }); wrap.appendChild(img); }
      }
      return wrap;
    }
    function build() {
      strip.textContent = ''; pageEls = []; gapEls = [];
      for (var p = 0; p < model.n; p++) {
        if (p > 0) { var gp = buildGap(p); gapEls[p] = gp; strip.appendChild(gp); }
        var pg = el('div', { 'class': 'pf-mega-pg', 'data-pos': p, role: 'img', 'aria-label': L('sp_page', { n: pageNo(p) }) + (model.blank[p] ? ', ' + L('sp_blank_sep') : '') }, buildThumb(p), el('span', { 'class': 'pf-mega-pg-n', text: pageNo(p) }), el('span', { 'class': 'pf-mega-pg-tag' }), el('span', { 'class': 'pf-mega-pg-drop', text: L('sp_dropped') }));
        pageEls[p] = pg; strip.appendChild(pg);
      }
    }
    function buildGap(p) {
      var g = el('div', { 'class': 'pf-mega-gap', 'data-pos': p, tabindex: '-1' },
        el('i', { 'class': 'pf-mega-gap-line' }), el('span', { 'class': 'pf-mega-gap-plus' }, icon('plus', 14)), el('span', { 'class': 'pf-mega-gap-cut' }, icon('scissors', 15)), el('span', { 'class': 'pf-mega-gap-pct' }), el('div', { 'class': 'pf-mega-pop', role: 'tooltip' }));
      g.addEventListener('pointerdown', function (e) { onDown(e, p); });
      g.addEventListener('keydown', function (e) { onKey(e, p); });
      g.addEventListener('focus', function () { cursor = p; refreshTab(); if (SP.hasCut(model, p)) { showPop(p); } });
      g.addEventListener('blur', function () { hidePop(p); });
      g.addEventListener('mouseenter', function () { if (SP.hasCut(model, p)) { showPop(p); } });
      g.addEventListener('mouseleave', function () { if (doc.activeElement !== g) { hidePop(p); } });
      return g;
    }

    /* ---- paint (cheap: toggles classes, never rebuilds pages) ---- */
    function reasonsText(meta) { return (meta && meta.reasons || []).map(function (r) { var v = L('sp_reason_' + r); return v === 'sp_reason_' + r ? SP.humanize(r) : v; }); }
    function confLabel(meta) { return meta ? (meta.manual ? L('sp_reason_manual') : (SP.isUncertain(model, meta) ? L('sp_conf_low') : L('sp_conf_high')) + ' ' + L('sp_conf_pct', { p: SP.confText(meta.confidence) })) : ''; }
    function refreshTab() {
      gapEls.forEach(function (g, p) { if (g) { g.tabIndex = SP.hasCut(model, p) || p === cursor ? 0 : -1; } });
    }
    function paint(animateCuts) {
      var groups = SP.groups(model), dropped = SP.dropped(model), gi = -1, docIdx = -1, docsList = SP.docs(model);
      var firstOfGroup = {}; groups.forEach(function (g, i) { firstOfGroup[g.from] = i; });
      var hueFor = {}; docsList.forEach(function (d, i) { for (var p = d.from; p <= d.to; p++) { hueFor[p] = i; } });
      pageEls.forEach(function (pg, p) {
        var di = hueFor[p], isDrop = !!dropped[p];
        pg.style.setProperty('--g', 'hsl(' + SP.groupHue(di == null ? 0 : di) + ' 78% 58%)'); pg.style.setProperty('--gd', 'hsl(' + SP.groupHue(di == null ? 0 : di) + ' 66% 40%)');
        pg.classList.toggle('is-blank', !!model.blank[p]); pg.classList.toggle('is-dropped', isDrop);
        var start = docsList[di] && docsList[di].from === p;
        pg.classList.toggle('is-first', !!start);
        pg.querySelector('.pf-mega-pg-tag').textContent = start ? 'D' + (di + 1) : '';
        pg.dataset.doc = di == null ? '' : di;
      });
      gapEls.forEach(function (g, p) {
        if (!g) { return; }
        var meta = model.meta[p], cut = SP.hasCut(model, p), was = g.classList.contains('is-cut');
        g.style.setProperty('--g', pageEls[p - 1].style.getPropertyValue('--g'));
        g.classList.toggle('is-cut', cut); g.classList.toggle('is-unsure', cut && SP.isUncertain(model, meta)); g.classList.toggle('is-manual', cut && !!(meta && meta.manual));
        if (cut && !was && animateCuts) { g.classList.remove('is-new'); void g.offsetWidth; g.classList.add('is-new'); }
        var a = pageNo(p - 1), b = pageNo(p);
        if (cut) {
          var r = SP.moveRange(model, p);
          g.setAttribute('role', 'slider'); g.setAttribute('aria-orientation', 'horizontal'); g.setAttribute('aria-valuemin', r.min); g.setAttribute('aria-valuemax', r.max); g.setAttribute('aria-valuenow', p);
          g.setAttribute('aria-valuetext', L('sp_cut_value', { a: a, b: b, conf: confLabel(meta), reasons: reasonsText(meta).join(', ') + (reasonsText(meta).length ? '.' : '') }));
          g.removeAttribute('aria-label'); g.querySelector('.pf-mega-gap-pct').textContent = meta && !meta.manual ? SP.confText(meta.confidence) + '%' : '';
        } else {
          g.setAttribute('role', 'button'); ['aria-orientation', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].forEach(function (k) { g.removeAttribute(k); });
          g.setAttribute('aria-label', L('sp_cut_add', { a: a, b: b })); g.querySelector('.pf-mega-gap-pct').textContent = '';
        }
      });
      refreshTab(); markEol();
      paintDocs(docsList); paintSummary(); if (popGap != null) { showPop(popGap); }
    }
    function markEol() {
      gapEls.forEach(function (g, p) { if (g && pageEls[p]) { g.classList.toggle('is-eol', pageEls[p].offsetTop > g.offsetTop + 4); } });
    }
    function paintSummary() {
      var s = SP.summary(model), key = s.documents === 1 ? (s.uncertain ? 'sp_summary_1u' : 'sp_summary_1') : (s.uncertain === 1 ? 'sp_summary_u' : (s.uncertain ? 'sp_summary' : 'sp_summary_ok'));
      sumMain.textContent = L(key, { docs: s.documents, unsure: s.uncertain });
      sumMain.classList.toggle('has-unsure', s.uncertain > 0);
      sumSub.textContent = s.dropped ? (s.dropped === 1 ? L('sp_dropped_1') : L('sp_dropped_n', { n: s.dropped })) : (L('sp_page_n', { n: s.pages }).replace(/^1 pages$/, L('sp_page_1')));
      confirmBtn.querySelector('.pf-mega-confirm-t').textContent = s.documents === 0 ? L('sp_confirm_none') : (s.documents === 1 ? L('sp_confirm_1') : L('sp_confirm', { n: s.documents }));
      confirmBtn.disabled = s.documents === 0;
      undoBtn.disabled = !history.length; resetBtn.disabled = !detected || sameModel(model, detected);
    }
    function sameModel(a, b) { return a.cuts.join() === b.cuts.join(); }
    function paintDocs(list) {
      docsBox.textContent = '';
      list.forEach(function (d, i) {
        var meta = d.meta, unsure = i > 0 && SP.isUncertain(model, meta) || (i === 0 && d.start > 0 && SP.isUncertain(model, meta));
        var fan = el('div', { 'class': 'pf-mega-fan', 'aria-hidden': 'true' });
        var show = [d.from]; if (d.n > 1) { show.push(d.from + 1); } if (d.n > 2) { show.push(d.from + 2); }
        show.slice().reverse().forEach(function (p, k, arr) { var depth = arr.length - 1 - k; var t = buildThumb(p, 'pf-mega-thumb pf-mega-fan-p'); t.style.setProperty('--k', depth); t.style.setProperty('--of', arr.length); fan.appendChild(t); });
        if (d.n > 3) { fan.appendChild(el('span', { 'class': 'pf-mega-fan-more', text: '+' + (d.n - 3) })); }
        var chips = el('div', { 'class': 'pf-mega-chips' });
        if (i > 0 || d.start > 0) {
          var rs = meta && meta.manual ? [L('sp_manual_cut')] : reasonsText(meta).filter(function (x, k, a) { return a.indexOf(x) === k; });
          rs.forEach(function (r) { chips.appendChild(el('span', { 'class': 'pf-mega-rchip', text: r })); });
        }
        var range = d.n === 1 ? L('sp_pages_one', { a: pageNo(d.from) }) : L('sp_pages_range', { a: pageNo(d.from), b: pageNo(d.to) });
        var conf = (i > 0 || d.start > 0) && meta ? el('span', { 'class': 'pf-mega-conf pf-mega-conf-' + (unsure ? 'low' : 'high') }, icon(unsure ? 'alert' : 'check', 12), el('span', { text: confLabel(meta) })) : null;
        var card = el('article', { 'class': 'pf-mega-sp-card' + (unsure ? ' is-unsure' : ''), style: { '--g': 'hsl(' + SP.groupHue(i) + ' 78% 58%)', '--i': i }, tabindex: '0', 'aria-label': L('sp_doc', { n: i + 1 }) + ', ' + range },
          fan, el('div', { 'class': 'pf-mega-sp-card-t' }, el('b', { text: L('sp_doc', { n: i + 1 }) }), el('span', { text: range + ' · ' + (d.n === 1 ? L('sp_page_1') : L('sp_page_n', { n: d.n })) }), conf, chips.childNodes.length ? el('div', { 'class': 'pf-mega-sp-why' }, el('small', { text: L('sp_starts_because') }), chips) : null));
        var hl = function (on) { pageEls.forEach(function (pg) { pg.classList.toggle('is-hl', on && pg.dataset.doc === String(i)); }); strip.classList.toggle('has-hl', on); };
        card.addEventListener('mouseenter', function () { hl(true); }); card.addEventListener('mouseleave', function () { hl(false); }); card.addEventListener('focus', function () { hl(true); }); card.addEventListener('blur', function () { hl(false); });
        docsBox.appendChild(card);
      });
    }

    /* ---- popover (confidence + reason chips) ---- */
    function showPop(p) {
      popGap = p; var g = gapEls[p]; if (!g || !SP.hasCut(model, p)) { return; }
      var meta = model.meta[p], pop = g.querySelector('.pf-mega-pop'); pop.textContent = '';
      pop.appendChild(el('div', { 'class': 'pf-mega-pop-h' }, icon('scissors', 13), el('b', { text: L('sp_page', { n: pageNo(p - 1) }) + ' | ' + L('sp_page', { n: pageNo(p) }) })));
      pop.appendChild(el('div', { 'class': 'pf-mega-pop-c', text: confLabel(meta) }));
      var rs = meta && meta.manual ? [L('sp_manual_cut')] : reasonsText(meta); if (rs.length) { var ch = el('div', { 'class': 'pf-mega-chips' }); rs.forEach(function (r) { ch.appendChild(el('span', { 'class': 'pf-mega-rchip', text: r })); }); pop.appendChild(ch); }
      pop.appendChild(el('small', { text: L('sp_cut_hint') }));
      g.classList.add('show-pop');
      var shift = 0, r = pop.getBoundingClientRect(), hr = host.getBoundingClientRect(); pop.style.setProperty('--shift', '0px');
      r = pop.getBoundingClientRect();
      if (r.left < hr.left + 4) { shift = hr.left + 4 - r.left; } else if (r.right > hr.right - 4) { shift = hr.right - 4 - r.right; }
      pop.style.setProperty('--shift', shift + 'px');
    }
    function hidePop(p) { var g = gapEls[p]; if (g) { g.classList.remove('show-pop'); } if (popGap === p) { popGap = null; } }

    /* ---- edits ---- */
    function commit(next, msg, focusPos, animate) {
      if (!next) { return false; }
      history.push(model); if (history.length > 80) { history.shift(); }
      model = next; paint(animate !== false);
      if (focusPos != null && gapEls[focusPos]) { cursor = focusPos; refreshTab(); gapEls[focusPos].focus({ preventScroll: false }); }
      if (msg) { say(msg); }
      if (opts.onChange) { opts.onChange(SP.parts(model)); }
      return true;
    }
    function addAt(p) {
      var nx = SP.addCut(model, p); if (!nx) { return; }
      commit(nx, L('sp_added', { a: pageNo(p - 1), b: pageNo(p), docs: SP.summary(nx).documents }), p);
    }
    function removeAt(p) {
      var nx = SP.removeCut(model, p); if (!nx) { return; }
      commit(nx, L('sp_removed', { docs: SP.summary(nx).documents }), null); cursor = p; refreshTab();
      if (gapEls[p]) { gapEls[p].focus(); }
    }
    function moveTo(p, to, silent) {
      var t = SP.clampMove(model, p, to);
      if (t === p) { if (!silent) { say(L('sp_blocked')); } return p; }
      var nx = SP.moveCut(model, p, t); if (!nx) { return p; }
      history.push(model); model = nx; paint(false);
      if (!silent) { say(L('sp_moved', { a: pageNo(t - 1), b: pageNo(t) })); }
      return t;
    }
    function undo() { if (!history.length) { return; } model = history.pop(); paint(false); cursor = Math.min(Math.max(1, cursor), Math.max(1, model.n - 1)); refreshTab(); say(L('sp_undo')); if (opts.onChange) { opts.onChange(SP.parts(model)); } }
    function reset() { if (!detected) { return; } commit(SP.build(data, model.threshold), null, null, true); if (history.length) { /* keep for undo */ } }

    /* ---- keyboard ---- */
    function onKey(e, p) {
      var cut = SP.hasCut(model, p), k = e.key;
      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); undo(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        var d = k === 'ArrowLeft' ? -1 : 1;
        if (cut) { var t = moveTo(p, p + d); if (t !== p) { cursor = t; refreshTab(); gapEls[t].focus(); } }
        else { var q = p + d; if (q >= 1 && q <= model.n - 1) { cursor = q; refreshTab(); gapEls[q].focus(); } }
        e.preventDefault();
      } else if (k === 'Home' || k === 'End') { var tg = k === 'Home' ? 1 : model.n - 1; if (gapEls[tg]) { cursor = tg; refreshTab(); gapEls[tg].focus(); } e.preventDefault(); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (cut) { showPop(p); } else { addAt(p); } }
      else if (k === 'Delete' || k === 'Backspace') { if (cut) { e.preventDefault(); removeAt(p); } }
      else if (k === 'Escape') { if (drag) { cancelDrag(); e.preventDefault(); } }
    }

    /* ---- pointer: click to add / remove, drag a cut to move it ---- */
    function gapCenters() {
      var out = []; gapEls.forEach(function (g, p) { if (g) { var r = g.getBoundingClientRect(); out.push({ pos: p, x: r.left + r.width / 2, y: r.top + r.height / 2 }); } }); return out;
    }
    function onDown(e, p) {
      if (e.button != null && e.button !== 0) { return; }
      var cut = SP.hasCut(model, p);
      drag = { p: p, cut: cut, x: e.clientX, y: e.clientY, moved: false, cur: p, id: e.pointerId, centers: cut ? gapCenters() : null };
      if (cut) { try { gapEls[p].setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ } }
      var mv = function (ev) { onMove(ev); }, up = function (ev) { doc.removeEventListener('pointermove', mv); doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', up); onUp(ev, ev.type === 'pointercancel'); };
      doc.addEventListener('pointermove', mv); doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', up);
    }
    function onMove(e) {
      if (!drag || !drag.cut) { return; }
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) { return; }
      if (!drag.moved) { drag.moved = true; strip.classList.add('is-dragging'); drag.snap = model; }
      var target = SP.nearestGap(drag.centers, e.clientX, e.clientY);
      if (target == null) { return; }
      var t = SP.clampMove(model, drag.cur, target);
      if (t !== drag.cur) {
        var nx = SP.moveCut(model, drag.cur, t);
        if (nx) { model = nx; var old = drag.cur; drag.cur = t; paint(false); gapEls[t].classList.add('is-drag'); if (gapEls[old]) { gapEls[old].classList.remove('is-drag'); } }
      } else if (gapEls[drag.cur]) { gapEls[drag.cur].classList.add('is-drag'); }
    }
    function cancelDrag() {
      if (!drag) { return; }
      if (drag.moved && drag.snap) { model = drag.snap; }
      strip.classList.remove('is-dragging'); gapEls.forEach(function (g) { if (g) { g.classList.remove('is-drag'); } }); drag = null; paint(false);
    }
    function onUp(e, cancelled) {
      var d = drag; if (!d) { return; }
      drag = null; strip.classList.remove('is-dragging'); gapEls.forEach(function (g) { if (g) { g.classList.remove('is-drag'); } });
      if (cancelled) { if (d.moved && d.snap) { model = d.snap; paint(false); } return; }
      if (d.moved) {
        if (d.snap) { history.push(d.snap); } paint(false);
        if (gapEls[d.cur]) { cursor = d.cur; refreshTab(); gapEls[d.cur].focus({ preventScroll: true }); }
        say(L('sp_moved', { a: pageNo(d.cur - 1), b: pageNo(d.cur) })); if (opts.onChange) { opts.onChange(SP.parts(model)); }
      } else if (d.cut) { removeAt(d.p); }
      else { addAt(d.p); }
    }

    /* ---- fan-out intro ---- */
    function intro() {
      if (reduced() || !pageEls.length || !pageEls[0].animate) { return; }
      var sr = strip.getBoundingClientRect(), cx = sr.left + sr.width / 2, cy = sr.top + Math.min(sr.height / 2, 70);
      pageEls.forEach(function (pg, i) {
        var r = pg.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2), rot = ((i * 37) % 17) - 8;
        pg.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg) scale(.94)', opacity: i < 6 ? 1 : 0 }, { transform: 'translate(' + dx * 0.35 + 'px,' + dy * 0.35 + 'px) rotate(' + rot * 0.3 + 'deg)', opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }],
          { duration: 820, delay: 90 + i * 38, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });
      });
      var base = 90 + pageEls.length * 38 + 500, n = 0;
      gapEls.forEach(function (g) { if (g && g.classList.contains('is-cut')) { g.style.setProperty('--cd', (base + n * 150) + 'ms'); g.classList.add('is-new'); n++; } });
    }

    function set(d) {
      if (destroyed) { return; }
      data = d || {}; model = SP.build(data, opts.threshold); detected = model; history = []; cursor = Math.min(1, Math.max(0, model.n - 1)) || 1;
      build(); paint(false); intro();
      if (opts.onChange) { opts.onChange(SP.parts(model)); }
    }
    if (root.addEventListener) { root.addEventListener('resize', function () { if (model) { markEol(); } }); }
    root_.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.defaultPrevented) { e.preventDefault(); undo(); } });
    if (opts.data) { set(opts.data); }
    return {
      set: set, el: root_,
      getParts: function () { return model ? SP.parts(model) : []; },
      destroy: function () { destroyed = true; timers.forEach(clearTimeout); if (root_.parentNode) { root_.parentNode.removeChild(root_); } }
    };
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = SP; } else { root.PFSplit = SP; }
})(typeof window !== 'undefined' ? window : globalThis);
