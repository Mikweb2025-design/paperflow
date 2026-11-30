/* Paperflow - interactive SVG charts written for this app: stacked bars, donut, deadline timeline, ranked bars, month scrubber. */
(function (root) {
  'use strict';
  var PF = root.PF;
  var C = {};
  var h = PF.h, svg = PF.svg;

  function tip(host) {
    var t = host.querySelector('.pf-tip');
    if (!t) { t = h('div', { class: 'pf-tip', role: 'tooltip' }); host.appendChild(t); }
    return {
      show: function (html, x, y) {
        t.innerHTML = html; t.classList.add('on');
        var hr = host.getBoundingClientRect(), tw = t.offsetWidth, th = t.offsetHeight;
        var left = Math.max(4, Math.min(hr.width - tw - 4, x - hr.left - tw / 2)), top = y - hr.top - th - 12;
        if (top < 0) { top = y - hr.top + 16; }
        t.style.transform = 'translate(' + left + 'px,' + top + 'px)';
      },
      hide: function () { t.classList.remove('on'); }
    };
  }
  C.tip = tip;

  function niceMax(v) {
    if (v <= 0) { return 1; }
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  C.niceMax = niceMax;

  /* spending per month, stacked by correspondent */
  C.stacked = function (host, data, opts) {
    opts = opts || {};
    host.innerHTML = '';
    host.classList.add('pf-chart');
    var hidden = opts.hidden || {};
    var series = data.series.filter(function (s) { return !hidden[s.name || '_other']; });
    var months = data.months, W = 720, H = 250, L = 56, B = 26, T = 12, R = 8;
    var totals = months.map(function (m, i) { return series.reduce(function (a, s) { return a + (s.values[i] || 0); }, 0); });
    var max = niceMax(Math.max.apply(null, totals.concat([1])));
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg', role: 'img', 'aria-label': opts.label || '' });
    var g = svg('g');
    for (var k = 0; k <= 4; k++) {
      var y = T + (H - B - T) * (1 - k / 4);
      g.appendChild(svg('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'pf-grid' }));
      var lab = svg('text', { x: L - 8, y: y + 4, class: 'pf-axis', 'text-anchor': 'end' }); lab.textContent = PF.moneyShort(max * k / 4, data.currency); g.appendChild(lab);
    }
    s.appendChild(g);
    var bw = (W - L - R) / months.length, tp = tip(host);
    months.forEach(function (m, i) {
      var x = L + i * bw + bw * 0.18, w = bw * 0.64, yAcc = H - B;
      var col = svg('g', { class: 'pf-bar-col', style: 'animation-delay:' + (i * 45) + 'ms' });
      series.forEach(function (se, si) {
        var v = se.values[i] || 0;
        if (v <= 0) { return; }
        var hh = (H - B - T) * v / max;
        yAcc -= hh;
        var color = se.other ? 'var(--pf-muted-bar)' : PF.SERIES[data.series.indexOf(se) % PF.SERIES.length];
        var r = svg('rect', { x: x, y: yAcc, width: w, height: Math.max(0.5, hh - 1.5), rx: 3, fill: color, class: 'pf-seg', tabindex: '0', 'aria-label': (se.name || PF.t('other_corr')) + ' ' + PF.date(m + '-01', 'month') + ' ' + PF.money(v, data.currency) });
        var show = function (ev) {
          var rect = r.getBoundingClientRect();
          tp.show('<b>' + PF.esc(se.name || PF.t('other_corr')) + '</b><br>' + PF.esc(PF.date(m + '-01', 'month')) + ' · ' + PF.esc(PF.money(v, data.currency)) + '<br><small>' + PF.esc(PF.t('month_total', { v: PF.money(totals[i], data.currency) })) + '</small>', ev && ev.clientX ? ev.clientX : rect.left + rect.width / 2, rect.top);
          host.classList.add('pf-dim'); r.classList.add('on');
        };
        r.addEventListener('mousemove', show);
        r.addEventListener('focus', show);
        r.addEventListener('mouseleave', function () { tp.hide(); host.classList.remove('pf-dim'); r.classList.remove('on'); });
        r.addEventListener('blur', function () { tp.hide(); host.classList.remove('pf-dim'); r.classList.remove('on'); });
        r.addEventListener('click', function () { if (opts.onSelect) { opts.onSelect({ correspondent: se.other ? null : se.name, month: m }); } });
        r.addEventListener('keydown', function (e) { if (e.key === 'Enter') { r.dispatchEvent(new Event('click')); } });
        col.appendChild(r);
      });
      var t = svg('text', { x: x + w / 2, y: H - 8, class: 'pf-axis', 'text-anchor': 'middle' }); t.textContent = PF.date(m + '-01', 'mon');
      s.appendChild(col); s.appendChild(t);
    });
    host.appendChild(s);
    var legend = h('div', { class: 'pf-legend' });
    data.series.forEach(function (se, si) {
      var key = se.name || '_other', off = !!hidden[key];
      legend.appendChild(h('button', { type: 'button', class: 'pf-leg' + (off ? ' off' : ''), 'aria-pressed': off ? 'false' : 'true', onclick: function () {
        var hd = Object.assign({}, hidden); if (hd[key]) { delete hd[key]; } else { hd[key] = true; }
        C.stacked(host, data, Object.assign({}, opts, { hidden: hd }));
      } }, h('i', { style: { background: se.other ? 'var(--pf-muted-bar)' : PF.SERIES[si % PF.SERIES.length] } }), (se.name || PF.t('other_corr')) + ' · ' + PF.moneyShort(se.total, data.currency)));
    });
    host.appendChild(legend);
  };

  /* documents per type, animated donut */
  C.donut = function (host, items, opts) {
    opts = opts || {};
    host.innerHTML = '';
    host.classList.add('pf-chart', 'pf-donut-wrap');
    var total = items.reduce(function (a, b) { return a + b.count; }, 0) || 1;
    var R = 70, SW = 26, CIRC = 2 * Math.PI * R;
    var s = svg('svg', { viewBox: '0 0 200 200', class: 'pf-svg pf-donut', role: 'img', 'aria-label': opts.label || '' });
    s.appendChild(svg('circle', { cx: 100, cy: 100, r: R, class: 'pf-donut-track', 'stroke-width': SW, fill: 'none' }));
    var center = svg('g', { class: 'pf-donut-center' });
    var big = svg('text', { x: 100, y: 100, 'text-anchor': 'middle', class: 'pf-donut-num' }); big.textContent = String(total === 1 && !items.length ? 0 : total);
    var small = svg('text', { x: 100, y: 122, 'text-anchor': 'middle', class: 'pf-donut-lab' }); small.textContent = PF.t('documents');
    center.appendChild(big); center.appendChild(small);
    var acc = 0, gap = items.length > 1 ? 2.5 : 0;
    var legend = h('ul', { class: 'pf-donut-legend' });
    items.forEach(function (it, i) {
      var len = Math.max(0, CIRC * it.count / total - gap);
      var c = svg('circle', { cx: 100, cy: 100, r: R, fill: 'none', stroke: PF.typeColor(it.type), 'stroke-width': SW, 'stroke-dasharray': len + ' ' + (CIRC - len), 'stroke-dashoffset': String(-acc), transform: 'rotate(-90 100 100)', class: 'pf-arc', tabindex: '0', 'aria-label': PF.typeLabel(it.type, true) + ': ' + it.count });
      c.style.setProperty('--len', len);
      c.style.animationDelay = (i * 70) + 'ms';
      acc += CIRC * it.count / total;
      var on = function () { big.textContent = String(it.count); small.textContent = PF.typeLabel(it.type, true); s.classList.add('pf-dim'); c.classList.add('on'); li.classList.add('on'); };
      var off = function () { big.textContent = String(total); small.textContent = PF.t('documents'); s.classList.remove('pf-dim'); c.classList.remove('on'); li.classList.remove('on'); };
      var pick = function () { if (opts.onSelect) { opts.onSelect(it.type); } };
      ['mouseenter', 'focus'].forEach(function (e) { c.addEventListener(e, on); });
      ['mouseleave', 'blur'].forEach(function (e) { c.addEventListener(e, off); });
      c.addEventListener('click', pick);
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter') { pick(); } });
      s.appendChild(c);
      var li = h('li', { onmouseenter: on, onmouseleave: off }, h('button', { type: 'button', onclick: pick }, h('i', { style: { background: PF.typeColor(it.type) } }), h('span', { text: PF.typeLabel(it.type, true) }), h('b', { text: String(it.count) })));
      legend.appendChild(li);
    });
    s.appendChild(center);
    host.appendChild(s);
    host.appendChild(legend);
  };

  /* deadlines on a scrollable time axis, coloured by urgency */
  C.timeline = function (host, items, today, opts) {
    opts = opts || {};
    host.innerHTML = '';
    host.classList.add('pf-chart', 'pf-timeline');
    var PX = opts.px || 9;
    var first = PF.addDays(today, -21), last = PF.addDays(today, 120);
    items.forEach(function (d) { if (d.date < first) { first = PF.addDays(d.date, -7); } if (d.date > last) { last = PF.addDays(d.date, 14); } });
    var span = PF.days(first, last), W = Math.max(600, span * PX), H = 222, AX = 190;
    var scroller = h('div', { class: 'pf-tl-scroll', tabindex: '0', 'aria-label': opts.label || '' });
    var s = svg('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg' });
    var x = function (iso) { return PF.days(first, iso) * PX; };
    // month bands
    var m = first.slice(0, 7) + '-01', band = 0;
    while (m <= last) {
      var nx = PF.parseDate(m); nx.setUTCMonth(nx.getUTCMonth() + 1); var next = nx.toISOString().slice(0, 10);
      var x0 = Math.max(0, x(m)), x1 = Math.min(W, x(next));
      if (band++ % 2 === 0) { s.appendChild(svg('rect', { x: x0, y: 0, width: x1 - x0, height: AX, class: 'pf-tl-band' })); }
      var lab = svg('text', { x: x0 + 6, y: H - 10, class: 'pf-axis' }); lab.textContent = PF.date(m, 'month'); s.appendChild(lab);
      s.appendChild(svg('line', { x1: x(m), x2: x(m), y1: AX, y2: AX + 8, class: 'pf-grid' }));
      m = next;
    }
    s.appendChild(svg('line', { x1: 0, x2: W, y1: AX, y2: AX, class: 'pf-tl-axis' }));
    var tx = x(today);
    s.appendChild(svg('rect', { x: tx - 1, y: 4, width: 2, height: AX - 4, class: 'pf-tl-today' }));
    var tl = svg('text', { x: tx + 6, y: 16, class: 'pf-tl-today-lab' }); tl.textContent = PF.t('today'); s.appendChild(tl);
    var lanes = [], tp = tip(host);
    items.forEach(function (d, i) {
      var cx = x(d.date), lane = 0;
      var lbl = (d.correspondent || PF.typeLabel(d.type)).slice(0, 18), need = Math.min(150, 26 + lbl.length * 6.6) + 6;
      while (lane < 6 && lanes[lane] != null && cx - 8 < lanes[lane]) { lane++; }
      if (lane >= 6) { lane = lanes.indexOf(Math.min.apply(null, lanes)); }
      lanes[lane] = cx - 8 + need;
      var cy = AX - 22 - lane * 27;
      var color = PF.URGENCY[d.urgency] || PF.URGENCY.later;
      var g = svg('g', { class: 'pf-tl-item u-' + d.urgency, tabindex: '0', role: 'button', 'aria-label': (d.correspondent || '') + ' ' + PF.date(d.date) + ' ' + PF.t('kind_' + (d.kind || 'payment')) });
      g.style.animationDelay = (i * 40) + 'ms';
      g.appendChild(svg('line', { x1: cx, x2: cx, y1: cy + 9, y2: AX, stroke: color, class: 'pf-tl-stem' }));
      var label = (d.correspondent || PF.typeLabel(d.type)).slice(0, 18);
      var pw = Math.min(150, 26 + label.length * 6.6);
      g.appendChild(svg('rect', { x: cx - 8, y: cy - 10, width: pw, height: 20, rx: 10, fill: color, class: 'pf-tl-pill' }));
      g.appendChild(svg('circle', { cx: cx, cy: cy, r: 4, fill: '#fff' }));
      var t = svg('text', { x: cx + 9, y: cy + 4, class: 'pf-tl-text' }); t.textContent = label; g.appendChild(t);
      var show = function (ev) {
        var r = g.getBoundingClientRect();
        tp.show('<b>' + PF.esc(d.correspondent || PF.typeLabel(d.type)) + '</b><br>' + PF.esc(PF.t('kind_' + (d.kind || 'payment'))) + ' · ' + PF.esc(PF.date(d.date)) + '<br>' + PF.esc(PF.relDue(d.date, today)) + (d.amount != null && d.kind === 'payment' ? ' · ' + PF.esc(PF.money(d.amount, d.currency)) : ''), ev && ev.clientX ? ev.clientX : r.left + 20, r.top);
      };
      g.addEventListener('mousemove', show); g.addEventListener('focus', show);
      g.addEventListener('mouseleave', tp.hide); g.addEventListener('blur', tp.hide);
      g.addEventListener('click', function () { if (opts.onSelect) { opts.onSelect(d); } });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter') { g.dispatchEvent(new Event('click')); } });
      s.appendChild(g);
    });
    scroller.appendChild(s);
    host.appendChild(scroller);
    setTimeout(function () { scroller.scrollLeft = Math.max(0, tx - scroller.clientWidth * 0.25); }, 0);
    // drag to scroll with the mouse
    var dragging = false, sx = 0, sl = 0;
    scroller.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { return; } dragging = true; sx = e.clientX; sl = scroller.scrollLeft; scroller.classList.add('drag'); });
    root.addEventListener('pointerup', function () { dragging = false; scroller.classList.remove('drag'); });
    scroller.addEventListener('pointermove', function (e) { if (dragging) { scroller.scrollLeft = sl - (e.clientX - sx); } });
  };

  /* ranked horizontal bars (top correspondents) */
  C.ranked = function (host, items, currency, opts) {
    opts = opts || {};
    host.innerHTML = '';
    host.classList.add('pf-chart');
    var max = Math.max.apply(null, items.map(function (i) { return i.count; }).concat([1]));
    var ul = h('ul', { class: 'pf-ranked' });
    items.forEach(function (it, i) {
      var bar = h('span', { class: 'pf-rk-bar', style: { width: (100 * it.count / max) + '%', animationDelay: (i * 60) + 'ms', background: 'hsl(' + PF.hue(it.name) + ' 70% 55%)' } });
      ul.appendChild(h('li', null, h('button', { type: 'button', onclick: function () { if (opts.onSelect) { opts.onSelect(it.name); } } },
        h('span', { class: 'pf-avatar', style: { background: 'hsl(' + PF.hue(it.name) + ' 70% 45%)' }, text: PF.initials(it.name) }),
        h('span', { class: 'pf-rk-main' }, h('span', { class: 'pf-rk-name', text: it.name }), h('span', { class: 'pf-rk-track' }, bar)),
        h('span', { class: 'pf-rk-val' }, h('b', { text: String(it.count) }), it.amount > 0 ? h('small', { text: PF.moneyShort(it.amount, currency) }) : null))));
    });
    host.appendChild(ul);
  };

  /* year/month histogram you can click or drag across to pick a range */
  C.scrubber = function (host, timeline, sel, onChange) {
    host.innerHTML = '';
    host.classList.add('pf-scrub');
    var keys = Object.keys(timeline).sort();
    if (!keys.length) { return; }
    var first = keys[0], last = keys[keys.length - 1], months = [];
    var d = PF.parseDate(first + '-01');
    while (d.toISOString().slice(0, 7) <= last) { months.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); }
    var max = Math.max.apply(null, months.map(function (m) { return timeline[m] || 0; }).concat([1]));
    var row = h('div', { class: 'pf-scrub-row', role: 'group', 'aria-label': PF.t('timeline_pick') });
    var a = null, dragging = false;
    var inSel = function (m) { return sel && m >= sel[0] && m <= sel[1]; };
    var paint = function () { row.querySelectorAll('button').forEach(function (b) { b.classList.toggle('sel', inSel(b.dataset.m)); }); };
    months.forEach(function (m, i) {
      var n = timeline[m] || 0;
      var b = h('button', { type: 'button', class: 'pf-scrub-m' + (m.slice(5) === '01' ? ' jan' : '') + (n ? '' : ' zero'), dataset: { m: m, n: String(n) }, title: PF.date(m + '-01', 'month') + ': ' + n, 'aria-label': PF.date(m + '-01', 'month') + ': ' + n },
        h('span', { class: 'pf-scrub-bar', style: { height: Math.max(n ? 12 : 3, 100 * n / max) + '%', animationDelay: (i * 18) + 'ms' } }),
        m.slice(5) === '01' || i === 0 ? h('em', { text: m.slice(0, 4) }) : null);
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); dragging = true; a = m; sel = [m, m]; paint(); });
      b.addEventListener('pointerenter', function () { if (dragging) { sel = a < m ? [a, m] : [m, a]; paint(); } });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = inSel(m) && sel[0] === sel[1] ? null : [m, m]; paint(); onChange(sel); } });
      row.appendChild(b);
    });
    var end = function () { if (dragging) { dragging = false; onChange(sel); } };
    root.addEventListener('pointerup', end);
    host.appendChild(row);
    host.appendChild(h('button', { type: 'button', class: 'pf-scrub-all' + (sel ? '' : ' on'), text: PF.t('all_time'), onclick: function () { sel = null; paint(); onChange(null); } }));
    paint();
    setTimeout(function () { row.scrollLeft = row.scrollWidth; }, 0);
  };

  PF.charts = C;
})(window);
