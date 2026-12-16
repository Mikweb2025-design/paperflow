/* Paperflow - Einnahmen (income): what came in against what went out, month by month, with a piggy bank that fills with what stays.
 * Everything is computed in the browser from the slim document index (no extra server code): income = payslips and every document tagged
 * "income" (Einnahme, entrata ...), spending = bills, receipts, premiums, medical and tax (the same types as the overview and the cash flow).
 * Browser: PF.views.income. Node: require() gives the strings and the pure helpers (tests/frontend/income.test.js). */
(function (root) {
  'use strict';
  var IE = {};

  IE.OUT = ['invoice', 'receipt', 'insurance', 'medical', 'tax'];
  IE.TAGS = ['income', 'einnahme', 'einnahmen', 'entrata', 'entrate', 'revenue'];
  var PALETTE = { invoice: '#3b82f6', receipt: '#14b8a6', insurance: '#0ea5e9', tax: '#ef4444', medical: '#ec4899', payslip: '#10b981', other: '#94a3b8' };
  var palOf = function (k) { var P = root.PF; return PALETTE[k] || (P && P.custom && P.custom[k] ? P.custom[k].color : PALETTE.other); };

  IE.STRINGS = {
    en: {
      sub_income: 'Income', nvd_income: 'Income against spending, with a piggy bank', ie_title: 'Income & spending',
      ie_sub: 'What came in, what went out and what stayed in the piggy bank. Click a month to see what is behind it.',
      ie_range: 'Period', ie_r6: '6 months', ie_r12: '12 months', ie_r24: '24 months', ie_rall: 'All',
      ie_saved: 'Saved', ie_over: 'Overspent', ie_income: 'Income', ie_spent: 'Spent', ie_rate: 'Savings rate', ie_rate_sub: 'of your income stays', ie_rate_none: 'no income yet',
      ie_pace: 'At this pace: {v} in 12 months', ie_pace_neg: 'At this pace: {v} less in 12 months', ie_jar: 'Piggy bank: {p} of the income is saved',
      ie_chart: 'Income and spending per month, {saved} left over in total', ie_s_in: 'Income', ie_s_out: 'Spending', ie_s_cum: 'Saved in total', ie_net: 'Left over', ie_rate_tip: 'Savings rate',
      ie_whole: 'Whole period', ie_clear: 'Show whole period', ie_src: 'Where it comes from', ie_cat: 'Where it goes', ie_send: 'Biggest senders',
      ie_docs: '{n} documents', ie_doc1: '1 document', ie_best: 'Best month', ie_worst: 'Toughest month', ie_red: '{n} months in the red', ie_red1: '1 month in the red', ie_red0: 'No month in the red',
      ie_prev: '{p} vs. the period before', ie_hint: 'Payslips count as income automatically. Give any other document the tag “income” (or “Einnahme”, “entrata”) and it counts too.',
      ie_noinc: 'No income yet. Payslips count automatically; tag other documents “income” to include them.', ie_empty: 'Nothing to compare yet',
      ie_empty_sub: 'As soon as filed documents carry amounts, income and spending appear here.', ie_other: 'Others ({n})', ie_unknown: 'Unknown sender', ie_month_docs: 'Documents in {m}', ie_none: 'Nothing here', ie_avg: '{v} per month', ie_noout: 'No spending documents in this period yet, so the savings rate says little.'
    },
    de: {
      sub_income: 'Einnahmen', nvd_income: 'Einnahmen gegen Ausgaben, mit Sparschwein', ie_title: 'Einnahmen & Ausgaben',
      ie_sub: 'Was hereinkam, was hinausging und was im Sparschwein blieb. Einen Monat anklicken, um zu sehen, was dahintersteckt.',
      ie_range: 'Zeitraum', ie_r6: '6 Monate', ie_r12: '12 Monate', ie_r24: '24 Monate', ie_rall: 'Alles',
      ie_saved: 'Gespart', ie_over: 'Zu viel ausgegeben', ie_income: 'Einnahmen', ie_spent: 'Ausgegeben', ie_rate: 'Sparquote', ie_rate_sub: 'deiner Einnahmen bleiben', ie_rate_none: 'noch keine Einnahmen',
      ie_pace: 'In diesem Tempo: {v} in 12 Monaten', ie_pace_neg: 'In diesem Tempo: {v} weniger in 12 Monaten', ie_jar: 'Sparschwein: {p} der Einnahmen sind gespart',
      ie_chart: 'Einnahmen und Ausgaben pro Monat, insgesamt {saved} übrig', ie_s_in: 'Einnahmen', ie_s_out: 'Ausgaben', ie_s_cum: 'Insgesamt gespart', ie_net: 'Übrig', ie_rate_tip: 'Sparquote',
      ie_whole: 'Ganzer Zeitraum', ie_clear: 'Ganzen Zeitraum zeigen', ie_src: 'Woher es kommt', ie_cat: 'Wohin es geht', ie_send: 'Größte Absender',
      ie_docs: '{n} Dokumente', ie_doc1: '1 Dokument', ie_best: 'Bester Monat', ie_worst: 'Schwierigster Monat', ie_red: '{n} Monate im Minus', ie_red1: '1 Monat im Minus', ie_red0: 'Kein Monat im Minus',
      ie_prev: '{p} ggü. dem Zeitraum davor', ie_hint: 'Gehaltsabrechnungen zählen automatisch als Einnahme. Gib jedem anderen Dokument das Schlagwort „Einnahme“ (oder „income“, „entrata“), dann zählt es auch.',
      ie_noinc: 'Noch keine Einnahmen. Gehaltsabrechnungen zählen automatisch; andere Dokumente mit „Einnahme“ verschlagworten.', ie_empty: 'Noch nichts zu vergleichen',
      ie_empty_sub: 'Sobald abgelegte Dokumente Beträge haben, erscheinen hier Einnahmen und Ausgaben.', ie_other: 'Weitere ({n})', ie_unknown: 'Unbekannter Absender', ie_month_docs: 'Dokumente im {m}', ie_none: 'Hier ist nichts', ie_avg: '{v} pro Monat', ie_noout: 'In diesem Zeitraum gibt es noch keine Ausgaben-Belege, die Sparquote sagt deshalb wenig.'
    },
    it: {
      sub_income: 'Entrate', nvd_income: 'Entrate contro uscite, con il salvadanaio', ie_title: 'Entrate e uscite',
      ie_sub: 'Cosa è entrato, cosa è uscito e cosa è rimasto nel salvadanaio. Clicca un mese per vedere cosa c\'è dietro.',
      ie_range: 'Periodo', ie_r6: '6 mesi', ie_r12: '12 mesi', ie_r24: '24 mesi', ie_rall: 'Tutto',
      ie_saved: 'Risparmiato', ie_over: 'Speso in più', ie_income: 'Entrate', ie_spent: 'Speso', ie_rate: 'Tasso di risparmio', ie_rate_sub: 'delle entrate resta', ie_rate_none: 'ancora nessuna entrata',
      ie_pace: 'Di questo passo: {v} in 12 mesi', ie_pace_neg: 'Di questo passo: {v} in meno in 12 mesi', ie_jar: 'Salvadanaio: {p} delle entrate è risparmiato',
      ie_chart: 'Entrate e uscite per mese, in totale {saved} rimasti', ie_s_in: 'Entrate', ie_s_out: 'Uscite', ie_s_cum: 'Risparmiato in totale', ie_net: 'Rimasto', ie_rate_tip: 'Tasso di risparmio',
      ie_whole: 'Tutto il periodo', ie_clear: 'Mostra tutto il periodo', ie_src: 'Da dove arriva', ie_cat: 'Dove va', ie_send: 'Mittenti principali',
      ie_docs: '{n} documenti', ie_doc1: '1 documento', ie_best: 'Mese migliore', ie_worst: 'Mese più difficile', ie_red: '{n} mesi in rosso', ie_red1: '1 mese in rosso', ie_red0: 'Nessun mese in rosso',
      ie_prev: '{p} rispetto al periodo prima', ie_hint: 'Le buste paga contano automaticamente come entrata. Dai a qualsiasi altro documento l\'etichetta «entrata» (o «income», «Einnahme») e conterà anche quello.',
      ie_noinc: 'Ancora nessuna entrata. Le buste paga contano da sole; etichetta gli altri documenti «entrata» per includerli.', ie_empty: 'Ancora niente da confrontare',
      ie_empty_sub: 'Appena i documenti archiviati avranno degli importi, qui compariranno entrate e uscite.', ie_other: 'Altri ({n})', ie_unknown: 'Mittente sconosciuto', ie_month_docs: 'Documenti di {m}', ie_none: 'Qui non c\'è niente', ie_avg: '{v} al mese', ie_noout: 'In questo periodo non ci sono ancora documenti di spesa, quindi il tasso di risparmio dice poco.'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(IE.STRINGS).forEach(function (l) { Object.assign(S[l], IE.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the numbers */
  function hasIncomeTag(d) {
    return (d.tags || []).some(function (x) { return IE.TAGS.indexOf(String(x).replace(/^#/, '').trim().toLowerCase()) >= 0; });
  }
  /* 'in' (payslip or tagged as income), 'out' (spending) or null. A tag wins over the type: an invoice you wrote yourself is income. */
  IE.kind = function (d) {
    if (!d || !(d.amount > 0)) { return null; }
    var type = root.PF && root.PF.custom && root.PF.custom[d.type];
    if (hasIncomeTag(d)) { return 'in'; }
    if (type ? type.spending : IE.OUT.indexOf(d.type) >= 0) { return 'out'; }
    return (type && type.baseType || d.type) === 'payslip' ? 'in' : null;
  };
  function monthsBack(nowM, n) {
    var y = +nowM.slice(0, 4), m = +nowM.slice(5, 7), out = [];
    for (var i = 0; i < n; i++) { out.unshift(y + '-' + (m < 10 ? '0' : '') + m); m--; if (m === 0) { m = 12; y--; } }
    return out;
  }
  function monthSpan(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)) + 1; }
  function keyOf(d) { return d.correspondent || ''; }

  /* groups items into the three lists of the detail panel. -> {inSources, outTypes, outSenders}, each [{key,label,value,count,other?,n?}] */
  IE.breakdown = function (items, top) {
    top = Math.max(1, top || 6);
    var src = {}, typ = {}, snd = {};
    (items || []).forEach(function (d) {
      if (d.kind === 'in') {
        var a = src[keyOf(d)] || (src[keyOf(d)] = { key: keyOf(d), label: keyOf(d), value: 0, count: 0 });
        a.value += d.amount; a.count++;
      } else {
        var b = typ[d.type] || (typ[d.type] = { key: d.type, label: d.type, value: 0, count: 0 });
        b.value += d.amount; b.count++;
        var c = snd[keyOf(d)] || (snd[keyOf(d)] = { key: keyOf(d), label: keyOf(d), value: 0, count: 0 });
        c.value += d.amount; c.count++;
      }
    });
    var sort = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (x, y) { return y.value - x.value || (x.key < y.key ? -1 : 1); }); };
    var cut = function (list) {
      if (list.length <= top + 1) { return list; }
      var keep = list.slice(0, top), rest = list.slice(top);
      keep.push({ key: null, label: '', value: rest.reduce(function (s, x) { return s + x.value; }, 0), count: rest.reduce(function (s, x) { return s + x.count; }, 0), other: true, n: rest.length });
      return keep;
    };
    return { inSources: cut(sort(src)), outTypes: sort(typ), outSenders: cut(sort(snd)) };
  };

  /* docs = the slim index [{id,name,type,correspondent,date,amount (cents),currency,tags}]. o = {months: 6|12|24|0 (all), today: 'YYYY-MM-DD'}
   * -> {empty, currency, months:[{ym,in,out,net,cum,inN,outN,items}], totals, rate, hasIncome, best, worst, deficit, pace, prev, + the breakdown lists} */
  IE.build = function (docs, o) {
    o = o || {};
    var today = o.today || new Date().toISOString().slice(0, 10), nowM = today.slice(0, 7);
    var rows = [];
    (docs || []).forEach(function (d) {
      var kind = IE.kind(d);
      if (kind && /^\d{4}-\d{2}/.test(d.date || '') && d.date.slice(0, 7) <= nowM) { rows.push({ id: d.id, name: d.name, type: d.type, correspondent: d.correspondent || '', date: d.date, amount: d.amount, currency: d.currency || 'EUR', kind: kind }); }
    });
    var by = {};
    rows.forEach(function (d) { by[d.currency] = (by[d.currency] || 0) + d.amount; });
    var cur = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0] || 'EUR';
    rows = rows.filter(function (d) { return d.currency === cur; });
    var out = { empty: true, currency: cur, months: [], totals: { in: 0, out: 0, net: 0, count: 0, nMonths: 0, avgIn: 0, avgOut: 0, avgNet: 0 }, rate: null, hasIncome: false, best: null, worst: null, deficit: 0, pace: null, prev: null,
      inSources: [], outTypes: [], outSenders: [] };
    if (!rows.length) { return out; }
    var n = +o.months;
    if (!(n > 0)) {
      var first = rows.reduce(function (a, d) { return d.date.slice(0, 7) < a ? d.date.slice(0, 7) : a; }, nowM);
      n = Math.min(60, monthSpan(first, nowM));
    }
    var nominal = monthsBack(nowM, n), idx = {};
    var list = nominal.map(function (ym, i) { idx[ym] = i; return { ym: ym, in: 0, out: 0, net: 0, cum: 0, inN: 0, outN: 0, items: [] }; });
    rows.forEach(function (d) {
      var i = idx[d.date.slice(0, 7)];
      if (i == null) { return; }
      var m = list[i];
      if (d.kind === 'in') { m.in += d.amount; m.inN++; } else { m.out += d.amount; m.outN++; }
      m.items.push(d);
    });
    var start = 0;
    while (start < list.length && !list[start].items.length) { start++; }
    if (start >= list.length) { return out; }
    var months = list.slice(start), run = 0, all = [];
    months.forEach(function (m) { m.net = m.in - m.out; run += m.net; m.cum = run; all = all.concat(m.items); });
    var t = out.totals;
    months.forEach(function (m) { t.in += m.in; t.out += m.out; t.count += m.items.length; });
    t.net = t.in - t.out; t.nMonths = months.length;
    t.avgIn = Math.round(t.in / months.length); t.avgOut = Math.round(t.out / months.length); t.avgNet = Math.round(t.net / months.length);
    out.empty = false; out.months = months; out.hasIncome = t.in > 0;
    out.rate = t.in > 0 ? t.net / t.in : null;
    out.deficit = months.filter(function (m) { return m.net < 0; }).length;
    if (months.length >= 2) {
      var sorted = months.slice().sort(function (a, b) { return b.net - a.net; });
      out.best = { ym: sorted[0].ym, net: sorted[0].net }; out.worst = { ym: sorted[sorted.length - 1].ym, net: sorted[sorted.length - 1].net };
    }
    if (months.length >= 3) {
      var last = months.slice(-3), avg = Math.round(last.reduce(function (a, m) { return a + m.net; }, 0) / 3);
      out.pace = { perMonth: avg, year: avg * 12 };
    }
    if (+o.months > 0) {
      var prevList = monthsBack(monthsBack(nominal[0], 2)[0], n), pidx = {}, pin = 0, pout = 0, pany = false;
      prevList.forEach(function (ym) { pidx[ym] = 1; });
      rows.forEach(function (d) { if (pidx[d.date.slice(0, 7)]) { pany = true; if (d.kind === 'in') { pin += d.amount; } else { pout += d.amount; } } });
      if (pany) { out.prev = { in: pin, out: pout }; }
    }
    var bd = IE.breakdown(all, 6);
    out.inSources = bd.inSources; out.outTypes = bd.outTypes; out.outSenders = bd.outSenders;
    return out;
  };

  /* +12 % / -3 % against the period before, or null */
  IE.delta = function (now, before) { return before ? Math.round((now - before) / before * 100) : null; };

  /* how full the piggy bank is: the savings rate, kept between empty and full */
  IE.fill = function (rate) { return rate == null || !(rate > 0) ? 0 : Math.min(1, rate); };

  /* "Stadtwerke Nordhafen GmbH" fits in n characters: cut at a word edge when possible */
  IE.clip = function (s, n) { s = String(s || ''); if (s.length <= n) { return s; } var c = s.slice(0, n - 1), sp = c.lastIndexOf(' '); return (sp > n * 0.55 ? c.slice(0, sp) : c).replace(/[\s,.-]+$/, '') + '…'; };

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = IE; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var SYMBOL = { EUR: '€', USD: '$', GBP: '£', CHF: 'Fr', JPY: '¥' };

  PF.views.income = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-ie' });
    host.appendChild(box);
    box.appendChild(c.section(t('ie_title'), t('ie_sub')));
    var body = h('div', { class: 'pf-ie-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    PF.api('GET', '/api/index').then(function (r) { draw(body, c, r.docs || [], { months: 12, sel: null, vis: { in: true, out: true, cum: true }, fresh: true }); }).catch(c.fail);
  };

  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function countUp(el, to, cur) {
    if (reduced() || !root.requestAnimationFrame) { el.textContent = PF.money(to, cur); return; }
    var t0 = null;
    (function step(ts) {
      if (t0 == null) { t0 = ts; }
      var p = Math.min(1, (ts - t0) / 900), e = 1 - Math.pow(1 - p, 3);
      el.textContent = PF.money(Math.round(to * e), cur);
      if (p < 1 && el.isConnected) { root.requestAnimationFrame(step); }
    })(root.performance ? root.performance.now() : 0);
  }
  var pct = function (r) { return Math.round(r * 100) + ' %'; };
  var signed = function (v, cur) { return (v > 0 ? '+' : '') + PF.money(v, cur); };
  var docsText = function (n) { return n === 1 ? t('ie_doc1') : t('ie_docs', { n: n }); };
  var monthName = function (ym) { return PF.date(ym + '-01', 'month'); };

  /* the piggy bank: its belly fills up to the savings rate, a coin drops in */
  function piggy(m, cur) {
    var fill = IE.fill(m.rate), neg = m.totals.net < 0 || !m.hasIncome;
    var s = PF.svg('svg', { viewBox: '0 0 230 176', class: 'pf-svg pf-ie-pig' + (neg ? ' neg' : ''), role: 'img', 'aria-label': t('ie_jar', { p: pct(fill) }) });
    var defs = PF.svg('defs');
    var cp = PF.svg('clipPath', { id: 'pf-ie-belly' }); cp.appendChild(PF.svg('ellipse', { cx: 112, cy: 98, rx: 80, ry: 54 })); defs.appendChild(cp);
    var gb = PF.svg('linearGradient', { id: 'pf-ie-skin', x1: 0, y1: 0, x2: 0, y2: 1 });
    gb.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': '#ffb3d1' })); gb.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': '#f472b6' })); defs.appendChild(gb);
    var gl = PF.svg('linearGradient', { id: 'pf-ie-lvl', x1: 0, y1: 0, x2: 0, y2: 1 });
    gl.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': '#34d399' })); gl.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': '#059669' })); defs.appendChild(gl);
    s.appendChild(defs);
    s.appendChild(PF.svg('ellipse', { cx: 112, cy: 162, rx: 66, ry: 7, class: 'pf-ie-shadow' }));
    [62, 130].forEach(function (x) { s.appendChild(PF.svg('rect', { x: x, y: 132, width: 22, height: 26, rx: 9, fill: '#ec6aa5' })); });
    s.appendChild(PF.svg('path', { d: 'M34 90 C 18 84, 14 66, 26 62 C 36 58, 40 70, 30 72', fill: 'none', stroke: '#ec6aa5', 'stroke-width': 5, 'stroke-linecap': 'round' }));
    s.appendChild(PF.svg('ellipse', { cx: 112, cy: 98, rx: 80, ry: 54, fill: 'url(#pf-ie-skin)' }));
    var g = PF.svg('g', { 'clip-path': 'url(#pf-ie-belly)' });
    var lvl = PF.svg('g', { class: 'pf-ie-level' });
    lvl.appendChild(PF.svg('rect', { x: 20, y: 44, width: 190, height: 112, fill: 'url(#pf-ie-lvl)', opacity: '.78' }));
    lvl.appendChild(PF.svg('path', { d: 'M20 44 q 12 -7 24 0 t 24 0 t 24 0 t 24 0 t 24 0 t 24 0 t 24 0 t 24 0 v 8 h -192 z', class: 'pf-ie-wave', fill: '#6ee7b7', opacity: '.9' }));
    g.appendChild(lvl); s.appendChild(g);
    s.appendChild(PF.svg('ellipse', { cx: 112, cy: 98, rx: 80, ry: 54, fill: 'none', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2 }));
    s.appendChild(PF.svg('path', { d: 'M150 52 L176 42 L170 74 Z', fill: '#ec6aa5' }));
    s.appendChild(PF.svg('rect', { x: 184, y: 84, width: 28, height: 28, rx: 11, fill: '#ec6aa5' }));
    s.appendChild(PF.svg('circle', { cx: 193, cy: 98, r: 2.6, fill: '#7a1d4a' })); s.appendChild(PF.svg('circle', { cx: 204, cy: 98, r: 2.6, fill: '#7a1d4a' }));
    s.appendChild(PF.svg('circle', { cx: 168, cy: 84, r: 4.4, fill: '#3b0d27' })); s.appendChild(PF.svg('circle', { cx: 169.4, cy: 82.6, r: 1.4, fill: '#fff' }));
    s.appendChild(PF.svg('rect', { x: 88, y: 46, width: 46, height: 7, rx: 3.5, fill: '#3b0d27' }));
    var coin = PF.svg('g', { class: 'pf-ie-coin' });
    coin.appendChild(PF.svg('circle', { cx: 111, cy: 0, r: 14, fill: '#fbbf24', stroke: '#d97706', 'stroke-width': 2.5 }));
    var sym = PF.svg('text', { x: 111, y: 5.5, 'text-anchor': 'middle', class: 'pf-ie-sym' }); sym.textContent = SYMBOL[cur] || String(cur).slice(0, 1); coin.appendChild(sym);
    s.appendChild(coin);
    // the belly fills after the first paint so that it rises
    var rise = function () { lvl.style.transform = 'translateY(' + Math.round((1 - fill) * 112) + 'px)'; };
    lvl.style.transform = 'translateY(112px)';
    if (reduced() || !root.requestAnimationFrame) { rise(); } else { root.requestAnimationFrame(function () { root.requestAnimationFrame(rise); }); }
    return s;
  }

  function draw(body, c, docs, st) {
    var today = String(c.today ? c.today() : '') || undefined;
    var m = IE.build(docs, { months: st.months, today: today }), cur = m.currency;
    body.innerHTML = '';
    if (m.empty && !docs.some(function (d) { return IE.kind(d); })) {
      body.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt ? c.emptyArt() : null, h('h3', { text: t('ie_empty') }), h('p', { class: 'pf-muted', text: t('ie_empty_sub') }), h('p', { class: 'pf-muted', text: t('ie_hint') })));
      return;
    }
    var again = function (patch) { Object.assign(st, patch); draw(body, c, docs, st); };
    // period chips
    body.appendChild(h('div', { class: 'pf-ie-ranges', role: 'group', 'aria-label': t('ie_range') }, [[6, 'ie_r6'], [12, 'ie_r12'], [24, 'ie_r24'], [0, 'ie_rall']].map(function (r) {
      return h('button', { type: 'button', class: 'pf-chip' + (r[0] === st.months ? ' on' : ''), 'aria-pressed': r[0] === st.months ? 'true' : 'false', onclick: function () { again({ months: r[0], sel: null, fresh: true }); }, text: t(r[1]) });
    })));
    if (m.empty) { body.appendChild(h('div', { class: 'pf-empty' }, h('h3', { text: t('ie_empty') }), h('p', { class: 'pf-muted', text: t('ie_empty_sub') }))); return; }
    if (st.sel && !m.months.some(function (x) { return x.ym === st.sel; })) { st.sel = null; }

    // hero: the piggy bank and the numbers
    var tot = m.totals, neg = tot.net < 0;
    var big = h('b', { class: 'pf-ie-big ' + (neg ? 'neg' : 'pos'), text: PF.money(0, cur) });
    var dIn = st.months ? IE.delta(tot.in, m.prev && m.prev.in) : null, dOut = st.months ? IE.delta(tot.out, m.prev && m.prev.out) : null;
    var stat = function (cls, label, value, sub, d, goodWhenUp) {
      return h('div', { class: 'pf-ie-stat ' + cls }, h('small', { text: label }), h('b', { text: value }),
        d != null ? h('span', { class: 'pf-ie-delta ' + ((d > 0) === goodWhenUp ? 'good' : 'bad'), text: t('ie_prev', { p: (d > 0 ? '+' : '') + d + ' %' }) }) : (sub ? h('span', { text: sub }) : null));
    };
    body.appendChild(h('div', { class: 'pf-ie-hero' },
      h('div', { class: 'pf-ie-pigwrap' }, piggy(m, cur)),
      h('div', { class: 'pf-ie-heroside' },
        h('small', { class: 'pf-ie-cap', text: neg ? t('ie_over') : t('ie_saved') }), big,
        m.pace ? h('span', { class: 'pf-ie-pace ' + (m.pace.year < 0 ? 'neg' : 'pos'), text: t(m.pace.year < 0 ? 'ie_pace_neg' : 'ie_pace', { v: PF.money(Math.abs(m.pace.year), cur) }) }) : null,
        h('div', { class: 'pf-ie-stats' },
          stat('in', t('ie_income'), PF.money(tot.in, cur), t('ie_avg', { v: PF.money(tot.avgIn, cur) }), dIn, true),
          stat('out', t('ie_spent'), PF.money(tot.out, cur), t('ie_avg', { v: PF.money(tot.avgOut, cur) }), dOut, false),
          stat('rate', t('ie_rate'), m.rate == null ? '–' : pct(m.rate), m.rate == null ? t('ie_rate_none') : t('ie_rate_sub'), null, true)))));
    countUp(big, Math.abs(tot.net), cur);
    if (!m.hasIncome) { body.appendChild(h('div', { class: 'pf-note warn pf-ie-note', text: t('ie_noinc') })); }
    else if (!(tot.out > 0)) { body.appendChild(h('div', { class: 'pf-note warn pf-ie-note', text: t('ie_noout') })); }

    // series switches
    var legend = h('div', { class: 'pf-ie-legend', role: 'group' }, [['in', 'ie_s_in'], ['out', 'ie_s_out'], ['cum', 'ie_s_cum']].map(function (s) {
      return h('button', { type: 'button', class: 'pf-ie-sw ' + s[0] + (st.vis[s[0]] ? ' on' : ''), 'aria-pressed': st.vis[s[0]] ? 'true' : 'false',
        onclick: function () { st.vis[s[0]] = !st.vis[s[0]]; st.fresh = false; draw(body, c, docs, st); } }, h('i'), t(s[1]));
    }));
    var chartBox = h('div', { class: 'pf-ie-chart' }, legend);
    body.appendChild(chartBox);
    chart(chartBox, m, st, function (ym) { st.sel = st.sel === ym ? null : ym; st.fresh = false; drawDetail(); markSel(); });

    // insight chips
    var chips = h('div', { class: 'pf-ie-chips' });
    if (m.best) { chips.appendChild(h('div', { class: 'pf-ie-chip good' }, h('small', { text: t('ie_best') }), h('b', { text: monthName(m.best.ym) }), h('span', { text: signed(m.best.net, cur) }))); }
    if (m.worst) { chips.appendChild(h('div', { class: 'pf-ie-chip ' + (m.worst.net < 0 ? 'bad' : '') }, h('small', { text: t('ie_worst') }), h('b', { text: monthName(m.worst.ym) }), h('span', { text: signed(m.worst.net, cur) }))); }
    chips.appendChild(h('div', { class: 'pf-ie-chip ' + (m.deficit ? 'bad' : 'good') }, h('b', { text: m.deficit === 0 ? t('ie_red0') : (m.deficit === 1 ? t('ie_red1') : t('ie_red', { n: m.deficit })) })));
    body.appendChild(chips);

    // the detail panel: the whole period or the clicked month
    var detail = h('div', { class: 'pf-ie-detail' });
    body.appendChild(detail);
    body.appendChild(h('p', { class: 'pf-muted pf-ie-hint', text: t('ie_hint') }));
    function markSel() { chartBox.querySelectorAll('.pf-ie-col').forEach(function (g) { var on = g.getAttribute('data-ym') === st.sel; g.classList.toggle('sel', on); g.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    function drawDetail() {
      detail.innerHTML = '';
      var mm = st.sel ? m.months.filter(function (x) { return x.ym === st.sel; })[0] : null;
      var bd = mm ? IE.breakdown(mm.items, 6) : { inSources: m.inSources, outTypes: m.outTypes, outSenders: m.outSenders };
      detail.appendChild(h('div', { class: 'pf-ie-dhead' }, h('h3', { text: mm ? monthName(mm.ym) : t('ie_whole') }),
        mm ? h('span', { class: 'pf-ie-dnet ' + (mm.net < 0 ? 'bad' : 'good'), text: t('ie_net') + ': ' + signed(mm.net, cur) }) : null,
        mm ? h('button', { type: 'button', class: 'pf-btn', onclick: function () { st.sel = null; drawDetail(); markSel(); }, text: t('ie_clear') }) : null));
      var name = function (x) { return x.other ? t('ie_other', { n: x.n }) : (x.label || t('ie_unknown')); };
      var list = function (title, items, color, open) {
        var max = items.reduce(function (a, x) { return Math.max(a, x.value); }, 1);
        var col = h('div', { class: 'pf-ie-list' }, h('h4', { text: title }));
        if (!items.length) { col.appendChild(h('p', { class: 'pf-muted', text: t('ie_none') })); }
        items.forEach(function (x, i) {
          var go = !x.other && open ? function () { open(x); } : null;
          var row = h('button', { type: 'button', class: 'pf-ie-row' + (go ? ' go' : ''), disabled: go ? null : 'disabled', title: docsText(x.count), onclick: go },
            h('span', { class: 'pf-ie-rn', text: IE.clip(name(x), 26) }), h('span', { class: 'pf-ie-rv', text: PF.money(x.value, cur) }),
            h('span', { class: 'pf-ie-bar' }, h('i', { style: 'width:' + Math.max(3, Math.round(x.value / max * 100)) + '%;background:' + color(x) + ';animation-delay:' + (i * 50) + 'ms' })));
          col.appendChild(row);
        });
        return col;
      };
      detail.appendChild(h('div', { class: 'pf-ie-lists' },
        list(t('ie_src'), bd.inSources, function () { return PALETTE.payslip; }, function (x) { if (x.key) { c.go('c/' + encodeURIComponent(x.key)); } }),
        list(t('ie_cat'), bd.outTypes.map(function (x) { return Object.assign({}, x, { label: PF.typeLabel(x.key, true) }); }), function (x) { return palOf(x.key); },
          function (x) { c.S.filters = { type: x.key }; c.go('archive'); }),
        list(t('ie_send'), bd.outSenders, function () { return '#f43f5e'; }, function (x) { if (x.key) { c.go('c/' + encodeURIComponent(x.key)); } })));
      if (mm) {
        var items = mm.items.slice().sort(function (a, b) { return b.amount - a.amount; }).slice(0, 14);
        detail.appendChild(h('div', { class: 'pf-ie-docs' }, h('h4', { text: t('ie_month_docs', { m: monthName(mm.ym) }) + ' · ' + docsText(mm.items.length) }), items.map(function (d) {
          return h('button', { type: 'button', class: 'pf-ie-doc ' + d.kind, onclick: function () { c.openDoc(d.id); } },
            h('span', { class: 'pf-ie-dd', text: PF.date(d.date, 'short') }), h('span', { class: 'pf-ie-dn', text: IE.clip(d.correspondent || d.name || '', 34) }),
            h('span', { class: 'pf-ie-dt', text: PF.typeLabel(d.type) }), h('b', { class: 'pf-ie-da', text: (d.kind === 'in' ? '+' : '−') + PF.money(d.amount, cur) }));
        })));
      }
    }
    drawDetail(); markSel();
  }

  /* months as pairs of bars (income up, spending next to it) plus the saved-in-total line on its own scale */
  function chart(host, m, st, pick) {
    var cur = m.currency, n = m.months.length, W = 760, H = 310, L = 58, R = 66, T = 16, B = 34, plotH = H - T - B;
    var maxBar = 1;
    m.months.forEach(function (x) { if (st.vis.in) { maxBar = Math.max(maxBar, x.in); } if (st.vis.out) { maxBar = Math.max(maxBar, x.out); } });
    var top = PF.charts.niceMax(maxBar), y = function (v) { return T + plotH * (1 - v / top); };
    var cums = m.months.map(function (x) { return x.cum; }), lo = Math.min.apply(null, cums.concat([0])), hi = Math.max.apply(null, cums.concat([0]));
    var rTop = hi > 0 ? PF.charts.niceMax(hi) : 0, rBot = lo < 0 ? -PF.charts.niceMax(-lo) : 0;
    if (rTop === rBot) { rTop = 1; }
    var yr = function (v) { return T + plotH * (rTop - v) / (rTop - rBot); };
    var s = PF.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg pf-ie-svg' + (st.fresh ? ' fresh' : ''), role: 'img', 'aria-label': t('ie_chart', { saved: PF.money(m.totals.net, cur) }) });
    [0, 0.5, 1].forEach(function (f) {
      var v = top * f;
      s.appendChild(PF.svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: f === 0 ? 'pf-zero' : 'pf-grid' }));
      var lab = PF.svg('text', { x: L - 8, y: y(v) + 4, class: 'pf-axis', 'text-anchor': 'end' }); lab.textContent = PF.moneyShort(v, cur); s.appendChild(lab);
    });
    if (st.vis.cum) {
      [rTop, 0, rBot].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
        var lab = PF.svg('text', { x: W - R + 8, y: yr(v) + 4, class: 'pf-axis pf-ie-axr', 'text-anchor': 'start' }); lab.textContent = PF.moneyShort(v, cur); s.appendChild(lab);
      });
      if (rBot < 0) { s.appendChild(PF.svg('line', { x1: L, x2: W - R, y1: yr(0), y2: yr(0), class: 'pf-ie-zero2' })); }
    }
    var bw = (W - L - R) / n, bar = Math.max(3, Math.min(26, bw * 0.34)), tp = PF.charts.tip(host), pts = [];
    var every = Math.ceil(n / 12);
    m.months.forEach(function (x, i) {
      var cx = L + i * bw + bw / 2;
      var g = PF.svg('g', { class: 'pf-ie-col', 'data-ym': x.ym, tabindex: '0', role: 'button', 'aria-pressed': 'false',
        'aria-label': monthName(x.ym) + ': ' + t('ie_s_in') + ' ' + PF.money(x.in, cur) + ', ' + t('ie_s_out') + ' ' + PF.money(x.out, cur) + ', ' + t('ie_net') + ' ' + PF.money(x.net, cur) });
      g.appendChild(PF.svg('rect', { x: L + i * bw, y: T, width: bw, height: plotH, class: 'pf-ie-hit' }));
      if (st.vis.in && x.in > 0) { g.appendChild(PF.svg('rect', { x: cx - bar - 1, y: y(x.in), width: bar, height: Math.max(1, y(0) - y(x.in)), rx: 3, class: 'pf-ie-bin', style: 'animation-delay:' + (i * 35) + 'ms' })); }
      if (st.vis.out && x.out > 0) { g.appendChild(PF.svg('rect', { x: cx + 1, y: y(x.out), width: bar, height: Math.max(1, y(0) - y(x.out)), rx: 3, class: 'pf-ie-bout', style: 'animation-delay:' + (i * 35 + 60) + 'ms' })); }
      if (i % every === 0) { var lab = PF.svg('text', { x: cx, y: H - 12, class: 'pf-axis', 'text-anchor': 'middle' }); lab.textContent = PF.date(x.ym + '-01', 'mon'); s.appendChild(lab); }
      var show = function (ev) {
        var r = ev.target.getBoundingClientRect ? ev.target.getBoundingClientRect() : null;
        tp.show('<b>' + PF.esc(monthName(x.ym)) + '</b><br><span class="pf-ie-k in"></span>' + PF.esc(t('ie_s_in')) + ': ' + PF.esc(PF.money(x.in, cur)) + '<br><span class="pf-ie-k out"></span>' + PF.esc(t('ie_s_out')) + ': ' + PF.esc(PF.money(x.out, cur)) +
          '<br>' + PF.esc(t('ie_net')) + ': <b>' + PF.esc(signed(x.net, cur)) + '</b>' + (x.in > 0 ? '<br><small>' + PF.esc(t('ie_rate_tip')) + ': ' + PF.esc(pct(x.net / x.in)) + '</small>' : '') +
          '<br><small>' + PF.esc(t('ie_s_cum')) + ': ' + PF.esc(PF.money(x.cum, cur)) + ' · ' + PF.esc(docsText(x.items.length)) + '</small>', ev.clientX || (r ? r.left + r.width / 2 : 0), ev.clientY || (r ? r.top : 0));
        g.classList.add('hov');
      };
      var hide = function () { tp.hide(); g.classList.remove('hov'); };
      g.addEventListener('mousemove', show); g.addEventListener('focus', show); g.addEventListener('mouseleave', hide); g.addEventListener('blur', hide);
      g.addEventListener('click', function () { pick(x.ym); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(x.ym); } });
      s.appendChild(g);
      pts.push([cx, yr(x.cum)]);
    });
    if (st.vis.cum && n > 0) {
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      s.appendChild(PF.svg('path', { d: d, class: 'pf-ie-line', fill: 'none', pathLength: 1 }));
      pts.forEach(function (p, i) { s.appendChild(PF.svg('circle', { cx: p[0], cy: p[1], r: 3.6, class: 'pf-ie-dot', style: 'animation-delay:' + (500 + i * 35) + 'ms' })); });
    }
    host.appendChild(s);
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = IE; }
})(typeof window !== 'undefined' ? window : globalThis);
