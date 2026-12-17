/* Paperflow - motion and flow layer (PF.motion): page entrances that follow the scroll, a "what next?" card in the Inbox, go-to chords (g then i/r/a/n/s),
 * j/k through document lists, a pointer spotlight on cards, a shock-wave on primary buttons, a scroll hairline and a confetti burst when a queue is cleared.
 * Everything is additive: it watches #pf-main and never changes what the views render. Only transform, translate and opacity are animated.
 * Browser: PF.motion. Node: require() gives the strings and the pure helpers (tests/frontend/motion.test.js).
 * User text never goes in as HTML: labels come from the string tables, counts are numbers. */
(function (root) {
  'use strict';
  var M = {};

  M.STRINGS = {
    en: {
      mo_next_review: 'Take a quick look', mo_next_review_t: '{n} documents need a quick look', mo_next_review_t1: 'One document needs a quick look', mo_next_review_s: 'Paperflow is not sure about a detail. Confirm it and the document is filed.', mo_next_review_b: 'Start review',
      mo_next_sort: 'Sort the mail', mo_next_sort_t: '{n} documents are waiting in the Inbox', mo_next_sort_t1: 'One document is waiting in the Inbox', mo_next_sort_s: 'Read, recognise and file them in one go.', mo_next_sort_b: 'Sort now',
      mo_next_errors: 'Something got stuck', mo_next_errors_t: '{n} documents could not be read', mo_next_errors_t1: 'One document could not be read', mo_next_errors_s: 'Open the review to see why and decide what to do.', mo_next_errors_b: 'See what happened',
      mo_next_clear: 'All caught up', mo_next_clear_t: 'Everything is filed', mo_next_clear_s: 'Nothing waits for you. Drop a document anywhere on this page to add one.', mo_next_clear_b: 'Open the archive',
      mo_go: 'Go to', mo_go_inbox: 'Inbox', mo_go_review: 'Review', mo_go_archive: 'Archive', mo_go_insights: 'Insights', mo_go_settings: 'Settings',
      mo_k_go: 'Go to a page: G, then I R A N S', mo_k_list: 'Move through documents', mo_k_open: 'Open the document in focus', mo_k_group: 'Move around'
    },
    de: {
      mo_next_review: 'Kurz prüfen', mo_next_review_t: '{n} Dokumente brauchen einen kurzen Blick', mo_next_review_t1: 'Ein Dokument braucht einen kurzen Blick', mo_next_review_s: 'Paperflow ist bei einem Detail nicht sicher. Bestätige es, dann wird das Dokument abgelegt.', mo_next_review_b: 'Prüfung starten',
      mo_next_sort: 'Post sortieren', mo_next_sort_t: '{n} Dokumente warten im Eingang', mo_next_sort_t1: 'Ein Dokument wartet im Eingang', mo_next_sort_s: 'Lesen, erkennen und ablegen in einem Rutsch.', mo_next_sort_b: 'Jetzt sortieren',
      mo_next_errors: 'Etwas hängt', mo_next_errors_t: '{n} Dokumente konnten nicht gelesen werden', mo_next_errors_t1: 'Ein Dokument konnte nicht gelesen werden', mo_next_errors_s: 'Öffne die Prüfung, um den Grund zu sehen und zu entscheiden.', mo_next_errors_b: 'Ansehen',
      mo_next_clear: 'Alles erledigt', mo_next_clear_t: 'Alles abgelegt', mo_next_clear_s: 'Nichts wartet auf dich. Zieh ein Dokument auf diese Seite, um eines hinzuzufügen.', mo_next_clear_b: 'Archiv öffnen',
      mo_go: 'Gehe zu', mo_go_inbox: 'Eingang', mo_go_review: 'Prüfen', mo_go_archive: 'Archiv', mo_go_insights: 'Auswertung', mo_go_settings: 'Einstellungen',
      mo_k_go: 'Zu einer Seite: G, dann I R A N S', mo_k_list: 'Durch Dokumente gehen', mo_k_open: 'Fokussiertes Dokument öffnen', mo_k_group: 'Navigieren'
    },
    it: {
      mo_next_review: 'Dai un\'occhiata', mo_next_review_t: '{n} documenti hanno bisogno di uno sguardo', mo_next_review_t1: 'Un documento ha bisogno di uno sguardo', mo_next_review_s: 'Paperflow non è sicuro di un dettaglio. Confermalo e il documento viene archiviato.', mo_next_review_b: 'Inizia il controllo',
      mo_next_sort: 'Ordina la posta', mo_next_sort_t: '{n} documenti aspettano nella posta in arrivo', mo_next_sort_t1: 'Un documento aspetta nella posta in arrivo', mo_next_sort_s: 'Li legge, li riconosce e li archivia in un colpo solo.', mo_next_sort_b: 'Ordina ora',
      mo_next_errors: 'Qualcosa si è bloccato', mo_next_errors_t: '{n} documenti non si sono potuti leggere', mo_next_errors_t1: 'Un documento non si è potuto leggere', mo_next_errors_s: 'Apri il controllo per vedere perché e decidere cosa fare.', mo_next_errors_b: 'Guarda cosa è successo',
      mo_next_clear: 'Tutto in ordine', mo_next_clear_t: 'È tutto archiviato', mo_next_clear_s: 'Niente aspetta te. Trascina un documento su questa pagina per aggiungerne uno.', mo_next_clear_b: 'Apri l\'archivio',
      mo_go: 'Vai a', mo_go_inbox: 'Posta', mo_go_review: 'Da controllare', mo_go_archive: 'Archivio', mo_go_insights: 'Analisi', mo_go_settings: 'Impostazioni',
      mo_k_go: 'Vai a una pagina: G, poi I R A N S', mo_k_list: 'Scorri i documenti', mo_k_open: 'Apri il documento selezionato', mo_k_group: 'Muoversi'
    }
  };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(M.STRINGS).forEach(function (l) { Object.assign(S[l], M.STRINGS[l]); }); }

  /* ---- pure helpers ---- */

  /* The one thing to do next, from the counts the app already has. Errors first, then documents to look at, then mail to sort. */
  M.nextStep = function (data) {
    var d = data || {};
    var errors = Array.isArray(d.errors) ? d.errors.length : 0;
    var review = Array.isArray(d.review) ? d.review.length : 0;
    var pending = Array.isArray(d.pending) ? d.pending.length : 0;
    if (errors > 0) { return { id: 'errors', n: errors }; }
    if (review > 0) { return { id: 'review', n: review }; }
    if (pending > 0) { return { id: 'sort', n: pending }; }
    return { id: 'clear', n: 0 };
  };

  M.CHORDS = { i: 'inbox', r: 'review', a: 'archive', n: 'insights', s: 'settings' };
  M.CHORD_MS = 1300;

  /* Chord state machine. state = { at: timestamp of the "g" or 0 }. Returns { state, go?, consume } for the key just pressed. */
  M.chord = function (state, key, now) {
    var k = String(key == null ? '' : key).toLowerCase();
    var armed = state && state.at && (now - state.at) <= M.CHORD_MS;
    if (armed) {
      if (Object.prototype.hasOwnProperty.call(M.CHORDS, k)) { return { state: { at: 0 }, go: M.CHORDS[k], consume: true }; }
      return { state: { at: 0 }, consume: k === 'escape' };
    }
    if (k === 'g') { return { state: { at: now }, consume: true, armed: true }; }
    return { state: { at: 0 }, consume: false };
  };

  /* Index of the next/previous item when moving through a list with j/k. current = -1 when nothing is in focus. */
  M.stepIndex = function (current, dir, count) {
    if (!count || count < 1) { return -1; }
    if (current < 0 || current >= count) { return dir > 0 ? 0 : count - 1; }
    return Math.max(0, Math.min(count - 1, current + (dir > 0 ? 1 : -1)));
  };

  /* Stagger step in ms for the n-th element of a group: quick at the start, capped so long lists do not feel slow. */
  M.stagger = function (n, step, cap) {
    step = step == null ? 34 : step; cap = cap == null ? 12 : cap;
    return Math.round(Math.min(Math.max(0, n), cap) * step);
  };

  /* Queue just emptied: previous count above zero, current zero. */
  M.cleared = function (prev, now) { return prev > 0 && now === 0; };

  /* Confetti piece parameters, deterministic from the index so tests can check them. */
  M.piece = function (i, total) {
    var a = (i / Math.max(1, total)) * Math.PI * 2 + (i % 3) * 0.37;
    var power = 90 + ((i * 53) % 110);
    return { dx: Math.round(Math.cos(a) * power), dy: Math.round(Math.sin(a) * power * 0.8 - 60), rot: ((i * 97) % 720) - 360, hue: [262, 190, 330, 152, 38][i % 5], size: 6 + (i * 7) % 6, delay: (i % 6) * 14 };
  };

  /* Review progress: total documents in this sitting and how many are still waiting. */
  M.steps = function (total, remaining) {
    total = Math.max(0, total | 0); remaining = Math.max(0, Math.min(total, remaining | 0));
    var done = total - remaining;
    return { total: total, done: done, now: remaining > 0 ? done : -1 };
  };

  M.shortcuts = function (t) {
    var g = t('mo_k_group');
    return [
      { group: g, keys: ['G', 'I'], label: t('mo_go') + ' ' + t('mo_go_inbox') }, { group: g, keys: ['G', 'R'], label: t('mo_go') + ' ' + t('mo_go_review') },
      { group: g, keys: ['G', 'A'], label: t('mo_go') + ' ' + t('mo_go_archive') }, { group: g, keys: ['G', 'N'], label: t('mo_go') + ' ' + t('mo_go_insights') },
      { group: g, keys: ['G', 'S'], label: t('mo_go') + ' ' + t('mo_go_settings') },
      { group: g, keys: ['J', 'K'], label: t('mo_k_list') }
    ];
  };

  var PF = root.PF;
  if (!PF || !PF.h || typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) { module.exports = M; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var doc = document;

  /* ---------------------------------------------------------------- entrances that follow the scroll */
  var REVEAL = '.pf-sec-head, .pf-tabpills, .pf-kpis > *, .pf-ribbon > *, .pf-card, .pf-doc, .pf-rcard, .pf-empty, .pf-attn-host > *, .pf-mo-next, .pf-mail-strip, .pf-mail-card, .pf-case-card, .pf-pr-row';
  var io = null;
  function showNow(el) { el.classList.remove('pf-mo-pre'); el.classList.add('pf-mo-in'); }
  function prepare(main) {
    if (PF.reduced()) { return; }
    var fresh = main.querySelectorAll(REVEAL), group = 0, lastParent = null;
    for (var i = 0; i < fresh.length; i++) {
      var el = fresh[i];
      if (el.dataset.mo) { continue; }
      el.dataset.mo = '1';
      if (el.parentNode !== lastParent) { lastParent = el.parentNode; group = 0; }
      el.style.setProperty('--mo-d', M.stagger(group++) + 'ms');
      el.classList.add('pf-mo-pre');
      if (io) { io.observe(el); } else { showNow(el); }
      (function (node) { setTimeout(function () { if (node.classList.contains('pf-mo-pre')) { showNow(node); } }, 1500); })(el);
    }
  }

  /* ---------------------------------------------------------------- pointer spotlight */
  var spot = null, spotRaf = 0, spotTarget = null, spotX = 0, spotY = 0;
  var SPOT = '.pf-doc, .pf-kpi, .pf-card, .pf-rcard, .pf-mail-card, .pf-case-card, .pf-mo-next';
  function paintSpot() {
    spotRaf = 0;
    if (!spotTarget || !spotTarget.isConnected) { if (spot) { spot.classList.remove('on'); } return; }
    var r = spotTarget.getBoundingClientRect();
    spot.style.width = r.width + 'px'; spot.style.height = r.height + 'px';
    spot.style.translate = r.left + 'px ' + r.top + 'px';
    spot.style.borderRadius = getComputedStyle(spotTarget).borderRadius;
    spot.style.setProperty('--mx', (spotX - r.left) + 'px'); spot.style.setProperty('--my', (spotY - r.top) + 'px');
    spot.classList.add('on');
  }
  function onPointerMove(e) {
    if (e.pointerType && e.pointerType !== 'mouse') { return; }
    var tg = e.target && e.target.closest ? e.target.closest(SPOT) : null;
    if (!tg || !tg.closest('.pf-root')) { spotTarget = null; if (spot) { spot.classList.remove('on'); } return; }
    spotTarget = tg; spotX = e.clientX; spotY = e.clientY;
    if (!spotRaf) { spotRaf = root.requestAnimationFrame(paintSpot); }
  }

  /* ---------------------------------------------------------------- shock-wave on primary buttons */
  function wave(e) {
    if (PF.reduced() || (e.button != null && e.button !== 0)) { return; }
    var b = e.target && e.target.closest ? e.target.closest('.pf-btn-hero, .pf-btn-primary, .pf-nav-add') : null;
    if (!b || b.disabled) { return; }
    var w = h('i', { class: 'pf-mo-wave', 'aria-hidden': 'true' });
    w.style.left = e.clientX + 'px'; w.style.top = e.clientY + 'px';
    doc.body.appendChild(w);
    setTimeout(function () { if (w.parentNode) { w.parentNode.removeChild(w); } }, 700);
  }

  /* ---------------------------------------------------------------- confetti */
  M.celebrate = function (origin) {
    if (PF.reduced() || !doc.body.animate) { return; }
    var box = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : { left: root.innerWidth / 2, top: root.innerHeight / 3, width: 0, height: 0 };
    var cx = box.left + box.width / 2, cy = box.top + box.height / 2, layer = h('div', { class: 'pf-mo-confetti', 'aria-hidden': 'true' }), N = 30;
    layer.style.left = cx + 'px'; layer.style.top = cy + 'px';
    for (var i = 0; i < N; i++) {
      var p = M.piece(i, N), el = h('i', { class: i % 4 === 0 ? 'r' : '' });
      el.style.width = p.size + 'px'; el.style.height = (i % 4 === 0 ? p.size : Math.round(p.size * 1.7)) + 'px';
      el.style.background = 'hsl(' + p.hue + ' 85% 60%)';
      layer.appendChild(el);
      el.animate([{ transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 1 }, { transform: 'translate(' + p.dx + 'px,' + p.dy + 'px) rotate(' + p.rot + 'deg) scale(1)', opacity: 1, offset: .55 }, { transform: 'translate(' + Math.round(p.dx * 1.15) + 'px,' + (p.dy + 150) + 'px) rotate(' + (p.rot * 1.4) + 'deg) scale(.9)', opacity: 0 }], { duration: 1300 + p.delay * 4, delay: p.delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    }
    doc.body.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) { layer.parentNode.removeChild(layer); } }, 2200);
  };

  /* ---------------------------------------------------------------- "what next?" card in the Inbox */
  var NEXT_ICON = { review: 'review', sort: 'bolt', errors: 'bell', clear: 'check' };
  function drawNext(main) {
    var S0 = PF.app && PF.app.state;
    var onInbox = S0 && S0.view === 'inbox' && S0.data;
    var cur = main.querySelector('.pf-mo-next');
    if (!onInbox) { if (cur) { cur.remove(); } return; }
    var step = M.nextStep(S0.data), key = step.id + ':' + step.n;
    if (cur && cur.dataset.key === key) { return; }
    var head = main.querySelector('.pf-sec-head');
    if (!head) { return; }
    var title = step.id === 'clear' ? t('mo_next_clear_t') : (step.n === 1 ? t('mo_next_' + step.id + '_t1') : t('mo_next_' + step.id + '_t', { n: step.n }));
    var go = function () { if (step.id === 'sort') { PF.app.runMachine(); } else if (step.id === 'clear') { PF.app.go('archive'); } else { PF.app.go('review'); } };
    var card = h('section', { class: 'pf-mo-next s-' + step.id, dataset: { key: key }, 'aria-label': t('mo_next_' + step.id) },
      h('span', { class: 'pf-mo-next-ico', 'aria-hidden': 'true' }, PF.icon(NEXT_ICON[step.id], 22)),
      h('div', { class: 'pf-mo-next-txt' }, h('b', { text: title }), h('span', { text: t('mo_next_' + step.id + '_s') })),
      h('button', { type: 'button', class: 'pf-btn ' + (step.id === 'clear' ? '' : 'pf-btn-primary'), onclick: go }, PF.icon(step.id === 'sort' ? 'bolt' : 'skip', 16), h('span', { text: t('mo_next_' + step.id + '_b') })));
    if (cur) { cur.replaceWith(card); } else { head.insertAdjacentElement('afterend', card); }
  }

  /* ---------------------------------------------------------------- review progress: one segment per document of this sitting */
  var reviewTotal = 0;
  function drawSteps(main) {
    var S0 = PF.app && PF.app.state, cur = main.querySelector('.pf-mo-steps');
    var list = S0 && S0.view === 'review' && S0.data ? (S0.data.review || []) : [];
    if (!list.length) { reviewTotal = 0; if (cur) { cur.remove(); } return; }
    if (!reviewTotal || list.length > reviewTotal) { reviewTotal = list.length; }
    var stack = main.querySelector('.pf-stack');
    if (!stack) { return; }
    var st = M.steps(reviewTotal, list.length), key = st.done + '/' + st.total;
    if (cur && cur.dataset.key === key && cur.nextElementSibling === stack) { return; }
    var bar = h('div', { class: 'pf-mo-steps-bar', 'aria-hidden': 'true' });
    for (var i = 0; i < st.total; i++) { bar.appendChild(h('i', { class: i < st.done ? 'done' : (i === st.now ? 'now' : '') })); }
    var label = t('n_of_m', { n: Math.min(st.done + 1, st.total), m: st.total });
    var row = h('div', { class: 'pf-mo-steps', role: 'status', dataset: { key: key } }, bar, h('span', { class: 'pf-mo-steps-n', text: label }));
    if (cur) { cur.remove(); }
    stack.insertAdjacentElement('beforebegin', row);
  }

  /* ---------------------------------------------------------------- go-to chords and j/k */
  var chordState = { at: 0 }, hint = null, hintTimer = 0;
  function showHint(on) {
    if (on) {
      if (!hint) {
        hint = h('div', { class: 'pf-mo-chord', role: 'status' }, h('b', { text: t('mo_go') }),
          ['i', 'r', 'a', 'n', 's'].map(function (k) { return h('span', {}, h('kbd', { text: k.toUpperCase() }), h('em', { text: t('mo_go_' + M.CHORDS[k]) })); }));
        doc.body.appendChild(hint);
      }
      hint.classList.add('on');
      clearTimeout(hintTimer); hintTimer = setTimeout(function () { showHint(false); }, M.CHORD_MS);
    } else if (hint) { hint.classList.remove('on'); }
  }
  function listItems(main) { return Array.prototype.slice.call(main.querySelectorAll('.pf-grid .pf-doc, .pf-mail-strip-row .pf-doc, .pf-card .pf-doc')); }
  function onKey(e) {
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) { return; }
    var pal = doc.querySelector('.pf-pal-root');
    if (doc.querySelector('.pf-modal-wrap') || (pal && !pal.hidden)) { return; }
    var main = doc.getElementById('pf-main');
    if (!main) { return; }
    var r = M.chord(chordState, e.key, Date.now());
    chordState = r.state;
    if (r.go) { e.preventDefault(); e.stopPropagation(); showHint(false); PF.app.go(r.go); return; }
    if (r.armed) { e.preventDefault(); e.stopPropagation(); showHint(true); return; }
    if (r.consume) { e.stopPropagation(); showHint(false); return; }
    if ((e.key === 'j' || e.key === 'k') && PF.app.state.view !== 'review') {
      var items = listItems(main);
      if (!items.length) { return; }
      var cur = items.indexOf(doc.activeElement), next = M.stepIndex(cur, e.key === 'j' ? 1 : -1, items.length);
      e.preventDefault(); e.stopPropagation();
      items[next].focus({ preventScroll: true });
      items[next].scrollIntoView({ block: 'center', behavior: PF.reduced() ? 'auto' : 'smooth' });
    }
  }

  /* ---------------------------------------------------------------- scroll hairline */
  function progress(scroller) {
    var bar = scroller.querySelector(':scope > .pf-mo-prog');
    if (!bar) { bar = h('div', { class: 'pf-mo-prog', 'aria-hidden': 'true' }, h('i')); scroller.insertBefore(bar, scroller.firstChild); }
    return bar;
  }

  /* ---------------------------------------------------------------- wiring */
  var attached = null, lastReview = null, lastPending = null, scheduled = false, bar = null;
  function tick() {
    scheduled = false;
    var main = doc.getElementById('pf-main');
    if (!main) { return; }
    var S0 = PF.app && PF.app.state;
    try { drawNext(main); drawSteps(main); } catch (e) { /* these are conveniences */ }
    prepare(main);
    if (S0 && S0.data) {
      var rv = (S0.data.review || []).length, pd = (S0.data.pending || []).length;
      if (S0.view === 'review' && lastReview != null && M.cleared(lastReview, rv)) { setTimeout(function () { M.celebrate(main.querySelector('.pf-empty svg, .pf-empty') || main); }, 250); }
      if (S0.view === 'inbox' && lastPending != null && M.cleared(lastPending, pd) && rv === 0) { setTimeout(function () { M.celebrate(main.querySelector('.pf-mo-next-ico') || main); }, 250); }
      lastReview = rv; lastPending = pd;
    }
    var scroller = main.closest('.pf-root');
    if (scroller && (!bar || !bar.isConnected)) { bar = progress(scroller); }
  }
  function schedule() { if (!scheduled) { scheduled = true; root.requestAnimationFrame(tick); } }

  function attach(main) {
    if (attached === main) { return; }
    attached = main;
    if (root.IntersectionObserver && !PF.reduced()) {
      io = new root.IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); showNow(en.target); } }); }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    }
    new root.MutationObserver(schedule).observe(main, { childList: true, subtree: true });
    var scroller = main.closest('.pf-root');
    if (scroller) {
      scroller.addEventListener('scroll', function () {
        if (!bar) { return; }
        var max = scroller.scrollHeight - scroller.clientHeight;
        bar.firstChild.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scroller.scrollTop / max) : 0).toFixed(4) + ')';
        if (spot) { spot.classList.remove('on'); }
      }, { passive: true });
    }
    schedule();
  }

  function boot() {
    spot = h('div', { class: 'pf-mo-spot', 'aria-hidden': 'true' });
    doc.body.appendChild(spot);
    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('pointerdown', wave, { passive: true });
    doc.addEventListener('keydown', onKey, true);
    var look = function () { var m = doc.getElementById('pf-main'); if (m) { attach(m); } };
    var host = doc.getElementById('pf-root') || doc.body;
    new root.MutationObserver(look).observe(host, { childList: true, subtree: false });
    look();
  }

  PF.motion = M;
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; }
  if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})(typeof window !== 'undefined' ? window : globalThis);
