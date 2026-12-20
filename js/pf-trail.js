/* Paperflow - Life trail (Insights > Life trail): every sender you ever had paperwork with, as a bar from its first to its last document,
 * with a dot for each document, a river of paper along the top and a clear line between "still active" and "ended". It answers
 * "since when do I have this insurer?", "which providers did I leave?" and "what happened in 2023?" at a glance.
 * Computed in the browser from the slim document index (no extra server code).
 * Browser: PF.views.trail. Node: require() gives the strings and the pure helpers (tests/frontend/trail.test.js). */
(function (root) {
  'use strict';
  var TR = {};
  var DAY = 86400000;

  TR.STRINGS = {
    en: {
      sub_trail: 'Life trail', nvd_trail: 'Every sender and provider you ever had, since when and until when',
      tr_title: 'Life trail', tr_sub: 'Every sender you have paperwork with, from the first to the last document. Hover a bar to see the story, click it to open the sender.',
      tr_k_senders: 'senders in total', tr_k_active: 'still active', tr_k_ended: 'quiet for over a year', tr_k_longest: 'longest relationship',
      tr_all: 'All', tr_active: 'Active', tr_ended: 'Ended', tr_window: 'Time span', tr_w_all: 'Everything', tr_w_10: '10 years', tr_w_5: '5 years', tr_w_2: '2 years', tr_w_1: '1 year',
      tr_sort: 'Sort by', tr_s_start: 'First document', tr_s_docs: 'Most documents', tr_s_span: 'Longest',
      tr_river: 'Paper per month', tr_today: 'today', tr_docs: '{n} documents', tr_doc1: '1 document', tr_since: 'since {d}', tr_from_to: '{a} to {b}',
      tr_lasting: 'for {d}', tr_total: '{v} in total', tr_inspect: 'Point at a bar to see how long this relationship lasted.', tr_open: 'Open sender',
      tr_active_state: 'still active - last document {d}', tr_ended_state: 'quiet since {d}', tr_before: 'started before this window',
      tr_new_in: 'New in {y}', tr_gone: 'Went quiet', tr_none_new: 'No new sender this year', tr_none_gone: 'Nobody went quiet', tr_show_all: 'Show all {n} senders', tr_show_less: 'Show fewer',
      tr_dur_ym: '{y} y {m} mo', tr_dur_y: '{y} y', tr_dur_m: '{m} mo', tr_dur_d: '{d} days',
      tr_empty: 'Nothing to draw yet', tr_empty_text: 'Once filed documents carry a sender and a date, the trail of your paperwork appears here.', tr_hint: 'Senders with a single document are shown as one dot. A sender counts as quiet when its last document is more than 13 months old.'
    },
    de: {
      sub_trail: 'Lebensspur', nvd_trail: 'Alle Absender und Anbieter, seit wann und bis wann',
      tr_title: 'Lebensspur', tr_sub: 'Jeder Absender, mit dem du Papierkram hast, vom ersten bis zum letzten Dokument. Balken anfahren für die Geschichte, anklicken öffnet den Absender.',
      tr_k_senders: 'Absender insgesamt', tr_k_active: 'noch aktiv', tr_k_ended: 'über ein Jahr still', tr_k_longest: 'längste Beziehung',
      tr_all: 'Alle', tr_active: 'Aktiv', tr_ended: 'Beendet', tr_window: 'Zeitraum', tr_w_all: 'Alles', tr_w_10: '10 Jahre', tr_w_5: '5 Jahre', tr_w_2: '2 Jahre', tr_w_1: '1 Jahr',
      tr_sort: 'Sortieren nach', tr_s_start: 'Erstes Dokument', tr_s_docs: 'Meiste Dokumente', tr_s_span: 'Längste',
      tr_river: 'Papier pro Monat', tr_today: 'heute', tr_docs: '{n} Dokumente', tr_doc1: '1 Dokument', tr_since: 'seit {d}', tr_from_to: '{a} bis {b}',
      tr_lasting: '{d} lang', tr_total: '{v} insgesamt', tr_inspect: 'Zeig auf einen Balken, um zu sehen, wie lange diese Beziehung dauerte.', tr_open: 'Absender öffnen',
      tr_active_state: 'noch aktiv - letztes Dokument {d}', tr_ended_state: 'still seit {d}', tr_before: 'begann vor diesem Zeitraum',
      tr_new_in: 'Neu in {y}', tr_gone: 'Still geworden', tr_none_new: 'Dieses Jahr kein neuer Absender', tr_none_gone: 'Niemand ist still geworden', tr_show_all: 'Alle {n} Absender zeigen', tr_show_less: 'Weniger zeigen',
      tr_dur_ym: '{y} J {m} M', tr_dur_y: '{y} J', tr_dur_m: '{m} M', tr_dur_d: '{d} Tage',
      tr_empty: 'Noch nichts zu zeichnen', tr_empty_text: 'Sobald abgelegte Dokumente Absender und Datum haben, erscheint hier die Spur deines Papierkrams.', tr_hint: 'Absender mit nur einem Dokument erscheinen als einzelner Punkt. Ein Absender gilt als still, wenn sein letztes Dokument älter als 13 Monate ist.'
    },
    it: {
      sub_trail: 'Linea della vita', nvd_trail: 'Tutti i mittenti e fornitori che hai avuto, da quando a quando',
      tr_title: 'Linea della vita', tr_sub: 'Ogni mittente con cui hai carte, dal primo all\'ultimo documento. Passa su una barra per vedere la storia, cliccala per aprire il mittente.',
      tr_k_senders: 'mittenti in totale', tr_k_active: 'ancora attivi', tr_k_ended: 'fermi da oltre un anno', tr_k_longest: 'rapporto più lungo',
      tr_all: 'Tutti', tr_active: 'Attivi', tr_ended: 'Conclusi', tr_window: 'Periodo', tr_w_all: 'Tutto', tr_w_10: '10 anni', tr_w_5: '5 anni', tr_w_2: '2 anni', tr_w_1: '1 anno',
      tr_sort: 'Ordina per', tr_s_start: 'Primo documento', tr_s_docs: 'Più documenti', tr_s_span: 'Più lungo',
      tr_river: 'Carta al mese', tr_today: 'oggi', tr_docs: '{n} documenti', tr_doc1: '1 documento', tr_since: 'dal {d}', tr_from_to: 'da {a} a {b}',
      tr_lasting: 'per {d}', tr_total: '{v} in totale', tr_inspect: 'Passa su una barra per vedere quanto è durato il rapporto.', tr_open: 'Apri il mittente',
      tr_active_state: 'ancora attivo - ultimo documento {d}', tr_ended_state: 'fermo dal {d}', tr_before: 'iniziato prima di questo periodo',
      tr_new_in: 'Nuovi nel {y}', tr_gone: 'Diventati silenziosi', tr_none_new: 'Nessun nuovo mittente quest\'anno', tr_none_gone: 'Nessuno è diventato silenzioso', tr_show_all: 'Mostra tutti i {n} mittenti', tr_show_less: 'Mostra meno',
      tr_dur_ym: '{y} a {m} m', tr_dur_y: '{y} a', tr_dur_m: '{m} m', tr_dur_d: '{d} giorni',
      tr_empty: 'Ancora niente da disegnare', tr_empty_text: 'Appena i documenti archiviati avranno mittente e data, qui comparirà la traccia delle tue carte.', tr_hint: 'I mittenti con un solo documento compaiono come un punto. Un mittente è fermo quando il suo ultimo documento ha più di 13 mesi.'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(TR.STRINGS).forEach(function (l) { Object.assign(S[l], TR.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the numbers */
  TR.QUIET_DAYS = 13 * 30 + 5; /* a sender is quiet when its last document is older than about 13 months */
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  TR.ms = function (iso) { return ISO.test(String(iso || '')) ? Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) : NaN; };
  TR.days = function (a, b) { return Math.round((TR.ms(b) - TR.ms(a)) / DAY); };
  TR.key = function (name) { return String(name || '').replace(/\s+/g, ' ').trim().toLowerCase(); };

  /* "2 y 3 mo", "5 mo", "12 days" as a key + params for the translator */
  TR.duration = function (days) {
    days = Math.max(0, Math.round(days));
    var months = Math.floor(days / 30.4375), y = Math.floor(months / 12), m = months % 12;
    if (y > 0) { return m ? { k: 'tr_dur_ym', p: { y: y, m: m } } : { k: 'tr_dur_y', p: { y: y } }; }
    if (months > 0) { return { k: 'tr_dur_m', p: { m: months } }; }
    return { k: 'tr_dur_d', p: { d: Math.max(1, days) } };
  };

  /* one lane per sender: first and last date, number of documents, the sum and the dominant document type */
  TR.build = function (docs, today) {
    var lanes = {}, order = [];
    (docs || []).forEach(function (d) {
      var key = TR.key(d.correspondent), ms = TR.ms(d.date);
      if (!key || isNaN(ms) || ms > TR.ms(today) + 31 * DAY) { return; }
      var l = lanes[key];
      if (!l) { l = lanes[key] = { key: key, name: String(d.correspondent).replace(/\s+/g, ' ').trim(), first: d.date, last: d.date, count: 0, total: 0, cur: d.currency || 'EUR', types: {}, dates: [] }; order.push(key); }
      l.count++;
      if (d.date < l.first) { l.first = d.date; }
      if (d.date > l.last) { l.last = d.date; }
      if (d.amount > 0) { l.total += d.amount; }
      l.types[d.type || 'other'] = (l.types[d.type || 'other'] || 0) + 1;
      l.dates.push(d.date);
    });
    var out = order.map(function (k) {
      var l = lanes[k], best = 'other', n = -1;
      Object.keys(l.types).forEach(function (t) { if (l.types[t] > n) { n = l.types[t]; best = t; } });
      l.main = best;
      l.dates.sort();
      l.span = TR.days(l.first, l.last);
      l.quiet = TR.days(l.last, today);
      l.active = l.quiet <= TR.QUIET_DAYS;
      l.ended = !l.active;
      return l;
    });
    out.sort(function (a, b) { return a.first < b.first ? -1 : a.first > b.first ? 1 : (b.count - a.count); });
    var year = String(today).slice(0, 4), longest = null;
    out.forEach(function (l) { if (l.count > 1 && (!longest || l.span > longest.span)) { longest = l; } });
    var minDate = out.length ? out[0].first : today;
    return {
      lanes: out, min: minDate, max: today,
      stats: {
        senders: out.length, active: out.filter(function (l) { return l.active; }).length, ended: out.filter(function (l) { return l.ended; }).length, longest: longest,
        fresh: out.filter(function (l) { return l.first.slice(0, 4) === year; }), quiet: out.filter(function (l) { return l.ended && l.count > 1; }).sort(function (a, b) { return a.last < b.last ? 1 : -1; })
      }
    };
  };

  /* the window start for "10 years" ... "everything" (an ISO date) */
  TR.windowStart = function (min, today, years) {
    if (!years) { return min; }
    var d = new Date(TR.ms(today)); d.setUTCFullYear(d.getUTCFullYear() - years);
    var iso = d.toISOString().slice(0, 10);
    return iso > min ? iso : min;
  };

  /* position 0..1 of a date inside [from, to] */
  TR.pos = function (date, from, to) {
    var a = TR.ms(from), b = TR.ms(to), x = TR.ms(date);
    if (!(b > a)) { return 0; }
    return Math.min(1, Math.max(0, (x - a) / (b - a)));
  };

  /* what a lane looks like inside a window: null when it lies completely before it */
  TR.clip = function (lane, from, to) {
    if (lane.last < from) { return null; }
    var left = TR.pos(lane.first, from, to), right = TR.pos(lane.last, from, to);
    return { left: left, width: Math.max(0, right - left), cut: lane.first < from };
  };

  /* year ticks inside a window */
  TR.ticks = function (from, to) {
    var y0 = +from.slice(0, 4), y1 = +to.slice(0, 4), out = [], span = y1 - y0;
    var step = span > 24 ? 5 : span > 12 ? 2 : 1;
    for (var y = y0 + (from.slice(5) === '01-01' ? 0 : 1); y <= y1; y++) {
      if (y % step === 0 || span <= 12) { out.push({ year: y, at: TR.pos(y + '-01-01', from, to) }); }
    }
    if (span < 2) { out = []; for (var m = 0; m <= 12; m++) { var d = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1 + m, 1)), iso = d.toISOString().slice(0, 10); if (iso > from && iso <= to) { out.push({ year: iso.slice(0, 7), at: TR.pos(iso, from, to), month: true }); } } }
    return out;
  };

  /* documents per month inside a window, for the river along the top */
  TR.river = function (lanes, from, to) {
    var a = from.slice(0, 7), b = to.slice(0, 7), bins = {}, order = [];
    var y = +a.slice(0, 4), m = +a.slice(5, 7);
    while ((y + '-' + (m < 10 ? '0' : '') + m) <= b) { var k = y + '-' + (m < 10 ? '0' : '') + m; bins[k] = 0; order.push(k); m++; if (m > 12) { m = 1; y++; } }
    lanes.forEach(function (l) { l.dates.forEach(function (d) { var k = d.slice(0, 7); if (bins[k] != null) { bins[k]++; } }); });
    return order.map(function (k) { return { ym: k, n: bins[k] }; });
  };

  /* smooth area path for the river: points 0..1 on x, counts on y; returns { line, area } in a w x h box */
  TR.riverPath = function (series, w, h) {
    if (!series.length) { return { line: '', area: '' }; }
    var max = Math.max.apply(null, series.map(function (s) { return s.n; }).concat([1])), n = series.length;
    var P = series.map(function (s, i) { return [n === 1 ? w / 2 : i / (n - 1) * w, h - (s.n / max) * (h - 6) - 2]; });
    var d = 'M' + P[0][0].toFixed(1) + ',' + P[0][1].toFixed(1);
    for (var i = 1; i < P.length; i++) { var cx = (P[i - 1][0] + P[i][0]) / 2; d += ' C' + cx.toFixed(1) + ',' + P[i - 1][1].toFixed(1) + ' ' + cx.toFixed(1) + ',' + P[i][1].toFixed(1) + ' ' + P[i][0].toFixed(1) + ',' + P[i][1].toFixed(1); }
    return { line: d, area: d + ' L' + P[P.length - 1][0].toFixed(1) + ',' + h + ' L' + P[0][0].toFixed(1) + ',' + h + ' Z', max: max };
  };

  TR.sorters = {
    start: function (a, b) { return a.first < b.first ? -1 : a.first > b.first ? 1 : b.count - a.count; },
    docs: function (a, b) { return b.count - a.count || (a.first < b.first ? -1 : 1); },
    span: function (a, b) { return b.span - a.span || b.count - a.count; }
  };

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = TR; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var locale = function () { return PF.lang === 'de' ? 'de-DE' : (PF.lang === 'it' ? 'it-IT' : 'en-GB'); };
  var fmtMonth = function (iso) { return new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(TR.ms(iso))); };
  var dur = function (days) { var d = TR.duration(days); return t(d.k, d.p); };
  var docsText = function (n) { return n === 1 ? t('tr_doc1') : t('tr_docs', { n: n }); };
  var colorOf = function (type) { return PF.typeColor ? PF.typeColor(type) : '#94a3b8'; };
  var reduced = function () { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var LIMIT = 24;

  PF.views.trail = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-tr' });
    host.appendChild(box);
    box.appendChild(c.section(t('tr_title'), t('tr_sub')));
    var body = h('div', { class: 'pf-tr-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    PF.api('GET', '/api/index').then(function (r) {
      var today = (c.today && c.today()) || new Date().toISOString().slice(0, 10);
      draw(body, TR.build(r.docs || [], today), { years: 0, filter: 'all', sort: 'start', all: false });
    }).catch(c.fail);
  };

  function kpi(value, label, cls, big) {
    var el = h('div', { class: 'pf-tr-k ' + (cls || '') }, h('b', { class: 'pf-tr-kn' }, value == null ? '' : String(value)), h('span', { text: label }));
    if (typeof value === 'number' && PF.countUp) { PF.countUp(el.firstChild, value); }
    if (big) { el.firstChild.textContent = big; }
    return el;
  }

  function draw(body, B, st) {
    body.innerHTML = '';
    if (!B.lanes.length) {
      body.appendChild(h('section', { class: 'pf-card pf-empty' }, h('h3', { text: t('tr_empty') }), h('p', { class: 'pf-muted', text: t('tr_empty_text') })));
      return;
    }
    var from = TR.windowStart(B.min, B.max, st.years), to = B.max, stt = B.stats;

    /* the four key figures */
    var lg = stt.longest;
    body.appendChild(h('div', { class: 'pf-tr-kpis' },
      kpi(stt.senders, t('tr_k_senders')), kpi(stt.active, t('tr_k_active'), 'on'), kpi(stt.ended, t('tr_k_ended'), 'off'),
      kpi(null, lg ? t('tr_k_longest') + ': ' + lg.name : t('tr_k_longest'), 'long', lg ? dur(lg.span) : '-')));

    /* controls */
    var ctr = h('div', { class: 'pf-tr-ctr' });
    var group = function (label, items, key) {
      var g = h('div', { class: 'pf-tr-grp', role: 'group', 'aria-label': label }, h('span', { class: 'pf-tr-gl', text: label }));
      items.forEach(function (it) {
        g.appendChild(h('button', { type: 'button', class: 'pf-chip' + (st[key] === it[0] ? ' on' : ''), 'aria-pressed': st[key] === it[0] ? 'true' : 'false', text: it[1], onclick: function () { st[key] = it[0]; st.all = false; st.fresh = false; draw(body, B, st); } }));
      });
      ctr.appendChild(g);
    };
    group(t('tr_window'), [[0, t('tr_w_all')], [10, t('tr_w_10')], [5, t('tr_w_5')], [2, t('tr_w_2')], [1, t('tr_w_1')]], 'years');
    group('', [['all', t('tr_all')], ['active', t('tr_active')], ['ended', t('tr_ended')]], 'filter');
    group(t('tr_sort'), [['start', t('tr_s_start')], ['docs', t('tr_s_docs')], ['span', t('tr_s_span')]], 'sort');
    body.appendChild(ctr);

    /* the board: ruler + river + one row per sender */
    var lanes = B.lanes.filter(function (l) { return TR.clip(l, from, to) && (st.filter === 'all' || (st.filter === 'active' ? l.active : l.ended)); }).sort(TR.sorters[st.sort]);
    var shown = st.all ? lanes : lanes.slice(0, LIMIT);
    var board = h('section', { class: 'pf-card pf-tr-board' });
    var inspector = h('div', { class: 'pf-tr-insp', 'aria-live': 'polite' }, h('span', { class: 'pf-muted', text: t('tr_inspect') }));
    board.appendChild(inspector);

    var rows = h('div', { class: 'pf-tr-rows' });
    var grid = h('div', { class: 'pf-tr-grid', 'aria-hidden': 'true' });
    TR.ticks(from, to).forEach(function (tk) { grid.appendChild(h('i', { style: { left: (tk.at * 100) + '%' } }, h('em', { text: tk.month ? fmtMonth(tk.year + '-01').replace(/\s?\d{4}$/, '') : String(tk.year) }))); });
    grid.appendChild(h('i', { class: 'today', style: { left: '100%' } }, h('em', { text: t('tr_today') })));

    /* the river of paper */
    var series = TR.river(B.lanes, from, to), rp = TR.riverPath(series, 1000, 64);
    var river = PF.svg('svg', { viewBox: '0 0 1000 64', preserveAspectRatio: 'none', class: 'pf-tr-river', role: 'img', 'aria-label': t('tr_river') });
    var defs = PF.svg('defs'), gr = PF.svg('linearGradient', { id: 'pf-tr-rg', x1: 0, y1: 0, x2: 0, y2: 1 });
    gr.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '.55' })); gr.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '.02' }));
    defs.appendChild(gr); river.appendChild(defs);
    river.appendChild(PF.svg('path', { d: rp.area, fill: 'url(#pf-tr-rg)' }));
    river.appendChild(PF.svg('path', { d: rp.line, fill: 'none', stroke: 'var(--pf-accent)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', class: 'pf-tr-riverline' }));
    var riverRow = h('div', { class: 'pf-tr-row pf-tr-riverrow' }, h('div', { class: 'pf-tr-lab' }, h('span', { class: 'pf-muted', text: t('tr_river') })), h('div', { class: 'pf-tr-track' }, river));
    rows.appendChild(riverRow);

    shown.forEach(function (l, i) {
      var cl = TR.clip(l, from, to), col = colorOf(l.main);
      var track = h('div', { class: 'pf-tr-track' });
      var bar = h('i', { class: 'pf-tr-bar' + (l.active ? ' act' : '') + (cl.cut ? ' cut' : ''), style: { left: (cl.left * 100) + '%', width: 'max(10px,' + (cl.width * 100) + '%)', background: 'linear-gradient(90deg,' + col + ',color-mix(in srgb,' + col + ' 55%,transparent))', color: col, animationDelay: Math.min(i * 30, 600) + 'ms' } });
      track.appendChild(bar);
      var step = l.dates.length > 300 ? Math.ceil(l.dates.length / 300) : 1;
      l.dates.forEach(function (d, k) {
        if (k % step || d < from) { return; }
        track.appendChild(h('b', { class: 'pf-tr-dot', style: { left: (TR.pos(d, from, to) * 100) + '%', background: col } }));
      });
      if (l.active) { track.appendChild(h('b', { class: 'pf-tr-pulse', style: { left: (cl.left + cl.width) * 100 + '%', color: col } })); }
      var row = h('a', { class: 'pf-tr-row' + (l.active ? ' act' : ' end'), href: '#c/' + encodeURIComponent(l.name), 'aria-label': l.name + ', ' + docsText(l.count) },
        h('div', { class: 'pf-tr-lab' }, h('span', { class: 'pf-tr-name', text: l.name }), h('span', { class: 'pf-tr-cnt', text: String(l.count) })), track);
      var show = function () {
        inspector.innerHTML = '';
        inspector.appendChild(h('div', { class: 'pf-tr-ih' }, h('span', { class: 'pf-tr-sw', style: { background: col } }), h('b', { text: l.name }), h('span', { class: 'pf-tr-tag ' + (l.active ? 'on' : 'off'), text: l.active ? t('tr_active') : t('tr_ended') })));
        var parts = [t('tr_from_to', { a: fmtMonth(l.first), b: fmtMonth(l.last) }) + ' (' + t('tr_lasting', { d: dur(l.span) }) + ')', docsText(l.count)];
        if (l.total > 0) { parts.push(t('tr_total', { v: PF.money(l.total, l.cur) })); }
        inspector.appendChild(h('div', { class: 'pf-tr-id', text: parts.join(' · ') }));
        inspector.appendChild(h('div', { class: 'pf-muted pf-tr-is', text: (l.active ? t('tr_active_state', { d: fmtMonth(l.last) }) : t('tr_ended_state', { d: fmtMonth(l.last) })) + (cl.cut ? ' · ' + t('tr_before') : '') }));
      };
      row.addEventListener('pointerenter', show); row.addEventListener('focus', show);
      rows.appendChild(row);
    });
    rows.appendChild(grid);
    board.appendChild(rows);
    if (lanes.length > LIMIT) {
      board.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-tr-more', text: st.all ? t('tr_show_less') : t('tr_show_all', { n: lanes.length }), onclick: function () { st.all = !st.all; draw(body, B, st); } }));
    }
    body.appendChild(board);

    /* what changed: new this year, went quiet */
    var year = B.max.slice(0, 4);
    var chips = function (list, cls, dateKey) {
      var w = h('div', { class: 'pf-tr-chips' });
      list.slice(0, 10).forEach(function (l) { w.appendChild(h('a', { class: 'pf-tr-chip ' + cls, href: '#c/' + encodeURIComponent(l.name) }, h('i', { style: { background: colorOf(l.main) } }), l.name, h('em', { text: fmtMonth(l[dateKey]) }))); });
      return w;
    };
    body.appendChild(h('div', { class: 'pf-tr-moments' },
      h('section', { class: 'pf-card' }, h('h3', { text: t('tr_new_in', { y: year }) }), stt.fresh.length ? chips(stt.fresh, 'new', 'first') : h('p', { class: 'pf-muted', text: t('tr_none_new') })),
      h('section', { class: 'pf-card' }, h('h3', { text: t('tr_gone') }), stt.quiet.length ? chips(stt.quiet, 'gone', 'last') : h('p', { class: 'pf-muted', text: t('tr_none_gone') }))));
    body.appendChild(h('p', { class: 'pf-muted pf-tr-note', text: t('tr_hint') }));
  }
})(typeof window !== 'undefined' ? window : globalThis);
