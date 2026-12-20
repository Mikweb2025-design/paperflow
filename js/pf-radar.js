/* Paperflow - Fristen-Radar (deadline radar): every open deadline as a blip on a radar. The closer to the middle, the sooner it is due;
 * overdue ones sit in the red core. A light beam sweeps round, urgent blips pulse. Data: the deadlines of GET /api/overview.
 * Browser: PF.views.radar. Node: require() gives the strings and the pure helpers (tests/frontend/radar.test.js). */
(function (root) {
  'use strict';
  var RD = {};
  RD.MAX_DAYS = 180;
  RD.RINGS = [7, 30, 90, 180];
  RD.COLORS = { overdue: '#ef4444', week: '#f59e0b', month: '#3b82f6', later: '#10b981' };

  RD.STRINGS = {
    en: {
      sub_radar: 'Deadline radar', nvd_radar: 'Every deadline as a blip, the closest in the middle', rd_title: 'Deadline radar', rd_sub: 'The closer to the middle, the sooner it is due. Overdue ones glow in the red core. Hover for details, click to open.',
      rd_overdue: 'Overdue', rd_week: 'Next 7 days', rd_month: 'Next 30 days', rd_amount: 'Due within 30 days', rd_next: 'Next up', rd_today: 'today', rd_tomorrow: 'tomorrow', rd_in: 'in {n} days', rd_ago: '{n} days ago', rd_yesterday: 'yesterday',
      rd_r7: '7 days', rd_r30: '30 days', rd_r90: '3 months', rd_r180: '6 months', rd_clear: 'All clear', rd_clear_sub: 'No open deadlines. Enjoy it.', rd_open: '{n} open', rd_aria: 'Deadline radar with {n} open deadlines', rd_unknown: 'Unknown sender'
    },
    de: {
      sub_radar: 'Fristen-Radar', nvd_radar: 'Jede Frist als Punkt, die nächste in der Mitte', rd_title: 'Fristen-Radar', rd_sub: 'Je näher an der Mitte, desto früher fällig. Überfälliges glüht im roten Kern. Mit der Maus Details sehen, anklicken zum Öffnen.',
      rd_overdue: 'Überfällig', rd_week: 'Nächste 7 Tage', rd_month: 'Nächste 30 Tage', rd_amount: 'Fällig in 30 Tagen', rd_next: 'Als Nächstes', rd_today: 'heute', rd_tomorrow: 'morgen', rd_in: 'in {n} Tagen', rd_ago: 'vor {n} Tagen', rd_yesterday: 'gestern',
      rd_r7: '7 Tage', rd_r30: '30 Tage', rd_r90: '3 Monate', rd_r180: '6 Monate', rd_clear: 'Alles im Griff', rd_clear_sub: 'Keine offenen Fristen. Genieße es.', rd_open: '{n} offen', rd_aria: 'Fristen-Radar mit {n} offenen Fristen', rd_unknown: 'Unbekannter Absender'
    },
    it: {
      sub_radar: 'Radar scadenze', nvd_radar: 'Ogni scadenza come un punto, la più vicina al centro', rd_title: 'Radar scadenze', rd_sub: 'Più vicino al centro, più è urgente. Le scadute brillano nel nucleo rosso. Passa il mouse per i dettagli, clicca per aprire.',
      rd_overdue: 'Scadute', rd_week: 'Prossimi 7 giorni', rd_month: 'Prossimi 30 giorni', rd_amount: 'Da pagare entro 30 giorni', rd_next: 'Le prossime', rd_today: 'oggi', rd_tomorrow: 'domani', rd_in: 'tra {n} giorni', rd_ago: '{n} giorni fa', rd_yesterday: 'ieri',
      rd_r7: '7 giorni', rd_r30: '30 giorni', rd_r90: '3 mesi', rd_r180: '6 mesi', rd_clear: 'Tutto sotto controllo', rd_clear_sub: 'Nessuna scadenza aperta. Goditela.', rd_open: '{n} aperte', rd_aria: 'Radar scadenze con {n} scadenze aperte', rd_unknown: 'Mittente sconosciuto'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(RD.STRINGS).forEach(function (l) { Object.assign(S[l], RD.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers */
  function dayNumber(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; }
  /* whole days from today to a date (negative: overdue), or null */
  RD.daysUntil = function (iso, today) { var a = dayNumber(iso), b = dayNumber(today); return a == null || b == null ? null : a - b; };
  /* 0 = the middle, 1 = the outer ring (180 days). Overdue ones live in the core, a little further out the older they are. */
  RD.radius = function (days) {
    if (days < 0) { return 0.07 + 0.07 * Math.min(1, -days / 60); }
    return 0.16 + 0.84 * Math.sqrt(Math.min(days, RD.MAX_DAYS) / RD.MAX_DAYS);
  };
  RD.bucket = function (days) { return days < 0 ? 'overdue' : (days <= 7 ? 'week' : (days <= 30 ? 'month' : 'later')); };
  /* deadlines [{id,date,kind,correspondent,type,amount,currency}] -> blips sorted by date with a polar position (golden angle, so neighbours never stack) */
  RD.build = function (list, today) {
    var items = (list || []).map(function (d) { return Object.assign({}, d, { days: RD.daysUntil(d.date, today) }); }).filter(function (d) { return d.days != null; });
    items.sort(function (a, b) { return a.days - b.days || String(a.correspondent || '').localeCompare(String(b.correspondent || '')) || ((a.id || 0) - (b.id || 0)); });
    var maxAmt = items.reduce(function (m, d) { return Math.max(m, d.amount || 0); }, 0);
    return items.map(function (d, i) {
      var theta = (-90 + i * 137.508) * Math.PI / 180, r = RD.radius(d.days);
      return Object.assign(d, { r: r, theta: theta, x: Math.cos(theta) * r, y: Math.sin(theta) * r, bucket: RD.bucket(d.days), size: 6 + (maxAmt > 0 && d.amount > 0 ? 7 * Math.sqrt(d.amount / maxAmt) : 0) });
    });
  };
  /* the numbers on top: overdue, due within 7 / 30 days, and the money due within 30 days (in the commonest currency) */
  RD.summary = function (blips) {
    var s = { overdue: 0, week: 0, month: 0, total: blips.length, amount: 0, currency: 'EUR' }, by = {};
    blips.forEach(function (d) {
      if (d.days < 0) { s.overdue++; } else if (d.days <= 7) { s.week++; } else if (d.days <= 30) { s.month++; }
      if (d.days <= 30 && d.amount > 0) { var c = d.currency || 'EUR'; by[c] = (by[c] || 0) + d.amount; }
    });
    var cur = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0];
    if (cur) { s.currency = cur; s.amount = by[cur]; }
    return s;
  };

  /* expiry-wallet items -> radar deadlines: the expiry date is a deadline like any other; superseded copies stay out */
  RD.fromExpiries = function (items) {
    return (items || []).filter(function (it) { return it && !it.superseded && it.end; }).map(function (it) {
      return { id: it.id, date: it.end, kind: 'expiry', category: it.category || 'other', correspondent: it.title || it.correspondent || '', type: it.type || '', amount: it.amount != null ? it.amount : 0, currency: it.currency || 'EUR' };
    });
  };

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = RD; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  var RING_KEY = { 7: 'rd_r7', 30: 'rd_r30', 90: 'rd_r90', 180: 'rd_r180' };
  function when(days) { return days === 0 ? t('rd_today') : (days === 1 ? t('rd_tomorrow') : (days === -1 ? t('rd_yesterday') : (days > 0 ? t('rd_in', { n: days }) : t('rd_ago', { n: -days })))); }

  PF.views.radar = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-rd' });
    host.appendChild(box);
    box.appendChild(c.section(t('rd_title'), t('rd_sub')));
    var body = h('div', { class: 'pf-rd-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    PF.api('GET', '/api/overview').then(function (o) {
      var list = o.deadlines || [];
      return PF.api('GET', '/api/expiries').then(function (r) { return list.concat(RD.fromExpiries(r.items || [])); }).catch(function () { return list; });
    }).then(function (list) { draw(body, c, list); }).catch(c.fail);
  };

  function draw(body, c, list) {
    var today = c.today ? c.today() : new Date().toISOString().slice(0, 10), blips = RD.build(list, today), sum = RD.summary(blips);
    body.innerHTML = '';
    var cur = sum.currency, who = function (d) { return d.correspondent || t('rd_unknown'); }, kind = function (d) { var k = 'kind_' + (d.kind || 'payment'); var s = t(k); return s === k ? t('kind_payment') : s; };
    body.appendChild(h('div', { class: 'pf-rd-kpis' },
      h('div', { class: 'pf-rd-kpi o' }, h('b', { text: String(sum.overdue) }), h('small', { text: t('rd_overdue') })),
      h('div', { class: 'pf-rd-kpi w' }, h('b', { text: String(sum.week) }), h('small', { text: t('rd_week') })),
      h('div', { class: 'pf-rd-kpi m' }, h('b', { text: String(sum.month) }), h('small', { text: t('rd_month') })),
      h('div', { class: 'pf-rd-kpi a' }, h('b', { text: PF.money(sum.amount, cur) }), h('small', { text: t('rd_amount') }))));
    if (!blips.length) {
      body.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt ? c.emptyArt() : null, h('h3', { text: t('rd_clear') }), h('p', { class: 'pf-muted', text: t('rd_clear_sub') })));
      return;
    }
    var SZ = 640, M = SZ / 2, R = 282;
    var svg = PF.svg('svg', { viewBox: '0 0 ' + SZ + ' ' + SZ, class: 'pf-svg pf-radar', role: 'img', 'aria-label': t('rd_aria', { n: blips.length }) });
    var defs = PF.svg('defs');
    var sweep = PF.svg('linearGradient', { id: 'pf-rd-sweep', x1: 0, y1: 0, x2: 1, y2: 0 });
    sweep.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '0' }));
    sweep.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '.38' }));
    var core = PF.svg('radialGradient', { id: 'pf-rd-core', cx: '50%', cy: '50%', r: '50%' });
    core.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': '#ef4444', 'stop-opacity': '.38' }));
    core.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': '#ef4444', 'stop-opacity': '0' }));
    defs.appendChild(sweep); defs.appendChild(core); svg.appendChild(defs);
    svg.appendChild(PF.svg('circle', { cx: M, cy: M, r: R, class: 'pf-rd-disc' }));
    svg.appendChild(PF.svg('circle', { cx: M, cy: M, r: R * RD.radius(-1) * 1.9, fill: 'url(#pf-rd-core)', class: 'pf-rd-core' }));
    RD.RINGS.forEach(function (d) {
      var rr = R * RD.radius(d);
      svg.appendChild(PF.svg('circle', { cx: M, cy: M, r: rr, class: 'pf-rd-ring' }));
      var lab = PF.svg('text', { x: M + 6, y: M - rr + 14, class: 'pf-rd-ringlabel' }); lab.textContent = t(RING_KEY[d]); svg.appendChild(lab);
    });
    for (var a = 0; a < 12; a++) {
      var th = a * Math.PI / 6;
      svg.appendChild(PF.svg('line', { x1: M + Math.cos(th) * R * 0.16, y1: M + Math.sin(th) * R * 0.16, x2: M + Math.cos(th) * R, y2: M + Math.sin(th) * R, class: 'pf-rd-spoke' }));
    }
    // the beam: a 70 degree wedge that turns round
    var wedge = PF.svg('path', { d: 'M' + M + ',' + M + ' L' + (M + R) + ',' + M + ' A' + R + ',' + R + ' 0 0 0 ' + (M + R * Math.cos(-70 * Math.PI / 180)) + ',' + (M + R * Math.sin(-70 * Math.PI / 180)) + ' Z', fill: 'url(#pf-rd-sweep)', class: 'pf-rd-beam' });
    svg.appendChild(wedge);
    var dots = PF.svg('g', { class: 'pf-rd-blips' }); svg.appendChild(dots);
    var centre = PF.svg('text', { x: M, y: M + 5, 'text-anchor': 'middle', class: 'pf-rd-centre' }); centre.textContent = t('rd_open', { n: blips.length }); svg.appendChild(centre);

    var wrap = h('div', { class: 'pf-rd-chart' }, svg);
    var tp = PF.charts.tip(wrap), els = [], rows = [];
    var on = function (i, yes) { if (els[i]) { els[i].classList.toggle('on', yes); } if (rows[i]) { rows[i].classList.toggle('on', yes); } svg.classList.toggle('hl', yes); if (!yes) { tp.hide(); } };
    var tipOf = function (d) { return '<b>' + PF.esc(who(d)) + '</b><br>' + PF.esc(kind(d)) + ' · ' + PF.esc(PF.date(d.date)) + '<br>' + (d.amount > 0 ? PF.esc(PF.money(d.amount, d.currency || cur)) + ' · ' : '') + '<small>' + PF.esc(when(d.days)) + '</small>'; };
    var open = function (d) { if (d.kind === 'case' && d.caseId) { location.hash = '#case/' + d.caseId; } else if (d.id) { c.openDoc(d.id); } };
    blips.forEach(function (d, i) {
      var g = PF.svg('g', { class: 'pf-rd-blip b-' + d.bucket, transform: 'translate(' + r2(M + d.x * R) + ',' + r2(M + d.y * R) + ')', tabindex: '0', role: 'button', 'aria-label': who(d) + ', ' + kind(d) + ', ' + when(d.days) });
      if (d.days <= 7) { g.appendChild(PF.svg('circle', { r: d.size, class: 'pf-rd-pulse', style: 'animation-delay:' + ((i % 6) * 0.3) + 's', fill: RD.COLORS[d.bucket] })); }
      g.appendChild(PF.svg('circle', { r: d.size, class: 'pf-rd-dot', fill: RD.COLORS[d.bucket] }));
      g.appendChild(PF.svg('circle', { r: Math.max(d.size + 8, 15), class: 'pf-rd-hit' }));
      var show = function (ev) { on(i, true); var r = g.getBoundingClientRect(); tp.show(tipOf(d), ev && ev.clientX ? ev.clientX : r.left + r.width / 2, ev && ev.clientY ? ev.clientY : r.top); };
      g.addEventListener('mousemove', show); g.addEventListener('focus', show);
      g.addEventListener('mouseleave', function () { on(i, false); }); g.addEventListener('blur', function () { on(i, false); });
      g.addEventListener('click', function () { open(d); }); g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(d); } });
      dots.appendChild(g); els.push(g);
    });
    // the list beside it: the next ones in time order
    var next = h('ol', { class: 'pf-rd-next' });
    blips.slice(0, 8).forEach(function (d, i) {
      var li = h('li', { class: 'b-' + d.bucket, tabindex: '0', onclick: function () { open(d); }, onkeydown: function (e) { if (e.key === 'Enter') { open(d); } } },
        h('i', { style: { background: RD.COLORS[d.bucket] } }), h('span', { class: 'pf-rd-who' }, h('b', { text: who(d) }), h('small', { text: kind(d) + (d.amount > 0 ? ' · ' + PF.money(d.amount, d.currency || cur) : '') })), h('em', { text: when(d.days) }));
      li.addEventListener('mouseenter', function () { on(i, true); }); li.addEventListener('mouseleave', function () { on(i, false); });
      next.appendChild(li); rows.push(li);
    });
    body.appendChild(h('div', { class: 'pf-rd-main' }, wrap, h('aside', { class: 'pf-rd-side' }, h('h3', { text: t('rd_next') }), next)));
  }
  function r2(n) { return Math.round(n * 100) / 100; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = RD; }
})(typeof window !== 'undefined' ? window : globalThis);
