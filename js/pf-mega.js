/* Paperflow - wiring of the 0.4.0 views: Scanning settings (stacks, separator sheet, phone sharing), Savings Finder, Retention Advisor and the year story. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h, t = function (k, p) { return PF.t(k, p); };
  PF.views = PF.views || {};


  /* ---- "Viewer check": does this browser + proxy show an embedded PDF? Reports the headers seen, so a bug report can be precise */
  function viewerCheck() {
    var out = h('div', { class: 'pf-vc-out', 'aria-live': 'polite' });
    var run = h('button', { type: 'button', class: 'pf-btn', onclick: function () { go(); } }, PF.icon('refresh', 15), t('vc_run'));
    var card = h('section', { class: 'pf-card pf-sc-card pf-viewercheck' }, h('h3', null, PF.icon('eye', 18), ' ', t('vc_title')), h('p', { class: 'pf-muted', text: t('vc_text') }), run, out);
    function go() {
      run.disabled = true; out.innerHTML = ''; out.appendChild(h('p', { class: 'pf-muted', text: t('vc_running') }));
      var url = PF.url('/api/viewer-test'), info = { status: null, type: null, xfo: null, csp: null, verdict: 'pending' };
      var frame = h('iframe', { src: url + '#toolbar=0&navpanes=0', title: t('vc_title'), class: 'pf-vc-frame', tabindex: '-1' });
      var started = Date.now(), loaded = false, headersDone = false, finished = false;
      var conclude = function () {
        if (finished || !headersDone) { return; }
        var acc = false, href = null, empty = false;
        try { var d = frame.contentDocument; acc = !!d; if (d) { href = d.location && d.location.href; empty = !d.body || d.body.children.length === 0; } } catch (e) { acc = false; }
        var v = PF.frameVerdict({ loaded: loaded, accessible: acc, href: href, empty: empty, waited: Date.now() - started, limit: 5000 });
        if (v === 'pending') { return; }
        if (v === 'blocked' && loaded && PF.frameAllowed(info.status, info.type, info.xfo, info.csp)) { v = 'ok'; }
        finished = true; info.verdict = v; run.disabled = false; draw(info, frame);
      };
      fetch(url, { credentials: 'same-origin' }).then(function (r) {
        info.status = r.status; info.type = r.headers.get('content-type'); info.xfo = r.headers.get('x-frame-options'); info.csp = r.headers.get('content-security-policy');
      }).catch(function () { info.status = 0; }).then(function () { headersDone = true; conclude(); });
      frame.addEventListener('load', function () { loaded = true; setTimeout(conclude, 200); });
      out.appendChild(frame);
      setTimeout(function () { headersDone = true; conclude(); }, 5200);
    }
    function reportText(info) {
      var lines = [t('vc_report'), '', '- ' + t('vc_r_embed') + ': ' + t('vc_' + (info.verdict === 'ok' ? 'ok' : (info.verdict === 'slow' ? 'slow' : (info.verdict === 'empty' ? 'empty' : 'blocked')))) + ' (' + info.verdict + ')',
        '- ' + t('vc_r_status') + ': ' + info.status, '- ' + t('vc_r_type') + ': ' + (info.type || t('vc_none')), '- ' + t('vc_r_xfo') + ': ' + (info.xfo || t('vc_none')), '- ' + t('vc_r_csp') + ': ' + (info.csp || t('vc_none')),
        '- ' + t('vc_r_browser') + ': ' + navigator.userAgent, '- Nextcloud: ' + (root.OC && root.OC.config && root.OC.config.versionstring || '?') + ' · Paperflow'];
      return lines.join('\n');
    }
    function draw(info, frame) {
      out.innerHTML = '';
      var ok = info.verdict === 'ok';
      out.appendChild(h('div', { class: 'pf-vc-verdict ' + (ok ? 'ok' : 'bad') }, PF.icon(ok ? 'check' : 'alert', 18), h('b', { text: ok ? t('vc_ok') : t('vc_' + (info.verdict === 'slow' ? 'slow' : (info.verdict === 'empty' ? 'empty' : 'blocked'))) })));
      var rows = [[t('vc_r_status'), String(info.status)], [t('vc_r_type'), info.type || t('vc_none')], [t('vc_r_xfo'), info.xfo || t('vc_none')], [t('vc_r_csp'), info.csp || t('vc_none')], [t('vc_r_browser'), navigator.userAgent]];
      out.appendChild(h('dl', { class: 'pf-vc-rows' }, rows.map(function (r) { return h('div', null, h('dt', { text: r[0] }), h('dd', { text: r[1] })); })));
      var hints = PF.frameHints(info.xfo, info.csp);
      if (hints.length) { hints.forEach(function (x) { out.appendChild(h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t(x.code === 'xfo' ? 'vc_hint_xfo' : 'vc_hint_csp', { v: x.value }) }))); }); }
      else if (ok) { out.appendChild(h('p', { class: 'pf-muted', text: t('vc_hint_ok') })); }
      else if (info.verdict === 'empty') { out.appendChild(h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('vc_hint_empty') }))); }
      var pre = reportText(info);
      out.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { try { navigator.clipboard.writeText(pre); } catch (e) { /* older browsers: the text is shown below */ } PF.toast(t('vc_copied')); } }, PF.icon('copy', 14), t('vc_copy')));
      out.appendChild(h('pre', { class: 'pf-sc-hint pf-vc-pre', text: pre }));
      if (frame) { frame.remove(); }
    }
    return card;
  }

  /* ---------------- settings: scanning ---------------- */
  PF.views.scanning = function (host, c) {
    host.appendChild(c.section(t('sc_title'), t('sc_sub')));
    var wrap = h('div', { class: 'pf-settings pf-scanning' });
    host.appendChild(wrap);
    var configuredScan = c.S.data.phoneScanUrl, scanUrl = configuredScan || new URL(PF.url('/scan'), root.location.href).href;
    var scannerAddress = new URL(scanUrl), qr = h('div', { class: 'pf-scan-qr' });
    var qrUsable = scannerAddress.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(scannerAddress.hostname);
    if (qrUsable) { PFQR.render(qr, PFQR.encode(scanUrl, 'M'), { animate: false, scale: 4, title: t('sc_qr_title') }); }
    var phone = h('section', { class: 'pf-card pf-sc-card' }, h('h3', null, PF.icon('phone', 18), ' ', t('sc_phone')), h('p', { class: 'pf-muted', text: t('sc_phone_text') }),
      h('code', { class: 'pf-scan-address', text: scanUrl }), qrUsable ? qr : null,
      h('p', { class: 'pf-muted', text: t(qrUsable ? (configuredScan ? 'sc_qr_configured' : 'sc_qr_hint') : 'sc_qr_unavailable') }),
      h('a', { class: 'pf-btn', href: scanUrl, target: '_blank', rel: 'noopener' }, PF.icon('camera', 16), t('sc_open_scanner')),
      h('ol', { class: 'pf-sc-steps' }, [t('sc_phone_open'), t('sc_phone_install'), t('sc_phone_use')].map(function (x) { return h('li', { text: x }); })),
      h('p', { class: 'pf-note', text: t('sc_phone_online') }));
    var captureMode = h('select', { class: 'pf-input', 'aria-label': t('sc_capture_default') },
      h('option', { value: 'auto', text: t('sc_capture_auto') }), h('option', { value: 'manual', text: t('sc_capture_manual') }));
    captureMode.value = c.S.data.settings.scanAuto === false ? 'manual' : 'auto';
    captureMode.addEventListener('change', function () {
      var previous = c.S.data.settings.scanAuto !== false;
      captureMode.disabled = true;
      PF.api('POST', '/api/settings', { scanAuto: captureMode.value === 'auto' }).then(function (settings) {
        c.S.data.settings = settings; PF.toast(t('saved'));
      }).catch(function (error) { captureMode.value = previous ? 'auto' : 'manual'; c.fail(error); }).finally(function () { captureMode.disabled = false; });
    });
    phone.appendChild(h('label', { class: 'pf-set' }, h('span', null, h('b', { text: t('sc_capture_default') }), h('small', { class: 'pf-muted', text: t('sc_capture_help') })), captureMode));
    if (!configuredScan && ['localhost', '127.0.0.1', '[::1]'].includes(root.location.hostname)) { phone.appendChild(h('p', { class: 'pf-note warn', text: t('sc_phone_local') })); }
    var share = h('section', { class: 'pf-card pf-sc-card' }, h('h3', null, PF.icon('send', 18), ' ', t('sc_share')), h('p', { class: 'pf-muted', text: t('sc_share_text') }),
      h('ol', { class: 'pf-sc-steps' }, [t('sc_share_1'), t('sc_share_2'), t('sc_share_3')].map(function (x) { return h('li', { text: x }); })),
      h('p', { class: 'pf-note' }, PF.icon('alert', 16), h('span', { text: t('sc_share_ios') })), h('h4', { text: t('sc_ios_title') }), h('p', { class: 'pf-muted', text: t('sc_ios_flow') }), h('p', { class: 'pf-note', text: t('sc_ios_ocr') }));
    var stackBox = h('section', { class: 'pf-card pf-sc-card' }, h('h3', null, PF.icon('copy', 18), ' ', t('sc_stack')), h('p', { class: 'pf-muted', text: t('sc_stack_text') }), h('p', { class: 'pf-note pf-sc-undo' }, PF.icon('undo', 16), h('span', null, t('sp_undo_where') + ' ', h('a', { class: 'pf-link', href: '#inbox', text: t('sp_done_open') }))), h('div', { class: 'pf-sc-stack' }, h('span', { class: 'pf-muted', text: '…' })));
    PF.modules.scanning(wrap, c); wrap.appendChild(stackBox); wrap.appendChild(phone); wrap.appendChild(share); wrap.appendChild(viewerCheck());
    PF.api('GET', '/api/stacks').then(function (s) {
      var body = stackBox.querySelector('.pf-sc-stack');
      body.innerHTML = '';
      body.appendChild(h('div', { class: 'pf-sc-status ' + (s.available ? 'on' : 'off') }, h('i'), h('b', { text: s.available ? t('sc_stack_on') : t('sc_stack_off') }), s.available ? h('span', { class: 'pf-muted', text: s.cutter }) : null));
      if (!s.available) {
        body.appendChild(h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('sc_stack_missing', { tools: s.missing.join(', ') }) })));
        body.appendChild(h('pre', { class: 'pf-sc-hint', text: s.hint }));
      }
      var save = function (patch) { return PF.api('POST', '/api/stacks/settings', patch).then(function () { PF.toast(t('saved')); }).catch(c.fail); };
      var auto = h('input', { type: 'checkbox', class: 'pf-switch', checked: s.auto, disabled: !s.available });
      auto.addEventListener('change', function () { save({ auto: auto.checked }); });
      body.appendChild(h('label', { class: 'pf-set pf-set-row' }, h('span', null, h('b', { text: t('sc_auto') }), h('small', { class: 'pf-muted', text: t('sc_auto_help') })), auto));
      var mode = h('div', { class: 'pf-seg', role: 'radiogroup', 'aria-label': t('sc_mode') });
      ['conservative', 'balanced', 'aggressive'].forEach(function (m) {
        var b = h('button', { type: 'button', role: 'radio', 'aria-checked': s.mode === m ? 'true' : 'false', class: 'pf-seg-b' + (s.mode === m ? ' on' : ''), disabled: !s.available, onclick: function () {
          mode.querySelectorAll('.pf-seg-b').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true'); save({ mode: m });
        } }, h('span', { text: t('sc_mode_' + m) }));
        mode.appendChild(b);
      });
      body.appendChild(h('div', { class: 'pf-set' }, h('b', { text: t('sc_mode') }), mode, h('small', { class: 'pf-muted', text: t('sc_mode_help') })));
      body.appendChild(h('a', { class: 'pf-btn pf-btn-primary', href: PF.url('/api/separator'), download: 'Paperflow-separator.pdf' }, PF.icon('download', 16), t('sep_print')));
    }).catch(c.fail);
  };


  function cur(r) { return (r && r.currency) || 'EUR'; }
  function money(c, r) { return PF.money(c, cur(r)); }
  function destroyOnLeave(host, w) {
    var iv = setInterval(function () { if (!host.isConnected) { clearInterval(iv); try { w.destroy(); } catch (e) { /* gone */ } } }, 1500);
  }

  /* ---------------- savings finder ---------------- */
  var ACT = { open_document: 'open', open_subscription: 'review', open_subscriptions: 'review', cancel_letter: 'cancel', pay_now: 'pay_now', mark_paid: 'mark_paid' };
  PF.savingsCard = function (c, r) {
    var p = Object.assign({}, c.params), cents = p.currency || cur(r);
    Object.keys(c.params).forEach(function (k) { if (/Cents$/.test(k) && typeof c.params[k] === 'number') { p[k.replace(/Cents$/, '')] = PF.money(c.params[k], cents); } });
    ['deadline', 'due', 'cancelBy', 'date', 'since', 'end'].forEach(function (k) { if (typeof p[k] === 'string' && /^\d{4}-\d\d-\d\d$/.test(p[k])) { p[k] = PF.date(p[k]); } });
    if (Array.isArray(p.names)) { p.names = p.names.join(', '); }
    if (p.category != null) { p.category = String(p.category).replace(/^insurance:/, ''); p.category = t('sv_cat_' + p.category) === 'sv_cat_' + p.category ? p.category : t('sv_cat_' + p.category); }
    p.pct = String(p.pct).replace('.', PF.lang === 'en' ? '.' : ',');
    var acts = [], seen = {};
    (c.actions || []).forEach(function (a) { var k = ACT[a.kind]; if (k && !seen[k]) { seen[k] = 1; acts.push(k); } });
    var gain = c.yearlyCents || (c.params && c.params.savingCents) || 0;
    if (gain > 0) { acts.push('saved'); }
    acts.push('dismiss', 'snooze');
    return { id: c.id, kind: c.kind, titleKey: c.titleKey, params: p, evidenceDocIds: c.evidenceDocIds, yearlyCents: c.yearlyCents, oneOffCents: c.yearlyCents ? 0 : (c.params.savingCents || 0), confidence: c.confidence, actions: acts, dismissible: true, _raw: c };
  };

  PF.views.savings = function (host, c) {
    host.appendChild(c.section(t('sv_title'), t('sv_sub')));
    var box = h('div', { class: 'pf-sav-host' });
    host.appendChild(box);
    PF.api('GET', '/api/savings').then(function (r) {
      var byId = {};
      var adapt = function (x) { byId = {}; x.cards.forEach(function (k) { byId[k.id] = k; }); return { total: x.total, saved: { cents: x.summary.savedCents, count: x.summary.saved }, currency: cur(x), cards: x.cards.map(function (k) { return PF.savingsCard(k, x); }) }; };
      var docs = r.docs || {};
      var w = root.PFSavings.mount(box, {
        t: t, lang: PF.lang, currency: cur(r),
        onOpenDoc: function (id) { c.openDoc(id); },
        docTitle: function (id) { var d = docs[id]; return d ? (d.name + (d.date ? ' · ' + PF.date(d.date) : '')) : t('sv_doc', { id: id }); },
        onAction: function (id, kind) {
          var card = byId[id], post = function (body) { return PF.api('POST', '/api/savings/action', Object.assign({ id: id }, body)); };
          var refresh = function (x) { r = x; w.set(adapt(x)); };
          if (kind === 'dismiss') { post({ action: 'dismiss' }).catch(c.fail); } else if (kind === 'snooze') { post({ action: 'snooze', days: 30 }).catch(c.fail); } else if (kind === 'undo') { post({ action: 'restore' }).then(refresh).catch(c.fail); } else if (!card) { return; } else if (kind === 'open' || kind === 'pay_now') {
            var did = (card.evidenceDocIds || [])[0]; if (did) { c.openDoc(did); }
          } else if (kind === 'review') { c.go('insights/subscriptions'); } else if (kind === 'cancel') {
            var item = card.params && card.params.itemId; if (item) { PF.cancelWizard(item, function () { post({ action: 'saved', cents: card.yearlyCents || 0 }).then(refresh).catch(c.fail); }); }
          } else if (kind === 'mark_paid') {
            var d0 = (card.evidenceDocIds || [])[0]; if (d0) { PF.api('PUT', '/api/doc/' + d0, { paid: true }).then(function () { PF.confetti(null, null, 40); PF.toast(t('paid_done')); return post({ action: 'dismiss' }); }).then(refresh).catch(c.fail); }
          } else if (kind === 'saved') {
            post({ action: 'saved', cents: card.yearlyCents || (card.params && card.params.savingCents) || 0 }).then(function (x) { PF.confetti(null, null, 70); PF.toast(t('sv_marked')); refresh(x); }).catch(c.fail);
          }
        }
      });
      w.set(adapt(r));
      destroyOnLeave(box, w);
      if (r.cards.some(function (k) { return k.confidence === 'low'; })) { host.appendChild(h('p', { class: 'pf-muted pf-sav-note', text: t('sv_note') })); }
    }).catch(c.fail);
  };

  /* ---------------- retention advisor ---------------- */
  var RING = { keep: '#6d5bf4', soon: '#f5b400', removable: '#e5484d', forever: '#10b981' };
  function ringSvg(row) {
    var R = 26, C = 2 * Math.PI * R, tot = Math.max(1, row.count), off = 0;
    var s = PF.svg('svg', { viewBox: '0 0 68 68', class: 'pf-ret-ring', 'aria-hidden': 'true' });
    s.appendChild(PF.svg('circle', { cx: 34, cy: 34, r: R, fill: 'none', 'stroke-width': 8, class: 'pf-ring-bg' }));
    ['forever', 'keep', 'soon', 'removable'].forEach(function (k) {
      var n = row[k] || 0; if (!n) { return; }
      var len = C * n / tot;
      var a = PF.svg('circle', { cx: 34, cy: 34, r: R, fill: 'none', stroke: RING[k], 'stroke-width': 8, transform: 'rotate(-90 34 34)', 'stroke-dasharray': '0 ' + C, 'stroke-dashoffset': -off, class: 'pf-ret-arc' });
      a.style.setProperty('--len', len); a.style.setProperty('--gap', C - len);
      s.appendChild(a); off += len;
    });
    return s;
  }
  PF.views.retention = function (host, c) {
    host.appendChild(c.section(t('rt_title'), t('rt_sub')));
    var body = h('div');
    host.appendChild(body);
    var selected = {};
    var load = function () {
      PF.api('GET', '/api/retention').then(draw).catch(c.fail);
    };
    var post = function (path, b) { return PF.api('POST', '/api/retention/' + path, b || {}); };
    var draw = function (r) {
      body.innerHTML = '';
      body.appendChild(h('div', { class: 'pf-note warn pf-ret-disc', role: 'note' }, PF.icon('alert', 18), h('span', null, h('b', { text: t('retention.disclaimer') }), ' ', t('rt_adviser'))));
      var set = r.settings;
      var cs = h('select', { class: 'pf-input pf-inline', 'aria-label': t('rt_country') }, ['DE', 'AT', 'CH', 'IT', 'generic'].map(function (x) { return h('option', { value: x, selected: x === set.country, text: t('rt_c_' + x) }); }));
      var ctx = h('div', { class: 'pf-seg', role: 'radiogroup', 'aria-label': t('rt_context') }, ['private', 'business'].map(function (x) {
        var b = h('button', { type: 'button', role: 'radio', 'aria-checked': x === set.context ? 'true' : 'false', class: 'pf-seg-b' + (x === set.context ? ' on' : ''), onclick: function () { post('settings', { context: x }).then(draw).catch(c.fail); } }, h('span', { text: t('rt_x_' + x) }));
        return b;
      }));
      cs.addEventListener('change', function () { post('settings', { country: cs.value }).then(draw).catch(c.fail); });
      body.appendChild(h('div', { class: 'pf-card pf-ret-bar' }, h('label', { class: 'pf-tax-country' }, t('rt_country'), ' ', cs), ctx, h('span', { class: 'pf-muted', text: t('rt_asof', { d: PF.date(r.asOf) }) })));
      var n = r.counts.removable, mb = r.bytes.removable;
      var big = h('b', { class: 'pf-ret-n', text: '0' }), sz = h('b', { class: 'pf-ret-s', text: '0' });
      PF.countUp(big, n); PF.countUp(sz, mb, function (v) { return PF.size(Math.round(v)); });
      body.appendChild(h('section', { class: 'pf-card pf-ret-hero' + (n ? ' has' : '') },
        h('div', { class: 'pf-ret-hero-t' }, h('span', { class: 'pf-muted', text: t('rt_hero_pre') }), h('div', { class: 'pf-ret-line' }, big, h('span', { text: ' ' + t('rt_hero_docs') }), h('span', { class: 'pf-ret-size' }, '(', sz, ')'))),
        h('div', { class: 'pf-ret-counts' }, ['keep', 'soon', 'removable', 'forever'].map(function (k) { return h('span', { class: 'pf-ret-pill k-' + k }, h('i'), h('b', { text: String(r.counts[k]) }), ' ' + t('rt_k_' + k)); }))));
      // rings per type and the timeline of the coming expiries
      var rings = h('div', { class: 'pf-ret-rings' });
      r.byType.forEach(function (row, i) {
        rings.appendChild(h('div', { class: 'pf-ret-type', style: { animationDelay: i * 50 + 'ms' }, title: t('rt_ring_title', { type: PF.typeLabel(row.type, true), keep: row.keep, soon: row.soon, rem: row.removable, forever: row.forever }) }, ringSvg(row), h('b', { text: PF.typeLabel(row.type, true) }), h('small', { class: 'pf-muted', text: t('n_docs', { n: row.count }) })));
      });
      var tl = h('div', { class: 'pf-ret-tl', role: 'img', 'aria-label': t('rt_timeline') });
      var max = Math.max.apply(null, (r.timeline || []).map(function (x) { return x.count; }).concat([1]));
      (r.timeline || []).slice(0, 24).forEach(function (m, i) {
        tl.appendChild(h('span', { class: 'pf-ret-bar1', title: PF.date(m.month + '-01', 'month') + ': ' + t('n_docs', { n: m.count }) + ' · ' + PF.size(m.bytes), style: { '--h': Math.max(8, 100 * m.count / max) + '%', animationDelay: i * 30 + 'ms' } }, h('em', { text: m.month.slice(5) })));
      });
      body.appendChild(h('div', { class: 'pf-ret-grid' }, h('section', { class: 'pf-card' }, h('h3', { text: t('rt_by_type') }), rings),
        h('section', { class: 'pf-card' }, h('h3', { text: t('rt_next') }), r.timeline && r.timeline.length ? tl : h('p', { class: 'pf-muted', text: t('rt_next_none') }))));
      // removable list
      var list = h('div', { class: 'pf-ret-list' });
      var sec = h('section', { class: 'pf-card' }, h('div', { class: 'pf-card-head' }, h('h3', { text: t('rt_removable') }), h('span', { class: 'pf-muted', text: n ? t('rt_removable_sub') : '' })));
      if (!r.removable.length) { sec.appendChild(h('div', { class: 'pf-empty slim' }, c.emptyArt('shield'), h('h3', { text: t('rt_none') }), h('p', { class: 'pf-sub', text: t('rt_none_text') }))); } else {
        var all = h('input', { type: 'checkbox', 'aria-label': t('ws_select_all_short') });
        var upd = function () {
          var ids = Object.keys(selected).filter(function (k) { return selected[k]; });
          var bytes = r.removable.filter(function (x) { return selected[x.id]; }).reduce(function (a, x) { return a + x.bytes; }, 0);
          rm.disabled = !ids.length; rm.querySelector('span').textContent = ids.length ? t('rt_remove_n', { n: ids.length, s: PF.size(bytes) }) : t('rt_remove');
        };
        var rm = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: true, onclick: function () { confirmRemove(r, Object.keys(selected).filter(function (k) { return selected[k]; }).map(Number)); } }, PF.icon('trash', 16), h('span', { text: t('rt_remove') }));
        all.addEventListener('change', function () { r.removable.forEach(function (x) { selected[x.id] = all.checked; }); list.querySelectorAll('input.pf-ret-ck').forEach(function (i) { i.checked = all.checked; }); upd(); });
        sec.appendChild(h('div', { class: 'pf-ret-actions' }, h('label', { class: 'pf-ret-all' }, all, ' ', t('ws_select_all_short')), rm));
        r.removable.forEach(function (x) {
          var ck = h('input', { type: 'checkbox', class: 'pf-ret-ck', 'aria-label': (x.name || x.type) + ' ' + x.date }); ck.addEventListener('change', function () { selected[x.id] = ck.checked; upd(); });
          list.appendChild(h('div', { class: 'pf-ret-row' }, ck, h('span', { class: 'pf-type-chip', style: { '--c': PF.typeColor(x.type) } }, PF.icon(PF.typeIcon(x.type), 12), h('span', { text: PF.typeLabel(x.type) })),
            h('button', { type: 'button', class: 'pf-link pf-ret-name', onclick: function () { c.openDoc(x.id); }, text: (x.name || PF.typeLabel(x.type)) + ' · ' + PF.date(x.date) }),
            h('span', { class: 'pf-muted', text: t('rt_since', { d: PF.date(x.keepUntil) }) + (x.binding === false ? '' : '') }), h('span', { class: 'pf-ret-sz', text: PF.size(x.bytes) }),
            h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', title: t('rt_hold_d'), onclick: function () { post('hold', { ids: [x.id], hold: true }).then(function () { PF.toast(t('rt_held')); load(); }).catch(c.fail); } }, PF.icon('lock', 14), t('rt_hold'))));
        });
        sec.appendChild(list);
      }
      body.appendChild(sec);
      if (r.removedCount) {
        body.appendChild(h('section', { class: 'pf-card pf-ret-removed' }, h('div', null, h('b', { text: t('rt_removed_n', { n: r.removedCount }) }), h('p', { class: 'pf-muted', text: t('rt_removed_text', { f: r.removedFolder }) })),
          h('button', { type: 'button', class: 'pf-btn', onclick: function () { if (confirm(t('rt_empty_q', { n: r.removedCount }))) { post('empty').then(function (x) { PF.toast(t('rt_emptied', { n: x.deleted })); load(); }).catch(c.fail); } } }, PF.icon('trash', 15), t('rt_empty'))));
      }
      if (r.holds.length) {
        body.appendChild(h('section', { class: 'pf-card' }, h('h3', null, PF.icon('lock', 17), ' ', t('rt_holds')), h('div', { class: 'pf-ret-list' }, r.holds.map(function (x) {
          return h('div', { class: 'pf-ret-row' }, h('button', { type: 'button', class: 'pf-link pf-ret-name', onclick: function () { c.openDoc(x.id); }, text: x.name + ' · ' + PF.date(x.date) }),
            h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { post('hold', { ids: [x.id], hold: false }).then(load).catch(c.fail); } }, PF.icon('close', 13), t('rt_unhold')));
        }))));
      }
    };
    var confirmRemove = function (r, ids) {
      var rows = r.removable.filter(function (x) { return ids.indexOf(x.id) >= 0; });
      var bytes = rows.reduce(function (a, x) { return a + x.bytes; }, 0);
      var dlg = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }), h('div', { class: 'pf-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rt_confirm') },
        h('h2', { text: t('rt_confirm') }), h('p', { text: t('rt_confirm_text', { n: rows.length, s: PF.size(bytes), f: r.removedFolder }) }),
        h('ul', { class: 'pf-ret-prev' }, rows.slice(0, 8).map(function (x) { return h('li', { text: (x.name || PF.typeLabel(x.type)) + ' · ' + PF.date(x.date) + ' · ' + PF.size(x.bytes) }); }), rows.length > 8 ? h('li', { class: 'pf-muted', text: t('rt_more', { n: rows.length - 8 }) }) : null),
        h('p', { class: 'pf-note' }, PF.icon('undo', 15), h('span', { text: t('rt_undo_note') })),
        h('div', { class: 'pf-modal-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { dlg.remove(); } }),
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
            post('remove', { ids: ids }).then(function (x) {
              dlg.remove(); selected = {};
              PF.toast(t('rt_done', { n: x.removed }), x.logId ? t('undo') : null, x.logId ? function () { PF.api('POST', '/api/undo/' + x.logId).then(function () { PF.toast(t('undo_done')); return c.reloadAll(); }).catch(c.fail); } : null);
              c.load().then(load);
            }).catch(c.fail);
          } }, PF.icon('trash', 16), t('rt_remove_go')))));
      dlg.querySelector('.pf-scrim').addEventListener('click', function () { dlg.remove(); });
      dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { dlg.remove(); } });
      document.body.appendChild(dlg);
      dlg.querySelector('.pf-btn-ghost').focus();
    };
    load();
  };

  /* ---------------- the year story ---------------- */
  PF.storyData = function (r) {
    var tt = r.totals || {}, cu = tt.currency || 'EUR';
    var slides = r.slides.map(function (s) {
      var p = s.params || {}, ch = null;
      if (s.kind === 'volume') { ch = { count: p.documents }; } else if (s.kind === 'hoursSaved') { ch = { hours: p.hours }; } else if (s.kind === 'money') { ch = { inCents: p.receivedCents, outCents: p.spentCents, currency: p.currency || cu }; } else if (s.kind === 'biggest') { ch = { cents: p.amountCents, currency: p.currency || cu, who: p.name, date: p.date }; } else if (s.kind === 'topSender') { ch = { senders: [{ name: p.name, count: p.count }] }; } else if (s.kind === 'busiestMonth') { ch = { months: (s.chart && s.chart.values) || [], peak: Math.max(0, (p.month || 1) - 1) }; } else if (s.kind === 'onTime') { ch = { pct: p.rate }; } else if (s.kind === 'savings') { ch = { cents: p.foundCents, currency: cu }; } else if (s.kind === 'subscriptions') { ch = { removed: p.ended, added: p.started, netCents: p.startedYearlyCents, currency: cu }; }
      var params = Object.assign({}, p);
      if (s.kind === 'funFact') { params.stackCm = String(p.stackCm).replace('.', PF.lang === 'en' ? '.' : ','); params.paperKg = String(p.paperKg).replace('.', PF.lang === 'en' ? '.' : ','); params.trees = String(p.trees).replace('.', PF.lang === 'en' ? '.' : ','); }
      if (s.kind === 'volume') { params.perWeek = String(p.perWeek).replace('.', PF.lang === 'en' ? '.' : ','); }
      if (s.kind === 'hoursSaved') { params.hours = String(p.hours).replace('.', PF.lang === 'en' ? '.' : ','); }
      return { kind: s.kind, key: s.key, params: params, chart: ch };
    });
    return { totals: { year: r.year, docs: tt.documents, hoursSaved: tt.hoursSaved, savedCents: (tt.savingsSavedCents || 0) + (tt.savingsFoundCents || 0), onTimePct: tt.onTimeRate, currency: cu }, slides: slides };
  };
  PF.views.year = function (host, c, year) {
    var wrap = h('div', { class: 'pf-year' });
    host.appendChild(wrap);
    PF.api('GET', '/api/year' + (year ? '/' + year : '')).then(function (r) {
      var years = r.years && r.years.length ? r.years : [r.year];
      var tt = r.totals || {};
      var pills = h('div', { class: 'pf-chips' }, years.map(function (y) { return h('button', { type: 'button', class: 'pf-chip' + (y === r.year ? ' on' : ''), 'aria-pressed': y === r.year ? 'true' : 'false', text: String(y), onclick: function () { host.innerHTML = ''; PF.views.year(host, c, y); } }); }));
      var play = h('button', { type: 'button', class: 'pf-btn pf-btn-hero pf-year-play', onclick: function () { open(); } }, PF.icon('sparkle', 18), h('span', { text: t('yr_play', { y: r.year }) }));
      var stat = function (n, label, fmt) { var b = h('b', { text: '0' }); PF.countUp(b, n || 0, fmt); return h('div', { class: 'pf-year-stat' }, b, h('span', { text: label })); };
      wrap.appendChild(h('section', { class: 'pf-card pf-year-hero' },
        h('div', { class: 'pf-year-glow', 'aria-hidden': 'true' }), h('span', { class: 'pf-muted', text: t('yr_pre') }), h('h2', { class: 'pf-year-title', text: t('yr_title', { y: r.year }) }),
        h('div', { class: 'pf-year-stats' }, stat(tt.documents, t('yr_docs')), stat(tt.pages, t('yr_pages')), stat(tt.hoursSaved, t('yr_hours'), function (v) { return (Math.round(v * 10) / 10).toLocaleString(PF.LOCALE[PF.lang]); })),
        h('div', { class: 'pf-year-cta' }, play, pills)));
      wrap.appendChild(h('p', { class: 'pf-muted pf-year-note', text: t('yr_formula', { m: 1.5 }) }));
      var story = null;
      function open() {
        if (!root.PFStory) { return; }
        var holder = h('div'); document.body.appendChild(holder);
        story = root.PFStory.mount(holder, { t: t, lang: PF.lang, currency: tt.currency || 'EUR', year: r.year, onClose: function () { story.destroy(); holder.remove(); } });
        story.set(PF.storyData(r));
      }
      if (!tt.documents) { wrap.appendChild(h('div', { class: 'pf-empty slim' }, c.emptyArt('hello'), h('h3', { text: t('yr_empty') }))); play.disabled = true; }
    }).catch(c.fail);
  };

  PF.stackCard = null;
  if (typeof module !== 'undefined' && module.exports) { module.exports = {}; }
})(typeof window !== 'undefined' ? window : globalThis);
