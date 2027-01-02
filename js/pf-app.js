/* Paperflow - the app: five pages (Inbox, Review, Archive, Insights, Settings), the sorting machine, review stack, charts, document sheet. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h;
  /* Nextcloud's own translator for the palette keys that live in pf-palette.js (de/it were never merged into pf-i18n) */
  var t = function (k, p) {
    var r = PF.t(k, p);
    if (r === k && root.PFPalette && root.PFPalette.STRINGS) {
      var tab = root.PFPalette.STRINGS[PF.lang] || root.PFPalette.STRINGS.en, s = tab[k] != null ? tab[k] : root.PFPalette.STRINGS.en[k];
      if (s != null) { return String(s).replace(/\{(\w+)\}/g, function (m, x) { return p && p[x] != null ? p[x] : m; }); }
    }
    return r;
  };
  var S = { data: null, view: 'inbox', sub: null, docs: null, overview: null, rules: null, filters: {}, reviewIdx: 0, sheet: null, history: [] };
  var PAGES = ['inbox', 'review', 'archive', 'insights', 'settings'];
  var VIEW_ICONS = { inbox: 'inbox', review: 'review', archive: 'archive', insights: 'chart', settings: 'settings' };
  var SUB_ICONS = { about: 'sparkle', overview: 'chart', changes: 'copy', thread: 'link', pieces: 'puzzle', promises: 'coins', paid: 'bank', safecopy: 'lock', radar: 'clock', money: 'wallet', income: 'wallet', flow: 'chart', payrun: 'bank', binder: 'shield', subscriptions: 'repeat', warranties: 'shield', expiry: 'id', trail: 'clock', tempo: 'clock', tax: 'briefcase', expenses: 'receipt', savings: 'sparkle', year: 'star', retention: 'clock', general: 'settings', spaces: 'users', rules: 'rules', scanning: 'camera', mailin: 'mail' };
  var app, main, sheetHost;

  function today() { return (S.data && S.data.today) || new Date().toISOString().slice(0, 10); }
  function fail(e) { PF.toast(t('err') + (e && e.message ? ' (' + e.message + ')' : ''), null, null, 'err'); }

  /* ------------------------------------------------------------------ shell */
  var navApi = null, palette = null, alertTimer = null;

  /* the UI preferences (theme, density) are remembered per user, set in Settings and applied to the whole app */
  function applyUi(ui) {
    ui = ui || { theme: 'auto', density: 'comfortable' };
    var el = document.documentElement;
    el.setAttribute('data-pf-ui-theme', ui.theme || 'auto');
    el.setAttribute('data-pf-density', ui.density || 'comfortable');
  }
  function saveUi(patch) {
    var ui = Object.assign({}, S.data.settings.ui, patch);
    S.data.settings.ui = ui;
    applyUi(ui);
    if (navApi) { if (patch.theme) { navApi.setTheme(patch.theme); } if (patch.density) { navApi.setDensity(patch.density); } }
    return PF.api('POST', '/api/prefs', patch).catch(function () {});
  }

  /* ---- "Needs attention": deadlines, review, failures from /api/alerts, shown at the top of the Inbox */
  function alertLabel(a) {
    if (a.kind === 'due') { return t('kind_' + (a.dueKind || 'payment')) + ' · ' + PF.relDue(a.date, today()); }
    if (a.kind === 'review') { return t('ws_n_review_days', { n: a.days }); }
    if (a.kind === 'stale') { return t('ws_n_stale'); }
    return a.text || t('st_error');
  }
  function refreshAlerts() {
    return PF.api('GET', '/api/alerts').then(function (r) {
      S.alerts = r;
      var host = main && main.querySelector('.pf-attn-host');
      if (host) { drawAttention(host); }
    }).catch(function () {});
  }
  function alertSeen(keys) { if (keys.length) { PF.api('POST', '/api/alerts/seen', { keys: keys }).catch(function () {}); } }
  function onAlert(a, act) {
    alertSeen([a.key]);
    if (act === 'open') { if (a.docId) { location.hash = '#doc/' + a.docId; } return; }
    if (act === 'paid') { PF.api('PUT', '/api/doc/' + a.docId, { paid: true }).then(function () { PF.confetti(null, null, 40); PF.toast(t('paid_done')); S.docs = null; return load(); }).then(function () { refreshAlerts(); }).catch(fail); return; }
    if (act === 'reprocess') { PF.api('POST', '/api/doc/' + a.docId + '/reprocess').then(function () { PF.toast(t('reprocessed')); return load(); }).then(function () { refreshAlerts(); if (S.view === 'inbox') { render('inbox'); } }).catch(fail); }
  }
  function drawAttention(host) {
    host.innerHTML = '';
    // a bill that was due more than a year ago is history, not news
    var items = ((S.alerts && S.alerts.items) || []).filter(function (a) { return !(a.kind === 'due' && a.date && PF.days(a.date, today()) > 365); }).sort(function (a, b) { var o = { overdue: 0, urgent: 1, soon: 2, later: 3 }; return (o[a.urgency] == null ? 2 : o[a.urgency]) - (o[b.urgency] == null ? 2 : o[b.urgency]); });
    if (!items.length) { return; }
    var open = host.getAttribute('data-open') === '1', shown = open ? items : items.slice(0, 3);
    var list = h('ul', { class: 'pf-attn-list' });
    shown.forEach(function (a) {
      var money = a.amount != null ? ' · ' + PF.money(a.amount, a.currency) : '';
      var urg = a.kind === 'due' ? a.urgency : (a.kind === 'review' ? 'soon' : 'urgent');
      var act = a.action === 'paid' ? ['paid', t('mark_paid'), 'check'] : (a.action === 'reprocess' ? ['reprocess', t('reprocess'), 'refresh'] : ['open', t('open'), 'open']);
      list.appendChild(h('li', { class: 'pf-attn-item u-' + urg },
        h('i', { 'aria-hidden': 'true', style: { background: PF.URGENCY[urg] || PF.URGENCY.soon } }),
        h('button', { type: 'button', class: 'pf-attn-main', onclick: function () { onAlert(a, 'open'); } }, h('b', { text: a.title }), h('small', { text: alertLabel(a) + money })),
        a.docId ? h('button', { type: 'button', class: 'pf-btn pf-btn-s' + (urg === 'overdue' ? ' pf-btn-primary' : ''), onclick: function () { onAlert(a, act[0]); } }, PF.icon(act[2], 14), act[1]) : null));
    });
    host.appendChild(h('section', { class: 'pf-attn pf-card', 'aria-label': t('attn_title') },
      h('div', { class: 'pf-attn-head' }, h('span', { class: 'pf-attn-ico' }, PF.icon('bell', 17)), h('h3', { text: t('attn_title') }), h('span', { class: 'pf-muted', text: t('attn_n', { n: items.length }) }),
        items.length > 3 ? h('button', { type: 'button', class: 'pf-link', onclick: function () { host.setAttribute('data-open', open ? '0' : '1'); drawAttention(host); } }, open ? t('attn_less') : t('attn_all', { n: items.length })) : null),
      list));
  }

  /* ---- search index for the command palette */
  function loadIndex(force) {
    if (S.index && !force) { return Promise.resolve(S.index); }
    return PF.api('GET', '/api/index').then(function (r) { S.index = r.docs; return r.docs; });
  }
  function docMeta(d) { return [PF.typeLabel(d.type), d.date ? PF.date(d.date) : '', d.amount != null ? PF.money(d.amount, d.currency) : '', d.asn ? 'ASN ' + d.asn : ''].filter(Boolean).join(' · '); }
  function docFields(d) { return [d.correspondent || '', d.name || '', d.invoiceNo || '', d.date || '', d.amount != null ? PF.amountInput(d.amount) : '', PF.asnText ? PF.asnText(d) : '', d.subcategory || '']; }

  /* ---- actions shared by the + menu and the palette */
  function doAction(id) {
    switch (id) {
      case 'upload': pickFiles(); break;
      case 'new-case': go('cases/new'); break;
      case 'cases': go('cases'); break;
      case 'scan': location.href = PF.url('/scan'); break;
      case 'new-rule': go('settings/rules'); setTimeout(function () { editRule(null); }, 300); break;
      case 'ask': S.ask = ''; go('insights'); setTimeout(function () { var i = main.querySelector('.pf-ask input, .pf-ask textarea'); if (i) { i.focus(); } }, 500); break;
      case 'sort': go('inbox'); setTimeout(runMachine, 400); break;
      case 'export': case 'tax-package': location.href = PF.url('/api/tax/' + (S.taxYear || (new Date().getFullYear() - 1)) + '/package'); break;
      case 'new-expense': PF.exNew(); go('insights/expenses'); break;
      case 'share': PF.ws.shareDialog({ ctx: ctx() }); break;
      case 'share-log': PF.ws.shareDialog({ ctx: ctx(), tab: 'log' }); break;
      case 'separator': location.href = PF.url('/api/separator'); break;
      case 'asn-labels': go('settings/scanning'); break;
      case 'theme': var order = ['auto', 'light', 'dark'], cur = (S.data.settings.ui || {}).theme || 'auto'; var nx = order[(order.indexOf(cur) + 1) % 3]; saveUi({ theme: nx }); PF.toast(t('ws_theme_now', { v: t('nv_theme_' + nx) })); break;
      case 'density': saveUi({ density: ((S.data.settings.ui || {}).density === 'compact') ? 'comfortable' : 'compact' }); break;
      case 'save-view': if (S.view === 'archive' && PF.ws.hasFilters(S.filters)) { PF.ws.viewDialog(null, PF.ws.pickFilters(S.filters), function (sv) { if (sv) { S.viewId = sv.id; } render('archive'); }); } else { PF.toast(t('ws_save_view_hint')); go('archive'); } break;
    }
  }

  var NAV_ITEMS = [['inbox', 'inbox'], ['review', 'review'], ['archive', 'archive'], ['insights', 'insights'], ['insights/changes', 'changes'], ['insights/thread', 'thread'], ['insights/pieces', 'pieces'], ['insights/promises', 'promises'], ['insights/paid', 'paid'], ['insights/safecopy', 'safecopy'], ['insights/money', 'money'], ['insights/radar', 'radar'], ['insights/income', 'income'], ['insights/flow', 'flow'], ['insights/payrun', 'payrun'], ['insights/binder', 'binder'], ['insights/subscriptions', 'subscriptions'], ['insights/warranties', 'warranties'], ['insights/expiry', 'expiry'], ['insights/trail', 'trail'], ['insights/tempo', 'tempo'], ['insights/tax', 'tax'], ['insights/expenses', 'expenses'],
    ['insights/savings', 'savings'], ['insights/year', 'year'], ['insights/retention', 'retention'], ['settings', 'settings'], ['settings/rules', 'rules'], ['settings/scanning', 'scanning']];
  function paletteItems() {
    var items = [];
    NAV_ITEMS.forEach(function (n) {
      var k = n[1], page = n[0].split('/')[0];
      items.push({ id: 'nav:' + n[0], group: 'navigation', title: page === k ? t('nav_' + k) : t('nav_insights') + ' · ' + t('sub_' + k), subtitle: t('nvd_' + k), icon: SUB_ICONS[k] || VIEW_ICONS[k], keywords: k + ' ' + n[0] });
    });
    [['upload', 'upload', 'nv_add_upload', 'nv_add_upload_d'], ['scan', 'phone', 'nv_add_scan', 'nv_add_scan_d'], ['new-rule', 'bolt', 'nv_add_rule', 'nv_add_rule_d'], ['ask', 'ask', 'nv_add_ask', 'nv_add_ask_d'],
      ['sort', 'sparkle', 'ws_a_sort', 'ws_a_sort_d'], ['export', 'download', 'ws_a_export', 'ws_a_export_d'], ['tax-package', 'briefcase', 'ws_a_tax', 'ws_a_tax_d'], ['share', 'send', 'ws_share_title', 'ws_share_sub_short'], ['share-log', 'clock', 'ws_share_log', 'ws_share_sub_short'],
      ['new-expense', 'receipt', 'ex_pal_new', 'ex_pal_new_d'], ['new-case', 'folder', 'cs_pal_new', 'cs_pal_new_d'], ['cases', 'folder', 'cs_pal_cases', 'cs_pal_cases_d'], ['separator', 'download', 'sep_print', 'sep_print_d'], ['asn-labels', 'tag', 'asn_pal', 'asn_pal_d'], ['save-view', 'filter', 'ws_view_save', 'ws_view_sub'], ['theme', 'moon', 'ws_a_theme', 'ws_a_theme_d'], ['density', 'grid', 'ws_a_density', 'ws_a_density_d']].forEach(function (a) {
      items.push({ id: 'act:' + a[0], group: 'actions', title: t(a[2]), subtitle: t(a[3]), icon: a[1] });
    });
    if (PF.cases) { PF.cases.paletteItems(PF.cases.cases(), t).forEach(function (it) { items.push(it); }); }
    PF.ws.views.forEach(function (v) { items.push({ id: 'view:' + v.id, group: 'saved', title: v.name, subtitle: PF.ws.describe(v.filters).join(' · '), icon: v.icon }); });
    var seen = {};
    (S.index || []).forEach(function (d) { if (d.correspondent && !seen[d.correspondent]) { seen[d.correspondent] = 1; items.push({ id: 'corr:' + d.correspondent, group: 'correspondents', title: d.correspondent, subtitle: t('ws_c_open'), icon: 'user' }); } });
    return items;
  }
  function paletteSearch(q) {
    return loadIndex().then(function (docs) {
      return { documents: root.PFFuzzy.rank(q, docs, docFields, 8).map(function (r) { return { id: 'doc:' + r.item.id, title: (r.item.correspondent || r.item.name) + (r.item.invoiceNo ? ' · ' + r.item.invoiceNo : ''), subtitle: docMeta(r.item), icon: PF.typeIcon(r.item.type) }; }) };
    });
  }
  function onPalette(it) {
    var id = String(it.id), k = id.slice(0, id.indexOf(':')), v = id.slice(id.indexOf(':') + 1);
    if (k === 'nav') { go(v); } else if (k === 'act') { doAction(v); } else if (k === 'view') { go('v/' + v); } else if (k === 'corr') { go('c/' + encodeURIComponent(v)); } else if (k === 'doc') { location.hash = '#doc/' + v; } else if (k === 'case') { location.hash = '#case/' + v; }
  }

  function shell() {
    var rootEl = document.getElementById('pf-root');
    var head = h('div', { class: 'pf-head-host' });
    main = h('main', { class: 'pf-main', id: 'pf-main', tabindex: '-1' });
    sheetHost = h('div', { class: 'pf-sheet-host' });
    app = h('div', { class: 'pf-app' }, head, main, sheetHost);
    rootEl.innerHTML = '';
    rootEl.appendChild(app);
    var ui = S.data.settings.ui || {};
    applyUi(ui);
    navApi = PFNav.mount(head, {
      t: t, active: PFNav.tabFor(PFNav.resolveHash(location.hash)) || 'inbox', theme: ui.theme || 'auto', density: ui.density || 'comfortable',
      onNavigate: function (id) { go(id); },
      onAction: function (name) {
        if (name === 'palette') { palette.open(); return; }
        doAction(name);
      }
    });
    palette = PFPalette.mount({ t: t, icon: PF.icon, getItems: paletteItems, search: paletteSearch, onRun: onPalette,
      storage: { get: function () { return (S.data.settings.ui || {}).recent || []; }, set: function (v) { saveUi({ recent: v.map(function (x) { return x.id; }) }); S.data.settings.ui.recentItems = v; } }, shortcuts: shortcutSheet() });
    setupDrop();
    document.addEventListener('keydown', keys);
    root.addEventListener('hashchange', route);
    refreshAlerts();
    alertTimer = setInterval(function () { if (!document.hidden) { refreshAlerts(); } }, 90000);
    loadIndex().catch(function () {});
    if (PF.cases) { PF.cases.preload(); }
  }

  function shortcutSheet() {
    var g1 = t('ws_k_global'), g2 = t('ws_k_review'), g3 = t('ws_k_archive');
    return [
      { group: g1, keys: ['Mod', 'K'], label: t('ws_k_palette') }, { group: g1, keys: ['/'], label: t('ws_k_search') }, { group: g1, keys: ['?'], label: t('ws_k_help') }, { group: g1, keys: ['Esc'], label: t('ws_k_close') },
      { group: g2, keys: ['Enter'], label: t('ws_k_accept') }, { group: g2, keys: ['S'], label: t('ws_k_skip') }, { group: g2, keys: ['X'], label: t('ws_k_ignore') }, { group: g2, keys: ['E'], label: t('ws_k_edit') },
      { group: g3, keys: ['Shift', 'Click'], label: t('ws_k_range') }, { group: g3, keys: ['Esc'], label: t('ws_k_clear_sel') }
    ].concat(PF.motion ? PF.motion.shortcuts(t) : []);
  }

  function badges() {
    if (!navApi) { return; }
    var d = S.data || {};
    navApi.setBadges({ inbox: (d.pending || []).length, review: (d.review || []).length });
  }

  /* any route: new short ones and the hashes of earlier versions */
  function here() { if (S.view === 'case' && S.caseId) { return '#case/' + S.caseId; } if (S.view === 'cases') { return '#cases'; } return '#' + (S.view === 'insights' && S.sub && S.sub !== 'overview' ? 'insights/' + S.sub : (S.view === 'settings' && S.sub && S.sub !== 'general' ? 'settings/' + S.sub : (PAGES.indexOf(S.view) >= 0 ? S.view : 'inbox'))); }
  function go(v) {
    var r = PFNav.resolveHash(v), target = '#' + (/^(doc|c|v)\//.test(String(v).replace(/^#/, '')) ? String(v).replace(/^#/, '') : r.canonical);
    if (location.hash !== target) { location.hash = target; } else { route(); }
  }

  function route() {
    var r = PFNav.resolveHash(location.hash);
    if (r.redirect && r.page !== 'doc') { history.replaceState(null, '', '#' + r.canonical); }
    if (r.page === 'doc') { openDoc(r.arg); if (!main.firstChild) { render('inbox'); } return; }
    if (r.page === 'asn') {
      PF.api('GET', '/api/asn/' + r.arg).then(function (x) { history.replaceState(null, '', '#doc/' + x.id); route(); },
        function (e) { history.replaceState(null, '', '#archive'); route(); if (e.status === 404) { PF.toast(t('asn_notfound', { n: r.arg })); } else { fail(e); } });
      return;
    }
    closeSheet(true);
    if (r.page === 'sender') { renderCorrespondent(r.arg); return; }
    if (r.page === 'cases' || r.page === 'case') { renderCases(r); return; }
    if (r.page === 'view') { var sv = PF.ws.viewById(r.arg); S.viewId = sv ? sv.id : null; S.filters = sv ? PF.ws.toState(sv.filters) : {}; history.replaceState(null, '', '#archive'); render('archive'); return; }
    if (r.page === 'module') {
      S.view = 'module'; if (navApi) { navApi.setActive('settings'); }
      main.replaceChildren(); main.className = 'pf-main view-module';
      var descriptor = PF.modules.get(r.arg);
      if (!descriptor || !PF.modules.enabled(r.arg)) { go('settings/extensions'); return; }
      main.appendChild(section(t(descriptor.labelKey), null)); PF.modules.mount(r.arg, main, ctx()); return;
    }
    render(r.page, r.sub);
  }

  function renderCases(r) {
    S.view = r.page; S.caseId = r.page === 'case' ? r.arg : null;
    if (navApi) { navApi.setActive('archive'); }
    main.innerHTML = '';
    main.className = 'pf-main view-cases';
    if (r.page === 'case') { PF.views.case(main, ctx(), r.arg); } else { PF.views.cases(main, ctx(), r.sub); }
    PF.animate(main, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  function renderCorrespondent(name) {
    if (S.view !== 'correspondent') { S.cameFrom = S.view; }
    S.view = 'correspondent';
    if (navApi) { navApi.setActive('archive'); }
    main.innerHTML = '';
    main.className = 'pf-main view-correspondent';
    PF.ws.viewCorrespondent(main, ctx(), name);
    PF.animate(main, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  function render(v, sub) {
    if (PAGES.indexOf(v) < 0) { v = 'inbox'; }
    S.view = v;
    S.sub = v === 'insights' ? (sub || S.sub || 'overview') : (v === 'settings' ? (sub || 'general') : null);
    if (v === 'insights' && sub == null) { S.sub = (PFNav.INSIGHTS.indexOf(S.sub) >= 0 ? S.sub : 'overview'); }
    if (navApi) { navApi.setActive(v); }
    main.innerHTML = '';
    main.className = 'pf-main view-' + v;
    var fn = ({ inbox: viewInbox, review: viewReview, insights: viewInsights, archive: viewArchive, settings: viewSettings })[v];
    fn(main, ctx());
    main.appendChild(aboutFooter());
    PF.animate(main, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  /* what the extra views (pf-insights.js, pf-money.js, pf-mega views) may use */
  function ctx() { return { S: S, go: go, pickFiles: pickFiles, importFiles: uploadFiles, today: today, section: section, emptyArt: emptyArt, docCard: docCard, fail: fail, openDoc: function (id) { location.hash = '#doc/' + id; }, load: load, badges: badges, reloadAll: function () { S.docs = null; S.index = null; return load().then(function () { loadIndex(true).catch(function () {}); render(S.view, S.sub); }); } }; }

  function load() {
    return Promise.all([PF.api('GET', '/api/inbox'), PF.modules.refresh()]).then(function (results) {
      var d = results[0];
      S.data = d;
      PF.lang = (d.settings && d.settings.lang) || PF.lang;
      PF.setCustomTypes(d.settings && d.settings.customTypes);
      badges();
      return d;
    });
  }

  /* page header; inside the Insights/Settings pages the sub-views get a lighter header under the pills */
  function section(title, sub, actions, light) {
    var ico = !light && VIEW_ICONS[S.view] ? h('span', { class: 'pf-sec-ico', 'aria-hidden': 'true' }, PF.icon(VIEW_ICONS[S.view], 22)) : null;
    var gear = !light && S.view !== 'settings' ? h('a', { class: 'pf-gear', href: '#settings', 'aria-label': t('nav_settings'), title: t('nav_settings') }, PF.icon('settings', 19)) : null;
    return h('div', { class: 'pf-sec-head' + (light ? ' light' : '') }, h('div', null, ico, light ? h('h3', { text: title }) : h('h2', { text: title }), sub ? h('p', { class: 'pf-sub', text: sub }) : null), (actions || gear) ? h('div', { class: 'pf-actions' }, actions, gear) : null);
  }

  function emptyArt(kind) {
    var colors = ['#6d5bf4', '#22c3ee', '#f472b6', '#10b981'];
    var s = PF.svg('svg', { viewBox: '0 0 220 150', class: 'pf-empty-art ' + kind, 'aria-hidden': 'true' });
    s.appendChild(PF.svg('ellipse', { cx: 110, cy: 136, rx: 80, ry: 8, class: 'pf-ea-shadow' }));
    [0, 1, 2].forEach(function (i) {
      var g = PF.svg('g', { class: 'pf-ea-sheet s' + i, transform: 'translate(' + (52 + i * 30) + ' ' + (24 + (i % 2) * 8) + ') rotate(' + (i - 1) * 9 + ' 30 40)' });
      g.appendChild(PF.svg('rect', { width: 60, height: 80, rx: 6, class: 'pf-ea-paper' }));
      g.appendChild(PF.svg('rect', { x: 8, y: 10, width: 26, height: 6, rx: 3, fill: colors[i] }));
      [24, 33, 42, 51].forEach(function (y, k) { g.appendChild(PF.svg('rect', { x: 8, y: y, width: 44 - k * 6, height: 4, rx: 2, class: 'pf-ea-line' })); });
      s.appendChild(g);
    });
    s.appendChild(PF.svg('path', { d: 'M40 118 h140 l-10 18 h-120z', class: 'pf-ea-tray' }));
    if (kind === 'done') { s.appendChild(PF.svg('path', { d: 'M150 30 l10 10 l22 -24', class: 'pf-ea-check' })); }
    var GLYPH = { money: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6', rules: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
      shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', hello: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' };
    if (GLYPH[kind]) {
      var defs = PF.svg('defs'), lg = PF.svg('linearGradient', { id: 'pf-ea-g', x1: 0, y1: 0, x2: 1, y2: 1 });
      lg.appendChild(PF.svg('stop', { offset: '0', 'stop-color': '#6d5bf4' }));
      lg.appendChild(PF.svg('stop', { offset: '1', 'stop-color': '#22c3ee' }));
      defs.appendChild(lg);
      s.insertBefore(defs, s.firstChild);
      var b = PF.svg('g', { class: 'pf-ea-badge', transform: 'translate(152 14)' });
      b.appendChild(PF.svg('circle', { cx: 22, cy: 22, r: 22 }));
      var gl = PF.svg('g', { transform: 'translate(10 10)' });
      gl.appendChild(PF.svg('path', { d: GLYPH[kind] }));
      b.appendChild(gl);
      s.appendChild(b);
      if (kind === 'money') {
        [0, 1, 2].forEach(function (i) { var c = PF.svg('g', { class: 'pf-ea-coin' }); c.appendChild(PF.svg('ellipse', { cx: 34 + i * 16, cy: 112 - i * 7, rx: 13, ry: 5, fill: ['#f5b400', '#f59e0b', '#fbbf24'][i], stroke: '#b45309', 'stroke-width': 1 })); s.appendChild(c); });
      }
    }
    return s;
  }

  /* ------------------------------------------------------------------ upload / drop */
  var uploadStatus = '';
  function showUploadStatus(message) {
    uploadStatus = message;
    var status = main.querySelector('.pf-upload-status');
    if (status) { status.textContent = message; }
  }
  function uploadFiles(files, options) {
    var d = S.data;
    if (!d || !files || !files.length) { return; }
    var list = Array.prototype.slice.call(files).filter(function (f) { return /\.(pdf|jpe?g|png|tiff?|webp|heic|heif|xml)$/i.test(f.name); });
    if (!list.length) { PF.toast(t('upload_unsupported'), null, null, 'err'); return; }
    options = options || {};
    if (options.interactive !== false && S.view !== 'inbox') { go('inbox'); }
    /* into a shared space: the file goes straight into its inbox (the server reads it as the owner) */
    var into = PF.spaces && options.interactive !== false ? PF.spaces.destination(d.spaces, PF.spaces.chosen(), d.settings.inbox) : null;
    if (into && into.space) {
      var sent = 0;
      return list.reduce(function (p, f) { return p.then(function () { return PF.upload(d.davRoot, into.inbox, f).then(function () { sent++; }); }); }, Promise.resolve())
        .then(function () { PF.toast(t('sp_uploaded', { name: into.space.name, n: sent })); return load(); }).then(function () { go('inbox'); watchProcessing(); }).catch(fail);
    }
    var task = options.interactive === false
      ? PF.imports.run(list, { signal: new AbortController().signal, ocr: false, status: function () {}, upload: function (f) { return PF.upload(d.davRoot, d.settings.inbox, f); }, error: function (f, e) { fail(e); return Promise.resolve('skip'); } })
      : PF.imports.direct(list, {
        davRoot: d.davRoot, inbox: d.settings.inbox, ocrImportMode: d.settings.ocrImportMode, uploadLimits: d.settings.ocrUploadLimits,
        status: showUploadStatus, error: function (file, error, limits) {
          var text = limits && error.message === 'upload_size_limit'
            ? t('upload_size_limit', { name: file.name, size: limits.maxBytes / (1024 * 1024) })
            : t('import_file_failed', { name: file.name });
          PF.toast(text, null, null, 'err');
        },
      });
    return task.then(function (result) {
      if (!result.uploaded.length) { return; }
      PF.toast(t('uploaded', { n: result.uploaded.length }));
      if (result.fallback && result.fallback.length) { PF.toast(t('import_original_saved', { n: result.fallback.length })); }
      if (result.review && result.review.length) { PF.toast(t('import_ocr_review', { n: result.review.length }), t('open_review'), function () { go('review'); }); }
      return load().then(function () {
        go('inbox'); setTimeout(runMachine, 500);
      });
    }).catch(fail);
  }

  /* files shared from the phone's share sheet were parked in the cache by the service worker: upload them with the user's own session */
  function importShared() {
    if (!root.caches || !root.caches.open || !S.data) { return Promise.resolve(); }
    return root.caches.open('pf-share').then(function (c) {
      return c.keys().then(function (keys) {
        if (!keys.length) { return null; }
        return Promise.all(keys.map(function (k) {
          return c.match(k).then(function (r) { return r ? r.blob().then(function (b) { var n = 'shared'; try { n = decodeURIComponent(r.headers.get('X-Name') || 'shared'); } catch (e) { n = 'shared'; } return new File([b], n, { type: b.type }); }) : null; });
        })).then(function (files) {
          files = files.filter(Boolean);
          return Promise.all(keys.map(function (k) { return c.delete(k); })).then(function () { if (files.length) { PF.toast(t('share_received', { n: files.length })); uploadFiles(files, { interactive: false }); } });
        });
      });
    }).catch(function () {});
  }

  function setupDrop() {
    var over = h('div', { class: 'pf-dropover', 'aria-hidden': 'true' }, h('div', { class: 'pf-drop-card' }, PF.icon('upload', 40), h('b', { text: t('drop_here') }), h('span', { text: t('drop_sub') })));
    app.appendChild(over);
    var depth = 0;
    // on "Paid?" a dropped bank export is read in the browser: it must never end up in the inbox
    var bank = function () { return S.view === 'insights' && S.sub === 'paid' && !!PF.paidDrop; }, off = function () { over.classList.remove('on'); app.classList.remove('pf-pa-dragging'); };
    app.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) { depth++; (bank() ? app : over).classList.add(bank() ? 'pf-pa-dragging' : 'on'); e.preventDefault(); } });
    app.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) { off(); } });
    app.addEventListener('dragover', function (e) { e.preventDefault(); });
    app.addEventListener('drop', function (e) { e.preventDefault(); depth = 0; off(); if (bank()) { PF.paidDrop(e.dataTransfer.files); return; } uploadFiles(e.dataTransfer.files); });
  }

  function pickFiles(options) {
    var inp = h('input', { type: 'file', multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.tif,.tiff,.webp,.heic,.heif,.xml,application/pdf,image/*,application/xml,text/xml', style: { display: 'none' } });
    inp.addEventListener('change', function () { uploadFiles(inp.files, options); inp.remove(); });
    document.body.appendChild(inp);
    inp.click();
  }

  /* ------------------------------------------------------------------ inbox */
  var machine = null;
  function runMachine() {
    if (!machine || machine.busy || !S.data.pending.length) { return; }
    var btn = main.querySelector('.pf-sort-btn');
    if (btn) { btn.disabled = true; btn.classList.add('busy'); btn.querySelector('span').textContent = t('sorting'); }
    machine.run(function () { return PF.api('POST', '/api/process', { limit: 1 }); }, function (doc) {
      if (doc.status === 'review' || doc.status === 'filed') { S.data.total = (S.data.total || 0) + 1; }
      if (doc.status === 'review') { S.data.review.push(doc); } else if (doc.status === 'filed') { S.data.recent.unshift(doc); S.data.drawers[doc.type] = (S.data.drawers[doc.type] || 0) + 1; }
      S.data.pending = S.data.pending.filter(function (p) { return p.fileId !== doc.fileId; });
      badges();
      renderRecent();
    }).then(function () { return load(); }).then(function () {
      var rib = main.querySelector('.pf-ribbon');
      if (rib) { rib.replaceWith(ribbon(S.data)); }
      updateProcessingNote();
      watchProcessing();
      var filed = S.data.recent.length;
      if (btn) { btn.disabled = false; btn.classList.remove('busy'); }
      updateSortBtn();
      renderRecent();
      renderHistory();
      if (S.data.review.length) { PF.toast(t('review_waiting', { n: S.data.review.length }), t('open_review'), function () { go('review'); }); } else if (filed) {
        PF.toast(t('all_sorted'));
        var cab = main.querySelector('.pf-cabinet');
        var r = cab ? cab.getBoundingClientRect() : null;
        PF.confetti(r ? r.left + r.width / 2 : null, r ? r.top + 40 : null, 120);
      }
      maybeOnboard();
    }).catch(fail);
  }

  function updateSortBtn() {
    var btn = main.querySelector('.pf-sort-btn');
    if (!btn) { return; }
    var n = S.data.pending.length;
    btn.querySelector('span').textContent = n ? t('sort_n', { n: n }) : t('sort_none');
    btn.disabled = !n;
  }

  /* a document that is being read (the server starts right after the upload) is counted in the archive but is neither waiting nor in the review yet: say so, and look again until it is done */
  var watching = null;
  function updateProcessingNote() {
    var box = main.querySelector('.pf-processing-note');
    if (!box) { return; }
    var n = S.data && S.data.processing ? S.data.processing.length : 0;
    box.hidden = !n;
    if (n) { box.querySelector('span').textContent = n === 1 ? t('proc_one') : t('proc_n', { n: n }); }
  }
  function stopWatching() { if (watching) { clearInterval(watching); watching = null; } }
  function watchProcessing() {
    if (watching || !S.data || !S.data.processing || !S.data.processing.length) { return; }
    var tries = 0;
    watching = setInterval(function () {
      tries++;
      PF.api('GET', '/api/inbox').then(function (d) {
        var before = S.data && S.data.review ? S.data.review.length : 0;
        S.data = d; badges();
        if (d.processing.length && tries < 80) { updateProcessingNote(); return; }
        stopWatching();
        if (S.view === 'inbox' && location.hash.indexOf('#doc/') !== 0) { render('inbox'); }
        if (d.review.length > before) { PF.toast(t('review_waiting', { n: d.review.length }), t('open_review'), function () { go('review'); }); } else if (!d.processing.length) { PF.toast(t('proc_done')); }
      }).catch(stopWatching);
    }, 3000);
  }

  function viewInbox() {
    var d = S.data;
    var sortBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-hero pf-sort-btn', onclick: runMachine }, PF.icon('bolt', 18), h('span'));
    main.appendChild(section(t('inbox_title'), t('inbox_sub', { path: '/' + d.settings.inbox }), [
      h('button', { type: 'button', class: 'pf-btn', onclick: pickFiles }, PF.icon('upload', 17), h('span', { text: t('upload') })),
      sortBtn]));
    var dest = PF.spaces && PF.spaces.picker(d.spaces);
    if (dest) { main.appendChild(dest); }
    main.appendChild(h('div', { class: 'pf-muted pf-upload-status', role: 'status', text: uploadStatus }));
    var attn = h('div', { class: 'pf-attn-host' });
    main.appendChild(attn);
    if (S.alerts) { drawAttention(attn); }
    main.appendChild(ribbon(d));
    var mailBar = null, wasChecking = false, lastRunId = null;
    var stripHost = h('div', { class: 'pf-mail-strip-host' });
    function drawMailStrip() {
      stripHost.innerHTML = '';
      var st = PF.mail && PF.mail.inboxStrip ? PF.mail.inboxStrip({ S: S, docCard: docCard }) : null;
      if (st) { stripHost.appendChild(st); }
    }
    if (PF.mail) {
      mailBar = h('div', { class: 'pf-mail-inbox-bar' });
      mailBar.appendChild(PF.mail.inboxChip());
      main.appendChild(mailBar);
      wasChecking = PF.mail.checking;
      var onMail = function () {
        if (!mailBar.isConnected) { document.removeEventListener('pf-mail-change', onMail); return; }
        var st = PF.mail.status, r = st && st.recentRuns && st.recentRuns[0];
        if (wasChecking && !PF.mail.checking && r && r.id !== lastRunId && r.docs > 0) {
          lastRunId = r.id;
          PF.mail.animateImport(mailBar, r.docs);
          load().then(function () { if (mailBar.isConnected) { drawMailStrip(); } }).catch(function () {});
        }
        wasChecking = PF.mail.checking;
      };
      document.addEventListener('pf-mail-change', onMail);
    }
    main.appendChild(h('div', { class: 'pf-processing-note', role: 'status', hidden: true }, PF.icon('refresh', 16), h('span')));
    updateProcessingNote();
    var mh = h('div', { class: 'pf-machine-host' });
    main.appendChild(mh);
    main.appendChild(h('div', { class: 'pf-onboard-host' }));
    machine = new PF.Machine(mh, { onDrawer: function (type) { if (type === 'review') { go('review'); } else { S.filters = { type: type }; go('archive'); } } });
    machine.setPending(d.pending);
    machine.setCounts(d.drawers, d.review.length);
    updateSortBtn();
    main.appendChild(stripHost);
    drawMailStrip();
    var grid = h('div', { class: 'pf-inbox-grid' },
      h('section', { class: 'pf-card pf-recent-card' }, h('h3', { text: t('recent') }), h('div', { class: 'pf-recent' })),
      h('section', { class: 'pf-card pf-history-card' }, h('h3', { text: t('activity') }), h('ul', { class: 'pf-history' })));
    main.appendChild(grid);
    renderRecent();
    renderHistory();
    maybeOnboard();
    // documents the background job sorted since the last visit fly in once
    var key = 'pf-seen-' + d.uid, seen = 0;
    try { seen = +(localStorage.getItem(key) || 0); } catch (e) { seen = 0; }
    var fresh = d.recent.filter(function (x) { return x.filedAt > seen; });
    try { localStorage.setItem(key, String(Math.floor(Date.now() / 1000))); } catch (e) { /* private mode */ }
    if (seen && fresh.length && !PF.reduced()) {
      var c = JSON.parse(JSON.stringify(d.drawers));
      fresh.forEach(function (x) { c[x.type] = Math.max(0, (c[x.type] || 0) - 1); });
      machine.setCounts(c, d.review.length);
      setTimeout(function () { PF.toast(t('while_away', { n: fresh.length })); machine.replay(fresh); }, 500);
    }
    if (d.pending.length && root.sessionStorage && sessionStorage.getItem('pf-autorun') === '1') { setTimeout(runMachine, 600); }
    watchProcessing();
  }

  /* the live numbers above the machine */
  function ribbon(d) {
    var week = d.recent.length, due = 0, over = 0;
    d.recent.concat(d.review).forEach(function (x) { if (x.due && !x.paid) { var u = PF.urgency(x.due, today()); if (u === 'overdue') { over++; } else if (u !== 'later') { due++; } } });
    var chip = function (icon, n, label, cls, go2) {
      var b = h('b', { text: '0' });
      var el = h(go2 ? 'button' : 'span', { class: 'pf-rib ' + (cls || ''), type: go2 ? 'button' : null, onclick: go2 || null }, h('span', { class: 'pf-rib-ico' }, PF.icon(icon, 15)), b, h('span', { text: label }));
      setTimeout(function () { PF.countUp(b, n); }, 200);
      return el;
    };
    return h('div', { class: 'pf-ribbon' },
      chip('sparkle', week, t('rib_sorted')), chip('review', d.review.length, t('rib_review'), d.review.length ? 'warn' : '', function () { go('review'); }),
      chip('bell', due, t('rib_due'), due ? 'hot' : '', function () { go('insights/money'); }), chip('archive', d.total, t('rib_total'), '', function () { S.filters = {}; go('archive'); }));
  }

  function docCard(doc, opts) {
    opts = opts || {};
    var paper = PF.paper(doc, { small: true, lazy: true });
    var c = h('button', { type: 'button', class: 'pf-doc', dataset: { flip: 'd' + doc.id, id: doc.id }, style: { '--c': PF.typeColor(doc.type) }, onclick: function () { location.hash = '#doc/' + doc.id; }, title: PF.pagesLabel(doc) || null, 'aria-label': (doc.correspondent || doc.name) + ', ' + PF.typeLabel(doc.type) + (PF.pagesLabel(doc) ? ', ' + PF.pagesLabel(doc) : '') },
      h('div', { class: 'pf-doc-thumb' }, paper, h('span', { class: 'pf-doc-type', 'aria-hidden': 'true' }, PF.icon(PF.typeIcon(doc.type), 14)), PF.pageBadge(doc), doc.status === 'review' ? h('span', { class: 'pf-doc-flag', text: t('needs_look') }) : null,
        doc.due && doc.urgency && doc.urgency !== 'later' && !doc.paid ? h('span', { class: 'pf-doc-due u-' + doc.urgency, text: PF.relDue(doc.due, today()) }) : null),
      h('div', { class: 'pf-doc-meta' },
        h('span', { class: 'pf-doc-chips' }, h('span', { class: 'pf-type-chip' }, PF.icon(PF.typeIcon(doc.type), 12), h('span', { text: PF.typeLabel(doc.type) })), PF.subChip ? PF.subChip(doc) : null, PF.spaces ? PF.spaces.badge(doc, S.data && S.data.spaces) : null),
        h('b', { class: 'pf-doc-corr', text: doc.correspondent || doc.original }),
        h('span', { class: 'pf-doc-sub' }, h('span', { text: doc.date ? PF.date(doc.date) : '' }), doc.amount != null ? h('span', { class: 'pf-doc-amt', text: PF.money(doc.amount, doc.currency) }) : null),
        PF.mail && PF.mail.provChip ? PF.mail.provChip(doc) : null));
    if (opts.compact) { c.classList.add('compact'); }
    return c;
  }

  function renderRecent() {
    var host = main.querySelector('.pf-recent');
    if (!host) { return; }
    host.innerHTML = '';
    var list = S.data.recent.slice(0, 12);
    if (!list.length) { host.appendChild(h('p', { class: 'pf-muted', text: t('recent_none') })); return; }
    list.forEach(function (d) { host.appendChild(docCard(d, { compact: true })); });
  }

  function historyLabel(l) {
    var name = l.doc ? (l.doc.correspondent || l.doc.name) : '#' + l.docId;
    var batch = l.kind === 'bulk' && (l.entries || [])[0];
    if (batch && batch.what === 'relocate') { return t('mv_log', { n: (batch.docIds || []).length }); }
    if (l.kind === 'split') {
      var sp = (l.entries || []).filter(function (e) { return e.op === 'split_parts'; })[0];
      if (sp && sp.names) { return t('sp_log_split', { name: l.doc && l.doc.name ? l.doc.name : name, n: sp.names.length }); }
    }
    return t('log_' + l.kind, { name: name });
  }

  function renderHistory() {
    var host = main.querySelector('.pf-history');
    if (!host) { return; }
    PF.api('GET', '/api/history').then(function (r) {
      host.innerHTML = '';
      var all = r.history.filter(function (l) { return l.kind !== 'ocr'; }), list = all.slice(0, 9);
      // a split that can still be undone always stays in sight, even when later filing entries push it down
      var sp = all.filter(function (l) { return l.kind === 'split' && !l.undone; })[0];
      if (sp && list.indexOf(sp) < 0) { list = list.slice(0, 8).concat([sp]); }
      if (!list.length) { host.appendChild(h('li', { class: 'pf-muted', text: t('activity_none') })); return; }
      list.forEach(function (l) {
        var move = (l.entries || []).filter(function (e) { return e.op === 'move'; })[0];
        host.appendChild(h('li', { class: l.undone ? 'undone' : '' },
          h('span', { class: 'pf-h-dot k-' + l.kind }),
          h('span', { class: 'pf-h-main' }, h('b', { text: historyLabel(l) }), h('small', { text: (move ? move.to.split('/').slice(-2).join('/') + ' · ' : '') + PF.ago(l.created) + (l.actor && S.data && l.actor !== S.data.uid ? ' · ' + t('log_by', { name: l.actor }) : '') })),
          l.undone ? h('em', { text: t('undone') }) : (['file', 'accept', 'edit', 'ignore', 'match', 'bulk', 'split', 'remove'].indexOf(l.kind) >= 0 ? h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', title: l.kind === 'split' ? t('sp_undo_title') : null, onclick: function () { undo(l.id); } }, PF.icon('undo', 15), t('undo')) : null)));
      });
    }).catch(function () {});
  }

  function undo(logId) {
    return PF.api('POST', '/api/undo/' + logId).then(function (r) {
      PF.toast(r.problems && r.problems.length ? t('undo_partial', { n: r.problems.length }) : t('undo_done'));
      S.docs = null;
      return load().then(function () { if (S.sheet) { openDoc(S.sheet, true); } render(S.view, S.sub); });
    }).catch(fail);
  }

  /* onboarding: drop the first document, watch it get sorted, set a rule */
  function maybeOnboard() {
    var host = main.querySelector('.pf-onboard-host');
    if (!host) { return; }
    var d = S.data;
    host.innerHTML = '';
    if (d.settings.onboarded) { return; }
    var s1 = d.total > 0 || d.pending.length > 0, s2 = d.total > 0, s3 = false;
    var step = function (n, done, title, text, action) {
      return h('li', { class: 'pf-step' + (done ? ' done' : '') }, h('span', { class: 'pf-step-n' }, done ? PF.icon('check', 16) : String(n)), h('div', null, h('b', { text: title }), h('p', { text: text }), action || null));
    };
    var card = h('section', { class: 'pf-onboard' + (s2 ? ' compact' : '') },
      h('div', { class: 'pf-onb-art' }, emptyArt('hello')),
      h('div', { class: 'pf-onb-body' },
        h('h3', { text: t('onb_title') }), h('p', { class: 'pf-sub', text: t('onb_sub') }),
        h('ol', { class: 'pf-steps' },
          step(1, s1, t('onb_1'), t('onb_1_text', { path: '/' + d.settings.inbox }), s1 ? null : h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: pickFiles }, PF.icon('upload', 16), t('upload'))),
          step(2, s2, t('onb_2'), t('onb_2_text'), s1 && !s2 ? h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: runMachine }, PF.icon('bolt', 16), t('sort_now')) : null),
          step(3, s3, t('onb_3'), t('onb_3_text'), s2 ? h('button', { type: 'button', class: 'pf-btn', onclick: function () { go('rules'); setTimeout(function () { editRule(suggestRule()); }, 300); } }, PF.icon('rules', 16), t('onb_3_btn')) : null)),
        h('button', { type: 'button', class: 'pf-link', text: t('onb_skip'), onclick: function () { PF.api('POST', '/api/settings', { onboarded: true }).then(function (s) { S.data.settings = s; maybeOnboard(); }); } })));
    host.appendChild(card);
  }

  function suggestRule() {
    var doc = S.data.recent[0];
    return { name: '', match: 'all', enabled: true, conditions: [{ field: 'correspondent', op: 'is', value: doc ? doc.correspondent || '' : '' }], actions: [{ action: 'tag', value: '' }] };
  }

  /* ------------------------------------------------------------------ review */
  function viewReview() {
    var list = S.data.review;
    main.appendChild(section(t('review_title'), list.length ? t('review_sub', { n: list.length }) : t('review_empty_sub'), list.length ? [PF.autopilot ? PF.autopilot.runButton({ undo: undo, after: function () { S.docs = null; load().then(function () { render(S.view, S.sub); }); } }) : null, h('span', { class: 'pf-kbd-hint' }, PF.icon('keyboard', 16), t('review_keys'))] : null));
    if (!list.length) {
      main.appendChild(h('div', { class: 'pf-empty' }, emptyArt('done'), h('h3', { text: t('review_empty') }), h('p', { class: 'pf-sub', text: t('review_empty_text') }), h('button', { type: 'button', class: 'pf-btn', onclick: function () { go('inbox'); } }, PF.icon('inbox', 16), t('nav_inbox'))));
      return;
    }
    S.reviewIdx = Math.min(S.reviewIdx, list.length - 1);
    var stack = h('div', { class: 'pf-stack' });
    main.appendChild(stack);
    drawStack(stack);
  }

  function drawStack(stack) {
    var list = S.data.review;
    stack.innerHTML = '';
    if (!list.length) { render('review'); return; }
    var order = list.slice(S.reviewIdx).concat(list.slice(0, S.reviewIdx));
    order.slice(1, 3).reverse().forEach(function (d, i, arr) {
      stack.appendChild(h('div', { class: 'pf-stack-back', style: { '--i': arr.length - i } }));
    });
    var card = reviewCard(order[0]);
    stack.appendChild(card);
    stack.appendChild(h('div', { class: 'pf-stack-count', text: t('n_of_m', { n: 1, m: list.length }) }));
  }

  function fieldRow(label, conf, input, color) {
    var c = conf == null ? null : Math.round(conf * 100);
    return h('label', { class: 'pf-field', style: { '--c': color || 'var(--pf-accent)' } },
      h('span', { class: 'pf-field-l' }, label, c != null ? h('span', { class: 'pf-conf-num' + (c < 60 ? ' low' : ''), text: c + '%' }) : null),
      input,
      c != null ? h('span', { class: 'pf-conf', title: t('confidence') + ' ' + c + '%' }, h('span', { class: 'pf-conf-fill', style: { width: c + '%' } })) : null);
  }

  function typePicker(value, onChange) {
    var wrap = h('div', { class: 'pf-typepick', role: 'radiogroup', 'aria-label': t('f_type') });
    PF.allTypes().forEach(function (ty) {
      var b = h('button', { type: 'button', role: 'radio', 'aria-checked': ty === value ? 'true' : 'false', class: 'pf-tp' + (ty === value ? ' on' : ''), style: { '--c': PF.typeColor(ty) }, text: PF.typeLabel(ty), onclick: function () {
        wrap.querySelectorAll('.pf-tp').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onChange(ty);
      } });
      wrap.appendChild(b);
    });
    return wrap;
  }

  function tagInput(tags, onChange) {
    var list = tags.slice();
    var wrap = h('div', { class: 'pf-tags-in' });
    var inp = h('input', { type: 'text', placeholder: t('tag_add'), 'aria-label': t('f_tags'), list: 'pf-tag-list' });
    var draw = function () {
      wrap.querySelectorAll('.pf-tag').forEach(function (x) { x.remove(); });
      list.forEach(function (tg, i) {
        wrap.insertBefore(h('span', { class: 'pf-tag', style: { '--h': PF.hue(tg) } }, tg, h('button', { type: 'button', 'aria-label': t('remove') + ' ' + tg, onclick: function () { list.splice(i, 1); draw(); onChange(list.slice()); } }, '×')), inp);
      });
    };
    inp.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ',') && inp.value.trim()) { e.preventDefault(); e.stopPropagation(); if (list.indexOf(inp.value.trim()) < 0) { list.push(inp.value.trim()); } inp.value = ''; draw(); onChange(list.slice()); }
      if (e.key === 'Backspace' && !inp.value && list.length) { list.pop(); draw(); onChange(list.slice()); }
    });
    wrap.appendChild(inp);
    draw();
    return wrap;
  }

  /* editable fields of a document; returns {el, values()} */
  function fieldForm(doc, onAny) {
    var v = { type: doc.type, correspondent: doc.correspondent || '', date: doc.date || '', amount: doc.amount, currency: doc.currency || '', due: doc.due || '', dueKind: doc.dueKind || 'payment', iban: doc.iban || '', invoiceNo: doc.invoiceNo || '', tags: (doc.tags || []).slice(), subcategory: doc.subcategory || '' };
    var c = (doc.fields && doc.fields.conf) || {};
    var ch = function () { if (onAny) { onAny(v); } };
    var inp = function (k, type, extra) {
      var i = h('input', Object.assign({ type: type || 'text', value: v[k] == null ? '' : v[k] }, extra || {}));
      i.addEventListener('input', function () { v[k] = i.value; ch(); });
      return i;
    };
    var amount = h('input', { type: 'text', inputmode: 'decimal', value: PF.amountInput(v.amount), 'aria-label': t('f_amount') });
    amount.addEventListener('input', function () { v.amount = PF.parseAmount(amount.value); amount.classList.toggle('bad', amount.value.trim() !== '' && v.amount == null); ch(); });
    var cur = h('select', { 'aria-label': t('f_currency') }, ['', 'EUR', 'CHF', 'GBP', 'USD'].map(function (x) { return h('option', { value: x, selected: x === v.currency, text: x || '—' }); }));
    cur.addEventListener('change', function () { v.currency = cur.value; ch(); });
    var kind = h('select', { 'aria-label': t('f_due_kind') }, ['payment', 'cancellation', 'end', 'warranty'].map(function (x) { return h('option', { value: x, selected: x === v.dueKind, text: t('kind_' + x) }); }));
    kind.addEventListener('change', function () { v.dueKind = kind.value; ch(); });
    var corrs = Object.keys((S.overview && S.overview.correspondents) || {});
    var dl = h('datalist', { id: 'pf-corr-list' }, corrs.map(function (x) { return h('option', { value: x }); }));
    var sub = PF.subField ? PF.subField({ value: v.subcategory, type: v.type, source: function () { return (S.data && S.data.subcategories) || {}; }, onChange: function (x) { v.subcategory = x; ch(); } }) : null;
    var el = h('div', { class: 'pf-form' },
      fieldRow(t('f_type'), c.type, typePicker(v.type, function (ty) { v.type = ty; if (sub) { sub.setType(ty); } ch(); }), PF.typeColor(v.type)),
      sub ? sub.el : null,
      h('div', { class: 'pf-form-grid' },
        fieldRow(t('f_correspondent'), c.correspondent, inp('correspondent', 'text', { list: 'pf-corr-list', autocomplete: 'off' }), PF.FIELD_COLORS.correspondent),
        fieldRow(t('f_date'), c.date, inp('date', 'date'), PF.FIELD_COLORS.date),
        fieldRow(t('f_amount'), c.amount, h('span', { class: 'pf-amt' }, amount, cur), PF.FIELD_COLORS.amount),
        fieldRow(t('f_due'), doc.due ? 0.8 : null, h('span', { class: 'pf-amt' }, inp('due', 'date'), kind), PF.FIELD_COLORS.due),
        fieldRow(t('f_iban'), doc.iban ? 0.99 : null, inp('iban', 'text', { spellcheck: 'false' }), PF.FIELD_COLORS.iban),
        fieldRow(t('f_invoiceNo'), null, inp('invoiceNo'), PF.FIELD_COLORS.invoiceNo)),
      fieldRow(t('f_tags'), null, tagInput(v.tags, function (l) { v.tags = l; ch(); })), dl);
    return { el: el, values: function () {
      return { type: v.type, correspondent: v.correspondent, date: v.date || null, amount: v.amount, currency: v.currency || null, due: v.due || null, dueKind: v.due ? v.dueKind : null,
        iban: String(v.iban || '').replace(/\s+/g, ''), invoiceNo: v.invoiceNo, tags: v.tags, subcategory: v.subcategory || null };
    } };
  }

  function targetPath(doc, vals) {
    var st = S.data.settings, fields = doc.fields || {}, merged = Object.assign({}, doc, vals, { title: fields.title ?? doc.title, subject: fields.subject ?? '', subcategory: vals.subcategory ?? doc.subcategory ?? fields.subcategory ?? '' });
    return '/' + PF.pattern(fields.ruleFolder || st.folderPattern, merged, true) + '/' + PF.pattern(fields.ruleName || st.namePattern, merged, false);
  }

  /* the original file in the browser's own viewer: works without any preview tool on the server.
   * opts.auto: open at once (used when there is no real thumbnail, so the original is never hidden behind a button).
   * The frame is ALWAYS shown. If a proxy/header seems to block it, or the browser has no PDF viewer, a quiet hint with a link to the original appears under it
   * (never hide the frame: the detection can be wrong, e.g. in privacy-hardened browsers: issue #3). */
  var VIEWER_WAIT = 5000;
  function viewer(doc, opts) {
    opts = opts || {};
    var url = doc.viewUrl;
    if (!url) { return null; }
    var isImg = /^image\//.test(doc.mime || '');
    var box = h('div', { class: 'pf-viewer', hidden: true }), shown = false, built = false;
    var btn = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-view-btn', 'aria-expanded': 'false' }, PF.icon('search', 15), h('span', { text: t('view_doc') }));
    var open = h('a', { class: 'pf-btn pf-btn-s pf-view-open', href: url, target: '_blank', rel: 'noopener' }, PF.icon('link', 15), t('open_orig'));
    var note = h('div', { class: 'pf-viewer-note', role: 'status' });
    function say(kind) {
      note.innerHTML = '';
      note.className = 'pf-viewer-note ' + kind;
      if (kind === 'ok') { note.appendChild(h('p', { class: 'pf-muted pf-viewer-hint', text: t('viewer_hint') })); return; }
      if (kind === 'loading') { note.appendChild(h('p', { class: 'pf-muted pf-viewer-hint', text: t('vw_loading') })); return; }
      /* blocked / empty / slow: the frame STAYS visible (the check can be wrong in privacy-hardened browsers, and a working preview must never be hidden); only a quiet hint */
      note.appendChild(h('p', { class: 'pf-muted pf-viewer-hint' }, t('vw_soft') + ' ',
        h('a', { class: 'pf-link', href: url, target: '_blank', rel: 'noopener', text: t('open_orig') }), ' · ',
        h('a', { class: 'pf-link pf-viewer-check', href: '#settings/scanning', text: t('vw_check_link') })));
    }
    function build() {
      built = true;
      var started = Date.now(), loaded = false, finished = false, timer = null;
      var frame = h(isImg ? 'img' : 'iframe', { src: url + (isImg ? '' : '#toolbar=0&navpanes=0'), title: doc.original || doc.name || '', class: 'pf-viewer-frame' });
      var finish = function (v) {
        if (v === 'pending') { return; }
        if (v === 'blocked' && !isImg && loaded && !finish.checked) {
          /* the content of a PDF shown by the browser's own viewer cannot be read either: ask the headers before saying "blocked" (issue #27) */
          finish.checked = true;
          fetch(url, { credentials: 'same-origin' }).then(function (r) {
            var ok = PF.frameAllowed(r.status, r.headers.get('content-type'), r.headers.get('x-frame-options'), r.headers.get('content-security-policy'));
            try { r.body && r.body.cancel(); } catch (e) { /* only the headers are needed */ }
            finish(ok ? 'ok' : 'blocked');
          }).catch(function () { finish('blocked'); });
          return;
        }
        if (v === 'ok') { finished = true; clearTimeout(timer); say('ok'); return; }
        say(v === 'slow' ? 'slow' : 'blocked');
        if (v === 'slow') { return; }
        finished = true; clearTimeout(timer);
      };
      var probe = function () {
        if (finished) { return; }
        var acc = false, href = null, empty = false;
        if (isImg) { acc = true; empty = !frame.naturalWidth; } else {
          try { var d = frame.contentDocument; acc = !!d; if (d) { href = d.location && d.location.href; empty = !d.body || d.body.children.length === 0; } } catch (e) { acc = false; }
        }
        finish(PF.frameVerdict({ loaded: loaded, accessible: acc, href: href, empty: empty, waited: Date.now() - started, limit: VIEWER_WAIT }));
      };
      frame.addEventListener('load', function () { loaded = true; setTimeout(probe, 150); });
      frame.addEventListener('error', function () { loaded = true; finish('blocked'); });
      box.appendChild(frame); box.appendChild(note);
      say('loading');
      timer = setTimeout(probe, VIEWER_WAIT);
    }
    function toggle(on) {
      shown = on == null ? !shown : on;
      box.hidden = !shown;
      btn.setAttribute('aria-expanded', shown ? 'true' : 'false');
      btn.lastChild.textContent = shown ? t('hide_doc') : t('view_doc');
      if (shown && !built) { build(); }
      if (opts.onToggle) { opts.onToggle(shown); }
    }
    btn.addEventListener('click', function () { toggle(); });
    var api = { buttons: h('div', { class: 'pf-viewer-actions' }, btn, open), box: box, toggle: toggle };
    if (opts.auto) { setTimeout(function () { toggle(true); }, 0); }
    return api;
  }

  /* the text Paperflow read from the document (PHP reader / OCR), loaded on first open: the same findings as in the document sheet */
  function textDetails(doc) {
    var pre = h('pre', { class: 'pf-fulltext', text: '…' });
    var det = h('details', { class: 'pf-details pf-rcard-text' }, h('summary', { text: t('full_text') + ' · ' + (doc.engine || '-') }), pre);
    det.addEventListener('toggle', function () {
      if (!det.open || det._loaded) { return; }
      det._loaded = true;
      PF.api('GET', '/api/doc/' + doc.id).then(function (full) { pre.textContent = full.text || t('no_text'); }).catch(function () { pre.textContent = t('no_text'); });
    });
    // arrow keys and letters of the review shortcuts must not fire while the text is being read or selected
    det.addEventListener('keydown', function (e) { e.stopPropagation(); });
    return det;
  }

  /* a scan of several documents in one PDF: the pages fan out into the documents Paperflow found; the user moves the cut lines and confirms */
  var SPLIT_REASON = { separator_code: 'barcode', page_one_restart: 'page_one', letterhead_change: 'letterhead', multiple_blank_pages: 'blank_page', page_size_change: 'size', new_date: 'date_change', new_date_and_sender: 'sender_change', blank_page: 'blank_page', sender_change: 'sender_change' };
  function stackCard(doc) {
    var st = doc.fields.stack, at = {};
    (st.boundaries || []).forEach(function (b) { at[b.at] = b; });
    var pages = []; for (var i = 1; i <= st.pages; i++) { pages.push({ index: i }); }
    var data = { pages: pages, separators: st.separators || [], codes: st.codePages || [], uncertain: (st.uncertain || []).length, documents: st.documents.map(function (d) {
      var b = at[d.from], rs = ((b && b.reasons) || []).map(function (x) { return SPLIT_REASON[x]; }).filter(Boolean);
      return { from: d.from, to: d.to, confidence: d.confidence == null ? 1 : d.confidence, reasons: rs };
    }) };
    var host = h('div', { class: 'pf-split-host' });
    var card = h('article', { class: 'pf-rcard pf-rcard-stack', tabindex: '-1', 'aria-label': doc.original },
      h('div', { class: 'pf-stack-head' }, h('span', { class: 'pf-attn-ico' }, PF.icon('copy', 17)), h('div', null, h('b', { text: doc.original }), h('p', { class: 'pf-muted', text: t('stk_found', { n: st.documents.length, p: st.pages }) }))),
      host,
      h('div', { class: 'pf-rcard-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { keepOne(); } }, PF.icon('file', 16), t('stk_keep')),
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', title: 'S', onclick: function () { skip(card); } }, PF.icon('skip', 16), t('skip'))));
    function keepOne() { PF.api('POST', '/api/doc/' + doc.id + '/keep').then(function (r) { var k = S.data.review.map(function (x) { return x.id; }).indexOf(doc.id); if (k >= 0) { S.data.review[k] = r; } drawStack(main.querySelector('.pf-stack')); }).catch(fail); }
    // real page images, rendered in the browser from the original PDF with the pdf.js that ships with the app (falls back to the grey placeholders)
    var pc = (document.getElementById('pf-root') || {}).dataset || {};
    var pdf = doc.viewUrl && root.PFSplit.pdfSource ? root.PFSplit.pdfSource({ url: doc.viewUrl, assets: pc.pdfAssets, fonts: pc.pdfFonts }) : null;
    var w = root.PFSplit.mount(host, { t: t, lang: PF.lang, data: data, pdf: pdf,
      onCancel: function () { skip(card); },
      onConfirm: function (parts) {
        if (!parts || parts.length < 2) { keepOne(); return; }
        PF.api('POST', '/api/doc/' + doc.id + '/split', { documents: parts.map(function (x) { return { from: x.from, to: x.to }; }) }).then(function (r) {
          PF.confetti(null, null, 60);
          S.data.review = S.data.review.filter(function (x) { return x.id !== doc.id; });
          badges();
          splitDone(r);
          S.reviewIdx = 0;
          return load().then(function () { drawStack(main.querySelector('.pf-stack')); });
        }).catch(function (e) { fail(e); });
      } });
    card._accept = function () {};
    card._skip = function () { skip(card); };
    card._ignore = function () {};
    card._w = w;
    // free the PDF and the page images when the card is gone
    var gone = setInterval(function () { if (!card.isConnected) { clearInterval(gone); try { w.destroy(); } catch (e) { /* already gone */ } } }, 1500);
    return card;
  }

  /* after a split: a message that stays long enough to read (the normal toast is gone after 8 seconds) and says where the undo is */
  function splitDone(r) {
    var host = document.getElementById('pf-toasts') || document.body.appendChild(h('div', { id: 'pf-toasts', class: 'pf-toasts', role: 'status', 'aria-live': 'polite' }));
    var old = host.querySelector('.pf-toast-sticky'); if (old) { old.remove(); }
    var timer = 0, box = h('div', { class: 'pf-toast pf-toast-sticky' });
    var close = function () { clearTimeout(timer); box.remove(); };
    box.appendChild(h('span', { text: t('sp_done_banner', { n: r.count }) }));
    box.appendChild(h('button', { type: 'button', class: 'pf-toast-btn', text: t('undo'), onclick: function () { close(); undo(r.logId); } }));
    box.appendChild(h('button', { type: 'button', class: 'pf-toast-btn', text: t('sp_done_open'), onclick: function () { close(); go('inbox'); setTimeout(function () { var a = main.querySelector('.pf-history-card'); if (a && a.scrollIntoView) { a.scrollIntoView({ block: 'center' }); } }, 400); } }));
    box.appendChild(h('button', { type: 'button', class: 'pf-toast-btn', 'aria-label': t('sp_done_close'), text: '×', onclick: close }));
    host.appendChild(box);
    timer = setTimeout(close, 60000);
  }

  /* review can put the document into a space before it is filed: the card stays, so typed corrections are kept */
  function spaceRow(doc, changed) {
    if (!PF.spaces) { return null; }
    var box = h('div', { class: 'pf-sp-review' });
    var paint = function () {
      var block = PF.spaces.docBlock(doc, S.data && S.data.spaces, function (spaceId) {
        doc.spaceId = spaceId; S.docs = null; S.index = null; paint(); changed();
      });
      box.textContent = '';
      box.hidden = !block;
      if (block) { box.appendChild(block); }
    };
    paint();
    return box;
  }

  function reviewCard(doc) {
    if (doc.fields && doc.fields.stack && root.PFSplit) { return stackCard(doc); }
    var dest = h('code', { class: 'pf-dest' });
    var form = fieldForm(doc, function () { dest.textContent = targetPath(doc, form.values()); });
    dest.textContent = targetPath(doc, form.values());
    var paper = PF.paper(doc, {});
    var card = null;
    // no real thumbnail (no preview tools on the server): the original opens by itself, collapsible; the controls sit right under the picture, above the fields
    var vw = viewer(doc, { auto: !doc.thumbUrl, onToggle: function (on) { paper.hidden = on && !doc.thumbUrl; if (card) { card.classList.toggle('viewer-open', on); } } });
    setTimeout(function () { PF.drawBoxes(paper, doc, true); }, 200);
    var stampA = h('span', { class: 'pf-stamp ok', text: t('stamp_file') }), stampS = h('span', { class: 'pf-stamp skip', text: t('stamp_skip') });
    card = h('article', { class: 'pf-rcard', tabindex: '-1', 'aria-label': doc.original },
      h('div', { class: 'pf-rcard-left' }, h('div', { class: 'pf-rcard-paper' }, paper, stampA, stampS), PF.pageOf(doc), vw ? vw.buttons : null, vw ? vw.box : null),
      h('div', { class: 'pf-rcard-body' },
        h('div', { class: 'pf-rcard-top' }, h('b', { class: 'pf-rcard-name', text: doc.original }), h('span', { class: 'pf-overall', style: { '--p': Math.round(doc.confidence * 100) } }, h('span', { text: Math.round(doc.confidence * 100) + '%' })),
          doc.error ? h('p', { class: 'pf-err', text: doc.error }) : null,
          doc.dupOf ? h('div', { class: 'pf-note warn pf-dup-note' }, PF.icon('link', 16), h('span', { text: t('dup_review', { n: Math.round(((doc.fields.duplicate || {}).score || 0.9) * 100) }) })) : null,
          PF.mail && PF.mail.provChip ? PF.mail.provChip(doc) : null),
        spaceRow(doc, function () { dest.textContent = targetPath(doc, form.values()); }),
        form.el,
        h('div', { class: 'pf-dest-row' }, PF.icon('archive', 15), dest),
        textDetails(doc),
        h('div', { class: 'pf-rcard-actions' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', 'data-key': 'S', title: 'S / ←', onclick: function () { skip(card); } }, PF.icon('skip', 16), t('skip')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', 'data-key': 'X', title: 'X', onclick: function () { ignoreDoc(card, doc); } }, PF.icon('trash', 16), t('not_doc')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary pf-accept', 'data-key': '↵', title: 'Enter / →', onclick: function () { accept(card, doc, form.values()); } }, PF.icon('check', 16), t('accept')))));
    card._accept = function () { accept(card, doc, form.values()); };
    card._skip = function () { skip(card); };
    card._ignore = function () { ignoreDoc(card, doc); };
    // swipe: right = file, left = skip
    var sx = 0, sy = 0, dx = 0, dragging = false;
    var grip = card.querySelector('.pf-rcard-paper');
    grip.addEventListener('pointerdown', function (e) { dragging = true; sx = e.clientX; sy = e.clientY; dx = 0; grip.setPointerCapture(e.pointerId); card.classList.add('drag'); });
    grip.addEventListener('pointermove', function (e) {
      if (!dragging) { return; }
      dx = e.clientX - sx;
      var dy = (e.clientY - sy) * 0.2;
      card.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx / 22 + 'deg)';
      stampA.style.opacity = Math.max(0, Math.min(1, dx / 120));
      stampS.style.opacity = Math.max(0, Math.min(1, -dx / 120));
    });
    var end = function () {
      if (!dragging) { return; }
      dragging = false; card.classList.remove('drag');
      if (dx > 120) { card._accept(); } else if (dx < -120) { card._skip(); } else { card.style.transform = ''; stampA.style.opacity = 0; stampS.style.opacity = 0; }
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    return card;
  }

  function leave(card, dir) {
    return PF.animate(card, [{ transform: card.style.transform || 'none', opacity: 1 }, { transform: 'translate(' + dir * 140 + '%, -4%) rotate(' + dir * 18 + 'deg)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' });
  }

  function accept(card, doc, vals) {
    card.querySelector('.pf-accept').disabled = true;
    card.querySelector('.pf-stamp.ok').style.opacity = 1;
    PF.api('POST', '/api/doc/' + doc.id + '/accept', vals).then(function (r) {
      return leave(card, 1).then(function () {
        S.data.review = S.data.review.filter(function (x) { return x.id !== doc.id; });
        S.data.drawers[r.type] = (S.data.drawers[r.type] || 0) + 1;
        S.data.recent.unshift(r);
        badges();
        PF.toast(t('filed_to', { path: r.path }), t('undo'), function () { PF.api('GET', '/api/doc/' + r.id).then(function (d) { var l = (d.history || []).filter(function (x) { return !x.undone && (x.kind === 'accept' || x.kind === 'edit'); })[0]; if (l) { undo(l.id); } }); });
        S.reviewIdx = 0;
        drawStack(main.querySelector('.pf-stack'));
      });
    }).catch(function (e) { card.querySelector('.pf-accept').disabled = false; card.querySelector('.pf-stamp.ok').style.opacity = 0; if (e.data && e.data.fields) { PF.toast(t('invalid_fields', { f: e.data.fields.map(function (f) { return t('f_' + f); }).join(', ') }), null, null, 'err'); } else { fail(e); } });
  }

  function skip(card) {
    var sk = card.querySelector('.pf-stamp.skip'); if (sk) { sk.style.opacity = 1; }
    leave(card, -1).then(function () { S.reviewIdx = (S.reviewIdx + 1) % Math.max(1, S.data.review.length); drawStack(main.querySelector('.pf-stack')); });
  }

  function ignoreDoc(card, doc) {
    PF.api('POST', '/api/doc/' + doc.id + '/ignore').then(function (r) {
      if (r && r.fields && r.fields.retiredFrom) { PF.toast(t('not_doc_moved'), t('undo'), function () { undo(r.logId); }); }
      return PF.animate(card, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.8) translateY(40px)' }], { duration: 320, fill: 'forwards' });
    }).then(function () {
      S.data.review = S.data.review.filter(function (x) { return x.id !== doc.id; });
      /* a document that is no document leaves the archive: its count, the cached lists and the overview must follow */
      S.data.total = Math.max(0, (S.data.total || 0) - 1);
      S.docs = null; S.index = null; S.overview = null;
      badges();
      S.reviewIdx = 0;
      drawStack(main.querySelector('.pf-stack'));
    }).catch(fail);
  }

  /* ------------------------------------------------------------------ overview */
  /* the soft shapes behind the overview headline drift slower than the page */
  function parallax(el) {
    var sc = document.getElementById('pf-root');
    if (!sc || PF.reduced()) { return; }
    var tick = function () { if (!el.isConnected) { sc.removeEventListener('scroll', tick); return; } el.style.setProperty('--py', Math.min(sc.scrollTop, 600) * 0.22 + 'px'); };
    sc.addEventListener('scroll', tick, { passive: true });
  }

  function loadOverview() { return PF.api('GET', '/api/overview').then(function (o) { S.overview = o; return o; }); }

  /* a row of pill links: sub-pages of Insights and Settings */
  function pills(items, cur, base, label) {
    var nav = h('nav', { class: 'pf-tabpills', 'aria-label': label });
    items.forEach(function (id, i) {
      var on = id === cur, href = '#' + base + (id === items[0] ? '' : '/' + id);
      nav.appendChild(h('a', { class: 'pf-tabpill' + (on ? ' on' : ''), href: href, 'aria-current': on ? 'page' : null, style: { '--i': i }, onclick: function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey) { return; } e.preventDefault(); go(base + (id === items[0] ? '' : '/' + id)); } }, PF.icon(SUB_ICONS[id], 15), h('span', { text: t('sub_' + id) })));
    });
    // on a phone the row scrolls sideways: bring the current page into view
    setTimeout(function () {
      var on = nav.querySelector('.on');
      if (on && nav.scrollWidth > nav.clientWidth) { nav.scrollLeft += on.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - on.offsetWidth) / 2; }
    }, 0);
    return nav;
  }

  /* ------------------------------------------------------------------ insights: one page, pill sub-tabs */
  function viewInsights(host, c) {
    var sub = S.sub || 'overview';
    host.appendChild(c.section(t('nav_insights'), t('insights_sub')));
    host.appendChild(pills(PFNav.INSIGHTS, sub, 'insights', t('nav_insights')));
    var body = h('div', { class: 'pf-subbody pf-sub-' + sub });
    host.appendChild(body);
    var c2 = Object.assign({}, c, { section: function (a, b, x) { return section(a, b, x, true); } });
    var fn = ({ overview: viewOverview, changes: PF.views.changes, thread: PF.views.thread, pieces: PF.views.pieces, promises: PF.views.promises, paid: PF.views.paid, safecopy: PF.views.safecopy, money: PF.views.cashflow, radar: PF.views.radar, income: PF.views.income, flow: PF.views.flow, payrun: PF.views.payrun, binder: PF.views.binder, subscriptions: PF.views.subscriptions, warranties: PF.views.warranties, expiry: PF.views.expiry, trail: PF.views.trail, tempo: PF.views.tempo, tax: PF.views.tax, expenses: PF.views.expenses, savings: PF.views.savings, year: PF.views.year, retention: PF.views.retention })[sub];
    if (fn) { fn(body, c2); }
  }

  function viewOverview(host, c) {
    var hero = h('div', { class: 'pf-hero-decor', 'aria-hidden': 'true' }, h('i', { class: 'a' }), h('i', { class: 'b' }), h('i', { class: 'c' }));
    host.appendChild(hero);
    parallax(hero);
    host.appendChild(c.section(t('overview_title'), t('overview_sub')));
    PF.askBox(host, ctx());
    var kpis = h('div', { class: 'pf-kpis' });
    var grid = h('div', { class: 'pf-ov-grid' });
    host.appendChild(kpis);
    host.appendChild(grid);
    if (!S.overview) { for (var sk = 0; sk < 5; sk++) { kpis.appendChild(h('div', { class: 'pf-skel pf-skel-kpi' })); } grid.appendChild(h('div', { class: 'pf-skel pf-skel-card' })); grid.appendChild(h('div', { class: 'pf-skel pf-skel-card' })); }
    loadOverview().then(function (o) {
      kpis.innerHTML = ''; grid.innerHTML = '';
      if (!o.totals.docs) {
        grid.appendChild(h('div', { class: 'pf-empty wide' }, emptyArt('hello'), h('h3', { text: t('overview_empty') }), h('p', { class: 'pf-sub', text: t('overview_empty_text') })));
        return;
      }
      var kpi = function (label, value, fmt, icon, cls, onClick) {
        var n = h('b', { class: 'pf-kpi-n', text: '0' });
        var el = h(onClick ? 'button' : 'div', { class: 'pf-kpi ' + (cls || ''), type: onClick ? 'button' : null, onclick: onClick }, h('span', { class: 'pf-kpi-ico' }, PF.icon(icon, 18)), n, h('span', { class: 'pf-kpi-l', text: label }));
        kpis.appendChild(el);
        PF.countUp(n, value, fmt);
      };
      kpi(t('kpi_docs'), o.totals.docs, null, 'file', 'k1', function () { S.filters = {}; go('archive'); });
      kpi(t('kpi_spent', { y: today().slice(0, 4) }), o.totals.spentYear, function (v) { return PF.moneyShort(v, o.currency); }, 'paid', 'k2');
      kpi(t('kpi_due'), o.totals.dueSoon, null, 'bell', 'k3' + (o.totals.dueSoon ? ' hot' : ''), function () { document.querySelector('.pf-tl-card') && document.querySelector('.pf-tl-card').scrollIntoView({ behavior: 'smooth' }); });
      kpi(t('kpi_overdue'), o.totals.overdue, null, 'calendar', 'k4' + (o.totals.overdue ? ' alarm' : ''), function () { document.querySelector('.pf-tl-card') && document.querySelector('.pf-tl-card').scrollIntoView({ behavior: 'smooth' }); });
      kpi(t('kpi_review'), o.totals.review, null, 'review', 'k5', function () { go('review'); });
      var card = function (cls, title, sub) { var body = h('div', { class: 'pf-card-body' }); var c = h('section', { class: 'pf-card ' + cls }, h('div', { class: 'pf-card-head' }, h('h3', { text: title }), sub ? h('span', { class: 'pf-muted', text: sub }) : null), body); grid.appendChild(c); return body; };
      var sp = card('pf-sp-card', t('chart_spending'), t('chart_spending_sub', { c: o.currency }));
      if (o.spending.length) {
        PF.charts.stacked(sp, { months: o.months, series: o.spending, currency: o.currency }, { label: t('chart_spending'), onSelect: function (s) { S.filters = s.correspondent ? { correspondent: s.correspondent } : {}; S.filters.month = s.month; go('archive'); } });
      } else { sp.appendChild(h('p', { class: 'pf-muted', text: t('chart_no_spending') })); }
      PF.charts.donut(card('pf-donut-card', t('chart_types')), o.types, { label: t('chart_types'), onSelect: function (ty) { S.filters = { type: ty }; go('archive'); } });
      var tl = card('pf-tl-card', t('chart_deadlines'), t('chart_deadlines_sub'));
      if (o.deadlines.length) {
        var lg = h('div', { class: 'pf-tl-legend' }, ['overdue', 'urgent', 'soon', 'later'].map(function (u) { return h('span', null, h('i', { style: { background: PF.URGENCY[u] } }), t('u_' + u)); }));
        tl.appendChild(lg);
        var tlh = h('div');
        tl.appendChild(tlh);
        PF.charts.timeline(tlh, o.deadlines, today(), { label: t('chart_deadlines'), onSelect: function (d) { location.hash = d.kind === 'case' && d.caseId ? '#case/' + d.caseId : '#doc/' + d.id; } });
      } else { tl.appendChild(h('p', { class: 'pf-muted', text: t('no_deadlines') })); }
      PF.charts.ranked(card('pf-top-card', t('chart_top')), o.top, o.currency, { onSelect: function (n) { go('c/' + encodeURIComponent(n)); } });
    }).catch(fail);
  }

  /* ------------------------------------------------------------------ archive */
  function loadDocs() { return PF.api('GET', '/api/docs?status=filed,review').then(function (r) { S.docs = r.docs; return r.docs; }); }

  function viewArchive() {
    var WS = PF.ws;
    var f = S.filters;
    if (S.viewId && !WS.viewById(S.viewId)) { S.viewId = null; }
    var q = h('input', { type: 'search', class: 'pf-input', placeholder: t('fulltext_ph'), value: f.q || '', 'aria-label': t('fulltext_ph') });
    var typeRow = h('div', { class: 'pf-chips', role: 'group', 'aria-label': t('f_type') });
    var corrSel = h('select', { class: 'pf-input', 'aria-label': t('f_correspondent') });
    var tagSel = h('select', { class: 'pf-input', 'aria-label': t('f_tags') });
    var yearSel = h('select', { class: 'pf-input pf-yearsel', 'aria-label': t('ws_year') });
    var subSel = h('select', { class: 'pf-input', 'aria-label': t('sc_filter'), hidden: true });
    var statusRow = h('div', { class: 'pf-chips pf-chips-s', role: 'group', 'aria-label': t('ws_status') });
    var min = h('input', { type: 'text', inputmode: 'decimal', class: 'pf-input pf-num', placeholder: t('min'), 'aria-label': t('min'), value: f.min != null ? PF.amountInput(f.min) : '' });
    var max = h('input', { type: 'text', inputmode: 'decimal', class: 'pf-input pf-num', placeholder: t('max'), 'aria-label': t('max'), value: f.max != null ? PF.amountInput(f.max) : '' });
    var scrub = h('div');
    var spaces = (S.data && S.data.spaces) || [];
    var scopeRow = h('div', { class: 'pf-chips pf-chips-s pf-sp-scope', role: 'group', 'aria-label': t('sp_scope'), hidden: !spaces.length });
    if (!spaces.length) { delete f.scope; }
    var count = h('span', { class: 'pf-muted pf-count' });
    var grid = h('div', { class: 'pf-grid', 'aria-live': 'polite' });
    var viewsRow = h('div', { class: 'pf-viewsbar', role: 'group', 'aria-label': t('ws_views') });
    var lastList = [];
    var sel = WS.selection({ grid: grid, ctx: ctx(), fail: fail, total: function () { return lastList.length; }, all: function () { return lastList.map(function (d) { return d.id; }); },
      tags: function () { return Object.keys((S.docs || []).reduce(function (a, d) { (d.tags || []).forEach(function (x) { a[x] = 1; }); return a; }, {})).sort(); },
      senders: function () { return Object.keys((S.docs || []).reduce(function (a, d) { if (d.correspondent) { a[d.correspondent] = 1; } return a; }, {})).sort(); },
      subs: function () { return Object.keys((S.docs || []).reduce(function (a, d) { if (d.subcategory) { a[d.subcategory] = 1; } return a; }, {})).sort(); },
      refresh: function () { S.docs = null; hits = null; load().then(function () { return loadDocs(); }).then(function () { apply(); paintViews(); }).catch(fail); } });
    var selectBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-select-toggle', 'aria-pressed': 'false', onclick: function () {
      if (sel.ids.length) { sel.clear(); } else { sel.set(lastList.slice(0, 400).map(function (d) { return d.id; })); }
    } }, PF.icon('select', 14), h('span', { text: t('ws_select_all_short') }));
    if (PF.cases) { main.appendChild(PF.cases.seg('docs')); }
    main.appendChild(section(t('archive_title'), t('archive_sub'), [count, selectBtn]));
    main.appendChild(h('div', { class: 'pf-filters pf-card' },
      viewsRow,
      h('div', { class: 'pf-filter-row' }, h('label', { class: 'pf-search-big' }, PF.icon('search', 18), q), corrSel, tagSel, subSel, yearSel, h('span', { class: 'pf-range' }, min, '–', max)),
      typeRow, statusRow, scopeRow, scrub));
    main.appendChild(grid);
    if (!S.docs) { for (var sk = 0; sk < 8; sk++) { grid.appendChild(h('div', { class: 'pf-skel pf-skel-doc' })); } }
    var hits = null;
    var paintViews = function () {
      viewsRow.innerHTML = '';
      var cur = WS.pickFilters(f), have = WS.hasFilters(f);
      var active = S.viewId && WS.viewById(S.viewId);
      WS.views.forEach(function (v) {
        var on = active && active.id === v.id;
        var b = h('button', { type: 'button', class: 'pf-view' + (on ? ' on' : ''), style: { '--c': WS.hex(v.color) }, 'aria-pressed': on ? 'true' : 'false', title: WS.describe(v.filters).join(' · '),
          onclick: function () { if (on) { S.viewId = null; S.filters = {}; } else { S.viewId = v.id; S.filters = WS.toState(v.filters); } render('archive'); } },
          PF.icon(v.icon, 14), h('span', { text: v.name }), h('b', { text: S.docs ? String(WS.count(v, S.docs)) : '' }));
        viewsRow.appendChild(b);
      });
      if (active) {
        var modified = !WS.sameFilters(f, WS.toState(active.filters));
        viewsRow.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost pf-view-edit', onclick: function () { WS.viewDialog(active, null, function () { render('archive'); }); } }, PF.icon('edit', 13), t('ws_view_edit_short')));
        if (modified) {
          viewsRow.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.api('POST', '/api/views', { id: active.id, name: active.name, icon: active.icon, color: active.color, filters: cur }).then(function (r) { WS.views = r.views; WS.changed(); PF.toast(t('ws_view_updated')); paintViews(); }).catch(fail); } }, PF.icon('check', 13), t('ws_view_update')));
        }
      } else if (have) {
        viewsRow.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-view-save', onclick: function () { WS.viewDialog(null, cur, function (saved) { if (saved) { S.viewId = saved.id; } paintViews(); }); } }, PF.icon('plus', 13), t('ws_view_save')));
      }
      if (!WS.views.length && !have) { viewsRow.appendChild(h('span', { class: 'pf-muted pf-views-hint', text: t('ws_views_hint') })); }
      if (have) { viewsRow.appendChild(h('button', { type: 'button', class: 'pf-link pf-clear', onclick: function () { S.viewId = null; S.filters = {}; render('archive'); } }, t('ws_clear_filters'))); }
    };
    var apply = function () {
      var list = (S.docs || []).filter(function (d) { return WS.match(d, f, hits) && (!PF.spaces || PF.spaces.inScope(d, f.scope)); });
      scopeRow.textContent = '';
      if (spaces.length) {
        [['', 'sp_all'], ['personal', 'sp_personal'], ['shared', 'sp_shared']].forEach(function (o) {
          var on = (f.scope || '') === o[0];
          scopeRow.appendChild(h('button', { type: 'button', class: 'pf-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function () { f.scope = o[0]; apply(); } }, t(o[1])));
        });
      }
      lastList = list;
      count.textContent = t('n_docs', { n: list.length });
      var shown = list.slice(0, 400);
      sel.order = shown.map(function (d) { return d.id; });
      sel.ids = sel.ids.filter(function (id) { return sel.order.indexOf(id) >= 0; });
      PF.flip(grid, function () {
        grid.innerHTML = '';
        if (!list.length) { grid.appendChild(h('div', { class: 'pf-empty' }, emptyArt('search'), h('h3', { text: S.docs.length ? t('no_match') : t('archive_empty') }), h('p', { class: 'pf-sub', text: S.docs.length ? t('no_match_text') : t('archive_empty_text') }), WS.hasFilters(f) ? h('button', { type: 'button', class: 'pf-btn', onclick: function () { S.viewId = null; S.filters = {}; render('archive'); } }, t('ws_clear_filters')) : null)); return; }
        shown.forEach(function (d) { grid.appendChild(sel.wrap(docCard(d), d)); });
      });
      typeRow.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', (b.dataset.t || '') === (f.type || '')); b.setAttribute('aria-pressed', (b.dataset.t || '') === (f.type || '') ? 'true' : 'false'); });
      statusRow.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', (b.dataset.s || '') === (f.status || '')); b.setAttribute('aria-pressed', (b.dataset.s || '') === (f.status || '') ? 'true' : 'false'); });
      sel.paint();
      selectBtn.querySelector('span').textContent = sel.ids.length ? t('ws_clear') : t('ws_select_all_short');
      selectBtn.setAttribute('aria-pressed', sel.ids.length ? 'true' : 'false');
      if (S.docs) { paintViews(); }
    };
    sel.opts.onChange = function () { selectBtn.querySelector('span').textContent = sel.ids.length ? t('ws_clear') : t('ws_select_all_short'); selectBtn.setAttribute('aria-pressed', sel.ids.length ? 'true' : 'false'); };
    var runQuery = PF.debounce(function () {
      f.q = q.value.trim();
      if (!f.q) { hits = null; apply(); return; }
      PF.api('GET', '/api/docs?status=filed,review&q=' + encodeURIComponent(f.q)).then(function (r) { hits = r.docs.map(function (d) { return d.id; }); apply(); }).catch(fail);
    }, 250);
    q.addEventListener('input', runQuery);
    corrSel.addEventListener('change', function () { f.correspondent = corrSel.value || null; apply(); });
    tagSel.addEventListener('change', function () { f.tag = tagSel.value || null; apply(); });
    subSel.addEventListener('change', function () { f.subcategory = subSel.value || null; apply(); });
    yearSel.addEventListener('change', function () { f.year = yearSel.value || null; apply(); });
    var amt = PF.debounce(function () { f.min = PF.parseAmount(min.value); f.max = PF.parseAmount(max.value); apply(); }, 300);
    min.addEventListener('input', amt); max.addEventListener('input', amt);
    loadDocs().then(function (docs) {
      var counts = {}, corrs = {}, tags = {}, tl = {}, years = {}, subs = {};
      docs.forEach(function (d) { if (d.subcategory) { subs[d.subcategory] = (subs[d.subcategory] || 0) + 1; } counts[d.type] = (counts[d.type] || 0) + 1; if (d.correspondent) { corrs[d.correspondent] = (corrs[d.correspondent] || 0) + 1; } (d.tags || []).forEach(function (x) { tags[x] = (tags[x] || 0) + 1; }); if (d.date) { tl[d.date.slice(0, 7)] = (tl[d.date.slice(0, 7)] || 0) + 1; years[d.date.slice(0, 4)] = 1; } });
      typeRow.appendChild(h('button', { type: 'button', class: 'pf-chip', dataset: { t: '' }, onclick: function () { f.type = null; apply(); } }, t('all_types'), h('b', { text: String(docs.length) })));
      PF.allTypes().filter(function (ty) { return counts[ty]; }).forEach(function (ty) {
        typeRow.appendChild(h('button', { type: 'button', class: 'pf-chip', dataset: { t: ty }, style: { '--c': PF.typeColor(ty) }, onclick: function () { f.type = f.type === ty ? null : ty; apply(); } }, h('i'), PF.typeLabel(ty, true), h('b', { text: String(counts[ty]) })));
      });
      ['', 'filed', 'review', 'open', 'paid'].forEach(function (st) {
        statusRow.appendChild(h('button', { type: 'button', class: 'pf-chip pf-chip-s', dataset: { s: st }, onclick: function () { f.status = f.status === st ? null : (st || null); apply(); } }, st ? t('ws_status_' + st) : t('ws_status_any')));
      });
      corrSel.appendChild(h('option', { value: '', text: t('all_correspondents') }));
      Object.keys(corrs).sort().forEach(function (c) { corrSel.appendChild(h('option', { value: c, selected: c === f.correspondent, text: c + ' (' + corrs[c] + ')' })); });
      tagSel.appendChild(h('option', { value: '', text: t('all_tags') }));
      Object.keys(tags).sort().forEach(function (c) { tagSel.appendChild(h('option', { value: c, selected: c === f.tag, text: c })); });
      subSel.appendChild(h('option', { value: '', text: t('sc_all') }));
      Object.keys(subs).sort().forEach(function (c) { subSel.appendChild(h('option', { value: c, selected: c === f.subcategory, text: c + ' (' + subs[c] + ')' })); });
      subSel.hidden = !Object.keys(subs).length;
      yearSel.appendChild(h('option', { value: '', text: t('ws_year_any') }));
      Object.keys(years).sort().reverse().forEach(function (y) { yearSel.appendChild(h('option', { value: y, selected: y === String(f.year), text: y })); });
      if (f.month) { f.range = [f.month, f.month]; delete f.month; }
      PF.charts.scrubber(scrub, tl, f.range || null, function (sel2) { f.range = sel2; apply(); });
      paintViews();
      if (f.q) { runQuery(); } else { apply(); }
    }).catch(fail);
  }

  /* ------------------------------------------------------------------ document sheet */
  function closeSheet(silent) {
    if (!S.sheet) { return; }
    var el = sheetHost.firstChild;
    S.sheet = null;
    if (el) { el.disposeEvidence?.(); PF.animate(el.querySelector('.pf-sheet'), [{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: 240, easing: 'ease-in' }).then(function () { el.remove(); }); }
    if (!silent && /^#doc\//.test(location.hash)) { history.replaceState(null, '', here()); }
  }

  function openDoc(id, refresh) {
    PF.api('GET', '/api/doc/' + id).then(function (doc) {
      S.sheet = id;
      var existing = sheetHost.firstChild;
      var paper = PF.paper(doc, {});
      var vw = viewer(doc, { auto: !doc.thumbUrl, onToggle: function (on) { paper.hidden = on && !doc.thumbUrl; } });
      var evidence = PF.pdfEvidence?.(doc);
      var form = fieldForm(doc, function () { save.disabled = false; });
      var save = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: true, onclick: function () {
        save.disabled = true;
        PF.api('PUT', '/api/doc/' + id, form.values()).then(function (r) { PF.toast(r.status === 'filed' ? t('saved_moved', { path: r.path }) : t('saved')); S.docs = null; return load().then(function () { openDoc(id, true); if (['inbox', 'archive', 'insights'].indexOf(S.view) >= 0) { render(S.view, S.sub); } }); })
          .catch(function (e) { save.disabled = false; if (e.data && e.data.fields) { PF.toast(t('invalid_fields', { f: e.data.fields.map(function (f) { return t('f_' + f); }).join(', ') }), null, null, 'err'); } else { fail(e); } });
      } }, PF.icon('check', 16), doc.status === 'filed' ? t('save_refile') : t('save'));
      var textBox = h('pre', { class: 'pf-fulltext', text: doc.text || t('no_text') });
      var hist = h('ul', { class: 'pf-history' }, (doc.history || []).filter(function (l) { return l.kind !== 'ocr'; }).map(function (l) {
        return h('li', { class: l.undone ? 'undone' : '' }, h('span', { class: 'pf-h-dot k-' + l.kind }), h('span', { class: 'pf-h-main' }, h('b', { text: t('log_' + l.kind, { name: '' }).trim() }), h('small', { text: PF.ago(l.created) + (l.actor && S.data && l.actor !== S.data.uid ? ' · ' + t('log_by', { name: l.actor }) : '') })),
          l.undone ? h('em', { text: t('undone') }) : h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () { undo(l.id); } }, PF.icon('undo', 15), t('undo')));
      }));
      var deadlines = (doc.deadlines || []).map(function (d) { var u = PF.urgency(d.date, today()); return h('li', { class: 'u-' + u }, h('i', { style: { background: PF.URGENCY[u] } }), h('b', { text: t('kind_' + d.kind) }), h('span', { text: PF.date(d.date) + ' · ' + PF.relDue(d.date, today()) })); });
      var statusChip = h('span', { class: 'pf-status s-' + doc.status, text: t('st_' + doc.status) });
      var sheet = h('aside', { class: 'pf-sheet' + (doc.readOnly ? ' pf-readonly' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': doc.name },
        h('div', { class: 'pf-sheet-head', style: { '--c': PF.typeColor(doc.type) } },
          h('span', { class: 'pf-type-chip' }, PF.icon(PF.typeIcon(doc.type), 12), h('span', { text: PF.typeLabel(doc.type) })), PF.subChip ? PF.subChip(doc) : null, statusChip,
          doc.correspondent ? h('h2', null, h('a', { class: 'pf-corr-link', href: '#c/' + encodeURIComponent(doc.correspondent), title: t('ws_c_open'), text: doc.correspondent })) : h('h2', { text: doc.name }), h('p', { class: 'pf-sub pf-path', text: doc.path }),
          h('button', { type: 'button', class: 'pf-icon-btn pf-sheet-close', 'aria-label': t('close'), onclick: function () { closeSheet(); } }, PF.icon('close', 20))),
        h('div', { class: 'pf-sheet-body' },
          h('div', { class: 'pf-sheet-paper' }, paper, PF.pageOf(doc), vw ? vw.buttons : null, vw ? vw.box : null,
            h('div', { class: 'pf-sheet-tools' },
              evidence?.toggle,
              h('a', { class: 'pf-btn pf-btn-s', href: doc.fileUrl }, PF.icon('open', 15), t('open_files')),
              doc.davUrl ? h('a', { class: 'pf-btn pf-btn-s', href: doc.davUrl, download: doc.name }, PF.icon('download', 15), t('download')) : null,
              h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.api('POST', '/api/doc/' + id + '/reprocess').then(function () { PF.toast(t('reprocessed')); return load(); }).then(function () { openDoc(id, true); }).catch(fail); } }, PF.icon('refresh', 15), t('reprocess'))),
            evidence?.panel),
          h('div', { class: 'pf-sheet-side' },
            PF.spaces ? PF.spaces.docBlock(doc, S.data && S.data.spaces, function () { S.docs = null; S.index = null; load().then(function () { openDoc(id, true); if (['inbox', 'archive'].indexOf(S.view) >= 0) { render(S.view, S.sub); } }); }) : null,
            PF.mail && PF.mail.provChip ? PF.mail.provChip(doc, { block: true }) : null,
            doc.duplicate ? h('div', { class: 'pf-note warn' }, PF.icon('link', 16), h('span', { text: t('dup_of', { name: doc.duplicate.name }) }), h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { openDoc(doc.duplicate.id); } }, t('open')),
              h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.api('POST', '/api/doc/' + id + '/notdup').then(function () { openDoc(id, true); }).catch(fail); } }, t('not_dup'))) : null,
            doc.type === 'bank' ? PF.statementBlock(doc, function () { load(); }) : null,
            doc.paid ? h('div', { class: 'pf-note ok' }, PF.icon('check', 16), h('span', { text: doc.paidRef && doc.paidRef !== 'manual' ? t('paid_matched', { d: PF.date(doc.paidAt), ref: doc.paidRef }) : t('paid_on', { d: doc.paidAt ? PF.date(doc.paidAt) : '' }) })) : null,
            PF.changesBlock ? PF.changesBlock(doc, ctx()) : null, /* above the payment code: it warns about a changed bank account */
            PF.promiseBlock ? PF.promiseBlock(doc) : null,
            PF.paidBlock ? PF.paidBlock(Object.assign({ readOnly: false }, doc), function () { load(); openDoc(id, true); }) : null,
            PF.threadBlock ? PF.threadBlock(doc) : null,
            PF.epcBlock(Object.assign({ today: today() }, doc), function () {
              PF.api('PUT', '/api/doc/' + id, { paid: true }).then(function () { PF.confetti(null, null, 70); PF.toast(t('paid_done')); return load(); }).then(function () { openDoc(id, true); }).catch(fail);
            }),
            PF.einvoiceBlock ? PF.einvoiceBlock(doc) : null,
            PF.listenBlock ? PF.listenBlock(doc) : null,
            PF.signBlock ? PF.signBlock(doc, ctx()) : null,
            PF.safeCopyBlock ? PF.safeCopyBlock(doc) : null,
            PF.replyBlock ? PF.replyBlock(doc, ctx()) : null,
            PF.asnBlock ? PF.asnBlock(doc, function () { S.index = null; load().then(function () { openDoc(id, true); }); }) : null,
            doc.status === 'review' ? h('div', { class: 'pf-note warn' }, PF.icon('review', 16), h('span', { text: t('sheet_review') }), h('button', { type: 'button', class: 'pf-btn pf-btn-primary pf-btn-s', onclick: function () { PF.api('POST', '/api/doc/' + id + '/accept', form.values()).then(function (r) { PF.toast(t('filed_to', { path: r.path })); return load(); }).then(function () { openDoc(id, true); }).catch(fail); } }, PF.icon('check', 15), t('accept'))) : null,
            form.el,
            h('div', { class: 'pf-sheet-actions' }, save,
              doc.due ? h('button', { type: 'button', class: 'pf-btn' + (doc.paid ? ' on' : ''), 'aria-pressed': doc.paid ? 'true' : 'false', onclick: function () { PF.api('PUT', '/api/doc/' + id, { paid: !doc.paid }).then(function () { openDoc(id, true); }).catch(fail); } }, PF.icon('paid', 15), doc.paid ? t('paid_yes') : t('mark_paid')) : null),
            PF.cases ? PF.cases.docBlock(ctx(), id) : null,
            deadlines.length ? h('section', null, h('h3', { text: t('deadlines') }), h('ul', { class: 'pf-dl-list' }, deadlines)) : null,
            h('section', null, h('h3', { text: t('history') }), hist),
            h('details', { class: 'pf-details' }, h('summary', { text: t('full_text') + ' · ' + (doc.engine || '-') }), textBox),
            h('p', { class: 'pf-muted pf-meta-line', text: [doc.original, PF.size(doc.size), doc.pages + ' ' + t('pages'), doc.engine].filter(Boolean).join(' · ') }))));
      var wrap = h('div', { class: 'pf-sheet-wrap' }, h('div', { class: 'pf-scrim', onclick: function () { closeSheet(); } }), sheet);
      wrap.disposeEvidence = evidence?.dispose;
      if (existing) { existing.disposeEvidence?.(); existing.remove(); }
      sheetHost.appendChild(wrap);
      if (!refresh) { PF.animate(sheet, [{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      setTimeout(function () { PF.drawBoxes(paper, doc, !refresh); }, refresh ? 0 : 350);
      sheet.querySelector('.pf-sheet-close').focus();
    }).catch(function (e) { if (e.status === 404) { PF.toast(t('doc_gone')); history.replaceState(null, '', here()); } else { fail(e); } });
  }

  /* ------------------------------------------------------------------ rules */
  function ruleSentence(r) {
    var c = r.conditions.map(function (x) { return t('rf_' + x.field) + ' ' + t('op_' + x.op) + ' “' + (x.field === 'type' ? PF.typeLabel(x.value) : x.value) + '”'; }).join(r.match === 'any' ? ' ' + t('or') + ' ' : ' ' + t('and') + ' ');
    var a = r.actions.map(function (x) { return t('ra_' + x.action, { v: x.action === 'type' ? PF.typeLabel(x.value) : (x.action === 'space' ? (((S.data && S.data.spaces) || []).filter(function (s) { return s.id === +x.value; })[0] || {}).name || x.value : (x.action === 'task' && PF.autopilot ? PF.autopilot.parseTask(x.value).label : x.value)) }); }).join(', ');
    return [c, a];
  }

  function viewRules(host) {
    host.appendChild(section(t('rules_title'), t('rules_sub'), [h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { editRule(suggestRule()); } }, PF.icon('plus', 16), t('rule_new'))], true));
    var list = h('div', { class: 'pf-rules' });
    host.appendChild(list);
    PF.api('GET', '/api/rules').then(function (r) {
      S.rules = r.rules;
      if (!r.rules.length) {
        list.appendChild(h('div', { class: 'pf-empty' }, emptyArt('rules'), h('h3', { text: t('rules_empty') }), h('p', { class: 'pf-sub', text: t('rules_empty_text') })));
        return;
      }
      r.rules.forEach(function (rule, i) {
        var s = ruleSentence(rule);
        var tog = h('input', { type: 'checkbox', class: 'pf-switch', checked: rule.enabled !== false, 'aria-label': t('enabled') });
        tog.addEventListener('change', function () { var x = Object.assign({}, rule, { enabled: tog.checked }); PF.api('POST', '/api/rules', x).catch(fail); });
        list.appendChild(h('article', { class: 'pf-rule pf-card' + (rule.enabled === false ? ' off' : ''), style: { animationDelay: i * 50 + 'ms' } },
          h('span', { class: 'pf-rule-n', text: String(i + 1) }),
          h('div', { class: 'pf-rule-body' }, rule.name ? h('b', { text: rule.name }) : null, rule.spaceId ? h('span', { class: 'pf-sp-badge' }, PF.icon('users', 12), h('span', { text: (((S.data && S.data.spaces) || []).filter(function (sp) { return sp.id === +rule.spaceId; })[0] || {}).name || t('sp_shared') })) : null, h('p', null, h('span', { class: 'pf-if', text: t('if') }), ' ' + s[0]), h('p', null, h('span', { class: 'pf-then', text: t('then') }), ' ' + s[1])),
          h('div', { class: 'pf-rule-actions' }, tog,
            h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('edit'), onclick: function () { editRule(rule); } }, PF.icon('edit', 17)),
            h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('delete'), onclick: function () { if (confirm(t('rule_delete_q'))) { PF.api('DELETE', '/api/rules/' + rule.id).then(function () { render('settings', 'rules'); }).catch(fail); } } }, PF.icon('trash', 17)))));
      });
    }).catch(fail);
  }

  function editRule(rule) {
    rule = JSON.parse(JSON.stringify(rule));
    var FIELDS = ['correspondent', 'type', 'text', 'filename', 'amount', 'iban', 'title', 'subcategory'], OPS = ['is', 'is_not', 'contains', 'not_contains', 'starts', 'gt', 'lt'], ACTS = ['tag', 'type', 'correspondent', 'folder', 'name', 'autofile', 'review', 'subcategory', 'case', 'task', 'space'];
    var ownSpaces = function () { return ((S.data && S.data.spaces) || []).filter(function (s) { return s.mine; }); };
    var preview = h('p', { class: 'pf-rule-preview' });
    var test = PF.debounce(function () { PF.api('POST', '/api/rules/test', { conditions: rule.conditions, match: rule.match }).then(function (r) { preview.textContent = t('rule_matches', { n: r.count }) + (r.sample.length ? ': ' + r.sample.slice(0, 3).join(', ') : ''); }).catch(function () {}); }, 300);
    var valueInput = function (obj, isAction) {
      var key = isAction ? obj.action : obj.field;
      if (key === 'type') {
        var s = h('select', { class: 'pf-input' }, PF.allTypes().map(function (ty) { return h('option', { value: ty, selected: obj.value === ty, text: PF.typeLabel(ty) }); }));
        if (!obj.value) { obj.value = PF.allTypes()[0]; }
        s.addEventListener('change', function () { obj.value = s.value; test(); });
        return s;
      }
      if (key === 'autofile' || key === 'review') { obj.value = ''; return h('span'); }
      if (isAction && key === 'case' && PF.autopilot) { return PF.autopilot.caseSelect(obj, syncHint); }
      if (isAction && key === 'task' && PF.autopilot) { return PF.autopilot.taskInput(obj, syncHint); }
      if (isAction && key === 'space') {
        var mine = ownSpaces();
        if (!mine.length) { obj.value = ''; return h('span', { class: 'pf-muted', text: t('sp_empty') }); }
        var ss = h('select', { class: 'pf-input' }, mine.map(function (s) { return h('option', { value: String(s.id), selected: String(obj.value) === String(s.id), text: s.name }); }));
        if (!obj.value) { obj.value = String(mine[0].id); }
        ss.addEventListener('change', function () { obj.value = ss.value; test(); });
        return ss;
      }
      var i = h('input', { type: 'text', class: 'pf-input', value: obj.value || '', list: key === 'correspondent' ? 'pf-corr-list2' : null, placeholder: key === 'folder' ? 'Haus/Strom/{year}' : (key === 'name' ? '{date} {correspondent}' : '') });
      i.addEventListener('input', function () { obj.value = i.value; test(); });
      return i;
    };
    var condsHost = h('div', { class: 'pf-rule-rows' }), actsHost = h('div', { class: 'pf-rule-rows' });
    var drawRows = function () {
      condsHost.innerHTML = ''; actsHost.innerHTML = '';
      rule.conditions.forEach(function (c, i) {
        var fs = h('select', { class: 'pf-input', 'aria-label': t('field') }, FIELDS.map(function (f) { return h('option', { value: f, selected: c.field === f, text: t('rf_' + f) }); }));
        var os = h('select', { class: 'pf-input', 'aria-label': t('operator') }, OPS.map(function (o) { return h('option', { value: o, selected: c.op === o, text: t('op_' + o) }); }));
        fs.addEventListener('change', function () { c.field = fs.value; c.value = ''; drawRows(); test(); });
        os.addEventListener('change', function () { c.op = os.value; test(); });
        condsHost.appendChild(h('div', { class: 'pf-rule-row' }, fs, os, valueInput(c, false), h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('remove'), onclick: function () { rule.conditions.splice(i, 1); drawRows(); test(); } }, PF.icon('close', 16))));
      });
      syncHint();
      rule.actions.forEach(function (a, i) {
        var as = h('select', { class: 'pf-input', 'aria-label': t('action') }, ACTS.map(function (x) { return h('option', { value: x, selected: a.action === x, text: t('ra_' + x, { v: '…' }) }); }));
        as.addEventListener('change', function () { a.action = as.value; a.value = ''; drawRows(); });
        actsHost.appendChild(h('div', { class: 'pf-rule-row' }, as, valueInput(a, true), h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('remove'), onclick: function () { rule.actions.splice(i, 1); drawRows(); } }, PF.icon('close', 16))));
      });
    };
    var hintTask = h('p', { class: 'pf-muted pf-ap-hint', hidden: 'hidden', text: t('ap_task_hint') });
    var syncHint = function () { hintTask.hidden = !(PF.autopilot && PF.autopilot.taskWithoutCase(rule.actions)); };
    drawRows();
    test();
    var name = h('input', { type: 'text', class: 'pf-input', value: rule.name || '', placeholder: t('rule_name_ph'), 'aria-label': t('rule_name') });
    name.addEventListener('input', function () { rule.name = name.value; });
    var scopeSel = h('select', { class: 'pf-input', 'aria-label': t('rl_applies') },
      [h('option', { value: '', text: t('sp_personal') })].concat(ownSpaces().map(function (s) { return h('option', { value: String(s.id), selected: +rule.spaceId === s.id, text: s.name }); })));
    scopeSel.addEventListener('change', function () { rule.spaceId = scopeSel.value ? +scopeSel.value : null; test(); });
    var match = h('select', { class: 'pf-input pf-inline' }, h('option', { value: 'all', selected: rule.match !== 'any', text: t('match_all') }), h('option', { value: 'any', selected: rule.match === 'any', text: t('match_any') }));
    match.addEventListener('change', function () { rule.match = match.value; test(); });
    var corrs = Object.keys((S.overview && S.overview.correspondents) || {});
    var dlg = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }), h('div', { class: 'pf-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rule_edit') },
      h('h2', { text: rule.id ? t('rule_edit') : t('rule_new') }), name,
      h('label', { class: 'pf-sp-field pf-sp-applies' }, h('span', { text: t('rl_applies') }), scopeSel),
      h('h3', null, t('if'), ' ', match), condsHost, h('button', { type: 'button', class: 'pf-link', onclick: function () { rule.conditions.push({ field: 'text', op: 'contains', value: '' }); drawRows(); } }, '+ ' + t('add_condition')),
      h('h3', { text: t('then') }), actsHost, hintTask, h('button', { type: 'button', class: 'pf-link', onclick: function () { rule.actions.push({ action: 'tag', value: '' }); drawRows(); } }, '+ ' + t('add_action')),
      preview, h('datalist', { id: 'pf-corr-list2' }, corrs.map(function (c) { return h('option', { value: c }); })),
      h('div', { class: 'pf-modal-actions' },
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { dlg.remove(); } }),
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
          PF.api('POST', '/api/rules', rule).then(function () { dlg.remove(); PF.toast(t('rule_saved')); S.data.settings.onboarded || PF.api('POST', '/api/settings', { onboarded: true }).then(function (s) { S.data.settings = s; }); if (S.view === 'settings' && S.sub === 'rules') { render('settings', 'rules'); } else { go('settings/rules'); } })
            .catch(function () { PF.toast(t('rule_invalid'), null, null, 'err'); });
        } }, PF.icon('check', 16), t('save')))));
    dlg.querySelector('.pf-scrim').addEventListener('click', function () { dlg.remove(); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { dlg.remove(); } });
    document.body.appendChild(dlg);
    if (!S.overview) { loadOverview().catch(function () {}); }
    name.focus();
  }

  /* ------------------------------------------------------------------ settings */
  function viewSettingsGeneral(host) {
    var st = Object.assign({}, S.data.settings);
    var sample = { date: '2026-11-03', correspondent: 'Stadtwerke Nordhafen GmbH', type: 'invoice', amount: 8635, currency: 'EUR', invoiceNo: 'SW-2026-04177', title: 'Rechnung Strom', original: 'IMG_20261103_scan.pdf', tags: ['Strom'], subject: 'Jahresabrechnung 2025', paid: true, subcategory: 'Strom' };
    var prev = h('code', { class: 'pf-dest' });
    var notes = [];
    var upd = function () { prev.textContent = '/' + PF.pattern(st.folderPattern, sample, true) + '/' + PF.pattern(st.namePattern, sample, false); notes.forEach(function (f) { f(); }); };
    var text = function (k, label, help) {
      var i = h('input', { type: 'text', class: 'pf-input', value: st[k] || '', spellcheck: 'false' });
      i.addEventListener('input', function () { st[k] = i.value; upd(); });
      return h('label', { class: 'pf-set' }, h('b', { text: label }), i, help ? h('small', { class: 'pf-muted', text: help }) : null);
    };
    /* name/folder pattern: the field, the placeholders as buttons (click = insert at the cursor), and a quiet note for unknown or empty ones */
    var patternField = function (k, label, withStatus) {
      var id = 'pf-pat-' + k, i = h('input', { type: 'text', class: 'pf-input', id: id, value: st[k] || '', spellcheck: 'false' });
      i.addEventListener('input', function () { st[k] = i.value; upd(); });
      var touched = false; i.addEventListener('focus', function () { touched = true; });
      var desc = h('small', { class: 'pf-muted pf-ph-desc', 'aria-hidden': 'true' });
      var chips = h('div', { class: 'pf-ph', role: 'group', 'aria-label': t('set_ph_title') }, PF.PLACEHOLDERS.map(function (p) {
        var d = t('ph_' + p), tok = '{' + p + '}';
        var b = h('button', { type: 'button', class: 'pf-chip pf-ph-chip', title: d, 'aria-label': t('set_ph_aria', { p: tok, d: d }), dataset: { ph: p }, text: tok });
        b.addEventListener('click', function () {
          var v = i.value, a = !touched || i.selectionStart == null ? v.length : i.selectionStart, z = !touched || i.selectionEnd == null ? a : i.selectionEnd;
          i.value = v.slice(0, a) + tok + v.slice(z);
          i.focus(); i.setSelectionRange(a + tok.length, a + tok.length);
          st[k] = i.value; upd();
        });
        b.addEventListener('mouseenter', function () { desc.textContent = tok + ' = ' + d; });
        b.addEventListener('focus', function () { desc.textContent = tok + ' = ' + d; });
        return b;
      }));
      var note = h('small', { class: 'pf-muted pf-ph-note', role: 'status' });
      notes.push(function () {
        var bad = PF.patternUnknown(st[k]), empty = PF.patternEmpty(st[k], sample), lines = [];
        if (bad.length) { lines.push(t('set_ph_unknown', { list: bad.map(function (x) { return '{' + x + '}'; }).join(' ') })); }
        if (empty.length) { lines.push(t('set_ph_empty', { list: empty.map(function (x) { return '{' + x + '}'; }).join(' ') })); }
        note.textContent = lines.join(' ');
        note.classList.toggle('warn', bad.length > 0);
      });
      return h('div', { class: 'pf-set' }, h('label', { for: id }, h('b', { text: label })), i, chips, desc, withStatus ? h('small', { class: 'pf-muted', text: t('set_ph_once') }) : null, note);
    };
    var watch = function () {
      var a = h('textarea', { class: 'pf-input', rows: 4, spellcheck: 'false', placeholder: 'Scans/Family' }, (st.watchFolders || []).join('\n'));
      a.addEventListener('input', function () { st.watchFolders = a.value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean); });
      return h('label', { class: 'pf-set' }, h('b', { text: t('set_watch') }), a, h('small', { class: 'pf-muted', text: t('set_watch_help') }));
    };
    var toggle = function (k, label, help) {
      var i = h('input', { type: 'checkbox', class: 'pf-switch', checked: !!st[k] });
      i.addEventListener('change', function () { st[k] = i.checked; });
      return h('label', { class: 'pf-set pf-set-row' }, h('span', null, h('b', { text: label }), help ? h('small', { class: 'pf-muted', text: help }) : null), i);
    };
    var th = h('input', { type: 'range', min: 30, max: 99, value: st.threshold, class: 'pf-range-in', 'aria-label': t('set_threshold') });
    var thv = h('b', { class: 'pf-th-v', text: st.threshold + '%' });
    th.addEventListener('input', function () { st.threshold = +th.value; thv.textContent = th.value + '%'; });
    var days = h('input', { type: 'number', min: 0, max: 90, class: 'pf-input pf-num', value: st.remindDays });
    days.addEventListener('input', function () { st.remindDays = days.value; });
    host.appendChild(h('div', { class: 'pf-settings pf-settings-general' },
      h('div', { class: 'pf-set-col' },
      appearanceCard(),
      h('section', { class: 'pf-card' }, h('h3', { text: t('set_filing') }),
        text('inbox', t('set_inbox'), t('set_inbox_help')),
        watch(),
        toggle('instant', t('set_instant'), t('set_instant_help')),
        patternField('namePattern', t('set_name'), true),
        patternField('folderPattern', t('set_folder'), false),
        h('div', { class: 'pf-set pf-set-preview' }, h('b', { text: t('set_preview') }), prev),
        relocateBlock(st))),
      h('div', { class: 'pf-set-col' },
      PF.typesCard ? PF.typesCard({ onChange: function (list) { S.data.settings.customTypes = list; }, onDeleted: function () { S.docs = null; S.overview = null; S.index = null; load().then(function () { loadOverview().catch(function () {}); }); } }) : null,
      h('section', { class: 'pf-card' }, h('h3', { text: t('set_auto') }),
        toggle('autofile', t('set_autofile'), t('set_autofile_help')),
        toggle('autopilot', t('set_autopilot'), t('set_autopilot_help')),
        h('label', { class: 'pf-set' }, h('b', null, t('set_threshold'), ' ', thv), th, h('small', { class: 'pf-muted', text: t('set_threshold_help') })),
        toggle('typeTag', t('set_typetag'), t('set_typetag_help')),
        toggle('notifyReview', t('set_notify_review')),
        toggle('notifyYear', t('set_notify_year'))),
      h('section', { class: 'pf-card' }, h('h3', { text: t('set_reminders') }),
        h('label', { class: 'pf-set pf-set-row' }, h('b', { text: t('set_days') }), days),
        toggle('calendar', t('set_calendar'), t('set_calendar_help')))),
      h('div', { class: 'pf-settings-save' }, h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
        PF.api('POST', '/api/settings', { inbox: st.inbox, watchFolders: st.watchFolders || [], instant: st.instant !== false, namePattern: st.namePattern, folderPattern: st.folderPattern, threshold: String(st.threshold), autofile: st.autofile, autopilot: st.autopilot === true, remindDays: String(st.remindDays), calendar: st.calendar, typeTag: st.typeTag, notifyReview: st.notifyReview, notifyYear: st.notifyYear })
          .then(function (s) { S.data.settings = s; PF.toast(t('saved')); }).catch(function (e) { PF.toast(t('invalid_fields', { f: ((e.data && e.data.fields) || []).join(', ') }), null, null, 'err'); });
      } }, PF.icon('check', 16), t('save'))),
      PF.reset ? PF.reset.card() : null));
    upd();
  }

  /* issue #37: move what is already filed into the structure that is set now (preview first, undo in the history) */
  function relocateBlock(st) {
    var out = h('div', { class: 'pf-relocate-out', role: 'status' });
    var say = function (text, cls) { out.innerHTML = ''; out.appendChild(h('small', { class: cls || 'pf-muted', text: text })); };
    var run = function (btn, total, moved) {
      btn.disabled = true;
      say(t('mv_working', { n: moved, total: total }));
      PF.api('POST', '/api/relocate').then(function (r) {
        moved += r.moved;
        if (r.left > 0 && r.moved > 0) { run(btn, total, moved); return; }
        S.docs = null; S.index = null;
        say(t('mv_done', { n: moved }) + (r.failed ? ' ' + t('mv_failed', { n: r.failed }) : ''));
      }).catch(function (e) { btn.disabled = false; fail(e); });
    };
    var check = h('button', { type: 'button', class: 'pf-btn', onclick: function () {
      if ((st.folderPattern || '') !== (S.data.settings.folderPattern || '')) { say(t('mv_save_first'), 'pf-muted warn'); return; }
      PF.api('GET', '/api/relocate').then(function (p) {
        if (!p.count) { say(t('mv_none')); return; }
        out.innerHTML = '';
        out.appendChild(h('ul', { class: 'pf-relocate-list' }, p.sample.map(function (m) { return h('li', null, h('code', { text: m.from }), h('span', { text: ' → ' }), h('code', { text: m.to })); })));
        if (p.count > p.sample.length) { out.appendChild(h('small', { class: 'pf-muted', text: t('mv_more', { n: p.count - p.sample.length }) })); }
        var go = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { run(go, p.count, 0); } }, t('mv_go', { n: p.count }));
        out.appendChild(go);
      }).catch(fail);
    } }, t('mv_check'));
    return h('div', { class: 'pf-set pf-relocate' }, h('b', { text: t('mv_title') }), h('small', { class: 'pf-muted', text: t('mv_help') }), check, out);
  }

  /* appearance (theme and density used to sit in the bar): remembered per user */
  function appearanceCard() {
    var ui = S.data.settings.ui || {};
    var seg = function (key, opts) {
      var cur = ui[key] || opts[0][0], wrap = h('div', { class: 'pf-seg', role: 'radiogroup', 'aria-label': t(key === 'theme' ? 'nv_theme' : 'nv_density') });
      opts.forEach(function (o) {
        var b = h('button', { type: 'button', role: 'radio', 'aria-checked': o[0] === cur ? 'true' : 'false', class: 'pf-seg-b' + (o[0] === cur ? ' on' : ''), onclick: function () {
          wrap.querySelectorAll('.pf-seg-b').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
          b.classList.add('on'); b.setAttribute('aria-checked', 'true'); var patch = {}; patch[key] = o[0]; saveUi(patch);
        } }, o[2] ? PF.icon(o[2], 15) : null, h('span', { text: o[1] }));
        wrap.appendChild(b);
      });
      return wrap;
    };
    return h('section', { class: 'pf-card' }, h('h3', { text: t('set_appearance') }),
      h('div', { class: 'pf-set pf-set-line' }, h('b', { text: t('nv_theme') === t('set_appearance') ? '' : t('nv_theme') }), seg('theme', [['auto', t('nv_theme_auto'), 'grid'], ['light', t('nv_theme_light'), 'sun'], ['dark', t('nv_theme_dark'), 'moon']])),
      h('div', { class: 'pf-set pf-set-line' }, h('b', { text: t('nv_density') }), seg('density', [['comfortable', t('nv_density_comfortable')], ['compact', t('nv_density_compact')]])));
  }

  /* the small line at the bottom of every page and the "About" tab (issue #20) */
  var REPO = 'https://github.com/Mikweb2025-design/paperflow';
  function appVersion() { return (S.data && S.data.app && S.data.app.version) || ''; }
  function extLink(href, text) { return h('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text }); }
  function aboutFooter() {
    var v = appVersion();
    return h('footer', { class: 'pf-foot' }, h('a', { href: '#settings/about', text: 'Paperflow' + (v ? ' ' + v : '') }), extLink(REPO, t('about_project')), extLink(REPO + '/issues', t('about_report')));
  }
  function viewAbout(host) {
    var v = appVersion();
    var details = 'Paperflow ' + (v || '?') + '\n' + (root.navigator && navigator.userAgent ? navigator.userAgent : '') + '\n' + (PF.lang || '');
    var copy = h('button', { type: 'button', class: 'pf-btn', onclick: function () {
      var done = function () { PF.toast(t('about_copied')); };
      try { navigator.clipboard.writeText(details).then(done, function () { PF.toast(details); }); } catch (e) { PF.toast(details); }
    } }, PF.icon('copy', 16), h('span', { text: t('about_copy') }));
    host.appendChild(h('section', { class: 'pf-card pf-about' },
      h('h3', { text: 'Paperflow' }),
      h('p', { class: 'pf-about-ver' }, h('b', { text: t('about_version') + ' ' }), h('span', { text: v || '?' })),
      h('p', { class: 'pf-muted', text: t('about_text') }),
      h('ul', { class: 'pf-about-links' },
        h('li', null, extLink(REPO, t('about_project'))),
        h('li', null, extLink(REPO + '/releases', t('about_releases'))),
        h('li', null, extLink(REPO + '/issues', t('about_report'))),
        h('li', null, extLink('https://apps.nextcloud.com/apps/paperflow', t('about_store')))),
      h('p', { class: 'pf-muted', text: t('about_licence') }),
      h('p', { class: 'pf-muted', text: t('about_copy_help') }),
      copy));
  }

  function viewSettings(host, c) {
    var sub = S.sub || 'general';
    host.appendChild(c.section(t('settings_title'), t('settings_sub')));
    host.appendChild(pills(PFNav.SETTINGS, sub, 'settings', t('nav_settings')));
    var body = h('div', { class: 'pf-subbody pf-sub-' + sub });
    host.appendChild(body);
    if (sub === 'rules') { viewRules(body); } else if (sub === 'guide' && PF.guide) { PF.guide.view(body); } else if (sub === 'about') { viewAbout(body); } else if (sub === 'spaces' && PF.spaces) { PF.spaces.view(body, Object.assign({}, c, { section: function (a, b, x) { return section(a, b, x, true); } })); } else if (sub === 'scanning') { PF.views.scanning(body, Object.assign({}, c, { section: function (a, b, x) { return section(a, b, x, true); } })); } else if (sub === 'mailin' && PF.mail) { PF.mail.settings(body, Object.assign({}, c, { section: function (a, b, x) { return section(a, b, x, true); } })); } else { viewSettingsGeneral(body); }
  }

  /* ------------------------------------------------------------------ keys */
  function keys(e) {
    var tag = (e.target && e.target.tagName) || '';
    var typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    if (e.key === 'Escape') {
      if (document.querySelector('.pf-modal-wrap') || (palette && palette.isOpen())) { return; }
      if (S.sheet) { closeSheet(); return; }
      var bar = document.querySelector('.pf-bulkbar');
      if (bar && S.view === 'archive') { var st = main.querySelector('.pf-grid.selecting'); if (st) { main.querySelectorAll('.pf-sel[aria-checked="true"]').forEach(function (b) { b.click(); }); } }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) { return; }
    if (palette && palette.isOpen()) { return; }
    if (e.key === '/') { e.preventDefault(); palette.open(); return; }
    if (e.key === '?') { e.preventDefault(); palette.open(); if (palette.showKeys) { palette.showKeys(); } return; }
    if (S.view === 'review' && !S.sheet) {
      var card = main.querySelector('.pf-rcard');
      if (!card) { return; }
      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === 'a') { e.preventDefault(); card._accept(); }
      if (e.key === 'ArrowLeft' || e.key === 's') { e.preventDefault(); card._skip(); }
      if (e.key === 'x') { e.preventDefault(); card._ignore(); }
      if (e.key === 'e') { e.preventDefault(); var f = card.querySelector('input'); if (f) { f.focus(); } }
    }
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    var el = document.getElementById('pf-root');
    if (!el) { return; }
    PF.lang = (document.documentElement.lang || 'en').slice(0, 2);
    if (!PF.S[PF.lang]) { PF.lang = 'en'; }
    el.innerHTML = '<div class="pf-loading"><span class="pf-logo"><i></i><i></i><i></i></span></div>';
    load().then(function () { return PF.ws.loadViews().catch(function () {}); }).then(function () { shell(); badges(); route(); loadOverview().catch(function () {}); importShared(); }).catch(function (e) {
      if (root.console) { console.error('Paperflow:', e); }
      el.innerHTML = '';
      el.appendChild(h('div', { class: 'pf-empty' }, emptyArt('hello'), h('h3', { text: e.status === 403 ? t('forbidden') : t('err') })));
    });
  }

  PF.app = { state: S, go: go, openDoc: openDoc, runMachine: runMachine, render: render, load: load, viewer: viewer };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})(window);
