/* Paperflow - navigation (PFNav): one slim sticky bar with five plain tabs, a search icon (opens the command palette) and a "+" menu;
 * on phones a bottom bar with four tabs and the "+" in the middle. No dropdowns, no bell, no toggles. Self-contained, no build step.
 * Browser: window.PFNav. Node: require() gives the pure helpers (tests/frontend/nav-palette.test.js). Docs: docs/dev/nav-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var NAV = {};
  var UID = 0;

  /* ------------------------------------------------------------------ routes (pure) */
  NAV.TABS = [
    { id: 'inbox', icon: 'inbox', badge: true }, { id: 'review', icon: 'review', badge: true }, { id: 'archive', icon: 'archive' },
    { id: 'insights', icon: 'chart' }, { id: 'settings', icon: 'settings' }
  ];
  NAV.PHONE_TABS = ['inbox', 'review', 'archive', 'insights'];
  NAV.INSIGHTS = ['overview', 'changes', 'thread', 'pieces', 'promises', 'paid', 'safecopy', 'radar', 'money', 'income', 'flow', 'payrun', 'binder', 'subscriptions', 'warranties', 'expiry', 'trail', 'tempo', 'tax', 'expenses', 'savings', 'year', 'retention'];
  NAV.SETTINGS = ['general', 'spaces', 'rules', 'scanning', 'mailin', 'guide', 'about'];
  /* hashes of earlier versions keep working: they redirect to their new place */
  NAV.LEGACY = { overview: 'insights', cashflow: 'insights/money', subscriptions: 'insights/subscriptions', warranties: 'insights/warranties', tax: 'insights/tax', rules: 'settings/rules' };

  function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  /* '#insights/tax' -> {page:'insights', sub:'tax', canonical:'insights/tax', redirect:false}; unknown hashes open the inbox */
  function resolveHash(hash) {
    var h = String(hash == null ? '' : hash).replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
    var out = function (page, sub, arg, canonical) { return { page: page, sub: sub || null, arg: arg == null ? null : arg, canonical: canonical, redirect: canonical !== h && !(h === '' && canonical === 'inbox') }; };
    if (!h) { return out('inbox', null, null, 'inbox'); }
    if (h === 'settings/extensions' || h === 'modules/browser_ocr') { return out('settings', 'scanning', null, 'settings/scanning'); }
    var m = /^doc\/(\d+)$/.exec(h);
    if (m) { return out('doc', null, +m[1], h); }
    m = /^asn\/(\d{1,10})$/.exec(h);
    if (m) { return out('asn', null, +m[1], h); }
    m = /^case\/(\d{1,10})$/.exec(h);
    if (m) { return out('case', null, +m[1], h); }
    if (h === 'cases' || h === 'cases/new') { return out('cases', h === 'cases/new' ? 'new' : null, null, h); }
    m = /^c\/(.+)$/.exec(h);
    if (m) { return out('sender', null, safeDecode(m[1]), h); }
    m = /^v\/([A-Za-z0-9_-]+)$/.exec(h);
    if (m) { return out('view', null, m[1], h); }
    m = /^modules\/([a-z][a-z0-9_]{0,39})$/.exec(h);
    if (m) { return out('module', null, m[1], h); }
    var parts = h.split('/'), head = parts[0].toLowerCase(), sub = (parts[1] || '').toLowerCase();
    if (NAV.LEGACY[head] && parts.length === 1) { var l = NAV.LEGACY[head].split('/'); return out(l[0], l[1] || 'overview', null, NAV.LEGACY[head]); }
    if (head === 'insights') { var s = NAV.INSIGHTS.indexOf(sub) >= 0 ? sub : 'overview'; return out('insights', s, null, s === 'overview' ? 'insights' : 'insights/' + s); }
    if (head === 'settings') { var s2 = NAV.SETTINGS.indexOf(sub) >= 0 ? sub : 'general'; return out('settings', s2, null, s2 === 'general' ? 'settings' : 'settings/' + s2); }
    if (head === 'inbox' || head === 'review' || head === 'archive') { return out(head, null, null, head); }
    return out('inbox', null, null, 'inbox');
  }
  NAV.resolveHash = resolveHash;
  /* which top-level tab lights up for a resolved route */
  function tabFor(r) {
    if (!r) { return null; }
    if (r.page === 'module') { return 'settings'; }
    if (r.page === 'sender' || r.page === 'view' || r.page === 'cases' || r.page === 'case') { return 'archive'; }
    return NAV.TABS.some(function (x) { return x.id === r.page; }) ? r.page : null;
  }
  NAV.tabFor = tabFor;

  /* 0 / garbage -> '', 1..max -> '7', above -> '99+'. Accepts a number or {n}. */
  function formatBadge(v, max) {
    var n = v && typeof v === 'object' ? v.n : v;
    n = Math.floor(Number(n));
    max = max || 99;
    if (!isFinite(n) || n <= 0) { return ''; }
    return n > max ? max + '+' : String(n);
  }
  NAV.formatBadge = formatBadge;
  function badgeCount(v) { var n = Math.floor(Number(v && typeof v === 'object' ? v.n : v)); return isFinite(n) && n > 0 ? n : 0; }
  NAV.badgeCount = badgeCount;

  /* which entry of the + menu a key moves to (-1 = none yet) */
  function menuKey(index, key, count) {
    if (!count) { return { index: -1 }; }
    if (key === 'ArrowDown') { return { index: index < 0 ? 0 : (index + 1) % count }; }
    if (key === 'ArrowUp') { return { index: index < 0 ? count - 1 : (index - 1 + count) % count }; }
    if (key === 'Home') { return { index: 0 }; }
    if (key === 'End') { return { index: count - 1 }; }
    if (key === 'Escape') { return { index: index, close: true, focus: true }; }
    if (key === 'Tab') { return { index: index, close: true }; }
    return { index: index };
  }
  NAV.menuKey = menuKey;

  /* which scheme is really shown: 'dark' | 'light'. Explicit choice wins; "auto" reads the page background (Nextcloud theme), then the OS. */
  function luminance(css) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(css).trim()), r, g, b;
    if (m) { var x = m[1]; if (x.length === 3) { x = x.replace(/./g, '$&$&'); } r = parseInt(x.slice(0, 2), 16); g = parseInt(x.slice(2, 4), 16); b = parseInt(x.slice(4, 6), 16); } else {
      var q = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(css); if (!q) { return null; } r = +q[1]; g = +q[2]; b = +q[3];
    }
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  NAV.luminance = luminance;
  function resolveScheme(theme, bgCss, osDark) {
    if (theme === 'dark' || theme === 'light') { return theme; }
    var l = bgCss ? luminance(bgCss) : null;
    if (l != null) { return l < 0.45 ? 'dark' : 'light'; }
    return osDark ? 'dark' : 'light';
  }
  NAV.resolveScheme = resolveScheme;

  /* ------------------------------------------------------------------ icons */
  var ICONS = {
    inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z', review: 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', wallet: 'M4 7a2 2 0 0 1 2-2h12v4M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2zM16 14.5h.01',
    repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    briefcase: 'M4 7h16v13H4zM9 7V4h6v3M4 12h16', archive: 'M3 7h18v13H3zM3 7l2-4h14l2 4M9 12h6', rules: 'M4 6h10M4 12h6M4 18h12M17 4l3 3-3 3M14 15l3 3 3-3',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    plus: 'M12 5v14M5 12h14', upload: 'M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3', camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2', ask: 'M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 16.5h.01',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
    close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-11', chevron: 'M6 9l6 6 6-6', chevronr: 'M9 6l6 6-6 6',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z', auto: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v18M12 3a9 9 0 0 1 0 18',
    rows: 'M4 6h16M4 12h16M4 18h16', rowsc: 'M4 5h16M4 9h16M4 13h16M4 17h16M4 21h16', more: 'M5 12h.01M12 12h.01M19 12h.01', tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
    file: 'M14 3H6v18h12V7zM14 3v4h4', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', command: 'M9 9h6v6H9zM9 9V6a3 3 0 1 0-3 3h3M15 9V6a3 3 0 1 1 3 3h-3M9 15v3a3 3 0 1 1-3-3h3M15 15v3a3 3 0 1 0 3-3h-3',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z', pin: 'M12 17v5M8 3h8l-1 7 3 3v2H6v-2l3-3z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6', medical: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10', back: 'M19 12H5M12 19l-7-7 7-7', enter: 'M20 4v7a4 4 0 0 1-4 4H4M9 10l-5 5 5 5', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    download: 'M12 4v12M7 11l5 5 5-5M4 20h16', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', paid: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6',
    listen: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13', stop: 'M7 7h10v10H7z',
    id: 'M4 5h16v14H4zM8.5 9.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 17c.7-1.5 2-2.3 2.5-2.3S11 15.5 11.7 17M15 9.5h3M15 13h3'
  };
  function ico(name, size, cls) {
    var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    [['viewBox', '0 0 24 24'], ['width', size || 18], ['height', size || 18], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false'], ['class', 'pf-nav-ico' + (cls ? ' ' + cls : '')]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    var p = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[name] || ICONS.file);
    s.appendChild(p);
    return s;
  }
  NAV.icon = function (name, size) { return ico(name, size); };
  NAV.ICONS = ICONS;

  /* ------------------------------------------------------------------ tiny DOM */
  function add(el, c) {
    if (c == null || c === false) { return el; }
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return el; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    return el;
  }
  function h(tag, a) {
    var el = doc.createElement(tag);
    if (a) {
      Object.keys(a).forEach(function (k) {
        var v = a[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { el.className = v; } else if (k === 'text') { el.textContent = v; } else if (k.indexOf('on') === 0 && typeof v === 'function') { el.addEventListener(k.slice(2), v); } else { el.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { add(el, arguments[i]); }
    return el;
  }
  function interpolate(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  var FB = { nav_inbox: 'Inbox', nav_review: 'Review', nav_archive: 'Archive', nav_insights: 'Insights', nav_settings: 'Settings', nv_aria_main: 'Main navigation', nv_home: 'Paperflow home', nv_palette: 'Search',
    nv_add: 'Add', nv_add_upload: 'Upload files', nv_add_upload_d: 'From this device', nv_add_scan: 'Scan with phone', nv_add_scan_d: 'Pages become one clean PDF', nv_badge_sr: '{n} waiting', nv_badge_live: '{name}: {n} waiting' };
  function mkL(t) {
    return function (key, p) {
      var s = null;
      if (typeof t === 'function') { try { s = t(key, p); } catch (e) { s = null; } }
      if (s == null || s === '' || s === key) { s = FB[key] != null ? interpolate(FB[key], p) : key; }
      return s;
    };
  }
  NAV.mkL = mkL;
  function isMac() { return /Mac|iPhone|iPad/.test((root.navigator && (root.navigator.platform || root.navigator.userAgent)) || ''); }
  var FOCUSABLE = 'a[href],button:not([disabled])';

  /* ------------------------------------------------------------------ the component */
  function mount(host, opts) {
    if (!doc) { throw new Error('PFNav.mount needs a DOM'); }
    opts = opts || {};
    var L = mkL(opts.t), pfx = 'pf-nav-' + (++UID);
    var active = opts.active || null, badges = {}, theme = opts.theme || 'auto', density = opts.density || 'comfortable', destroyed = false, menuOpen = false;
    var mqDark = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : { matches: false };
    var cleanups = [], timers = [], tabEls = {}, phoneEls = {}, badgeEls = {};
    function on(t, ev, fn, o) { t.addEventListener(ev, fn, o); cleanups.push(function () { t.removeEventListener(ev, fn, o); }); }
    function later(fn, ms) { var x = setTimeout(fn, ms); timers.push(x); return x; }
    function emit(name, payload) { if (typeof opts.onAction === 'function') { try { opts.onAction(name, payload || {}); } catch (e) { if (root.console) { root.console.error(e); } } } }
    function go(id) { if (typeof opts.onNavigate === 'function') { opts.onNavigate(id); } }
    var reduced = function () { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); };

    host.classList.add('pf-nav-root');
    var layer = h('div', { class: 'pf-nav-layer' });
    doc.body.appendChild(layer);
    var live = h('div', { class: 'pf-nav-sr', 'aria-live': 'polite', 'aria-atomic': 'true' });
    layer.appendChild(live);
    function announce(msg) { live.textContent = ''; later(function () { live.textContent = msg; }, 30); }

    /* ---------- theme */
    function applyScheme() {
      var bg = '';
      try { bg = root.getComputedStyle(host).getPropertyValue('--color-main-background') || ''; } catch (e) { bg = ''; }
      var scheme = resolveScheme(theme, bg, mqDark.matches);
      [host, layer].forEach(function (n) { n.setAttribute('data-pf-theme', theme); n.setAttribute('data-scheme', scheme); n.setAttribute('data-density', density); });
    }
    function setTheme(v) { if (['light', 'dark', 'auto'].indexOf(v) < 0) { return; } theme = v; applyScheme(); }
    function setDensity(v) { if (['comfortable', 'compact'].indexOf(v) < 0) { return; } density = v; applyScheme(); later(place, 30); }
    if (mqDark.addEventListener) { on(mqDark, 'change', applyScheme); }
    var themeObs = null;
    if (root.MutationObserver) { themeObs = new MutationObserver(function () { if (theme === 'auto') { applyScheme(); } }); themeObs.observe(doc.body, { attributes: true, attributeFilter: ['data-themes', 'data-theme-dark', 'class', 'style'] }); }

    /* ---------- header */
    var gid = pfx + '-g';
    function logo() {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('class', 'pf-nav-logo'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
      s.innerHTML = '<defs><linearGradient id="' + gid + 'a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--pn-accent)"/><stop offset="1" stop-color="var(--pn-accent-2)"/></linearGradient>' +
        '<linearGradient id="' + gid + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--pn-accent-3)"/><stop offset="1" stop-color="var(--pn-accent)"/></linearGradient></defs>' +
        '<rect class="pf-nav-logo-s1" x="5" y="9" width="21" height="27" rx="5" fill="url(#' + gid + 'a)"/>' +
        '<rect class="pf-nav-logo-s2" x="8" y="6" width="21" height="27" rx="5" fill="url(#' + gid + 'a)"/>' +
        '<g class="pf-nav-logo-s3"><rect x="12" y="3" width="22" height="28" rx="5.5" fill="url(#' + gid + 'b)"/>' +
        '<path d="M17 12h12M17 17.5h12M17 23h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".92"/></g>';
      return s;
    }
    function plainClick(e) { return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1); }
    function link(id, cls, children) {
      var a = h('a', { class: cls, href: '#' + id, 'data-id': id, onclick: function (e) { if (!plainClick(e)) { return; } e.preventDefault(); closeMenu(); active = id; mark(); go(id); } });
      add(a, children);
      return a;
    }
    var brand = h('a', { class: 'pf-nav-brand', href: '#inbox', 'aria-label': L('nv_home'), onclick: function (e) { if (!plainClick(e)) { return; } e.preventDefault(); closeMenu(); active = 'inbox'; mark(); go('inbox'); } }, logo(), h('span', { class: 'pf-nav-word', text: opts.brand || 'Paperflow' }));
    var ind = h('span', { class: 'pf-nav-ind', 'aria-hidden': 'true' });
    var tabs = h('nav', { class: 'pf-nav-tabs', 'aria-label': L('nv_aria_main') });
    NAV.TABS.forEach(function (it) {
      var b = it.badge ? h('span', { class: 'pf-nav-badge', hidden: true, 'aria-hidden': 'true' }) : null;
      if (b) { badgeEls[it.id] = b; }
      var a = link(it.id, 'pf-nav-tab', [ico(it.icon, 18), h('span', { class: 'pf-nav-lbl', text: L('nav_' + it.id) }), b, it.badge ? h('span', { class: 'pf-nav-sr', 'data-sr': it.id }) : null]);
      tabEls[it.id] = a;
      tabs.appendChild(a);
    });
    tabs.appendChild(ind);

    var searchBtn = h('button', { type: 'button', class: 'pf-nav-iconb pf-nav-searchb', 'aria-label': L('nv_palette'), title: L('nv_palette') + ' (' + (isMac() ? '\u2318' : 'Ctrl') + ' K)', onclick: function () { closeMenu(); emit('palette'); } }, ico('search', 19), h('kbd', { class: 'pf-nav-kbd', 'aria-hidden': 'true', text: (isMac() ? '\u2318' : 'Ctrl') + ' K' }));
    var addBtn = h('button', { type: 'button', class: 'pf-nav-add', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': L('nv_add'), title: L('nv_add'), onclick: function () { toggleMenu(addBtn); } }, ico('plus', 20));
    var gear = h('a', { class: 'pf-nav-iconb pf-nav-gear', href: '#settings', 'aria-label': L('nav_settings'), title: L('nav_settings'), onclick: function (e) { if (!plainClick(e)) { return; } e.preventDefault(); closeMenu(); active = 'settings'; mark(); go('settings'); } }, ico('settings', 19));
    var header = h('header', { class: 'pf-nav-header' }, h('div', { class: 'pf-nav-inner' }, brand, tabs, h('div', { class: 'pf-nav-tools' }, searchBtn, gear, addBtn)));
    host.appendChild(header);

    /* ---------- + menu (two entries) */
    var MENU = [{ id: 'upload', icon: 'upload' }, { id: 'scan', icon: 'phone' }];
    var menu = h('div', { class: 'pf-nav-pop', role: 'menu', 'aria-label': L('nv_add'), hidden: true });
    var menuItems = MENU.map(function (m) {
      var b = h('button', { type: 'button', role: 'menuitem', class: 'pf-nav-item', tabindex: '-1', onclick: function () { closeMenu(true); emit(m.id, { source: 'add' }); } },
        h('span', { class: 'pf-nav-tile' }, ico(m.icon, 18)), h('span', { class: 'pf-nav-it' }, h('b', { text: L('nv_add_' + m.id) }), h('small', { text: L('nv_add_' + m.id + '_d') })));
      menu.appendChild(b);
      return b;
    });
    layer.appendChild(menu);
    var menuFrom = null;
    function toggleMenu(from) { if (menuOpen && menuFrom === from) { closeMenu(true); } else { openMenu(from); } }
    function openMenu(from) {
      menuFrom = from; menuOpen = true;
      menu.hidden = false;
      var r = from.getBoundingClientRect(), phone = !!(root.matchMedia && root.matchMedia('(max-width: 720px)').matches), w = Math.min(320, root.innerWidth - 16);
      menu.style.width = w + 'px';
      menu.style.left = Math.max(8, Math.min(root.innerWidth - w - 8, r.left + r.width / 2 - (phone ? w / 2 : w - 24))) + 'px';
      if (phone && from === phoneAdd) { menu.style.top = 'auto'; menu.style.bottom = (root.innerHeight - r.top + 12) + 'px'; menu.classList.add('is-up'); } else { menu.style.bottom = 'auto'; menu.style.top = (r.bottom + 10) + 'px'; menu.classList.remove('is-up'); }
      menu.classList.add('is-open');
      addBtn.setAttribute('aria-expanded', 'true'); phoneAdd.setAttribute('aria-expanded', 'true'); addBtn.classList.add('is-open'); phoneAdd.classList.add('is-open');
      later(function () { if (menuItems[0] && menuOpen) { menuItems[0].focus(); } }, 20);
    }
    function closeMenu(focusBack) {
      if (!menuOpen) { return; }
      menuOpen = false;
      menu.classList.remove('is-open'); menu.hidden = true;
      addBtn.setAttribute('aria-expanded', 'false'); phoneAdd.setAttribute('aria-expanded', 'false'); addBtn.classList.remove('is-open'); phoneAdd.classList.remove('is-open');
      if (focusBack && menuFrom) { menuFrom.focus(); }
    }
    on(menu, 'keydown', function (e) {
      var i = menuItems.indexOf(doc.activeElement), r = menuKey(i, e.key, menuItems.length);
      if (r.index !== i && r.index >= 0) { e.preventDefault(); menuItems[r.index].focus(); }
      if (r.close) { e.preventDefault(); closeMenu(!!r.focus); }
    });
    on(doc, 'pointerdown', function (e) { if (menuOpen && !menu.contains(e.target) && !addBtn.contains(e.target) && !phoneAdd.contains(e.target)) { closeMenu(false); } });
    on(root, 'keydown', function (e) { if (e.key === 'Escape' && menuOpen) { closeMenu(true); } });

    /* ---------- phone bottom bar: Inbox, Review, +, Archive, Insights */
    var pind = h('span', { class: 'pf-nav-tab-ind', 'aria-hidden': 'true' });
    var phoneAdd = h('button', { type: 'button', class: 'pf-nav-tab-add', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': L('nv_add'), onclick: function () { toggleMenu(phoneAdd); } }, ico('plus', 24));
    var bar = h('nav', { class: 'pf-nav-tabbar', 'aria-label': L('nv_aria_main') }, pind);
    NAV.PHONE_TABS.forEach(function (id, i) {
      if (i === 2) { bar.appendChild(h('span', { class: 'pf-nav-tab-slot' }, phoneAdd)); }
      var item = NAV.TABS.filter(function (x) { return x.id === id; })[0];
      var b = item.badge ? h('span', { class: 'pf-nav-badge', hidden: true, 'aria-hidden': 'true' }) : null;
      if (b) { badgeEls['p:' + id] = b; }
      var a = link(id, 'pf-nav-ptab', [h('span', { class: 'pf-nav-pico' }, ico(item.icon, 22), b), h('span', { class: 'pf-nav-plbl', text: L('nav_' + id) })]);
      phoneEls[id] = a;
      bar.appendChild(a);
    });
    layer.appendChild(bar);

    /* ---------- active state + gliding indicator */
    function place() {
      if (destroyed) { return; }
      var a = tabEls[active];
      if (a && a.offsetWidth) {
        ind.style.width = a.offsetWidth + 'px'; ind.style.transform = 'translateX(' + a.offsetLeft + 'px)'; ind.classList.add('is-on');
      } else { ind.classList.remove('is-on'); }
      var p = phoneEls[active];
      if (p && p.offsetWidth) { pind.style.width = p.offsetWidth + 'px'; pind.style.transform = 'translateX(' + p.offsetLeft + 'px)'; pind.classList.add('is-on'); } else { pind.classList.remove('is-on'); }
      var tb = bar.offsetHeight;
      doc.documentElement.style.setProperty('--pf-nav-tabbar-space', (root.matchMedia && root.matchMedia('(max-width: 720px)').matches ? tb : 0) + 'px');
    }
    function mark() {
      Object.keys(tabEls).forEach(function (id) { var on1 = id === active; tabEls[id].classList.toggle('is-active', on1); if (on1) { tabEls[id].setAttribute('aria-current', 'page'); } else { tabEls[id].removeAttribute('aria-current'); } });
      Object.keys(phoneEls).forEach(function (id) { var on1 = id === active; phoneEls[id].classList.toggle('is-active', on1); if (on1) { phoneEls[id].setAttribute('aria-current', 'page'); } else { phoneEls[id].removeAttribute('aria-current'); } });
      gear.classList.toggle('is-active', active === 'settings');
      place();
    }
    function setActive(id) { active = id; mark(); }

    function setBadges(b) {
      var inc = [];
      Object.keys(badgeEls).forEach(function (k) {
        var id = k.replace(/^p:/, ''), n = badgeCount(b && b[id]), el = badgeEls[k], prev = +el.getAttribute('data-n') || 0;
        el.setAttribute('data-n', String(n));
        el.hidden = n === 0;
        el.textContent = formatBadge(n);
        if (n > prev && !reduced()) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
        if (k.indexOf('p:') !== 0 && n !== prev) { inc.push(L('nv_badge_live', { name: L('nav_' + id), n: n })); }
        var sr = tabEls[id] && tabEls[id].querySelector('.pf-nav-sr'); if (sr) { sr.textContent = n ? L('nv_badge_sr', { n: n }) : ''; }
      });
      badges = b || {};
      if (inc.length) { announce(inc.join('. ')); }
      later(place, 30);
    }

    /* ---------- shadow when the page scrolled, resize, fonts */
    on(doc, 'scroll', function (e) { var y = e.target === doc ? (root.scrollY || 0) : (e.target.scrollTop || 0); header.classList.toggle('is-scrolled', y > 4); }, true);
    on(root, 'resize', function () { place(); if (menuOpen) { closeMenu(false); } });
    if (doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { place(); }); }
    var ro = null;
    if (root.ResizeObserver) { ro = new ResizeObserver(function () { place(); }); ro.observe(tabs); ro.observe(bar); }

    applyScheme();
    setBadges(opts.badges || {});
    mark();
    later(function () { header.classList.add('is-in'); place(); }, 20);

    return {
      element: host, setActive: setActive, setBadges: setBadges, setTheme: setTheme, setDensity: setDensity, closeMenus: function () { closeMenu(false); },
      focusSearch: function () { emit('palette'); },
      destroy: function () {
        destroyed = true;
        cleanups.forEach(function (f) { f(); }); timers.forEach(clearTimeout);
        if (themeObs) { themeObs.disconnect(); }
        if (ro) { ro.disconnect(); }
        layer.remove(); header.remove();
        host.classList.remove('pf-nav-root'); host.removeAttribute('data-pf-theme'); host.removeAttribute('data-scheme'); host.removeAttribute('data-density');
        doc.documentElement.style.removeProperty('--pf-nav-tabbar-space');
      }
    };
  }
  NAV.mount = mount;

  if (typeof module !== 'undefined' && module.exports) { module.exports = NAV; } else { root.PFNav = NAV; }
})(typeof window !== 'undefined' ? window : globalThis);
