/* Paperflow - Savings Finder UI (PFSavings): hero with rolling-digit count-up, donut by kind, savings cards, saved-so-far ticker.
 * Self-contained, no dependencies, no build step. Browser: window.PFSavings. Node: require() gives mount + the pure helpers (tests/frontend/mega-widgets.test.js).
 * Styles: css/pf-mega.css. Data shapes, events, translation keys: docs/dev/mega-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var SV = {};

  /* ------------------------------------------------------------------ strings (catalogue for pf-i18n.js) */
  SV.STRINGS = {
    en: {
      sv_title: 'Savings Finder', sv_hero_pre: 'You could save', sv_hero_per: '/ year', sv_hero_aria: 'You could save {v} per year',
      sv_hero_none: 'Nothing to optimise', sv_hero_ideas: '{n} ideas', sv_hero_idea1: '1 idea', sv_monthly: 'about {v} a month',
      sv_saved_so_far: 'Saved so far', sv_saved_detail: '{n} actions taken', sv_saved_detail1: '1 action taken', sv_saved_zero: 'Nothing saved yet. Start with the biggest idea below.',
      sv_breakdown: 'Where the savings come from', sv_per_year: 'per year', sv_share: '{p}% of the total', sv_ideas_n: '{n} ideas', sv_idea_1: '1 idea',
      sv_filter_on: 'Showing {kind}', sv_filter_clear: 'Show all', sv_sort: 'Sort', sv_sort_impact: 'Biggest first', sv_sort_conf: 'Most certain first',
      sv_yearly: '{v} / year', sv_monthly_short: '{v} / month', sv_evidence: 'Based on', sv_doc: 'Document {id}', sv_more_docs: '+{n} more',
      sv_conf: 'Confidence', sv_conf_high: 'High', sv_conf_medium: 'Medium', sv_conf_low: 'Low', sv_conf_aria: '{c} confidence',
      sv_act_cancel: 'Cancel with assistant', sv_act_dismiss: 'Dismiss', sv_act_snooze: 'Snooze', sv_act_switch: 'Compare offers', sv_act_review: 'Review', sv_act_open: 'Open',
      sv_dismissed: 'Dismissed: {title}', sv_snoozed: 'Snoozed: {title}', sv_undo: 'Undo',
      sv_empty_title: 'Nothing to optimise. Nice!', sv_empty_sub: 'Paperflow found no way to cut your costs right now. It keeps looking whenever new documents arrive.',
      sv_oneoff: 'one-off', sv_live_count: '{n} ideas, {v} per year', sv_live_none: 'No savings ideas',
      sv_kind_subscription: 'Subscriptions', sv_kind_duplicate: 'Duplicates', sv_kind_price_increase: 'Price increases', sv_kind_insurance: 'Insurance',
      sv_kind_fees: 'Fees', sv_kind_energy: 'Energy and utilities', sv_kind_unused: 'Unused', sv_kind_other: 'Other'
    },
    de: {
      sv_title: 'Spar-Finder', sv_hero_pre: 'Du könntest sparen', sv_hero_per: '/ Jahr', sv_hero_aria: 'Du könntest {v} pro Jahr sparen',
      sv_hero_none: 'Nichts zu optimieren', sv_hero_ideas: '{n} Ideen', sv_hero_idea1: '1 Idee', sv_monthly: 'etwa {v} im Monat',
      sv_saved_so_far: 'Bisher gespart', sv_saved_detail: '{n} Maßnahmen umgesetzt', sv_saved_detail1: '1 Maßnahme umgesetzt', sv_saved_zero: 'Noch nichts gespart. Starte mit der größten Idee unten.',
      sv_breakdown: 'Woher die Einsparungen kommen', sv_per_year: 'pro Jahr', sv_share: '{p} % der Summe', sv_ideas_n: '{n} Ideen', sv_idea_1: '1 Idee',
      sv_filter_on: 'Zeige {kind}', sv_filter_clear: 'Alle zeigen', sv_sort: 'Sortieren', sv_sort_impact: 'Größte zuerst', sv_sort_conf: 'Sicherste zuerst',
      sv_yearly: '{v} / Jahr', sv_monthly_short: '{v} / Monat', sv_evidence: 'Basiert auf', sv_doc: 'Dokument {id}', sv_more_docs: '+{n} weitere',
      sv_conf: 'Sicherheit', sv_conf_high: 'Hoch', sv_conf_medium: 'Mittel', sv_conf_low: 'Niedrig', sv_conf_aria: 'Sicherheit: {c}',
      sv_act_cancel: 'Mit Assistent kündigen', sv_act_dismiss: 'Verwerfen', sv_act_snooze: 'Später', sv_act_switch: 'Angebote vergleichen', sv_act_review: 'Prüfen', sv_act_open: 'Öffnen',
      sv_dismissed: 'Verworfen: {title}', sv_snoozed: 'Zurückgestellt: {title}', sv_undo: 'Rückgängig',
      sv_empty_title: 'Nichts zu optimieren. Schön!', sv_empty_sub: 'Paperflow findet gerade keine Möglichkeit, Kosten zu senken. Es sucht weiter, sobald neue Dokumente eintreffen.',
      sv_oneoff: 'einmalig', sv_live_count: '{n} Ideen, {v} pro Jahr', sv_live_none: 'Keine Spar-Ideen',
      sv_kind_subscription: 'Abos', sv_kind_duplicate: 'Doppelte', sv_kind_price_increase: 'Preiserhöhungen', sv_kind_insurance: 'Versicherungen',
      sv_kind_fees: 'Gebühren', sv_kind_energy: 'Energie und Nebenkosten', sv_kind_unused: 'Ungenutzt', sv_kind_other: 'Sonstiges'
    },
    it: {
      sv_title: 'Trova risparmi', sv_hero_pre: 'Potresti risparmiare', sv_hero_per: '/ anno', sv_hero_aria: 'Potresti risparmiare {v} all’anno',
      sv_hero_none: 'Niente da ottimizzare', sv_hero_ideas: '{n} idee', sv_hero_idea1: '1 idea', sv_monthly: 'circa {v} al mese',
      sv_saved_so_far: 'Risparmiato finora', sv_saved_detail: '{n} azioni svolte', sv_saved_detail1: '1 azione svolta', sv_saved_zero: 'Ancora nulla risparmiato. Parti dall’idea più grande qui sotto.',
      sv_breakdown: 'Da dove vengono i risparmi', sv_per_year: 'all’anno', sv_share: '{p}% del totale', sv_ideas_n: '{n} idee', sv_idea_1: '1 idea',
      sv_filter_on: 'Mostro {kind}', sv_filter_clear: 'Mostra tutto', sv_sort: 'Ordina', sv_sort_impact: 'Prima i più grandi', sv_sort_conf: 'Prima i più sicuri',
      sv_yearly: '{v} / anno', sv_monthly_short: '{v} / mese', sv_evidence: 'Basato su', sv_doc: 'Documento {id}', sv_more_docs: '+{n} altri',
      sv_conf: 'Affidabilità', sv_conf_high: 'Alta', sv_conf_medium: 'Media', sv_conf_low: 'Bassa', sv_conf_aria: 'Affidabilità {c}',
      sv_act_cancel: 'Disdici con l’assistente', sv_act_dismiss: 'Scarta', sv_act_snooze: 'Rimanda', sv_act_switch: 'Confronta offerte', sv_act_review: 'Controlla', sv_act_open: 'Apri',
      sv_dismissed: 'Scartato: {title}', sv_snoozed: 'Rimandato: {title}', sv_undo: 'Annulla',
      sv_empty_title: 'Niente da ottimizzare. Bene!', sv_empty_sub: 'Paperflow non trova modi per ridurre i costi in questo momento. Continua a cercare a ogni nuovo documento.',
      sv_oneoff: 'una tantum', sv_live_count: '{n} idee, {v} all’anno', sv_live_none: 'Nessuna idea di risparmio',
      sv_kind_subscription: 'Abbonamenti', sv_kind_duplicate: 'Duplicati', sv_kind_price_increase: 'Aumenti di prezzo', sv_kind_insurance: 'Assicurazioni',
      sv_kind_fees: 'Commissioni', sv_kind_energy: 'Energia e utenze', sv_kind_unused: 'Inutilizzati', sv_kind_other: 'Altro'
    }
  };
  function fill(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  /* translator with English fallback when the app's t() returns the key unchanged */
  SV.mkL = function (ext, lang) {
    return function (k, p) {
      var v = typeof ext === 'function' ? ext(k, p) : null;
      if (v == null || v === k) { v = fill((SV.STRINGS[lang] && SV.STRINGS[lang][k]) || SV.STRINGS.en[k] || k, p); }
      return v;
    };
  };

  /* ------------------------------------------------------------------ pure helpers */
  SV.PALETTE = ['#6d5bf4', '#22c3ee', '#f472b6', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#94a3b8'];
  SV.ease = function (p) { p = p < 0 ? 0 : (p > 1 ? 1 : p); return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); };
  SV.countValue = function (from, to, p) { return from + (to - from) * SV.ease(p); };
  SV.LOCALE = { en: 'en-GB', de: 'de-DE', it: 'it-IT' };
  SV.locale = function (lang) { return SV.LOCALE[lang] || lang || 'en-GB'; };
  /* whole-currency number split into parts: [{t:'cur'|'digit'|'sep'|'lit'|'sign', v}] in the order the locale writes them */
  SV.numParts = function (cents, locale, currency) {
    var n = Math.round((cents || 0) / 100), out = [];
    var parts;
    try { parts = new Intl.NumberFormat(locale || 'en-GB', { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 }).formatToParts(n); }
    catch (e) { parts = [{ type: 'currency', value: currency || '€' }, { type: 'integer', value: String(Math.abs(n)) }]; }
    parts.forEach(function (p) {
      if (p.type === 'integer') { p.value.split('').forEach(function (c) { out.push({ t: 'digit', v: c }); }); }
      else if (p.type === 'group' || p.type === 'decimal') { out.push({ t: 'sep', v: p.value }); }
      else if (p.type === 'currency') { out.push({ t: 'cur', v: p.value }); }
      else if (p.type === 'minusSign' || p.type === 'plusSign') { out.push({ t: 'sign', v: p.value }); }
      else { out.push({ t: 'lit', v: p.value }); }
    });
    return out;
  };
  SV.money = function (cents, locale, currency, whole) {
    var f = whole === undefined ? (Math.abs(cents) % 100 === 0 || Math.abs(cents) >= 10000) : whole;
    try { return new Intl.NumberFormat(locale || 'en-GB', { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: f ? 0 : 2, minimumFractionDigits: f ? 0 : 2 }).format((f ? Math.round(cents / 100) : cents / 100)); }
    catch (e) { return (cents / 100).toFixed(f ? 0 : 2) + ' ' + (currency || ''); }
  };
  SV.confRank = function (c) { return c === 'high' ? 3 : (c === 'medium' ? 2 : (c === 'low' ? 1 : 0)); };
  SV.sortCards = function (cards, mode) {
    var arr = (cards || []).map(function (c, i) { return { c: c, i: i }; });
    arr.sort(function (a, b) {
      var ya = a.c.yearlyCents || 0, yb = b.c.yearlyCents || 0, ca = SV.confRank(a.c.confidence), cb = SV.confRank(b.c.confidence);
      var d = mode === 'confidence' ? (cb - ca || yb - ya) : (yb - ya || cb - ca);
      return d || a.i - b.i;
    });
    return arr.map(function (x) { return x.c; });
  };
  SV.filterCards = function (cards, f) {
    f = f || {};
    return (cards || []).filter(function (c) { return !(f.hidden && f.hidden[c.id]) && (!f.kind || c.kind === f.kind); });
  };
  SV.visibleTotal = function (cards, hidden) { return SV.filterCards(cards, { hidden: hidden }).reduce(function (a, c) { return a + (c.yearlyCents || 0); }, 0); };
  SV.groupByKind = function (cards) {
    var m = {};
    (cards || []).forEach(function (c) { var g = m[c.kind] || (m[c.kind] = { kind: c.kind, cents: 0, count: 0 }); g.cents += c.yearlyCents || 0; g.count++; });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.cents - a.cents || (a.kind < b.kind ? -1 : 1); });
  };
  /* donut arcs as stroke-dasharray segments on a circle of radius r: gap (in length units) between arcs, tiny shares keep a minimum visible length */
  SV.donut = function (items, r, gap) {
    r = r || 70; gap = gap == null ? 3 : gap;
    var circ = 2 * Math.PI * r, total = items.reduce(function (a, b) { return a + Math.max(0, b.cents); }, 0), n = items.filter(function (i) { return i.cents > 0; }).length;
    var g = n > 1 ? gap : 0, acc = 0, arcs = [];
    items.forEach(function (it) {
      if (!(it.cents > 0) || !total) { return; }
      var share = it.cents / total, full = circ * share, len = Math.max(1.5, full - g);
      var start = acc / circ * 360, end = (acc + full) / circ * 360;
      arcs.push({ kind: it.kind, cents: it.cents, count: it.count, share: share, len: len, offset: acc, startDeg: start, endDeg: end, midDeg: (start + end) / 2 });
      acc += full;
    });
    return { circ: circ, total: total, arcs: arcs };
  };
  SV.polar = function (cx, cy, r, deg) { var a = (deg - 90) * Math.PI / 180; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; };
  SV.kindColors = function (cards) {
    var kinds = {}; (cards || []).forEach(function (c) { kinds[c.kind] = 1; });
    var m = {}; Object.keys(kinds).sort().forEach(function (k, i) { m[k] = SV.PALETTE[i % SV.PALETTE.length]; });
    return m;
  };
  SV.normActions = function (card) {
    var raw = card.actions || [], kinds = raw.map(function (a) { return typeof a === 'string' ? a : (a && (a.kind || a.id)); }).filter(Boolean);
    var primary = kinds.filter(function (k) { return k !== 'dismiss' && k !== 'snooze'; });
    var dis = card.dismissible !== false && (kinds.indexOf('dismiss') >= 0 || card.dismissible === true);
    return { primary: primary, dismiss: dis, snooze: dis && (kinds.indexOf('snooze') >= 0 || kinds.length === 0 || true) };
  };
  SV.humanize = function (s) { s = String(s || '').replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

  /* ------------------------------------------------------------------ icons (24 grid, stroke) */
  var ICONS = {
    repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    merge: 'M6 4v6a6 6 0 0 0 6 6h6M6 4L3 7M6 4l3 3M18 16l-3-3M18 16l-3 3', receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
    arrowup: 'M12 19V5M5 12l7-7 7 7', euro: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h9M4 14h9', sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
    file: 'M14 3H6v18h12V7zM14 3v4h4', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-11', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5', leaf: 'M5 19c0-8 5-14 15-14 0 9-5 15-13 15M5 19c2-5 5-8 9-10', tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
    wallet: 'M4 7a2 2 0 0 1 2-2h12v4M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2zM16 14.5h.01', home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'
  };
  var KIND_ICON = { subscription: 'repeat', duplicate: 'merge', price_increase: 'arrowup', insurance: 'shield', fees: 'receipt', energy: 'bolt', unused: 'clock', other: 'sparkle' };
  var ACT_ICON = { cancel: 'send', dismiss: 'close', snooze: 'clock', switch: 'repeat', review: 'check', open: 'open' };
  function icon(name, size) {
    var s = svgEl('svg', { viewBox: '0 0 24 24', width: size || 18, height: size || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', 'class': 'pf-mega-ico' });
    s.appendChild(svgEl('path', { d: ICONS[name] || ICONS.file }));
    return s;
  }
  SV.ICONS = ICONS;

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
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ------------------------------------------------------------------ rolling digits (odometer): transform-only, one strip per digit */
  function Roller(host) { this.host = host; this.sig = ''; this.digs = []; this.timer = 0; }
  Roller.prototype.set = function (parts, animate, onDone) {
    var self = this, sig = parts.map(function (p) { return p.t === 'digit' ? 'd' : p.t + p.v; }).join('|'), fresh = false;
    if (sig !== this.sig) {
      this.host.textContent = ''; this.digs = []; this.sig = sig; fresh = true;
      parts.forEach(function (p) {
        if (p.t === 'digit') {
          var strip = el('span', { 'class': 'pf-mega-strip' }), cells = '0123456789012345678901'.slice(0, 20).split('');
          cells.forEach(function (c) { strip.appendChild(el('i', { text: c })); });
          strip.style.setProperty('--k', '0');
          self.host.appendChild(el('span', { 'class': 'pf-mega-dg', 'aria-hidden': 'true' }, strip));
          self.digs.push({ strip: strip, k: 0 });
        } else { self.host.appendChild(el('span', { 'class': 'pf-mega-rsym pf-mega-rsym-' + p.t, 'aria-hidden': 'true', text: p.v })); }
      });
    }
    var vals = parts.filter(function (p) { return p.t === 'digit'; }).map(function (p) { return +p.v; }), n = vals.length, maxT = 0;
    this.digs.forEach(function (d, i) {
      var v = vals[i], cur = d.k % 10, fromRight = n - 1 - i;
      if (!animate) { d.strip.style.transition = 'none'; d.strip.style.setProperty('--k', v); d.k = v; return; }
      if (!fresh && v === cur) { return; }
      d.strip.style.transition = 'none'; d.strip.style.setProperty('--k', fresh ? 0 : cur); void d.strip.offsetWidth;
      var target = fresh ? v + 10 : v + (v < cur ? 10 : 0), dur = 1000 + fromRight * 170 + (fresh ? 200 : 0), delay = fresh ? (n - 1 - fromRight) * 0 : 0;
      d.strip.style.transition = 'transform ' + dur + 'ms cubic-bezier(.12,.9,.18,1) ' + delay + 'ms';
      d.strip.style.setProperty('--k', target); d.k = target; maxT = Math.max(maxT, dur + delay);
    });
    clearTimeout(this.timer);
    if (animate && maxT && onDone) { this.timer = setTimeout(onDone, maxT); } else if (onDone) { onDone(); }
  };
  Roller.prototype.destroy = function () { clearTimeout(this.timer); };
  SV.Roller = Roller;

  /* ------------------------------------------------------------------ mount */
  SV.mount = function (host, opts) {
    opts = opts || {};
    var lang = opts.lang || 'en', L = SV.mkL(opts.t, lang), loc = opts.locale || SV.locale(lang), cur0 = opts.currency || 'EUR';
    var data = null, kindFilter = null, sortMode = 'impact', hidden = {}, colors = {}, cardEls = {}, destroyed = false, timers = [], lastTotal = null, lastSaved = null, first = true;
    var root_ = el('section', { 'class': 'pf-mega pf-mega-sav', 'aria-label': L('sv_title') });
    if (opts.theme) { root_.setAttribute('data-theme', opts.theme); }

    /* hero */
    var glow = el('div', { 'class': 'pf-mega-glow', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
    var heroKicker = el('p', { 'class': 'pf-mega-hero-kicker' });
    var numHost = el('span', { 'class': 'pf-mega-num' }), perEl = el('span', { 'class': 'pf-mega-hero-per' });
    var heroNum = el('div', { 'class': 'pf-mega-hero-num', role: 'img' }, numHost, perEl);
    var heroChips = el('div', { 'class': 'pf-mega-hero-chips' });
    var savedHost = el('span', { 'class': 'pf-mega-num pf-mega-num-s' }), savedLab = el('span', { 'class': 'pf-mega-saved-l' }), savedSub = el('span', { 'class': 'pf-mega-saved-sub' });
    var saved = el('div', { 'class': 'pf-mega-saved' }, el('span', { 'class': 'pf-mega-saved-ico', 'aria-hidden': 'true' }, icon('leaf', 20)), el('div', { 'class': 'pf-mega-saved-t' }, savedLab, el('div', { 'class': 'pf-mega-saved-row' }, savedHost, savedSub)));
    var hero = el('div', { 'class': 'pf-mega-hero' }, glow, heroKicker, heroNum, heroChips, saved);
    var heroRoll = new Roller(numHost), savedRoll = new Roller(savedHost);

    /* breakdown */
    var donutSvg = svgEl('svg', { viewBox: '0 0 200 200', 'class': 'pf-mega-donut', 'aria-hidden': 'true' });
    var DR = 70, DSW = 24;
    donutSvg.appendChild(svgEl('circle', { cx: 100, cy: 100, r: DR, fill: 'none', 'stroke-width': DSW, 'class': 'pf-mega-donut-track' }));
    var arcG = svgEl('g', { transform: 'rotate(-90 100 100)' });
    donutSvg.appendChild(arcG);
    var cBig = el('div', { 'class': 'pf-mega-donut-big' }), cSmall = el('div', { 'class': 'pf-mega-donut-small' });
    var donutC = el('div', { 'class': 'pf-mega-donut-c', 'aria-hidden': 'true' }, cBig, cSmall);
    var tip = el('div', { 'class': 'pf-mega-tip', role: 'tooltip', id: 'pf-mega-tip-' + Math.random().toString(36).slice(2, 7) });
    var donutWrap = el('div', { 'class': 'pf-mega-donut-wrap' }, donutSvg, donutC, tip);
    var legend = el('ul', { 'class': 'pf-mega-legend' });
    var breakdown = el('div', { 'class': 'pf-mega-card pf-mega-breakdown' }, el('h3', { 'class': 'pf-mega-h3', id: tip.id + '-h' }), donutWrap, legend);
    var arcEls = {}, legEls = {}, legendOrder = '';

    /* cards */
    var filterChip = el('button', { type: 'button', 'class': 'pf-mega-filterchip', hidden: true, onclick: function () { setFilter(null); } });
    var sortBtns = {};
    var sortSeg = el('div', { 'class': 'pf-mega-seg', role: 'group', 'aria-label': L('sv_sort') });
    [['impact', 'sv_sort_impact'], ['confidence', 'sv_sort_conf']].forEach(function (s) {
      var b = el('button', { type: 'button', 'class': 'pf-mega-seg-b', 'aria-pressed': s[0] === sortMode ? 'true' : 'false', text: L(s[1]), onclick: function () { sortMode = s[0]; Object.keys(sortBtns).forEach(function (k) { sortBtns[k].setAttribute('aria-pressed', k === sortMode ? 'true' : 'false'); }); renderCards(true); } });
      sortBtns[s[0]] = b; sortSeg.appendChild(b);
    });
    var toolbar = el('div', { 'class': 'pf-mega-toolbar' }, filterChip, sortSeg);
    var grid = el('div', { 'class': 'pf-mega-grid', role: 'list' });
    var emptyBox = el('div', { 'class': 'pf-mega-empty', hidden: true });
    var cardsCol = el('div', { 'class': 'pf-mega-cards' }, toolbar, grid, emptyBox);
    var body = el('div', { 'class': 'pf-mega-sav-body' }, breakdown, cardsCol);
    var live = el('div', { 'class': 'pf-mega-sr', role: 'status', 'aria-live': 'polite' });
    var toasts = el('div', { 'class': 'pf-mega-toasts' });
    root_.appendChild(hero); root_.appendChild(body); root_.appendChild(live); root_.appendChild(toasts);
    host.appendChild(root_);

    function later(fn, ms) { var id = setTimeout(function () { fn(); }, ms); timers.push(id); return id; }
    function money(c, whole) { return SV.money(c, loc, (data && data.currency) || cur0, whole); }
    function kindLabel(k) { var v = L('sv_kind_' + k); return v === 'sv_kind_' + k ? SV.humanize(k) : v; }
    function cards() { return (data && data.cards) || []; }
    function visible() { return SV.filterCards(cards(), { hidden: hidden }); }

    /* ---- hero + saved ---- */
    function renderHero(animate) {
      var vis = visible(), total = vis.reduce(function (a, c) { return a + (c.yearlyCents || 0); }, 0), none = !vis.length;
      var money_ = money(total, true);
      heroKicker.textContent = L(none ? 'sv_title' : 'sv_hero_pre');
      heroNum.setAttribute('aria-label', none ? L('sv_hero_none') : L('sv_hero_aria', { v: money_ }));
      heroNum.hidden = none; perEl.textContent = L('sv_hero_per');
      hero.classList.toggle('is-none', none);
      heroChips.textContent = '';
      if (!none) {
        heroChips.appendChild(el('span', { 'class': 'pf-mega-pill' }, icon('sparkle', 14), vis.length === 1 ? L('sv_hero_idea1') : L('sv_hero_ideas', { n: vis.length })));
        heroChips.appendChild(el('span', { 'class': 'pf-mega-pill' }, icon('clock', 14), L('sv_monthly', { v: money(Math.round(total / 12)) })));
      }
      var run = animate && !reduced() && lastTotal !== total;
      if (!none && lastTotal !== total) {
        hero.classList.remove('is-done'); heroRoll.set(SV.numParts(total, loc, (data && data.currency) || cur0), run, function () { hero.classList.add('is-done'); });
      } else if (none) { hero.classList.add('is-done'); }
      lastTotal = total;
      var sv = (data && data.saved) || { cents: 0, count: 0 };
      savedLab.textContent = L('sv_saved_so_far');
      var has = sv.cents > 0;
      saved.classList.toggle('is-zero', !has);
      savedHost.hidden = !has;
      savedSub.textContent = has ? (sv.count === 1 ? L('sv_saved_detail1') : L('sv_saved_detail', { n: sv.count })) : L('sv_saved_zero');
      if (has && lastSaved !== sv.cents) { savedRoll.set(SV.numParts(sv.cents, loc, (data && data.currency) || cur0), !reduced(), null); }
      lastSaved = sv.cents;
      saved.hidden = !has && none;
    }

    /* ---- breakdown (donut + legend), updated in place ---- */
    function showTip(kind, g) {
      var a = g.arcs.filter(function (x) { return x.kind === kind; })[0];
      if (!a) { return; }
      var r = donutWrap.getBoundingClientRect(), s = r.width / 200, pt = SV.polar(100, 100, DR, a.midDeg);
      tip.textContent = '';
      tip.appendChild(el('b', { text: kindLabel(kind) }));
      tip.appendChild(el('span', { text: money(a.cents, true) + ' ' + L('sv_per_year') }));
      tip.appendChild(el('small', { text: L('sv_share', { p: Math.round(a.share * 100) }) + ' · ' + (a.count === 1 ? L('sv_idea_1') : L('sv_ideas_n', { n: a.count })) }));
      var tw = tip.offsetWidth, px = Math.max(tw / 2 - 20, Math.min(r.width - tw / 2 + 20, pt.x * s));
      tip.style.setProperty('--x', px + 'px'); tip.style.setProperty('--y', (pt.y * s) + 'px');
      tip.classList.add('on'); donutWrap.classList.add('is-dim');
      Object.keys(arcEls).forEach(function (k) { arcEls[k].classList.toggle('on', k === kind); });
      cBig.textContent = SV.money(a.cents, loc, (data && data.currency) || cur0, true); cSmall.textContent = kindLabel(kind);
    }
    function hideTip() {
      tip.classList.remove('on'); donutWrap.classList.remove('is-dim');
      Object.keys(arcEls).forEach(function (k) { arcEls[k].classList.remove('on'); });
      var tot = SV.visibleTotal(cards(), hidden); cBig.textContent = money(tot, true); cSmall.textContent = L('sv_per_year');
    }
    function renderBreakdown(animate) {
      var vis = SV.filterCards(cards(), { hidden: hidden }), groups = SV.groupByKind(vis), g = SV.donut(groups, DR, 3);
      breakdown.querySelector('h3').textContent = L('sv_breakdown');
      breakdown.hidden = !groups.length;
      donutWrap.classList.toggle('has-filter', !!kindFilter);
      var seen = {};
      g.arcs.forEach(function (a, i) {
        seen[a.kind] = 1;
        var c = arcEls[a.kind];
        if (!c) {
          c = svgEl('circle', { cx: 100, cy: 100, r: DR, fill: 'none', 'stroke-width': DSW, 'class': 'pf-mega-arc', 'data-kind': a.kind });
          c.style.stroke = colors[a.kind] || SV.PALETTE[0];
          c.style.strokeDasharray = '0 ' + g.circ; c.style.strokeDashoffset = String(-a.offset);
          c.addEventListener('mouseenter', function () { showTip(a.kind, lastG); });
          c.addEventListener('mouseleave', hideTip);
          c.addEventListener('click', function () { setFilter(kindFilter === a.kind ? null : a.kind); });
          arcG.appendChild(c); arcEls[a.kind] = c;
          c.style.transitionDelay = animate ? (i * 90) + 'ms' : '0ms';
          void c.getBoundingClientRect();
        }
        c.setAttribute('aria-hidden', 'true');
        c.style.strokeDasharray = a.len + ' ' + (g.circ - a.len); c.style.strokeDashoffset = String(-a.offset);
        c.classList.toggle('is-off', !!kindFilter && kindFilter !== a.kind);
      });
      Object.keys(arcEls).forEach(function (k) { if (!seen[k]) { var c = arcEls[k]; c.style.strokeDasharray = '0 ' + g.circ; delete arcEls[k]; later(function () { c.remove(); }, 700); } });
      lastG = g;
      /* legend */
      var order = groups.map(function (x) { return x.kind; }).join('|');
      if (order !== legendOrder) {
        legend.textContent = ''; legEls = {}; legendOrder = order;
        groups.forEach(function (it) {
          var bar = el('i', { 'class': 'pf-mega-leg-bar' }), btn = el('button', { type: 'button', 'class': 'pf-mega-leg', 'aria-pressed': 'false', 'aria-describedby': tip.id,
            onclick: function () { setFilter(kindFilter === it.kind ? null : it.kind); }, onmouseenter: function () { showTip(it.kind, lastG); }, onmouseleave: hideTip,
            onfocus: function () { showTip(it.kind, lastG); }, onblur: hideTip },
          el('span', { 'class': 'pf-mega-dot' }), el('span', { 'class': 'pf-mega-leg-l', text: kindLabel(it.kind) }), el('b', { 'class': 'pf-mega-leg-v' }), el('span', { 'class': 'pf-mega-leg-p' }), bar);
          btn.querySelector('.pf-mega-dot').style.background = colors[it.kind] || SV.PALETTE[0]; bar.style.background = colors[it.kind] || SV.PALETTE[0];
          legend.appendChild(el('li', null, btn)); legEls[it.kind] = { btn: btn, bar: bar, v: btn.querySelector('.pf-mega-leg-v'), p: btn.querySelector('.pf-mega-leg-p') };
        });
      }
      groups.forEach(function (it) {
        var le = legEls[it.kind], a = g.arcs.filter(function (x) { return x.kind === it.kind; })[0];
        if (!le || !a) { return; }
        le.v.textContent = money(it.cents, true); le.p.textContent = Math.round(a.share * 100) + '%'; le.bar.style.transform = 'scaleX(' + a.share.toFixed(3) + ')';
        le.btn.setAttribute('aria-pressed', kindFilter === it.kind ? 'true' : 'false'); le.btn.classList.toggle('is-off', !!kindFilter && kindFilter !== it.kind);
      });
      hideTip();
    }
    var lastG = { arcs: [], circ: 1 };

    /* ---- cards ---- */
    function cardSig(c) { return JSON.stringify([c.id, c.kind, c.titleKey, c.params, c.evidenceDocIds, c.yearlyCents, c.confidence, c.actions, c.dismissible]); }
    function title(c) {
      var v = c.titleKey ? L(c.titleKey, c.params) : '';
      if (!v || v === c.titleKey) { v = (c.params && (c.params.title || c.params.name)) || kindLabel(c.kind); }
      return v;
    }
    function buildCard(c, idx) {
      var col = colors[c.kind] || SV.PALETTE[0], na = SV.normActions(c), conf = c.confidence || 'low';
      var chip = el('span', { 'class': 'pf-mega-kchip', 'aria-hidden': 'true' }, icon(KIND_ICON[c.kind] || 'sparkle', 20));
      var bars = el('span', { 'class': 'pf-mega-bars', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
      var badge = el('span', { 'class': 'pf-mega-conf pf-mega-conf-' + conf, 'aria-label': L('sv_conf_aria', { c: L('sv_conf_' + conf) }), title: L('sv_conf') }, bars, el('span', { text: L('sv_conf_' + conf) }));
      var head = el('div', { 'class': 'pf-mega-card-head' }, chip, el('div', { 'class': 'pf-mega-card-tt' }, el('div', { 'class': 'pf-mega-card-kind', text: kindLabel(c.kind) }), el('h4', { 'class': 'pf-mega-card-title', text: title(c) })), badge);
      var amt = c.yearlyCents ? el('div', { 'class': 'pf-mega-card-amt' }, el('b', { text: money(c.yearlyCents) }), el('span', { text: ' ' + L('sv_hero_per') }), el('small', { text: L('sv_monthly', { v: money(Math.round(c.yearlyCents / 12)) }) }))
        : (c.oneOffCents ? el('div', { 'class': 'pf-mega-card-amt' }, el('b', { text: money(c.oneOffCents) }), el('span', { text: ' ' + L('sv_oneoff') })) : el('div', { 'class': 'pf-mega-card-amt is-none' }));
      var ev = el('div', { 'class': 'pf-mega-evid' });
      var ids = c.evidenceDocIds || [];
      if (ids.length) {
        ev.appendChild(el('span', { 'class': 'pf-mega-evid-l', text: L('sv_evidence') }));
        ids.slice(0, 3).forEach(function (id) {
          var lab = opts.docTitle ? opts.docTitle(id) : L('sv_doc', { id: id });
          ev.appendChild(el('button', { type: 'button', 'class': 'pf-mega-evchip', title: lab, onclick: function () { if (opts.onOpenDoc) { opts.onOpenDoc(id); } } }, icon('file', 13), el('span', { text: lab })));
        });
        if (ids.length > 3) { ev.appendChild(el('span', { 'class': 'pf-mega-evmore', text: L('sv_more_docs', { n: ids.length - 3 }) })); }
      }
      var acts = el('div', { 'class': 'pf-mega-card-acts' });
      na.primary.forEach(function (k, i) {
        var lab = L('sv_act_' + k); if (lab === 'sv_act_' + k) { lab = SV.humanize(k); }
        acts.appendChild(el('button', { type: 'button', 'class': 'pf-mega-btn' + (i === 0 ? ' pf-mega-btn-primary' : ''), onclick: function () { if (opts.onAction) { opts.onAction(c.id, k); } } }, icon(ACT_ICON[k] || 'open', 16), el('span', { text: lab })));
      });
      if (na.dismiss) {
        acts.appendChild(el('span', { 'class': 'pf-mega-grow' }));
        acts.appendChild(el('button', { type: 'button', 'class': 'pf-mega-iconbtn', 'aria-label': L('sv_act_snooze'), title: L('sv_act_snooze'), onclick: function () { hideCard(c, 'snooze'); } }, icon('clock', 17)));
        acts.appendChild(el('button', { type: 'button', 'class': 'pf-mega-iconbtn', 'aria-label': L('sv_act_dismiss'), title: L('sv_act_dismiss'), onclick: function () { hideCard(c, 'dismiss'); } }, icon('close', 17)));
      }
      var art = el('article', { 'class': 'pf-mega-scard', role: 'listitem', 'data-id': c.id, 'data-kind': c.kind, 'data-conf': conf, style: { '--k': col, '--i': Math.min(idx, 12) } }, head, amt, ev.childNodes.length ? ev : null, acts);
      art._sig = cardSig(c);
      return art;
    }
    function flipRun(mutate) {
      var before = new Map();
      Object.keys(cardEls).forEach(function (id) { if (cardEls[id].parentNode === grid) { before.set(id, cardEls[id].getBoundingClientRect()); } });
      mutate();
      if (reduced() || first) { return; }
      Object.keys(cardEls).forEach(function (id) {
        var n = cardEls[id], b = before.get(id);
        if (!b || n.parentNode !== grid || !n.animate) { return; }
        var a = n.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { n.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      });
    }
    function renderCards(animate) {
      var vis = SV.sortCards(SV.filterCards(cards(), { hidden: hidden, kind: kindFilter }), sortMode), keep = {};
      vis.forEach(function (c) { keep[c.id] = 1; });
      flipRun(function () {
        Object.keys(cardEls).forEach(function (id) {
          if (keep[id]) { return; }
          var n = cardEls[id]; delete cardEls[id];
          if (n.parentNode === grid) { n.classList.add('is-out'); n.style.pointerEvents = 'none'; later(function () { n.remove(); }, reduced() ? 0 : 380); }
        });
        vis.forEach(function (c, i) {
          var n = cardEls[c.id], sig = cardSig(c), fresh = false;
          if (!n) { n = buildCard(c, first ? i : 0); cardEls[c.id] = n; fresh = true; }
          else if (n._sig !== sig) { var nn = buildCard(c, 0); n.replaceWith(nn); cardEls[c.id] = nn; n = nn; }
          var live_ = Array.prototype.filter.call(grid.children, function (x) { return !x.classList.contains('is-out'); }), ref = live_[i];
          if (ref !== n) { grid.insertBefore(n, ref || null); }
          if (fresh) { n.classList.add('is-in'); }
        });
      });
      var empty = !vis.length, anyVisible = SV.filterCards(cards(), { hidden: hidden }).length;
      grid.hidden = empty; toolbar.hidden = !anyVisible;
      renderEmpty(!anyVisible);
      filterChip.hidden = !kindFilter;
      if (kindFilter) { filterChip.textContent = ''; filterChip.appendChild(el('span', { 'class': 'pf-mega-dot', style: { background: colors[kindFilter] } })); filterChip.appendChild(el('span', { text: L('sv_filter_on', { kind: kindLabel(kindFilter) }) })); filterChip.appendChild(el('span', { 'class': 'pf-mega-fc-x', text: L('sv_filter_clear') })); filterChip.appendChild(icon('close', 14)); }
    }
    function renderEmpty(on) {
      emptyBox.hidden = !on; body.classList.toggle('is-empty', on);
      if (!on) { emptyBox.textContent = ''; return; }
      if (emptyBox.firstChild) { return; }
      var ill = svgEl('svg', { viewBox: '0 0 240 170', 'class': 'pf-mega-ill', 'aria-hidden': 'true' });
      ill.appendChild(svgEl('ellipse', { cx: 120, cy: 148, rx: 78, ry: 9, 'class': 'pf-mega-ill-shadow' }));
      ill.appendChild(svgEl('circle', { cx: 120, cy: 84, r: 62, 'class': 'pf-mega-ill-disc' }));
      ill.appendChild(svgEl('rect', { x: 84, y: 38, width: 72, height: 92, rx: 10, 'class': 'pf-mega-ill-paper' }));
      [56, 70, 84].forEach(function (y, i) { ill.appendChild(svgEl('rect', { x: 96, y: y, width: i === 2 ? 30 : 48, height: 5, rx: 2.5, 'class': 'pf-mega-ill-line' })); });
      ill.appendChild(svgEl('circle', { cx: 138, cy: 112, r: 17, 'class': 'pf-mega-ill-seal' }));
      ill.appendChild(svgEl('path', { d: 'M130 112l6 6 11-12', 'class': 'pf-mega-ill-check', fill: 'none' }));
      [[44, 52, 4], [200, 66, 5], [186, 128, 3.5], [58, 120, 3]].forEach(function (d, i) { var c = svgEl('circle', { cx: d[0], cy: d[1], r: d[2], 'class': 'pf-mega-ill-dot' }); c.style.setProperty('--d', (i * 0.7) + 's'); ill.appendChild(c); });
      emptyBox.appendChild(ill);
      emptyBox.appendChild(el('h3', { text: L('sv_empty_title') }));
      emptyBox.appendChild(el('p', { text: L('sv_empty_sub') }));
    }

    /* ---- actions ---- */
    function setFilter(k) {
      kindFilter = k; renderBreakdown(false); renderCards(true);
      announce();
    }
    function announce() {
      var vis = SV.filterCards(cards(), { hidden: hidden, kind: kindFilter });
      live.textContent = vis.length ? L('sv_live_count', { n: vis.length, v: money(vis.reduce(function (a, c) { return a + (c.yearlyCents || 0); }, 0), true) }) : L('sv_live_none');
    }
    function toast(msg, label, fn) {
      if (opts.toast) { opts.toast(msg, label, fn); return; }
      var tEl = el('div', { 'class': 'pf-mega-toast' }, el('span', { text: msg }), el('button', { type: 'button', text: label, onclick: function () { close(); fn(); } }));
      var closed = false;
      function close() { if (closed) { return; } closed = true; tEl.classList.add('is-out'); later(function () { tEl.remove(); }, reduced() ? 0 : 240); }
      toasts.appendChild(tEl); later(close, 7000);
    }
    function hideCard(c, how) {
      hidden[c.id] = how;
      if (opts.onAction) { opts.onAction(c.id, how); }
      renderHero(true); renderBreakdown(false); renderCards(true); announce();
      toast(L(how === 'snooze' ? 'sv_snoozed' : 'sv_dismissed', { title: title(c) }), L('sv_undo'), function () {
        delete hidden[c.id]; if (opts.onAction) { opts.onAction(c.id, 'undo'); }
        renderHero(true); renderBreakdown(false); renderCards(true); announce();
      });
    }

    function set(d) {
      if (destroyed) { return; }
      data = d || { total: { perYearCents: 0, items: 0 }, cards: [], saved: { cents: 0, count: 0 } };
      var ids = {}; cards().forEach(function (c) { ids[c.id] = 1; });
      Object.keys(hidden).forEach(function (id) { if (!ids[id]) { delete hidden[id]; } });
      colors = SV.kindColors(cards());
      if (kindFilter && !cards().some(function (c) { return c.kind === kindFilter && !hidden[c.id]; })) { kindFilter = null; }
      renderHero(first || true); renderBreakdown(first); renderCards(first);
      first = false;
    }
    if (opts.data) { set(opts.data); }
    return {
      set: set, el: root_,
      destroy: function () { destroyed = true; timers.forEach(clearTimeout); heroRoll.destroy(); savedRoll.destroy(); if (root_.parentNode) { root_.parentNode.removeChild(root_); } }
    };
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = SV; } else { root.PFSavings = SV; }
})(typeof window !== 'undefined' ? window : globalThis);
