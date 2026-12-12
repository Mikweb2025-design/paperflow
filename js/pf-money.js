/* Paperflow - money: the cash flow forecast, the cancellation assistant and the e-invoice details. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h, t = function (k, p) { return PF.t(k, p); };
  PF.views = PF.views || {};

  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function skeleton(host, rows) {
    var s = h('div', { class: 'pf-skel-view', 'aria-hidden': 'true' });
    s.appendChild(h('div', { class: 'pf-skel-row' }, [0, 1, 2, 3].map(function () { return h('div', { class: 'pf-skel-card' }); })));
    for (var i = 0; i < (rows || 2); i++) { s.appendChild(h('div', { class: 'pf-skel-block' })); }
    host.appendChild(s);
    return s;
  }
  PF.skeleton = skeleton;

  /* weekly in/out bars around a zero line plus the running balance as an animated line */
  function runway(host, r) {
    host.innerHTML = '';
    host.classList.add('pf-chart');
    var W = 760, H = 250, L = 58, R = 14, T = 16, B = 30;
    var weeks = r.weeks;
    var maxBar = Math.max.apply(null, weeks.map(function (w) { return Math.max(w.out, w.in); }).concat([1]));
    var nets = weeks.map(function (w) { return w.net; });
    var lo = Math.min.apply(null, nets.concat([0, -maxBar])), hi = Math.max.apply(null, nets.concat([0, maxBar]));
    var top = PF.charts.niceMax(hi), bot = -PF.charts.niceMax(-lo);
    var y = function (v) { return T + (H - T - B) * (top - v) / ((top - bot) || 1); };
    var s = PF.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg pf-runway', role: 'img', 'aria-label': t('cf_runway') });
    var defs = PF.svg('defs');
    var gr = PF.svg('linearGradient', { id: 'pf-rw-area', x1: 0, y1: 0, x2: 0, y2: 1 });
    gr.appendChild(PF.svg('stop', { offset: '0%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '.35' }));
    gr.appendChild(PF.svg('stop', { offset: '100%', 'stop-color': 'var(--pf-accent)', 'stop-opacity': '0' }));
    defs.appendChild(gr);
    s.appendChild(defs);
    [top, top / 2, 0, bot / 2, bot].forEach(function (v) {
      if (v !== 0 && (v > top || v < bot)) { return; }
      s.appendChild(PF.svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'pf-zero' : 'pf-grid' }));
      var lab = PF.svg('text', { x: L - 8, y: y(v) + 4, class: 'pf-axis', 'text-anchor': 'end' });
      lab.textContent = PF.moneyShort(v, r.currency);
      s.appendChild(lab);
    });
    var bw = (W - L - R) / weeks.length, tp = PF.charts.tip(host), pts = [];
    weeks.forEach(function (w, i) {
      var x = L + i * bw, cx = x + bw / 2, g = PF.svg('g', { class: 'pf-rw-col', style: 'animation-delay:' + (i * 40) + 'ms', tabindex: '0',
        'aria-label': PF.date(w.start) + ': ' + t('cf_out') + ' ' + PF.money(w.out, r.currency) + ', ' + t('cf_in') + ' ' + PF.money(w.in, r.currency) });
      g.appendChild(PF.svg('rect', { x: x, y: T, width: bw, height: H - T - B, class: 'pf-rw-hit' }));
      if (w.in > 0) { g.appendChild(PF.svg('rect', { x: cx - bw * 0.3, y: y(w.in), width: bw * 0.28, height: Math.max(1, y(0) - y(w.in)), rx: 3, class: 'pf-rw-in' })); }
      if (w.out > 0) { g.appendChild(PF.svg('rect', { x: cx + bw * 0.02, y: y(0), width: bw * 0.28, height: Math.max(1, y(-w.out) - y(0)), rx: 3, class: 'pf-rw-out' })); }
      if (i % 2 === 0 || weeks.length <= 8) {
        var lab = PF.svg('text', { x: cx, y: H - 10, class: 'pf-axis', 'text-anchor': 'middle' });
        lab.textContent = PF.date(w.start, 'short');
        s.appendChild(lab);
      }
      var show = function (ev) {
        var b = ev.target.getBoundingClientRect ? ev.target.getBoundingClientRect() : null;
        tp.show('<b>' + PF.esc(PF.date(w.start)) + ' – ' + PF.esc(PF.date(PF.addDays(w.start, 6))) + '</b><br>' + PF.esc(t('cf_out')) + ': ' + PF.esc(PF.money(w.out, r.currency)) +
          (w.in ? '<br>' + PF.esc(t('cf_in')) + ': ' + PF.esc(PF.money(w.in, r.currency)) : '') + '<br>' + PF.esc(t('cf_balance')) + ': <b>' + PF.esc(PF.money(w.net, r.currency)) + '</b>',
        ev.clientX || (b ? b.left + b.width / 2 : 0), ev.clientY || (b ? b.top : 0));
        g.classList.add('on');
      };
      g.addEventListener('mousemove', show);
      g.addEventListener('focus', show);
      g.addEventListener('mouseleave', function () { tp.hide(); g.classList.remove('on'); });
      g.addEventListener('blur', function () { tp.hide(); g.classList.remove('on'); });
      s.appendChild(g);
      pts.push([cx, y(w.net)]);
    });
    pts.unshift([L, y(0)]);
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    s.appendChild(PF.svg('path', { d: d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + y(0).toFixed(1) + ' Z', class: 'pf-rw-area', fill: 'url(#pf-rw-area)' }));
    var line = PF.svg('path', { d: d, class: 'pf-rw-line' });
    s.appendChild(line);
    var last = pts[pts.length - 1];
    s.appendChild(PF.svg('circle', { cx: last[0], cy: last[1], r: 5, class: 'pf-rw-dot' }));
    host.appendChild(s);
    try { var len = line.getTotalLength(); line.style.setProperty('--len', len); } catch (e) { /* not rendered yet */ }
  }

  var KIND_ICON = { bill: 'file', overdue: 'bell', expected: 'repeat', income: 'paid', cancel_by: 'calendar' };

  function eventRow(e, r, c, i) {
    var d = PF.parseDate(e.date);
    var color = e.kind === 'income' ? 'var(--pf-ok)' : (e.kind === 'overdue' ? 'var(--pf-bad)' : (e.kind === 'cancel_by' ? 'var(--pf-warn)' : 'hsl(' + PF.hue(e.correspondent) + ' 70% 50%)'));
    var amount = e.kind === 'cancel_by' ? h('span', { class: 'pf-ev-amt save', text: t('cf_save_year', { v: PF.moneyShort(e.yearly || 0, r.currency) }) })
      : h('b', { class: 'pf-ev-amt' + (e.kind === 'income' ? ' in' : ''), text: (e.kind === 'income' ? '+' : '−') + PF.money(e.amount, r.currency).replace(/^-/, '') });
    return h('button', { type: 'button', class: 'pf-ev k-' + e.kind + (e.certain ? '' : ' maybe'), style: { '--c': color, animationDelay: (i * 35) + 'ms' }, onclick: function () {
      if (e.docId) { c.openDoc(e.docId); } else if (e.itemId) { c.go('subscriptions'); }
    } },
      h('span', { class: 'pf-ev-date' }, h('b', { text: String(d.getUTCDate()) }), h('small', { text: PF.date(e.date, 'mon') })),
      h('span', { class: 'pf-ev-ico' }, PF.icon(KIND_ICON[e.kind] || 'file', 15)),
      h('span', { class: 'pf-ev-main' }, h('b', { text: e.correspondent || '—' }), h('small', { text: (e.kind === 'overdue' ? PF.relDue(e.date, r.today) : t('cf_k_' + e.kind)) + (e.kind === 'expected' && e.variable ? ' · ' + t('cf_approx') : '') })),
      amount);
  }

  function savingsCard(r, c) {
    var card = h('section', { class: 'pf-card pf-save-card' }, h('h3', null, PF.icon('sparkle', 16), ' ', t('cf_savings')));
    if (!r.savings.length) {
      card.appendChild(h('p', { class: 'pf-sub', text: t('cf_savings_none') }));
      return card;
    }
    var total = h('b', { class: 'pf-save-total', text: '0' });
    card.appendChild(h('p', { class: 'pf-save-lead' }, t('cf_savings_lead'), ' ', total, ' ', h('span', { class: 'pf-muted', text: t('cf_per_year') })));
    PF.countUp(total, r.totals.savings, function (v) { return PF.money(Math.round(v), r.currency); });
    var ul = h('ul', { class: 'pf-save-list' });
    r.savings.forEach(function (s, i) {
      ul.appendChild(h('li', { style: { animationDelay: (i * 70) + 'ms' } },
        h('span', { class: 'pf-avatar', style: { background: 'hsl(' + PF.hue(s.correspondent) + ' 70% 48%)' }, text: PF.initials(s.correspondent) }),
        h('span', { class: 'pf-save-main' }, h('b', { text: s.correspondent }), h('small', { text: s.kind === 'price_up' ? t('cf_save_up', { pct: String(s.pct).replace('.', PF.lang === 'en' ? '.' : ','), date: PF.date(s.date) }) : t('cf_save_cancel', { date: PF.date(s.date) }) })),
        h('span', { class: 'pf-save-amt', text: '−' + PF.moneyShort(s.yearly, r.currency) }),
        h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', onclick: function () { PF.cancelWizard(s.itemId, function () { c.go('cashflow'); }); } }, PF.icon('mail', 14), t('cancel_write'))));
    });
    card.appendChild(ul);
    return card;
  }

  PF.views.cashflow = function (main, c, days) {
    days = days || 90;
    var chips = h('div', { class: 'pf-chips' }, [30, 90, 180].map(function (d) {
      return h('button', { type: 'button', class: 'pf-chip' + (d === days ? ' on' : ''), 'aria-pressed': d === days ? 'true' : 'false', text: t('cf_days', { n: d }), onclick: function () { main.innerHTML = ''; PF.views.cashflow(main, c, d); } });
    }));
    main.appendChild(c.section(t('cf_title'), t('cf_sub'), [chips]));
    main.appendChild(h('a', { class: 'pf-pr-cta', href: '#insights/payrun' }, h('span', { class: 'pf-pr-cta-ico' }, PF.icon('bank', 20)), h('span', { class: 'pf-pr-cta-t' }, h('b', { text: t('pr_cta') }), h('small', { text: t('pr_cta_d') })), h('span', { class: 'pf-pr-cta-go' }, t('pr_cta_go'), PF.icon('arrowup', 14))));
    var host = h('div');
    main.appendChild(host);
    var sk = skeleton(host, 2);
    PF.api('GET', '/api/cashflow?days=' + days).then(function (r) {
      sk.remove();
      var hasHistory = r.history.out.some(function (v) { return v > 0; });
      if (!r.events.length && !hasHistory) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('money'), h('h3', { text: t('cf_empty') }), h('p', { class: 'pf-sub', text: t('cf_empty_text') })));
        return;
      }
      PF.kpis(host, [
        { icon: 'paid', value: r.totals.out30, label: t('cf_out30'), fmt: function (v) { return PF.money(Math.round(v), r.currency); }, cls: r.totals.overdue ? 'hot' : '' },
        { icon: 'calendar', value: r.totals.out90, label: t('cf_outN', { n: r.days }), fmt: function (v) { return PF.moneyShort(v, r.currency); } },
        { icon: 'arrowup', value: r.totals.in90, label: t('cf_inN', { n: r.days }), fmt: function (v) { return PF.moneyShort(v, r.currency); }, cls: 'ok' },
        { icon: 'repeat', value: r.totals.fixedShare == null ? 0 : r.totals.fixedShare * 100, label: t('cf_fixed_share', { v: PF.moneyShort(r.totals.fixedMonthly, r.currency) }), fmt: function (v) { return Math.round(v) + ' %'; } }
      ]);
      if (r.totals.overdue > 0) {
        host.appendChild(h('div', { class: 'pf-note warn pf-pulse' }, PF.icon('bell', 16), h('span', { text: t('cf_overdue', { v: PF.money(r.totals.overdue, r.currency) }) })));
      }
      var grid = h('div', { class: 'pf-cf-grid' });
      var chartCard = h('section', { class: 'pf-card pf-cf-runway' }, h('div', { class: 'pf-card-head' }, h('h3', { text: t('cf_runway') }),
        h('span', { class: 'pf-rw-legend' }, h('i', { class: 'in' }), t('cf_in'), h('i', { class: 'out' }), t('cf_out'), h('i', { class: 'line' }), t('cf_balance'))));
      var chartHost = h('div');
      chartCard.appendChild(chartHost);
      var left = h('div', { class: 'pf-cf-left' }, chartCard, savingsCard(r, c));
      grid.appendChild(left);
      var list = h('section', { class: 'pf-card pf-cf-list' }, h('h3', { text: t('cf_upcoming') }));
      var evs = r.events.slice(0, 40), lastWeek = null;
      if (!evs.length) { list.appendChild(h('p', { class: 'pf-sub', text: t('cf_nothing') })); }
      evs.forEach(function (e, i) {
        var wk = e.kind === 'overdue' ? 'overdue' : String(Math.floor(PF.days(r.today, e.date) / 7));
        if (wk !== lastWeek) {
          lastWeek = wk;
          list.appendChild(h('div', { class: 'pf-ev-sep', text: wk === 'overdue' ? t('cf_k_overdue') : (wk === '0' ? t('cf_this_week') : (wk === '1' ? t('cf_next_week') : t('cf_week_of', { d: PF.date(PF.addDays(r.today, 7 * +wk), 'short') }))) }));
        }
        list.appendChild(eventRow(e, r, c, i));
      });
      grid.appendChild(list);
      host.appendChild(grid);
      runway(chartHost, r);

      var lower = h('div', { class: 'pf-cf-lower' });
      var hist = h('section', { class: 'pf-card' }, h('div', { class: 'pf-card-head' }, h('h3', { text: t('cf_history') }), h('span', { class: 'pf-muted', text: t('cf_avg', { v: PF.money(r.totals.avgOut, r.currency) }) })));
      var hh = h('div');
      hist.appendChild(hh);
      lower.appendChild(hist);
      PF.charts.stacked(hh, { months: r.history.months, currency: r.currency, series: [{ name: t('cf_fixed'), values: r.history.fixed, total: sum(r.history.fixed) }, { name: t('cf_variable'), values: r.history.variable, total: sum(r.history.variable) }] }, { label: t('cf_history') });
      if (r.topSenders.length) {
        var max = r.topSenders[0].total || 1;
        lower.appendChild(h('section', { class: 'pf-card' }, h('h3', { text: t('cf_top') }), h('ul', { class: 'pf-ranked' }, r.topSenders.map(function (s, i) {
          return h('li', null, h('button', { type: 'button', onclick: function () { c.S.filters = { correspondent: s.name }; c.go('archive'); } },
            h('span', { class: 'pf-avatar', style: { background: 'hsl(' + PF.hue(s.name) + ' 70% 45%)' }, text: PF.initials(s.name) }),
            h('span', { class: 'pf-rk-main' }, h('span', { class: 'pf-rk-name', text: s.name }), h('span', { class: 'pf-rk-track' }, h('span', { class: 'pf-rk-bar', style: { width: (100 * s.total / max) + '%', animationDelay: (i * 60) + 'ms', background: 'hsl(' + PF.hue(s.name) + ' 70% 55%)' } }))),
            h('span', { class: 'pf-rk-val' }, h('b', { text: PF.moneyShort(s.total, r.currency) }))));
        }))));
      }
      host.appendChild(lower);
    }).catch(function (e) { sk.remove(); c.fail(e); });
  };

  /* ---------------- cancellation assistant ---------------- */
  PF.CANCEL_STATUS = { sent: 'mail', confirmed: 'check', ended: 'check', no_reply: 'bell', billed_after: 'bell' };

  PF.cancelBadge = function (tr) {
    if (!tr) { return null; }
    return h('span', { class: 'pf-cxl s-' + tr.status, title: tr.path || '' }, PF.icon(PF.CANCEL_STATUS[tr.status] || 'mail', 13),
      t('cx_st_' + tr.status, { d: PF.date(tr.confirmedAt || tr.sentAt), n: tr.daysSinceSent }));
  };

  PF.cancelWizard = function (itemId, onDone) {
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }));
    var box = h('div', { class: 'pf-modal pf-cx', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('cancel_title') });
    wrap.appendChild(box);
    var close = function () { PF.animate(box, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 160 }).then(function () { wrap.remove(); }); };
    wrap.firstChild.addEventListener('click', close);
    wrap.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); } });
    box.appendChild(h('div', { class: 'pf-loading' }, h('span', { class: 'pf-logo' }, h('i'), h('i'), h('i'))));
    document.body.appendChild(wrap);
    PF.api('GET', '/api/cancel/' + itemId).then(function (d) {
      box.innerHTML = '';
      var x = JSON.parse(JSON.stringify(d.input));
      var preview = h('div', { class: 'pf-letter', 'aria-live': 'polite' });
      var input = function (val, onInput, attrs) {
        var i = h('input', Object.assign({ type: 'text', class: 'pf-input', value: val || '' }, attrs || {}));
        i.addEventListener('input', function () { onInput(i.value); draw(); });
        return i;
      };
      var area = function (lines, onInput, label) {
        var a = h('textarea', { class: 'pf-input pf-area', rows: 3, 'aria-label': label });
        a.value = (lines || []).join('\n');
        a.addEventListener('input', function () { onInput(a.value.split('\n')); draw(); });
        return a;
      };
      var REFS = ['customer', 'contract', 'policy', 'phone', 'meter'];
      var refInputs = REFS.map(function (k) {
        return h('label', { class: 'pf-set' }, h('small', { text: t('cx_ref_' + k) }), input(x.refs[k], function (v) { if (v) { x.refs[k] = v; } else { delete x.refs[k]; } }));
      });
      var eff = h('input', { type: 'date', class: 'pf-input', value: x.effective || '' });
      eff.addEventListener('input', function () { x.effective = eff.value || null; draw(); });
      var lang = h('select', { class: 'pf-input' }, ['de', 'it', 'en'].map(function (l) { return h('option', { value: l, selected: l === x.lang, text: { de: 'Deutsch', it: 'Italiano', en: 'English' }[l] }); }));
      lang.addEventListener('change', function () { x.lang = lang.value; draw(); });
      var up = h('input', { type: 'checkbox', class: 'pf-switch', checked: x.reason === 'price_up', 'aria-label': t('cx_price_up') });
      up.addEventListener('change', function () { x.reason = up.checked ? 'price_up' : null; draw(); });
      var esc = PF.esc;
      function draw() {
        // the same wording as lib/Domain/Cancellation.php, rendered by the server on save; the preview mirrors the structure
        var refs = REFS.filter(function (k) { return x.refs[k]; }).map(function (k) { return t('cx_ref_' + k) + ': ' + x.refs[k]; });
        preview.innerHTML = '<div class="pf-l-from">' + [x.sender.name].concat(x.sender.lines || []).filter(Boolean).map(esc).join('<br>') + '</div>' +
          '<div class="pf-l-to">' + [x.recipient.name].concat(x.recipient.lines || []).filter(Boolean).map(esc).join('<br>') + '</div>' +
          '<div class="pf-l-date">' + esc((x.place ? x.place + ', ' : '') + PF.date(x.today, 'long', x.lang)) + '</div>' +
          '<div class="pf-l-subj">' + esc(t('cx_subject_' + x.lang)) + (x.reason === 'price_up' ? ' · ' + esc(t('cx_price_up')) : '') + '</div>' +
          (refs.length ? '<div class="pf-l-refs">' + refs.map(esc).join('<br>') + '</div>' : '') +
          '<p>' + esc(x.effective ? t('cx_body_' + x.lang, { d: PF.date(x.effective, 'long', x.lang) }) : t('cx_body_asap_' + x.lang)) + '</p>' +
          '<p class="pf-muted">' + esc(t('cx_body_confirm')) + '</p>' +
          '<div class="pf-l-sign">' + esc(x.sender.name) + '</div>';
      }
      var c0 = d.item.contract || {};
      var facts = h('div', { class: 'pf-cx-facts' },
        h('span', null, h('small', { text: t('subs_year') }), h('b', { text: PF.moneyShort(d.item.yearly, d.item.currency) })),
        c0.cancelBy ? h('span', { class: 'u-' + PF.urgency(c0.cancelBy, x.today) }, h('small', { text: t('cx_cancel_by') }), h('b', { text: PF.date(c0.cancelBy) })) : null,
        c0.end ? h('span', null, h('small', { text: t('cx_ends') }), h('b', { text: PF.date(c0.end) })) : null,
        d.item.priceUp && d.item.lastChange ? h('span', { class: 'up' }, h('small', { text: t('price_up') }), h('b', { text: '+' + String(d.item.lastChange.pct).replace('.', PF.lang === 'en' ? '.' : ',') + ' %' })) : null);
      var send = h('button', { type: 'button', class: 'pf-btn pf-btn-primary' }, PF.icon('download', 16), t('cx_create'));
      send.addEventListener('click', function () {
        send.disabled = true;
        send.classList.add('busy');
        PF.api('POST', '/api/cancel/' + itemId, { sender: x.sender, recipient: x.recipient, refs: x.refs, effective: x.effective || '', lang: x.lang, place: x.place || '', priceUp: x.reason === 'price_up' }).then(function (r) {
          box.innerHTML = '';
          var url = root.OC && root.OC.linkToRemote ? root.OC.linkToRemote('dav') + '/files/' + encodeURIComponent((root.OC.getCurrentUser && root.OC.getCurrentUser().uid) || '') + r.file.path.split('/').map(encodeURIComponent).join('/') : null;
          box.appendChild(h('div', { class: 'pf-cx-done' },
            h('div', { class: 'pf-cx-env', 'aria-hidden': 'true' }, h('i'), h('b')),
            h('h2', { text: t('cx_done') }), h('p', { class: 'pf-sub', text: t('cx_done_text', { path: r.file.path }) }),
            h('ol', { class: 'pf-cx-steps' }, h('li', { text: t('cx_step1') }), h('li', { text: t('cx_step2') }), h('li', { text: t('cx_step3') })),
            h('div', { class: 'pf-modal-actions' },
              h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { if (navigator.clipboard) { navigator.clipboard.writeText(r.letter.text).then(function () { PF.toast(t('cx_copied')); }); } } }, PF.icon('file', 15), t('cx_copy')),
              url ? h('a', { class: 'pf-btn', href: url, download: r.file.name }, PF.icon('download', 15), t('download')) : null,
              h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { close(); if (onDone) { onDone(r); } } }, PF.icon('check', 15), t('done')))));
          PF.confetti(null, null, 40);
        }).catch(function (e) { send.disabled = false; send.classList.remove('busy'); PF.toast(t('err') + (e && e.message ? ' (' + e.message + ')' : ''), null, null, 'err'); });
      });
      var placeIn = input(x.place, function (v) { x.place = v; }, { placeholder: t('cx_place') });
      box.appendChild(h('div', { class: 'pf-cx-head' }, h('span', { class: 'pf-avatar big', style: { background: 'hsl(' + PF.hue(d.item.correspondent) + ' 70% 48%)' }, text: PF.initials(d.item.correspondent) }),
        h('div', null, h('h2', { text: t('cancel_title') }), h('p', { class: 'pf-sub', text: d.item.correspondent })),
        h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close'), onclick: close }, PF.icon('close', 20))));
      if (d.tracking) { box.appendChild(h('div', { class: 'pf-note' }, PF.cancelBadge(d.tracking), h('span', { text: t('cx_again') }))); }
      box.appendChild(facts);
      box.appendChild(h('div', { class: 'pf-cx-body' },
        h('div', { class: 'pf-cx-form' },
          h('fieldset', null, h('legend', { text: t('cx_from') }), input(x.sender.name, function (v) { x.sender.name = v; }, { 'aria-label': t('cx_from') }), area(x.sender.lines, function (l) { x.sender.lines = l; }, t('cx_from')), placeIn),
          h('fieldset', null, h('legend', { text: t('cx_to') }), input(x.recipient.name, function (v) { x.recipient.name = v; }, { 'aria-label': t('cx_to') }), area(x.recipient.lines, function (l) { x.recipient.lines = l; }, t('cx_to'))),
          h('fieldset', { class: 'pf-cx-refs' }, h('legend', { text: t('cx_refs') }), refInputs),
          h('fieldset', null, h('legend', { text: t('cx_when') }), h('label', { class: 'pf-set' }, h('small', { text: t('cx_effective') }), eff),
            h('label', { class: 'pf-set' }, h('small', { text: t('cx_lang') }), lang),
            h('label', { class: 'pf-set-row' }, up, h('span', { text: t('cx_price_up_long') })))),
        h('div', { class: 'pf-cx-preview' }, h('div', { class: 'pf-letter-paper' }, preview), h('p', { class: 'pf-muted pf-cx-hint', text: t('cx_hint') }))));
      box.appendChild(h('div', { class: 'pf-modal-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: close }), send));
      draw();
      PF.animate(box, [{ opacity: 0, transform: 'translateY(16px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      var f = box.querySelector('input');
      if (f) { f.focus(); }
    }).catch(function (e) { wrap.remove(); PF.toast(t('err') + (e && e.message ? ' (' + e.message + ')' : ''), null, null, 'err'); });
  };

  /* ---------------- e-invoice details in the document sheet ---------------- */
  PF.einvoiceBlock = function (doc) {
    var e = doc.fields && doc.fields.einvoice;
    if (!e) { return null; }
    var cur = e.currency || 'EUR';
    var m = function (v) { return v == null ? '' : PF.money(v, cur); };
    var qty = function (q) { return String(Math.round(q * 1000) / 1000).replace('.', PF.lang === 'en' ? '.' : ','); };
    var rows = (e.lines || []).map(function (l, i) {
      return h('tr', { style: { animationDelay: (i * 40) + 'ms' } }, h('td', { text: l.name }), h('td', { class: 'n', text: qty(l.qty) + (l.unit && l.unit !== 'C62' && l.unit !== 'H87' ? ' ' + l.unit : '') }), h('td', { class: 'n', text: m(l.price) }), h('td', { class: 'n', text: m(l.total) }));
    });
    var sums = [[t('ei_net'), m(e.net)]].concat((e.taxes || []).map(function (x) { return [t('ei_vat', { r: String(x.rate).replace('.', PF.lang === 'en' ? '.' : ',') }), m(x.amount)]; }), [[t('ei_total'), m(e.payable != null ? e.payable : e.total)]]);
    return h('section', { class: 'pf-einv' },
      h('div', { class: 'pf-einv-head' }, h('span', { class: 'pf-einv-badge' }, PF.icon('shield', 14), e.standard), e.kind === 'credit' ? h('span', { class: 'pf-einv-badge credit', text: t('ei_credit') }) : null,
        h('span', { class: 'pf-muted', text: t('ei_exact') })),
      h('dl', { class: 'pf-einv-meta' },
        e.number ? [h('dt', { text: t('f_invoiceNo') }), h('dd', { text: e.number })] : null,
        e.seller && e.seller.vatId ? [h('dt', { text: t('ei_vatid') }), h('dd', { text: e.seller.vatId })] : null,
        e.period && e.period.from ? [h('dt', { text: t('ei_period') }), h('dd', { text: PF.date(e.period.from) + ' – ' + PF.date(e.period.to) })] : null,
        e.buyerRef ? [h('dt', { text: t('ei_buyer_ref') }), h('dd', { text: e.buyerRef })] : null,
        e.paymentRef ? [h('dt', { text: t('ei_pay_ref') }), h('dd', { text: e.paymentRef })] : null),
      rows.length ? h('div', { class: 'pf-einv-scroll' }, h('table', { class: 'pf-einv-lines' }, h('thead', null, h('tr', null, h('th', { text: t('ei_item') }), h('th', { class: 'n', text: t('ei_qty') }), h('th', { class: 'n', text: t('ei_price') }), h('th', { class: 'n', text: t('ei_sum') }))), h('tbody', null, rows))) : null,
      e.lineCount > (e.lines || []).length ? h('p', { class: 'pf-muted', text: t('ei_more', { n: e.lineCount - e.lines.length }) }) : null,
      h('dl', { class: 'pf-einv-sums' }, sums.map(function (s, i) { return [h('dt', { class: i === sums.length - 1 ? 'tot' : '', text: s[0] }), h('dd', { class: i === sums.length - 1 ? 'tot' : '', text: s[1] })]; })));
  };
})(window);
