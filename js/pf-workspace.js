/* Paperflow - workspace features around the archive: saved views, bulk actions, sending to the accountant, correspondent pages.
 * Needs pf-core (PF.h, PF.api, ...), the i18n table and the app context (see pf-app.js ctx()). No build step. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var WS = PF.ws = {};

  /* the stored schema is lib/Domain/SavedView.php: icon and colour names, plural filter lists */
  WS.VIEW_ICONS = ['filter', 'inbox', 'folder', 'star', 'clock', 'calendar', 'euro', 'receipt', 'file', 'tag', 'alert', 'check', 'shield', 'home', 'briefcase', 'heart', 'car', 'bank', 'bell', 'cart'];
  WS.COLOR_HEX = { gray: '#64748b', red: '#ef4444', orange: '#f97316', amber: '#f59e0b', green: '#10b981', teal: '#14b8a6', blue: '#3b82f6', indigo: '#6d5bf4', purple: '#8b5cf6', pink: '#ec4899' };
  WS.VIEW_COLORS = ['indigo', 'blue', 'teal', 'green', 'amber', 'orange', 'red', 'pink', 'purple', 'gray'];
  WS.hex = function (c) { return WS.COLOR_HEX[c] || (/^#/.test(c || '') ? c : WS.COLOR_HEX.indigo); };
  WS.views = [];

  /* ------------------------------------------------------------------ dialog */
  /** a modal: opts {title, sub, cls, body: Node|Node[], actions: Node[], onClose}; returns {el, box, close} */
  WS.modal = function (opts) {
    var prev = document.activeElement;
    var box = h('div', { class: 'pf-modal ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title });
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }), box);
    var closed = false;
    var close = function () {
      if (closed) { return; }
      closed = true;
      PF.animate(box, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px) scale(.97)' }], { duration: 160 }).then(function () { wrap.remove(); });
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* gone */ } }
      if (opts.onClose) { opts.onClose(); }
    };
    box.appendChild(h('div', { class: 'pf-modal-head' }, h('h2', { text: opts.title }), h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close'), onclick: close }, PF.icon('close', 18))));
    if (opts.sub) { box.appendChild(h('p', { class: 'pf-sub', text: opts.sub })); }
    [].concat(opts.body || []).forEach(function (n) { if (n) { box.appendChild(n); } });
    if (opts.actions) { box.appendChild(h('div', { class: 'pf-modal-actions' }, opts.actions)); }
    wrap.querySelector('.pf-scrim').addEventListener('click', close);
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key === 'Tab') {
        var f = box.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]');
        if (!f.length) { return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    document.body.appendChild(wrap);
    PF.animate(box, [{ opacity: 0, transform: 'translateY(14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    var focus = box.querySelector('[data-autofocus]') || box.querySelector('input, select, textarea, button.pf-btn-primary');
    if (focus) { focus.focus(); }
    return { el: wrap, box: box, close: close };
  };

  WS.confirm = function (title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (v) { if (!done) { done = true; resolve(v); } };
      var m = WS.modal({ title: title, sub: text, cls: 'pf-modal-s', onClose: function () { finish(false); }, actions: [
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { m.close(); } }),
        h('button', { type: 'button', class: 'pf-btn ' + (danger ? 'pf-btn-danger' : 'pf-btn-primary'), 'data-autofocus': '1', text: okLabel, onclick: function () { finish(true); m.close(); } })] });
    });
  };

  /* ------------------------------------------------------------------ filters of the archive <-> saved views */
  var lastDay = function (ym) { var d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)); return d.toISOString().slice(0, 10); };

  /** the archive's filter state -> the stored filters of a saved view (empty values dropped) */
  WS.pickFilters = function (f) {
    var o = {};
    if (f.q) { o.q = f.q; }
    if (f.type) { o.types = [f.type]; }
    if (f.subcategory) { o.subcategories = [f.subcategory]; }
    if (f.correspondent) { o.correspondents = [f.correspondent]; }
    if (f.tag) { o.tags = [f.tag]; }
    if (f.year) { o.year = +f.year; }
    if (f.min != null && f.min !== '') { o.min = f.min; }
    if (f.max != null && f.max !== '') { o.max = f.max; }
    if (f.range && f.range[0]) { o.from = f.range[0] + '-01'; o.to = lastDay(f.range[1] || f.range[0]); }
    if (f.status === 'review' || f.status === 'filed') { o.status = [f.status]; }
    if (f.status === 'paid') { o.paid = true; }
    if (f.status === 'open') { o.paid = false; o.hasDeadline = true; }
    return o;
  };
  /** the stored filters -> the archive's own state (only what the archive can show) */
  WS.toState = function (flt) {
    var f = {};
    flt = flt || {};
    if (flt.q) { f.q = flt.q; }
    if (flt.types && flt.types.length) { f.type = flt.types[0]; }
    if (flt.subcategories && flt.subcategories.length) { f.subcategory = flt.subcategories[0]; }
    if (flt.correspondents && flt.correspondents.length) { f.correspondent = flt.correspondents[0]; }
    if (flt.tags && flt.tags.length) { f.tag = flt.tags[0]; }
    if (flt.year) { f.year = String(flt.year); }
    if (flt.min != null) { f.min = flt.min; }
    if (flt.max != null) { f.max = flt.max; }
    if (flt.from) { f.range = [flt.from.slice(0, 7), (flt.to || flt.from).slice(0, 7)]; }
    if (flt.status && flt.status.length === 1 && (flt.status[0] === 'review' || flt.status[0] === 'filed')) { f.status = flt.status[0]; }
    if (flt.paid === true) { f.status = 'paid'; }
    if (flt.paid === false && flt.hasDeadline) { f.status = 'open'; }
    return f;
  };
  WS.sameFilters = function (a, b) { return JSON.stringify(WS.pickFilters(a || {})) === JSON.stringify(WS.pickFilters(b || {})); };
  WS.hasFilters = function (f) { return Object.keys(WS.pickFilters(f)).length > 0; };

  /** does the document pass the filters; `hits` = ids found by the full text search (or null) */
  WS.match = function (d, f, hits) {
    if (f.type && d.type !== f.type) { return false; }
    if (f.subcategory && String(d.subcategory || '').toLowerCase() !== String(f.subcategory).toLowerCase()) { return false; }
    if (f.correspondent && d.correspondent !== f.correspondent) { return false; }
    if (f.tag && (d.tags || []).indexOf(f.tag) < 0) { return false; }
    if (f.year && (!d.date || d.date.slice(0, 4) !== String(f.year))) { return false; }
    if (f.min != null && (d.amount == null || d.amount < f.min)) { return false; }
    if (f.max != null && (d.amount == null || d.amount > f.max)) { return false; }
    if (f.month && (!d.date || d.date.slice(0, 7) !== f.month)) { return false; }
    if (f.range && (!d.date || d.date.slice(0, 7) < f.range[0] || d.date.slice(0, 7) > f.range[1])) { return false; }
    if (f.status === 'review' && d.status !== 'review') { return false; }
    if (f.status === 'filed' && d.status !== 'filed') { return false; }
    if (f.status === 'open' && (d.paid || !d.due)) { return false; }
    if (f.status === 'paid' && !d.paid) { return false; }
    if (f.q) {
      if (hits) { if (hits.indexOf(d.id) < 0) { return false; } } else {
        var hay = [d.name, d.correspondent, d.invoiceNo, (d.tags || []).join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(String(f.q).toLowerCase()) < 0) { return false; }
      }
    }
    return true;
  };

  /* ------------------------------------------------------------------ saved views */
  WS.loadViews = function () {
    return PF.api('GET', '/api/views').then(function (r) { WS.views = r.views || []; WS.changed(); return WS.views; });
  };
  WS.changed = function () { if (WS.onViews) { WS.onViews(WS.views); } };
  WS.viewById = function (id) { return WS.views.filter(function (v) { return v.id === id; })[0] || null; };
  WS.count = function (view, docs) {
    var f = WS.toState(view.filters || {});
    return (docs || []).filter(function (d) { return WS.match(d, f, null); }).length;
  };

  /** create or edit a view; `filters` = what to save for a new one */
  WS.viewDialog = function (view, filters, done) {
    var v = Object.assign({ name: '', icon: 'filter', color: WS.VIEW_COLORS[0] }, view || {});
    var name = h('input', { type: 'text', class: 'pf-input', maxlength: 60, value: v.name, placeholder: t('ws_view_name_ph'), 'aria-label': t('ws_view_name'), 'data-autofocus': '1' });
    var iconRow = h('div', { class: 'pf-pick', role: 'radiogroup', 'aria-label': t('ws_view_icon') });
    var colorRow = h('div', { class: 'pf-pick', role: 'radiogroup', 'aria-label': t('ws_view_color') });
    var sum = h('div', { class: 'pf-view-sum' });
    var paint = function () {
      iconRow.innerHTML = '';
      WS.VIEW_ICONS.forEach(function (ic) { iconRow.appendChild(h('button', { type: 'button', role: 'radio', 'aria-checked': ic === v.icon ? 'true' : 'false', class: 'pf-pick-b' + (ic === v.icon ? ' on' : ''), 'aria-label': ic, style: { '--c': WS.hex(v.color) }, onclick: function () { v.icon = ic; paint(); } }, PF.icon(ic, 18))); });
      colorRow.innerHTML = '';
      WS.VIEW_COLORS.forEach(function (c) { colorRow.appendChild(h('button', { type: 'button', role: 'radio', 'aria-checked': c === v.color ? 'true' : 'false', class: 'pf-swatch' + (c === v.color ? ' on' : ''), 'aria-label': c, style: { background: WS.hex(c) }, onclick: function () { v.color = c; paint(); } })); });
    };
    paint();
    var fl = view ? view.filters : filters;
    sum.appendChild(h('span', { class: 'pf-muted', text: t('ws_view_filters') + ':' }));
    var parts = WS.describe(fl);
    (parts.length ? parts : [t('all_time')]).forEach(function (p) { sum.appendChild(h('span', { class: 'pf-tagpill', text: p })); });
    var save = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
      var nm = name.value.trim();
      if (!nm) { name.classList.add('bad'); name.focus(); return; }
      save.disabled = true;
      PF.api('POST', '/api/views', { id: v.id || null, name: nm, icon: v.icon, color: v.color, filters: fl, sort: view && view.sort ? view.sort : undefined }).then(function (r) {
        WS.views = r.views; WS.changed(); m.close(); PF.toast(t('ws_view_saved')); if (done) { done(r.saved || null); }
      }).catch(function (e) { save.disabled = false; var dup = e && e.data && e.data.errors && e.data.errors.some(function (x) { return x.code === 'duplicate_name'; }); PF.toast(dup ? t('ws_view_dup') : t('err'), null, null, 'err'); });
    } }, PF.icon('check', 16), t('save'));
    var actions = [];
    if (view && view.id) {
      actions.push(h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-danger-text', onclick: function () {
        WS.confirm(t('ws_view_delete'), t('ws_view_delete_text', { name: view.name }), t('delete'), true).then(function (ok) {
          if (!ok) { return; }
          PF.api('DELETE', '/api/views/' + view.id).then(function (r) { WS.views = r.views; WS.changed(); m.close(); PF.toast(t('ws_view_deleted')); if (done) { done(null, true); } });
        });
      } }, PF.icon('trash', 15), t('delete')));
    }
    actions.push(h('span', { class: 'grow' }), h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { m.close(); } }), save);
    name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
    var m = WS.modal({ title: view && view.id ? t('ws_view_edit') : t('ws_view_new'), sub: t('ws_view_sub'), body: [h('label', { class: 'pf-set' }, h('b', { text: t('ws_view_name') }), name), h('div', { class: 'pf-set' }, h('b', { text: t('ws_view_icon') }), iconRow), h('div', { class: 'pf-set' }, h('b', { text: t('ws_view_color') }), colorRow), sum], actions: actions });
    return m;
  };

  /** human readable pieces of a filter set */
  WS.describe = function (flt) {
    var out = [], f = WS.toState(flt || {});
    if (f.q) { out.push('“' + f.q + '”'); }
    if (f.type) { out.push(PF.typeLabel(f.type)); }
    if (f.subcategory) { out.push(f.subcategory); }
    if (f.correspondent) { out.push(f.correspondent); }
    if (f.tag) { out.push('#' + f.tag); }
    if (f.year) { out.push(String(f.year)); }
    if (f.range) { out.push(f.range[0] + (f.range[1] !== f.range[0] ? ' – ' + f.range[1] : '')); }
    if (f.min != null || f.max != null) { out.push((f.min != null ? PF.moneyShort(f.min, 'EUR') : '') + ' – ' + (f.max != null ? PF.moneyShort(f.max, 'EUR') : '')); }
    if (f.status) { out.push(t('ws_status_' + f.status)); }
    return out;
  };

  /* ------------------------------------------------------------------ bulk actions */
  /** selection state for a list of documents; paints a checkbox on each card and the floating bar */
  WS.selection = function (opts) {
    var st = { ids: [], last: null, order: [], bar: null, opts: opts };
    st.has = function (id) { return st.ids.indexOf(id) >= 0; };
    st.set = function (ids) { st.ids = ids.slice(); st.paint(); };
    st.toggle = function (id, on) {
      var i = st.ids.indexOf(id);
      if (on == null) { on = i < 0; }
      if (on && i < 0) { st.ids.push(id); } else if (!on && i >= 0) { st.ids.splice(i, 1); }
    };
    st.clear = function () { st.ids = []; st.last = null; st.paint(); };
    st.range = function (id) {
      var a = st.order.indexOf(st.last), b = st.order.indexOf(id);
      if (a < 0 || b < 0) { st.toggle(id); return; }
      st.order.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (x) { st.toggle(x, true); });
    };
    st.wrap = function (card, d) {
      var cb = h('button', { type: 'button', class: 'pf-sel', role: 'checkbox', 'aria-checked': 'false', 'aria-label': t('ws_select') + ': ' + (d.correspondent || d.name), dataset: { id: d.id } }, PF.icon('check', 14));
      cb.addEventListener('click', function (e) {
        e.stopPropagation();
        if (e.shiftKey && st.last != null) { st.range(d.id); } else { st.toggle(d.id); }
        st.last = d.id;
        st.paint();
      });
      card.removeAttribute('data-flip');
      var w = h('div', { class: 'pf-doc-wrap', dataset: { flip: 'd' + d.id, id: d.id } }, card, cb);
      return w;
    };
    st.paint = function () {
      var host = opts.grid;
      var n = st.ids.length;
      host.classList.toggle('selecting', n > 0);
      host.querySelectorAll('.pf-doc-wrap').forEach(function (w) {
        var on = st.has(+w.dataset.id);
        w.classList.toggle('picked', on);
        var cb = w.querySelector('.pf-sel');
        cb.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      if (opts.onChange) { opts.onChange(st); }
      WS.paintBar(st);
    };
    return st;
  };

  WS.runBulk = function (op, value, ids) {
    return PF.api('POST', '/api/bulk', { op: op, value: value, ids: ids });
  };

  WS.paintBar = function (st) {
    var n = st.ids.length, bar = st.bar;
    if (!n) {
      var pp = document.querySelector('.pf-bb-pop'); if (pp) { pp.remove(); }
      if (bar) { var b0 = bar; st.bar = null; PF.animate(b0, [{ opacity: 1, transform: 'translate(-50%,0)' }, { opacity: 0, transform: 'translate(-50%,24px)' }], { duration: 180 }).then(function () { b0.remove(); }); }
      return;
    }
    if (!bar) {
      bar = st.bar = h('div', { class: 'pf-bulkbar', role: 'toolbar', 'aria-label': t('ws_bulk') });
      document.body.appendChild(bar);
      PF.animate(bar, [{ opacity: 0, transform: 'translate(-50%,40px) scale(.96)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 340, easing: 'cubic-bezier(.2,1.2,.3,1)' });
    }
    var total = st.opts.total ? st.opts.total() : n;
    bar.innerHTML = '';
    var act = function (icon, label, fn, cls) { return h('button', { type: 'button', class: 'pf-bb ' + (cls || ''), onclick: fn, title: label, dataset: { act: icon } }, PF.icon(icon, 16), h('span', { text: label })); };
    var run = function (op, value, label) {
      var ids = st.ids.slice();
      bar.classList.add('busy');
      return WS.runBulk(op, value, ids).then(function (r) {
        bar.classList.remove('busy');
        var msg = t('ws_bulk_done', { n: r.ok, label: label });
        if (r.failed) { msg += ' ' + t('ws_bulk_failed', { n: r.failed }); var np = r.results.filter(function (x) { return x.error === 'not_payable'; }).length; if (np) { msg += ' (' + np + ' ' + t('ws_not_payable') + ')'; } }
        PF.toast(msg, r.logId ? t('undo') : null, r.logId ? function () { (r.logIds || [r.logId]).reduce(function (p, id) { return p.then(function () { return PF.api('POST', '/api/undo/' + id); }); }, Promise.resolve()).then(function () { PF.toast(t('undo_done')); if (st.opts.refresh) { st.opts.refresh(); } }).catch(st.opts.fail); } : null, r.failed && !r.ok ? 'err' : null);
        st.ids = []; st.last = null;
        if (st.opts.refresh) { st.opts.refresh(); }
      }).catch(function (e) { bar.classList.remove('busy'); if (e && e.data && (e.data.fields || [])[0] === 'invalid_folder') { PF.toast(t('ws_folder_invalid'), null, null, 'err'); } else { st.opts.fail(e); } });
    };
    var pop = function (anchor, build) {
      var old = document.querySelector('.pf-bb-pop');
      if (old) { var same = old.dataset.for === anchor.title; old.remove(); if (same) { return; } }
      var p = h('div', { class: 'pf-bb-pop', dataset: { for: anchor.title }, role: 'group' });
      build(p, function () { p.remove(); });
      document.body.appendChild(p);
      var ar = anchor.getBoundingClientRect(), br = bar.getBoundingClientRect();
      if (root.innerWidth > 820) { p.style.left = Math.max(150, Math.min(root.innerWidth - 150, ar.left + ar.width / 2)) + 'px'; p.style.bottom = (root.innerHeight - br.top + 12) + 'px'; } else { p.style.bottom = (root.innerHeight - br.top + 10) + 'px'; }
      var f = p.querySelector('input, select');
      if (f) { f.focus(); }
    };
    var tagBtn = act('tag', t('ws_bb_tag'), function () {
      pop(tagBtn, function (p, closeP) {
        var inp = h('input', { type: 'text', class: 'pf-input', list: 'pf-bb-tags', placeholder: t('ws_tag_ph'), 'aria-label': t('ws_tag_ph') });
        var dl = h('datalist', { id: 'pf-bb-tags' }, ((st.opts.tags && st.opts.tags()) || []).map(function (x) { return h('option', { value: x }); }));
        p.appendChild(inp); p.appendChild(dl);
        p.appendChild(h('div', { class: 'row' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('ws_tag_add'), onclick: function () { if (inp.value.trim()) { closeP(); run('tag_add', inp.value.trim(), t('ws_bb_tag')); } } }),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', text: t('ws_tag_remove'), onclick: function () { if (inp.value.trim()) { closeP(); run('tag_remove', inp.value.trim(), t('ws_bb_tag')); } } })));
      });
    });
    var typeBtn = act('file', t('ws_bb_type'), function () {
      pop(typeBtn, function (p, closeP) {
        var sel = h('select', { class: 'pf-input', 'aria-label': t('f_type') }, PF.allTypes().map(function (ty) { return h('option', { value: ty, text: PF.typeLabel(ty) }); }));
        p.appendChild(sel);
        p.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('ws_apply'), onclick: function () { closeP(); run('type', sel.value, t('ws_bb_type')); } }));
      });
    });
    var subBtn = act('tag', t('sc_bb'), function () {
      pop(subBtn, function (p, closeP) {
        var T = PF.typeTools;
        var inp = h('input', { type: 'text', class: 'pf-input', list: 'pf-bb-subs', maxlength: 60, placeholder: t('sc_bb_ph'), 'aria-label': t('sc_bb_ph'), autocomplete: 'off' });
        inp.addEventListener('input', function () { if (T) { var c = T.cleanSub(inp.value); if (c.trimmed) { inp.value = c.value; } } });
        p.appendChild(inp); p.appendChild(h('datalist', { id: 'pf-bb-subs' }, ((st.opts.subs && st.opts.subs()) || []).map(function (x) { return h('option', { value: x }); })));
        p.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('ws_apply'), onclick: function () { closeP(); run('subcategory', T ? T.subValue(inp.value) : inp.value.trim(), t('sc_bb')); } }));
      });
    });
    var corrBtn = act('user', t('ws_bb_sender'), function () {
      pop(corrBtn, function (p, closeP) {
        var inp = h('input', { type: 'text', class: 'pf-input', list: 'pf-bb-corr', placeholder: t('ws_sender_ph'), 'aria-label': t('ws_sender_ph') });
        p.appendChild(inp); p.appendChild(h('datalist', { id: 'pf-bb-corr' }, ((st.opts.senders && st.opts.senders()) || []).map(function (x) { return h('option', { value: x }); })));
        p.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('ws_apply'), onclick: function () { if (inp.value.trim()) { closeP(); run('correspondent', inp.value.trim(), t('ws_bb_sender')); } } }));
      });
    });
    var folderBtn = act('folder', t('ws_bb_folder'), function () {
      pop(folderBtn, function (p, closeP) {
        var inp = h('input', { type: 'text', class: 'pf-input', placeholder: t('ws_folder_ph'), 'aria-label': t('ws_folder_ph'), spellcheck: 'false' });
        p.appendChild(inp); p.appendChild(h('small', { class: 'pf-muted', text: t('ws_folder_help') }));
        p.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('ws_apply'), onclick: function () { if (inp.value.trim()) { closeP(); run('folder', inp.value.trim(), t('ws_bb_folder')); } } }));
      });
    });
    bar.appendChild(h('div', { class: 'pf-bb-count' }, h('b', { text: String(n) }), h('span', { text: t('ws_selected') })));
    if (total > n) { bar.appendChild(h('button', { type: 'button', class: 'pf-bb pf-bb-all', onclick: function () { st.set(st.opts.all()); }, text: t('ws_select_all', { n: total }) })); }
    bar.appendChild(h('span', { class: 'pf-bb-sep' }));
    [tagBtn, typeBtn, subBtn, corrBtn, act('paid', t('ws_bb_paid'), function () { run('paid', null, t('ws_bb_paid')); }), folderBtn,
      (function () { var b = act('refresh', t('ws_bb_reprocess'), function () { run('reprocess', null, t('ws_bb_reprocess')); }); b.title = t('ws_bb_reprocess') + ': ' + t('ws_reprocess_note'); return b; })(),
      act('folder', t('cs_add_to_case'), function () { if (PF.cases) { PF.cases.addToCase(st.opts.ctx, st.ids.slice(), function () { st.clear(); }); } }),
      act('send', t('ws_bb_share'), function () { WS.shareDialog({ docIds: st.ids.slice(), ctx: st.opts.ctx }); }),
      act('trash', t('ws_bb_delete'), function () {
        WS.confirm(t('ws_delete_title', { n: n }), t('ws_delete_text'), t('ws_bb_delete'), true).then(function (ok) { if (ok) { run('delete', null, t('ws_bb_delete')); } });
      }, 'danger')].forEach(function (b) { bar.appendChild(b); });
    bar.appendChild(h('button', { type: 'button', class: 'pf-bb pf-bb-x', 'aria-label': t('ws_clear'), title: t('ws_clear'), onclick: function () { st.clear(); } }, PF.icon('close', 16)));
  };

  /* ------------------------------------------------------------------ send to the accountant */
  WS.shareDialog = function (opts) {
    opts = opts || {};
    var c = opts.ctx;
    var mode = opts.year ? 'year' : (opts.docIds && opts.docIds.length ? 'docs' : 'year');
    var years = [];
    var body = h('div', { class: 'pf-share' });
    var tabs = h('div', { class: 'pf-seg-tabs', role: 'tablist' });
    var pane = h('div');
    var tab = 'new';
    var m = WS.modal({ title: t('ws_share_title'), sub: t('ws_share_sub'), cls: 'pf-modal-w', body: [tabs, pane] });
    var drawTabs = function () {
      tabs.innerHTML = '';
      ['new', 'log'].forEach(function (k) { tabs.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': tab === k ? 'true' : 'false', class: 'pf-seg-tab' + (tab === k ? ' on' : ''), text: k === 'new' ? t('ws_share_new') : t('ws_share_log'), onclick: function () { tab = k; drawTabs(); drawPane(); } })); });
    };
    var drawPane = function () { pane.innerHTML = ''; (tab === 'new' ? drawNew : drawLog)(); };
    var copy = function (text, btn) {
      var ok = function () { btn.classList.add('ok'); setTimeout(function () { btn.classList.remove('ok'); }, 1200); PF.toast(t('ws_copied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, function () { PF.toast(text); }); } else { PF.toast(text); }
    };
    var drawNew = function () {
      var name = h('input', { type: 'text', class: 'pf-input', placeholder: t('ws_share_name_ph'), 'aria-label': t('ws_share_name'), maxlength: 80 });
      var days = h('select', { class: 'pf-input', 'aria-label': t('ws_share_expiry') }, [7, 14, 30, 90].map(function (d) { return h('option', { value: d, selected: d === 14, text: t('ws_share_days', { n: d }) }); }));
      var pw = h('input', { type: 'text', class: 'pf-input', autocomplete: 'off', placeholder: t('ws_share_pw_ph'), 'aria-label': t('ws_share_pw'), spellcheck: 'false' });
      var gen = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () {
        var a = new Uint32Array(3), s = '';
        (root.crypto || root.msCrypto).getRandomValues(a);
        for (var i = 0; i < 3; i++) { s += a[i].toString(36).slice(0, 5); }
        pw.value = s.slice(0, 14);
      } }, PF.icon('lock', 14), t('ws_share_gen'));
      var email = h('input', { type: 'email', class: 'pf-input', placeholder: t('ws_share_email_ph'), 'aria-label': t('ws_share_email'), autocomplete: 'off' });
      var note = h('textarea', { class: 'pf-input pf-textarea', rows: 2, maxlength: 500, placeholder: t('ws_share_note_ph'), 'aria-label': t('ws_share_note') });
      var what = h('div', { class: 'pf-share-what' });
      var yearSel = h('select', { class: 'pf-input', 'aria-label': t('ws_share_year') });
      var drawWhat = function () {
        what.innerHTML = '';
        if (opts.docIds && opts.docIds.length) {
          what.appendChild(h('label', { class: 'pf-radio' }, h('input', { type: 'radio', name: 'pfsw', checked: mode === 'docs', onchange: function () { mode = 'docs'; } }), h('span', { text: t('ws_share_docs', { n: opts.docIds.length }) })));
        }
        what.appendChild(h('label', { class: 'pf-radio' }, h('input', { type: 'radio', name: 'pfsw', checked: mode === 'year', onchange: function () { mode = 'year'; } }), h('span', { text: t('ws_share_taxyear') }), yearSel));
      };
      PF.api('GET', '/api/tax').then(function (r) {
        years = r.years || [];
        yearSel.innerHTML = '';
        years.forEach(function (y) { yearSel.appendChild(h('option', { value: y, selected: opts.year === y, text: String(y) })); });
        if (!years.length) { yearSel.appendChild(h('option', { value: '', text: '-' })); }
      }).catch(function () {});
      drawWhat();
      var go = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
        var payload = { name: name.value.trim(), days: +days.value, password: pw.value.trim(), email: email.value.trim(), note: note.value.trim() };
        if (mode === 'year') { if (!yearSel.value) { PF.toast(t('ws_share_noyear'), null, null, 'err'); return; } payload.year = +yearSel.value; } else { payload.docIds = opts.docIds; }
        go.disabled = true; go.classList.add('busy');
        PF.api('POST', '/api/shares', payload).then(function (r) {
          pane.innerHTML = '';
          var link = h('input', { type: 'text', class: 'pf-input pf-link-in', readonly: true, value: r.url, 'aria-label': t('ws_share_link') });
          var cp = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { link.select(); copy(r.url, cp); } }, PF.icon('copy', 15), t('ws_share_copy'));
          pane.appendChild(h('div', { class: 'pf-share-done' },
            h('div', { class: 'pf-share-ok' }, PF.icon('check', 28)),
            h('h3', { text: t('ws_share_created') }),
            h('p', { class: 'pf-sub', text: t('ws_share_created_text', { n: r.count, d: PF.date(new Date(r.expires * 1000).toISOString().slice(0, 10)) }) + (r.password ? ' ' + t('ws_share_pw_set') : '') + (r.email ? ' ' + (r.mailed ? t('ws_share_mailed', { e: r.email }) : t('ws_share_not_mailed')) : '') }),
            h('div', { class: 'pf-share-link' }, link, cp),
            h('div', { class: 'pf-modal-actions' }, h('a', { class: 'pf-btn pf-btn-ghost', href: r.url, target: '_blank', rel: 'noopener' }, PF.icon('external', 14), t('ws_share_open')), h('span', { class: 'grow' }), h('button', { type: 'button', class: 'pf-btn', text: t('close'), onclick: m.close }))));
          if (opts.onDone) { opts.onDone(r); }
        }).catch(function (e) {
          go.disabled = false; go.classList.remove('busy');
          var code = e && e.data && (e.data.error === 'invalid' ? (e.data.fields || [])[0] : e.data.error);
          PF.toast(t('ws_share_err_' + code) !== 'ws_share_err_' + code ? t('ws_share_err_' + code) : t('err'), null, null, 'err');
        });
      } }, PF.icon('send', 15), t('ws_share_create'));
      pane.appendChild(h('div', { class: 'pf-share-form' }, h('div', { class: 'pf-set' }, h('b', { text: t('ws_share_what') }), what),
        h('label', { class: 'pf-set' }, h('b', { text: t('ws_share_name') }), name),
        h('div', { class: 'pf-set-2' }, h('label', { class: 'pf-set' }, h('b', { text: t('ws_share_expiry') }), days), h('div', { class: 'pf-set' }, h('b', { text: t('ws_share_pw') }), h('div', { class: 'pf-inline-row' }, pw, gen))),
        h('label', { class: 'pf-set' }, h('b', { text: t('ws_share_email') }), email, h('small', { class: 'pf-muted', text: t('ws_share_email_help') })),
        h('label', { class: 'pf-set' }, h('b', { text: t('ws_share_note') }), note),
        h('p', { class: 'pf-note-small' }, PF.icon('lock', 14), h('span', { text: t('ws_share_privacy') }))));
      pane.appendChild(h('div', { class: 'pf-modal-actions' }, h('span', { class: 'grow' }), h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: m.close }), go));
    };
    var drawLog = function () {
      pane.appendChild(h('p', { class: 'pf-muted', text: t('ws_share_loading') }));
      PF.api('GET', '/api/shares').then(function (r) {
        pane.innerHTML = '';
        if (!r.shares.length) { pane.appendChild(h('div', { class: 'pf-empty slim' }, h('p', { class: 'pf-sub', text: t('ws_share_none') }))); return; }
        var ul = h('ul', { class: 'pf-share-log' });
        r.shares.forEach(function (s) {
          var state = s.revoked ? 'revoked' : (s.expired ? 'expired' : 'active');
          var cpBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { copy(s.url, cpBtn); } }, PF.icon('copy', 14), t('ws_share_copy'));
          ul.appendChild(h('li', { class: 's-' + state },
            h('span', { class: 'pf-share-ico' }, PF.icon('send', 16)),
            h('div', { class: 'pf-share-meta' }, h('b', { text: s.name }), h('small', { class: 'pf-muted', text: [t('ws_share_n', { n: s.count }), PF.ago(s.created), s.expires ? t('ws_share_until', { d: PF.date(new Date(s.expires * 1000).toISOString().slice(0, 10)) }) : '', s.password ? t('ws_share_pw_short') : '', s.email || ''].filter(Boolean).join(' · ') })),
            h('span', { class: 'pf-status s-' + (state === 'active' ? 'filed' : 'ignored'), text: t('ws_share_state_' + state) }),
            state === 'active' ? h('span', { class: 'pf-share-btns' }, cpBtn, h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-danger-text', onclick: function () {
              WS.confirm(t('ws_share_revoke'), t('ws_share_revoke_text', { name: s.name }), t('ws_share_revoke'), true).then(function (ok) {
                if (ok) { PF.api('DELETE', '/api/shares/' + s.token).then(function () { PF.toast(t('ws_share_revoked')); drawPane(); }).catch(function () { PF.toast(t('err'), null, null, 'err'); }); }
              });
            } }, PF.icon('close', 14), t('ws_share_revoke'))) : null));
        });
        pane.appendChild(ul);
      }).catch(function () { pane.innerHTML = ''; pane.appendChild(h('p', { class: 'pf-muted', text: t('err') })); });
    };
    if (opts.tab === 'log') { tab = 'log'; }
    drawTabs(); drawPane();
    return m;
  };

  /* ------------------------------------------------------------------ correspondent page (360 degrees) */
  /** animated bars for the monthly spend with a smooth line of the running average */
  WS.trend = function (host, months, currency) {
    host.innerHTML = '';
    host.classList.add('pf-chart');
    if (!months.length || !months.some(function (m) { return m.total > 0; })) { host.appendChild(h('p', { class: 'pf-muted', text: t('chart_no_spending') })); return; }
    var W = 1000, H = 250, L = 56, B = 26, T = 12, R = 8;
    var max = PF.charts.niceMax(Math.max.apply(null, months.map(function (m) { return m.total; }).concat([1])));
    var s = PF.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pf-svg', role: 'img', 'aria-label': t('ws_c_trend') });
    for (var k = 0; k <= 3; k++) {
      var y = T + (H - B - T) * (1 - k / 3);
      s.appendChild(PF.svg('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'pf-grid' }));
      var lab = PF.svg('text', { x: L - 8, y: y + 4, class: 'pf-axis', 'text-anchor': 'end' }); lab.textContent = PF.moneyShort(max * k / 3, currency); s.appendChild(lab);
    }
    var bw = (W - L - R) / months.length, tp = PF.charts.tip(host), pts = [];
    var defs = PF.svg('defs'), lg = PF.svg('linearGradient', { id: 'pf-tr-g', x1: 0, y1: 0, x2: 0, y2: 1 });
    lg.appendChild(PF.svg('stop', { offset: '0', 'stop-color': '#6d5bf4' })); lg.appendChild(PF.svg('stop', { offset: '1', 'stop-color': '#22c3ee' }));
    defs.appendChild(lg); s.appendChild(defs);
    months.forEach(function (m, i) {
      var x = L + i * bw + bw * 0.2, w = bw * 0.6, hh = (H - B - T) * m.total / max, yy = H - B - hh;
      var r = PF.svg('rect', { x: x, y: yy, width: w, height: Math.max(m.total > 0 ? 2 : 0, hh), rx: 4, fill: 'url(#pf-tr-g)', class: 'pf-seg pf-bar-col', tabindex: m.total > 0 ? '0' : null, style: 'animation-delay:' + (i * 40) + 'ms', 'aria-label': m.month + ': ' + PF.money(m.total, currency) });
      var show = function (ev) { var bb = r.getBoundingClientRect(); tp.show('<b>' + PF.esc(m.month) + '</b><br>' + PF.esc(PF.money(m.total, currency)) + (m.count ? ' · ' + m.count : ''), ev.clientX || bb.left + bb.width / 2, ev.clientY || bb.top); };
      r.addEventListener('mousemove', show); r.addEventListener('focus', show); r.addEventListener('mouseleave', tp.hide); r.addEventListener('blur', tp.hide);
      s.appendChild(r);
      pts.push([x + w / 2, yy]);
      if (i % Math.ceil(months.length / 8) === 0) { var xl = PF.svg('text', { x: x + w / 2, y: H - 6, class: 'pf-axis', 'text-anchor': 'middle' }); xl.textContent = m.month.slice(2).replace('-', '/'); s.appendChild(xl); }
    });
    // average line (draws itself)
    var act = months.filter(function (m) { return m.total > 0; }), avg = months.reduce(function (a, m) { return a + m.total; }, 0) / Math.max(1, act.length), ay = H - B - (H - B - T) * avg / max;
    var line = PF.svg('line', { x1: L, x2: W - R, y1: ay, y2: ay, class: 'pf-avg-line' });
    s.appendChild(line);
    var al = PF.svg('text', { x: W - R, y: ay - 5, class: 'pf-axis', 'text-anchor': 'end' }); al.textContent = t('ws_c_avg') + ' ' + PF.moneyShort(avg, currency); s.appendChild(al);
    host.appendChild(s);
  };

  WS.viewCorrespondent = function (main, c, name) {
    var S = c.S;
    main.appendChild(h('div', { class: 'pf-back-row' }, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () { if (S.cameFrom && S.cameFrom !== 'correspondent') { c.go(S.cameFrom); } else { c.go('overview'); } } }, h('span', { class: 'pf-flip' }, PF.icon('skip', 14)), t('ws_back'))));
    var host = h('div', { class: 'pf-corr' }, h('div', { class: 'pf-skel pf-skel-hero' }), h('div', { class: 'pf-skel-grid' }, h('div', { class: 'pf-skel' }), h('div', { class: 'pf-skel' }), h('div', { class: 'pf-skel' })));
    main.appendChild(host);
    PF.api('GET', '/api/correspondent?name=' + encodeURIComponent(name)).then(function (p) {
      host.innerHTML = '';
      if (!p.docCount) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('search'), h('h3', { text: t('ws_c_none', { name: name }) }), h('p', { class: 'pf-sub', text: t('ws_c_none_text') })));
        return;
      }
      var hue = PF.hue(p.name);
      var kpi = function (icon, label, value, sub, cls) { var n = h('b', { class: 'pf-kpi-n', text: value == null ? '–' : '' }); if (value != null && typeof value === 'number') { PF.countUp(n, value, /money/.test(cls || '') ? function (v) { return PF.moneyShort(v, p.currency); } : null); } else if (value != null) { n.textContent = value; n.classList.add('txt'); } return h('div', { class: 'pf-kpi ' + (cls || '') }, h('span', { class: 'pf-kpi-ico' }, PF.icon(icon, 18)), n, h('span', { class: 'pf-kpi-l', text: label }), sub ? h('small', { class: 'pf-muted', text: sub }) : null); };
      var delay = p.avgDelay;
      var delayText = delay == null ? null : (delay > 0.5 ? t('ws_c_late', { n: Math.round(delay * 10) / 10 }) : (delay < -0.5 ? t('ws_c_early', { n: Math.round(-delay * 10) / 10 }) : t('ws_c_ontime')));
      host.appendChild(h('section', { class: 'pf-corr-hero', style: { '--h': hue } },
        h('span', { class: 'pf-avatar xl', style: { '--h': hue }, 'aria-hidden': 'true', text: PF.initials(p.name) }),
        h('div', { class: 'pf-corr-title' }, h('h2', { text: p.name }), h('p', { class: 'pf-sub', text: t('ws_c_since', { d: p.firstDate ? PF.date(p.firstDate) : '–', n: p.docCount }) + (p.lastDate ? ' · ' + t('ws_c_last', { d: PF.date(p.lastDate) }) : '') })),
        h('div', { class: 'pf-corr-actions' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { S.filters = { correspondent: p.name }; c.go('archive'); } }, PF.icon('archive', 14), t('ws_c_in_archive')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { WS.shareDialog({ docIds: p.docs.map(function (d) { return d.id; }).slice(0, 300), ctx: c }); } }, PF.icon('send', 14), t('ws_c_share')))));
      host.appendChild(h('div', { class: 'pf-kpis' },
        kpi('paid', t('ws_c_spend'), p.total, p.thisYear != null ? t('ws_c_this_year', { v: PF.money(p.thisYear, p.currency) }) : null, 'k2 money'),
        kpi('file', t('kpi_docs'), p.docCount, null, 'k1'),
        kpi('calendar', t('ws_c_delay'), delayText, p.onTimePct != null ? t('ws_c_ontime_pct', { n: Math.round(p.onTimePct) }) : null, 'k3'),
        kpi('repeat', t('ws_c_perm'), p.avgMonthly != null ? PF.money(p.avgMonthly, p.currency) : null, null, 'k5')));
      var cards = h('div', { class: 'pf-ov-grid pf-corr-grid' });
      host.appendChild(cards);
      var card = function (cls, icon, title, sub) {
        var body = h('div', { class: 'pf-card-body' });
        cards.appendChild(h('section', { class: 'pf-card ' + cls }, h('div', { class: 'pf-card-head' }, h('h3', null, h('span', { class: 'pf-chip-ico' }, PF.icon(icon, 14)), title), sub ? h('span', { class: 'pf-muted', text: sub }) : null), body));
        return body;
      };
      WS.trend(card('pf-corr-trend', 'chart', t('ws_c_trend'), t('ws_c_trend_sub')), p.trend, p.currency);
      // deadlines
      var dl = card('pf-corr-dl', 'bell', t('ws_c_deadlines'));
      var dlItem = function (label, d) { return d ? h('button', { type: 'button', class: 'pf-dl-row u-' + (PF.urgency(d.date, c.today()) || 'later'), onclick: function () { c.openDoc(d.docId); } }, h('i', { style: { background: PF.URGENCY[PF.urgency(d.date, c.today()) || 'later'] } }), h('span', null, h('small', { class: 'pf-muted', text: label }), h('b', { text: t('kind_' + d.kind) + ' · ' + PF.date(d.date) }), h('small', { class: 'pf-muted', text: PF.relDue(d.date, c.today()) }))) : h('p', { class: 'pf-muted', text: label + ': ' + t('ws_c_no_deadline') }); };
      dl.appendChild(dlItem(t('ws_c_next'), p.nextDeadline)); dl.appendChild(dlItem(t('ws_c_prev'), p.lastDeadline));
      // subscriptions / contracts
      if ((p.subscriptions || []).length) {
        var sb = card('pf-corr-subs', 'repeat', t('ws_c_subs'));
        p.subscriptions.forEach(function (s) {
          sb.appendChild(h('div', { class: 'pf-corr-sub' }, h('span', { class: 'pf-type-chip', style: { '--c': PF.typeColor(s.type) } }, PF.icon(PF.typeIcon(s.type), 12), h('span', { text: PF.typeLabel(s.type) })),
            h('b', { text: s.monthly ? PF.money(s.monthly, s.currency) + ' ' + t('subs_monthly') : t('ws_c_contract') }), s.yearly ? h('small', { class: 'pf-muted', text: PF.money(s.yearly, s.currency) + ' ' + t('subs_yearly') }) : null,
            s.next ? h('small', { class: 'pf-muted', text: t('ws_c_next_bill', { d: PF.date(s.next) }) }) : null));
        });
        sb.appendChild(h('button', { type: 'button', class: 'pf-link', onclick: function () { c.go('subscriptions'); } }, t('ws_c_open_subs')));
      }
      // IBANs
      if ((p.ibans || []).length) {
        var ib = card('pf-corr-ibans', 'bank', t('ws_c_ibans'));
        p.ibans.forEach(function (i) {
          var b = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', 'aria-label': t('ws_share_copy') + ' ' + i.iban, onclick: function () { if (navigator.clipboard) { navigator.clipboard.writeText(i.iban).then(function () { PF.toast(t('ws_copied')); }); } } }, PF.icon('copy', 14));
          ib.appendChild(h('div', { class: 'pf-iban-row' }, h('code', { text: PF.ibanFormat(i.iban) }), h('small', { class: 'pf-muted', text: t('ws_c_iban_n', { n: i.count }) }), b));
        });
      }
      // notes
      var ta = h('textarea', { class: 'pf-input pf-textarea', rows: 4, maxlength: 2000, placeholder: t('ws_c_notes_ph'), 'aria-label': t('ws_c_notes') }, p.notes || '');
      ta.value = p.notes || '';
      var saved = h('small', { class: 'pf-muted pf-saved', text: '' });
      var saveNotes = PF.debounce(function () { PF.api('POST', '/api/correspondent/notes', { name: p.name, notes: ta.value }).then(function () { saved.textContent = t('saved'); setTimeout(function () { saved.textContent = ''; }, 1500); }).catch(function () { saved.textContent = t('err'); }); }, 600);
      ta.addEventListener('input', saveNotes);
      var nb = card('pf-corr-notes', 'edit', t('ws_c_notes'));
      nb.appendChild(ta); nb.appendChild(saved);
      // merge
      if ((p.similar || []).length) {
        var mg = card('pf-corr-merge', 'merge', t('ws_c_merge'), t('ws_c_merge_sub'));
        p.similar.forEach(function (s) {
          mg.appendChild(h('div', { class: 'pf-merge-row' }, h('span', { class: 'pf-avatar', style: { '--h': PF.hue(s.name) }, 'aria-hidden': 'true', text: PF.initials(s.name) }), h('span', { class: 'pf-merge-n' }, h('b', { text: s.name }), h('small', { class: 'pf-muted', text: t('n_docs', { n: s.count }) })),
            h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { WS.mergeDialog(c, [p.name, s.name], p.name, function (to) { c.go('c/' + encodeURIComponent(to)); S.docs = null; }); } }, PF.icon('merge', 14), t('ws_merge_preview'))));
        });
      }
      // documents
      var docs = h('section', { class: 'pf-corr-docs' }, h('div', { class: 'pf-card-head' }, h('h3', null, h('span', { class: 'pf-chip-ico' }, PF.icon('file', 14)), t('ws_c_docs')), h('span', { class: 'pf-muted', text: t('n_docs', { n: p.docCount }) })));
      var grid = h('div', { class: 'pf-grid' });
      p.docs.slice(0, 60).forEach(function (d) { grid.appendChild(c.docCard(d)); });
      docs.appendChild(grid);
      if (p.docs.length > 60) { docs.appendChild(h('button', { type: 'button', class: 'pf-btn', onclick: function () { S.filters = { correspondent: p.name }; c.go('archive'); } }, t('ws_c_all_docs', { n: p.docCount }))); }
      host.appendChild(docs);
    }).catch(function (e) { host.innerHTML = ''; c.fail(e); });
  };

  /** the preview of a merge: what changes, what stays; the merge itself is one undoable batch */
  WS.mergeDialog = function (c, names, to, done) {
    var target = to;
    var body = h('div', { class: 'pf-merge' }, h('p', { class: 'pf-muted', text: t('ws_merge_loading') }));
    var apply = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: true }, PF.icon('merge', 15), t('ws_merge_do'));
    var m = WS.modal({ title: t('ws_merge_title'), sub: t('ws_merge_sub'), cls: 'pf-modal-w', body: [body], actions: [h('span', { class: 'grow' }), h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { m.close(); } }), apply] });
    var load = function () {
      PF.api('POST', '/api/correspondents/merge', { names: names, to: target, preview: true }).then(function (r) {
        body.innerHTML = '';
        var pick = h('div', { class: 'pf-merge-pick', role: 'radiogroup', 'aria-label': t('ws_merge_keep') });
        r.candidates.forEach(function (n) {
          pick.appendChild(h('label', { class: 'pf-radio' }, h('input', { type: 'radio', name: 'pfmk', checked: n === target, onchange: function () { target = n; load(); } }), h('span', { text: n })));
        });
        body.appendChild(h('b', { text: t('ws_merge_keep') })); body.appendChild(pick);
        body.appendChild(h('p', { class: 'pf-sub', text: t('ws_merge_summary', { n: r.affected, to: r.to }) }));
        var ul = h('ul', { class: 'pf-merge-list' });
        r.changes.slice(0, 12).forEach(function (x) { ul.appendChild(h('li', null, h('span', { class: 'pf-muted', text: x.from + ' → ' }), h('b', { text: r.to }), h('small', { class: 'pf-muted', text: ' · ' + (x.date || '') + ' ' + (x.name || '') }))); });
        if (r.changes.length > 12) { ul.appendChild(h('li', { class: 'pf-muted', text: t('ws_merge_more', { n: r.changes.length - 12 }) })); }
        body.appendChild(ul);
        body.appendChild(h('p', { class: 'pf-note-small' }, PF.icon('undo', 14), h('span', { text: t('ws_merge_undo') })));
        apply.disabled = !r.affected;
      }).catch(c.fail);
    };
    apply.addEventListener('click', function () {
      apply.disabled = true;
      PF.api('POST', '/api/correspondents/merge', { names: names, to: target }).then(function (r) {
        m.close();
        PF.toast(t('ws_merge_done', { n: r.ok, to: target }), r.logId ? t('undo') : null, r.logId ? function () { PF.api('POST', '/api/undo/' + r.logId).then(function () { PF.toast(t('undo_done')); c.S.docs = null; c.load(); c.go('c/' + encodeURIComponent(names[0])); }); } : null);
        if (done) { done(target); }
      }).catch(function (e) { apply.disabled = false; c.fail(e); });
    });
    load();
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = WS; }
})(typeof window !== 'undefined' ? window : globalThis);
