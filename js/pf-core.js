/* Paperflow - core helpers: i18n, formatting, DOM builder, API, animation utilities. No dependencies. */
(function (root) {
  'use strict';
  var PF = {};
  var S = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./pf-i18n.js') : root.PFStrings;
  PF.S = S;
  PF.lang = 'en';
  PF.TYPES = ['invoice', 'receipt', 'contract', 'insurance', 'tax', 'bank', 'payslip', 'medical', 'warranty', 'letter', 'other'];
  PF.COLORS = { invoice: '#3b82f6', receipt: '#14b8a6', contract: '#8b5cf6', insurance: '#0ea5e9', tax: '#ef4444', bank: '#10b981', payslip: '#f59e0b', medical: '#ec4899', warranty: '#84cc16', letter: '#64748b', other: '#94a3b8' };
  PF.SERIES = ['#6d5bf4', '#22c3ee', '#f472b6', '#f59e0b', '#10b981', '#94a3b8'];
  PF.URGENCY = { overdue: '#e5484d', urgent: '#f76b15', soon: '#f5b400', later: '#30a46c' };
  PF.LOCALE = { en: 'en-GB', de: 'de-DE', it: 'it-IT' };

  PF.t = function (key, params) {
    var tab = (S && S[PF.lang]) || (S && S.en) || {};
    var s = tab[key];
    if (s == null && S && S.en) { s = S.en[key]; }
    if (s == null) { return key; }
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return params && params[k] != null ? params[k] : m; });
  };
  /* the user's own document types (settings.customTypes of the server): key c1, c2 ... -> {key, label, color, keywords, spending}. A key that is not known
   * (type deleted, or a stale value) is shown like "other". Labels are plain text: always put them in with textContent, never as HTML. */
  PF.custom = {};
  PF.customList = [];
  PF.setCustomTypes = function (list) {
    PF.custom = {}; PF.customList = [];
    (Array.isArray(list) ? list : []).forEach(function (e) {
      if (e && typeof e.key === 'string' && /^c[1-9]\d{0,5}$/.test(e.key) && typeof e.label === 'string' && !PF.custom[e.key]) {
        var c = { key: e.key, label: e.label, color: /^#[0-9a-fA-F]{6}$/.test(e.color || '') ? e.color : '#2563eb', keywords: Array.isArray(e.keywords) ? e.keywords.slice() : [], spending: e.spending === true };
        if (typeof e.folder === 'string' && e.folder.trim() !== '') { c.folder = e.folder; }
        PF.custom[e.key] = c; PF.customList.push(c);
      }
    });
  };
  /* every type the user can pick: the built-in ones, then their own */
  PF.allTypes = function () { return PF.TYPES.concat(PF.customList.map(function (c) { return c.key; })); };
  PF.isType = function (type) { return PF.TYPES.indexOf(type) >= 0 || Object.prototype.hasOwnProperty.call(PF.custom, type); };
  PF.typeLabel = function (type, plural) {
    if (Object.prototype.hasOwnProperty.call(PF.custom, type)) { return PF.custom[type].label; }
    return PF.t((plural ? 'types_' : 'type_') + (PF.TYPES.indexOf(type) >= 0 ? type : 'other'));
  };
  /* the name {type} gets in a file name; "other" is called a document there, like Domain/DocTypes on the server */
  PF.OTHER_FILE = { en: 'Document', de: 'Dokument', it: 'Documento' };
  PF.typeFile = function (type) {
    if (PF.isType(type) && type !== 'other') { return PF.typeLabel(type, false); }
    return PF.OTHER_FILE[PF.lang] || PF.OTHER_FILE.en;
  };
  /* the name {type} gets in a folder pattern: the optional folder name of an own type (else its name), the name of a built-in type: the same as Pattern::typeName on the server (issue #36) */
  PF.typeFolder = function (type) {
    if (Object.prototype.hasOwnProperty.call(PF.custom, type) && PF.custom[type].folder) { return PF.custom[type].folder; }
    return PF.typeFile(type);
  };
  PF.typeColor = function (type) { return Object.prototype.hasOwnProperty.call(PF.custom, type) ? PF.custom[type].color : (PF.COLORS[type] || PF.COLORS.other); };
  PF.typeIcon = function (type) {
    return ({ invoice: 'file', receipt: 'tag', contract: 'edit', insurance: 'shield', tax: 'calendar', bank: 'chart', payslip: 'paid', medical: 'medical', warranty: 'shield', letter: 'mail', other: 'file' })[type] || 'file';
  };

  /* automatic document art: a small generated picture per document type, used when there is no thumbnail */
  PF.docArt = function (type) {
    var c = PF.typeColor(type);
    type = PF.TYPES.indexOf(type) >= 0 ? type : 'other';
    var svg = PF.svg('svg', { viewBox: '0 0 120 160', class: 'pf-art pf-art-' + type, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' });
    var add = function (tag, attrs) { svg.appendChild(PF.svg(tag, attrs)); };
    var line = function (x, y, w, op) { add('rect', { x: x, y: y, width: w, height: 4, rx: 2, fill: '#c9c8d8', opacity: op == null ? 0.85 : op }); };
    var txt = function (x, y, s, size, fill, anchor) {
      var t = PF.svg('text', { x: x, y: y, 'font-size': size || 11, 'font-family': 'ui-sans-serif, system-ui, sans-serif', 'font-weight': 800, fill: fill || c, 'text-anchor': anchor || 'middle' });
      t.textContent = s;
      svg.appendChild(t);
    };
    add('rect', { x: 5, y: 5, width: 110, height: 150, rx: 10, fill: 'var(--pf-paper, #fff)', stroke: '#e2e0ec', 'stroke-width': 1.5 });
    add('rect', { x: 5, y: 5, width: 9, height: 150, rx: 4.5, fill: c, opacity: 0.9 });
    if (type === 'invoice') {
      line(24, 46, 72); line(24, 58, 54);
      add('rect', { x: 24, y: 74, width: 72, height: 30, rx: 7, fill: c, opacity: 0.13 });
      txt(38, 94, '€', 18, c);
      add('rect', { x: 52, y: 86, width: 36, height: 5, rx: 2.5, fill: c, opacity: 0.75 });
      add('circle', { cx: 86, cy: 124, r: 13, fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-dasharray': '3 3' });
      txt(86, 129, '✓', 11, c);
    } else if (type === 'receipt') {
      line(24, 46, 62); line(24, 57, 44); line(24, 68, 56); line(24, 79, 36);
      add('rect', { x: 24, y: 96, width: 44, height: 5, rx: 2.5, fill: c, opacity: 0.8 });
      add('path', { d: 'M20 128 h9 l4 6 l4 -6 h9 l4 6 l4 -6 h9 l4 6 l4 -6 h9 l4 6 l4 -6 h9', fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' });
      txt(84, 78, '€', 15, c);
    } else if (type === 'contract') {
      line(24, 46, 72); line(24, 57, 62); line(24, 68, 68); line(24, 79, 50); line(24, 90, 58);
      add('path', { d: 'M24 124 c 6 -13 12 9 18 0 s 10 -11 16 2 s 10 -4 16 0', fill: 'none', stroke: c, 'stroke-width': 2.2, 'stroke-linecap': 'round' });
      add('circle', { cx: 87, cy: 118, r: 13, fill: c, opacity: 0.14, stroke: c, 'stroke-width': 1.5 });
      txt(87, 123, '§', 12, c);
    } else if (type === 'insurance') {
      add('path', { d: 'M60 42 l24 9 v22 c0 17 -11 27 -24 33 -13 -6 -24 -16 -24 -33 V51 z', fill: c, opacity: 0.14, stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' });
      add('path', { d: 'M49 75 l8 8 l15 -17', fill: 'none', stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      line(24, 126, 72, 0.5); line(24, 136, 46, 0.5);
    } else if (type === 'tax') {
      add('rect', { x: 24, y: 44, width: 72, height: 56, rx: 4, fill: 'none', stroke: c, 'stroke-width': 1.6 });
      for (var i = 0; i < 4; i++) {
        add('rect', { x: 30, y: 52 + i * 12, width: 26, height: 6, rx: 2, fill: '#c9c8d8', opacity: 0.9 });
        add('rect', { x: 64, y: 52 + i * 12, width: 26, height: 6, rx: 2, fill: '#dcdbe7', opacity: 0.9 });
      }
      add('circle', { cx: 86, cy: 122, r: 14, fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-dasharray': '3 3' });
      txt(86, 127, '§', 11, c);
    } else if (type === 'bank') {
      add('path', { d: 'M24 118 H98', fill: 'none', stroke: '#c9c8d8', 'stroke-width': 2 });
      var hs = [22, 42, 30, 56, 44];
      for (var b = 0; b < hs.length; b++) { add('rect', { x: 28 + b * 14, y: 118 - hs[b], width: 9, height: hs[b], rx: 2.5, fill: c, opacity: 0.3 + b * 0.12 }); }
      add('path', { d: 'M32 92 L46 76 L60 84 L74 62 L88 70', fill: 'none', stroke: c, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    } else if (type === 'payslip') {
      add('rect', { x: 24, y: 44, width: 72, height: 9, rx: 3, fill: c, opacity: 0.28 });
      for (var r = 0; r < 4; r++) {
        add('rect', { x: 24, y: 62 + r * 13, width: 34, height: 5, rx: 2.5, fill: '#c9c8d8' });
        add('rect', { x: 70, y: 62 + r * 13, width: 26, height: 5, rx: 2.5, fill: '#dcdbe7' });
      }
      add('circle', { cx: 84, cy: 126, r: 14, fill: c, opacity: 0.14, stroke: c, 'stroke-width': 1.6 });
      txt(84, 131, '€', 13, c);
    } else if (type === 'medical') {
      add('rect', { x: 51, y: 42, width: 18, height: 54, rx: 5, fill: c, opacity: 0.85 });
      add('rect', { x: 33, y: 60, width: 54, height: 18, rx: 5, fill: c, opacity: 0.85 });
      add('path', { d: 'M22 126 h14 l6 -12 l8 24 l7 -16 l5 4 h14', fill: 'none', stroke: c, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    } else if (type === 'warranty') {
      add('circle', { cx: 60, cy: 74, r: 24, fill: c, opacity: 0.14, stroke: c, 'stroke-width': 2 });
      txt(60, 81, '★', 17, c);
      add('path', { d: 'M48 95 l-6 27 l18 -10 l18 10 l-6 -27', fill: c, opacity: 0.22, stroke: c, 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
    } else if (type === 'letter') {
      add('rect', { x: 24, y: 50, width: 72, height: 50, rx: 5, fill: c, opacity: 0.08, stroke: c, 'stroke-width': 1.8 });
      add('path', { d: 'M24 53 l36 28 l36 -28', fill: 'none', stroke: c, 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
      line(30, 116, 60, 0.6); line(30, 126, 42, 0.6);
    } else {
      line(24, 46, 72); line(24, 58, 56); line(24, 70, 66); line(24, 82, 44); line(24, 94, 60);
      add('path', { d: 'M76 42 h16 l10 10 v10', fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round', opacity: 0.6 });
    }
    return svg;
  };


  /* ---- formatting ---- */
  PF.money = function (cents, cur, lang) {
    if (cents == null || isNaN(cents)) { return ''; }
    var loc = PF.LOCALE[lang || PF.lang] || 'en-GB';
    try { return new Intl.NumberFormat(loc, { style: 'currency', currency: cur || 'EUR' }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(2) + ' ' + (cur || ''); }
  };
  PF.moneyShort = function (cents, cur, lang) {
    var loc = PF.LOCALE[lang || PF.lang] || 'en-GB';
    try { return new Intl.NumberFormat(loc, { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: 0, notation: Math.abs(cents) >= 1e7 ? 'compact' : 'standard' }).format(cents / 100); } catch (e) { return Math.round(cents / 100) + ' ' + (cur || ''); }
  };
  PF.parseDate = function (iso) { var p = String(iso || '').split('-'); return p.length === 3 ? new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)) : null; };
  PF.date = function (iso, style, lang) {
    var d = PF.parseDate(iso);
    if (!d) { return ''; }
    var loc = PF.LOCALE[lang || PF.lang] || 'en-GB';
    var o = style === 'short' ? { day: 'numeric', month: 'short' } : (style === 'month' ? { month: 'short', year: 'numeric' } : (style === 'mon' ? { month: 'short' } : (style === 'long' ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' })));
    o.timeZone = 'UTC';
    try { return new Intl.DateTimeFormat(loc, o).format(d); } catch (e) { return iso; }
  };
  PF.days = function (from, to) { var a = PF.parseDate(from), b = PF.parseDate(to); return a && b ? Math.round((b - a) / 86400000) : null; };
  PF.addDays = function (iso, n) { var d = PF.parseDate(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  PF.urgency = function (due, today) { var d = PF.days(today, due); return d == null ? null : (d < 0 ? 'overdue' : (d <= 3 ? 'urgent' : (d <= 14 ? 'soon' : 'later'))); };
  PF.relDue = function (due, today) {
    var d = PF.days(today, due);
    if (d == null) { return ''; }
    if (d === 0) { return PF.t('due_today'); }
    if (d === 1) { return PF.t('due_tomorrow'); }
    return d > 0 ? PF.t('due_in', { n: d }) : PF.t('due_ago', { n: -d });
  };
  PF.ago = function (ts, now) {
    var s = Math.max(0, Math.round((now || Date.now() / 1000) - ts));
    if (s < 60) { return PF.t('just_now'); }
    if (s < 3600) { return PF.t('min_ago', { n: Math.floor(s / 60) }); }
    if (s < 86400) { return PF.t('h_ago', { n: Math.floor(s / 3600) }); }
    return PF.t('d_ago', { n: Math.floor(s / 86400) });
  };
  PF.size = function (b) { return b < 1024 ? b + ' B' : (b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB'); };
  /* "1.234,56" / "1,234.56" / "12" -> cents (null when not a number) */
  PF.parseAmount = function (s) {
    s = String(s == null ? '' : s).replace(/[^\d,.\-]/g, '');
    if (!s) { return null; }
    var neg = s.charAt(0) === '-'; s = s.replace(/-/g, '');
    var c = s.lastIndexOf(','), d = s.lastIndexOf('.'), dec = null;
    if (c >= 0 && d >= 0) { dec = c > d ? ',' : '.'; } else if (c >= 0) { dec = /^\d{1,3}(,\d{3})+$/.test(s) ? null : ','; } else if (d >= 0) { dec = /^\d{1,3}(\.\d{3})+$/.test(s) ? null : '.'; }
    var int = s, frac = '0';
    if (dec) { int = s.slice(0, s.lastIndexOf(dec)); frac = s.slice(s.lastIndexOf(dec) + 1); }
    int = int.replace(/[.,]/g, '') || '0';
    if (frac.length > 2 || !/^\d*$/.test(frac)) { return null; }
    var v = parseInt(int, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
    return isNaN(v) ? null : (neg ? -v : v);
  };
  PF.amountInput = function (cents, lang) {
    if (cents == null) { return ''; }
    var s = (Math.abs(cents) / 100).toFixed(2);
    return (cents < 0 ? '-' : '') + ((lang || PF.lang) === 'en' ? s : s.replace('.', ','));
  };
  PF.ibanFormat = function (i) { return String(i || '').replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim(); };
  PF.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  PF.initials = function (name) { var w = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); };
  PF.hue = function (s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) % 360; } return h; };
  /* page count of a document (issue #7): only documents with more than one page get a badge or a "Page 1 of N" line; old rows without a count show nothing */
  PF.pageCount = function (doc) { var n = parseInt(doc && doc.pages, 10); return n > 1 ? n : 0; };
  PF.pagesLabel = function (doc) { var n = PF.pageCount(doc); return n ? PF.t('pg_n', { n: n }) : ''; };
  PF.pageBadge = function (doc) {
    var n = PF.pageCount(doc);
    if (!n) { return null; }
    return PF.h('span', { class: 'pf-doc-pages', title: PF.pagesLabel(doc), 'aria-hidden': 'true', text: PF.t('pg_badge', { n: n }) });
  };
  PF.pageOf = function (doc) {
    var n = PF.pageCount(doc);
    return n ? PF.h('p', { class: 'pf-page-of', text: PF.t('pg_of', { p: 1, n: n }) }) : null;
  };
  /* the placeholders of the name/folder patterns, in the order the settings page shows them (same list as Pattern::PLACEHOLDERS in PHP) */
  PF.PLACEHOLDERS = ['date', 'year', 'month', 'day', 'correspondent', 'type', 'amount', 'currency', 'invoice', 'title', 'original', 'tag', 'subject', 'status', 'subcategory'];
  PF.STATUS_DONE = { de: 'erledigt', it: 'fatto', en: 'done' };
  /* placeholders a pattern uses that do not exist (mirrors Pattern::unknown) */
  PF.patternUnknown = function (pattern) {
    var out = [], re = /\{(\w+)\}/g, m;
    while ((m = re.exec(String(pattern || '')))) { if (PF.PLACEHOLDERS.indexOf(m[1]) < 0 && out.indexOf(m[1]) < 0) { out.push(m[1]); } }
    return out;
  };
  /* placeholders that come out empty for this sample document (the quiet hint under the field) */
  PF.patternEmpty = function (pattern, doc) {
    var out = [], re = /\{(\w+)\}/g, m, seen = {};
    while ((m = re.exec(String(pattern || '')))) {
      if (PF.PLACEHOLDERS.indexOf(m[1]) < 0 || seen[m[1]]) { continue; }
      seen[m[1]] = 1;
      if (PF.pattern('{' + m[1] + '}', doc, true) === '') { out.push(m[1]); }
    }
    return out;
  };
  /* pattern preview, mirrors lib/Domain/Pattern.php for the settings page */
  PF.pattern = function (pattern, doc, folder) {
    var v = {
      date: doc.date || '', year: doc.date ? doc.date.slice(0, 4) : (folder ? doc.fallbackYear || '' : ''), month: doc.date ? doc.date.slice(5, 7) : '', day: doc.date ? doc.date.slice(8, 10) : '',
      correspondent: doc.correspondent || '', type: folder ? PF.typeFolder(doc.type || 'other') : PF.typeFile(doc.type || 'other'), amount: doc.amount == null ? '' : PF.amountInput(doc.amount) + (doc.currency ? ' ' + doc.currency : ''),
      currency: doc.currency || '', invoice: doc.invoiceNo || '', title: doc.title || '', original: String(doc.original || '').replace(/\.[A-Za-z0-9]{1,5}$/, ''), tag: (doc.tags || [])[0] || '',
      subject: String(String(doc.subject || '').trim() || String(doc.title || '').trim()).slice(0, 60), status: doc.paid ? (PF.STATUS_DONE[PF.lang] || PF.STATUS_DONE.en) : '', subcategory: String(doc.subcategory || '').trim()
    };
    var seg = function (s) { return String(s).replace(/[\x00-\x1F\x7F/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .\t\-_]+|[ .\t\-_]+$/g, '').slice(0, 120); };
    var original = seg(v.original);
    var fill = function (p) {
      var parts = original ? p.split('{original}') : [p];
      return parts.map(function (part) {
        return part.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? seg(v[k]) : m; }).replace(/([ _\-])[ _\-]+/g, '$1');
      }).join(original);
    };
    if (folder) { return pattern.split('/').map(function (s) { return seg(fill(s)); }).filter(function (s) { return s && s !== '.' && s !== '..'; }).join('/'); }
    var ext = /\.[^.]+$/.exec(doc.name || doc.original || '.pdf');
    var name = seg(fill(pattern.replace(/\.[A-Za-z0-9]{2,4}$/, '').replace(/\//g, ' ')));
    return (name || original || 'document') + (ext ? ext[0].toLowerCase() : '');
  };

  /* ---- DOM ---- */
  PF.h = function (tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { el.className = v; } else if (k === 'text') { el.textContent = v; } else if (k === 'html') { el.innerHTML = v; } else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (sk) { if (v[sk] == null) { return; } if (sk.slice(0, 2) === '--' || sk.indexOf('-') > 0) { el.style.setProperty(sk, String(v[sk])); } else { el.style[sk] = v[sk]; } }); } else if (k.slice(0, 2) === 'on' && typeof v === 'function') { el.addEventListener(k.slice(2), v); } else if (k === 'dataset') { Object.assign(el.dataset, v); } else { el.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { PF.append(el, arguments[i]); }
    return el;
  };
  PF.append = function (el, c) {
    if (c == null || c === false) { return el; }
    if (Array.isArray(c)) { c.forEach(function (x) { PF.append(el, x); }); return el; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    return el;
  };
  PF.svg = function (tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) { el.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { if (arguments[i]) { el.appendChild(arguments[i]); } }
    return el;
  };
  PF.icon = function (name, size) {
    var P = {
      inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z', review: 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
      archive: 'M3 7h18v13H3zM3 7l2-4h14l2 4M9 12h6', rules: 'M4 6h10M4 12h6M4 18h12M17 4l3 3-3 3M14 15l3 3 3-3', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
      upload: 'M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-11',
      coins: 'M9 10c3.3 0 6-1.1 6-2.500S12.300 5 9 5 3 6.100 3 7.500 5.700 10 9 10zM3 7.500v9C3 17.900 5.700 19 9 19s6-1.100 6-2.500M3 12c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500V7.500M15 11.100c3.200.100 6 1.100 6 2.500s-2.700 2.500-6 2.500M21 13.600v3.900c0 1.400-2.700 2.500-6 2.500-1 0-2-.100-2.800-.300', puzzle: 'M4 7h4.5a2.5 2.5 0 1 1 5 0H18v4.5a2.5 2.5 0 1 1 0 5V21H4v-4.500a2.5 2.5 0 1 0 0-5z', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4', skip: 'M5 12h14M13 6l6 6-6 6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', file: 'M14 3H6v18h12V7zM14 3v4h4', open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
      download: 'M12 4v12M7 11l5 5 5-5M4 20h16', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', plus: 'M12 5v14M5 12h14', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
      sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z', tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5', car: 'M5 16V11l2-5h10l2 5v5M3 16h18M7.5 19.5h.01M16.5 19.5h.01', more: 'M5 12h.01M12 12h.01M19 12h.01', menu: 'M4 7h16M4 12h16M4 17h16', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20a7 7 0 0 1 14 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a7 7 0 0 1 4 6', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', copy: 'M9 9h11v11H9zM5 15V4h11', merge: 'M6 4v6a6 6 0 0 0 6 6h6M6 4L3 7M6 4l3 3M18 16l-3-3M18 16l-3 3', select: 'M4 4h16v16H4zM8 12l3 3 5-6', filter: 'M3 5h18l-7 8v6l-4-2v-4z', bank: 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18', command: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z', external: 'M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', 
      euro: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h9M4 14h9', receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', cart: 'M3 4h2l2.4 11h10.2L20 7H6.5M9 20h.01M17 20h.01',
      mail: 'M3 6h18v12H3zM3 7l9 6 9-6', medical: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
      briefcase: 'M4 7h16v13H4zM9 7V4h6v3M4 12h16', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2', arrowup: 'M12 19V5M5 12l7-7 7 7', ask: 'M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 16.5h.01', camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', paid: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6', phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2', keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10', wallet: 'M4 7a2 2 0 0 1 2-2h12v4M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2zM16 14.5h.01',
      listen: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13', stop: 'M7 7h10v10H7z',
      chevron: 'M6 9l6 6 6-6', chevronr: 'M9 6l6 6-6 6',
      id: 'M4 5h16v14H4zM8.5 9.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 17c.7-1.5 2-2.3 2.5-2.3S11 15.5 11.7 17M15 9.5h3M15 13h3'
    };
    var s = PF.svg('svg', { viewBox: '0 0 24 24', width: size || 18, height: size || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'pf-ico' });
    s.appendChild(PF.svg('path', { d: P[name] || P.file }));
    return s;
  };

  /* ---- API ---- */
  PF.url = function (path) { return root.OC && root.OC.generateUrl ? root.OC.generateUrl('/apps/paperflow' + path) : '/apps/paperflow' + path; };
  PF.token = function () { return (root.OC && root.OC.requestToken) || (document.head && document.head.dataset && document.head.dataset.requesttoken) || ''; };
  PF.api = function (method, path, body) {
    var opt = { method: method, headers: { requesttoken: PF.token(), 'OCS-APIRequest': 'true', Accept: 'application/json' }, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(PF.url(path), opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.data = j; throw e; } return j; });
    });
  };
  PF.upload = function (davRoot, folder, file, onProgress, options) {
    var uploader = root.PFUpload || (typeof require === 'function' ? require('./pf-upload.js') : null);
    return uploader.send(davRoot, folder, file, onProgress, Object.assign({ token: PF.token() }, options || {}));
  };

  /* ---- motion ---- */
  PF.reduced = function () { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  PF.wait = function (ms) { return new Promise(function (r) { setTimeout(r, PF.reduced() ? Math.min(ms, 30) : ms); }); };
  PF.animate = function (el, frames, opts) {
    if (!el || !el.animate || PF.reduced()) { return Promise.resolve(); }
    var a = el.animate(frames, opts);
    return a.finished ? a.finished.catch(function () {}) : new Promise(function (r) { a.onfinish = r; });
  };
  /* FLIP: measure, mutate, animate every [data-flip] child from its old place */
  PF.flip = function (container, mutate) {
    var before = {};
    container.querySelectorAll('[data-flip]').forEach(function (el) { before[el.dataset.flip] = el.getBoundingClientRect(); });
    mutate();
    if (PF.reduced()) { return; }
    var i = 0;
    container.querySelectorAll('[data-flip]').forEach(function (el) {
      var b = before[el.dataset.flip], a = el.getBoundingClientRect();
      if (b) {
        var dx = b.left - a.left, dy = b.top - a.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      } else {
        el.animate([{ opacity: 0, transform: 'scale(.85) translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: Math.min(i++ * 22, 400), easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      }
    });
  };
  PF.countUp = function (el, to, fmt, ms) {
    fmt = fmt || function (v) { return String(Math.round(v)); };
    if (PF.reduced() || !root.requestAnimationFrame) { el.textContent = fmt(to); return; }
    var start = null; ms = ms || 900;
    var step = function (t) { if (start === null) { start = t; } var p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(to * e); if (p < 1) { root.requestAnimationFrame(step); } };
    root.requestAnimationFrame(step);
  };
  PF.typewriter = function (el, text, speed) {
    text = String(text == null ? '' : text);
    if (PF.reduced() || !text) { el.textContent = text; return Promise.resolve(); }
    el.textContent = '';
    el.classList.add('pf-typing');
    return new Promise(function (resolve) {
      var i = 0, step = Math.max(1, Math.ceil(text.length / 28));
      var tick = function () { i += step; el.textContent = text.slice(0, i); if (i < text.length) { setTimeout(tick, speed || 16); } else { el.classList.remove('pf-typing'); resolve(); } };
      tick();
    });
  };
  PF.debounce = function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; };

  /* celebration: a burst of paper confetti from a point (inbox zero, all paid) */
  PF.confetti = function (x, y, n) {
    if (PF.reduced() || typeof document === 'undefined') { return; }
    var colors = ['#6d5bf4', '#22c3ee', '#f472b6', '#10b981', '#f59e0b', '#ffffff'];
    x = x == null ? root.innerWidth / 2 : x; y = y == null ? root.innerHeight / 3 : y;
    for (var i = 0; i < (n || 90); i++) {
      var c = PF.h('i', { class: 'pf-confetti', style: { left: x + 'px', top: y + 'px', background: colors[i % colors.length] } });
      document.body.appendChild(c);
      var ang = Math.random() * Math.PI * 2, v = 120 + Math.random() * 320, dx = Math.cos(ang) * v, dy = Math.sin(ang) * v - 220, rot = (Math.random() - .5) * 1440;
      c.animate([{ transform: 'translate(-50%,-50%) rotate(0) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + dx * 0.6 + 'px), calc(-50% + ' + dy * 0.6 + 'px)) rotate(' + rot / 2 + 'deg)', opacity: 1, offset: 0.4 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + (dy + 520) + 'px)) rotate(' + rot + 'deg) scale(.6)', opacity: 0 }], { duration: 1600 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = (function (el) { return function () { el.remove(); }; })(c);
    }
  };


  /* ---- the embedded viewer: did the frame really show the file? (pure, tested in tests/frontend/run.js) ----
   * s = {loaded: the load event came, accessible: the frame's document can be read (an error page of a blocked frame cannot), href: its address, empty: no content in it,
   *      waited: ms since it started, limit: ms to wait for the load event}
   * -> 'ok' | 'blocked' (X-Frame-Options / CSP of the server or proxy, or an error page) | 'empty' (no PDF viewer in the browser) | 'slow' (no answer yet) | 'pending' */
  PF.frameVerdict = function (s) {
    if (!s.loaded) { return s.waited >= s.limit ? 'slow' : 'pending'; }
    if (!s.accessible) { return 'blocked'; }
    if (s.empty && (!s.href || s.href === 'about:blank')) { return 'empty'; }
    return 'ok';
  };
  /* what in the headers of the document response keeps a page from framing it: [{code: 'xfo'|'csp', value}] */
  PF.frameHints = function (xfo, csp) {
    var out = [], x = String(xfo || '').trim();
    if (x && !/^sameorigin$/i.test(x)) { out.push({ code: 'xfo', value: x }); }
    var m = /(?:^|;)\s*frame-ancestors\s+([^;]*)/i.exec(String(csp || ''));
    if (m && !/'self'/i.test(m[1]) && m[1].trim() !== '*') { out.push({ code: 'csp', value: m[1].trim() }); }
    return out;
  };

  /* the headers of the document response say the page may be framed (status 200, a PDF or image, no foreign X-Frame-Options / frame-ancestors).
   * Then a frame whose content script cannot read is not blocked: it is the browser's own PDF viewer (Firefox pdf.js, Chrome's plugin), issue #27. */
  PF.frameAllowed = function (status, type, xfo, csp) {
    return Number(status) === 200 && /^(application\/pdf|image\/)/i.test(String(type || '')) && PF.frameHints(xfo, csp).length === 0;
  };

  /* ---- toasts ---- */
  PF.toast = function (msg, action, onAction, kind) {
    var host = document.getElementById('pf-toasts') || document.body.appendChild(PF.h('div', { id: 'pf-toasts', class: 'pf-toasts', role: 'status', 'aria-live': 'polite' }));
    var t = PF.h('div', { class: 'pf-toast' + (kind ? ' pf-toast-' + kind : '') }, PF.h('span', { text: msg }));
    var close = function () { PF.animate(t, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 200 }).then(function () { t.remove(); }); };
    if (action) { t.appendChild(PF.h('button', { class: 'pf-toast-btn', type: 'button', text: action, onclick: function () { close(); onAction(); } })); }
    host.appendChild(t);
    PF.animate(t, [{ opacity: 0, transform: 'translateY(12px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    setTimeout(close, action ? 8000 : 3500);
    return t;
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = PF; } else { root.PF = PF; }
})(typeof window !== 'undefined' ? window : globalThis);
