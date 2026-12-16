/* Paperflow - Geldfluss (money flow): an animated Sankey diagram of where the year's money went, from the senders on the left to the
 * kinds of document on the right. Everything is computed in the browser from the slim document index (no extra server code).
 * Browser: PF.views.flow. Node: require() gives the strings and the pure helpers (tests/frontend/flow.test.js). */
(function (root) {
  'use strict';
  var FL = {};

  /* document types that cost money; payslips, bank statements, warranties and letters are not spending */
  FL.SPEND = ['invoice', 'receipt', 'contract', 'insurance', 'tax', 'medical', 'other'];
  var PALETTE = { invoice: '#3b82f6', receipt: '#14b8a6', contract: '#8b5cf6', insurance: '#0ea5e9', tax: '#ef4444', medical: '#ec4899', other: '#94a3b8' };
  var palOf = function (k) { var P = root.PF; return PALETTE[k] || (P && P.custom && P.custom[k] ? P.custom[k].color : PALETTE.other); };

  /* a document tagged as income (see js/pf-income.js) is money that came in, whatever its type */
  FL.INCOME_TAGS = ['income', 'einnahme', 'einnahmen', 'entrata', 'entrate', 'revenue'];
  FL.isIncome = function (d) { return (d.tags || []).some(function (x) { return FL.INCOME_TAGS.indexOf(String(x).replace(/^#/, '').trim().toLowerCase()) >= 0; }); };

  FL.STRINGS = {
    en: {
      sub_flow: 'Money flow', nvd_flow: 'Where your money went, as a river', fl_title: 'Money flow', fl_sub: 'Every euro you spent, from the sender to the kind of paperwork. Hover to follow it, click to open.',
      fl_total: 'Spent in {y}', fl_sender: 'Biggest sender', fl_cat: 'Biggest category', fl_avg: 'Per month', fl_vs: '{p} vs {y}', fl_other: 'Others ({n})', fl_unknown: 'Unknown sender',
      fl_empty: 'Nothing to show yet', fl_empty_sub: 'As soon as filed documents carry amounts, your money flow appears here.', fl_share: '{p} of the total', fl_docs: '{n} documents', fl_doc1: '1 document',
      fl_years: 'Year', fl_hint: 'Hover to follow the money. Click a sender or a category to open its documents.', fl_aria: 'Money flow diagram for {y}: {total}'
    },
    de: {
      sub_flow: 'Geldfluss', nvd_flow: 'Wohin dein Geld geflossen ist, als Fluss', fl_title: 'Geldfluss', fl_sub: 'Jeder ausgegebene Euro, vom Absender bis zur Art des Belegs. Mit der Maus folgen, anklicken zum Öffnen.',
      fl_total: 'Ausgegeben {y}', fl_sender: 'Größter Absender', fl_cat: 'Größte Kategorie', fl_avg: 'Pro Monat', fl_vs: '{p} ggü. {y}', fl_other: 'Weitere ({n})', fl_unknown: 'Unbekannter Absender',
      fl_empty: 'Noch nichts zu zeigen', fl_empty_sub: 'Sobald abgelegte Dokumente Beträge haben, erscheint hier dein Geldfluss.', fl_share: '{p} vom Ganzen', fl_docs: '{n} Dokumente', fl_doc1: '1 Dokument',
      fl_years: 'Jahr', fl_hint: 'Mit der Maus dem Geld folgen. Absender oder Kategorie anklicken, um die Dokumente zu öffnen.', fl_aria: 'Geldfluss-Diagramm {y}: {total}'
    },
    it: {
      sub_flow: 'Flusso di denaro', nvd_flow: 'Dove sono andati i tuoi soldi, come un fiume', fl_title: 'Flusso di denaro', fl_sub: 'Ogni euro speso, dal mittente al tipo di documento. Passa il mouse per seguirlo, clicca per aprire.',
      fl_total: 'Speso nel {y}', fl_sender: 'Mittente principale', fl_cat: 'Categoria principale', fl_avg: 'Al mese', fl_vs: '{p} rispetto al {y}', fl_other: 'Altri ({n})', fl_unknown: 'Mittente sconosciuto',
      fl_empty: 'Ancora niente da mostrare', fl_empty_sub: 'Appena i documenti archiviati avranno degli importi, qui comparirà il tuo flusso di denaro.', fl_share: '{p} del totale', fl_docs: '{n} documenti', fl_doc1: '1 documento',
      fl_years: 'Anno', fl_hint: 'Passa il mouse per seguire i soldi. Clicca un mittente o una categoria per aprire i documenti.', fl_aria: 'Diagramma del flusso di denaro {y}: {total}'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(FL.STRINGS).forEach(function (l) { Object.assign(S[l], FL.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the numbers */
  /* docs = the slim index [{type, correspondent, date, amount (cents), currency}]. o = {year, top}.
   * -> {year, years, currency, total, count, prevTotal, sources:[{key,label,value,count,other,color,n}], targets:[{key,value,count}], links:[{s,t,value}]} */
  FL.build = function (docs, o) {
    o = o || {};
    var top = Math.max(1, o.top || 8), spend = Object.create(null);
    var custom = (root.PF && root.PF.customList || []).filter(function (type) { return type.spending; });
    var spendingTypes = FL.SPEND.concat(custom.map(function (type) { return type.key; }));
    spendingTypes.forEach(function (ty) { spend[ty] = 1; });
    var rows = (docs || []).filter(function (d) { return d && spend[d.type] && d.amount > 0 && /^\d{4}-/.test(d.date || '') && !FL.isIncome(d); });
    var years = [], seen = {};
    rows.forEach(function (d) { var y = +d.date.slice(0, 4); if (!seen[y]) { seen[y] = 1; years.push(y); } });
    years.sort(function (a, b) { return b - a; });
    var year = years.indexOf(+o.year) >= 0 ? +o.year : (years[0] || null);
    var pick = function (y) {
      var inYear = rows.filter(function (d) { return +d.date.slice(0, 4) === y; }), by = {};
      inYear.forEach(function (d) { var c = d.currency || 'EUR'; by[c] = (by[c] || 0) + d.amount; });
      var cur = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0] || 'EUR';
      return { rows: inYear.filter(function (d) { return (d.currency || 'EUR') === cur; }), cur: cur };
    };
    var out = { year: year, years: years, currency: 'EUR', total: 0, count: 0, prevTotal: null, sources: [], targets: [], links: [] };
    if (year == null) { return out; }
    var cur = pick(year);
    out.currency = cur.cur;
    var senders = {}, types = {}, pairs = {};
    cur.rows.forEach(function (d) {
      var k = d.correspondent || '', s = senders[k] || (senders[k] = { key: k, label: k, value: 0, count: 0, byType: {} });
      s.value += d.amount; s.count++; s.byType[d.type] = (s.byType[d.type] || 0) + d.amount;
      var ty = types[d.type] || (types[d.type] = { key: d.type, value: 0, count: 0 });
      ty.value += d.amount; ty.count++; out.total += d.amount; out.count++;
      pairs[k + '\u0001' + d.type] = (pairs[k + '\u0001' + d.type] || 0) + d.amount;
    });
    var list = Object.keys(senders).map(function (k) { return senders[k]; }).sort(function (a, b) { return b.value - a.value || (a.key < b.key ? -1 : 1); });
    var keep = list.length > top + 1 ? list.slice(0, top) : list, rest = list.slice(keep.length);
    var colorOf = function (byType) { var best = null; Object.keys(byType).forEach(function (ty) { if (best == null || byType[ty] > byType[best]) { best = ty; } }); return palOf(best); };
    keep.forEach(function (s) { out.sources.push({ key: s.key, label: s.label, value: s.value, count: s.count, other: false, color: colorOf(s.byType), n: 0 }); });
    if (rest.length) {
      var agg = { key: null, label: '', value: 0, count: 0, other: true, color: '#94a3b8', n: rest.length, byType: {} };
      rest.forEach(function (s) { agg.value += s.value; agg.count += s.count; Object.keys(s.byType).forEach(function (ty) { agg.byType[ty] = (agg.byType[ty] || 0) + s.byType[ty]; }); });
      out.sources.push({ key: null, label: '', value: agg.value, count: agg.count, other: true, color: '#94a3b8', n: rest.length, byType: agg.byType });
    }
    var order = spendingTypes.filter(function (ty) { return types[ty]; }).sort(function (a, b) { return types[b].value - types[a].value; });
    order.forEach(function (ty) { out.targets.push({ key: ty, value: types[ty].value, count: types[ty].count }); });
    out.sources.forEach(function (src, si) {
      order.forEach(function (ty, ti) {
        var v = 0;
        if (src.other) { v = (src.byType || {})[ty] || 0; } else { v = pairs[src.key + '\u0001' + ty] || 0; }
        if (v > 0) { out.links.push({ s: si, t: ti, value: v }); }
      });
      delete src.byType;
    });
    var prev = pick(year - 1);
    if (years.indexOf(year - 1) >= 0 && prev.cur === out.currency) { out.prevTotal = prev.rows.reduce(function (a, d) { return a + d.amount; }, 0); }
    return out;
  };

  /* +12 % / -3 % against the year before, or null */
  FL.delta = function (m) { return m && m.prevTotal ? Math.round((m.total - m.prevTotal) / m.prevTotal * 100) : null; };

  /* ------------------------------------------------------------------ the picture */
  /* places the two columns and the ribbons between them.
   * o = {width, height, left (room for the sender labels), right (room for the category labels), nodeW, gap}.
   * -> {k (px per cent), left:[{x,y,h,...}], right:[...], links:[{s,t,value,y0,y1,w,d}]} */
  FL.layout = function (m, o) {
    o = o || {};
    var W = o.width || 900, H = o.height || 420, L = o.left == null ? 200 : o.left, R = o.right == null ? 150 : o.right, nw = o.nodeW || 14, gap = o.gap == null ? 10 : o.gap;
    var total = m.total || 1, nl = m.sources.length, nr = m.targets.length;
    var k = Math.min((H - gap * Math.max(0, nl - 1)) / total, (H - gap * Math.max(0, nr - 1)) / total);
    if (!(k > 0) || !m.total) { k = 0; }
    var place = function (items, x) {
      var used = items.reduce(function (a, n) { return a + n.value * k; }, 0) + gap * Math.max(0, items.length - 1), y = Math.max(0, (H - used) / 2);
      return items.map(function (n) { var node = Object.assign({}, n, { x: x, y: y, h: Math.max(1, n.value * k) }); y += n.value * k + gap; return node; });
    };
    var left = place(m.sources, L), right = place(m.targets, W - R - nw);
    var cursorL = left.map(function (n) { return n.y; }), cursorR = right.map(function (n) { return n.y; });
    var links = [];
    // ribbons leave each sender top to bottom in the order of the categories, and enter each category in the order of the senders
    var bySource = m.links.map(function (l, i) { return { l: l, i: i }; }).sort(function (a, b) { return a.l.s - b.l.s || a.l.t - b.l.t; });
    var placed = {};
    bySource.forEach(function (e) { var w = e.l.value * k; placed[e.i] = { y0: cursorL[e.l.s] + w / 2 }; cursorL[e.l.s] += w; });
    m.links.map(function (l, i) { return { l: l, i: i }; }).sort(function (a, b) { return a.l.t - b.l.t || a.l.s - b.l.s; }).forEach(function (e) { var w = e.l.value * k; placed[e.i].y1 = cursorR[e.l.t] + w / 2; cursorR[e.l.t] += w; });
    m.links.forEach(function (l, i) {
      var w = Math.max(1, l.value * k), x0 = L + nw, x1 = W - R - nw, xm = (x0 + x1) / 2, y0 = placed[i].y0, y1 = placed[i].y1;
      links.push({ s: l.s, t: l.t, value: l.value, y0: y0, y1: y1, w: w, x0: x0, x1: x1, d: 'M' + r2(x0) + ',' + r2(y0) + ' C' + r2(xm) + ',' + r2(y0) + ' ' + r2(xm) + ',' + r2(y1) + ' ' + r2(x1) + ',' + r2(y1) });
    });
    return { k: k, width: W, height: H, nodeW: nw, left: left, right: right, links: links };
  };
  function r2(n) { return Math.round(n * 100) / 100; }

  /* "Stadtwerke Nordhafen GmbH" fits in n characters: cut at a word edge when possible */
  FL.clip = function (s, n) { s = String(s || ''); if (s.length <= n) { return s; } var c = s.slice(0, n - 1), sp = c.lastIndexOf(' '); return (sp > n * 0.55 ? c.slice(0, sp) : c).replace(/[\s,.-]+$/, '') + '…'; };

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = FL; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  PF.views.flow = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-fl' });
    host.appendChild(box);
    box.appendChild(c.section(t('fl_title'), t('fl_sub')));
    var body = h('div', { class: 'pf-fl-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    PF.api('GET', '/api/index').then(function (r) { draw(body, c, r.docs || [], null); }).catch(c.fail);
  };

  function countUp(el, to, cur) {
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !root.requestAnimationFrame) { el.textContent = PF.money(to, cur); return; }
    var t0 = null;
    (function step(ts) {
      if (t0 == null) { t0 = ts; }
      var p = Math.min(1, (ts - t0) / 900), e = 1 - Math.pow(1 - p, 3);
      el.textContent = PF.money(Math.round(to * e), cur);
      if (p < 1 && el.isConnected) { root.requestAnimationFrame(step); }
    })(root.performance ? root.performance.now() : 0);
  }

  function draw(body, c, docs, year) {
    var m = FL.build(docs, { year: year, top: 8 });
    body.innerHTML = '';
    if (!m.year || !m.total) {
      body.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt ? c.emptyArt() : null, h('h3', { text: t('fl_empty') }), h('p', { class: 'pf-muted', text: t('fl_empty_sub') })));
      return;
    }
    var cur = m.currency, name = function (s) { return s.other ? t('fl_other', { n: s.n }) : (s.label || t('fl_unknown')); };
    // year chips
    if (m.years.length > 1) {
      body.appendChild(h('div', { class: 'pf-fl-years', role: 'group', 'aria-label': t('fl_years') }, m.years.map(function (y) {
        return h('button', { type: 'button', class: 'pf-chip' + (y === m.year ? ' on' : ''), 'aria-pressed': y === m.year ? 'true' : 'false', onclick: function () { draw(body, c, docs, y); }, text: String(y) });
      })));
    }
    // headline numbers
    var big = h('b', { class: 'pf-fl-big', text: PF.money(0, cur) }), d = FL.delta(m);
    var biggest = m.sources.filter(function (s) { return !s.other; })[0], cat = m.targets[0];
    var months = Math.max(1, m.year === +String(c.today ? c.today() : '').slice(0, 4) ? +String(c.today()).slice(5, 7) : 12);
    body.appendChild(h('div', { class: 'pf-fl-kpis' },
      h('div', { class: 'pf-fl-kpi pf-fl-kpi-main' }, h('small', { text: t('fl_total', { y: m.year }) }), big,
        d == null ? null : h('span', { class: 'pf-fl-delta ' + (d > 0 ? 'up' : 'down'), text: t('fl_vs', { p: (d > 0 ? '+' : '') + d + ' %', y: m.year - 1 }) })),
      h('div', { class: 'pf-fl-kpi' }, h('small', { text: t('fl_sender') }), h('b', { text: biggest ? FL.clip(name(biggest), 26) : '-' }), biggest ? h('span', { text: PF.money(biggest.value, cur) }) : null),
      h('div', { class: 'pf-fl-kpi' }, h('small', { text: t('fl_cat') }), h('b', { text: cat ? PF.typeLabel(cat.key, true) : '-' }), cat ? h('span', { text: PF.money(cat.value, cur) }) : null),
      h('div', { class: 'pf-fl-kpi' }, h('small', { text: t('fl_avg') }), h('b', { text: PF.money(Math.round(m.total / months), cur) }), h('span', { text: t('fl_docs', { n: m.count }) }))));
    countUp(big, m.total, cur);

    // the diagram
    var n = Math.max(m.sources.length, m.targets.length), W = 900, H = Math.max(380, n * 48 + 20);
    var lay = FL.layout(m, { width: W, height: H, left: 210, right: 170, gap: 18 });
    var svg = PF.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg pf-flow', role: 'img', 'aria-label': t('fl_aria', { y: m.year, total: PF.money(m.total, cur) }) });
    var defs = PF.svg('defs'), gl = PF.svg('g', { class: 'pf-flow-links' }), gn = PF.svg('g', { class: 'pf-flow-nodes' }), gt = PF.svg('g', { class: 'pf-flow-text' });
    svg.appendChild(defs); svg.appendChild(gl); svg.appendChild(gn); svg.appendChild(gt);
    var wrap = h('div', { class: 'pf-fl-chart' }, h('div', { class: 'pf-fl-scroll' }, svg), h('p', { class: 'pf-muted pf-fl-hint', text: t('fl_hint') }));
    body.appendChild(wrap);
    var tp = PF.charts.tip(wrap), els = { l: [], r: [], k: [] };
    var share = function (v) { return Math.round(v / m.total * 1000) / 10 + ' %'; };
    var docsText = function (n2) { return n2 === 1 ? t('fl_doc1') : t('fl_docs', { n: n2 }); };
    var focus = function (kind, i) {
      svg.classList.add('hl');
      lay.links.forEach(function (l, li) {
        var on = kind === 'l' ? l.s === i : (kind === 'r' ? l.t === i : li === i);
        els.k[li].classList.toggle('on', on);
        if (on) { els.l[l.s].classList.add('on'); els.r[l.t].classList.add('on'); }
      });
    };
    var blur = function () { svg.classList.remove('hl'); [].concat(els.l, els.r, els.k).forEach(function (e) { e.classList.remove('on'); }); tp.hide(); };
    var tipAt = function (html, ev, el) { var r = el.getBoundingClientRect(); tp.show(html, ev && ev.clientX ? ev.clientX : r.left + r.width / 2, ev && ev.clientY ? ev.clientY : r.top); };

    lay.links.forEach(function (l, i) {
      var from = m.sources[l.s], to = m.targets[l.t], id = 'pf-fl-g' + i;
      var g = PF.svg('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: l.x0, x2: l.x1, y1: 0, y2: 0 });
      g.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': from.color })); g.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': palOf(to.key) }));
      defs.appendChild(g);
      var ribbon = PF.svg('g', { class: 'pf-flow-link', style: 'animation-delay:' + (60 + i * 38) + 'ms' });
      ribbon.appendChild(PF.svg('path', { d: l.d, class: 'pf-flow-band', stroke: 'url(#' + id + ')', 'stroke-width': l.w, fill: 'none' }));
      ribbon.appendChild(PF.svg('path', { d: l.d, class: 'pf-flow-spark', 'stroke-width': Math.min(2.4, Math.max(1, l.w * 0.4)), fill: 'none', style: 'animation-duration:' + (2.2 + (i % 5) * 0.35) + 's' }));
      ribbon.appendChild(PF.svg('path', { d: l.d, class: 'pf-flow-hit', 'stroke-width': Math.max(l.w, 10), fill: 'none' }));
      var hit = ribbon.lastChild;
      var show = function (ev) { focus('k', i); tipAt('<b>' + PF.esc(name(from)) + ' → ' + PF.esc(PF.typeLabel(to.key, true)) + '</b><br>' + PF.esc(PF.money(l.value, cur)) + '<br><small>' + PF.esc(t('fl_share', { p: share(l.value) })) + '</small>', ev, hit); };
      hit.addEventListener('mousemove', show); hit.addEventListener('mouseleave', blur);
      gl.appendChild(ribbon); els.k.push(ribbon);
    });
    var node = function (side, n2, i, label, sub, color, open) {
      var x = n2.x, rect = PF.svg('rect', { x: x, y: n2.y, width: lay.nodeW, height: n2.h, rx: 4, fill: color, class: 'pf-flow-node', tabindex: '0', role: 'button', 'aria-label': label + ' ' + sub });
      var enter = function (ev) { focus(side, i); tipAt('<b>' + PF.esc(label) + '</b><br>' + PF.esc(PF.money(n2.value, cur)) + '<br><small>' + PF.esc(t('fl_share', { p: share(n2.value) })) + ' · ' + PF.esc(docsText(n2.count)) + '</small>', ev, rect); };
      ['mousemove', 'focus'].forEach(function (e) { rect.addEventListener(e, enter); }); ['mouseleave', 'blur'].forEach(function (e) { rect.addEventListener(e, blur); });
      if (open) { rect.addEventListener('click', open); rect.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }); rect.classList.add('go'); }
      gn.appendChild(rect); (side === 'l' ? els.l : els.r).push(rect);
      var left = side === 'l', cy = n2.y + n2.h / 2, tx = left ? x - 10 : x + lay.nodeW + 10, anchor = left ? 'end' : 'start';
      if (n2.h < 30) {
        // a thin node has room for one line only: name and amount together
        var one = PF.svg('text', { x: tx, y: cy + 4, 'text-anchor': anchor, class: 'pf-flow-label' }); one.textContent = FL.clip(label, 20) + ' \u00b7 ' + sub.split(' \u00b7 ')[0]; gt.appendChild(one);
      } else {
        var a = PF.svg('text', { x: tx, y: cy - 2, 'text-anchor': anchor, class: 'pf-flow-label' }); a.textContent = FL.clip(label, 28); gt.appendChild(a);
        var b = PF.svg('text', { x: tx, y: cy + 13, 'text-anchor': anchor, class: 'pf-flow-sub' }); b.textContent = sub; gt.appendChild(b);
      }
    };
    lay.left.forEach(function (n2, i) {
      var s = m.sources[i];
      node('l', n2, i, name(s), PF.money(s.value, cur), s.color, s.other || !s.key ? null : function () { c.go('c/' + encodeURIComponent(s.key)); });
    });
    lay.right.forEach(function (n2, i) {
      var tg = m.targets[i];
      node('r', n2, i, PF.typeLabel(tg.key, true), PF.money(tg.value, cur) + ' · ' + share(tg.value), palOf(tg.key), function () { c.S.filters = { type: tg.key }; c.go('archive'); });
    });
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = FL; }
})(typeof window !== 'undefined' ? window : globalThis);
