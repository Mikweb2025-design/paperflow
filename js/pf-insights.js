/* Paperflow - insight views: subscriptions & contracts radar, warranty wallet, tax package, "ask your documents", pay-by-QR. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h, t = function (k, p) { return PF.t(k, p); };
  PF.views = PF.views || {};

  /* a tiny sparkline that draws itself */
  function spark(values, color, w, hgt) {
    w = w || 140; hgt = hgt || 38;
    var vals = values.filter(function (v) { return v > 0; });
    var s = PF.svg('svg', { viewBox: '0 0 ' + w + ' ' + hgt, class: 'pf-spark-svg', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
    if (vals.length < 2) { return s; }
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), span = Math.max(1, max - min);
    var pts = vals.map(function (v, i) { return [i * (w - 8) / (vals.length - 1) + 4, hgt - 5 - (v - min) / span * (hgt - 12)]; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    s.appendChild(PF.svg('path', { d: d + ' L' + pts[pts.length - 1][0] + ' ' + hgt + ' L' + pts[0][0] + ' ' + hgt + ' Z', fill: color, opacity: '.12' }));
    s.appendChild(PF.svg('path', { d: d, fill: 'none', stroke: color, 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'pf-spark-line', pathLength: '1' }));
    var last = pts[pts.length - 1];
    s.appendChild(PF.svg('circle', { cx: last[0], cy: last[1], r: 3.5, fill: color, class: 'pf-spark-dot' }));
    return s;
  }
  PF.spark = spark;

  function kpis(host, list) {
    var row = h('div', { class: 'pf-kpis pf-kpis-' + list.length });
    list.forEach(function (k, i) {
      var n = h('b', { class: 'pf-kpi-n', text: '0' });
      row.appendChild(h(k.onClick ? 'button' : 'div', { class: 'pf-kpi k' + (i + 1) + (k.cls ? ' ' + k.cls : ''), type: k.onClick ? 'button' : null, onclick: k.onClick || null },
        h('span', { class: 'pf-kpi-ico' }, PF.icon(k.icon, 18)), n, h('span', { class: 'pf-kpi-l', text: k.label })));
      PF.countUp(n, k.value, k.fmt);
    });
    host.appendChild(row);
  }
  PF.kpis = kpis;

  /* ---------------- subscriptions & contracts radar ---------------- */
  PF.views.subscriptions = function (main, c) {
    main.appendChild(c.section(t('subs_title'), t('subs_sub')));
    var host = h('div');
    main.appendChild(host);
    var sk = PF.skeleton ? PF.skeleton(host, 1) : null;
    PF.api('GET', '/api/subscriptions').then(function (r) {
      if (sk) { sk.remove(); }
      if (!r.items.length) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('rules'), h('h3', { text: t('subs_empty') }), h('p', { class: 'pf-sub', text: t('subs_empty_text') })));
        return;
      }
      var cur = r.currency;
      kpis(host, [
        { icon: 'repeat', value: r.totals.monthly, label: t('subs_monthly'), fmt: function (v) { return PF.money(Math.round(v), cur); } },
        { icon: 'calendar', value: r.totals.yearly, label: t('subs_yearly'), fmt: function (v) { return PF.moneyShort(v, cur); } },
        { icon: 'arrowup', value: r.totals.increases || 0, label: t('subs_increases'), cls: r.totals.increases ? 'alarm' : '' },
        { icon: 'bell', value: r.totals.cancelSoon || 0, label: t('subs_cancel_soon'), cls: r.totals.cancelSoon ? 'hot' : '' }
      ]);
      Object.keys(r.cancellations || {}).forEach(function (k) {
        var x = r.cancellations[k];
        if (x.status === 'no_reply' || x.status === 'billed_after') { r.alerts = (r.alerts || []).concat([{ kind: 'cx_' + x.status, correspondent: x.correspondent, date: x.sentAt, days: x.daysSinceSent }]); }
      });
      if (r.alerts && r.alerts.length) {
        var al = h('div', { class: 'pf-alerts' });
        r.alerts.forEach(function (a, i) {
          al.appendChild(h('div', { class: 'pf-alert k-' + a.kind, style: { animationDelay: (i * 80) + 'ms' } },
            h('span', { class: 'pf-alert-ico' }, PF.icon(a.kind === 'price_up' ? 'arrowup' : (a.kind === 'missing' ? 'review' : (a.kind.indexOf('cx_') === 0 ? 'mail' : 'bell')), 18)),
            h('span', { text: t('alert_' + a.kind, { name: a.correspondent, pct: a.pct != null ? String(a.pct).replace('.', PF.lang === 'en' ? '.' : ',') : '', date: a.date ? PF.date(a.date) : '', n: a.days != null ? a.days : '' }) })));
        });
        host.appendChild(al);
      }
      var grid = h('div', { class: 'pf-subs' });
      r.items.forEach(function (it, i) {
        var color = 'hsl(' + PF.hue(it.correspondent) + ' 70% 52%)';
        var change = it.lastChange || null;
        var up = it.priceUp && change;
        var contract = it.contract || null;
        var cancel = contract && contract.cancelBy ? contract.cancelBy : null;
        var urg = cancel ? PF.urgency(cancel, r.today) : null;
        var card = h('button', { type: 'button', class: 'pf-sub-card' + (up ? ' up' : ''), style: { '--c': color, animationDelay: (i * 70) + 'ms' }, onclick: function () { c.S.filters = { correspondent: it.correspondent }; c.go('archive'); } },
          h('div', { class: 'pf-sub-top' },
            h('span', { class: 'pf-avatar', style: { background: color }, text: PF.initials(it.correspondent) }),
            h('span', { class: 'pf-sub-name' }, h('b', { text: it.correspondent }), h('span', { class: 'pf-period', text: t('period_' + it.period) })),
            up ? h('span', { class: 'pf-up', title: t('price_up') }, PF.icon('arrowup', 14), '+' + String(change.pct).replace('.', PF.lang === 'en' ? '.' : ',') + ' %') : null),
          h('div', { class: 'pf-sub-amt' }, h('b', { text: PF.money(it.lastAmount != null ? it.lastAmount : it.amount, it.currency) }), h('span', { text: t('per_' + it.period) })),
          spark((it.trend && it.trend.values) || (it.history || []).map(function (x) { return x.amount; }), color, 220, 44),
          h('div', { class: 'pf-sub-foot' },
            h('span', null, h('small', { text: t('subs_year') }), h('b', { text: PF.moneyShort(it.yearly, it.currency) })),
            h('span', null, h('small', { text: t('subs_next') }), h('b', { text: it.next ? PF.date(it.next, 'short') : '—' })),
            cancel ? h('span', { class: 'pf-cancel u-' + urg }, h('small', { text: t('kind_cancellation') }), h('b', { text: PF.date(cancel) })) : h('span', null, h('small', { text: t('subs_bills') }), h('b', { text: String(it.count) }))));
        var tr = r.cancellations && r.cancellations[it.id];
        var soon = urg === 'urgent' || urg === 'soon' || urg === 'overdue';
        var reload = function () { main.innerHTML = ''; PF.views.subscriptions(main, c); };
        var actions = h('div', { class: 'pf-sub-actions' }, tr ? PF.cancelBadge(tr) : null,
          tr && (tr.status === 'sent' || tr.status === 'no_reply') ? h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('cx_mark_confirmed'), title: t('cx_mark_confirmed'), onclick: function () {
            PF.api('POST', '/api/cancel/' + it.id + '/confirm', { confirmed: true }).then(function () { PF.toast(t('cx_marked')); reload(); }).catch(c.fail);
          } }, PF.icon('check', 16)) : null,
          tr ? h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('cx_withdraw'), title: t('cx_withdraw'), onclick: function () {
            if (confirm(t('cx_withdraw_q'))) { PF.api('DELETE', '/api/cancel/' + it.id).then(reload).catch(c.fail); }
          } }, PF.icon('undo', 15)) : null,
          !tr && it.status !== 'ended' ? h('button', { type: 'button', class: 'pf-btn pf-btn-s' + (soon || up ? ' pf-btn-primary' : ''), onclick: function () { PF.cancelWizard(it.id, reload); } }, PF.icon('mail', 14), t('cancel_write')) : null);
        grid.appendChild(h('div', { class: 'pf-sub-wrap' + (tr ? ' cx cx-' + tr.status : ''), style: { animationDelay: (i * 70) + 'ms' } }, card, actions));
      });
      host.appendChild(grid);
    }).catch(c.fail);
  };

  /* ---------------- warranty wallet ---------------- */
  function ring(remaining, status) {
    var R = 34, C = 2 * Math.PI * R;
    var s = PF.svg('svg', { viewBox: '0 0 84 84', class: 'pf-ring s-' + status, 'aria-hidden': 'true' });
    s.appendChild(PF.svg('circle', { cx: 42, cy: 42, r: R, class: 'pf-ring-bg', 'stroke-width': 8, fill: 'none' }));
    var arc = PF.svg('circle', { cx: 42, cy: 42, r: R, class: 'pf-ring-fg', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round', transform: 'rotate(-90 42 42)', 'stroke-dasharray': (C * Math.max(0.001, remaining)) + ' ' + C });
    arc.style.setProperty('--len', String(C * remaining));
    s.appendChild(arc);
    return s;
  }

  PF.views.warranties = function (main, c) {
    main.appendChild(c.section(t('war_title'), t('war_sub')));
    var host = h('div');
    main.appendChild(host);
    var sk = PF.skeleton ? PF.skeleton(host, 1) : null;
    PF.api('GET', '/api/warranties').then(function (r) {
      if (sk) { sk.remove(); }
      if (!r.items.length) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('shield'), h('h3', { text: t('war_empty') }), h('p', { class: 'pf-sub', text: t('war_empty_text') })));
        return;
      }
      var cnt = r.counts || {};
      kpis(host, [
        { icon: 'shield', value: (cnt.ok || 0) + (cnt.soon || 0) + (cnt.critical || 0), label: t('war_active') },
        { icon: 'bell', value: (cnt.critical || 0) + (cnt.soon || 0), label: t('war_soon'), cls: cnt.critical ? 'alarm' : '' },
        { icon: 'paid', value: r.covered || 0, label: t('war_covered'), fmt: function (v) { return PF.moneyShort(v, r.currency); } }
      ]);
      var grid = h('div', { class: 'pf-wallet' });
      r.items.forEach(function (it, i) {
        var big = h('b', { class: 'pf-ring-n', text: '0' });
        var card = h('button', { type: 'button', class: 'pf-war s-' + it.status, style: { animationDelay: (i * 80) + 'ms' }, onclick: function () { if (it.id) { c.openDoc(it.id); } } },
          h('div', { class: 'pf-ring-wrap' }, ring(it.remaining, it.status), h('span', { class: 'pf-ring-c' }, big, h('small', { text: it.daysLeft < 0 ? t('war_expired') : t('war_days') }))),
          h('div', { class: 'pf-war-body' },
            h('b', { class: 'pf-war-prod', text: it.product || it.seller }),
            h('span', { class: 'pf-muted', text: it.seller }),
            h('span', { class: 'pf-war-dates' }, t('war_bought', { d: PF.date(it.purchased) }), ' · ', h('strong', { text: t('war_until', { d: PF.date(it.end) }) })),
            h('span', { class: 'pf-war-kind', text: t('war_kind_' + it.kind) + (it.amount != null ? ' · ' + PF.money(it.amount, it.currency) : '') })));
        grid.appendChild(card);
        PF.countUp(big, Math.abs(it.daysLeft));
      });
      host.appendChild(grid);
    }).catch(c.fail);
  };

  /* ---------------- tax package ---------------- */
  PF.views.tax = function (main, c, year) {
    var host = h('div');
    main.appendChild(c.section(t('tax_title'), t('tax_sub')));
    main.appendChild(host);
    PF.api('GET', '/api/tax' + (year ? '?year=' + year : '')).then(function (r) {
      var years = h('div', { class: 'pf-chips' }, (r.years.length ? r.years : [r.year]).map(function (y) {
        return h('button', { type: 'button', class: 'pf-chip' + (y === r.year ? ' on' : ''), 'aria-pressed': y === r.year ? 'true' : 'false', text: String(y), onclick: function () { main.innerHTML = ''; PF.views.tax(main, c, y); } });
      }));
      var country = h('select', { class: 'pf-input pf-inline', 'aria-label': t('tax_country') }, ['DE', 'AT', 'IT', 'CH', 'EN'].map(function (x) { return h('option', { value: x, selected: x === r.countrySetting, text: t('country_' + x) }); }));
      country.addEventListener('change', function () { PF.api('POST', '/api/settings', { country: country.value }).then(function () { main.innerHTML = ''; PF.views.tax(main, c, r.year); }).catch(c.fail); });
      var dl = h('a', { class: 'pf-btn pf-btn-hero', href: PF.url('/api/tax/' + r.year + '/package'), download: r.root + '.zip' }, PF.icon('download', 18), h('span', { text: t('tax_download', { y: r.year }) }));
      var send = h('button', { type: 'button', class: 'pf-btn', onclick: function () { PF.ws.shareDialog({ year: r.year, ctx: c }); } }, PF.icon('send', 16), t('ws_c_share'));
      host.appendChild(h('div', { class: 'pf-tax-bar pf-card' }, years, h('label', { class: 'pf-tax-country' }, t('tax_country'), ' ', country), send, dl));
      if (!r.categories.length) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('search'), h('h3', { text: t('tax_empty', { y: r.year }) }), h('p', { class: 'pf-sub', text: t('tax_empty_text') })));
        return;
      }
      var total = h('b', { class: 'pf-tax-total', text: '0' });
      PF.countUp(total, r.total, function (v) { return PF.money(Math.round(v), r.currency); });
      var cats = h('div', { class: 'pf-tax-cats' });
      var max = Math.max.apply(null, r.categories.map(function (x) { return x.total; }).concat([1]));
      r.categories.forEach(function (cat, i) {
        var color = PF.SERIES[i % PF.SERIES.length];
        var files = r.files.filter(function (f) { return f.category === cat.key; });
        var list = h('ul', { class: 'pf-tax-docs' }, files.map(function (f) {
          return h('li', null, h('button', { type: 'button', class: 'pf-link', onclick: function () { if (f.id) { c.openDoc(f.id); } } }, f.date + ' · ' + (f.correspondent || '')), h('span', { text: f.amount != null ? PF.money(f.amount, f.currency) : '' }));
        }));
        cats.appendChild(h('details', { class: 'pf-tax-cat', style: { '--c': color, animationDelay: (i * 70) + 'ms' }, open: i < 2 },
          h('summary', null,
            h('span', { class: 'pf-tax-l' }, h('i'), h('b', { text: cat.label }), h('small', { text: t('n_docs', { n: cat.count }) })),
            h('span', { class: 'pf-tax-track' }, h('span', { class: 'pf-tax-fill', style: { width: Math.max(2, 100 * cat.total / max) + '%' } })),
            h('b', { class: 'pf-tax-sum', text: PF.money(cat.total, r.currency) })),
          cat.note ? h('p', { class: 'pf-muted pf-tax-note', text: cat.note }) : null, list));
      });
      host.appendChild(h('div', { class: 'pf-tax-grid' },
        h('section', { class: 'pf-card pf-tax-hero' }, h('span', { class: 'pf-muted', text: t('tax_total', { y: r.year }) }), total, h('p', { class: 'pf-sub', text: t('tax_hint', { n: r.files.filter(function (f) { return f.id; }).length }) }),
          h('ul', { class: 'pf-tax-zip' }, [t('tax_zip_1'), t('tax_zip_2'), t('tax_zip_3')].map(function (x) { return h('li', null, PF.icon('check', 15), x); }))),
        h('section', { class: 'pf-card' }, cats)));
    }).catch(c.fail);
  };

  /* ---------------- ask your documents ---------------- */
  PF.looksLikeQuestion = function (q) {
    q = String(q || '').trim().toLowerCase();
    return /\?$/.test(q) || /^(wie|wann|was|wo|welche|wieviel|how|when|what|which|show|quanto|quando|quale|quali|cosa|mostra|dimmi)\b/.test(q);
  };

  PF.askBox = function (main, c) {
    var input = h('input', { type: 'text', class: 'pf-ask-in', placeholder: t('ask_ph'), 'aria-label': t('ask_ph'), value: c.S.ask || '' });
    var out = h('div', { class: 'pf-ask-out', 'aria-live': 'polite' });
    var send = function (q) {
      q = String(q || input.value).trim();
      if (!q) { return; }
      input.value = q;
      out.innerHTML = '';
      var bubble = h('div', { class: 'pf-ask-answer thinking' }, h('span', { class: 'pf-dots' }, h('i'), h('i'), h('i')));
      out.appendChild(bubble);
      PF.api('POST', '/api/ask', { q: q }).then(function (r) {
        bubble.className = 'pf-ask-answer' + (r.ok ? '' : ' unsure');
        bubble.innerHTML = '';
        var txt = h('p', { class: 'pf-ask-text' });
        bubble.appendChild(h('span', { class: 'pf-ask-ico' }, PF.icon('sparkle', 18)));
        bubble.appendChild(txt);
        PF.typewriter(txt, r.aiText || r.text, 12).then(function () {
          if (r.chart && r.chart.values && r.chart.values.length) { bubble.appendChild(miniChart(r.chart, r.currency)); }
          if (r.items && r.items.length) {
            var list = h('div', { class: 'pf-ask-items' });
            r.items.slice(0, 8).forEach(function (it, i) {
              list.appendChild(h('button', { type: 'button', class: 'pf-ask-item', style: { animationDelay: (i * 50) + 'ms' }, onclick: function () { if (it.id) { c.openDoc(it.id); } } },
                h('span', { class: 'pf-type-chip', style: { '--c': PF.typeColor(it.type) } }, PF.icon(PF.typeIcon(it.type || 'other'), 12), h('span', { text: PF.typeLabel(it.type || 'other') })), h('b', { text: it.correspondent || '' }),
                h('span', { class: 'pf-muted', text: (it.date ? PF.date(it.date) : '') + (it.due ? ' · ' + PF.date(it.due) : '') }), h('span', { class: 'pf-doc-amt', text: it.amount != null ? PF.money(it.amount, it.currency) : '' })));
            });
            bubble.appendChild(list);
          }
        });
      }).catch(c.fail);
    };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { send(); } });
    var ex = h('div', { class: 'pf-ask-ex' }, [t('ask_ex1'), t('ask_ex2'), t('ask_ex3')].map(function (q) { return h('button', { type: 'button', class: 'pf-chip', text: q, onclick: function () { send(q); } }); }));
    var box = h('section', { class: 'pf-ask' },
      h('div', { class: 'pf-ask-row' }, h('span', { class: 'pf-ask-ico big' }, PF.icon('ask', 20)), input, h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { send(); } }, t('ask_go'))),
      ex, out);
    main.appendChild(box);
    if (c.S.ask) { var q0 = c.S.ask; c.S.ask = null; setTimeout(function () { send(q0); }, 200); }
    return box;
  };

  function miniChart(ch, currency) {
    var vals = ch.values || [], max = Math.max.apply(null, vals.map(function (v) { return Math.abs(v); }).concat([1]));
    var wrap = h('div', { class: 'pf-ask-chart k-' + ch.kind, role: 'img', 'aria-label': (ch.labels || []).join(', ') });
    vals.forEach(function (v, i) {
      var lab = (ch.labels || [])[i] || '';
      var val = ch.unit === 'days' ? v + ' d' : (ch.unit === 'money' || ch.kind === 'bar' ? PF.moneyShort(v, ch.currency || currency) : String(v));
      wrap.appendChild(h('span', { class: 'pf-ask-bar', title: lab + ': ' + val, style: { '--h': Math.max(v ? 6 : 2, 100 * Math.abs(v) / max) + '%', animationDelay: (i * 40) + 'ms' } }, h('i'), h('em', { text: lab.split(' ')[0] })));
    });
    return wrap;
  }

  /* ---------------- pay with one scan (EPC / GiroCode) ---------------- */
  PF.epcBlock = function (doc, onPaid) {
    if (!doc.epc || !doc.epc.svg) { return null; }
    var qr = h('div', { class: 'pf-qr', role: 'img', 'aria-label': t('epc_title') });
    qr.innerHTML = doc.epc.svg; // generated on the server from validated fields only (QrEncoder::toSvg)
    if (root.PFQR && doc.epc.payload && !PF.reduced()) {
      try { qr.innerHTML = ''; root.PFQR.render(qr, root.PFQR.encode(doc.epc.payload, 'M'), { scale: 5, duration: 900, animate: true }).catch(function () { qr.innerHTML = doc.epc.svg; }); } catch (e) { qr.innerHTML = doc.epc.svg; }
    }
    var f = doc.epc.fields || {};
    return h('section', { class: 'pf-epc' + (doc.urgency === 'overdue' ? ' overdue' : '') },
      h('div', { class: 'pf-epc-qr' }, qr, h('span', { class: 'pf-epc-scan', 'aria-hidden': 'true' })),
      h('div', { class: 'pf-epc-body' },
        h('h3', null, PF.icon('qr', 16), ' ', t('epc_title')),
        h('p', { class: 'pf-muted', text: t('epc_text') }),
        h('dl', { class: 'pf-epc-dl' },
          h('dt', { text: t('epc_to') }), h('dd', { text: f.name || doc.correspondent || '' }),
          h('dt', { text: 'IBAN' }), h('dd', { text: PF.ibanFormat(doc.iban) }),
          h('dt', { text: t('f_amount') }), h('dd', { class: 'pf-epc-amt', text: PF.money(doc.amount, 'EUR') }),
          f.reference || f.text ? h('dt', { text: t('epc_ref') }) : null, f.reference || f.text ? h('dd', { text: f.reference || f.text }) : null),
        doc.due ? h('p', { class: 'pf-epc-due u-' + doc.urgency, text: t('kind_payment') + ': ' + PF.date(doc.due) + ' · ' + PF.relDue(doc.due, doc.today || new Date().toISOString().slice(0, 10)) }) : null,
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: onPaid }, PF.icon('check', 16), t('mark_paid'))));
  };

  /* ---------------- bank statement: bookings click into place on the bills they pay ---------------- */
  PF.statementBlock = function (doc, onChange) {
    var box = h('section', { class: 'pf-stmt' }, h('h3', null, PF.icon('link', 16), ' ', t('stmt_title')), h('p', { class: 'pf-muted', text: t('stmt_loading') }));
    PF.api('GET', '/api/statement/' + doc.id).then(function (r) {
      box.innerHTML = '';
      var debits = r.transactions.filter(function (x) { return x.amount < 0; }).length;
      box.appendChild(h('h3', null, PF.icon('link', 16), ' ', t('stmt_title')));
      box.appendChild(h('p', { class: 'pf-muted', text: t('stmt_sub', { n: r.transactions.length, d: debits, m: r.paid.length }) }));
      var rows = h('div', { class: 'pf-stmt-rows' });
      var row = function (tx, docInfo, state, onAccept) {
        var booking = h('div', { class: 'pf-tx' }, h('span', { class: 'pf-tx-date', text: tx.date ? PF.date(tx.date, 'short') : '' }), h('span', { class: 'pf-tx-text', text: tx.counterparty || tx.text || '' }), h('b', { class: 'pf-tx-amt', text: PF.money(tx.amount, tx.currency || 'EUR') }));
        var bill = docInfo ? h('button', { type: 'button', class: 'pf-bill', onclick: function () { location.hash = '#doc/' + docInfo.id; } }, h('span', { class: 'pf-type-chip', style: { '--c': PF.typeColor(docInfo.type) } }, PF.icon(PF.typeIcon(docInfo.type), 12), h('span', { text: PF.typeLabel(docInfo.type) })), h('b', { text: docInfo.correspondent || docInfo.name }), h('span', { class: 'pf-muted', text: (docInfo.invoiceNo || '') + (docInfo.date ? ' · ' + PF.date(docInfo.date) : '') }), h('b', { class: 'pf-tx-amt', text: PF.money(docInfo.amount, docInfo.currency) })) : h('div', { class: 'pf-bill none', text: t('stmt_none') });
        var btn = onAccept ? h('button', { type: 'button', class: 'pf-btn pf-btn-primary pf-btn-s', onclick: function () { onAccept(el, booking, bill, btn); } }, PF.icon('check', 14), t('stmt_accept')) : null;
        var el = h('div', { class: 'pf-stmt-row ' + state }, booking, h('span', { class: 'pf-stmt-link', 'aria-hidden': 'true' }, PF.icon(state === 'paid' ? 'check' : 'link', 14)), bill, btn);
        rows.appendChild(el);
        return el;
      };
      r.paid.forEach(function (p) { row(p.transaction, p.doc, 'paid'); });
      r.matches.forEach(function (m) {
        var d = r.docs[m.invoiceId];
        row(m.transaction, d, 'proposal c-' + m.confidence, function (el, booking, bill, btn) {
          btn.disabled = true;
          PF.api('POST', '/api/statement/' + doc.id + '/confirm', { docId: m.invoiceId, tx: m.tx }).then(function () {
            // the booking slides onto the bill and clicks into place
            var a = booking.getBoundingClientRect(), b = bill.getBoundingClientRect();
            return PF.animate(booking, [{ transform: 'none' }, { transform: 'translate(' + (b.left - a.left) * 0.85 + 'px, 0) scale(.96)', offset: 0.7 }, { transform: 'translate(' + (b.left - a.left) + 'px, 0) scale(1.04)', offset: 0.85 }, { transform: 'translate(' + (b.left - a.left) + 'px, 0) scale(1)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
          }).then(function () {
            el.className = 'pf-stmt-row paid clicked';
            booking.style.transform = ''; booking.style.opacity = '';
            booking.getAnimations && booking.getAnimations().forEach(function (an) { an.cancel(); });
            btn.remove();
            var rr = el.getBoundingClientRect();
            PF.confetti(rr.left + rr.width * 0.75, rr.top + rr.height / 2, 30);
            PF.toast(t('stmt_paid'));
            if (onChange) { onChange(); }
          }).catch(function () { btn.disabled = false; });
        });
      });
      r.ambiguous.forEach(function (a) {
        var tx = r.transactions[a.tx];
        var el = row(tx, null, 'ambiguous');
        var pick = h('div', { class: 'pf-stmt-pick' }, h('span', { class: 'pf-muted', text: t('stmt_which') }), a.candidates.map(function (id) {
          var d = r.docs[id];
          return h('button', { type: 'button', class: 'pf-chip', text: (d ? (d.correspondent || d.name) + ' ' + PF.date(d.date, 'short') : '#' + id), onclick: function () {
            PF.api('POST', '/api/statement/' + doc.id + '/confirm', { docId: id, tx: a.tx }).then(function () { PF.toast(t('stmt_paid')); el.className = 'pf-stmt-row paid clicked'; pick.remove(); if (onChange) { onChange(); } });
          } });
        }));
        el.appendChild(pick);
      });
      if (!r.paid.length && !r.matches.length && !r.ambiguous.length) { rows.appendChild(h('p', { class: 'pf-muted', text: t('stmt_nothing') })); }
      box.appendChild(rows);
    }).catch(function () { box.querySelector('p').textContent = t('err'); });
    return box;
  };
})(window);
