/* Paperflow - navigation UI (PFNav): frosted sticky header, grouped mega menus, quick add, notification bell,
 * global search with live suggestions, theme/density toggle, and a native-style bottom tab bar with a "More" sheet on phones.
 * Self-contained, no dependencies, no build step. Browser: window.PFNav. Node: require() gives the pure helpers (tests/frontend/nav-palette.test.js).
 * API and data shapes: docs/dev/nav-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var NAV = {};
  var UID = 0;

  /* ------------------------------------------------------------------ strings (catalogue for pf-i18n.js; label keys nav_* already exist there) */
  NAV.STRINGS = {
    en: {
      nv_aria_main: 'Main navigation', nv_home: 'Paperflow home', nv_more: 'More', nv_close: 'Close',
      nv_insights: 'Insights', nv_insights_d: 'See where your paperwork and money are heading',
      nv_library: 'Library', nv_library_d: 'Everything you filed, and the rules that file it',
      nv_inbox_d: 'New scans and uploads waiting to be sorted', nv_review_d: 'Documents Paperflow is not sure about',
      nv_overview_d: 'Charts and key numbers at a glance', nv_cashflow_d: 'Bills, income and the weeks ahead',
      nv_subscriptions_d: 'Recurring costs and contracts you can cancel', nv_warranties_d: 'Guarantees and when they run out',
      nv_tax_d: 'Deductible documents ready for your return', nv_archive_d: 'Every filed document, searchable',
      nv_rules_d: 'Teach Paperflow how to file', nv_settings_d: 'Folders, language and connections',
      nv_pinned: 'Pinned views', nv_badge_sr: '{n} waiting', nv_badge_live: '{name}: {n} waiting',
      nv_search_label: 'Search documents, correspondents and tags', nv_search_hint: 'Type to search. Enter opens all results.',
      nv_search_none: 'No suggestions for “{q}”', nv_search_error: 'Search is not available right now',
      nv_search_loading: 'Searching…', nv_search_all: 'See all results for “{q}”', nv_search_count: '{n} suggestions',
      nv_search_filter: 'Filter suggestions', nv_k_all: 'All', nv_k_documents: 'Documents', nv_k_correspondents: 'Correspondents', nv_k_tags: 'Tags',
      nv_palette: 'Command palette',
      nv_add: 'Quick add', nv_add_upload: 'Upload files', nv_add_upload_d: 'From this device',
      nv_add_scan: 'Scan with phone', nv_add_scan_d: 'Pages become one clean PDF',
      nv_add_rule: 'New rule', nv_add_rule_d: 'File similar documents automatically',
      nv_add_ask: 'Ask your documents', nv_add_ask_d: 'Questions in plain words', nv_quick: 'Quick actions',
      nv_bell: 'Notifications', nv_bell_n: 'Notifications, {n} unread', nv_n_due: 'Due soon', nv_n_review: 'Waiting for review', nv_n_failed: 'Failed or stale',
      nv_n_empty: 'You are all caught up', nv_n_empty_d: 'Deadlines and documents that need you show up here.', nv_n_read_all: 'Mark all as read', nv_n_unread: 'Unread',
      nv_theme_btn: 'Appearance and density', nv_theme: 'Appearance', nv_theme_light: 'Light', nv_theme_dark: 'Dark', nv_theme_auto: 'Auto',
      nv_density: 'Density', nv_density_comfortable: 'Comfortable', nv_density_compact: 'Compact'
    },
    de: {
      nv_aria_main: 'Hauptnavigation', nv_home: 'Paperflow Startseite', nv_more: 'Mehr', nv_close: 'Schließen',
      nv_insights: 'Einblicke', nv_insights_d: 'Wohin sich Papierkram und Geld entwickeln',
      nv_library: 'Bibliothek', nv_library_d: 'Alles Abgelegte und die Regeln, die es ablegen',
      nv_inbox_d: 'Neue Scans und Uploads zum Sortieren', nv_review_d: 'Dokumente, bei denen Paperflow unsicher ist',
      nv_overview_d: 'Diagramme und Kennzahlen auf einen Blick', nv_cashflow_d: 'Rechnungen, Einnahmen und die nächsten Wochen',
      nv_subscriptions_d: 'Wiederkehrende Kosten und kündbare Verträge', nv_warranties_d: 'Garantien und wann sie enden',
      nv_tax_d: 'Absetzbare Belege für die Steuererklärung', nv_archive_d: 'Jedes abgelegte Dokument, durchsuchbar',
      nv_rules_d: 'Paperflow beibringen, wie abgelegt wird', nv_settings_d: 'Ordner, Sprache und Verbindungen',
      nv_pinned: 'Angeheftete Ansichten', nv_badge_sr: '{n} wartend', nv_badge_live: '{name}: {n} wartend',
      nv_search_label: 'Dokumente, Absender und Tags durchsuchen', nv_search_hint: 'Tippen zum Suchen. Enter öffnet alle Treffer.',
      nv_search_none: 'Keine Vorschläge für „{q}“', nv_search_error: 'Die Suche ist gerade nicht verfügbar',
      nv_search_loading: 'Suche läuft…', nv_search_all: 'Alle Treffer für „{q}“ ansehen', nv_search_count: '{n} Vorschläge',
      nv_search_filter: 'Vorschläge filtern', nv_k_all: 'Alle', nv_k_documents: 'Dokumente', nv_k_correspondents: 'Absender', nv_k_tags: 'Tags',
      nv_palette: 'Befehlspalette',
      nv_add: 'Schnell hinzufügen', nv_add_upload: 'Dateien hochladen', nv_add_upload_d: 'Von diesem Gerät',
      nv_add_scan: 'Mit dem Handy scannen', nv_add_scan_d: 'Seiten werden ein sauberes PDF',
      nv_add_rule: 'Neue Regel', nv_add_rule_d: 'Ähnliche Dokumente automatisch ablegen',
      nv_add_ask: 'Dokumente fragen', nv_add_ask_d: 'Fragen in einfachen Worten', nv_quick: 'Schnellaktionen',
      nv_bell: 'Benachrichtigungen', nv_bell_n: 'Benachrichtigungen, {n} ungelesen', nv_n_due: 'Bald fällig', nv_n_review: 'Wartet auf Prüfung', nv_n_failed: 'Fehlgeschlagen oder veraltet',
      nv_n_empty: 'Alles erledigt', nv_n_empty_d: 'Fristen und Dokumente, die dich brauchen, erscheinen hier.', nv_n_read_all: 'Alle als gelesen markieren', nv_n_unread: 'Ungelesen',
      nv_theme_btn: 'Darstellung und Dichte', nv_theme: 'Darstellung', nv_theme_light: 'Hell', nv_theme_dark: 'Dunkel', nv_theme_auto: 'Automatisch',
      nv_density: 'Dichte', nv_density_comfortable: 'Komfortabel', nv_density_compact: 'Kompakt'
    },
    it: {
      nv_aria_main: 'Navigazione principale', nv_home: 'Home di Paperflow', nv_more: 'Altro', nv_close: 'Chiudi',
      nv_insights: 'Analisi', nv_insights_d: 'Dove stanno andando documenti e soldi',
      nv_library: 'Libreria', nv_library_d: 'Tutto ciò che hai archiviato e le regole che lo archiviano',
      nv_inbox_d: 'Nuove scansioni e caricamenti da smistare', nv_review_d: 'Documenti su cui Paperflow non è sicuro',
      nv_overview_d: 'Grafici e numeri chiave a colpo d’occhio', nv_cashflow_d: 'Fatture, entrate e le prossime settimane',
      nv_subscriptions_d: 'Costi ricorrenti e contratti da disdire', nv_warranties_d: 'Garanzie e quando scadono',
      nv_tax_d: 'Documenti deducibili per la dichiarazione', nv_archive_d: 'Ogni documento archiviato, ricercabile',
      nv_rules_d: 'Insegna a Paperflow come archiviare', nv_settings_d: 'Cartelle, lingua e collegamenti',
      nv_pinned: 'Viste fissate', nv_badge_sr: '{n} in attesa', nv_badge_live: '{name}: {n} in attesa',
      nv_search_label: 'Cerca documenti, mittenti e tag', nv_search_hint: 'Scrivi per cercare. Invio apre tutti i risultati.',
      nv_search_none: 'Nessun suggerimento per «{q}»', nv_search_error: 'La ricerca non è disponibile ora',
      nv_search_loading: 'Ricerca in corso…', nv_search_all: 'Vedi tutti i risultati per «{q}»', nv_search_count: '{n} suggerimenti',
      nv_search_filter: 'Filtra i suggerimenti', nv_k_all: 'Tutti', nv_k_documents: 'Documenti', nv_k_correspondents: 'Mittenti', nv_k_tags: 'Tag',
      nv_palette: 'Tavolozza comandi',
      nv_add: 'Aggiunta rapida', nv_add_upload: 'Carica file', nv_add_upload_d: 'Da questo dispositivo',
      nv_add_scan: 'Scansiona col telefono', nv_add_scan_d: 'Le pagine diventano un PDF pulito',
      nv_add_rule: 'Nuova regola', nv_add_rule_d: 'Archivia automaticamente documenti simili',
      nv_add_ask: 'Chiedi ai documenti', nv_add_ask_d: 'Domande in parole semplici', nv_quick: 'Azioni rapide',
      nv_bell: 'Notifiche', nv_bell_n: 'Notifiche, {n} da leggere', nv_n_due: 'In scadenza', nv_n_review: 'In attesa di controllo', nv_n_failed: 'Falliti o non aggiornati',
      nv_n_empty: 'Tutto a posto', nv_n_empty_d: 'Scadenze e documenti che ti servono compaiono qui.', nv_n_read_all: 'Segna tutto come letto', nv_n_unread: 'Da leggere',
      nv_theme_btn: 'Aspetto e densità', nv_theme: 'Aspetto', nv_theme_light: 'Chiaro', nv_theme_dark: 'Scuro', nv_theme_auto: 'Automatico',
      nv_density: 'Densità', nv_density_comfortable: 'Comoda', nv_density_compact: 'Compatta'
    }
  };

  /* ------------------------------------------------------------------ default model */
  var DEFAULT_ITEMS = [
    { id: 'inbox', icon: 'inbox', labelKey: 'nav_inbox', descKey: 'nv_inbox_d', badge: true },
    { id: 'review', icon: 'review', labelKey: 'nav_review', descKey: 'nv_review_d', badge: true, tone: 'warn' },
    { id: 'overview', icon: 'chart', labelKey: 'nav_overview', descKey: 'nv_overview_d', group: 'insights' },
    { id: 'cashflow', icon: 'wallet', labelKey: 'nav_cashflow', descKey: 'nv_cashflow_d', group: 'insights' },
    { id: 'subscriptions', icon: 'repeat', labelKey: 'nav_subscriptions', descKey: 'nv_subscriptions_d', group: 'insights' },
    { id: 'warranties', icon: 'shield', labelKey: 'nav_warranties', descKey: 'nv_warranties_d', group: 'insights' },
    { id: 'tax', icon: 'briefcase', labelKey: 'nav_tax', descKey: 'nv_tax_d', group: 'insights' },
    { id: 'archive', icon: 'archive', labelKey: 'nav_archive', descKey: 'nv_archive_d', group: 'library' },
    { id: 'rules', icon: 'rules', labelKey: 'nav_rules', descKey: 'nv_rules_d', group: 'library' },
    { id: 'settings', icon: 'settings', labelKey: 'nav_settings', descKey: 'nv_settings_d', group: 'library' }
  ];
  var DEFAULT_GROUPS = [
    { id: 'insights', icon: 'chart', labelKey: 'nv_insights', descKey: 'nv_insights_d' },
    { id: 'library', icon: 'archive', labelKey: 'nv_library', descKey: 'nv_library_d' }
  ];
  var DEFAULT_ADD = [
    { id: 'upload', icon: 'upload', labelKey: 'nv_add_upload', descKey: 'nv_add_upload_d', hint: 'U' },
    { id: 'scan', icon: 'phone', labelKey: 'nv_add_scan', descKey: 'nv_add_scan_d', hint: 'S' },
    { id: 'new-rule', icon: 'bolt', labelKey: 'nv_add_rule', descKey: 'nv_add_rule_d', hint: 'R' },
    { id: 'ask', icon: 'ask', labelKey: 'nv_add_ask', descKey: 'nv_add_ask_d', hint: 'A' }
  ];
  var DEFAULT_MOBILE = ['inbox', 'review', 'overview', 'archive'];
  var KINDS = ['all', 'documents', 'correspondents', 'tags'];
  var URG_RANK = { overdue: 0, urgent: 1, soon: 2, later: 3, info: 4 };
  var N_SECTIONS = ['due', 'review', 'failed'];

  /* ------------------------------------------------------------------ pure helpers (tested in node) */
  var FOLD_MAP = { 'ß': 's', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'æ': 'a', 'œ': 'o' };
  /* lower case + strip diacritics, one output char per input char (indexes stay aligned) */
  function fold(s) {
    s = String(s == null ? '' : s).toLowerCase();
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), d = c.normalize ? c.normalize('NFD').charAt(0) : c;
      out += FOLD_MAP[d] || d;
    }
    return out;
  }
  NAV.fold = fold;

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

  function labelOf(item, L) {
    if (item.label != null) { return String(item.label); }
    return L(item.labelKey || ('nav_' + item.id));
  }
  function descOf(item, L) {
    if (item.desc != null) { return String(item.desc); }
    if (item.descKey) { return L(item.descKey); }
    return '';
  }
  NAV.labelOf = labelOf;

  /* items + groups -> everything the UI renders: top-level bar entries, phone tabs, More sheet sections */
  function buildModel(items, groups, o) {
    o = o || {};
    items = (items && items.length ? items : DEFAULT_ITEMS).filter(function (it) { return it && it.id; });
    groups = (groups && groups.length ? groups : DEFAULT_GROUPS);
    var byId = {}, gById = {};
    groups.forEach(function (g) { gById[g.id] = g; });
    items.forEach(function (it) { byId[it.id] = it; });
    var bar = [];
    items.forEach(function (it) { if (!it.group || !gById[it.group]) { bar.push({ kind: 'link', id: it.id, item: it }); } });
    groups.forEach(function (g) {
      var own = items.filter(function (it) { return it.group === g.id; });
      if (!own.length) { return; }
      bar.push({ kind: 'group', id: g.id, group: g, items: own.filter(function (it) { return !it.pinned; }), pinned: own.filter(function (it) { return it.pinned; }) });
    });
    var tabIds = (o.mobile || DEFAULT_MOBILE).filter(function (id) { return byId[id]; });
    var tabs = tabIds.map(function (id) { return byId[id]; });
    var rest = items.filter(function (it) { return tabIds.indexOf(it.id) < 0; });
    var sections = [];
    var loose = rest.filter(function (it) { return !it.group || !gById[it.group]; });
    if (loose.length) { sections.push({ id: '_main', group: null, items: loose, pinned: [] }); }
    groups.forEach(function (g) {
      var own = rest.filter(function (it) { return it.group === g.id; });
      if (own.length) { sections.push({ id: g.id, group: g, items: own.filter(function (it) { return !it.pinned; }), pinned: own.filter(function (it) { return it.pinned; }) }); }
    });
    return { byId: byId, bar: bar, tabs: tabs, sections: sections };
  }
  NAV.buildModel = buildModel;

  /* index of the bar entry that holds an item id (or -1) */
  function entryIndexFor(model, id) {
    for (var i = 0; i < model.bar.length; i++) {
      var e = model.bar[i];
      if (e.kind === 'link' ? e.id === id : (e.items.concat(e.pinned).some(function (it) { return it.id === id; }))) { return i; }
    }
    return -1;
  }
  NAV.entryIndexFor = entryIndexFor;
  /* index of the phone tab for an id; the "More" slot (tabs.length) when the item lives in the sheet; -1 when unknown */
  function tabIndexFor(model, id) {
    for (var i = 0; i < model.tabs.length; i++) { if (model.tabs[i].id === id) { return i; } }
    return model.byId[id] ? model.tabs.length : -1;
  }
  NAV.tabIndexFor = tabIndexFor;

  function wrap(i, n) { return n > 0 ? ((i % n) + n) % n : -1; }

  /* type-ahead inside a menu: typing "s" jumps to the next label that starts with "s", typing "su" refines.
   * Same letter repeated cycles. Returns the new index (or -1) and the buffer. */
  function typeahead(labels, from, buf, ch, now, bufAt, timeout) {
    timeout = timeout || 700;
    if (now - bufAt > timeout) { buf = ''; }
    buf += fold(ch);
    var n = labels.length, folded = labels.map(fold);
    var cycle = buf.length > 1 && buf.split('').every(function (c) { return c === buf.charAt(0); });
    var needle = cycle ? buf.charAt(0) : buf;
    var start = (buf.length === 1 || cycle) ? from + 1 : from;
    for (var k = 0; k < n; k++) {
      var i = wrap(start + k, n);
      if (folded[i].indexOf(needle) === 0) { return { index: i, buf: buf, at: now }; }
    }
    return { index: -1, buf: buf, at: now };
  }
  NAV.typeahead = typeahead;

  /* roving-tabindex keyboard model of the top bar. state {bar}, ctx {kinds:['link','group',...]}
   * -> {bar, fx}: fx is null | 'open-first' | 'open-last' | 'toggle' | 'activate' | 'close' | 'switch' (an open menu follows the move) */
  function barKey(st, key, ctx) {
    var n = ctx.kinds.length, i = st.bar, kind = ctx.kinds[i], open = !!st.open;
    switch (key) {
      case 'ArrowRight': return { bar: wrap(i + 1, n), fx: open ? 'switch' : null };
      case 'ArrowLeft': return { bar: wrap(i - 1, n), fx: open ? 'switch' : null };
      case 'Home': return { bar: 0, fx: open ? 'switch' : null };
      case 'End': return { bar: n - 1, fx: open ? 'switch' : null };
      case 'ArrowDown': return { bar: i, fx: kind === 'group' ? 'open-first' : null };
      case 'ArrowUp': return { bar: i, fx: kind === 'group' ? 'open-last' : null };
      case 'Enter': case ' ': return { bar: i, fx: kind === 'group' ? 'toggle' : 'activate' };
      case 'Escape': return { bar: i, fx: open ? 'close' : null };
      default: return { bar: i, fx: null };
    }
  }
  NAV.barKey = barKey;

  /* keyboard model inside an open menu. state {index, buf, at}, ctx {count, labels, now}
   * -> {index, buf, at, fx}: fx null | 'activate' | 'close-focus' | 'close' | 'prev-menu' | 'next-menu' */
  function menuKey(st, ev, ctx) {
    var n = ctx.count, i = st.index, key = ev.key, out = { index: i, buf: st.buf || '', at: st.at || 0, fx: null };
    switch (key) {
      case 'ArrowDown': out.index = i < 0 ? 0 : wrap(i + 1, n); break;
      case 'ArrowUp': out.index = i < 0 ? n - 1 : wrap(i - 1, n); break;
      case 'Home': out.index = 0; break;
      case 'End': out.index = n - 1; break;
      case 'Enter': case ' ': out.fx = i >= 0 ? 'activate' : null; break;
      case 'Escape': out.fx = 'close-focus'; break;
      case 'Tab': out.fx = 'close'; break;
      case 'ArrowLeft': out.fx = 'prev-menu'; break;
      case 'ArrowRight': out.fx = 'next-menu'; break;
      default:
        if (key && key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey && key !== ' ') {
          var r = typeahead(ctx.labels, i, st.buf || '', key, ctx.now || 0, st.at || 0);
          out.buf = r.buf; out.at = r.at; if (r.index >= 0) { out.index = r.index; }
        }
    }
    return out;
  }
  NAV.menuKey = menuKey;

  /* which top-level entries still fit; the rest go behind a "More" button. The active entry is never hidden.
   * o {widths:[], gap, available, moreWidth, active:index} -> {visible:[idx], overflow:[idx]} */
  function overflowPlan(o) {
    var w = o.widths || [], n = w.length, gap = o.gap || 0, act = o.active == null ? -1 : o.active;
    function total(list, extra) { var s = extra || 0; list.forEach(function (i) { s += w[i]; }); return s + Math.max(0, list.length - 1) * gap; }
    var all = []; for (var i = 0; i < n; i++) { all.push(i); }
    if (total(all) <= o.available) { return { visible: all, overflow: [] }; }
    var vis = all.slice();
    while (vis.length > 1 && total(vis, (o.moreWidth || 0) + gap) > o.available) {
      var k = vis.length - 1;
      if (vis[k] === act) { k--; }
      if (k < 0) { break; }
      vis.splice(k, 1);
    }
    return { visible: vis, overflow: all.filter(function (i) { return vis.indexOf(i) < 0; }) };
  }
  NAV.overflowPlan = overflowPlan;

  /* phone header: hide on scroll down, show on scroll up. st {y, hidden} -> next state. Small jitters are ignored (lastY stays so they accumulate). */
  function scrollStep(st, y, o) {
    o = o || {};
    y = Math.max(0, y);
    var thr = o.threshold == null ? 8 : o.threshold, top = o.top == null ? 56 : o.top, dy = y - st.y;
    if (y <= top) { return { y: y, hidden: false }; }
    if (Math.abs(dy) < thr) { return { y: st.y, hidden: st.hidden }; }
    return { y: y, hidden: dy > 0 };
  }
  NAV.scrollStep = scrollStep;

  /* notifications -> ordered sections {id, items}, unread count. Within a section: most urgent first, stable otherwise. */
  function groupNotifications(list) {
    list = (list || []).filter(function (n) { return n && n.id != null; });
    var order = N_SECTIONS.slice();
    list.forEach(function (n) { var s = n.section || 'review'; if (order.indexOf(s) < 0) { order.push(s); } });
    var sections = order.map(function (id) {
      var items = list.map(function (n, i) { return { n: n, i: i }; }).filter(function (x) { return (x.n.section || 'review') === id; });
      items.sort(function (a, b) { var ra = URG_RANK[a.n.urgency] == null ? 4 : URG_RANK[a.n.urgency], rb = URG_RANK[b.n.urgency] == null ? 4 : URG_RANK[b.n.urgency]; return ra - rb || a.i - b.i; });
      return { id: id, items: items.map(function (x) { return x.n; }) };
    }).filter(function (s) { return s.items.length; });
    return { sections: sections, unread: list.filter(function (n) { return n.unread; }).length, total: list.length };
  }
  NAV.groupNotifications = groupNotifications;

  /* search results in any accepted shape -> [{kind, items:[{kind,id,title,meta,count,icon}]}], filtered by kind, capped per kind */
  function normalizeResults(res, o) {
    o = o || {};
    var cap = o.cap || 5, kind = o.kind || 'all', by = { documents: [], correspondents: [], tags: [] };
    function add(k, it) {
      if (!by[k] || !it) { return; }
      if (typeof it === 'string') { it = { title: it }; }
      var title = it.title != null ? it.title : it.name;
      if (title == null || title === '') { return; }
      by[k].push({ kind: k, id: it.id != null ? it.id : title, title: String(title), meta: it.meta || '', count: it.count, icon: it.icon, raw: it });
    }
    if (Array.isArray(res)) {
      res.forEach(function (g) { if (g && Array.isArray(g.items)) { g.items.forEach(function (it) { add(g.kind || g.id, it); }); } else if (g && g.kind) { add(g.kind, g); } });
    } else if (res && typeof res === 'object') {
      Object.keys(by).forEach(function (k) { (res[k] || []).forEach(function (it) { add(k, it); }); });
    }
    return Object.keys(by).filter(function (k) { return (kind === 'all' || kind === k) && by[k].length; }).map(function (k) { return { kind: k, items: by[k].slice(0, cap) }; });
  }
  NAV.normalizeResults = normalizeResults;

  /* split text into [string, matched] parts for highlighting query words (diacritics and case insensitive) */
  function highlightParts(text, query) {
    text = String(text == null ? '' : text);
    var f = fold(text), words = fold(query).split(/\s+/).filter(Boolean), mark = new Array(text.length);
    words.forEach(function (w) { var at = 0, k; while ((k = f.indexOf(w, at)) >= 0) { for (var j = k; j < k + w.length; j++) { mark[j] = 1; } at = k + w.length; } });
    var parts = [], cur = '', state = false;
    for (var i = 0; i < text.length; i++) {
      var m = !!mark[i];
      if (m !== state && cur) { parts.push([cur, state]); cur = ''; }
      state = m; cur += text.charAt(i);
    }
    if (cur) { parts.push([cur, state]); }
    return parts;
  }
  NAV.highlightParts = highlightParts;

  /* which scheme is really shown: 'dark' | 'light'. Explicit choice wins; "auto" reads the page background (Nextcloud theme) then the OS. */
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
    download: 'M12 4v12M7 11l5 5 5-5M4 20h16', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', paid: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6'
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

  /* ------------------------------------------------------------------ tiny DOM + utils */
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
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function isMac() { return /Mac|iPhone|iPad/.test((root.navigator && (root.navigator.platform || root.navigator.userAgent)) || ''); }
  function interpolate(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  function mkL(t) {
    return function (key, p) {
      var s = null;
      if (typeof t === 'function') { try { s = t(key, p); } catch (e) { s = null; } }
      if (s == null || s === '' || s === key) { var f = NAV.STRINGS.en[key]; s = f != null ? interpolate(f, p) : key; }
      return s;
    };
  }
  NAV.mkL = mkL;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function hueOf(s) { var x = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) { x = (x * 31 + s.charCodeAt(i)) % 360; } return x; }
  function initials(name) { var w = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); }

  /* ------------------------------------------------------------------ the component */
  function mount(host, opts) {
    if (!doc) { throw new Error('PFNav.mount needs a DOM'); }
    opts = opts || {};
    var L = mkL(opts.t), id = ++UID, pfx = 'pf-nav-' + id;
    var model, active = opts.active || null, badges = {}, notifs = [], theme = opts.theme || 'auto', density = opts.density || 'comfortable';
    var addItems = (opts.addItems || DEFAULT_ADD);
    var mqPhone = root.matchMedia('(max-width: 720px)'), mqFine = root.matchMedia('(hover: hover) and (pointer: fine)'), mqDark = root.matchMedia('(prefers-color-scheme: dark)');
    var cleanups = [], badgeNodes = {}, timers = [];
    var els = {}, pops = {}, cur = null, barState = { bar: 0 }, barEntries = [], hoverT = null, leaveT = null, destroyed = false;
    function on(t, ev, fn, o) { t.addEventListener(ev, fn, o); cleanups.push(function () { t.removeEventListener(ev, fn, o); }); }
    function later(fn, ms) { var x = setTimeout(fn, ms); timers.push(x); return x; }
    function emit(name, payload) { if (typeof opts.onAction === 'function') { try { opts.onAction(name, payload || {}); } catch (e) { if (root.console) { root.console.error(e); } } } }

    host.classList.add('pf-nav-root');
    var layer = h('div', { class: 'pf-nav-layer' });
    doc.body.appendChild(layer);
    var live = h('div', { class: 'pf-nav-sr', 'aria-live': 'polite', 'aria-atomic': 'true' });
    layer.appendChild(live);
    function announce(msg) { live.textContent = ''; later(function () { live.textContent = msg; }, 30); }

    /* ---------- theme / scheme */
    function applyScheme() {
      var bg = '';
      try { bg = root.getComputedStyle(host).getPropertyValue('--color-main-background') || ''; } catch (e) { bg = ''; }
      var scheme = resolveScheme(theme, bg, mqDark.matches);
      [host, layer].forEach(function (n) { n.setAttribute('data-pf-theme', theme); n.setAttribute('data-scheme', scheme); n.setAttribute('data-density', density); });
    }
    function setTheme(v) { if (['light', 'dark', 'auto'].indexOf(v) < 0) { return; } theme = v; applyScheme(); syncSeg(); }
    function setDensity(v) { if (['comfortable', 'compact'].indexOf(v) < 0) { return; } density = v; applyScheme(); syncSeg(); later(layoutBar, 30); }
    if (mqDark.addEventListener) { on(mqDark, 'change', applyScheme); }
    var themeObs = null;
    if (root.MutationObserver) { themeObs = new MutationObserver(function () { if (theme === 'auto') { applyScheme(); } }); themeObs.observe(doc.body, { attributes: true, attributeFilter: ['data-themes', 'data-theme-dark', 'class', 'style'] }); cleanups.push(function () { themeObs.disconnect(); }); }

    /* ---------- header skeleton */
    var gid = pfx + '-g';
    function logo() {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('class', 'pf-nav-logo'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
      s.innerHTML = '<defs><linearGradient id="' + gid + 'a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--pn-accent)"/><stop offset="1" stop-color="var(--pn-accent-2)"/></linearGradient>' +
        '<linearGradient id="' + gid + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--pn-accent-3)"/><stop offset="1" stop-color="var(--pn-accent)"/></linearGradient></defs>' +
        '<rect class="pf-nav-logo-s1" x="5" y="9" width="21" height="27" rx="5" fill="url(#' + gid + 'a)"/>' +
        '<rect class="pf-nav-logo-s2" x="8" y="6" width="21" height="27" rx="5" fill="url(#' + gid + 'a)"/>' +
        '<g class="pf-nav-logo-s3"><rect x="12" y="3" width="22" height="28" rx="5.5" fill="url(#' + gid + 'b)"/>' +
        '<path class="pf-nav-logo-line" d="M17 12h12M17 17.5h12M17 23h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".92"/></g>' +
        '<circle class="pf-nav-logo-spark" cx="35" cy="6" r="2.2" fill="var(--pn-accent-2)"/>';
      return s;
    }
    var brand = h('a', { class: 'pf-nav-brand', href: '#' + (opts.home || 'inbox'), 'aria-label': L('nv_home'), onclick: function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) { return; } e.preventDefault(); closeAll(); go(opts.home || (model.bar[0] && model.bar[0].id)); } }, logo(), h('span', { class: 'pf-nav-word', text: opts.brand || 'Paperflow' }));
    els.bar = h('div', { class: 'pf-nav-bar', role: 'menubar', 'aria-label': L('nv_aria_main') });
    els.ind = h('span', { class: 'pf-nav-ind', 'aria-hidden': 'true' });
    var navWrap = h('nav', { class: 'pf-nav-navwrap', 'aria-label': L('nv_aria_main') }, els.bar);
    els.moreBtn = h('button', { type: 'button', class: 'pf-nav-entry pf-nav-moreb', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', tabindex: '-1', hidden: true }, ico('more', 18), h('span', { class: 'pf-nav-lbl', text: L('nv_more') }));
    var kbdText = isMac() ? '⌘K' : 'Ctrl K';
    els.input = h('input', { type: 'search', class: 'pf-nav-q', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': pfx + '-lb', 'aria-autocomplete': 'list', 'aria-haspopup': 'listbox', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: L('search_ph'), 'aria-label': L('nv_search_label') });
    els.kbd = h('button', { type: 'button', class: 'pf-nav-kbd', 'aria-label': L('nv_palette'), title: L('nv_palette'), tabindex: '-1', onclick: function () { emit('palette'); } }, kbdText);
    els.search = h('div', { class: 'pf-nav-search', role: 'search' }, ico('search', 17), els.input, els.kbd);
    els.addBtn = h('button', { type: 'button', class: 'pf-nav-add', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': L('nv_add'), title: L('nv_add') }, ico('plus', 20));
    els.bellBtn = h('button', { type: 'button', class: 'pf-nav-iconb pf-nav-bellb', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': L('nv_bell'), title: L('nv_bell') }, ico('bell', 20), h('span', { class: 'pf-nav-ud', hidden: true }));
    els.themeBtn = h('button', { type: 'button', class: 'pf-nav-iconb pf-nav-themeb', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': L('nv_theme_btn'), title: L('nv_theme_btn') }, ico('sun', 19, 'pf-nav-ti-sun'), ico('moon', 19, 'pf-nav-ti-moon'));
    els.tools = h('div', { class: 'pf-nav-tools' }, els.addBtn, els.bellBtn, els.themeBtn);
    els.header = h('header', { class: 'pf-nav-header' }, h('div', { class: 'pf-nav-inner' }, brand, navWrap, els.search, els.tools));
    host.appendChild(els.header);
    applyScheme();

    /* ---------- badges */
    function mkBadge(navId, variant) {
      var item = model.byId[navId], tone = (item && item.tone) || '';
      var el = h('span', { class: 'pf-nav-badge' + (variant ? ' ' + variant : ''), 'data-tone': tone, hidden: true });
      var rec = { el: el, text: '', tone: tone, n: h('span', { class: 'pf-nav-badge-n', 'aria-hidden': 'true' }), sr: h('span', { class: 'pf-nav-sr' }) };
      el.appendChild(rec.n); el.appendChild(rec.sr);
      (badgeNodes[navId] = badgeNodes[navId] || []).push(rec);
      paintBadge(rec, badges[navId], false, navId);
      return el;
    }
    function paintBadge(rec, v, animate, navId) {
      var txt = formatBadge(v), tone = (v && typeof v === 'object' && v.tone) || (model.byId[navId] && model.byId[navId].tone) || '';
      rec.el.setAttribute('data-tone', tone);
      if (txt === rec.text) { return; }
      var prev = rec.text, was = badgeCount(rec.prevV), now = badgeCount(v);
      rec.text = txt; rec.prevV = v;
      if (!txt) {
        if (animate && !reduced() && rec.el.animate && !rec.el.hidden) { var a = rec.el.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.4)', opacity: 0 }], { duration: 160, easing: 'ease-in' }); a.onfinish = function () { if (!rec.text) { rec.el.hidden = true; } }; } else { rec.el.hidden = true; }
        rec.sr.textContent = ''; return;
      }
      rec.sr.textContent = L('nv_badge_sr', { n: txt });
      var wasHidden = rec.el.hidden || !prev;
      rec.el.hidden = false;
      if (!animate || reduced() || !rec.n.animate) { rec.n.textContent = txt; return; }
      if (wasHidden) { rec.n.textContent = txt; rec.el.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.18)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.4,.5,1)' }); return; }
      var up = now >= was, old = rec.n.cloneNode(true);
      old.classList.add('pf-nav-badge-old'); rec.el.appendChild(old);
      rec.n.textContent = txt;
      var dy = up ? 9 : -9;
      old.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(' + (-dy) + 'px)', opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).onfinish = function () { if (old.parentNode) { old.parentNode.removeChild(old); } };
      rec.n.animate([{ transform: 'translateY(' + dy + 'px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      if (up) { rec.el.classList.remove('is-ping'); void rec.el.offsetWidth; rec.el.classList.add('is-ping'); }
    }
    function setBadges(obj) {
      var changed = [];
      var next = Object.assign({}, badges, obj || {});
      Object.keys(next).forEach(function (k) { if (badgeCount(next[k]) !== badgeCount(badges[k])) { changed.push(k); } });
      badges = next;
      Object.keys(badgeNodes).forEach(function (k) { badgeNodes[k].forEach(function (rec) { paintBadge(rec, badges[k], true, k); }); });
      syncDots();
      var worth = changed.filter(function (k) { return badgeCount(badges[k]) > 0 && model.byId[k]; }).map(function (k) { return L('nv_badge_live', { name: labelOf(model.byId[k], L), n: formatBadge(badges[k]) }); });
      if (worth.length && !firstBadges) { announce(worth.join('. ')); }
      firstBadges = false;
    }
    var firstBadges = true;
    function groupCount(e) { var s = 0; e.items.concat(e.pinned).forEach(function (it) { s += badgeCount(badges[it.id]); }); return s; }
    function syncDots() {
      barEntries.forEach(function (be) { if (be.kind === 'group') { be.el.classList.toggle('has-dot', groupCount(be.entry) > 0); } });
      var more = 0; model.sections.forEach(function (s) { s.items.concat(s.pinned).forEach(function (it) { more += badgeCount(badges[it.id]); }); });
      if (els.tabMore) { els.tabMore.classList.toggle('has-dot', more > 0); }
    }

    /* ---------- navigation */
    function go(navId) {
      if (!navId) { return; }
      setActive(navId);
      if (typeof opts.onNavigate === 'function') { try { opts.onNavigate(navId, model.byId[navId] || null); } catch (e) { if (root.console) { root.console.error(e); } } }
    }
    function linkClick(e, navId) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) { return; }
      e.preventDefault();
      if (cur && cur.p.panel.contains(doc.activeElement)) { closePop(true); } else { closeAll(); }
      closeSheet(); go(navId);
    }
    function itemNode(it, o) {
      o = o || {};
      var lab = labelOf(it, L), desc = o.desc === false ? '' : descOf(it, L);
      var a = h('a', { class: 'pf-nav-item' + (o.row ? ' pf-nav-row' : ''), role: o.role || 'menuitem', tabindex: '-1', href: it.href || ('#' + it.id), 'data-nav-id': it.id, onclick: function (e) { linkClick(e, it.id); } },
        h('span', { class: 'pf-nav-tile' }, ico(it.icon || 'file', 19)),
        h('span', { class: 'pf-nav-txt' }, h('b', { text: lab }), desc ? h('small', { text: desc }) : null),
        it.badge ? mkBadge(it.id) : null,
        h('span', { class: 'pf-nav-cur', 'aria-hidden': 'true' }, ico('check', 15)));
      if (it.id === active) { a.setAttribute('aria-current', 'page'); }
      return a;
    }
    function pinNode(it) {
      var a = h('a', { class: 'pf-nav-pin', role: 'menuitem', tabindex: '-1', href: it.href || ('#' + it.id), 'data-nav-id': it.id, onclick: function (e) { linkClick(e, it.id); } }, ico(it.icon || 'pin', 15), h('span', { text: labelOf(it, L) }));
      if (it.id === active) { a.setAttribute('aria-current', 'page'); }
      return a;
    }

    /* ---------- popover manager */
    function registerPop(pid, panel, anchor, o) {
      o = o || {};
      panel.hidden = true; panel.classList.add('pf-nav-pop');
      panel.setAttribute('data-pop', pid);
      layer.appendChild(panel);
      pops[pid] = { id: pid, panel: panel, anchor: anchor, o: o };
    }
    function unregisterPops(filter) { Object.keys(pops).forEach(function (k) { if (!filter || filter(k)) { var p = pops[k]; if (p.panel.parentNode) { p.panel.parentNode.removeChild(p.panel); } delete pops[k]; } }); }
    function place(p) {
      var a = p.anchor.getBoundingClientRect(), pn = p.panel, vw = doc.documentElement.clientWidth, vh = root.innerHeight, phone = mqPhone.matches;
      var left, top, w;
      if (p.o.full && phone) {
        var hb = els.header.getBoundingClientRect().bottom;
        left = 8; w = vw - 16; top = Math.max(hb, a.bottom) + 8; pn.style.width = w + 'px';
      } else {
        pn.style.width = ''; w = pn.offsetWidth;
        var al = p.o.align || 'start';
        left = al === 'end' ? a.right - w : (al === 'center' ? a.left + a.width / 2 - w / 2 : a.left);
        left = clamp(left, 8, Math.max(8, vw - w - 8)); top = a.bottom + 12;
      }
      pn.style.left = left + 'px'; pn.style.top = top + 'px';
      pn.style.setProperty('--caret', clamp(a.left + a.width / 2 - left, 22, w - 22) + 'px');
      pn.style.maxHeight = Math.max(160, vh - top - 12) + 'px';
    }
    function openPop(pid, by, focus) {
      var p = pops[pid]; if (!p) { return; }
      if (cur && cur.id === pid) { return; }
      if (cur) { closePop(false, true); }
      clearTimeout(leaveT);
      p.panel.hidden = false; p.panel.classList.remove('is-closing');
      place(p);
      void p.panel.offsetWidth;
      p.panel.classList.add('is-open');
      p.anchor.setAttribute('aria-expanded', 'true'); p.anchor.classList.add('is-open');
      if (p.o.expandEl) { p.o.expandEl.setAttribute('aria-expanded', 'true'); }
      cur = { id: pid, by: by || 'click', p: p };
      els.header.classList.add('has-pop');
      if (p.o.onOpen) { p.o.onOpen(focus); }
    }
    function closePop(refocus, quick) {
      if (!cur) { return; }
      var p = cur.p; cur = null;
      clearTimeout(hoverT);
      p.panel.classList.remove('is-open');
      p.anchor.setAttribute('aria-expanded', 'false'); p.anchor.classList.remove('is-open');
      if (p.o.expandEl) { p.o.expandEl.setAttribute('aria-expanded', 'false'); }
      els.header.classList.remove('has-pop');
      if (reduced() || quick) { p.panel.hidden = true; } else { p.panel.classList.add('is-closing'); later(function () { if (!cur || cur.p !== p) { p.panel.hidden = true; } p.panel.classList.remove('is-closing'); }, 170); }
      if (p.o.onClose) { p.o.onClose(); }
      if (refocus && p.o.refocus !== false) { p.anchor.focus({ preventScroll: true }); }
    }
    function closeAll() { closePop(false); }
    function menuItems(panel) { return Array.prototype.slice.call(panel.querySelectorAll('[role^="menuitem"]')).filter(function (x) { return !x.hidden; }); }
    function focusItem(panel, i) {
      var list = menuItems(panel); if (!list.length) { return; }
      i = clamp(i, 0, list.length - 1);
      list.forEach(function (x, k) { x.tabIndex = k === i ? 0 : -1; });
      list[i].focus({ preventScroll: true });
    }
    /* the generic menu keyboard handler for every role=menu panel */
    function menuKeydown(e, pid, extra) {
      var panel = pops[pid].panel, list = menuItems(panel);
      var idx = list.indexOf(doc.activeElement);
      var st = panel._st || (panel._st = { index: idx, buf: '', at: 0 });
      st.index = idx;
      var r = menuKey(st, e, { count: list.length, labels: list.map(function (x) { return x.textContent; }), now: Date.now() });
      st.buf = r.buf; st.at = r.at;
      if (e.key === 'Tab' && cur) { e.preventDefault(); closePop(true); return; }
      if (r.fx === 'close-focus') { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
      if (r.fx === 'activate') { e.preventDefault(); doc.activeElement.click(); return; }
      if ((r.fx === 'prev-menu' || r.fx === 'next-menu') && extra && extra.neighbor) { e.preventDefault(); extra.neighbor(r.fx === 'next-menu' ? 1 : -1); return; }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(e.key) >= 0 || (e.key.length === 1 && r.index !== idx)) { e.preventDefault(); focusItem(panel, r.index); }
    }
    on(doc, 'pointerdown', function (e) {
      if (!cur) { return; }
      var t = e.target;
      if (cur.p.panel.contains(t) || cur.p.anchor.contains(t) || (cur.p.o.keep && cur.p.o.keep.contains(t))) { return; }
      closePop(false);
    }, true);
    on(doc, 'keydown', function (e) {
      if (e.key === 'Escape' && cur && cur.id !== 'search' && !cur.p.panel.contains(doc.activeElement) && doc.activeElement !== cur.p.anchor) { closePop(true); }
    });
    on(root, 'resize', function () { if (cur) { place(cur.p); } });
    on(root, 'blur', function () { /* keep */ });

    /* ---------- group (mega) menus + bar */
    function buildBar() {
      els.bar.innerHTML = ''; barEntries = [];
      els.bar.appendChild(els.ind);
      model.bar.forEach(function (e, i) {
        var el, lab, ent;
        if (e.kind === 'link') {
          lab = labelOf(e.item, L);
          el = h('a', { class: 'pf-nav-entry', role: 'menuitem', href: e.item.href || ('#' + e.id), 'data-nav-id': e.id, 'data-i': i, onclick: function (ev) { linkClick(ev, e.id); } }, ico(e.item.icon, 18), h('span', { class: 'pf-nav-lbl', text: lab }), e.item.badge ? mkBadge(e.id) : null);
        } else {
          lab = labelOf(e.group, L);
          el = h('button', { type: 'button', class: 'pf-nav-entry pf-nav-grp', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-group': e.id, 'data-i': i }, ico(e.group.icon || 'archive', 18), h('span', { class: 'pf-nav-lbl', text: lab }), h('span', { class: 'pf-nav-dot', 'aria-hidden': 'true' }), ico('chevron', 14, 'pf-nav-chev'));
        }
        el.tabIndex = i === 0 ? 0 : -1;
        ent = { kind: e.kind, id: e.id, el: el, entry: e, label: lab };
        barEntries.push(ent); els.bar.appendChild(el);
        if (e.kind === 'group') { buildGroupPanel(ent); }
      });
      els.bar.appendChild(els.moreBtn);
      buildOverflowPanel();
    }
    function buildGroupPanel(ent) {
      var e = ent.entry, pid = 'g:' + e.id;
      var lead = h('div', { class: 'pf-nav-lead' }, h('span', { class: 'pf-nav-lead-ico' }, ico(e.group.icon || 'archive', 26)), h('b', { text: ent.label }), h('p', { text: e.group.desc != null ? e.group.desc : (e.group.descKey ? L(e.group.descKey) : '') }), leadArt(e.id));
      var list = h('div', { class: 'pf-nav-list' });
      e.items.forEach(function (it, k) { var n = itemNode(it); n.style.setProperty('--i', k); list.appendChild(n); });
      var body = h('div', { class: 'pf-nav-megabody' }, list);
      if (e.pinned.length) {
        var pin = h('div', { class: 'pf-nav-pins', role: 'group', 'aria-label': L('nv_pinned') }, h('span', { class: 'pf-nav-sec', text: L('nv_pinned') }));
        var wrapEl = h('div', { class: 'pf-nav-pinwrap' }); e.pinned.forEach(function (it) { wrapEl.appendChild(pinNode(it)); }); pin.appendChild(wrapEl); body.appendChild(pin);
      }
      var panel = h('div', { class: 'pf-nav-mega', role: 'menu', 'aria-label': ent.label }, lead, body);
      registerPop(pid, panel, ent.el, { align: 'start', onOpen: function (focus) { if (focus != null) { later(function () { focusItem(panel, focus === 'last' ? 999 : 0); }, 20); } }, refocus: true });
      on(panel, 'keydown', function (ev) { menuKeydown(ev, pid, { neighbor: function (d) { switchMenu(ent, d); } }); });
      on(panel, 'pointerenter', function (ev) { if (ev.pointerType === 'mouse') { clearTimeout(leaveT); } });
      on(panel, 'pointerleave', function (ev) { if (ev.pointerType === 'mouse' && cur && cur.by === 'hover') { scheduleLeave(); } });
      on(ent.el, 'click', function () {
        if (cur && cur.id === pid) { if (cur.by === 'hover') { cur.by = 'click'; } else { closePop(false); } } else { openPop(pid, 'click'); }
      });
      on(ent.el, 'pointerenter', function (ev) {
        if (ev.pointerType !== 'mouse' || !mqFine.matches) { return; }
        clearTimeout(leaveT); clearTimeout(hoverT);
        if (cur && cur.id !== pid && cur.id.indexOf('g:') === 0) { openPop(pid, 'hover'); } else if (!cur) { hoverT = setTimeout(function () { openPop(pid, 'hover'); }, 90); }
      });
      on(ent.el, 'pointerleave', function (ev) { if (ev.pointerType === 'mouse') { clearTimeout(hoverT); if (cur && cur.id === pid && cur.by === 'hover') { scheduleLeave(); } } });
    }
    function scheduleLeave() { clearTimeout(leaveT); leaveT = setTimeout(function () { if (cur && cur.by === 'hover') { closePop(false); } }, 200); }
    function leadArt(gid2) {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 160 64'); s.setAttribute('preserveAspectRatio', 'xMidYMax slice'); s.setAttribute('class', 'pf-nav-lead-art'); s.setAttribute('aria-hidden', 'true');
      s.innerHTML = gid2 === 'insights'
        ? '<path class="pf-nav-art-area" d="M0 52 L22 40 L44 46 L68 24 L92 34 L116 14 L140 22 L160 8 V64 H0Z"/><path class="pf-nav-art-line" d="M0 52 L22 40 L44 46 L68 24 L92 34 L116 14 L140 22 L160 8"/><circle class="pf-nav-art-dot" cx="116" cy="14" r="3.5"/>'
        : '<g class="pf-nav-art-stack"><rect x="14" y="26" width="86" height="30" rx="8"/><rect x="26" y="16" width="86" height="30" rx="8"/><rect x="38" y="6" width="86" height="30" rx="8"/><path d="M52 16h40M52 24h26" class="pf-nav-art-ln"/></g>';
      return s;
    }
    function switchMenu(ent, d) {
      var gi = barEntries.map(function (b, i) { return b.kind === 'group' ? i : -1; }).filter(function (i) { return i >= 0 && !barEntries[i].el.classList.contains('is-ovf'); });
      var at = gi.indexOf(barEntries.indexOf(ent)), nx = barEntries[gi[wrap(at + d, gi.length)]];
      if (nx) { openPop('g:' + nx.id, 'key', 'first'); nx.el.focus({ preventScroll: true }); setBarIdx(barEntries.indexOf(nx), false); later(function () { focusItem(pops['g:' + nx.id].panel, 0); }, 20); }
    }
    function setBarIdx(i, focus) {
      barState.bar = i;
      barEntries.forEach(function (b, k) { b.el.tabIndex = k === i ? 0 : -1; });
      if (focus && barEntries[i]) { barEntries[i].el.focus({ preventScroll: true }); }
    }
    function visibleEntries() { return barEntries.filter(function (b) { return !b.el.classList.contains('is-ovf'); }).concat(els.moreBtn.hidden ? [] : [{ kind: 'group', id: '_more', el: els.moreBtn }]); }
    on(els.bar, 'keydown', function (e) {
      var vis = visibleEntries(), at = vis.findIndex(function (b) { return b.el === doc.activeElement; });
      if (at < 0) { return; }
      if (e.altKey || e.ctrlKey || e.metaKey) { return; }
      var r = barKey({ bar: at, open: !!cur && cur.id.charAt(0) !== 's' }, e.key, { kinds: vis.map(function (b) { return b.kind; }) });
      if (e.key === 'Tab') { return; }
      if (r.fx === null && r.bar === at) { return; }
      e.preventDefault();
      var tgt = vis[r.bar];
      barEntries.forEach(function (b) { b.el.tabIndex = -1; }); els.moreBtn.tabIndex = -1; tgt.el.tabIndex = 0; barState.bar = barEntries.indexOf(tgt);
      if (r.bar !== at) { tgt.el.focus({ preventScroll: true }); }
      var pid = tgt.id === '_more' ? 'more' : 'g:' + tgt.id;
      if (r.fx === 'switch') { if (tgt.kind === 'group') { openPop(pid, 'key'); } else { closePop(false); } }
      else if (r.fx === 'open-first') { closePop(false, true); openPop(pid, 'key', 'first'); }
      else if (r.fx === 'open-last') { closePop(false, true); openPop(pid, 'key', 'last'); }
      else if (r.fx === 'toggle') { if (cur && cur.id === pid) { closePop(false); } else { openPop(pid, 'key', 'first'); } }
      else if (r.fx === 'activate') { tgt.el.click(); }
      else if (r.fx === 'close') { closePop(true); }
    });

    /* ---------- overflow ("More" on narrow desktops) */
    function buildOverflowPanel() {
      unregisterPops(function (k) { return k === 'more'; });
      var panel = h('div', { class: 'pf-nav-menu pf-nav-ovfm', role: 'menu', 'aria-label': L('nv_more') });
      registerPop('more', panel, els.moreBtn, { align: 'end', onOpen: function (focus) { fillOverflow(panel); later(function () { focusItem(panel, focus === 'last' ? 999 : 0); }, 20); } });
      on(panel, 'keydown', function (ev) { menuKeydown(ev, 'more'); });
      on(els.moreBtn, 'click', function () { if (cur && cur.id === 'more') { closePop(false); } else { openPop('more', 'click'); } });
    }
    function fillOverflow(panel) {
      panel.innerHTML = '';
      barEntries.forEach(function (b) {
        if (!b.el.classList.contains('is-ovf')) { return; }
        if (b.kind === 'link') { panel.appendChild(itemNode(b.entry.item)); } else {
          panel.appendChild(h('span', { class: 'pf-nav-sec', role: 'presentation', text: b.label }));
          b.entry.items.forEach(function (it) { panel.appendChild(itemNode(it)); });
          b.entry.pinned.forEach(function (it) { panel.appendChild(itemNode(it)); });
        }
      });
    }
    var layoutRaf = 0;
    function layoutBar() {
      if (destroyed) { return; }
      cancelAnimationFrame(layoutRaf);
      layoutRaf = requestAnimationFrame(function () {
        if (mqPhone.matches || !barEntries.length) { return; }
        barEntries.forEach(function (b) { b.el.classList.remove('is-ovf'); });
        els.moreBtn.hidden = false; var mw = els.moreBtn.offsetWidth; els.moreBtn.hidden = true;
        var gap = parseFloat(root.getComputedStyle(els.bar).columnGap) || 4;
        var widths = barEntries.map(function (b) { return b.el.offsetWidth; });
        var ai = entryIndexFor(model, active);
        var plan = overflowPlan({ widths: widths, gap: gap, available: els.bar.parentNode.clientWidth - 6, moreWidth: mw, active: ai });
        barEntries.forEach(function (b, i) { b.el.classList.toggle('is-ovf', plan.overflow.indexOf(i) >= 0); });
        els.moreBtn.hidden = !plan.overflow.length;
        if (!plan.overflow.length && cur && cur.id === 'more') { closePop(false, true); }
        moveInd(false);
      });
    }
    var indReady = false;
    function moveInd(animate) {
      var i = entryIndexFor(model, active), be = barEntries[i], tgt = be && !be.el.classList.contains('is-ovf') ? be.el : (i >= 0 && !els.moreBtn.hidden ? els.moreBtn : null);
      if (!tgt || !tgt.offsetWidth) { els.ind.classList.remove('is-on'); return; }
      var instant = animate === false || !indReady;
      if (instant) { els.ind.style.transition = 'none'; }
      els.ind.style.width = tgt.offsetWidth + 'px'; els.ind.style.transform = 'translateX(' + tgt.offsetLeft + 'px)';
      els.ind.classList.add('is-on');
      if (instant) { void els.ind.offsetWidth; els.ind.style.transition = ''; }
      indReady = true;
    }

    /* ---------- quick add */
    function buildAdd() {
      var panel = h('div', { class: 'pf-nav-menu pf-nav-addm', role: 'menu', 'aria-label': L('nv_add') });
      addItems.forEach(function (a, k) {
        var el = h('button', { type: 'button', class: 'pf-nav-item', role: 'menuitem', tabindex: '-1', 'data-add': a.id, style: { '--i': k }, onclick: function () { closePop(false); emit(a.id, { source: 'add' }); } },
          h('span', { class: 'pf-nav-tile pf-nav-tile-hot' }, ico(a.icon, 19)), h('span', { class: 'pf-nav-txt' }, h('b', { text: a.label != null ? a.label : L(a.labelKey) }), h('small', { text: a.desc != null ? a.desc : (a.descKey ? L(a.descKey) : '') })));
        panel.appendChild(el);
      });
      registerPop('add', panel, els.addBtn, { align: 'end', onOpen: function (focus) { if (focus != null) { later(function () { focusItem(panel, focus === 'last' ? 999 : 0); }, 20); } } });
      on(panel, 'keydown', function (ev) { menuKeydown(ev, 'add'); });
      on(els.addBtn, 'click', function (e) { if (cur && cur.id === 'add') { closePop(false); } else { openPop('add', 'click', e.detail === 0 ? 'first' : null); } });
      on(els.addBtn, 'keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); openPop('add', 'key', 'first'); } });
    }

    /* ---------- theme + density menu */
    var segs = [];
    function buildTheme() {
      var panel = h('div', { class: 'pf-nav-menu pf-nav-themem', role: 'menu', 'aria-label': L('nv_theme_btn') });
      function group(titleKey, name, values, icons, current, fn) {
        var g = h('div', { role: 'group', 'aria-label': L(titleKey), class: 'pf-nav-segwrap' }, h('span', { class: 'pf-nav-sec', text: L(titleKey) }));
        var row = h('div', { class: 'pf-nav-seg' });
        values.forEach(function (v, i) {
          var b = h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(current() === v), tabindex: '-1', class: 'pf-nav-segb', 'data-v': v, onclick: function () { fn(v); emit(name, { value: v }); } }, ico(icons[i], 17), h('span', { text: L('nv_' + name + '_' + v) }));
          segs.push({ el: b, name: name, v: v }); row.appendChild(b);
        });
        g.appendChild(row); return g;
      }
      panel.appendChild(group('nv_theme', 'theme', ['light', 'dark', 'auto'], ['sun', 'moon', 'auto'], function () { return theme; }, setTheme));
      panel.appendChild(group('nv_density', 'density', ['comfortable', 'compact'], ['rows', 'rowsc'], function () { return density; }, setDensity));
      registerPop('theme', panel, els.themeBtn, { align: 'end', onOpen: function (focus) { if (focus != null) { later(function () { focusItem(panel, 0); }, 20); } } });
      on(panel, 'keydown', function (ev) { menuKeydown(ev, 'theme'); });
      on(els.themeBtn, 'click', function (e) { if (cur && cur.id === 'theme') { closePop(false); } else { openPop('theme', 'click', e.detail === 0 ? 'first' : null); } });
    }
    function syncSeg() { segs.forEach(function (s) { s.el.setAttribute('aria-checked', String((s.name === 'theme' ? theme : density) === s.v)); }); }

    /* ---------- notifications */
    var nBody, nAnchorUnread = 0;
    function buildBell() {
      nBody = h('div', { class: 'pf-nav-nbody' });
      var readAll = h('button', { type: 'button', class: 'pf-nav-link', text: L('nv_n_read_all'), onclick: function () { notifs.forEach(function (n) { n.unread = false; }); paintNotifs(false); emit('notifications-read'); } });
      var panel = h('div', { class: 'pf-nav-bellp', role: 'dialog', 'aria-label': L('nv_bell') }, h('div', { class: 'pf-nav-phead' }, h('b', { text: L('nv_bell') }), readAll), nBody);
      els.readAll = readAll;
      registerPop('bell', panel, els.bellBtn, { align: 'end', onOpen: function () { later(function () { var f = panel.querySelector(FOCUSABLE); if (f) { f.focus({ preventScroll: true }); } }, 30); } });
      on(panel, 'keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); }
        if (e.key === 'Tab') { var f = Array.prototype.slice.call(panel.querySelectorAll(FOCUSABLE)); if (!f.length) { e.preventDefault(); return; } var first = f[0], last = f[f.length - 1]; if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); } }
      });
      on(els.bellBtn, 'click', function () { if (cur && cur.id === 'bell') { closePop(false); } else { openPop('bell', 'click'); } });
      paintNotifs(false);
    }
    function paintNotifs(animate) {
      var g = groupNotifications(notifs);
      nBody.innerHTML = '';
      if (!g.total) {
        nBody.appendChild(h('div', { class: 'pf-nav-empty' }, emptyArt(), h('b', { text: L('nv_n_empty') }), h('p', { text: L('nv_n_empty_d') })));
      }
      g.sections.forEach(function (s) {
        var sec = h('section', { class: 'pf-nav-nsec', 'aria-label': NAV.STRINGS.en['nv_n_' + s.id] ? L('nv_n_' + s.id) : s.id }, h('h3', { class: 'pf-nav-sec' }, h('span', { text: NAV.STRINGS.en['nv_n_' + s.id] ? L('nv_n_' + s.id) : s.id }), h('i', { text: String(s.items.length) })));
        s.items.forEach(function (n, k) {
          var urg = URG_RANK[n.urgency] == null ? 'info' : n.urgency;
          var act = n.action ? h('button', { type: 'button', class: 'pf-nav-nact', text: n.action.label != null ? n.action.label : (n.action.labelKey ? L(n.action.labelKey) : n.action.id), onclick: function (e) { e.stopPropagation(); n.unread = false; closePop(false); emit('notification-action', { id: n.id, action: n.action.id, notification: n }); paintNotifs(false); } }) : null;
          var row = h('div', { class: 'pf-nav-n' + (n.unread ? ' is-unread' : ''), 'data-urgency': urg, style: { '--i': k } },
            h('span', { class: 'pf-nav-nico' }, ico(n.icon || (urg === 'overdue' || urg === 'urgent' ? 'alert' : (s.id === 'review' ? 'review' : (s.id === 'failed' ? 'refresh' : 'clock'))), 17)),
            h('button', { type: 'button', class: 'pf-nav-ntxt', onclick: function () { n.unread = false; closePop(false); emit('notification-open', { id: n.id, notification: n }); paintNotifs(false); } },
              h('b', { text: n.title }), n.meta ? h('small', { text: n.meta }) : null, n.unread ? h('span', { class: 'pf-nav-sr', text: L('nv_n_unread') }) : null),
            act);
          sec.appendChild(row);
        });
        nBody.appendChild(sec);
      });
      els.readAll.hidden = !g.unread;
      var ud = els.bellBtn.querySelector('.pf-nav-ud');
      ud.hidden = !g.unread;
      els.bellBtn.setAttribute('aria-label', g.unread ? L('nv_bell_n', { n: g.unread }) : L('nv_bell'));
      if (animate && g.unread > nAnchorUnread && !reduced()) { els.bellBtn.classList.remove('is-ring'); void els.bellBtn.offsetWidth; els.bellBtn.classList.add('is-ring'); }
      nAnchorUnread = g.unread;
      if (cur && cur.id === 'bell') { place(cur.p); }
    }
    function emptyArt() {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 96 80'); s.setAttribute('class', 'pf-nav-empty-art'); s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<circle class="pf-nav-ea-bg" cx="48" cy="42" r="30"/><path class="pf-nav-ea-bell" d="M33 50V40a15 15 0 0 1 30 0v10l4 4H29zM43 58a5 5 0 0 0 10 0"/><path class="pf-nav-ea-ok" d="M42 38l5 5 8-9"/><path class="pf-nav-ea-sp" d="M76 14l1.6 4.4L82 20l-4.4 1.6L76 26l-1.6-4.4L70 20l4.4-1.6zM16 28l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z"/>';
      return s;
    }
    function setNotifications(list) {
      notifs = (list || []).map(function (n) { return Object.assign({}, n); });
      paintNotifs(true);
    }

    /* ---------- search with live suggestions */
    var sq = { seq: 0, timer: 0, q: '', kind: 'all', sections: [], flat: [], idx: -1, loading: false, error: false, opts: [] };
    var sBody, sChips = [];
    function buildSearch() {
      var chips = h('div', { class: 'pf-nav-chips', role: 'group', 'aria-label': L('nv_search_filter') });
      KINDS.forEach(function (k) {
        var c = h('button', { type: 'button', class: 'pf-nav-chip', 'aria-pressed': String(k === sq.kind), 'data-k': k, tabindex: '-1', text: L('nv_k_' + k), onpointerdown: function (e) { e.preventDefault(); }, onclick: function () { sq.kind = k; sChips.forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-k') === k)); }); runSearch(true); els.input.focus(); } });
        sChips.push(c); chips.appendChild(c);
      });
      sBody = h('div', { class: 'pf-nav-sbody', id: pfx + '-lb', role: 'listbox', 'aria-label': L('nv_search_label') });
      var panel = h('div', { class: 'pf-nav-sugg' }, chips, sBody);
      registerPop('search', panel, els.search, { align: 'start', full: true, refocus: false, keep: els.search, expandEl: els.input,
        onClose: function () { els.search.classList.remove('is-open'); els.input.removeAttribute('aria-activedescendant'); } });
      on(panel, 'pointerdown', function (e) { if (e.target.closest && e.target.closest('.pf-nav-opt')) { e.preventDefault(); } });
      on(els.input, 'focus', function () { openSearch(); });
      on(els.input, 'click', function () { openSearch(); });
      on(els.input, 'input', function () { sq.idx = -1; scheduleSearch(); });
      on(els.input, 'keydown', function (e) {
        var n = sq.flat.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault(); if (!cur || cur.id !== 'search') { openSearch(); }
          if (!n) { return; }
          sq.idx = e.key === 'ArrowDown' ? (sq.idx < 0 ? 0 : wrap(sq.idx + 1, n)) : (sq.idx < 0 ? n - 1 : wrap(sq.idx - 1, n));
          paintActive(true);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          var it = sq.flat[sq.idx];
          if (it) { chooseSearch(it); } else if (els.input.value.trim()) { closePop(false); emit('search-submit', { query: els.input.value.trim(), kind: sq.kind }); }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          if (cur && cur.id === 'search' && sq.idx >= 0) { sq.idx = -1; paintActive(false); } else if (els.input.value) { els.input.value = ''; scheduleSearch(); } else { closePop(false); els.input.blur(); }
        } else if (e.key === 'Tab') { closePop(false); }
        else if (e.key === 'Home' && sq.idx >= 0 && e.ctrlKey) { e.preventDefault(); sq.idx = 0; paintActive(true); }
      });
    }
    function openSearch() { els.search.classList.add('is-open'); if (!cur || cur.id !== 'search') { openPop('search', 'focus'); renderSearch(); if (els.input.value.trim() && !sq.sections.length && !sq.loading) { scheduleSearch(); } } }
    function scheduleSearch() { clearTimeout(sq.timer); var q = els.input.value.trim(); sq.q = q; if (!q) { sq.seq++; sq.sections = []; sq.flat = []; sq.loading = false; sq.error = false; renderSearch(); return; } sq.loading = true; renderSearch(); sq.timer = setTimeout(function () { runSearch(false); }, 160); }
    function runSearch(immediate) {
      var q = els.input.value.trim(); if (!q) { renderSearch(); return; }
      if (immediate) { clearTimeout(sq.timer); sq.loading = true; renderSearch(); }
      var seq = ++sq.seq, pr;
      try { pr = typeof opts.search === 'function' ? opts.search(q, { kind: sq.kind }) : Promise.resolve({}); } catch (e) { pr = Promise.reject(e); }
      Promise.resolve(pr).then(function (res) {
        if (seq !== sq.seq || destroyed) { return; }
        sq.sections = normalizeResults(res, { kind: sq.kind, cap: 5 }); sq.loading = false; sq.error = false; sq.idx = -1; renderSearch();
        announce(L('nv_search_count', { n: sq.flat.length - 1 < 0 ? 0 : sq.flat.length - 1 }));
      }).catch(function () { if (seq !== sq.seq || destroyed) { return; } sq.loading = false; sq.error = true; sq.sections = []; renderSearch(); });
    }
    function optId(i) { return pfx + '-o' + i; }
    function renderSearch() {
      sBody.innerHTML = ''; sq.flat = []; sq.opts = [];
      var q = sq.q;
      if (!q) { sBody.appendChild(h('div', { class: 'pf-nav-shint' }, ico('search', 18), h('span', { text: L('nv_search_hint') }))); return; }
      sq.sections.forEach(function (s) {
        var sec = h('div', { class: 'pf-nav-ssec', role: 'group', 'aria-label': L('nv_k_' + s.kind) }, h('span', { class: 'pf-nav-sec', 'aria-hidden': 'true', text: L('nv_k_' + s.kind) }));
        s.items.forEach(function (it) {
          var i = sq.flat.length; sq.flat.push(it);
          var lead = it.kind === 'correspondents' ? h('span', { class: 'pf-nav-av', style: { '--h': hueOf(it.title) }, text: initials(it.title) }) : (it.kind === 'tags' ? h('span', { class: 'pf-nav-tg', style: { '--h': hueOf(it.title) } }, ico('tag', 16)) : h('span', { class: 'pf-nav-fi' }, ico(it.icon || 'file', 17)));
          var title = h('b'); highlightParts(it.title, q).forEach(function (p) { title.appendChild(p[1] ? h('mark', { text: p[0] }) : doc.createTextNode(p[0])); });
          var o = h('div', { class: 'pf-nav-opt', role: 'option', id: optId(i), 'aria-selected': 'false', 'data-i': i, onclick: function () { chooseSearch(it); }, onpointermove: function () { if (sq.idx !== i) { sq.idx = i; paintActive(false); } } }, lead,
            h('span', { class: 'pf-nav-txt' }, title, it.meta ? h('small', { text: it.meta }) : null), it.count != null ? h('i', { class: 'pf-nav-cnt', text: String(it.count) }) : null, h('span', { class: 'pf-nav-ent', 'aria-hidden': 'true' }, ico('enter', 14)));
          sec.appendChild(o);
        });
        sBody.appendChild(sec);
      });
      if (sq.loading && !sq.sections.length) { sBody.appendChild(h('div', { class: 'pf-nav-sload', role: 'status' }, h('span', { class: 'pf-nav-sk' }), h('span', { class: 'pf-nav-sk' }), h('span', { class: 'pf-nav-sk' }), h('span', { class: 'pf-nav-sr', text: L('nv_search_loading') }))); }
      else if (sq.error) { sBody.appendChild(h('div', { class: 'pf-nav-snone', role: 'status' }, ico('alert', 18), h('span', { text: L('nv_search_error') }))); }
      else if (!sq.sections.length && !sq.loading) { sBody.appendChild(h('div', { class: 'pf-nav-snone', role: 'status' }, ico('search', 18), h('span', { text: L('nv_search_none', { q: q }) }))); }
      var allItem = { kind: 'all', id: '_all', title: q };
      var ai = sq.flat.length; sq.flat.push(allItem);
      sBody.appendChild(h('div', { class: 'pf-nav-opt pf-nav-all', role: 'option', id: optId(ai), 'aria-selected': 'false', 'data-i': ai, onclick: function () { chooseSearch(allItem); }, onpointermove: function () { if (sq.idx !== ai) { sq.idx = ai; paintActive(false); } } }, h('span', { class: 'pf-nav-fi' }, ico('search', 17)), h('span', { class: 'pf-nav-txt' }, h('b', { text: L('nv_search_all', { q: q }) })), h('span', { class: 'pf-nav-ent', 'aria-hidden': 'true' }, ico('enter', 14))));
      sBody.setAttribute('aria-busy', String(sq.loading));
      paintActive(false);
      if (cur && cur.id === 'search') { place(cur.p); }
    }
    function paintActive(scroll) {
      var nodes = sBody.querySelectorAll('.pf-nav-opt');
      Array.prototype.forEach.call(nodes, function (n) { var on_ = +n.getAttribute('data-i') === sq.idx; n.classList.toggle('is-active', on_); n.setAttribute('aria-selected', String(on_)); if (on_ && scroll) { n.scrollIntoView({ block: 'nearest' }); } });
      if (sq.idx >= 0) { els.input.setAttribute('aria-activedescendant', optId(sq.idx)); } else { els.input.removeAttribute('aria-activedescendant'); }
    }
    function chooseSearch(it) {
      closePop(false);
      if (it.kind === 'all') { emit('search-submit', { query: sq.q, kind: sq.kind }); } else { emit('search-select', { kind: it.kind, item: it.raw || it, query: sq.q }); }
    }

    /* ---------- phone: tab bar + More sheet */
    var tabEls = [];
    function buildTabbar() {
      if (els.tabbar && els.tabbar.parentNode) { els.tabbar.parentNode.removeChild(els.tabbar); }
      tabEls = [];
      els.tabInd = h('span', { class: 'pf-nav-tab-ind', 'aria-hidden': 'true' });
      var ul = h('ul', { class: 'pf-nav-tabs' }, els.tabInd);
      model.tabs.forEach(function (it) {
        var a = h('a', { class: 'pf-nav-tab', href: it.href || ('#' + it.id), 'data-nav-id': it.id, onclick: function (e) { linkClick(e, it.id); } }, h('span', { class: 'pf-nav-tab-i' }, ico(it.icon, 23), it.badge ? mkBadge(it.id, 'pf-nav-badge-dot') : null), h('span', { class: 'pf-nav-tab-l', text: labelOf(it, L) }));
        tabEls.push(a); ul.appendChild(h('li', null, a));
      });
      els.tabMore = h('button', { type: 'button', class: 'pf-nav-tab pf-nav-tab-more', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: function () { openSheet(); } }, h('span', { class: 'pf-nav-tab-i' }, ico('more', 23), h('span', { class: 'pf-nav-moredot', 'aria-hidden': 'true' })), h('span', { class: 'pf-nav-tab-l', text: L('nv_more') }));
      tabEls.push(els.tabMore); ul.appendChild(h('li', null, els.tabMore));
      els.tabbar = h('nav', { class: 'pf-nav-tabbar', 'aria-label': L('nv_aria_main') }, ul);
      layer.appendChild(els.tabbar);
    }
    function moveTabInd(animate) {
      if (!els.tabInd) { return; }
      var i = tabIndexFor(model, active), t = tabEls[i];
      tabEls.forEach(function (x, k) { x.classList.toggle('is-on', k === i); });
      if (!t || !t.offsetWidth) { els.tabInd.classList.remove('is-on'); return; }
      var li = t.parentNode, instant = animate === false;
      if (instant) { els.tabInd.style.transition = 'none'; }
      els.tabInd.style.width = li.offsetWidth + 'px'; els.tabInd.style.transform = 'translateX(' + li.offsetLeft + 'px)';
      els.tabInd.classList.add('is-on');
      if (instant) { void els.tabInd.offsetWidth; els.tabInd.style.transition = ''; }
    }
    var sheet = null, sheetOpener = null;
    function buildSheet() {
      if (sheet && sheet.wrap.parentNode) { sheet.wrap.parentNode.removeChild(sheet.wrap); }
      var title = h('h2', { class: 'pf-nav-sheet-t', id: pfx + '-st', text: L('nv_more') });
      var closeB = h('button', { type: 'button', class: 'pf-nav-iconb', 'aria-label': L('nv_close'), onclick: function () { closeSheet(true); } }, ico('close', 20));
      var head = h('div', { class: 'pf-nav-sheet-h' }, h('span', { class: 'pf-nav-grab', 'aria-hidden': 'true' }), h('div', { class: 'pf-nav-sheet-hr' }, title, closeB));
      var body = h('div', { class: 'pf-nav-sheet-b' });
      var quick = h('div', { class: 'pf-nav-quick', role: 'group', 'aria-label': L('nv_quick') });
      addItems.forEach(function (a) { quick.appendChild(h('button', { type: 'button', class: 'pf-nav-qa', onclick: function () { closeSheet(false); emit(a.id, { source: 'sheet' }); } }, h('span', { class: 'pf-nav-tile pf-nav-tile-hot' }, ico(a.icon, 22)), h('span', { text: a.label != null ? a.label : L(a.labelKey) }))); });
      body.appendChild(quick);
      model.sections.forEach(function (s) {
        var sec = h('section', { class: 'pf-nav-ssec2' });
        if (s.group) { sec.appendChild(h('h3', { class: 'pf-nav-sec', text: labelOf(s.group, L) })); }
        var list = h('div', { class: 'pf-nav-rows' });
        s.items.forEach(function (it) { var r = itemNode(it, { row: true, role: 'link' }); r.removeAttribute('tabindex'); list.appendChild(r); });
        sec.appendChild(list);
        if (s.pinned.length) { sec.appendChild(h('h3', { class: 'pf-nav-sec', text: L('nv_pinned') })); var pw = h('div', { class: 'pf-nav-pinwrap' }); s.pinned.forEach(function (it) { var p = pinNode(it); p.setAttribute('role', 'link'); p.removeAttribute('tabindex'); pw.appendChild(p); }); sec.appendChild(pw); }
        body.appendChild(sec);
      });
      var sets = h('section', { class: 'pf-nav-ssec2' });
      [['nv_theme', 'theme', ['light', 'dark', 'auto'], ['sun', 'moon', 'auto'], function () { return theme; }, setTheme], ['nv_density', 'density', ['comfortable', 'compact'], ['rows', 'rowsc'], function () { return density; }, setDensity]].forEach(function (d) {
        var row = h('div', { class: 'pf-nav-seg', role: 'radiogroup', 'aria-label': L(d[0]) });
        d[2].forEach(function (v, i) { var b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(d[4]() === v), class: 'pf-nav-segb', onclick: function () { d[5](v); emit(d[1], { value: v }); } }, ico(d[3][i], 17), h('span', { text: L('nv_' + d[1] + '_' + v) })); segs.push({ el: b, name: d[1], v: v }); row.appendChild(b); });
        sets.appendChild(h('h3', { class: 'pf-nav-sec', text: L(d[0]) })); sets.appendChild(row);
      });
      body.appendChild(sets);
      var dlg = h('div', { class: 'pf-nav-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': pfx + '-st', tabindex: '-1' }, head, body);
      var bd = h('div', { class: 'pf-nav-sheet-bd', onclick: function () { closeSheet(true); } });
      var wrapS = h('div', { class: 'pf-nav-sheet-wrap', hidden: true }, bd, dlg);
      layer.appendChild(wrapS);
      sheet = { wrap: wrapS, dlg: dlg, head: head, body: body, bd: bd };
      on(dlg, 'keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); closeSheet(true); }
        if (e.key === 'Tab') { var f = Array.prototype.slice.call(dlg.querySelectorAll(FOCUSABLE)); if (!f.length) { return; } var a = f[0], z = f[f.length - 1]; if (e.shiftKey && doc.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && doc.activeElement === z) { e.preventDefault(); a.focus(); } }
      });
      /* swipe down on the header (or the content when scrolled to the top) closes */
      var drag = null;
      function down(e) { if (e.pointerType === 'mouse') { return; } if (e.target.closest && e.target.closest('.pf-nav-sheet-b') && sheet.body.scrollTop > 0) { return; } drag = { y: e.clientY, t: Date.now(), dy: 0 }; }
      function move(e) { if (!drag) { return; } drag.dy = Math.max(0, e.clientY - drag.y); if (drag.dy > 4) { dlg.style.transition = 'none'; dlg.style.transform = 'translateY(' + drag.dy + 'px)'; bd.style.opacity = String(Math.max(0, 1 - drag.dy / 320)); } }
      function up() { if (!drag) { return; } var d = drag; drag = null; dlg.style.transition = ''; bd.style.opacity = ''; var v = d.dy / Math.max(1, Date.now() - d.t); if (d.dy > 110 || (d.dy > 30 && v > 0.6)) { closeSheet(true); } else { dlg.style.transform = ''; } }
      on(dlg, 'pointerdown', down); on(dlg, 'pointermove', move); on(dlg, 'pointerup', up); on(dlg, 'pointercancel', up);
    }
    function openSheet() {
      if (!sheet || !sheet.wrap.hidden) { return; }
      closeAll(); sheetOpener = doc.activeElement;
      sheet.wrap.hidden = false; sheet.dlg.style.transform = ''; void sheet.wrap.offsetWidth;
      sheet.wrap.classList.add('is-open'); els.tabMore.setAttribute('aria-expanded', 'true');
      later(function () { sheet.dlg.focus({ preventScroll: true }); }, 30);
    }
    function closeSheet(refocus) {
      if (!sheet || sheet.wrap.hidden) { return; }
      sheet.wrap.classList.remove('is-open'); els.tabMore.setAttribute('aria-expanded', 'false');
      var w = sheet.wrap; later(function () { if (!w.classList.contains('is-open')) { w.hidden = true; } }, reduced() ? 0 : 260);
      if (refocus && sheetOpener && sheetOpener.focus) { sheetOpener.focus({ preventScroll: true }); }
    }

    /* ---------- header scroll behaviour */
    var sc = { y: 0, hidden: false }, scRaf = 0;
    function onScroll(e) {
      var t = e.target, y;
      if (t === doc || t === doc.documentElement || t === doc.body) { y = root.pageYOffset || doc.documentElement.scrollTop || 0; } else if (t.nodeType === 1 && t.contains(els.header) && t.scrollHeight > t.clientHeight) { y = t.scrollTop; } else { return; }
      if (scRaf) { return; }
      scRaf = requestAnimationFrame(function () {
        scRaf = 0;
        els.header.classList.toggle('is-scrolled', y > 2);
        if (!mqPhone.matches) { if (sc.hidden) { sc = { y: y, hidden: false }; els.header.classList.remove('is-hidden'); } return; }
        var focusInside = els.header.contains(doc.activeElement) && doc.activeElement === els.input;
        var next = scrollStep(sc, y, { top: els.header.offsetHeight });
        if (next.hidden && (cur || focusInside)) { next.hidden = false; }
        if (next.hidden !== sc.hidden && next.hidden) { closeAll(); }
        sc = next; els.header.classList.toggle('is-hidden', sc.hidden);
        doc.documentElement.style.setProperty('--pf-nav-top', sc.hidden ? '0px' : els.header.offsetHeight + 'px');
      });
    }
    on(doc, 'scroll', onScroll, { capture: true, passive: true });

    /* ---------- responsive state */
    function onPhone() {
      var p = mqPhone.matches;
      host.classList.toggle('is-phone', p); layer.classList.toggle('is-phone', p);
      doc.documentElement.style.setProperty('--pf-nav-tabbar-space', p ? 'calc(var(--pn-tabbar-h, 64px) + env(safe-area-inset-bottom, 0px))' : '0px');
      doc.documentElement.classList.toggle('pf-nav-phone', p);
      if (cur) { closePop(false, true); }
      if (!p) { closeSheet(false); els.header.classList.remove('is-hidden'); sc = { y: sc.y, hidden: false }; }
      later(function () { layoutBar(); moveTabInd(false); }, 20);
    }
    if (mqPhone.addEventListener) { on(mqPhone, 'change', onPhone); }
    var ro = null;
    if (root.ResizeObserver) { ro = new ResizeObserver(function () { layoutBar(); moveTabInd(false); if (cur) { place(cur.p); } }); ro.observe(els.header); ro.observe(layer); cleanups.push(function () { ro.disconnect(); }); } else { on(root, 'resize', function () { layoutBar(); moveTabInd(false); }); }

    /* ---------- active + build + public API */
    function setActive(navId) {
      active = navId;
      var all = Array.prototype.slice.call(doc.querySelectorAll('[data-nav-id]')).filter(function (n) { return els.header.contains(n) || layer.contains(n); });
      all.forEach(function (n) { if (n.getAttribute('data-nav-id') === navId) { n.setAttribute('aria-current', 'page'); } else { n.removeAttribute('aria-current'); } });
      var ei = entryIndexFor(model, navId);
      barEntries.forEach(function (b, k) { b.el.classList.toggle('is-active', k === ei); if (b.kind === 'link') { b.el.setAttribute('aria-current', k === ei ? 'page' : 'false'); if (k !== ei) { b.el.removeAttribute('aria-current'); } } });
      els.moreBtn.classList.toggle('is-active', ei >= 0 && barEntries[ei] && barEntries[ei].el.classList.contains('is-ovf'));
      moveInd(true); moveTabInd(true);
      if (ei >= 0 && !barEntries[ei].el.classList.contains('is-ovf')) { layoutBar(); }
    }
    function build() {
      closeAll(); closeSheet(false);
      unregisterPops(function (k) { return k.indexOf('g:') === 0 || k === 'more'; });
      badgeNodes = {};
      model = buildModel(opts.items, opts.groups, { mobile: opts.mobile });
      if (!active || !model.byId[active]) { active = active && !model.byId[active] ? null : (model.bar[0] && model.bar[0].id); }
      buildBar(); buildTabbar(); buildSheet();
      setBarIdx(Math.max(0, entryIndexFor(model, active)), false);
      syncDots();
    }
    build(); buildAdd(); buildTheme(); buildBell(); buildSearch();
    if (opts.badges) { setBadges(opts.badges); }
    if (opts.notifications) { setNotifications(opts.notifications); }
    setActive(active);
    syncSeg(); onPhone();
    later(function () { layoutBar(); moveTabInd(false); }, 60);
    if (doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { layoutBar(); }); }
    requestAnimationFrame(function () { els.header.classList.add('is-in'); });

    return {
      setActive: setActive,
      setBadges: setBadges,
      setNotifications: setNotifications,
      setTheme: setTheme,
      setDensity: setDensity,
      setItems: function (items, groups) { opts.items = items; if (groups) { opts.groups = groups; } build(); setBadges(badges); setActive(active); layoutBar(); later(function () { moveTabInd(false); }, 30); },
      focusSearch: function () { els.input.focus(); els.input.select(); },
      closeMenus: function () { closeAll(); closeSheet(false); },
      element: els.header,
      destroy: function () {
        destroyed = true; closeAll();
        cleanups.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
        timers.forEach(clearTimeout); clearTimeout(hoverT); clearTimeout(leaveT); clearTimeout(sq.timer); cancelAnimationFrame(layoutRaf);
        if (els.header.parentNode) { els.header.parentNode.removeChild(els.header); }
        if (layer.parentNode) { layer.parentNode.removeChild(layer); }
        host.classList.remove('pf-nav-root', 'is-phone'); host.removeAttribute('data-pf-theme'); host.removeAttribute('data-scheme'); host.removeAttribute('data-density');
        doc.documentElement.classList.remove('pf-nav-phone'); doc.documentElement.style.removeProperty('--pf-nav-tabbar-space'); doc.documentElement.style.removeProperty('--pf-nav-top');
      }
    };
  }
  NAV.mount = mount;
  NAV.DEFAULT_ITEMS = DEFAULT_ITEMS; NAV.DEFAULT_GROUPS = DEFAULT_GROUPS; NAV.DEFAULT_ADD = DEFAULT_ADD;

  if (typeof module !== 'undefined' && module.exports) { module.exports = NAV; } else { root.PFNav = NAV; }
})(typeof window !== 'undefined' ? window : globalThis);
