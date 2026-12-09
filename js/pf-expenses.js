/* Paperflow - Expense report builder (Insights > Expenses): list of reports, a five step wizard (Period, Receipts, Details, Review, Export),
 * live totals from the server (the maths lives in lib/Domain/ExpenseReport.php, nothing is calculated twice), drag or button to reorder,
 * status flow draft -> submitted -> reimbursed. Browser: PF.views.expenses. Node: require() gives the pure helpers (tests/frontend/expenses.test.js).
 * Docs: docs/dev/expenses.md */
(function (root) {
  'use strict';
  var X = {};

  /* ------------------------------------------------------------------ pure helpers */
  X.CAT_COLORS = { travel: '#3b82f6', meals: '#f59e0b', accommodation: '#8b5cf6', fuel: '#ef4444', parking: '#64748b', office: '#14b8a6', telecom: '#0ea5e9', mileage: '#10b981', perdiem: '#ec4899', other: '#94a3b8' };
  X.MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
  };
  X.TITLE = { en: 'Expense report', de: 'Spesenabrechnung', it: 'Nota spese' };
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  /* kind 'month' (anchor "2026-11"), 'quarter' ("2026-Q4"), 'year' ("2026") -> {from, to} like ExpenseReport::range() */
  X.range = function (kind, anchor) {
    var m;
    if (kind === 'month' && (m = /^(\d{4})-(\d{2})$/.exec(anchor)) && +m[2] >= 1 && +m[2] <= 12) { return { from: m[1] + '-' + m[2] + '-01', to: m[1] + '-' + m[2] + '-' + p2(lastDay(+m[1], +m[2])) }; }
    if (kind === 'quarter' && (m = /^(\d{4})-Q([1-4])$/.exec(anchor))) { var s = (+m[2] - 1) * 3 + 1; return { from: m[1] + '-' + p2(s) + '-01', to: m[1] + '-' + p2(s + 2) + '-' + p2(lastDay(+m[1], s + 2)) }; }
    if (kind === 'year' && /^\d{4}$/.test(anchor)) { return { from: anchor + '-01-01', to: anchor + '-12-31' }; }
    return null;
  };
  /* the month a new report starts with: the month of today, the previous one during the first days of a month */
  X.defaultMonth = function (today) {
    var y = +today.slice(0, 4), m = +today.slice(5, 7), d = +today.slice(8, 10);
    if (d <= 7) { m--; if (m < 1) { m = 12; y--; } }
    return y + '-' + p2(m);
  };
  X.periodLabel = function (lang, from, to) {
    lang = X.MONTHS[lang] ? lang : 'en';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '')) { return ''; }
    var y = from.slice(0, 4), mo = +from.slice(5, 7), q = Math.floor((mo - 1) / 3) + 1;
    var r = X.range('month', from.slice(0, 7)); if (r && r.from === from && r.to === to) { return X.MONTHS[lang][mo - 1] + ' ' + y; }
    r = X.range('quarter', y + '-Q' + q); if (r && r.from === from && r.to === to) { return 'Q' + q + ' ' + y; }
    r = X.range('year', y); if (r && r.from === from && r.to === to) { return y; }
    var f = function (d) { return lang === 'en' ? d : d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4); };
    return from === to ? f(from) : f(from) + ' – ' + f(to);
  };
  X.title = function (lang, person, from, to) {
    lang = X.TITLE[lang] ? lang : 'en';
    return [X.TITLE[lang], String(person || '').trim(), X.periodLabel(lang, from, to)].filter(function (x) { return x !== ''; }).join(' – ');
  };
  /* moves one element of a list (returns a new list) */
  X.move = function (list, from, to) {
    var a = list.slice();
    if (from < 0 || from >= a.length || to < 0 || to >= a.length || from === to) { return a; }
    var x = a.splice(from, 1)[0]; a.splice(to, 0, x);
    return a;
  };
  /* arcs of a donut: [{key, value, start, len}] with start/len as fractions of the circle */
  X.arcs = function (cats) {
    var tot = cats.reduce(function (a, c) { return a + Math.abs(c.gross); }, 0), at = 0;
    return cats.map(function (c) { var len = tot > 0 ? Math.abs(c.gross) / tot : 0, o = { key: c.key, value: c.gross, start: at, len: len }; at += len; return o; });
  };
  /* a candidate receipt of the server -> a line of the report */
  X.lineFromCandidate = function (c, def, id) {
    var v = c.vat || null, std = (def.vatPresets && def.vatPresets[0]) || 0;
    var l = { id: id, kind: 'receipt', docId: c.docId, date: c.date, vendor: c.vendor || '', description: c.description || '', category: c.category || 'other', currency: c.currency || def.currency, amount: c.amount,
      vatBp: std, vatCents: null, vatSource: 'default', payment: 'private', billable: def.billableTo || '', note: '' };
    if (v) {
      l.vatSource = v.source;
      if (v.bp == null) { l.vatBp = null; l.vatCents = v.cents; } else { l.vatBp = v.bp; l.vatCents = v.cents != null ? v.cents : null; }
    }
    return l;
  };
  /* how a line's VAT is shown in the select: a preset rate, 'none', or 'amount' (typed in) */
  X.vatMode = function (l) {
    if (l.vatCents != null && l.vatBp == null) { return 'amount'; }
    if (l.vatBp == null) { return 'none'; }
    return String(l.vatBp);
  };
  X.fmtBp = function (bp, lang) {
    var s = String(Math.round(bp) / 100).replace(/\.0+$/, '');
    return lang === 'en' ? s + '%' : s.replace('.', ',') + ' %';
  };
  /* what is ticked at the start: receipts, and invoices that look like an expense (a category was recognised or it carries an expense tag); not what still waits for review */
  X.EXPENSE_TAGS = ['expense', 'expenses', 'spesen', 'reisekosten', 'spese', 'nota spese', 'rimborso'];
  X.preTick = function (i) {
    if (i.review) { return false; }
    var tagged = (i.tags || []).some(function (x) { return X.EXPENSE_TAGS.indexOf(String(x).toLowerCase()) >= 0; });
    return i.type === 'receipt' || i.category !== 'other' || tagged;
  };
  X.recount = function (lines) { return lines.filter(function (l) { return l.kind === 'receipt'; }).length; };

  var PF = root.PF;
  if (!PF || typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) { module.exports = X; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  PF.views = PF.views || {};
  PF.ex = X;

  var STEPS = ['period', 'receipts', 'details', 'review', 'export'];
  var E = null;          // the report being edited (wizard state), kept while the user moves around Insights
  var seq = 0;
  var lastList = null;

  /* animates a number from what it shows now to the new value; a newer call cancels the older one */
  function tween(el, to, fmt, ms) {
    var from = +el.getAttribute('data-v') || 0;
    el.setAttribute('data-v', to);
    if (el._tw) { cancelAnimationFrame(el._tw); }
    if (PF.reduced() || from === to) { el.textContent = fmt(to); return; }
    var t0 = null;
    var step = function (ts) { if (t0 === null) { t0 = ts; } var p = Math.min(1, (ts - t0) / (ms || 450)), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * e); if (p < 1) { el._tw = requestAnimationFrame(step); } else { el._tw = 0; } };
    el._tw = requestAnimationFrame(step);
  }
  function api(m, p, b) { return PF.api(m, '/api/expenses' + p, b); }
  function money(c, cur) { return PF.money(c, cur || (E && E.rep.currency) || 'EUR'); }
  function uid() { return 'n' + Date.now().toString(36) + (seq++).toString(36); }
  function openFile(fileId) { return (root.OC && root.OC.generateUrl ? root.OC.generateUrl('/f/' + fileId) : '/f/' + fileId); }
  function dl(id, kind) { return PF.url('/api/expenses/' + id + '/download/' + kind); }
  function fmtDate(d) { return d ? PF.date(d) : ''; }
  function statusChip(s) { return h('span', { class: 'pf-ex-chip st-' + s }, h('i'), t('ex_st_' + s)); }
  function catChip(k) { return h('span', { class: 'pf-ex-cat', style: { '--c': X.CAT_COLORS[k] || X.CAT_COLORS.other } }, h('i'), t('ex_cat_' + k)); }
  function nLines(errors) { var seen = {}; errors.forEach(function (e) { seen[e.line] = 1; }); return Object.keys(seen).length; }
  function errText(code) { var p = String(code).split(':'); return p.length > 1 ? t('ex_e_fx', { c: p[1] }) : t('ex_e_' + p[0]); }
  function backIcon(n) { var i = PF.icon('skip', n || 14); i.style.transform = 'rotate(180deg)'; return i; }
  function field(label, input, cls, hint) { return h('label', { class: 'pf-ex-f' + (cls ? ' ' + cls : '') }, h('span', { text: label }), input, hint ? h('small', { class: 'pf-muted', text: hint }) : null); }

  /* ------------------------------------------------------------------ state */
  function newState(def, rep) {
    var lang = def.lang, m = X.defaultMonth(def.today), r = X.range('month', m);
    var base = {
      id: null, number: null, status: 'draft', person: def.person, billableTo: def.billableTo || '', employer: def.employer || '', country: def.country, lang: lang, currency: def.currency,
      period: { kind: 'month', anchor: m, from: r.from, to: r.to }, filters: { tag: '', correspondent: '' }, rates: JSON.parse(JSON.stringify(def.rates || {})), lines: [], title: '', titleAuto: true, note: ''
    };
    if (rep) {
      base = Object.assign(base, { id: rep.id, number: rep.number, status: rep.status, person: rep.person, billableTo: rep.billableTo, employer: rep.employer, country: rep.country, lang: rep.lang, currency: rep.currency,
        period: { kind: rep.period.kind, anchor: (rep.period.from || '').slice(0, 7), from: rep.period.from, to: rep.period.to }, filters: Object.assign({ tag: '', correspondent: '' }, rep.filters), rates: rep.rates || {},
        lines: rep.lines.map(function (l) { return Object.assign({}, l); }), title: rep.title, titleAuto: rep.title === X.title(rep.lang, rep.person, rep.period.from, rep.period.to), note: rep.note || '' });
    }
    return { def: def, rep: base, step: rep ? (rep.locked ? 3 : 2) : 0, cands: null, sel: {}, comp: rep ? rep.computed : null, docs: rep ? rep.docs : {}, full: rep || null, saved: !!rep, saving: false, dirty: false, dups: {}, exportMsg: null };
  }
  function ro() { return E && E.rep.status !== 'draft'; }
  function curTitle() { return E.rep.titleAuto ? X.title(E.rep.lang, E.rep.person, E.rep.period.from, E.rep.period.to) : E.rep.title; }
  function payload() {
    var r = E.rep;
    return { title: curTitle(), person: r.person, billableTo: r.billableTo, employer: r.employer, country: r.country, lang: r.lang, currency: r.currency, period: { from: r.period.from, to: r.period.to, kind: r.period.kind },
      filters: r.filters, rates: r.rates, lines: r.lines, note: r.note };
  }

  var saveTimer = null, previewTimer = null, onSaved = null;
  function setSaveState(s) { var el = document.querySelector('.pf-ex-save'); if (el) { el.className = 'pf-ex-save ' + s; el.textContent = s === 'saving' ? t('ex_saving') : (s === 'saved' ? t('ex_saved') : (s === 'dirty' ? t('ex_unsaved') : '')); } }
  function saveNow() {
    clearTimeout(saveTimer);
    if (!E || ro()) { return Promise.resolve(); }
    var s = E;
    if (!s.rep.id && !s.rep.lines.length) { return Promise.resolve(); }
    s.saving = true; setSaveState('saving');
    var p = s.rep.id ? api('PUT', '/' + s.rep.id, payload()) : api('POST', '', payload());
    return p.then(function (r) {
      s.saving = false; s.dirty = false; s.saved = true;
      s.rep.id = r.id; s.rep.number = r.number; s.rep.status = r.status; s.comp = r.computed; s.full = r; s.docs = r.docs;
      if (E === s) { setSaveState('saved'); refreshLive(); }
      return r;
    }).catch(function (e) {
      s.saving = false; setSaveState('dirty');
      if (e.data && e.data.error === 'invalid' && e.data.fields && e.data.fields[0] === 'claimed') { PF.toast(t('ex_err_claimed'), null, null, 'err'); } else { PF.toast(t('err') + (e && e.message ? ' (' + e.message + ')' : ''), null, null, 'err'); }
      throw e;
    });
  }
  function touch() {
    if (!E || ro()) { return; }
    E.dirty = true; if (E.rep.id) { setSaveState('dirty'); }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveNow().catch(function () {}); }, 1400);
    schedulePreview();
  }
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () {
      var s = E; if (!s) { return; }
      api('POST', '/preview', { currency: s.rep.currency, lines: s.rep.lines, rates: s.rep.rates }).then(function (r) { if (E === s) { s.comp = r.computed; refreshLive(); } }).catch(function () {});
    }, 220);
  }

  /* ------------------------------------------------------------------ list */
  PF.views.expenses = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-ex' });
    host.appendChild(box);
    if (E) { drawWizard(box, c); return; }
    box.appendChild(c.section(t('ex_title'), t('ex_sub'), h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { start(c, box); } }, PF.icon('plus', 16), t('ex_new'))));
    var body = h('div', { class: 'pf-ex-list' });
    box.appendChild(body);
    body.appendChild(h('div', { class: 'pf-skel pf-skel-card' }));
    api('GET', '').then(function (d) {
      lastList = d;
      if (E) { return; }
      drawList(body, c, d, box, host);
      if (PF.exStart) { PF.exStart = false; start(c, box); }
    }).catch(c.fail);
  };

  function start(c, box, rep) {
    var go = function (def, r) { E = newState(def, r); box.innerHTML = ''; drawWizard(box, c); };
    if (rep) { go(lastList.defaults, rep); return; }
    if (lastList) { go(lastList.defaults); return; }
    api('GET', '').then(function (d) { lastList = d; go(d.defaults); }).catch(c.fail);
  }

  function drawList(body, c, d, box, host) {
    var again = function () { if (host.isConnected) { PF.views.expenses(host, c); } };
    body.innerHTML = '';
    var reports = d.reports;
    // a booking that looks like the reimbursement of a submitted report
    (d.suggestions || []).forEach(function (s) {
      body.appendChild(h('div', { class: 'pf-note pf-ex-sugg', role: 'note' }, PF.icon('bank', 18),
        h('span', null, h('b', { text: t('ex_sugg_title', { n: s.number }) }), ' ', t('ex_sugg_text', { amount: PF.money(s.tx.amount, (reports.filter(function (r) { return r.id === s.reportId; })[0] || {}).currency || 'EUR'), date: fmtDate(s.tx.date), who: s.tx.counterparty || s.statement })),
        h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', onclick: function () {
          api('POST', '/' + s.reportId + '/status', { status: 'reimbursed', date: s.tx.date, tx: s.tx, note: t('ex_sugg_note', { st: s.statement }) }).then(function () { PF.confetti(null, null, 50); PF.toast(t('ex_reimbursed_done')); again(); }).catch(c.fail);
        } }, PF.icon('check', 14), t('ex_mark_reimbursed')),
        h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { api('POST', '/dismiss', { key: s.key }).then(again).catch(c.fail); } }, t('ex_sugg_no'))));
    });
    if (!reports.length) {
      body.appendChild(h('div', { class: 'pf-empty wide pf-ex-empty' }, c.emptyArt('money'), h('h3', { text: t('ex_empty') }), h('p', { class: 'pf-sub', text: t('ex_empty_text') }),
        h('button', { type: 'button', class: 'pf-btn pf-btn-hero', onclick: function () { start(c, box); } }, PF.icon('plus', 18), t('ex_new')),
        h('ul', { class: 'pf-ex-hints' }, [t('ex_hint_1'), t('ex_hint_2'), t('ex_hint_3')].map(function (x) { return h('li', null, PF.icon('check', 15), x); }))));
      return;
    }
    var tot = d.totals, cur = d.defaults.currency;
    var kpis = h('div', { class: 'pf-kpis pf-ex-kpis' });
    [['ex_kpi_open', tot.open, 'k1'], ['ex_kpi_submitted', tot.submitted, 'k3'], ['ex_kpi_reimbursed', tot.reimbursed, 'k5']].forEach(function (k) {
      var n = h('b', { class: 'pf-kpi-n', text: '0' });
      kpis.appendChild(h('div', { class: 'pf-kpi ' + k[2] }, n, h('span', { class: 'pf-kpi-l', text: t(k[0]) })));
      PF.countUp(n, k[1], function (v) { return PF.money(Math.round(v), cur); });
    });
    body.appendChild(kpis);
    var list = h('div', { class: 'pf-ex-rows' });
    reports.forEach(function (r, i) {
      var open = function () {
        api('GET', '/' + r.id).then(function (full) { start(c, box, full); }).catch(c.fail);
      };
      var del = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost pf-ex-del', 'aria-label': t('ex_delete') + ' ' + r.number, title: t('ex_delete'), onclick: function () {
        if (!confirm(t('ex_delete_q', { n: r.number }))) { return; }
        api('DELETE', '/' + r.id).then(function (x) {
          PF.toast(t('ex_deleted', { n: x.number }), t('undo'), function () { api('POST', '/undo/' + x.logId).then(function () { PF.toast(t('undo_done')); again(); }).catch(c.fail); });
          again();
        }).catch(c.fail);
      } }, PF.icon('trash', 14));
      list.appendChild(h('article', { class: 'pf-card pf-ex-row', style: { animationDelay: i * 40 + 'ms' } },
        h('button', { type: 'button', class: 'pf-ex-open', onclick: open }, h('b', { text: r.title }), h('small', { class: 'pf-muted', text: [r.number, r.from ? X.periodLabel(PF.lang, r.from, r.to) : '', t('ex_n_items', { n: r.count })].filter(Boolean).join(' · ') })),
        statusChip(r.status),
        h('div', { class: 'pf-ex-sum' }, h('b', { text: PF.money(r.gross, r.currency) }), r.reimbursable !== r.gross ? h('small', { class: 'pf-muted', text: t('ex_reimb_short', { v: PF.money(r.reimbursable, r.currency) }) }) : null),
        h('div', { class: 'pf-ex-dls' }, ['pdf', 'csv', 'zip'].map(function (k) { return h('a', { class: 'pf-btn pf-btn-s pf-btn-ghost', href: dl(r.id, k), download: '', title: t('ex_dl_' + k), 'aria-label': t('ex_dl_' + k) + ' ' + r.number }, k.toUpperCase()); }), del)));
    });
    body.appendChild(list);
  }

  /* ------------------------------------------------------------------ wizard shell */
  function drawWizard(box, c) {
    box.innerHTML = '';
    var s = E;
    var title = h('div', { class: 'pf-ex-head' },
      h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { leave(c, box); } }, backIcon(14), t('ex_back_list')),
      h('div', { class: 'pf-ex-ht' }, h('b', { text: curTitle() || t('ex_title') }), h('small', { class: 'pf-muted', text: s.rep.number || t('ex_new_draft') })),
      s.rep.id ? statusChip(s.rep.status) : null, h('span', { class: 'pf-ex-save', 'aria-live': 'polite' }));
    box.appendChild(title);
    var nav = h('nav', { class: 'pf-ex-steps', 'aria-label': t('ex_steps') });
    STEPS.forEach(function (k, i) {
      var reach = i <= 1 || s.rep.lines.length > 0 || s.rep.id;
      var on = i === s.step;
      nav.appendChild(h('button', { type: 'button', class: 'pf-ex-step' + (on ? ' on' : '') + (i < s.step ? ' done' : ''), 'aria-current': on ? 'step' : null, disabled: !reach && i > 1, onclick: function () { goStep(c, box, i); },
        onkeydown: function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var sib = nav.querySelectorAll('.pf-ex-step:not(:disabled)'), idx = Array.prototype.indexOf.call(sib, e.currentTarget), nx = sib[idx + (e.key === 'ArrowRight' ? 1 : -1)]; if (nx) { e.preventDefault(); nx.focus(); } } } },
        h('i', { text: i < s.step ? '' : String(i + 1) }, i < s.step ? PF.icon('check', 12) : null), h('span', { text: t('ex_step_' + k) })));
    });
    box.appendChild(nav);
    if (ro()) { box.appendChild(h('div', { class: 'pf-note pf-ex-locked' }, PF.icon('lock', 16), h('span', { text: t('ex_locked', { s: t('ex_st_' + s.rep.status).toLowerCase() }) }), h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { setStatus(c, box, s.rep.status === 'reimbursed' ? 'submitted' : 'draft'); } }, PF.icon('undo', 14), s.rep.status === 'reimbursed' ? t('ex_unreimburse') : t('ex_reopen')))); }
    var body = h('section', { class: 'pf-ex-body', 'aria-live': 'polite' });
    box.appendChild(body);
    ({ period: stepPeriod, receipts: stepReceipts, details: stepDetails, review: stepReview, export: stepExport })[STEPS[s.step]](body, c, box);
    // keyboard: Ctrl/Cmd+Enter = next step
    box.onkeydown = function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && s.step < STEPS.length - 1) { e.preventDefault(); goStep(c, box, s.step + 1); } };
    setSaveState(s.dirty && s.rep.id ? 'dirty' : (s.saved ? 'saved' : ''));
    var hd = box.querySelector('.pf-ex-step.on'); if (hd && PF.exFocus) { PF.exFocus = false; hd.focus(); }
  }

  function leave(c, box) {
    var host = box.parentNode;
    var done = function () { E = null; lastList = null; PF.views.expenses(host, c); };
    if (E && E.dirty && !ro()) { saveNow().then(done).catch(function () { if (confirm(t('ex_leave_q'))) { done(); } }); } else { done(); }
  }

  function navButtons(c, box, opts) {
    opts = opts || {};
    var s = E, i = s.step;
    var back = i > 0 ? h('button', { type: 'button', class: 'pf-btn', onclick: function () { goStep(c, box, i - 1); } }, backIcon(15), t('ex_prev')) : h('span');
    var next = i < STEPS.length - 1 ? h('button', { type: 'button', class: 'pf-btn pf-btn-primary pf-ex-next', disabled: opts.disableNext, onclick: function () { goStep(c, box, i + 1); } }, t(opts.nextLabel || 'ex_next'), PF.icon('skip', 15)) : null;
    return h('div', { class: 'pf-ex-foot' }, back, opts.middle || null, next);
  }

  function goStep(c, box, to) {
    var s = E, from = s.step;
    if (to === from) { return; }
    var after = function () { s.step = to; PF.exFocus = false; drawWizard(box, c); };
    if (ro()) { after(); return; }
    if (from === 0 && to > 0) {
      if (!s.rep.period.from || !s.rep.period.to || s.rep.period.from > s.rep.period.to) { PF.toast(t('ex_err_period'), null, null, 'err'); return; }
      if (!s.rep.person.trim()) { PF.toast(t('ex_err_person'), null, null, 'err'); return; }
    }
    if (from === 1 && to > 1) { applySelection(); }
    if (to > 2 && !s.rep.id && !s.rep.lines.length) { PF.toast(t('ex_err_nolines'), null, null, 'err'); return; }
    if (to >= 2 && (from === 1 || s.dirty || (!s.rep.id && s.rep.lines.length))) {
      saveNow().then(function () { schedulePreview(); after(); }).catch(function () {});
    } else if (to >= 3 && !s.comp) {
      api('POST', '/preview', { currency: s.rep.currency, lines: s.rep.lines, rates: s.rep.rates }).then(function (r) { s.comp = r.computed; after(); }).catch(c.fail);
    } else { after(); }
  }

  /* ------------------------------------------------------------------ step 1: period */
  function stepPeriod(body, c, box) {
    var s = E, r = s.rep, off = ro();
    var def = s.def;
    var card = h('div', { class: 'pf-card pf-ex-card' });
    card.appendChild(h('h3', { text: t('ex_p_period') }));
    var kinds = h('div', { class: 'pf-seg pf-ex-seg', role: 'radiogroup', 'aria-label': t('ex_p_period') });
    var pick = h('div', { class: 'pf-ex-pick' });
    var upd = function () {
      var rg = r.period.kind === 'custom' ? { from: r.period.from, to: r.period.to } : X.range(r.period.kind, r.period.anchor);
      if (rg) { r.period.from = rg.from; r.period.to = rg.to; }
      info.textContent = X.periodLabel(r.lang, r.period.from, r.period.to) || '';
      if (r.titleAuto) { titleIn.value = curTitle(); }
      touch(); hdr();
    };
    var hdr = function () { var b = box.querySelector('.pf-ex-ht b'); if (b) { b.textContent = curTitle() || t('ex_title'); } };
    var drawPick = function () {
      pick.innerHTML = '';
      var y = new Date().getFullYear();
      if (r.period.kind === 'month') {
        var m = h('input', { type: 'month', value: r.period.anchor, disabled: off, 'aria-label': t('ex_k_month') });
        m.addEventListener('change', function () { r.period.anchor = m.value; upd(); });
        pick.appendChild(field(t('ex_k_month'), m));
      } else if (r.period.kind === 'quarter') {
        var qy = +(r.period.anchor || '').slice(0, 4) || y, qq = +((/Q(\d)/.exec(r.period.anchor || '') || [0, 1])[1]);
        var ys = h('select', { disabled: off, 'aria-label': t('ex_year') }, [y + 1, y, y - 1, y - 2, y - 3].map(function (v) { return h('option', { value: v, selected: v === qy, text: String(v) }); }));
        var qs = h('select', { disabled: off, 'aria-label': t('ex_k_quarter') }, [1, 2, 3, 4].map(function (v) { return h('option', { value: v, selected: v === qq, text: 'Q' + v }); }));
        var chg = function () { r.period.anchor = ys.value + '-Q' + qs.value; upd(); };
        ys.addEventListener('change', chg); qs.addEventListener('change', chg);
        pick.appendChild(h('div', { class: 'pf-ex-two' }, field(t('ex_year'), ys), field(t('ex_k_quarter'), qs)));
      } else {
        var a = h('input', { type: 'date', value: r.period.from, disabled: off, 'aria-label': t('ex_from') }), b = h('input', { type: 'date', value: r.period.to, disabled: off, 'aria-label': t('ex_to') });
        var chg2 = function () { r.period.from = a.value; r.period.to = b.value; upd(); };
        a.addEventListener('change', chg2); b.addEventListener('change', chg2);
        pick.appendChild(h('div', { class: 'pf-ex-two' }, field(t('ex_from'), a), field(t('ex_to'), b)));
      }
    };
    ['month', 'quarter', 'custom'].forEach(function (k) {
      var b = h('button', { type: 'button', role: 'radio', 'aria-checked': r.period.kind === k ? 'true' : 'false', class: 'pf-seg-b' + (r.period.kind === k ? ' on' : ''), disabled: off, onclick: function () {
        if (k === 'quarter' && !/Q/.test(r.period.anchor)) { var mo = +(r.period.from || '').slice(5, 7) || 1; r.period.anchor = (r.period.from || '').slice(0, 4) + '-Q' + (Math.floor((mo - 1) / 3) + 1); }
        if (k === 'month' && !/^\d{4}-\d{2}$/.test(r.period.anchor)) { r.period.anchor = (r.period.from || def.today).slice(0, 7); }
        r.period.kind = k;
        kinds.querySelectorAll('.pf-seg-b').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true');
        drawPick(); upd();
      } }, h('span', { text: t('ex_k_' + k) }));
      kinds.appendChild(b);
    });
    var info = h('p', { class: 'pf-ex-plabel', 'aria-live': 'polite', text: X.periodLabel(r.lang, r.period.from, r.period.to) });
    card.appendChild(kinds); card.appendChild(pick); card.appendChild(info);
    drawPick();
    // who and for whom
    var titleIn = h('input', { type: 'text', value: curTitle(), maxlength: 200, disabled: off, 'aria-label': t('ex_p_title') });
    titleIn.addEventListener('input', function () { r.titleAuto = false; r.title = titleIn.value; touch(); hdr(); });
    var reset = h('button', { type: 'button', class: 'pf-link', hidden: r.titleAuto, text: t('ex_p_title_reset'), onclick: function () { r.titleAuto = true; titleIn.value = curTitle(); reset.hidden = true; touch(); hdr(); } });
    titleIn.addEventListener('input', function () { reset.hidden = false; });
    var inp = function (key, label, max, ph, extra) {
      var i = h('input', { type: 'text', value: r[key] || '', maxlength: max, placeholder: ph || '', disabled: off, 'aria-label': label, list: extra });
      i.addEventListener('input', function () { r[key] = i.value; if (key === 'person' && r.titleAuto) { titleIn.value = curTitle(); } touch(); hdr(); });
      return i;
    };
    var who = h('div', { class: 'pf-card pf-ex-card' }, h('h3', { text: t('ex_p_who') }),
      h('div', { class: 'pf-ex-grid' }, field(t('ex_p_person'), inp('person', t('ex_p_person'), 120)), field(t('ex_p_billable'), inp('billableTo', t('ex_p_billable'), 120, t('ex_p_billable_ph')), null, t('ex_p_billable_help'))),
      h('div', { class: 'pf-ex-grid' }, field(t('ex_p_title'), titleIn, 'wide'), reset));
    var cur = h('select', { disabled: off, 'aria-label': t('ex_p_currency') }, ['EUR', 'CHF', 'GBP', 'USD', 'SEK', 'DKK', 'PLN', 'CZK'].concat(['EUR', 'CHF', 'GBP', 'USD', 'SEK', 'DKK', 'PLN', 'CZK'].indexOf(r.currency) < 0 ? [r.currency] : []).map(function (x) { return h('option', { value: x, selected: x === r.currency, text: x }); }));
    cur.addEventListener('change', function () { r.currency = cur.value; delete r.rates[cur.value]; touch(); });
    var ctry = h('select', { disabled: off, 'aria-label': t('ex_p_country') }, ['DE', 'AT', 'CH', 'IT', 'EN'].map(function (x) { return h('option', { value: x, selected: x === r.country, text: t('country_' + x) }); }));
    ctry.addEventListener('change', function () { r.country = ctry.value; var pr = ({ DE: [1900, 700, 0], AT: [2000, 1000, 0], CH: [810, 260, 380, 0], IT: [2200, 1000, 500, 400, 0], EN: [2000, 500, 0] })[r.country]; s.def.vatPresets = pr; s.def.perDiemGuidance = r.country === 'DE'; if (!s.def.mileageCustom) { s.def.mileageMil = ({ DE: 300, AT: 420, CH: 700, IT: 300, EN: 450 })[r.country] || 300; } if (r.country === 'CH' && r.currency === 'EUR') { r.currency = 'CHF'; cur.value = 'CHF'; } touch(); });
    var tags = h('datalist', { id: 'pf-ex-tags' }, (def.tags || []).map(function (x) { return h('option', { value: x }); }));
    var flt = h('div', { class: 'pf-card pf-ex-card' }, h('h3', { text: t('ex_p_filter') }), h('p', { class: 'pf-muted', text: t('ex_p_filter_help') }),
      h('div', { class: 'pf-ex-grid' },
        field(t('ex_p_tag'), (function () { var i = h('input', { type: 'text', value: r.filters.tag, list: 'pf-ex-tags', disabled: off, 'aria-label': t('ex_p_tag') }); i.addEventListener('input', function () { r.filters.tag = i.value; touch(); }); return i; })()),
        field(t('ex_p_corr'), (function () { var i = h('input', { type: 'text', value: r.filters.correspondent, disabled: off, 'aria-label': t('ex_p_corr') }); i.addEventListener('input', function () { r.filters.correspondent = i.value; touch(); }); return i; })())),
      h('div', { class: 'pf-ex-grid' }, field(t('ex_p_currency'), cur), field(t('ex_p_country'), ctry, null, t('ex_p_country_help'))), tags);
    body.appendChild(h('div', { class: 'pf-ex-cols' }, card, who));
    body.appendChild(flt);
    body.appendChild(navButtons(c, box, { nextLabel: 'ex_find' }));
  }

  /* ------------------------------------------------------------------ step 2: receipts */
  function loadCandidates(c, box) {
    var s = E;
    var q = { from: s.rep.period.from, to: s.rep.period.to, tag: s.rep.filters.tag, correspondent: s.rep.filters.correspondent };
    if (s.rep.id) { q.reportId = s.rep.id; }
    return api('POST', '/candidates', q).then(function (r) {
      s.cands = r;
      var have = {}; s.rep.lines.forEach(function (l) { if (l.docId) { have[l.docId] = true; } });
      var first = !s.candsSeen; s.candsSeen = true;
      var sel = {};
      r.items.forEach(function (i) { sel[i.docId] = have[i.docId] ? true : (first && !s.rep.lines.length ? X.preTick(i) : (s.sel[i.docId] != null ? s.sel[i.docId] : false)); });
      // a receipt that is already in the report but outside the filter stays selected
      s.rep.lines.forEach(function (l) { if (l.docId && sel[l.docId] == null) { sel[l.docId] = true; } });
      s.sel = sel;
      r.items.forEach(function (i) { s.dups[i.docId] = i.dup; });
      return r;
    });
  }
  function applySelection() {
    var s = E, byDoc = {};
    s.rep.lines.forEach(function (l) { if (l.docId) { byDoc[l.docId] = l; } });
    var keep = s.rep.lines.filter(function (l) { return !l.docId || s.sel[l.docId] !== false; });
    var add = [];
    ((s.cands && s.cands.items) || []).forEach(function (i) { if (s.sel[i.docId] && !byDoc[i.docId]) { add.push(X.lineFromCandidate(i, s.def, uid())); } });
    s.rep.lines = keep.concat(add);
    s.dirty = true;
  }
  function stepReceipts(body, c, box) {
    var s = E, off = ro();
    var host = h('div', { class: 'pf-ex-cands' });
    body.appendChild(host);
    var draw = function () {
      host.innerHTML = '';
      var items = s.cands.items;
      var n = items.filter(function (i) { return s.sel[i.docId]; }).length;
      var sum = items.filter(function (i) { return s.sel[i.docId]; }).reduce(function (a, i) { return a + i.amount; }, 0);
      var head = h('div', { class: 'pf-card pf-ex-card pf-ex-sel-head' },
        h('div', null, h('h3', { text: t('ex_r_title') }), h('p', { class: 'pf-muted', text: t('ex_r_sub', { p: X.periodLabel(s.rep.lang, s.rep.period.from, s.rep.period.to) }) })),
        h('div', { class: 'pf-ex-selsum' }, h('b', { class: 'pf-ex-n', text: String(n) }), h('span', { text: ' / ' + items.length }), h('b', { class: 'pf-ex-amt', text: ' ' + money(sum) })),
        h('div', { class: 'pf-ex-selbtns' }, h('button', { type: 'button', class: 'pf-btn pf-btn-s', disabled: off, onclick: function () { items.forEach(function (i) { s.sel[i.docId] = true; }); draw(); } }, t('ex_r_all')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', disabled: off, onclick: function () { items.forEach(function (i) { s.sel[i.docId] = false; }); draw(); } }, t('ex_r_none'))));
      host.appendChild(head);
      if (s.cands.claimed) { host.appendChild(h('p', { class: 'pf-muted pf-ex-claimed' }, PF.icon('lock', 14), ' ', t('ex_r_claimed', { n: s.cands.claimed }))); }
      if (!items.length) {
        host.appendChild(h('div', { class: 'pf-empty slim' }, c.emptyArt('search'), h('h3', { text: t('ex_r_empty') }), h('p', { class: 'pf-sub', text: t('ex_r_empty_text') }),
          h('button', { type: 'button', class: 'pf-btn', onclick: function () { goStep(c, box, 0); } }, t('ex_r_change_period'))));
        return;
      }
      var list = h('ul', { class: 'pf-ex-cl', role: 'list' });
      items.forEach(function (i, k) {
        var ck = h('input', { type: 'checkbox', checked: !!s.sel[i.docId], disabled: off, 'aria-label': (i.vendor || i.name) + ' ' + i.date });
        var row = h('li', { class: 'pf-ex-ci' + (s.sel[i.docId] ? ' on' : ''), style: { animationDelay: Math.min(k, 14) * 25 + 'ms' } },
          h('label', { class: 'pf-ex-cl-l' }, ck,
            i.thumb ? h('img', { class: 'pf-ex-th', src: PF.url('/api/doc/' + i.docId + '/thumb'), alt: '', loading: 'lazy' }) : h('span', { class: 'pf-ex-th ph', 'aria-hidden': 'true' }, PF.icon('receipt', 18)),
            h('span', { class: 'pf-ex-ci-m' }, h('b', { text: i.vendor || i.name }), h('small', { class: 'pf-muted', text: [fmtDate(i.date), PF.typeLabel(i.type), i.invoiceNo || ''].filter(Boolean).join(' · ') }))),
          h('span', { class: 'pf-ex-ci-tags' }, catChip(i.category),
            i.vat ? h('span', { class: 'pf-ex-badge ok', title: t('ex_vat_found') }, i.vat.bp != null ? X.fmtBp(i.vat.bp, PF.lang) + ' ' + t('ex_vat') : t('ex_vat')) : null,
            i.review ? h('span', { class: 'pf-ex-badge warn', title: t('ex_r_review') }, t('ex_r_review_s')) : null,
            (i.dup && i.dup.length) ? h('span', { class: 'pf-ex-badge warn', title: t('ex_r_dup') }, PF.icon('copy', 11), t('ex_r_dup_s')) : null),
          h('b', { class: 'pf-ex-ci-a', text: PF.money(i.amount, i.currency || s.rep.currency) }),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', 'aria-label': t('ex_r_open') + ' ' + (i.vendor || i.name), title: t('ex_r_open'), onclick: function () { c.openDoc(i.docId); } }, PF.icon('eye', 14)));
        ck.addEventListener('change', function () { s.sel[i.docId] = ck.checked; row.classList.toggle('on', ck.checked); updSum(); });
        list.appendChild(row);
      });
      host.appendChild(h('section', { class: 'pf-card pf-ex-card' }, list));
      var updSum = function () {
        var nn = items.filter(function (i) { return s.sel[i.docId]; }), sm = nn.reduce(function (a, i) { return a + i.amount; }, 0);
        host.querySelector('.pf-ex-n').textContent = String(nn.length); host.querySelector('.pf-ex-amt').textContent = ' ' + money(sm);
      };
    };
    var go = function () { draw(); body.appendChild(navButtons(c, box, { nextLabel: 'ex_to_details' })); };
    if (s.cands && s.candsFor === JSON.stringify([s.rep.period, s.rep.filters])) { go(); return; }
    host.appendChild(h('div', { class: 'pf-skel pf-skel-card' }));
    s.candsFor = JSON.stringify([s.rep.period, s.rep.filters]);
    loadCandidates(c, box).then(go).catch(function (e) { s.candsFor = null; c.fail(e); });
  }

  /* ------------------------------------------------------------------ step 3: details */
  var live = { total: null, lines: {}, rates: null, donut: null };
  function refreshLive() {
    var s = E; if (!s || !s.comp) { return; }
    if (live.total && live.total.isConnected) { drawTotals(live.total); }
    var byId = {}; s.comp.lines.forEach(function (l) { byId[l.id] = l; });
    Object.keys(live.lines).forEach(function (id) {
      var r = live.lines[id], l = byId[id]; if (!r || !r.el.isConnected) { return; }
      if (!l) { return; }
      r.net.textContent = money(l.net); r.vat.textContent = money(l.vat); r.gross.textContent = money(l.gross);
      r.el.classList.toggle('bad', !l.ok);
      r.err.textContent = l.ok ? '' : l.errors.map(errText).join(' · ');
      if (r.amountEl && l.kind === 'mileage') { r.amountEl.textContent = money(l.amount); }
      if (r.amountEl && l.kind === 'perdiem') { r.amountEl.textContent = money(l.amount); }
      r.dup.hidden = !(s.comp.warnings || []).some(function (w) { return w.lines.indexOf(id) >= 0; }) && !(l.docId && (s.dups[l.docId] || []).some(function (d) { return s.rep.lines.some(function (x) { return x.docId === d; }); }));
    });
    var cur = Object.keys(foreign()).join(',');
    if (live.rates && live.rates.isConnected && live.rates.getAttribute('data-cur') !== cur) { drawRates(live.rates); }
    else if (live.rates && live.rates.isConnected) { markRates(live.rates); }
    var ct = document.querySelector('.pf-ex-livedonut'); if (ct) { drawDonut(ct, s.comp, true); }
  }
  function foreign() {
    var out = {};
    E.rep.lines.forEach(function (l) { if (l.kind !== 'mileage' && l.kind !== 'perdiem' && l.currency && l.currency !== E.rep.currency) { out[l.currency] = true; } });
    return out;
  }
  function drawTotals(el) {
    var c = E.comp.totals, cur = E.rep.currency;
    var set = function (cls, v) { var n = el.querySelector(cls); if (n) { tween(n, v, function (x) { return PF.money(Math.round(x), cur); }, 450); } };
    set('.pf-ex-t-gross', c.gross); set('.pf-ex-t-net', c.net); set('.pf-ex-t-vat', c.vat); set('.pf-ex-t-reimb', c.reimbursable);
    var comp = el.querySelector('.pf-ex-t-comp'); if (comp) { comp.hidden = !c.company; comp.querySelector('b').textContent = money(c.company); }
    var cnt = el.querySelector('.pf-ex-t-count'); if (cnt) { cnt.textContent = t('ex_n_items', { n: c.count }); }
    var pb = el.querySelector('.pf-ex-t-problems'); if (pb) { pb.hidden = !E.comp.errors.length; pb.textContent = t('ex_n_problems', { n: nLines(E.comp.errors) }); }
  }
  function totalsBar() {
    var el = h('div', { class: 'pf-ex-totals pf-card', role: 'status' },
      h('div', { class: 'pf-ex-t' }, h('span', { class: 'pf-muted', text: t('ex_t_total') }), h('b', { class: 'pf-ex-t-gross', text: '0' }), h('small', { class: 'pf-ex-t-count pf-muted' })),
      h('div', { class: 'pf-ex-t' }, h('span', { class: 'pf-muted', text: t('ex_t_net') }), h('b', { class: 'pf-ex-t-net', text: '0' })),
      h('div', { class: 'pf-ex-t' }, h('span', { class: 'pf-muted', text: t('ex_t_vat') }), h('b', { class: 'pf-ex-t-vat', text: '0' })),
      h('div', { class: 'pf-ex-t hi' }, h('span', { class: 'pf-muted', text: t('ex_t_reimb') }), h('b', { class: 'pf-ex-t-reimb', text: '0' }), h('small', { class: 'pf-ex-t-comp pf-muted', hidden: true }, t('ex_t_company') + ' ', h('b'))),
      h('span', { class: 'pf-ex-t-problems pf-ex-badge warn', hidden: true }));
    live.total = el;
    if (E.comp) { drawTotals(el); }
    return el;
  }

  var VAT_NONE = 'none', VAT_AMOUNT = 'amount';
  function lineCard(l, c, listEl, redrawList) {
    var s = E, off = ro(), lang = PF.lang;
    var card = h('li', { class: 'pf-ex-line k-' + l.kind, 'data-id': l.id });
    var ref = { el: card };
    var upd = function (re) { touch(); if (re) { redrawList(); } };
    var txt = function (key, label, max, cls, ph) {
      var i = h('input', { type: 'text', value: l[key] || '', maxlength: max, disabled: off, placeholder: ph || '', 'aria-label': label });
      i.addEventListener('input', function () { l[key] = i.value; touch(); });
      return field(label, i, cls);
    };
    var date = h('input', { type: 'date', value: l.date, disabled: off, 'aria-label': t('ex_l_date') });
    date.addEventListener('change', function () { l.date = date.value; upd(false); });
    var num = h('span', { class: 'pf-ex-no', text: '#' + (s.rep.lines.indexOf(l) + 1) });
    var handle = h('button', { type: 'button', class: 'pf-ex-handle', disabled: off, 'aria-label': t('ex_l_move') + ' ' + (l.vendor || ''), title: t('ex_l_move_help'), draggable: false }, PF.icon('menu', 16));
    var mv = function (d, focusDir) {
      var i = s.rep.lines.indexOf(l), j = i + d; if (j < 0 || j >= s.rep.lines.length) { return; }
      s.rep.lines = X.move(s.rep.lines, i, j); touch(); redrawList(l.id, focusDir);
    };
    handle.addEventListener('keydown', function (e) { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); mv(e.key === 'ArrowUp' ? -1 : 1, 'handle'); } });
    handle.addEventListener('pointerdown', function () { card.draggable = !off; });
    card.addEventListener('dragstart', function (e) { if (!card.draggable) { return; } e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; card.classList.add('drag'); });
    card.addEventListener('dragend', function () { card.draggable = false; card.classList.remove('drag'); listEl.querySelectorAll('.over').forEach(function (x) { x.classList.remove('over'); }); });
    card.addEventListener('dragover', function (e) { e.preventDefault(); card.classList.add('over'); });
    card.addEventListener('dragleave', function () { card.classList.remove('over'); });
    card.addEventListener('drop', function (e) {
      e.preventDefault(); card.classList.remove('over');
      var from = s.rep.lines.map(function (x) { return x.id; }).indexOf(e.dataTransfer.getData('text/plain')), to = s.rep.lines.indexOf(l);
      if (from >= 0 && to >= 0 && from !== to) { s.rep.lines = X.move(s.rep.lines, from, to); touch(); redrawList(); }
    });
    var up = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost pf-ex-mv', disabled: off || s.rep.lines.indexOf(l) === 0, 'aria-label': t('ex_l_up'), title: t('ex_l_up'), onclick: function () { mv(-1, 'up'); } }, PF.icon('arrowup', 14));
    var down = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost pf-ex-mv dn', disabled: off || s.rep.lines.indexOf(l) === s.rep.lines.length - 1, 'aria-label': t('ex_l_down'), title: t('ex_l_down'), onclick: function () { mv(1, 'down'); } }, PF.icon('arrowup', 14));
    var rm = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost pf-ex-rm', disabled: off, 'aria-label': t('ex_l_remove') + ' ' + (l.vendor || ''), title: l.docId ? t('ex_l_remove_receipt') : t('ex_l_remove'), onclick: function () {
      var i = s.rep.lines.indexOf(l); s.rep.lines.splice(i, 1);
      if (l.docId) { s.sel[l.docId] = false; }
      touch(); redrawList();
      PF.toast(t('ex_l_removed'), t('undo'), function () { s.rep.lines.splice(Math.min(i, s.rep.lines.length), 0, l); if (l.docId) { s.sel[l.docId] = true; } touch(); redrawList(); });
    } }, PF.icon('trash', 14));
    ref.dup = h('span', { class: 'pf-ex-badge warn', hidden: true, title: t('ex_r_dup') }, PF.icon('copy', 11), t('ex_r_dup_s'));
    var vend = h('input', { type: 'text', value: l.vendor || '', maxlength: 190, disabled: off, 'aria-label': l.kind === 'mileage' ? t('ex_m_route') : t('ex_l_vendor'), placeholder: l.kind === 'mileage' ? t('ex_m_route_ph') : (l.kind === 'perdiem' ? t('ex_d_label_ph') : '') });
    vend.addEventListener('input', function () { l[l.kind === 'mileage' || l.kind === 'perdiem' ? 'vendor' : 'vendor'] = vend.value; touch(); });
    var top = h('div', { class: 'pf-ex-line-top' }, handle, num, h('span', { class: 'pf-ex-kind', text: t('ex_kind_' + l.kind) }), vend, ref.dup, h('div', { class: 'pf-ex-line-act' }, up, down, rm));
    card.appendChild(top);
    var fields = h('div', { class: 'pf-ex-line-grid' });
    fields.appendChild(field(t('ex_l_date'), date));
    if (l.kind === 'mileage') {
      var km = h('input', { type: 'text', inputmode: 'decimal', value: l.km != null ? String(l.km).replace('.', lang === 'en' ? '.' : ',') : '', disabled: off, 'aria-label': t('ex_m_km') });
      km.addEventListener('input', function () { l.km = km.value; touch(); });
      var rate = h('input', { type: 'text', inputmode: 'decimal', value: l.rateMil ? PF.amountInput(Math.round(l.rateMil / 10), lang) : '', disabled: off, 'aria-label': t('ex_m_rate') });
      rate.addEventListener('input', function () { var v = PF.parseAmount(rate.value); l.rateMil = v == null ? 0 : v * 10; touch(); });
      ref.amountEl = h('b', { class: 'pf-ex-calc', text: '' });
      fields.appendChild(field(t('ex_m_km'), km)); fields.appendChild(field(t('ex_m_rate'), rate, null, s.def.country === 'DE' ? t('ex_m_help_de') : t('ex_m_help')));
      fields.appendChild(h('div', { class: 'pf-ex-f' }, h('span', { text: t('ex_l_amount') }), ref.amountEl));
    } else if (l.kind === 'perdiem') {
      var qty = h('input', { type: 'number', min: 1, max: 366, value: l.qty || 1, disabled: off, 'aria-label': t('ex_d_qty') });
      qty.addEventListener('input', function () { l.qty = parseInt(qty.value, 10) || 0; touch(); });
      var unit = h('input', { type: 'text', inputmode: 'decimal', value: l.unit ? PF.amountInput(l.unit, lang) : '', disabled: off, 'aria-label': t('ex_d_unit') });
      unit.addEventListener('input', function () { var v = PF.parseAmount(unit.value); l.unit = v == null ? 0 : v; touch(); });
      ref.amountEl = h('b', { class: 'pf-ex-calc', text: '' });
      fields.appendChild(field(t('ex_d_qty'), qty)); fields.appendChild(field(t('ex_d_unit'), unit, null, t('ex_d_help')));
      fields.appendChild(h('div', { class: 'pf-ex-f' }, h('span', { text: t('ex_l_amount') }), ref.amountEl));
    } else {
      var cat = h('select', { disabled: off, 'aria-label': t('ex_l_category') }, s.def.receiptCategories.map(function (k) { return h('option', { value: k, selected: k === l.category, text: t('ex_cat_' + k) }); }));
      cat.addEventListener('change', function () { l.category = cat.value; touch(); });
      var amt = h('input', { type: 'text', inputmode: 'decimal', value: PF.amountInput(l.amount, lang), disabled: off, 'aria-label': t('ex_l_amount') });
      amt.addEventListener('input', function () { var v = PF.parseAmount(amt.value); l.amount = v == null ? 0 : v; amt.classList.toggle('bad', v == null || v === 0); if (l.vatSource === 'default' || l.vatSource === 'manual') { /* the rate stays, the amount follows */ } touch(); });
      var cur = h('input', { type: 'text', value: l.currency || s.rep.currency, maxlength: 3, list: 'pf-ex-cur', disabled: off, 'aria-label': t('ex_l_currency'), class: 'pf-ex-cur' });
      cur.addEventListener('input', function () { l.currency = cur.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); touch(); });
      cur.addEventListener('blur', function () { cur.value = l.currency; refreshLive(); });
      fields.appendChild(field(t('ex_l_category'), cat));
      fields.appendChild(h('div', { class: 'pf-ex-f pf-ex-money' }, h('span', { text: t('ex_l_amount') }), h('div', { class: 'pf-ex-inl' }, amt, cur)));
      // VAT
      var presets = (s.def.vatPresets || []).slice();
      if (l.vatBp != null && presets.indexOf(l.vatBp) < 0) { presets.push(l.vatBp); }
      var vs = h('select', { disabled: off, 'aria-label': t('ex_l_vat') }, presets.map(function (b) { return h('option', { value: String(b), text: X.fmtBp(b, lang) }); }).concat([h('option', { value: VAT_AMOUNT, text: t('ex_vat_amount') }), h('option', { value: VAT_NONE, text: t('ex_vat_none') })]));
      vs.value = X.vatMode(l);
      var vamt = h('input', { type: 'text', inputmode: 'decimal', value: l.vatCents != null ? PF.amountInput(l.vatCents, lang) : '', disabled: off, 'aria-label': t('ex_vat_amount'), hidden: vs.value !== VAT_AMOUNT, class: 'pf-ex-vamt' });
      vamt.addEventListener('input', function () { var v = PF.parseAmount(vamt.value); l.vatCents = v == null ? 0 : v; l.vatBp = null; l.vatSource = 'manual'; touch(); });
      vs.addEventListener('change', function () {
        var v = vs.value;
        if (v === VAT_AMOUNT) { l.vatBp = null; l.vatCents = l.vatCents != null ? l.vatCents : 0; l.vatSource = 'manual'; vamt.hidden = false; vamt.value = PF.amountInput(l.vatCents, lang); vamt.focus(); }
        else if (v === VAT_NONE) { l.vatBp = null; l.vatCents = null; l.vatSource = 'none'; vamt.hidden = true; }
        else { l.vatBp = +v; l.vatCents = null; l.vatSource = 'manual'; vamt.hidden = true; }
        touch();
      });
      fields.appendChild(h('div', { class: 'pf-ex-f' }, h('span', { text: t('ex_l_vat') }), h('div', { class: 'pf-ex-inl' }, vs, vamt), l.vatSource === 'default' ? h('small', { class: 'pf-ex-assumed', text: t('ex_vat_assumed') }) : (l.vatSource === 'document' || l.vatSource === 'text' ? h('small', { class: 'pf-ex-found', text: t('ex_vat_found') }) : null)));
    }
    var pay = h('div', { class: 'pf-seg pf-ex-pay', role: 'radiogroup', 'aria-label': t('ex_l_payment') }, ['private', 'company'].map(function (k) {
      var b = h('button', { type: 'button', role: 'radio', 'aria-checked': l.payment === k ? 'true' : 'false', class: 'pf-seg-b' + (l.payment === k ? ' on' : ''), disabled: off, onclick: function () {
        l.payment = k; pay.querySelectorAll('.pf-seg-b').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true'); touch();
      } }, h('span', { text: t('ex_pay_' + k) }));
      return b;
    }));
    fields.appendChild(h('div', { class: 'pf-ex-f' }, h('span', { text: t('ex_l_payment') }), pay));
    card.appendChild(fields);
    var more = h('details', { class: 'pf-ex-more' }, h('summary', { text: t('ex_l_more') }),
      h('div', { class: 'pf-ex-line-grid' }, txt('description', t('ex_l_desc'), 250, 'wide'), txt('billable', t('ex_p_billable'), 120), txt('note', t('ex_l_note'), 300, 'wide')));
    card.appendChild(more);
    ref.net = h('b', { text: '' }); ref.vat = h('b', { text: '' }); ref.gross = h('b', { text: '' }); ref.err = h('span', { class: 'pf-ex-err', role: 'alert' });
    card.appendChild(h('div', { class: 'pf-ex-line-sum' }, h('span', { class: 'pf-muted' }, t('ex_t_net') + ' ', ref.net), h('span', { class: 'pf-muted' }, t('ex_t_vat') + ' ', ref.vat), h('span', { class: 'pf-ex-gross' }, ref.gross), ref.err));
    live.lines[l.id] = ref;
    return card;
  }

  function rateHint(cur) { return t('ex_rate_hint', { c: cur, b: E.rep.currency }); }
  function drawRates(el) {
    var s = E, off = ro(), fx = Object.keys(foreign()).sort();
    el.innerHTML = ''; el.setAttribute('data-cur', fx.join(','));
    el.hidden = !fx.length;
    if (!fx.length) { return; }
    el.appendChild(h('h3', { text: t('ex_rates') }));
    el.appendChild(h('p', { class: 'pf-muted', text: t('ex_rates_help') }));
    fx.forEach(function (k) {
      var r = s.rep.rates[k] || (s.rep.rates[k] = { rate: '', note: '' });
      var rate = h('input', { type: 'text', inputmode: 'decimal', value: r.rate, disabled: off, 'aria-label': rateHint(k), placeholder: PF.lang === 'en' ? '0.9200' : '0,9200' });
      rate.addEventListener('input', function () { r.rate = rate.value; touch(); });
      var note = h('input', { type: 'text', value: r.note, maxlength: 120, disabled: off, 'aria-label': t('ex_rate_note'), placeholder: t('ex_rate_note_ph') });
      note.addEventListener('input', function () { r.note = note.value; touch(); });
      el.appendChild(h('div', { class: 'pf-ex-rate', 'data-cur': k }, h('b', { text: '1 ' + k + ' =' }), field(rateHint(k), rate), field(t('ex_rate_note'), note)));
    });
    markRates(el);
  }
  function markRates(el) {
    var bad = {};
    ((E.comp && E.comp.errors) || []).forEach(function (e) { if (String(e.code).indexOf('rate:') === 0) { bad[String(e.code).slice(5)] = true; } });
    el.querySelectorAll('.pf-ex-rate').forEach(function (r) { var k = r.getAttribute('data-cur'); r.classList.toggle('bad', !!bad[k]); var i = r.querySelector('input'); if (i) { i.classList.toggle('bad', !!bad[k]); } });
  }

  function stepDetails(body, c, box) {
    var s = E, off = ro();
    live = { total: null, lines: {}, rates: null, donut: null };
    body.appendChild(totalsBar());
    var cur = h('datalist', { id: 'pf-ex-cur' }, ['EUR', 'CHF', 'USD', 'GBP', 'SEK', 'DKK', 'PLN', 'CZK', 'HUF', 'JPY', 'CAD', 'AUD'].map(function (x) { return h('option', { value: x }); }));
    body.appendChild(cur);
    var list = h('ol', { class: 'pf-ex-lines', 'aria-label': t('ex_step_details') });
    var redraw = function (focusId, dir) {
      live.lines = {};
      list.innerHTML = '';
      if (!s.rep.lines.length) { list.appendChild(h('li', { class: 'pf-empty slim' }, c.emptyArt('search'), h('h3', { text: t('ex_d_empty') }), h('p', { class: 'pf-sub', text: t('ex_d_empty_text') }))); }
      s.rep.lines.forEach(function (l) { list.appendChild(lineCard(l, c, list, redraw)); });
      refreshLive();
      if (focusId) { var f = list.querySelector('[data-id="' + focusId + '"] ' + (dir === 'up' ? '.pf-ex-mv:not(.dn)' : (dir === 'down' ? '.pf-ex-mv.dn' : '.pf-ex-handle'))); if (f && !f.disabled) { f.focus(); } else { var g = list.querySelector('[data-id="' + focusId + '"] .pf-ex-handle'); if (g) { g.focus(); } } }
    };
    body.appendChild(list);
    var rates = h('section', { class: 'pf-card pf-ex-card pf-ex-rates' });
    live.rates = rates; body.appendChild(rates); drawRates(rates);
    if (!off) {
      var add = function (kind) {
        var d = s.def, l = { id: uid(), kind: kind, date: (s.rep.period.to < d.today ? s.rep.period.to : d.today) > s.rep.period.from ? (s.rep.period.to < d.today ? s.rep.period.to : d.today) : s.rep.period.from, vendor: '', description: '', category: 'other', currency: s.rep.currency, payment: 'private', billable: s.rep.billableTo || '', note: '' };
        if (kind === 'mileage') { l.km = ''; l.rateMil = d.mileageMil; l.category = 'mileage'; } else if (kind === 'perdiem') { l.qty = 1; l.unit = d.perDiemGuidance && d.perDiem ? d.perDiem.over8 : 0; l.category = 'perdiem'; l.vendor = d.perDiemGuidance ? t('ex_d_over8') : ''; } else { l.kind = 'manual'; l.amount = 0; l.vatBp = (d.vatPresets || [])[0] != null ? d.vatPresets[0] : null; l.vatCents = null; l.vatSource = 'default'; }
        return l;
      };
      var addRow = h('section', { class: 'pf-card pf-ex-card pf-ex-add' }, h('h3', { text: t('ex_add_title') }), h('p', { class: 'pf-muted', text: t('ex_add_text') }),
        h('div', { class: 'pf-ex-addbtns' },
          h('button', { type: 'button', class: 'pf-btn', onclick: function () { var l = add('manual'); s.rep.lines.push(l); touch(); redraw(l.id, 'handle'); list.querySelector('[data-id="' + l.id + '"] input[type=text]').focus(); } }, PF.icon('plus', 15), t('ex_add_manual')),
          h('button', { type: 'button', class: 'pf-btn', onclick: function () { var l = add('mileage'); s.rep.lines.push(l); touch(); redraw(); list.querySelector('[data-id="' + l.id + '"] input[type=text]').focus(); } }, PF.icon('car', 15), t('ex_add_mileage')),
          h('button', { type: 'button', class: 'pf-btn', onclick: function () { var l = add('perdiem'); s.rep.lines.push(l); touch(); redraw(); list.querySelector('[data-id="' + l.id + '"] input[type=text]').focus(); } }, PF.icon('cart', 15), t('ex_add_perdiem'))),
        s.def.perDiemGuidance ? h('p', { class: 'pf-note pf-ex-guid' }, PF.icon('alert', 15), h('span', { text: t('ex_d_guidance') })) : null);
      body.appendChild(addRow);
    }
    body.appendChild(navButtons(c, box, { nextLabel: 'ex_to_review' }));
    redraw();
    if (!s.comp) { schedulePreview(); }
  }

  /* ------------------------------------------------------------------ donut */
  function drawDonut(host, comp, keep) {
    var cats = comp.byCategory, cur = E.rep.currency;
    var arcs = X.arcs(cats), R = 54, C = 2 * Math.PI * R;
    if (!keep || !host.firstChild) { host.innerHTML = ''; }
    var svg = host.querySelector('svg');
    if (!svg) {
      svg = PF.svg('svg', { viewBox: '0 0 140 140', class: 'pf-ex-donut', role: 'img', 'aria-label': t('ex_by_cat') });
      svg.appendChild(PF.svg('circle', { cx: 70, cy: 70, r: R, fill: 'none', 'stroke-width': 18, class: 'pf-ring-bg' }));
      host.appendChild(svg);
      var mid = PF.svg('text', { x: 70, y: 68, 'text-anchor': 'middle', class: 'pf-ex-dn' }); mid.textContent = '';
      var sub = PF.svg('text', { x: 70, y: 84, 'text-anchor': 'middle', class: 'pf-ex-dl' }); sub.textContent = cur;
      svg.appendChild(mid); svg.appendChild(sub);
    }
    svg.querySelectorAll('circle.arc').forEach(function (n) { n.remove(); });
    arcs.forEach(function (a) {
      if (a.len <= 0) { return; }
      var gap = arcs.length > 1 ? 1.5 : 0, len = Math.max(0.5, a.len * C - gap);
      var n = PF.svg('circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: X.CAT_COLORS[a.key] || X.CAT_COLORS.other, 'stroke-width': 18, transform: 'rotate(-90 70 70)', class: 'arc', 'stroke-dasharray': '0 ' + C, 'stroke-dashoffset': -a.start * C });
      svg.insertBefore(n, svg.querySelector('text'));
      requestAnimationFrame(function () { requestAnimationFrame(function () { n.setAttribute('stroke-dasharray', len + ' ' + (C - len)); }); });
    });
    var mid2 = svg.querySelector('.pf-ex-dn'); if (mid2) { mid2.textContent = PF.moneyShort(comp.totals.gross, cur).replace(/\s?[A-Z]{3}$/, ''); }
    var leg = host.querySelector('.pf-ex-legend');
    if (!leg) { leg = h('ul', { class: 'pf-ex-legend' }); host.appendChild(leg); }
    leg.innerHTML = '';
    cats.forEach(function (k) {
      leg.appendChild(h('li', null, h('i', { style: { background: X.CAT_COLORS[k.key] || X.CAT_COLORS.other } }), h('span', { text: t('ex_cat_' + k.key) }), h('b', { text: PF.money(k.gross, cur) }), h('small', { class: 'pf-muted', text: Math.round(k.share * 100) + ' %' })));
    });
  }

  /* ------------------------------------------------------------------ step 4: review */
  function stepReview(body, c, box) {
    var s = E, comp = s.comp, cur = s.rep.currency;
    if (!comp) { body.appendChild(h('div', { class: 'pf-skel pf-skel-card' })); api('POST', '/preview', { currency: cur, lines: s.rep.lines, rates: s.rep.rates }).then(function (r) { s.comp = r.computed; box.innerHTML = ''; drawWizard(box, c); }).catch(c.fail); return; }
    live = { total: null, lines: {}, rates: null, donut: null };
    var tot = comp.totals;
    var hero = h('section', { class: 'pf-card pf-ex-hero' },
      h('div', null, h('span', { class: 'pf-muted', text: t('ex_t_total') }), h('b', { class: 'pf-ex-big', text: '0' }), h('small', { class: 'pf-muted', text: t('ex_n_items', { n: tot.count }) + (tot.receipts ? ' · ' + t('ex_n_receipts', { n: tot.receipts }) : '') })),
      h('div', null, h('span', { class: 'pf-muted', text: t('ex_t_reimb') }), h('b', { class: 'pf-ex-big ok', text: '0' }), tot.company ? h('small', { class: 'pf-muted', text: t('ex_t_company') + ' ' + money(tot.company) }) : null),
      h('div', { class: 'pf-ex-split' }, h('span', { class: 'pf-muted', text: t('ex_t_net') + ' ' + money(tot.net) }), h('span', { class: 'pf-muted', text: t('ex_t_vat') + ' ' + money(tot.vat) })));
    var bigs = hero.querySelectorAll('.pf-ex-big');
    PF.countUp(bigs[0], tot.gross, function (v) { return PF.money(Math.round(v), cur); }, 700); PF.countUp(bigs[1], tot.reimbursable, function (v) { return PF.money(Math.round(v), cur); }, 700);
    body.appendChild(hero);
    // problems and warnings
    var probs = comp.errors, warn = comp.warnings || [];
    if (probs.length) {
      var ul = h('ul', { class: 'pf-ex-problems' }, probs.slice(0, 8).map(function (e) { return h('li', { text: '#' + e.no + ': ' + errText(e.code) }); }));
      body.appendChild(h('div', { class: 'pf-note warn pf-ex-warnbox', role: 'alert' }, PF.icon('alert', 17), h('span', null, h('b', { text: t('ex_n_problems', { n: nLines(probs) }) }), ul), h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { goStep(c, box, 2); } }, t('ex_fix'))));
    }
    if (!tot.count && !probs.length) { body.appendChild(h('div', { class: 'pf-note warn', role: 'alert' }, PF.icon('alert', 17), h('span', { text: t('ex_empty_report') }))); }
    var dupDocs = s.rep.lines.filter(function (l) { return l.docId && (s.dups[l.docId] || []).some(function (d) { return s.rep.lines.some(function (x) { return x.docId === d; }); }); });
    if (warn.length || dupDocs.length) {
      body.appendChild(h('div', { class: 'pf-note warn pf-ex-warnbox', role: 'note' }, PF.icon('copy', 17), h('span', null, h('b', { text: t('ex_dup_title') }), ' ', t('ex_dup_text', { n: warn.length + dupDocs.length })), h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { goStep(c, box, 2); } }, t('ex_check'))));
    }
    var donutHost = h('div', { class: 'pf-ex-livedonut' });
    var cols = h('div', { class: 'pf-ex-cols' });
    cols.appendChild(h('section', { class: 'pf-card pf-ex-card' }, h('h3', { text: t('ex_by_cat') }), tot.count ? donutHost : h('p', { class: 'pf-muted', text: t('ex_no_items') })));
    var vt = h('table', { class: 'pf-ex-table' }, h('thead', null, h('tr', null, [t('ex_vat_rate'), t('ex_t_net'), t('ex_t_vat'), t('ex_t_total')].map(function (x, i) { return h('th', { class: i ? 'r' : '', text: x }); }))),
      h('tbody', null, comp.byVat.map(function (v) {
        return h('tr', null, h('td', { text: v.key === 'none' ? t('ex_vat_none') : (v.key === 'custom' ? t('ex_vat_mixed') : X.fmtBp(v.bp, PF.lang)) }), h('td', { class: 'r', text: money(v.net) }), h('td', { class: 'r', text: money(v.vat) }), h('td', { class: 'r', text: money(v.gross) }));
      })));
    var side = h('section', { class: 'pf-card pf-ex-card' }, h('h3', { text: t('ex_vat_summary') }), comp.byVat.length ? vt : h('p', { class: 'pf-muted', text: t('ex_no_items') }));
    var fx = comp.byCurrency.filter(function (k) { return k.currency !== cur; });
    if (fx.length) {
      side.appendChild(h('h3', { class: 'pf-ex-sub', text: t('ex_rates') }));
      side.appendChild(h('ul', { class: 'pf-ex-fx' }, fx.map(function (k) { return h('li', null, h('b', { text: '1 ' + k.currency + ' = ' + String(k.rateMicro / 1e6).replace('.', PF.lang === 'en' ? '.' : ',') + ' ' + cur }), h('span', { class: 'pf-muted', text: PF.money(k.original, k.currency) + ' → ' + money(k.converted) })); })));
    }
    cols.appendChild(side);
    body.appendChild(cols);
    drawDonut(donutHost, comp, false);
    // the lines in short
    var tb = h('table', { class: 'pf-ex-table pf-ex-items' }, h('thead', null, h('tr', null, ['#', t('ex_l_date'), t('ex_l_vendor'), t('ex_l_category'), t('ex_t_net'), t('ex_t_vat'), t('ex_t_total')].map(function (x, i) { return h('th', { class: i > 3 ? 'r' : '', text: x }); }))),
      h('tbody', null, comp.lines.filter(function (l) { return l.ok; }).map(function (l) {
        return h('tr', null, h('td', { text: String(l.no) }), h('td', { text: fmtDate(l.date) }), h('td', { text: l.vendor || t('ex_kind_' + l.kind) }), h('td', null, catChip(l.category)), h('td', { class: 'r', text: money(l.net) }), h('td', { class: 'r', text: money(l.vat) }), h('td', { class: 'r b', text: money(l.gross) }));
      })));
    body.appendChild(h('section', { class: 'pf-card pf-ex-card pf-ex-itemsbox' }, h('h3', { text: t('ex_step_details') }), h('div', { class: 'pf-ex-scroll' }, tb)));
    var middle = null;
    if (!ro()) {
      var sub = h('button', { type: 'button', class: 'pf-btn pf-btn-hero', disabled: !tot.count || probs.length > 0, onclick: function () { setStatus(c, box, 'submitted', function () { PF.confetti(null, null, 60); s.step = 4; }); } }, PF.icon('send', 16), t('ex_submit'));
      middle = h('div', { class: 'pf-ex-mid' }, h('button', { type: 'button', class: 'pf-btn', onclick: function () { saveNow().then(function () { PF.toast(t('ex_saved_draft')); }).catch(function () {}); } }, PF.icon('check', 15), t('ex_save_draft')), sub);
    }
    body.appendChild(navButtons(c, box, { middle: middle, nextLabel: 'ex_to_export', disableNext: !s.rep.id && !tot.count }));
  }

  function setStatus(c, box, to, before, extra) {
    var s = E;
    var run = function () {
      return api('POST', '/' + s.rep.id + '/status', Object.assign({ status: to }, extra || {})).then(function (r) {
        s.rep.status = r.status; s.full = r; s.comp = r.computed; s.dirty = false;
        if (before) { before(r); }
        PF.toast(t('ex_st_toast_' + to));
        lastList = null;
        drawWizard(box, c);
      }).catch(function (e) {
        var f = e.data && e.data.fields ? e.data.fields : [];
        PF.toast(f.length ? t('ex_err_submit', { f: f.map(errText).join(', ') }) : t('err'), null, null, 'err');
      });
    };
    if (to === 'draft' && s.rep.status !== 'draft') { run(); return; }
    saveNow().then(function () { return run(); }).catch(function () {});
  }

  /* ------------------------------------------------------------------ step 5: export */
  function stepExport(body, c, box) {
    var s = E, r = s.rep, full = s.full || {}, host = box.parentNode;
    if (!r.id) {
      body.appendChild(h('div', { class: 'pf-empty slim' }, h('h3', { text: t('ex_x_save_first') }), h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { saveNow().then(function () { drawWizard(box, c); }).catch(function () {}); } }, t('ex_save_draft'))));
      body.appendChild(navButtons(c, box)); return;
    }
    var year = (r.period.to || s.def.today).slice(0, 4);
    var tiles = h('div', { class: 'pf-ex-tiles' });
    [['pdf', 'file', 'ex_x_pdf', 'ex_x_pdf_d'], ['csv', 'chart', 'ex_x_csv', 'ex_x_csv_d'], ['zip', 'folder', 'ex_x_zip', 'ex_x_zip_d']].forEach(function (k, i) {
      tiles.appendChild(h('a', { class: 'pf-card pf-ex-tile', href: dl(r.id, k[0]), download: '', style: { animationDelay: i * 60 + 'ms' } }, h('span', { class: 'pf-ex-tico' }, PF.icon(k[1], 22)), h('b', { text: t(k[2]) }), h('small', { class: 'pf-muted', text: t(k[3]) }), h('span', { class: 'pf-ex-dlbtn' }, PF.icon('download', 15), t('ex_x_download'))));
    });
    body.appendChild(tiles);
    // saved to Nextcloud
    var saved = h('section', { class: 'pf-card pf-ex-card pf-ex-saved' });
    var drawSaved = function (f) {
      saved.innerHTML = '';
      saved.appendChild(h('h3', null, PF.icon('folder', 17), ' ', t('ex_x_folder')));
      var files = f && f.files ? f.files : {};
      if (files.pdf) {
        saved.appendChild(h('p', { class: 'pf-muted', text: t('ex_x_saved_in', { f: '/Paperflow/Reports/' + year }) }));
        saved.appendChild(h('ul', { class: 'pf-ex-files' }, ['pdf', 'csv', 'zip'].filter(function (k) { return files[k]; }).map(function (k) { return h('li', null, h('a', { href: openFile(files[k].fileId), target: '_blank', rel: 'noopener', text: files[k].name }), h('small', { class: 'pf-muted', text: PF.size(files[k].size || 0) })); })));
      } else { saved.appendChild(h('p', { class: 'pf-muted', text: t('ex_x_folder_text', { f: '/Paperflow/Reports/' + year }) })); }
      saved.appendChild(h('button', { type: 'button', class: 'pf-btn', onclick: function (e) {
        var b = e.currentTarget; b.disabled = true;
        api('POST', '/' + r.id + '/export').then(function (x) { s.full = x; b.disabled = false; PF.toast(t('ex_x_saved')); if (x.missing && x.missing.length) { PF.toast(t('ex_x_missing', { n: x.missing.length }), null, null, 'err'); } drawSaved(x); }).catch(function (er) { b.disabled = false; c.fail(er); });
      } }, PF.icon('archive', 15), files.pdf ? t('ex_x_resave') : t('ex_x_save')));
    };
    drawSaved(full);
    body.appendChild(saved);
    // share
    var shareBox = h('section', { class: 'pf-card pf-ex-card pf-ex-share' });
    var drawShare = function (done) {
      shareBox.innerHTML = '';
      shareBox.appendChild(h('h3', null, PF.icon('send', 17), ' ', t('ex_x_share')));
      shareBox.appendChild(h('p', { class: 'pf-muted', text: t('ex_x_share_text') }));
      var days = h('select', { 'aria-label': t('ex_x_days') }, [7, 14, 30, 90].map(function (d) { return h('option', { value: d, selected: d === 14, text: t('ex_x_n_days', { n: d }) }); }));
      var pw = h('input', { type: 'text', autocomplete: 'off', 'aria-label': t('ex_x_password'), placeholder: t('ex_x_password_ph') });
      var em = h('input', { type: 'text', inputmode: 'email', 'aria-label': t('ex_x_email'), placeholder: 'name@example.com' });
      var nt = h('input', { type: 'text', 'aria-label': t('ex_x_note'), maxlength: 500, placeholder: t('ex_x_note_ph') });
      shareBox.appendChild(h('div', { class: 'pf-ex-grid' }, field(t('ex_x_days'), days), field(t('ex_x_password'), pw), field(t('ex_x_email'), em), field(t('ex_x_note'), nt)));
      var go = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
        go.disabled = true;
        api('POST', '/' + r.id + '/share', { days: +days.value, password: pw.value, email: em.value, note: nt.value }).then(function (x) { s.full = x.report; go.disabled = false; PF.toast(t('ex_x_shared')); drawShare(x.share); }).catch(function (er) {
          go.disabled = false;
          var f = er.data && er.data.fields ? er.data.fields[0] : '';
          PF.toast(({ links_disabled: t('ex_x_err_links'), password: t('ex_x_err_pw'), email: t('ex_x_err_email'), too_big: t('ex_x_err_big') })[f] || t('err'), null, null, 'err');
        });
      } }, PF.icon('link', 15), t('ex_x_create_link'));
      shareBox.appendChild(go);
      var latest = done || ((s.full && s.full.shares) || [])[0];
      if (latest) {
        var url = latest.url;
        var inp = h('input', { type: 'text', readonly: true, value: url, 'aria-label': t('ex_x_link') });
        shareBox.appendChild(h('div', { class: 'pf-ex-link' }, inp, h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { inp.select(); try { navigator.clipboard.writeText(url); } catch (e) { document.execCommand('copy'); } PF.toast(t('ex_x_copied')); } }, PF.icon('copy', 14), t('ex_x_copy')),
          latest.expires ? h('small', { class: 'pf-muted', text: t('ex_x_expires', { d: PF.date(new Date(latest.expires * 1000).toISOString().slice(0, 10)) }) }) : null));
      }
    };
    drawShare();
    body.appendChild(shareBox);
    // status
    var st = h('section', { class: 'pf-card pf-ex-card pf-ex-status' }, h('h3', { text: t('ex_x_status') }), h('div', { class: 'pf-ex-stline' }, statusChip(r.status),
      r.status === 'draft' ? h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: !!(s.comp && (!s.comp.totals.count || s.comp.errors.length)), onclick: function () { setStatus(c, box, 'submitted', function () { PF.confetti(null, null, 50); }); } }, PF.icon('send', 15), t('ex_submit')) : null,
      r.status === 'submitted' ? h('button', { type: 'button', class: 'pf-btn', onclick: function () { reimbursedDialog(c, box); } }, PF.icon('paid', 15), t('ex_mark_reimbursed')) : null,
      r.status !== 'draft' ? h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { setStatus(c, box, r.status === 'reimbursed' ? 'submitted' : 'draft'); } }, PF.icon('undo', 15), r.status === 'reimbursed' ? t('ex_unreimburse') : t('ex_reopen')) : null));
    if (full.reimbursedOn) { st.appendChild(h('p', { class: 'pf-muted', text: t('ex_x_reimbursed_on', { d: PF.date(full.reimbursedOn) }) + (full.reimbursedNote ? ' · ' + full.reimbursedNote : '') })); }
    else if (full.submittedOn) { st.appendChild(h('p', { class: 'pf-muted', text: t('ex_x_submitted_on', { d: PF.date(full.submittedOn) }) })); }
    var hist = (full.history || []).slice().reverse().slice(0, 8);
    if (hist.length) { st.appendChild(h('ul', { class: 'pf-ex-hist' }, hist.map(function (e) { return h('li', null, h('span', { text: t('ex_h_' + e.event) }), h('small', { class: 'pf-muted', text: PF.ago(e.ts) + (e.note ? ' · ' + e.note : '') })); }))); }
    body.appendChild(st);
    body.appendChild(h('div', { class: 'pf-ex-danger' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () {
      if (!confirm(t('ex_delete_q', { n: r.number }))) { return; }
      api('DELETE', '/' + r.id).then(function (x) {
        E = null; lastList = null;
        PF.toast(t('ex_deleted', { n: x.number }), t('undo'), function () { api('POST', '/undo/' + x.logId).then(function () { PF.toast(t('undo_done')); lastList = null; if (host.isConnected && !E) { PF.views.expenses(host, c); } }).catch(c.fail); });
        PF.views.expenses(host, c);
      }).catch(c.fail);
    } }, PF.icon('trash', 15), t('ex_delete'))));
    body.appendChild(navButtons(c, box));
  }

  function reimbursedDialog(c, box) {
    var date = h('input', { type: 'date', value: E.def.today, 'aria-label': t('ex_x_paid_on') }), note = h('input', { type: 'text', maxlength: 300, 'aria-label': t('ex_x_note'), placeholder: t('ex_x_paid_note_ph') });
    var dlg = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }), h('div', { class: 'pf-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ex_mark_reimbursed') },
      h('h2', { text: t('ex_mark_reimbursed') }), h('p', { class: 'pf-muted', text: t('ex_x_paid_text') }), field(t('ex_x_paid_on'), date), field(t('ex_x_note'), note),
      h('div', { class: 'pf-modal-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { dlg.remove(); } }),
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { dlg.remove(); setStatus(c, box, 'reimbursed', function () { PF.confetti(null, null, 70); }, { date: date.value, note: note.value }); } }, PF.icon('check', 15), t('ex_mark_reimbursed')))));
    dlg.querySelector('.pf-scrim').addEventListener('click', function () { dlg.remove(); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { dlg.remove(); } });
    document.body.appendChild(dlg);
    date.focus();
  }

  /* the palette action "New expense report" opens the view and starts the wizard */
  PF.exNew = function () { PF.exStart = true; E = null; };
  if (typeof module !== 'undefined' && module.exports) { module.exports = X; }
})(typeof window !== 'undefined' ? window : globalThis);
