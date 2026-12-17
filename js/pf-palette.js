/* Paperflow - command palette (PFPalette): Ctrl/Cmd+K, fuzzy matching, grouped results, async document search, recent items, shortcut cheat-sheet.
 * Self-contained, no dependencies. Browser: window.PFPalette. Node: require() gives the pure helpers (tests/frontend/nav-palette.test.js).
 * API and data shapes: docs/dev/nav-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var PAL = {};
  var UID = 0;

  PAL.STRINGS = {
    en: {
      pl_title: 'Command palette', pl_ph: 'Type a command or search…', pl_close: 'Close',
      pl_g_navigation: 'Navigation', pl_g_actions: 'Actions', pl_g_documents: 'Documents', pl_g_correspondents: 'Correspondents', pl_g_saved: 'Saved views', pl_g_recent: 'Recent',
      pl_empty: 'No matches for “{q}”', pl_empty_d: 'Try fewer letters or another word.', pl_searching: 'Searching documents…', pl_search_error: 'Document search failed',
      pl_n_results: '{n} results', pl_no_results: 'No results',
      pl_hint_move: 'move', pl_hint_open: 'open', pl_hint_close: 'close', pl_hint_group: 'group', pl_hint_keys: 'shortcuts',
      pl_shortcuts: 'Keyboard shortcuts', pl_back: 'Back to commands', pl_keys_btn: 'Show keyboard shortcuts',
      pl_k_palette: 'Open the command palette', pl_k_move: 'Move through results', pl_k_run: 'Run the selected result', pl_k_close: 'Close or go back', pl_k_group: 'Jump to the next group', pl_k_keys: 'Show this list', pl_k_global: 'Everywhere', pl_k_palette_g: 'In the palette'
    },
    de: {
      pl_title: 'Befehlspalette', pl_ph: 'Befehl eingeben oder suchen…', pl_close: 'Schließen',
      pl_g_navigation: 'Navigation', pl_g_actions: 'Aktionen', pl_g_documents: 'Dokumente', pl_g_correspondents: 'Absender', pl_g_saved: 'Gespeicherte Ansichten', pl_g_recent: 'Zuletzt',
      pl_empty: 'Keine Treffer für „{q}“', pl_empty_d: 'Weniger Buchstaben oder ein anderes Wort probieren.', pl_searching: 'Dokumente werden durchsucht…', pl_search_error: 'Dokumentensuche fehlgeschlagen',
      pl_n_results: '{n} Ergebnisse', pl_no_results: 'Keine Ergebnisse',
      pl_hint_move: 'bewegen', pl_hint_open: 'öffnen', pl_hint_close: 'schließen', pl_hint_group: 'Gruppe', pl_hint_keys: 'Tastenkürzel',
      pl_shortcuts: 'Tastenkürzel', pl_back: 'Zurück zu den Befehlen', pl_keys_btn: 'Tastenkürzel anzeigen',
      pl_k_palette: 'Befehlspalette öffnen', pl_k_move: 'Durch die Ergebnisse gehen', pl_k_run: 'Gewähltes Ergebnis ausführen', pl_k_close: 'Schließen oder zurück', pl_k_group: 'Zur nächsten Gruppe springen', pl_k_keys: 'Diese Liste zeigen', pl_k_global: 'Überall', pl_k_palette_g: 'In der Palette'
    },
    it: {
      pl_title: 'Tavolozza comandi', pl_ph: 'Scrivi un comando o cerca…', pl_close: 'Chiudi',
      pl_g_navigation: 'Navigazione', pl_g_actions: 'Azioni', pl_g_documents: 'Documenti', pl_g_correspondents: 'Mittenti', pl_g_saved: 'Viste salvate', pl_g_recent: 'Recenti',
      pl_empty: 'Nessun risultato per «{q}»', pl_empty_d: 'Prova con meno lettere o un’altra parola.', pl_searching: 'Ricerca nei documenti…', pl_search_error: 'Ricerca nei documenti non riuscita',
      pl_n_results: '{n} risultati', pl_no_results: 'Nessun risultato',
      pl_hint_move: 'muovi', pl_hint_open: 'apri', pl_hint_close: 'chiudi', pl_hint_group: 'gruppo', pl_hint_keys: 'scorciatoie',
      pl_shortcuts: 'Scorciatoie da tastiera', pl_back: 'Torna ai comandi', pl_keys_btn: 'Mostra le scorciatoie da tastiera',
      pl_k_palette: 'Apri la tavolozza comandi', pl_k_move: 'Scorri i risultati', pl_k_run: 'Esegui il risultato selezionato', pl_k_close: 'Chiudi o torna indietro', pl_k_group: 'Vai al gruppo successivo', pl_k_keys: 'Mostra questo elenco', pl_k_global: 'Ovunque', pl_k_palette_g: 'Nella tavolozza'
    }
  };

  var GROUPS = ['recent', 'navigation', 'actions', 'cases', 'saved', 'correspondents', 'documents'];
  var CAPS = { recent: 5, navigation: 7, actions: 7, cases: 5, saved: 5, correspondents: 5, documents: 8 };

  /* ------------------------------------------------------------------ pure: fuzzy scorer */
  var FOLD_MAP = { 'ß': 's', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'æ': 'a', 'œ': 'o' };
  /* lower case + strip diacritics, exactly one output char per input char so match positions stay valid for the original text */
  function fold(s) {
    s = String(s == null ? '' : s).toLowerCase();
    var out = '';
    for (var i = 0; i < s.length; i++) { var c = s.charAt(i), d = c.normalize ? c.normalize('NFD').charAt(0) : c; out += FOLD_MAP[d] || d; }
    return out;
  }
  PAL.fold = fold;

  var S_MATCH = 16, S_CONS = 6, S_GAP0 = 3, S_GAP1 = 1, NEG = -1e9;
  function isAlnum(c) { return /[\p{L}\p{N}]/u.test(c); }
  /* bonus per position: start of text 12, after a separator 8, camelCase hump 7, letter/digit switch 3 */
  function bonuses(text) {
    var b = new Array(text.length), prev = '';
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i), v = 0;
      if (i === 0) { v = 12; }
      else if (!isAlnum(prev)) { v = isAlnum(c) ? 8 : 0; }
      else if (c !== c.toLowerCase() && prev === prev.toLowerCase() && /\p{L}/u.test(c) && /[\p{L}\p{N}]/u.test(prev)) { v = 7; }
      else if (/\p{N}/u.test(c) !== /\p{N}/u.test(prev)) { v = 3; }
      b[i] = v; prev = c;
    }
    return b;
  }
  function matchOne(q, tl, bon) {
    var m = q.length, n = tl.length;
    if (!m) { return { score: 1, positions: [] }; }
    if (m > n) { return null; }
    var k = 0, x; for (x = 0; x < n && k < m; x++) { if (tl.charAt(x) === q.charAt(k)) { k++; } }
    if (k < m) { return null; }
    var M = [], F = [], i, j;
    for (i = 0; i < m; i++) { M.push(new Float64Array(n).fill(NEG)); F.push(new Int16Array(n).fill(-2)); }
    for (i = 0; i < m; i++) {
      var g = NEG, gk = -1;
      for (j = 0; j < n; j++) {
        if (i > 0 && j >= 2) {
          var ext = g > NEG ? g - S_GAP1 : NEG, st = M[i - 1][j - 2] > NEG ? M[i - 1][j - 2] - S_GAP0 : NEG;
          if (st >= ext) { g = st; gk = j - 2; } else { g = ext; }
        }
        if (tl.charAt(j) !== q.charAt(i)) { continue; }
        var base = S_MATCH + bon[j];
        if (i === 0) { M[0][j] = base - Math.min(j, 12) * 0.5; F[0][j] = -2; continue; }
        var cons = j >= 1 && M[i - 1][j - 1] > NEG ? M[i - 1][j - 1] + S_CONS + bon[j] * 0.25 : NEG;
        if (cons === NEG && g === NEG) { continue; }
        if (cons >= g) { M[i][j] = cons + base; F[i][j] = -1; } else { M[i][j] = g + base; F[i][j] = gk; }
      }
    }
    var best = NEG, bj = -1;
    for (j = 0; j < n; j++) { if (M[m - 1][j] > best) { best = M[m - 1][j]; bj = j; } }
    if (bj < 0) { return null; }
    var pos = new Array(m); j = bj;
    for (i = m - 1; i >= 0; i--) { pos[i] = j; if (i > 0) { j = F[i][j] === -1 ? j - 1 : F[i][j]; } }
    var sc = best;
    if (tl === q) { sc += 24; } else if (tl.indexOf(q) === 0) { sc += 10; }
    sc -= Math.min(8, (n - m) * 0.08);
    return { score: Math.max(1, sc), positions: pos };
  }
  /* best fuzzy match of a (possibly multi-word) query in a text: {score, positions} or null.
   * Every word must match as a letter subsequence; words may appear in any order. */
  function match(query, text) {
    text = String(text == null ? '' : text);
    /* in the app the shared scorer (js/pf-fuzzy.js, same numbers as lib/Domain/Fuzzy.php) decides */
    if (root.PFFuzzy && String(query || '').trim()) {
      var fm = root.PFFuzzy.match(query, [text]);
      if (!fm) { return null; }
      var ps = []; (fm.ranges[0] || []).forEach(function (r) { for (var k = r[0]; k < r[1]; k++) { ps.push(k); } });
      return { score: Math.max(fm.score, 0.01), positions: ps };
    }
    var tokens = fold(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) { return { score: 1, positions: [] }; }
    var tl = fold(text), bon = bonuses(text), total = 0, pos = [];
    for (var i = 0; i < tokens.length; i++) {
      var r = matchOne(tokens[i], tl, bon);
      if (!r) { return null; }
      total += r.score; pos = pos.concat(r.positions);
    }
    pos = pos.filter(function (p, k, a) { return a.indexOf(p) === k; }).sort(function (a, b) { return a - b; });
    return { score: total, positions: pos };
  }
  PAL.match = match;
  /* number: 0 = no match, higher is better. An empty query matches everything with 1. */
  PAL.score = function (query, text) { var r = match(query, text); return r ? r.score : 0; };
  /* [[text, matched]] runs from matched positions, for highlighting */
  function highlight(text, positions) {
    text = String(text == null ? '' : text);
    var set = {}; (positions || []).forEach(function (p) { set[p] = 1; });
    var out = [], cur = '', state = false;
    for (var i = 0; i < text.length; i++) {
      var m = !!set[i];
      if (m !== state && cur) { out.push([cur, state]); cur = ''; }
      state = m; cur += text.charAt(i);
    }
    if (cur) { out.push([cur, state]); }
    return out;
  }
  PAL.highlight = highlight;

  /* ------------------------------------------------------------------ pure: shortcut text, ranking, state machine */
  var MAC = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Enter: '↵', Up: '↑', Down: '↓', Left: '←', Right: '→', Esc: 'Esc', Tab: '⇥', Backspace: '⌫' };
  var WIN = { Mod: 'Ctrl', Shift: 'Shift', Alt: 'Alt', Ctrl: 'Ctrl', Enter: '↵', Up: '↑', Down: '↓', Left: '←', Right: '→', Esc: 'Esc', Tab: 'Tab', Backspace: '⌫' };
  /* 'Mod+K' | 'g i' | ['Mod','K'] -> display tokens */
  function formatShortcut(keys, mac) {
    var arr = Array.isArray(keys) ? keys : String(keys == null ? '' : keys).split(/[+\s]+/).filter(Boolean);
    var map = mac ? MAC : WIN;
    return arr.map(function (k) { return map[k] || (k.length === 1 ? k.toUpperCase() : k); });
  }
  PAL.formatShortcut = formatShortcut;

  function keyOf(it) { return (it.group || '') + ':' + (it.id != null ? it.id : it.title); }
  PAL.keyOf = keyOf;

  /* items + query -> ordered groups [{group, items:[{item, score, positions, field}]}] (local items only).
   * o {recent:[items], cap:{group:n}}. Empty query: recent first, then every group in order, items in given order.
   * With a query: items sorted by score; recently used ones get a small boost. */
  function rank(items, query, o) {
    o = o || {};
    var caps = Object.assign({}, CAPS, o.cap || {}), recentKeys = {}, q = String(query || '').trim();
    (o.recent || []).forEach(function (r, i) { recentKeys[(r._from || r.group) + ':' + (r.id != null ? r.id : r.title)] = i + 1; });
    var by = {};
    items.forEach(function (it, order) {
      var g = it.group || 'actions';
      if (!q) { (by[g] = by[g] || []).push({ item: it, score: 1, positions: [], order: order }); return; }
      var best = null;
      [['title', it.title, 1], ['keywords', it.keywords, 0.72], ['subtitle', it.subtitle, 0.4]].forEach(function (c) {
        if (!c[1]) { return; }
        var r = match(q, c[1]);
        /* a loose subsequence spread over a long subtitle is noise: keywords and subtitles need a tight match */
        if (r && c[0] !== 'title' && root.PFFuzzy && r.score < 2.5 * q.replace(/\s+/g, '').length) { r = null; }
        if (r && (!best || r.score * c[2] > best.score)) { best = { score: r.score * c[2], positions: c[0] === 'title' ? r.positions : [], field: c[0] }; }
      });
      if (!best) { return; }
      var rk = recentKeys[keyOf(it)];
      if (rk) { best.score += 6 - rk * 0.3; }
      (by[g] = by[g] || []).push({ item: it, score: best.score, positions: best.positions, field: best.field, order: order });
    });
    var groups = [];
    if (!q && (o.recent || []).length) { groups.push({ group: 'recent', items: o.recent.slice(0, caps.recent).map(function (it) { return { item: it, score: 1, positions: [], order: 0 }; }) }); }
    GROUPS.forEach(function (g) {
      if (g === 'recent' || !by[g]) { return; }
      var list = by[g];
      if (q) { list.sort(function (a, b) { return b.score - a.score || a.order - b.order; }); }
      groups.push({ group: g, items: list.slice(0, caps[g] || 8) });
    });
    Object.keys(by).forEach(function (g) { if (GROUPS.indexOf(g) < 0) { groups.push({ group: g, items: by[g].slice(0, 8) }); } });
    return groups;
  }
  PAL.rank = rank;

  /* merge async search hits (array of items, or {group:[items]}) into ranked groups, de-duplicated by group+id and by group+title */
  function mergeAsync(groups, hits, query) {
    var list = [];
    if (Array.isArray(hits)) { list = hits; } else if (hits && typeof hits === 'object') { Object.keys(hits).forEach(function (g) { (hits[g] || []).forEach(function (it) { list.push(Object.assign({ group: g }, it)); }); }); }
    var seen = {}, out = groups.map(function (g) { return { group: g.group, items: g.items.slice() }; });
    out.forEach(function (g) { g.items.forEach(function (e) { seen[keyOf(e.item)] = 1; seen[g.group + '#' + fold(e.item.title)] = 1; }); });
    list.forEach(function (raw, order) {
      if (!raw || raw.title == null) { return; }
      var it = Object.assign({}, raw); it.group = it.group || 'documents';
      var k = keyOf(it), kt = it.group + '#' + fold(it.title);
      if (seen[k] || seen[kt]) { return; }
      seen[k] = seen[kt] = 1;
      var r = query ? match(query, it.title) : null;
      var g = out.filter(function (x) { return x.group === it.group; })[0];
      if (!g) {
        g = { group: it.group, items: [] };
        var at = GROUPS.indexOf(it.group), pos = out.length;
        for (var i = 0; i < out.length; i++) { var gi = GROUPS.indexOf(out[i].group); if (gi > at || gi < 0) { pos = i; break; } }
        out.splice(pos, 0, g);
      }
      g.items.push({ item: it, score: r ? r.score : 0, positions: r ? r.positions : [], order: 1000 + order, remote: true });
    });
    return out.map(function (g) { return { group: g.group, items: g.items.slice(0, (CAPS[g.group] || 8) + (g.group === 'documents' ? 2 : 0)) }; });
  }
  PAL.mergeAsync = mergeAsync;
  function flatten(groups) { var f = []; groups.forEach(function (g) { g.items.forEach(function (e) { f.push({ group: g.group, e: e }); }); }); return f; }
  PAL.flatten = flatten;

  function wrapi(v, n) { return n ? ((v % n) + n) % n : -1; }
  /* keyboard state machine. st {idx, showKeys}, ctx {count, groupStarts:[flat index of each group's first item], emptyQuery}
   * -> {idx, showKeys, fx, prevent}: fx null | 'run' | 'close' | 'toggle-keys' | 'keys-off' */
  function navKey(st, ev, ctx) {
    var n = ctx.count, i = st.idx, key = ev.key, ctrl = ev.ctrlKey || ev.metaKey, out = { idx: i, showKeys: st.showKeys, fx: null, prevent: false };
    if (st.showKeys) {
      if (key === 'Escape') { out.showKeys = false; out.fx = 'keys-off'; out.prevent = true; }
      return out;
    }
    if (key === 'ArrowDown' || (ctrl && (key === 'n' || key === 'N') && !ev.altKey)) { out.idx = i < 0 ? 0 : wrapi(i + 1, n); out.prevent = true; }
    else if (key === 'ArrowUp' || (ctrl && (key === 'p' || key === 'P') && !ev.altKey)) { out.idx = i < 0 ? n - 1 : wrapi(i - 1, n); out.prevent = true; }
    else if (key === 'PageDown') { out.idx = Math.min(n - 1, i + 6); out.prevent = true; }
    else if (key === 'PageUp') { out.idx = Math.max(0, i - 6); out.prevent = true; }
    else if (key === 'Tab') {
      var gs = ctx.groupStarts || [];
      if (gs.length) {
        var cur = 0; gs.forEach(function (s, k) { if (s <= i) { cur = k; } });
        out.idx = gs[wrapi(cur + (ev.shiftKey ? -1 : 1), gs.length)];
      }
      out.prevent = true;
    }
    else if (key === 'Enter') { out.fx = i >= 0 ? 'run' : null; out.prevent = true; }
    else if (key === 'Escape') { out.fx = 'close'; out.prevent = true; }
    else if (key === '?' && ctx.emptyQuery) { out.showKeys = true; out.fx = 'toggle-keys'; out.prevent = true; }
    return out;
  }
  PAL.navKey = navKey;

  /* ------------------------------------------------------------------ DOM */
  function mkL(t) {
    return function (key, p) {
      var s = null;
      if (typeof t === 'function') { try { s = t(key, p); } catch (e) { s = null; } }
      if (s == null || s === '' || s === key) { var f = PAL.STRINGS.en[key]; s = f != null ? String(f).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }) : key; }
      return s;
    };
  }
  PAL.mkL = mkL;
  function h(tag, a) {
    var el = doc.createElement(tag);
    if (a) {
      Object.keys(a).forEach(function (k) {
        var v = a[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { el.className = v; } else if (k === 'text') { el.textContent = v; } else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (s) { el.style.setProperty(s, v[s]); }); } else if (k.slice(0, 2) === 'on' && typeof v === 'function') { el.addEventListener(k.slice(2), v); } else { el.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { add(el, arguments[i]); }
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) { return el; }
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return el; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    return el;
  }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function isMac() { return /Mac|iPhone|iPad/.test((root.navigator && (root.navigator.platform || root.navigator.userAgent)) || ''); }
  function hueOf(s) { var x = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) { x = (x * 31 + s.charCodeAt(i)) % 360; } return x; }
  function initials(name) { var w = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); }
  function iconFn(opts) {
    return function (name, size) {
      var f = opts.icon || (root.PFNav && root.PFNav.icon) || (root.PF && root.PF.icon);
      if (f) { try { return f(name, size); } catch (e) { /* fall through */ } }
      return h('span', { class: 'pf-pal-noico', 'aria-hidden': 'true' });
    };
  }
  var GROUP_ICON = { navigation: 'chevronr', actions: 'bolt', documents: 'file', correspondents: 'user', saved: 'pin', recent: 'clock' };

  function mount(opts) {
    if (!doc) { throw new Error('PFPalette.mount needs a DOM'); }
    opts = opts || {};
    var L = mkL(opts.t), I = iconFn(opts), uid = ++UID, pfx = 'pf-pal-' + uid, mac = isMac();
    var state = { open: false, q: '', groups: [], flat: [], idx: 0, showKeys: false, loading: false, error: false, seq: 0, items: [], recent: [], asyncHits: null, asyncQ: '' };
    var cleanups = [], prevFocus = null, destroyed = false, searchT = 0, liveT = 0, hideT = 0, mem = [];
    function on(t, ev, fn, o) { t.addEventListener(ev, fn, o); cleanups.push(function () { t.removeEventListener(ev, fn, o); }); }
    var storage = opts.storage || { get: function () { return mem; }, set: function (v) { mem = v; } };

    /* ---------- DOM */
    function hint(keys, label) { return h('span', { class: 'pf-pal-hint' }, formatShortcut(keys, mac).map(function (k) { return h('kbd', { text: k }); }), h('span', { text: label })); }
    var input = h('input', { type: 'text', class: 'pf-pal-input', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': pfx + '-lb', 'aria-autocomplete': 'list', 'aria-haspopup': 'listbox', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go', placeholder: L('pl_ph'), 'aria-label': L('pl_title') });
    var keysBtn = h('button', { type: 'button', class: 'pf-pal-kb', 'aria-label': L('pl_keys_btn'), title: L('pl_keys_btn'), 'aria-pressed': 'false', onclick: function () { toggleKeys(); input.focus(); } }, I('keyboard', 17));
    var escKbd = h('button', { type: 'button', class: 'pf-pal-esc', 'aria-label': L('pl_close'), onclick: function () { close(); } }, 'Esc');
    var spin = h('span', { class: 'pf-pal-spin', 'aria-hidden': 'true', hidden: true });
    var head = h('div', { class: 'pf-pal-head' }, I('search', 19), input, spin, keysBtn, escKbd);
    var list = h('div', { class: 'pf-pal-list', id: pfx + '-lb', role: 'listbox', 'aria-label': L('pl_title') });
    var keysPane = h('div', { class: 'pf-pal-keys', hidden: true });
    var body = h('div', { class: 'pf-pal-body' }, list, keysPane);
    var foot = h('div', { class: 'pf-pal-foot', 'aria-hidden': 'true' },
      hint(['Up', 'Down'], L('pl_hint_move')), hint(['Enter'], L('pl_hint_open')), hint(['Tab'], L('pl_hint_group')), hint(['?'], L('pl_hint_keys')), hint(['Esc'], L('pl_hint_close')));
    var live = h('div', { class: 'pf-pal-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    var dlg = h('div', { class: 'pf-pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('pl_title'), tabindex: '-1' }, head, body, foot, live);
    var bd = h('div', { class: 'pf-pal-bd', onclick: function () { close(); } });
    var rootEl = h('div', { class: 'pf-pal-root', hidden: true }, bd, dlg);
    doc.body.appendChild(rootEl);

    /* inherit the page's colour scheme like PFNav does: copy it from a mounted nav, else compute it */
    function scheme() {
      var navRoot = doc.querySelector('.pf-nav-root[data-pf-theme]');
      if (navRoot) { rootEl.setAttribute('data-pf-theme', navRoot.getAttribute('data-pf-theme')); rootEl.setAttribute('data-scheme', navRoot.getAttribute('data-scheme') || 'light'); return; }
      var dark = root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches, bg = '';
      try { bg = root.getComputedStyle(doc.body).getPropertyValue('--color-main-background'); } catch (e) { bg = ''; }
      var lum = root.PFNav && root.PFNav.luminance ? root.PFNav.luminance(bg) : null;
      rootEl.setAttribute('data-pf-theme', 'auto'); rootEl.setAttribute('data-scheme', (lum != null ? lum < 0.45 : dark) ? 'dark' : 'light');
    }

    /* ---------- data */
    function loadRecent() {
      var r; try { r = storage.get(); } catch (e) { r = []; }
      return Promise.resolve(r).then(function (v) { state.recent = Array.isArray(v) ? v : []; }).catch(function () { state.recent = []; });
    }
    function remember(it) {
      var slim = { id: it.id, group: it.group, title: it.title, subtitle: it.subtitle, icon: it.icon, shortcut: it.shortcut, keywords: it.keywords };
      var k = keyOf(slim);
      state.recent = [slim].concat(state.recent.filter(function (r) { return keyOf(r) !== k; })).slice(0, 8);
      try { storage.set(state.recent.slice()); } catch (e) { /* ignore */ }
    }
    function localItems() {
      var items = [];
      try { items = (typeof opts.getItems === 'function' ? opts.getItems() : []) || []; } catch (e) { items = []; }
      return items.filter(function (it) { return it && it.title != null; });
    }
    function recentItems() {
      var fresh = {}; state.items.forEach(function (it) { fresh[keyOf(it)] = it; });
      return state.recent.map(function (r) { var src = fresh[keyOf(r)] || r; return Object.assign({}, src, { group: 'recent', _from: r.group }); });
    }
    function compute() {
      var q = input.value.trim();
      state.q = q;
      state.groups = rank(state.items, q, { recent: recentItems() });
      if (state.asyncHits && state.asyncQ === q) { state.groups = mergeAsync(state.groups, state.asyncHits, q); }
      state.flat = flatten(state.groups);
      state.idx = state.flat.length ? 0 : -1;
      render();
      announceCount();
    }
    function scheduleSearch() {
      clearTimeout(searchT);
      var q = input.value.trim();
      state.asyncHits = null; state.error = false; state.seq++;
      if (typeof opts.search !== 'function' || q.length < 2) { state.loading = false; spin.hidden = true; return; }
      state.loading = true; spin.hidden = false;
      searchT = setTimeout(function () {
        var seq = ++state.seq, pr;
        try { pr = opts.search(q); } catch (e) { pr = Promise.reject(e); }
        Promise.resolve(pr).then(function (hits) {
          if (seq !== state.seq || destroyed || input.value.trim() !== q) { return; }
          state.loading = false; spin.hidden = true; state.asyncHits = hits; state.asyncQ = q;
          var cur = state.flat[state.idx], prevKey = cur ? keyOf(cur.e.item) : null, prevGroup = cur ? cur.group : null;
          state.groups = mergeAsync(rank(state.items, q, { recent: [] }), hits, q); state.flat = flatten(state.groups);
          var f = prevKey ? state.flat.findIndex(function (x) { return x.group === prevGroup && keyOf(x.e.item) === prevKey; }) : -1;
          state.idx = state.flat.length ? Math.max(0, f) : -1;
          render(); announceCount();
        }).catch(function () { if (seq !== state.seq || destroyed) { return; } state.loading = false; spin.hidden = true; state.error = true; render(); });
      }, 140);
    }
    function announceCount() {
      clearTimeout(liveT);
      liveT = setTimeout(function () { var n = state.flat.length; live.textContent = ''; live.textContent = n ? L('pl_n_results', { n: n }) : L('pl_no_results'); }, 350);
    }

    /* ---------- render */
    function optId(i) { return pfx + '-o' + i; }
    function render() {
      list.innerHTML = '';
      var i = 0, any = false;
      state.groups.forEach(function (g, gi) {
        if (!g.items.length) { return; }
        any = true;
        var gid = pfx + '-g' + gi;
        var sec = h('div', { class: 'pf-pal-g', role: 'group', 'aria-labelledby': gid });
        sec.appendChild(h('div', { class: 'pf-pal-gh', id: gid }, h('span', { text: L('pl_g_' + g.group) }), h('i', { text: String(g.items.length) })));
        g.items.forEach(function (e) {
          var it = e.item, idx = i++, kind = it._from || it.group;
          var lead;
          if (kind === 'correspondents' && !it.icon) { lead = h('span', { class: 'pf-pal-av', style: { '--h': hueOf(it.title) }, text: initials(it.title) }); } else { lead = h('span', { class: 'pf-pal-tile', 'data-g': kind }, I(it.icon || GROUP_ICON[kind] || 'file', 18)); }
          var title = h('span', { class: 'pf-pal-t' });
          highlight(it.title, e.positions).forEach(function (p) { title.appendChild(p[1] ? h('mark', { text: p[0] }) : doc.createTextNode(p[0])); });
          var right = h('span', { class: 'pf-pal-r' });
          if (it.shortcut) { formatShortcut(it.shortcut, mac).forEach(function (k) { right.appendChild(h('kbd', { text: k })); }); } else if (it.hint) { right.appendChild(h('span', { class: 'pf-pal-hintt', text: it.hint })); }
          sec.appendChild(h('div', { class: 'pf-pal-o' + (idx === state.idx ? ' is-active' : ''), role: 'option', id: optId(idx), 'aria-selected': String(idx === state.idx), 'data-i': idx, style: { '--i': Math.min(idx, 12) },
            onpointermove: function () { if (state.idx !== idx) { state.idx = idx; paintActive(false); } }, onclick: function () { state.idx = idx; run(); } },
          lead, h('span', { class: 'pf-pal-tx' }, title, it.subtitle ? h('small', { text: it.subtitle }) : null), right, h('span', { class: 'pf-pal-go', 'aria-hidden': 'true' }, I('enter', 15))));
        });
        list.appendChild(sec);
      });
      if (!any) {
        if (state.loading) { list.appendChild(h('div', { class: 'pf-pal-empty' }, h('span', { class: 'pf-pal-sk' }), h('span', { class: 'pf-pal-sk' }), h('span', { class: 'pf-pal-sk' }), h('small', { text: L('pl_searching') }))); }
        else if (state.error) { list.appendChild(h('div', { class: 'pf-pal-empty' }, I('alert', 26), h('b', { text: L('pl_search_error') }))); }
        else { list.appendChild(h('div', { class: 'pf-pal-empty' }, emptyArt(), h('b', { text: L('pl_empty', { q: state.q }) }), h('small', { text: L('pl_empty_d') }))); }
      } else if (state.error) { list.appendChild(h('div', { class: 'pf-pal-note' }, I('alert', 15), h('span', { text: L('pl_search_error') }))); }
      else if (state.loading) { list.appendChild(h('div', { class: 'pf-pal-note' }, h('span', { class: 'pf-pal-spin is-inline', 'aria-hidden': 'true' }), h('span', { text: L('pl_searching') }))); }
      paintActive(false);
    }
    function emptyArt() {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 96 64'); s.setAttribute('class', 'pf-pal-empty-art'); s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<circle cx="42" cy="30" r="16"/><path d="M54 42l14 14"/><path d="M36 30h12" class="pf-pal-ea-d"/><path d="M80 12l1.4 3.6L85 17l-3.6 1.4L80 22l-1.4-3.6L75 17l3.6-1.4z" class="pf-pal-ea-s"/>';
      return s;
    }
    function paintActive(scroll) {
      var nodes = list.querySelectorAll('.pf-pal-o');
      Array.prototype.forEach.call(nodes, function (n) { var a = +n.getAttribute('data-i') === state.idx; n.classList.toggle('is-active', a); n.setAttribute('aria-selected', String(a)); if (a && scroll) { reveal(n); } });
      if (state.idx >= 0 && state.flat.length) { input.setAttribute('aria-activedescendant', optId(state.idx)); } else { input.removeAttribute('aria-activedescendant'); }
    }
    /* keep the active row visible; when it is the first of its group the sticky group header is brought along */
    function reveal(n) {
      var c = body, top = c.scrollTop, bot = top + c.clientHeight;
      var first = n.previousElementSibling && n.previousElementSibling.classList.contains('pf-pal-gh');
      var nt = first ? n.parentNode.offsetTop : n.offsetTop + (n.parentNode.offsetTop || 0), nb = n.offsetTop + (n.parentNode.offsetTop || 0) + n.offsetHeight;
      if (nt < top + 30) { c.scrollTop = Math.max(0, nt - (first ? 0 : 34)); } else if (nb > bot) { c.scrollTop = nb - c.clientHeight + 8; }
    }
    function groupStarts() { var s = [], i = 0; state.groups.forEach(function (g) { if (g.items.length) { s.push(i); i += g.items.length; } }); return s; }

    /* ---------- cheat sheet */
    function shortcutList() {
      if (Array.isArray(opts.shortcuts) && opts.shortcuts.length) { return opts.shortcuts; }
      return [
        { group: L('pl_k_global'), keys: ['Mod', 'K'], label: L('pl_k_palette') },
        { group: L('pl_k_palette_g'), keys: ['Up', 'Down'], label: L('pl_k_move') }, { group: L('pl_k_palette_g'), keys: ['Enter'], label: L('pl_k_run') },
        { group: L('pl_k_palette_g'), keys: ['Tab'], label: L('pl_k_group') }, { group: L('pl_k_palette_g'), keys: ['?'], label: L('pl_k_keys') }, { group: L('pl_k_palette_g'), keys: ['Esc'], label: L('pl_k_close') }
      ];
    }
    function renderKeys() {
      keysPane.innerHTML = '';
      keysPane.appendChild(h('div', { class: 'pf-pal-kh' }, h('button', { type: 'button', class: 'pf-pal-back', onclick: function () { toggleKeys(false); input.focus(); } }, I('back', 16), h('span', { text: L('pl_back') })), h('b', { text: L('pl_shortcuts') })));
      var by = {}, order = [];
      shortcutList().forEach(function (s) { var g = s.group != null ? s.group : (s.groupKey ? L(s.groupKey) : ''); if (!by[g]) { by[g] = []; order.push(g); } by[g].push(s); });
      order.forEach(function (g) {
        var sec = h('section', { class: 'pf-pal-ks' }, g ? h('h3', { class: 'pf-pal-gh', text: g }) : null);
        by[g].forEach(function (s) {
          var keys = Array.isArray(s.keys) || typeof s.keys === 'string' ? formatShortcut(s.keys, mac) : [];
          sec.appendChild(h('div', { class: 'pf-pal-kr' }, h('span', { text: s.label != null ? s.label : (s.labelKey ? L(s.labelKey) : '') }), h('span', { class: 'pf-pal-kk' }, keys.map(function (k) { return h('kbd', { text: k }); }))));
        });
        keysPane.appendChild(sec);
      });
    }
    function toggleKeys(v) {
      state.showKeys = v == null ? !state.showKeys : v;
      if (state.showKeys) { renderKeys(); }
      keysPane.hidden = !state.showKeys; list.hidden = state.showKeys;
      keysBtn.setAttribute('aria-pressed', String(state.showKeys));
      dlg.classList.toggle('is-keys', state.showKeys);
      if (state.showKeys) { input.removeAttribute('aria-activedescendant'); } else { paintActive(false); }
    }

    /* ---------- run / open / close */
    function run() {
      var cur = state.flat[state.idx]; if (!cur) { return; }
      var it = Object.assign({}, cur.e.item);
      if (it._from) { it.group = it._from; }
      delete it._from;
      remember(it);
      close();
      if (typeof opts.onRun === 'function') { try { opts.onRun(it); } catch (e) { if (root.console) { root.console.error(e); } } }
    }
    function open() {
      if (state.open || destroyed) { return; }
      state.open = true;
      prevFocus = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
      clearTimeout(hideT);
      scheme();
      state.items = localItems();
      input.value = ''; state.asyncHits = null; state.q = ''; toggleKeys(false);
      rootEl.hidden = false; rootEl.classList.remove('is-closing');
      compute();
      loadRecent().then(function () { if (state.open && !input.value) { compute(); } });
      void rootEl.offsetWidth;
      rootEl.classList.add('is-open');
      input.focus({ preventScroll: true });
      body.scrollTop = 0;
      doc.documentElement.classList.add('pf-pal-lock');
    }
    function close() {
      if (!state.open) { return; }
      state.open = false; state.seq++; clearTimeout(searchT); clearTimeout(liveT);
      spin.hidden = true;
      rootEl.classList.remove('is-open');
      if (reduced()) { rootEl.hidden = true; } else { rootEl.classList.add('is-closing'); hideT = setTimeout(function () { if (!state.open) { rootEl.hidden = true; rootEl.classList.remove('is-closing'); } }, 190); }
      doc.documentElement.classList.remove('pf-pal-lock');
      var pf = prevFocus; prevFocus = null;
      if (pf && pf.focus && doc.contains(pf)) { pf.focus({ preventScroll: true }); }
    }
    function toggle() { if (state.open) { close(); } else { open(); } }

    /* ---------- events */
    on(input, 'input', function () { if (state.showKeys) { toggleKeys(false); } compute(); scheduleSearch(); });
    on(dlg, 'keydown', function (e) {
      if (e.isComposing) { return; }
      if (e.key === 'Tab' && state.showKeys) { return; }
      var r = navKey({ idx: state.idx, showKeys: state.showKeys }, e, { count: state.flat.length, groupStarts: groupStarts(), emptyQuery: !input.value });
      if (r.prevent) { e.preventDefault(); e.stopPropagation(); }
      if (r.fx === 'toggle-keys') { toggleKeys(true); return; }
      if (r.fx === 'keys-off') { toggleKeys(false); return; }
      if (r.fx === 'close') { close(); return; }
      if (r.fx === 'run') { run(); return; }
      if (r.idx !== state.idx) { state.idx = r.idx; paintActive(true); }
    });
    on(doc, 'keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); e.stopPropagation(); toggle(); }
    }, true);
    on(doc, 'focusin', function (e) { if (state.open && !dlg.contains(e.target)) { input.focus({ preventScroll: true }); } });

    return {
      open: open, close: close, toggle: toggle, showKeys: function () { if (state.open) { toggleKeys(true); } },
      isOpen: function () { return state.open; },
      destroy: function () {
        destroyed = true; clearTimeout(searchT); clearTimeout(liveT); clearTimeout(hideT);
        cleanups.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
        if (rootEl.parentNode) { rootEl.parentNode.removeChild(rootEl); }
        doc.documentElement.classList.remove('pf-pal-lock');
      }
    };
  }
  PAL.mount = mount;

  if (typeof module !== 'undefined' && module.exports) { module.exports = PAL; } else { root.PFPalette = PAL; }
})(typeof window !== 'undefined' ? window : globalThis);
