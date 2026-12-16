/* Paperflow - Stack Splitter UI (PFSplit): the scanned stack as pages fanning out into separate documents, with draggable / clickable / keyboard-operable cut lines.
 * Self-contained, no dependencies, no build step. Browser: window.PFSplit. Node: require() gives mount + the pure editing model (tests/frontend/mega-widgets.test.js).
 * Styles: css/pf-mega.css. Data shapes, events, translation keys: docs/dev/mega-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var SP = {};

  SP.STRINGS = {
    en: {
      sp_title: 'Split this stack', sp_hint: 'Click between two pages to cut. Drag a cut to move it, click it to remove it.', sp_hint_kb: 'Keyboard: arrows move between gaps or move a selected cut, Enter adds a cut, Delete removes it.',
      sp_strip: 'Pages of the scanned stack', sp_page: 'Page {n}', sp_page_n: '{n} pages', sp_page_1: '1 page', sp_pages_range: 'Pages {a} to {b}', sp_pages_one: 'Page {a}',
      sp_summary: '{docs} documents · {unsure} uncertain', sp_summary_ok: '{docs} documents', sp_summary_1: '1 document', sp_summary_1u: '1 document · 1 uncertain', sp_summary_u: '{docs} documents · 1 uncertain', sp_dropped_n: '{n} pages left out (blank or separator sheets), select one to see why', sp_dropped_1: '1 page left out (blank or separator sheet), select it to see why',
      sp_doc: 'Document {n}', sp_dropped: 'left out', sp_blank_sep: 'Blank separator page', sp_conf_high: 'Confident', sp_conf_low: 'Uncertain', sp_conf_pct: '{p}%',
      sp_cut_add: 'Add a cut between page {a} and page {b}', sp_cut_value: 'Cut between page {a} and page {b}, {conf}. {reasons} Arrow keys move it, Delete removes it.', sp_cut_hint: 'Drag to move · click to remove',
      sp_starts_because: 'Starts here because', sp_manual_cut: 'You added this cut',
      sp_reason_letterhead: 'new letterhead', sp_reason_blank_page: 'blank separator', sp_reason_blank: 'blank separator', sp_reason_barcode: 'separator code', sp_reason_date_change: 'different date', sp_reason_sender_change: 'different sender',
      sp_reason_page_one: 'page 1 of a document', sp_reason_invoice_no: 'new invoice number', sp_reason_layout: 'layout change', sp_reason_manual: 'added by you', sp_reason_size: 'page size change',
      sp_added: 'Cut added between page {a} and page {b}. {docs} documents.', sp_removed: 'Cut removed. {docs} documents.', sp_moved: 'Cut moved between page {a} and page {b}.', sp_blocked: 'The cut cannot go further.',
      sp_undo: 'Undo', sp_reset: 'Back to detected', sp_cancel: 'Cancel', sp_confirm: 'Split into {n} documents', sp_confirm_1: 'Keep as 1 document', sp_confirm_none: 'Nothing to split',
      sp_legend_sure: 'Confident cut', sp_legend_unsure: 'Uncertain cut',
      sp_log_split: 'Split {name} into {n} documents', sp_undo_title: 'Removes the documents created by this split and brings the original back from Paperflow/Originals',
      sp_hint_zoom: 'Click a page to see it larger.',
      sp_short_blank: 'blank', sp_short_code: 'separator',
      sp_why_blank: 'This page is blank, so Paperflow takes it for a separator sheet and leaves it out.',
      sp_why_code: 'This is a Paperflow separator sheet (it carries the separator code). It only marks where one document ends and the next begins, so it is left out.',
      sp_why_kept: 'You keep this page. It becomes a document of its own; remove a cut next to it to join it to a neighbouring document.',
      sp_keep_page: 'Keep this page', sp_drop_page: 'Drop this page again', sp_kept: 'kept', sp_kept_say: 'Page {n} is kept.', sp_dropped_say: 'Page {n} is left out.',
      sp_notes_title: 'Pages Paperflow leaves out', sp_view_page: 'View page', sp_enlarge: 'Press Enter to see it larger.',
      sp_page_of: 'Page {n} of {total}', sp_lb_title: 'Page preview', sp_lb_prev: 'Previous page', sp_lb_next: 'Next page', sp_lb_close: 'Close', sp_lb_loading: 'Loading page…', sp_lb_none: 'No preview available for this page.',
      sp_preview_failed: 'The page previews could not be loaded. The grey placeholders only show where the pages are.',
      sp_undo_where: 'After splitting you can undo it at any time: open the Activity list on the Inbox and press Undo next to the split entry. The documents created by the split are removed and the original comes back from Paperflow/Originals.',
      sp_done_banner: 'Split into {n} documents. The original is in Paperflow/Originals. To undo it later: Inbox, Activity list, Undo next to the split entry.', sp_done_open: 'Show Activity', sp_done_close: 'Close'
    },
    de: {
      sp_title: 'Stapel teilen', sp_hint: 'Klicke zwischen zwei Seiten, um zu schneiden. Ziehe einen Schnitt zum Verschieben, klicke ihn zum Entfernen.', sp_hint_kb: 'Tastatur: Pfeiltasten wechseln zwischen Lücken oder verschieben einen gewählten Schnitt, Enter setzt einen Schnitt, Entf entfernt ihn.',
      sp_strip: 'Seiten des gescannten Stapels', sp_page: 'Seite {n}', sp_page_n: '{n} Seiten', sp_page_1: '1 Seite', sp_pages_range: 'Seiten {a} bis {b}', sp_pages_one: 'Seite {a}',
      sp_summary: '{docs} Dokumente · {unsure} unsicher', sp_summary_ok: '{docs} Dokumente', sp_summary_1: '1 Dokument', sp_summary_1u: '1 Dokument · 1 unsicher', sp_summary_u: '{docs} Dokumente · 1 unsicher', sp_dropped_n: '{n} Seiten weggelassen (leer oder Trennblätter), wähle eine, um den Grund zu sehen', sp_dropped_1: '1 Seite weggelassen (leer oder Trennblatt), wähle sie, um den Grund zu sehen',
      sp_doc: 'Dokument {n}', sp_dropped: 'weggelassen', sp_blank_sep: 'Leere Trennseite', sp_conf_high: 'Sicher', sp_conf_low: 'Unsicher', sp_conf_pct: '{p} %',
      sp_cut_add: 'Schnitt zwischen Seite {a} und Seite {b} setzen', sp_cut_value: 'Schnitt zwischen Seite {a} und Seite {b}, {conf}. {reasons} Pfeiltasten verschieben ihn, Entf entfernt ihn.', sp_cut_hint: 'Ziehen zum Verschieben · klicken zum Entfernen',
      sp_starts_because: 'Beginnt hier wegen', sp_manual_cut: 'Diesen Schnitt hast du gesetzt',
      sp_reason_letterhead: 'neuer Briefkopf', sp_reason_blank_page: 'leere Trennseite', sp_reason_blank: 'leere Trennseite', sp_reason_barcode: 'Trenncode', sp_reason_date_change: 'anderes Datum', sp_reason_sender_change: 'anderer Absender',
      sp_reason_page_one: 'Seite 1 eines Dokuments', sp_reason_invoice_no: 'neue Rechnungsnummer', sp_reason_layout: 'anderes Layout', sp_reason_manual: 'von dir gesetzt', sp_reason_size: 'anderes Seitenformat',
      sp_added: 'Schnitt zwischen Seite {a} und Seite {b} gesetzt. {docs} Dokumente.', sp_removed: 'Schnitt entfernt. {docs} Dokumente.', sp_moved: 'Schnitt verschoben, jetzt zwischen Seite {a} und Seite {b}.', sp_blocked: 'Der Schnitt kann nicht weiter.',
      sp_undo: 'Rückgängig', sp_reset: 'Zurück zur Erkennung', sp_cancel: 'Abbrechen', sp_confirm: 'In {n} Dokumente teilen', sp_confirm_1: 'Als 1 Dokument behalten', sp_confirm_none: 'Nichts zu teilen',
      sp_legend_sure: 'Sicherer Schnitt', sp_legend_unsure: 'Unsicherer Schnitt',
      sp_log_split: '{name} in {n} Dokumente getrennt', sp_undo_title: 'Entfernt die durch diese Trennung entstandenen Dokumente und holt das Original aus Paperflow/Originals zurück',
      sp_hint_zoom: 'Klicke auf eine Seite, um sie größer zu sehen.',
      sp_short_blank: 'leer', sp_short_code: 'Trennblatt',
      sp_why_blank: 'Diese Seite ist leer. Paperflow hält sie für ein Trennblatt und lässt sie weg.',
      sp_why_code: 'Das ist ein Paperflow-Trennblatt (es trägt den Trenncode). Es markiert nur, wo ein Dokument endet und das nächste beginnt, und wird weggelassen.',
      sp_why_kept: 'Du behältst diese Seite. Sie wird ein eigenes Dokument; entferne einen Schnitt daneben, um sie mit einem Nachbardokument zu verbinden.',
      sp_keep_page: 'Diese Seite behalten', sp_drop_page: 'Diese Seite wieder weglassen', sp_kept: 'behalten', sp_kept_say: 'Seite {n} wird behalten.', sp_dropped_say: 'Seite {n} wird weggelassen.',
      sp_notes_title: 'Seiten, die Paperflow weglässt', sp_view_page: 'Seite ansehen', sp_enlarge: 'Enter drücken, um sie größer zu sehen.',
      sp_page_of: 'Seite {n} von {total}', sp_lb_title: 'Seitenvorschau', sp_lb_prev: 'Vorherige Seite', sp_lb_next: 'Nächste Seite', sp_lb_close: 'Schließen', sp_lb_loading: 'Seite wird geladen…', sp_lb_none: 'Für diese Seite ist keine Vorschau verfügbar.',
      sp_preview_failed: 'Die Seitenvorschauen konnten nicht geladen werden. Die grauen Platzhalter zeigen nur, wo die Seiten sind.',
      sp_undo_where: 'Nach dem Teilen kannst du es jederzeit rückgängig machen: Öffne die Aktivitätsliste im Posteingang und drücke Rückgängig neben dem Eintrag zur Trennung. Die durch das Teilen entstandenen Dokumente werden entfernt und das Original kommt aus Paperflow/Originals zurück.',
      sp_done_banner: 'In {n} Dokumente getrennt. Das Original liegt in Paperflow/Originals. Später rückgängig machen: Posteingang, Aktivitätsliste, Rückgängig neben dem Eintrag zur Trennung.', sp_done_open: 'Aktivität zeigen', sp_done_close: 'Schließen'
    },
    it: {
      sp_title: 'Dividi questo plico', sp_hint: 'Clicca tra due pagine per tagliare. Trascina un taglio per spostarlo, cliccalo per rimuoverlo.', sp_hint_kb: 'Tastiera: le frecce passano da uno spazio all’altro o spostano un taglio selezionato, Invio aggiunge un taglio, Canc lo rimuove.',
      sp_strip: 'Pagine del plico scansionato', sp_page: 'Pagina {n}', sp_page_n: '{n} pagine', sp_page_1: '1 pagina', sp_pages_range: 'Pagine da {a} a {b}', sp_pages_one: 'Pagina {a}',
      sp_summary: '{docs} documenti · {unsure} incerti', sp_summary_ok: '{docs} documenti', sp_summary_1: '1 documento', sp_summary_1u: '1 documento · 1 incerto', sp_summary_u: '{docs} documenti · 1 incerto', sp_dropped_n: '{n} pagine escluse (bianche o fogli separatori), selezionane una per vedere il motivo', sp_dropped_1: '1 pagina esclusa (bianca o foglio separatore), selezionala per vedere il motivo',
      sp_doc: 'Documento {n}', sp_dropped: 'esclusa', sp_blank_sep: 'Pagina bianca di separazione', sp_conf_high: 'Sicuro', sp_conf_low: 'Incerto', sp_conf_pct: '{p}%',
      sp_cut_add: 'Aggiungi un taglio tra la pagina {a} e la pagina {b}', sp_cut_value: 'Taglio tra la pagina {a} e la pagina {b}, {conf}. {reasons} Le frecce lo spostano, Canc lo rimuove.', sp_cut_hint: 'Trascina per spostare · clicca per rimuovere',
      sp_starts_because: 'Inizia qui perché', sp_manual_cut: 'Hai aggiunto tu questo taglio',
      sp_reason_letterhead: 'nuova intestazione', sp_reason_blank_page: 'pagina bianca', sp_reason_blank: 'pagina bianca', sp_reason_barcode: 'codice separatore', sp_reason_date_change: 'data diversa', sp_reason_sender_change: 'mittente diverso',
      sp_reason_page_one: 'pagina 1 di un documento', sp_reason_invoice_no: 'nuovo numero fattura', sp_reason_layout: 'layout diverso', sp_reason_manual: 'aggiunto da te', sp_reason_size: 'formato pagina diverso',
      sp_added: 'Taglio aggiunto tra la pagina {a} e la pagina {b}. {docs} documenti.', sp_removed: 'Taglio rimosso. {docs} documenti.', sp_moved: 'Taglio spostato tra la pagina {a} e la pagina {b}.', sp_blocked: 'Il taglio non può andare oltre.',
      sp_undo: 'Annulla', sp_reset: 'Torna al rilevato', sp_cancel: 'Annulla', sp_confirm: 'Dividi in {n} documenti', sp_confirm_1: 'Tieni come 1 documento', sp_confirm_none: 'Niente da dividere',
      sp_legend_sure: 'Taglio sicuro', sp_legend_unsure: 'Taglio incerto',
      sp_log_split: '{name} diviso in {n} documenti', sp_undo_title: 'Rimuove i documenti creati da questa divisione e riporta l’originale da Paperflow/Originals',
      sp_hint_zoom: 'Clicca su una pagina per vederla più grande.',
      sp_short_blank: 'bianca', sp_short_code: 'separatore',
      sp_why_blank: 'Questa pagina è bianca: Paperflow la considera un foglio separatore e la esclude.',
      sp_why_code: 'È un foglio separatore di Paperflow (porta il codice separatore). Indica solo dove finisce un documento e inizia il successivo, quindi viene escluso.',
      sp_why_kept: 'Tieni questa pagina. Diventa un documento a sé; rimuovi un taglio accanto per unirla a un documento vicino.',
      sp_keep_page: 'Tieni questa pagina', sp_drop_page: 'Escludi di nuovo questa pagina', sp_kept: 'tenuta', sp_kept_say: 'La pagina {n} viene tenuta.', sp_dropped_say: 'La pagina {n} viene esclusa.',
      sp_notes_title: 'Pagine che Paperflow esclude', sp_view_page: 'Vedi pagina', sp_enlarge: 'Premi Invio per vederla più grande.',
      sp_page_of: 'Pagina {n} di {total}', sp_lb_title: 'Anteprima della pagina', sp_lb_prev: 'Pagina precedente', sp_lb_next: 'Pagina successiva', sp_lb_close: 'Chiudi', sp_lb_loading: 'Caricamento della pagina…', sp_lb_none: 'Nessuna anteprima disponibile per questa pagina.',
      sp_preview_failed: 'Non è stato possibile caricare le anteprime. I segnaposto grigi mostrano solo dove sono le pagine.',
      sp_undo_where: 'Dopo la divisione puoi annullarla in qualsiasi momento: apri l’elenco Attività nella Posta in arrivo e premi Annulla accanto alla voce della divisione. I documenti creati dalla divisione vengono rimossi e l’originale torna da Paperflow/Originals.',
      sp_done_banner: 'Diviso in {n} documenti. L’originale è in Paperflow/Originals. Per annullare più tardi: Posta in arrivo, elenco Attività, Annulla accanto alla voce della divisione.', sp_done_open: 'Mostra attività', sp_done_close: 'Chiudi'
    }
  };
  function fill(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  SP.mkL = function (ext, lang) {
    return function (k, p) {
      var v = typeof ext === 'function' ? ext(k, p) : null;
      if (v == null || v === k) { v = fill((SP.STRINGS[lang] && SP.STRINGS[lang][k]) || SP.STRINGS.en[k] || k, p); }
      return v;
    };
  };
  SP.humanize = function (s) { s = String(s || '').replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

  /* ------------------------------------------------------------------ pure editing model
   * Positions are 0-based places in the page list. A cut at position c sits between page c-1 and page c (1 <= c <= n-1).
   * model: {n, ids[], blank{pos:true}, cuts[] sorted, meta{pos:{confidence, reasons[], manual?}}, threshold} - never mutated, every edit returns a new model (or null when invalid). */
  SP.THRESHOLD = 0.75;
  function sortNum(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function cloneMeta(m) { var o = {}; Object.keys(m).forEach(function (k) { o[k] = m[k]; }); return o; }
  function normConf(c) { c = +c; if (!isFinite(c)) { return 1; } return c > 1 ? Math.min(1, c / 100) : Math.max(0, c); }
  SP.build = function (data, threshold) {
    data = data || {};
    var docs = data.documents || [], seps = data.separators || [], pages = data.pages;
    var ids = pages && pages.length ? pages.map(function (p) { return p.index; }) : null;
    if (!ids) {
      var all = []; docs.forEach(function (d) { all.push(d.from, d.to); }); seps.forEach(function (s) { all.push(s); });
      if (!all.length) { ids = []; } else { var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); ids = []; for (var i = lo; i <= hi; i++) { ids.push(i); } }
    }
    var pos = {}; ids.forEach(function (id, p) { pos[id] = p; });
    var n = ids.length, blank = {}, cuts = {}, meta = {}, code = {};
    seps.forEach(function (s) { if (pos[s] != null) { blank[pos[s]] = true; } });
    (data.codes || []).forEach(function (s) { if (pos[s] != null) { code[pos[s]] = true; } });
    docs.forEach(function (d) {
      var s = pos[d.from]; if (s == null || s <= 0) { return; }
      cuts[s] = true; meta[s] = { confidence: normConf(d.confidence), reasons: (d.reasons || []).slice() };
    });
    Object.keys(blank).forEach(function (k) {
      var s = +k, after = meta[s + 1];
      if (s > 0 && !cuts[s]) { cuts[s] = true; meta[s] = { confidence: after ? after.confidence : 1, reasons: ['blank'].concat(after ? after.reasons.filter(function (r) { return r !== 'blank' && r !== 'blank_page'; }) : []) }; }
      if (s + 1 < n && !cuts[s + 1]) { cuts[s + 1] = true; meta[s + 1] = { confidence: 1, reasons: ['blank'] }; }
    });
    return { n: n, ids: ids, blank: blank, orig: cloneMeta(blank), code: code, cuts: sortNum(Object.keys(cuts).map(Number)), meta: meta, threshold: threshold == null ? SP.THRESHOLD : threshold };
  };
  function withCuts(m, cuts, meta, blank) { return { n: m.n, ids: m.ids, blank: blank || m.blank, orig: m.orig, code: m.code, cuts: sortNum(cuts), meta: meta, threshold: m.threshold }; }
  /* pages the detection proposes to leave out (blank sheets and separator sheets): the user may keep one. orig = what was detected, blank = what is left out now */
  SP.canKeep = function (m, p) { return !!(m.orig && m.orig[p]); };
  SP.isKept = function (m, p) { return SP.canKeep(m, p) && !m.blank[p]; };
  /* why Paperflow proposes to leave page p out: 'code' (separator sheet with the code), 'blank' (empty page), null (page is regular content) */
  SP.dropReason = function (m, p) { return !SP.canKeep(m, p) ? null : (m.code && m.code[p] ? 'code' : 'blank'); };
  /* what to tell the user about page p: null for a normal page, else {state: 'left'|'kept', reason, why: <string key>, short: <string key>} */
  SP.pageNote = function (m, p) {
    var r = SP.dropReason(m, p); if (!r) { return null; }
    var kept = SP.isKept(m, p);
    return { state: kept ? 'kept' : 'left', reason: r, why: kept ? 'sp_why_kept' : 'sp_why_' + r, short: kept ? 'sp_kept' : 'sp_short_' + r };
  };
  /* keep a left-out page, or drop it again: a new model (page joins the result as its own group), null when the page was not proposed for dropping */
  SP.toggleKeep = function (m, p) {
    if (!SP.canKeep(m, p)) { return null; }
    var b = cloneMeta(m.blank); if (b[p]) { delete b[p]; } else { b[p] = true; }
    return withCuts(m, m.cuts, m.meta, b);
  };
  SP.noted = function (m) { var out = []; for (var p = 0; p < m.n; p++) { if (SP.canKeep(m, p)) { out.push(p); } } return out; };
  /* previous / next page in the enlarged view: stays inside the stack (null at the ends) */
  SP.lbStep = function (n, p, d) { var q = p + d; return q >= 0 && q < n ? q : null; };

  /* ---- lazy page previews: a small work queue, pure (no DOM, no promises) so that its decisions are testable.
   * want(id) queues a page that came into view, drop(id) forgets it if it has not started, next() hands out the next page to render while fewer than `limit` run, finish(id, ok) frees the slot.
   * A page that was rendered once (or failed once) is never queued again. */
  SP.queue = function (limit) {
    limit = Math.max(1, limit | 0 || 2);
    var wait = [], run = {}, ok = {}, bad = {}, running = 0;
    return {
      want: function (id) { if (ok[id] || bad[id] || run[id] || wait.indexOf(id) >= 0) { return false; } wait.push(id); return true; },
      drop: function (id) { var i = wait.indexOf(id); if (i >= 0) { wait.splice(i, 1); return true; } return false; },
      next: function () { if (running >= limit || !wait.length) { return null; } var id = wait.shift(); run[id] = true; running++; return id; },
      finish: function (id, good) { if (!run[id]) { return; } delete run[id]; running--; if (good) { ok[id] = true; } else { bad[id] = true; } },
      state: function () { return { waiting: wait.slice(), running: Object.keys(run).map(Number), done: Object.keys(ok).map(Number), failed: Object.keys(bad).map(Number) }; }
    };
  };
  SP.hasCut = function (m, c) { return m.cuts.indexOf(c) >= 0; };
  SP.canAdd = function (m, c) { return c >= 1 && c <= m.n - 1 && !SP.hasCut(m, c); };
  SP.addCut = function (m, c) {
    if (!SP.canAdd(m, c)) { return null; }
    var meta = cloneMeta(m.meta); meta[c] = { confidence: 1, reasons: ['manual'], manual: true };
    return withCuts(m, m.cuts.concat([c]), meta);
  };
  SP.removeCut = function (m, c) {
    if (!SP.hasCut(m, c)) { return null; }
    var meta = cloneMeta(m.meta); delete meta[c];
    return withCuts(m, m.cuts.filter(function (x) { return x !== c; }), meta);
  };
  /* range a cut may move inside: it cannot reach its neighbours or the ends */
  SP.moveRange = function (m, c) {
    var i = m.cuts.indexOf(c); if (i < 0) { return null; }
    return { min: i === 0 ? 1 : m.cuts[i - 1] + 1, max: i === m.cuts.length - 1 ? m.n - 1 : m.cuts[i + 1] - 1 };
  };
  SP.canMove = function (m, c, to) { var r = SP.moveRange(m, c); return !!r && to !== c && to >= r.min && to <= r.max; };
  SP.clampMove = function (m, c, to) { var r = SP.moveRange(m, c); if (!r) { return c; } return Math.max(r.min, Math.min(r.max, to)); };
  SP.moveCut = function (m, c, to) {
    if (!SP.canMove(m, c, to)) { return null; }
    var meta = cloneMeta(m.meta); delete meta[c]; meta[to] = { confidence: 1, reasons: ['manual'], manual: true };
    return withCuts(m, m.cuts.map(function (x) { return x === c ? to : x; }), meta);
  };
  /* runs of pages between cuts: [{from, to (positions), n, blank (every page blank), start (cut position or 0)}] */
  SP.groups = function (m) {
    var out = [], bounds = [0].concat(m.cuts, [m.n]);
    for (var i = 0; i < bounds.length - 1; i++) {
      var a = bounds[i], b = bounds[i + 1] - 1; if (b < a) { continue; }
      var allBlank = true; for (var p = a; p <= b; p++) { if (!m.blank[p]) { allBlank = false; break; } }
      out.push({ from: a, to: b, n: b - a + 1, blank: allBlank, start: a });
    }
    return out;
  };
  /* the real documents: a group trimmed of blank pages at both ends; fully blank groups vanish */
  SP.docs = function (m) {
    var out = [];
    SP.groups(m).forEach(function (g) {
      if (g.blank) { return; }
      var a = g.from, b = g.to; while (m.blank[a]) { a++; } while (m.blank[b]) { b--; }
      out.push({ from: a, to: b, n: b - a + 1, start: g.from, meta: m.meta[g.from] || (m.meta[a] ? m.meta[a] : null) });
    });
    return out;
  };
  SP.parts = function (m) { return SP.docs(m).map(function (d) { return { from: m.ids[d.from], to: m.ids[d.to] }; }); };
  SP.dropped = function (m) {
    var d = {}, docs = SP.docs(m), keep = {};
    docs.forEach(function (x) { for (var p = x.from; p <= x.to; p++) { keep[p] = true; } });
    for (var p = 0; p < m.n; p++) { if (m.blank[p] && !keep[p]) { d[p] = true; } }
    return d;
  };
  SP.isUncertain = function (m, meta) { return !!meta && !meta.manual && meta.confidence < m.threshold; };
  SP.summary = function (m) {
    var docs = SP.docs(m), unsure = 0;
    docs.forEach(function (d, i) { var mt = d.meta; if (i > 0 && SP.isUncertain(m, mt)) { unsure++; } else if (i === 0 && d.start > 0 && SP.isUncertain(m, mt)) { unsure++; } });
    return { documents: docs.length, uncertain: unsure, dropped: Object.keys(SP.dropped(m)).length, pages: m.n };
  };
  SP.gapDistance = function (a, b) { var dx = a.x - b.x, dy = (a.y - b.y) * 2.2; return Math.sqrt(dx * dx + dy * dy); };
  /* nearest gap to a pointer among [{pos, x, y}] */
  SP.nearestGap = function (gaps, x, y) {
    var best = null, bd = Infinity;
    gaps.forEach(function (g) { var d = SP.gapDistance(g, { x: x, y: y }); if (d < bd) { bd = d; best = g; } });
    return best ? best.pos : null;
  };
  SP.confText = function (c) { return Math.round(normConf(c) * 100); };

  /* ------------------------------------------------------------------ DOM helpers */
  function svgEl(tag, attrs) {
    var e = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) { e.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { if (arguments[i]) { e.appendChild(arguments[i]); } }
    return e;
  }
  function el(tag, attrs) {
    var e = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { e.className = v; } else if (k === 'text') { e.textContent = v; }
        else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (s) { if (s.indexOf('-') >= 0) { e.style.setProperty(s, v[s]); } else { e.style[s] = v[s]; } }); }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { e.addEventListener(k.slice(2), v); }
        else { e.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { app(e, arguments[i]); }
    return e;
  }
  function app(p, c) {
    if (c == null || c === false) { return p; }
    if (Array.isArray(c)) { c.forEach(function (x) { app(p, x); }); return p; }
    p.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    return p;
  }
  var ICONS = { scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12', plus: 'M12 5v14M5 12h14', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4', reset: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', check: 'M5 12l5 5 9-11', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', file: 'M14 3H6v18h12V7zM14 3v4h4', close: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' };
  function icon(name, size) { var s = svgEl('svg', { viewBox: '0 0 24 24', width: size || 16, height: size || 16, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }); s.appendChild(svgEl('path', { d: ICONS[name] })); return s; }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* ---- real page images: renders pages of the stack PDF with the pdf.js that ships with the app (assets/browser-ocr/pdfjs, same as the PDF text view), in the browser, nothing leaves it.
   * cfg: {url (the PDF), assets (folder with pdf.mjs + pdf.worker.mjs), fonts (standard font folder)}. render(pageNo, width, quality) -> Promise<data URL (jpeg)>. The PDF is fetched once, on the first page asked for. */
  SP.pdfSource = function (cfg) {
    if (!cfg || !cfg.url || !cfg.assets || typeof root.fetch !== 'function') { return null; }
    var opening = null, pdf = null, gone = false;
    function open() {
      if (!opening) {
        opening = import(cfg.assets + '/pdf.mjs').then(function (lib) {
          lib.GlobalWorkerOptions.workerSrc = cfg.assets + '/pdf.worker.mjs';
          return root.fetch(cfg.url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) { throw new Error('pdf ' + r.status); } return r.arrayBuffer(); }).then(function (buf) {
            return lib.getDocument({ data: new Uint8Array(buf), standardFontDataUrl: cfg.fonts, isEvalSupported: false, useWasm: false, useSystemFonts: false }).promise;
          });
        }).then(function (d) { pdf = d; return d; }, function (e) { opening = null; throw e; });
      }
      return opening;
    }
    return {
      render: function (no, width, quality) {
        return open().then(function (d) {
          if (gone) { throw new Error('closed'); }
          return d.getPage(no);
        }).then(function (page) {
          var base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.max(0.1, width / base.width) });
          var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () { var u = c.toDataURL('image/jpeg', quality || 0.72); c.width = c.height = 0; page.cleanup(); return u; });
        });
      },
      destroy: function () { gone = true; if (pdf) { try { pdf.destroy(); } catch (e) { /* closed */ } pdf = null; } }
    };
  };

  var GROUP_HUES = [252, 190, 330, 38, 152, 275, 12, 215];
  SP.groupHue = function (i) { return GROUP_HUES[i % GROUP_HUES.length]; };

  /* ------------------------------------------------------------------ mount */
  SP.mount = function (host, opts) {
    opts = opts || {};
    var lang = opts.lang || 'en', L = SP.mkL(opts.t, lang);
    var data = null, model = null, detected = null, history = [], cursor = 1, drag = null, destroyed = false, timers = [], popGap = null, lb = null;
    var root_ = el('section', { 'class': 'pf-mega pf-mega-split', 'aria-label': L('sp_title') });
    if (opts.theme) { root_.setAttribute('data-theme', opts.theme); }

    var sumMain = el('div', { 'class': 'pf-mega-sp-sum' }), sumSub = el('div', { 'class': 'pf-mega-sp-sub' });
    var legend = el('div', { 'class': 'pf-mega-sp-legend', 'aria-hidden': 'true' }, el('span', null, el('i', { 'class': 'pf-mega-lg-line' }), L('sp_legend_sure')), el('span', null, el('i', { 'class': 'pf-mega-lg-line is-dash' }), L('sp_legend_unsure')));
    var head = el('div', { 'class': 'pf-mega-sp-head' }, el('div', { 'class': 'pf-mega-sp-sums' }, sumMain, sumSub), legend);
    var src = opts.pdf || null;
    var hint = el('p', { 'class': 'pf-mega-sp-hint' }, el('span', { text: L('sp_hint') }), el('span', { 'class': 'pf-mega-sp-kb', text: ' ' + L('sp_hint_kb') }), el('span', { text: ' ' + L('sp_hint_zoom') }));
    var pvNote = el('p', { 'class': 'pf-mega-sp-pvnote', role: 'status', hidden: true, text: L('sp_preview_failed') });
    var notes = el('section', { 'class': 'pf-mega-sp-notes', 'aria-label': L('sp_notes_title'), hidden: true });
    var undoNote = opts.undoHint === false ? null : el('p', { 'class': 'pf-mega-sp-undonote' }, icon('undo', 15), el('span', { text: L('sp_undo_where') }));
    var strip = el('div', { 'class': 'pf-mega-sp-strip', role: 'group', 'aria-label': L('sp_strip') });
    var docsBox = el('div', { 'class': 'pf-mega-sp-docs' });
    var live = el('div', { 'class': 'pf-mega-sr', role: 'status', 'aria-live': 'polite' });
    var undoBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-quiet', onclick: function () { undo(); } }, icon('undo', 15), el('span', { text: L('sp_undo') }));
    var resetBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-quiet', onclick: function () { reset(); } }, icon('reset', 15), el('span', { text: L('sp_reset') }));
    var cancelBtn = el('button', { type: 'button', 'class': 'pf-mega-btn', onclick: function () { if (opts.onCancel) { opts.onCancel(); } } }, el('span', { text: L('sp_cancel') }));
    var confirmBtn = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-primary pf-mega-btn-lg', onclick: function () { if (opts.onConfirm && model) { opts.onConfirm(SP.parts(model)); } } }, icon('check', 17), el('span', { 'class': 'pf-mega-confirm-t' }));
    var bar = el('div', { 'class': 'pf-mega-sp-bar' }, el('div', { 'class': 'pf-mega-sp-bar-l' }, undoBtn, resetBtn), el('div', { 'class': 'pf-mega-sp-bar-r' }, cancelBtn, confirmBtn));
    root_.appendChild(head); root_.appendChild(hint); root_.appendChild(pvNote); root_.appendChild(strip); root_.appendChild(notes); root_.appendChild(docsBox); if (undoNote) { root_.appendChild(undoNote); } root_.appendChild(bar); root_.appendChild(live);
    host.appendChild(root_);

    var pageEls = [], gapEls = [];
    function later(fn, ms) { var id = setTimeout(fn, ms); timers.push(id); return id; }
    function say(msg) { live.textContent = ''; later(function () { live.textContent = msg; }, 30); }
    function pageNo(pos) { return pos + 1; }

    /* ---- build once per data set ---- */
    function placeholder(pos) {
      var seed = (model.ids[pos] * 2654435761) >>> 0, rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      var ph = el('div', { 'class': 'pf-mega-ph', 'aria-hidden': 'true' }, el('i', { 'class': 'pf-mega-ph-head' }));
      if (model.blank[pos]) { return ph; }
      for (var i = 0; i < 7; i++) { ph.appendChild(el('i', { 'class': 'pf-mega-ph-l', style: { '--w': (38 + Math.floor(rnd() * 56)) + '%' } })); }
      return ph;
    }
    /* ---- real previews: pages are rendered small, a couple at a time, only when they come into view (the queue is SP.queue) ---- */
    var Q = SP.queue(2), cache = {}, waiters = {}, pinned = {}, io = null, pvOk = 0, THUMB_W = 160;
    function applyImg(wrap, url) { if (wrap.querySelector('img')) { return; } wrap.appendChild(el('img', { src: url, alt: '', decoding: 'async', draggable: 'false' })); wrap.classList.add('has-img'); }
    function pump() { var id; while (!destroyed && (id = Q.next()) != null) { start(id); } }
    function start(id) {
      src.render(id, THUMB_W, 0.72).then(function (u) {
        cache[id] = u; pvOk++; pvNote.hidden = true; Q.finish(id, true);
        (waiters[id] || []).forEach(function (w) { applyImg(w, u); }); delete waiters[id];
      }, function () { Q.finish(id, false); if (!pvOk && !destroyed) { pvNote.hidden = false; } }).then(pump);
    }
    function want(id) { if (src && !cache[id] && Q.want(id)) { pump(); } }
    function attach(wrap, id, strip_) {
      if (!src) { return; }
      if (cache[id]) { applyImg(wrap, cache[id]); return; }
      (waiters[id] = waiters[id] || []).push(wrap);
      if (!strip_) { pinned[id] = true; want(id); return; }
      wrap.setAttribute('data-pid', id);
      if (io) { io.observe(wrap); } else { want(id); }
    }
    function buildThumb(pos, cls) {
      var wrap = el('div', { 'class': cls || 'pf-mega-thumb' }, placeholder(pos));
      attach(wrap, model.ids[pos], !cls);
      if (opts.pageThumb && !model.blank[pos]) {
        var u = opts.pageThumb(model.ids[pos]);
        if (u) { var img = el('img', { src: u, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }); img.addEventListener('error', function () { img.remove(); }); img.addEventListener('load', function () { wrap.classList.add('has-img'); }); wrap.appendChild(img); }
      }
      return wrap;
    }
    function build() {
      strip.textContent = ''; pageEls = []; gapEls = []; waiters = {}; pinned = {};
      if (io) { io.disconnect(); io = null; }
      if (src && typeof root.IntersectionObserver === 'function') {
        io = new root.IntersectionObserver(function (es) { es.forEach(function (e) { var id = +e.target.getAttribute('data-pid'); if (e.isIntersecting) { want(id); } else if (!pinned[id]) { Q.drop(id); } }); }, { rootMargin: '400px 0px' });
      }
      for (var p = 0; p < model.n; p++) {
        if (p > 0) { var gp = buildGap(p); gapEls[p] = gp; strip.appendChild(gp); }
        var pg = el('div', { 'class': 'pf-mega-pg', 'data-pos': p, role: 'button', tabindex: '0', 'aria-label': pageLabel(p) }, buildThumb(p), el('span', { 'class': 'pf-mega-pg-n', text: pageNo(p) }), el('span', { 'class': 'pf-mega-pg-tag' }), el('span', { 'class': 'pf-mega-pg-drop' }, el('span', { 'class': 'pf-mega-pg-drop-t' }), el('span', { 'class': 'pf-mega-pg-drop-s' })));
        bindPage(pg, p);
        pageEls[p] = pg; strip.appendChild(pg);
      }
    }
    function bindPage(pg, at) {
      pg.addEventListener('click', function () { openBox(at); });
      pg.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBox(at); } });
    }
    function buildGap(p) {
      var g = el('div', { 'class': 'pf-mega-gap', 'data-pos': p, tabindex: '-1' },
        el('i', { 'class': 'pf-mega-gap-line' }), el('span', { 'class': 'pf-mega-gap-plus' }, icon('plus', 14)), el('span', { 'class': 'pf-mega-gap-cut' }, icon('scissors', 15)), el('span', { 'class': 'pf-mega-gap-pct' }), el('div', { 'class': 'pf-mega-pop', role: 'tooltip' }));
      g.addEventListener('pointerdown', function (e) { onDown(e, p); });
      g.addEventListener('keydown', function (e) { onKey(e, p); });
      g.addEventListener('focus', function () { cursor = p; refreshTab(); if (SP.hasCut(model, p)) { showPop(p); } });
      g.addEventListener('blur', function () { hidePop(p); });
      g.addEventListener('mouseenter', function () { if (SP.hasCut(model, p)) { showPop(p); } });
      g.addEventListener('mouseleave', function () { if (doc.activeElement !== g) { hidePop(p); } });
      return g;
    }

    /* ---- paint (cheap: toggles classes, never rebuilds pages) ---- */
    function reasonsText(meta) { return (meta && meta.reasons || []).map(function (r) { var v = L('sp_reason_' + r); return v === 'sp_reason_' + r ? SP.humanize(r) : v; }); }
    function confLabel(meta) { return meta ? (meta.manual ? L('sp_reason_manual') : (SP.isUncertain(model, meta) ? L('sp_conf_low') : L('sp_conf_high')) + ' ' + L('sp_conf_pct', { p: SP.confText(meta.confidence) })) : ''; }
    function refreshTab() {
      gapEls.forEach(function (g, p) { if (g) { g.tabIndex = SP.hasCut(model, p) || p === cursor ? 0 : -1; } });
    }
    function paint(animateCuts) {
      var groups = SP.groups(model), dropped = SP.dropped(model), gi = -1, docIdx = -1, docsList = SP.docs(model);
      var firstOfGroup = {}; groups.forEach(function (g, i) { firstOfGroup[g.from] = i; });
      var hueFor = {}; docsList.forEach(function (d, i) { for (var p = d.from; p <= d.to; p++) { hueFor[p] = i; } });
      pageEls.forEach(function (pg, p) {
        var di = hueFor[p], isDrop = !!dropped[p];
        pg.style.setProperty('--g', 'hsl(' + SP.groupHue(di == null ? 0 : di) + ' 78% 58%)'); pg.style.setProperty('--gd', 'hsl(' + SP.groupHue(di == null ? 0 : di) + ' 66% 40%)');
        pg.classList.toggle('is-blank', !!model.blank[p]); pg.classList.toggle('is-dropped', isDrop);
        var note = SP.pageNote(model, p); pg.classList.toggle('is-kept', !!note && note.state === 'kept');
        pg.setAttribute('aria-label', pageLabel(p)); if (note) { pg.title = L(note.why); } else { pg.removeAttribute('title'); }
        pg.querySelector('.pf-mega-pg-drop-t').textContent = note ? (note.state === 'kept' ? L('sp_kept') : L('sp_dropped')) : '';
        pg.querySelector('.pf-mega-pg-drop-s').textContent = note && note.state === 'left' ? L(note.short) : '';
        var start = docsList[di] && docsList[di].from === p;
        pg.classList.toggle('is-first', !!start);
        pg.querySelector('.pf-mega-pg-tag').textContent = start ? 'D' + (di + 1) : '';
        pg.dataset.doc = di == null ? '' : di;
      });
      gapEls.forEach(function (g, p) {
        if (!g) { return; }
        var meta = model.meta[p], cut = SP.hasCut(model, p), was = g.classList.contains('is-cut');
        g.style.setProperty('--g', pageEls[p - 1].style.getPropertyValue('--g'));
        g.classList.toggle('is-cut', cut); g.classList.toggle('is-unsure', cut && SP.isUncertain(model, meta)); g.classList.toggle('is-manual', cut && !!(meta && meta.manual));
        if (cut && !was && animateCuts) { g.classList.remove('is-new'); void g.offsetWidth; g.classList.add('is-new'); }
        var a = pageNo(p - 1), b = pageNo(p);
        if (cut) {
          var r = SP.moveRange(model, p);
          g.setAttribute('role', 'slider'); g.setAttribute('aria-orientation', 'horizontal'); g.setAttribute('aria-valuemin', r.min); g.setAttribute('aria-valuemax', r.max); g.setAttribute('aria-valuenow', p);
          g.setAttribute('aria-valuetext', L('sp_cut_value', { a: a, b: b, conf: confLabel(meta), reasons: reasonsText(meta).join(', ') + (reasonsText(meta).length ? '.' : '') }));
          g.removeAttribute('aria-label'); g.querySelector('.pf-mega-gap-pct').textContent = meta && !meta.manual ? SP.confText(meta.confidence) + '%' : '';
        } else {
          g.setAttribute('role', 'button'); ['aria-orientation', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].forEach(function (k) { g.removeAttribute(k); });
          g.setAttribute('aria-label', L('sp_cut_add', { a: a, b: b })); g.querySelector('.pf-mega-gap-pct').textContent = '';
        }
      });
      refreshTab(); markEol();
      paintDocs(docsList); paintNotes(); paintSummary(); if (popGap != null) { showPop(popGap); }
      if (lb) { lb.refresh(); }
    }
    /* plain words about a page: "Page 9, left out. This page is blank ... Press Enter to see it larger." */
    function pageLabel(p) {
      var note = SP.pageNote(model, p), a = L('sp_page', { n: pageNo(p) });
      if (note) { a += ', ' + (note.state === 'kept' ? L('sp_kept') : L('sp_dropped')) + '. ' + L(note.why); }
      return a + (src ? ' ' + L('sp_enlarge') : '');
    }
    /* the list of pages Paperflow wants to leave out, each with the reason and a button to keep it (or drop it again) */
    var notesSig = null;
    function paintNotes() {
      var list = SP.noted(model), sig = list.map(function (p) { return p + (model.blank[p] ? 'd' : 'k'); }).join();
      if (sig === notesSig) { return; }
      var had = notes.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-act') + doc.activeElement.closest('li').getAttribute('data-pos') : null;
      notesSig = sig; notes.textContent = ''; notes.hidden = !list.length; if (!list.length) { return; }
      var ul = el('ul', { 'class': 'pf-mega-notes-l' });
      list.forEach(function (p) {
        var note = SP.pageNote(model, p), kept = note.state === 'kept';
        var th = buildThumb(p, 'pf-mega-thumb pf-mega-note-th');
        var view = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-quiet', 'data-act': 'view', 'aria-label': L('sp_view_page') + ': ' + L('sp_page', { n: pageNo(p) }), onclick: function () { openBox(p); } }, icon('eye', 15), el('span', { text: L('sp_view_page') }));
        var tog = el('button', { type: 'button', 'class': 'pf-mega-btn' + (kept ? '' : ' pf-mega-btn-primary'), 'data-act': 'toggle', 'aria-label': L(kept ? 'sp_drop_page' : 'sp_keep_page') + ': ' + L('sp_page', { n: pageNo(p) }), onclick: function () { toggleKeep(p); } }, el('span', { text: L(kept ? 'sp_drop_page' : 'sp_keep_page') }));
        ul.appendChild(el('li', { 'class': 'pf-mega-note' + (kept ? ' is-kept' : ''), 'data-pos': p }, th,
          el('div', { 'class': 'pf-mega-note-t' }, el('b', { text: L('sp_page', { n: pageNo(p) }) + ' · ' + (kept ? L('sp_kept') : L('sp_dropped')) }), el('span', { text: L(note.why) })),
          el('div', { 'class': 'pf-mega-note-b' }, view, tog)));
      });
      notes.appendChild(el('h4', { text: L('sp_notes_title') })); notes.appendChild(ul);
      if (had) { var a = had.slice(0, had.search(/\d/)), q = notes.querySelector('li[data-pos="' + had.slice(a.length) + '"] [data-act="' + a + '"]'); if (q) { q.focus(); } }
    }
    function toggleKeep(p) {
      var nx = SP.toggleKeep(model, p); if (!nx) { return; }
      commit(nx, L(SP.isKept(nx, p) ? 'sp_kept_say' : 'sp_dropped_say', { n: pageNo(p) }), null, false);
    }
    function markEol() {
      gapEls.forEach(function (g, p) { if (g && pageEls[p]) { g.classList.toggle('is-eol', pageEls[p].offsetTop > g.offsetTop + 4); } });
    }
    function paintSummary() {
      var s = SP.summary(model), key = s.documents === 1 ? (s.uncertain ? 'sp_summary_1u' : 'sp_summary_1') : (s.uncertain === 1 ? 'sp_summary_u' : (s.uncertain ? 'sp_summary' : 'sp_summary_ok'));
      sumMain.textContent = L(key, { docs: s.documents, unsure: s.uncertain });
      sumMain.classList.toggle('has-unsure', s.uncertain > 0);
      sumSub.textContent = s.dropped ? (s.dropped === 1 ? L('sp_dropped_1') : L('sp_dropped_n', { n: s.dropped })) : (L('sp_page_n', { n: s.pages }).replace(/^1 pages$/, L('sp_page_1')));
      confirmBtn.querySelector('.pf-mega-confirm-t').textContent = s.documents === 0 ? L('sp_confirm_none') : (s.documents === 1 ? L('sp_confirm_1') : L('sp_confirm', { n: s.documents }));
      confirmBtn.disabled = s.documents === 0;
      undoBtn.disabled = !history.length; resetBtn.disabled = !detected || sameModel(model, detected);
    }
    function sameModel(a, b) { return a.cuts.join() === b.cuts.join(); }
    function paintDocs(list) {
      docsBox.textContent = '';
      list.forEach(function (d, i) {
        var meta = d.meta, unsure = i > 0 && SP.isUncertain(model, meta) || (i === 0 && d.start > 0 && SP.isUncertain(model, meta));
        var fan = el('div', { 'class': 'pf-mega-fan', 'aria-hidden': 'true' });
        var show = [d.from]; if (d.n > 1) { show.push(d.from + 1); } if (d.n > 2) { show.push(d.from + 2); }
        show.slice().reverse().forEach(function (p, k, arr) { var depth = arr.length - 1 - k; var t = buildThumb(p, 'pf-mega-thumb pf-mega-fan-p'); t.style.setProperty('--k', depth); t.style.setProperty('--of', arr.length); fan.appendChild(t); });
        if (d.n > 3) { fan.appendChild(el('span', { 'class': 'pf-mega-fan-more', text: '+' + (d.n - 3) })); }
        var chips = el('div', { 'class': 'pf-mega-chips' });
        if (i > 0 || d.start > 0) {
          var rs = meta && meta.manual ? [L('sp_manual_cut')] : reasonsText(meta).filter(function (x, k, a) { return a.indexOf(x) === k; });
          rs.forEach(function (r) { chips.appendChild(el('span', { 'class': 'pf-mega-rchip', text: r })); });
        }
        var range = d.n === 1 ? L('sp_pages_one', { a: pageNo(d.from) }) : L('sp_pages_range', { a: pageNo(d.from), b: pageNo(d.to) });
        var conf = (i > 0 || d.start > 0) && meta ? el('span', { 'class': 'pf-mega-conf pf-mega-conf-' + (unsure ? 'low' : 'high') }, icon(unsure ? 'alert' : 'check', 12), el('span', { text: confLabel(meta) })) : null;
        var card = el('article', { 'class': 'pf-mega-sp-card' + (unsure ? ' is-unsure' : ''), style: { '--g': 'hsl(' + SP.groupHue(i) + ' 78% 58%)', '--i': i }, tabindex: '0', 'aria-label': L('sp_doc', { n: i + 1 }) + ', ' + range },
          fan, el('div', { 'class': 'pf-mega-sp-card-t' }, el('b', { text: L('sp_doc', { n: i + 1 }) }), el('span', { text: range + ' · ' + (d.n === 1 ? L('sp_page_1') : L('sp_page_n', { n: d.n })) }), conf, chips.childNodes.length ? el('div', { 'class': 'pf-mega-sp-why' }, el('small', { text: L('sp_starts_because') }), chips) : null));
        var hl = function (on) { pageEls.forEach(function (pg) { pg.classList.toggle('is-hl', on && pg.dataset.doc === String(i)); }); strip.classList.toggle('has-hl', on); };
        card.addEventListener('mouseenter', function () { hl(true); }); card.addEventListener('mouseleave', function () { hl(false); }); card.addEventListener('focus', function () { hl(true); }); card.addEventListener('blur', function () { hl(false); });
        docsBox.appendChild(card);
      });
    }

    /* ---- popover (confidence + reason chips) ---- */
    function showPop(p) {
      popGap = p; var g = gapEls[p]; if (!g || !SP.hasCut(model, p)) { return; }
      var meta = model.meta[p], pop = g.querySelector('.pf-mega-pop'); pop.textContent = '';
      pop.appendChild(el('div', { 'class': 'pf-mega-pop-h' }, icon('scissors', 13), el('b', { text: L('sp_page', { n: pageNo(p - 1) }) + ' | ' + L('sp_page', { n: pageNo(p) }) })));
      pop.appendChild(el('div', { 'class': 'pf-mega-pop-c', text: confLabel(meta) }));
      var rs = meta && meta.manual ? [L('sp_manual_cut')] : reasonsText(meta); if (rs.length) { var ch = el('div', { 'class': 'pf-mega-chips' }); rs.forEach(function (r) { ch.appendChild(el('span', { 'class': 'pf-mega-rchip', text: r })); }); pop.appendChild(ch); }
      pop.appendChild(el('small', { text: L('sp_cut_hint') }));
      g.classList.add('show-pop');
      var shift = 0, r = pop.getBoundingClientRect(), hr = host.getBoundingClientRect(); pop.style.setProperty('--shift', '0px');
      r = pop.getBoundingClientRect();
      if (r.left < hr.left + 4) { shift = hr.left + 4 - r.left; } else if (r.right > hr.right - 4) { shift = hr.right - 4 - r.right; }
      pop.style.setProperty('--shift', shift + 'px');
    }
    function hidePop(p) { var g = gapEls[p]; if (g) { g.classList.remove('show-pop'); } if (popGap === p) { popGap = null; } }

    /* ---- edits ---- */
    function commit(next, msg, focusPos, animate) {
      if (!next) { return false; }
      history.push(model); if (history.length > 80) { history.shift(); }
      model = next; paint(animate !== false);
      if (focusPos != null && gapEls[focusPos]) { cursor = focusPos; refreshTab(); gapEls[focusPos].focus({ preventScroll: false }); }
      if (msg) { say(msg); }
      if (opts.onChange) { opts.onChange(SP.parts(model)); }
      return true;
    }
    function addAt(p) {
      var nx = SP.addCut(model, p); if (!nx) { return; }
      commit(nx, L('sp_added', { a: pageNo(p - 1), b: pageNo(p), docs: SP.summary(nx).documents }), p);
    }
    function removeAt(p) {
      var nx = SP.removeCut(model, p); if (!nx) { return; }
      commit(nx, L('sp_removed', { docs: SP.summary(nx).documents }), null); cursor = p; refreshTab();
      if (gapEls[p]) { gapEls[p].focus(); }
    }
    function moveTo(p, to, silent) {
      var t = SP.clampMove(model, p, to);
      if (t === p) { if (!silent) { say(L('sp_blocked')); } return p; }
      var nx = SP.moveCut(model, p, t); if (!nx) { return p; }
      history.push(model); model = nx; paint(false);
      if (!silent) { say(L('sp_moved', { a: pageNo(t - 1), b: pageNo(t) })); }
      return t;
    }
    function undo() { if (!history.length) { return; } model = history.pop(); paint(false); cursor = Math.min(Math.max(1, cursor), Math.max(1, model.n - 1)); refreshTab(); say(L('sp_undo')); if (opts.onChange) { opts.onChange(SP.parts(model)); } }
    function reset() { if (!detected) { return; } commit(SP.build(data, model.threshold), null, null, true); if (history.length) { /* keep for undo */ } }

    /* ---- keyboard ---- */
    function onKey(e, p) {
      var cut = SP.hasCut(model, p), k = e.key;
      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); undo(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        var d = k === 'ArrowLeft' ? -1 : 1;
        if (cut) { var t = moveTo(p, p + d); if (t !== p) { cursor = t; refreshTab(); gapEls[t].focus(); } }
        else { var q = p + d; if (q >= 1 && q <= model.n - 1) { cursor = q; refreshTab(); gapEls[q].focus(); } }
        e.preventDefault();
      } else if (k === 'Home' || k === 'End') { var tg = k === 'Home' ? 1 : model.n - 1; if (gapEls[tg]) { cursor = tg; refreshTab(); gapEls[tg].focus(); } e.preventDefault(); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (cut) { showPop(p); } else { addAt(p); } }
      else if (k === 'Delete' || k === 'Backspace') { if (cut) { e.preventDefault(); removeAt(p); } }
      else if (k === 'Escape') { if (drag) { cancelDrag(); e.preventDefault(); } }
    }

    /* ---- pointer: click to add / remove, drag a cut to move it ---- */
    function gapCenters() {
      var out = []; gapEls.forEach(function (g, p) { if (g) { var r = g.getBoundingClientRect(); out.push({ pos: p, x: r.left + r.width / 2, y: r.top + r.height / 2 }); } }); return out;
    }
    function onDown(e, p) {
      if (e.button != null && e.button !== 0) { return; }
      var cut = SP.hasCut(model, p);
      drag = { p: p, cut: cut, x: e.clientX, y: e.clientY, moved: false, cur: p, id: e.pointerId, centers: cut ? gapCenters() : null };
      if (cut) { try { gapEls[p].setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ } }
      var mv = function (ev) { onMove(ev); }, up = function (ev) { doc.removeEventListener('pointermove', mv); doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', up); onUp(ev, ev.type === 'pointercancel'); };
      doc.addEventListener('pointermove', mv); doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', up);
    }
    function onMove(e) {
      if (!drag || !drag.cut) { return; }
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) { return; }
      if (!drag.moved) { drag.moved = true; strip.classList.add('is-dragging'); drag.snap = model; }
      var target = SP.nearestGap(drag.centers, e.clientX, e.clientY);
      if (target == null) { return; }
      var t = SP.clampMove(model, drag.cur, target);
      if (t !== drag.cur) {
        var nx = SP.moveCut(model, drag.cur, t);
        if (nx) { model = nx; var old = drag.cur; drag.cur = t; paint(false); gapEls[t].classList.add('is-drag'); if (gapEls[old]) { gapEls[old].classList.remove('is-drag'); } }
      } else if (gapEls[drag.cur]) { gapEls[drag.cur].classList.add('is-drag'); }
    }
    function cancelDrag() {
      if (!drag) { return; }
      if (drag.moved && drag.snap) { model = drag.snap; }
      strip.classList.remove('is-dragging'); gapEls.forEach(function (g) { if (g) { g.classList.remove('is-drag'); } }); drag = null; paint(false);
    }
    function onUp(e, cancelled) {
      var d = drag; if (!d) { return; }
      drag = null; strip.classList.remove('is-dragging'); gapEls.forEach(function (g) { if (g) { g.classList.remove('is-drag'); } });
      if (cancelled) { if (d.moved && d.snap) { model = d.snap; paint(false); } return; }
      if (d.moved) {
        if (d.snap) { history.push(d.snap); } paint(false);
        if (gapEls[d.cur]) { cursor = d.cur; refreshTab(); gapEls[d.cur].focus({ preventScroll: true }); }
        say(L('sp_moved', { a: pageNo(d.cur - 1), b: pageNo(d.cur) })); if (opts.onChange) { opts.onChange(SP.parts(model)); }
      } else if (d.cut) { removeAt(d.p); }
      else { addAt(d.p); }
    }

    /* ---- enlarged page: a dialog with the page big, previous / next, the reason when the page is left out and the keep button. Esc closes, Tab stays inside, focus goes back to the page ---- */
    function openBox(pos) {
      if (lb || destroyed || !model) { return; }
      var cur = pos, token = 0, big = {}, opener = doc.activeElement;
      var img = el('img', { 'class': 'pf-mega-lb-img', alt: '', hidden: true }), status = el('p', { 'class': 'pf-mega-lb-status', role: 'status' });
      var title = el('b', { 'class': 'pf-mega-lb-t', id: 'pf-lb-t-' + Math.floor(Math.random() * 1e6) });
      var why = el('p', { 'class': 'pf-mega-lb-why' });
      var tog = el('button', { type: 'button', 'class': 'pf-mega-btn pf-mega-btn-primary', onclick: function () { toggleKeep(cur); } });
      var prev = el('button', { type: 'button', 'class': 'pf-mega-iconbtn pf-mega-lb-nav', 'aria-label': L('sp_lb_prev'), onclick: function () { go(-1); } }, icon('left', 22));
      var next = el('button', { type: 'button', 'class': 'pf-mega-iconbtn pf-mega-lb-nav', 'aria-label': L('sp_lb_next'), onclick: function () { go(1); } }, icon('right', 22));
      var closeB = el('button', { type: 'button', 'class': 'pf-mega-iconbtn', 'aria-label': L('sp_lb_close'), onclick: function () { close(); } }, icon('close', 20));
      var dlg = el('div', { 'class': 'pf-mega-lb-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title.id, tabindex: '-1' },
        el('div', { 'class': 'pf-mega-lb-head' }, title, closeB),
        el('div', { 'class': 'pf-mega-lb-stage' }, prev, el('div', { 'class': 'pf-mega-lb-pic' }, img, status), next),
        el('div', { 'class': 'pf-mega-lb-foot' }, why, tog));
      var ov = el('div', { 'class': 'pf-mega pf-mega-lb' }, dlg);
      if (opts.theme) { ov.setAttribute('data-theme', opts.theme); }
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) { close(); } });
      ov.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        else if (e.key === 'Tab') {
          var f = [].filter.call(dlg.querySelectorAll('button'), function (b) { return !b.disabled && !b.hidden; });
          if (!f.length) { return; }
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && (doc.activeElement === first || doc.activeElement === dlg)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });
      function go(d) { var q = SP.lbStep(model.n, cur, d); if (q != null) { show(q); } }
      function show(p) {
        cur = p; var id = model.ids[p], my = ++token;
        refresh();
        if (!src) { img.hidden = true; status.hidden = false; status.textContent = L('sp_lb_none'); return; }
        if (big[id]) { img.src = big[id]; img.hidden = false; status.hidden = true; return; }
        img.hidden = true; status.hidden = false; status.textContent = L('sp_lb_loading');
        var w = Math.min(1100, Math.max(640, Math.round(Math.min(root.innerWidth || 900, 900) * Math.min(2, root.devicePixelRatio || 1))));
        src.render(id, w, 0.85).then(function (u) {
          var keys = Object.keys(big); if (keys.length > 5) { delete big[keys[0]]; }
          big[id] = u; if (my !== token || destroyed || !lb) { return; }
          img.src = u; img.hidden = false; status.hidden = true;
        }, function () { if (my === token && lb) { img.hidden = true; status.hidden = false; status.textContent = L('sp_lb_none'); } });
      }
      function refresh() {
        var note = SP.pageNote(model, cur), kept = !!note && note.state === 'kept';
        title.textContent = L('sp_page_of', { n: pageNo(cur), total: model.n });
        why.textContent = note ? L(note.why) : ''; why.hidden = !note; tog.hidden = !note;
        if (note) { tog.className = 'pf-mega-btn' + (kept ? '' : ' pf-mega-btn-primary'); tog.textContent = L(kept ? 'sp_drop_page' : 'sp_keep_page'); }
        prev.disabled = SP.lbStep(model.n, cur, -1) == null; next.disabled = SP.lbStep(model.n, cur, 1) == null;
      }
      function close() {
        if (!lb) { return; }
        lb = null; token++; if (ov.parentNode) { ov.parentNode.removeChild(ov); }
        var back = pageEls[cur] || (opener && opener.isConnected ? opener : null);
        if (back) { back.focus({ preventScroll: false }); }
      }
      lb = { close: close, refresh: refresh, el: ov };
      doc.body.appendChild(ov); show(pos); closeB.focus();
    }

    /* ---- fan-out intro ---- */
    function intro() {
      if (reduced() || !pageEls.length || !pageEls[0].animate) { return; }
      var sr = strip.getBoundingClientRect(), cx = sr.left + sr.width / 2, cy = sr.top + Math.min(sr.height / 2, 70);
      pageEls.forEach(function (pg, i) {
        var r = pg.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2), rot = ((i * 37) % 17) - 8;
        pg.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg) scale(.94)', opacity: i < 6 ? 1 : 0 }, { transform: 'translate(' + dx * 0.35 + 'px,' + dy * 0.35 + 'px) rotate(' + rot * 0.3 + 'deg)', opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }],
          { duration: 820, delay: 90 + i * 38, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });
      });
      var base = 90 + pageEls.length * 38 + 500, n = 0;
      gapEls.forEach(function (g) { if (g && g.classList.contains('is-cut')) { g.style.setProperty('--cd', (base + n * 150) + 'ms'); g.classList.add('is-new'); n++; } });
    }

    function set(d) {
      if (destroyed) { return; }
      data = d || {}; model = SP.build(data, opts.threshold); detected = model; history = []; cursor = Math.min(1, Math.max(0, model.n - 1)) || 1;
      build(); paint(false); intro();
      if (opts.onChange) { opts.onChange(SP.parts(model)); }
    }
    if (root.addEventListener) { root.addEventListener('resize', function () { if (model) { markEol(); } }); }
    root_.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.defaultPrevented) { e.preventDefault(); undo(); }
      // the review screen around the widget has single-key shortcuts (arrows = skip, Enter = accept, s, x, a, e): they must not fire while the user works on the pages
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && ['ArrowLeft', 'ArrowRight', 'Enter', 'a', 's', 'x', 'e'].indexOf(e.key) >= 0) { e.stopPropagation(); }
    });
    if (opts.data) { set(opts.data); }
    return {
      set: set, el: root_,
      getParts: function () { return model ? SP.parts(model) : []; },
      destroy: function () { destroyed = true; timers.forEach(clearTimeout); if (lb) { lb.close(); } if (io) { io.disconnect(); io = null; } if (src && src.destroy) { src.destroy(); } if (root_.parentNode) { root_.parentNode.removeChild(root_); } }
    };
  };

  /* merged into the app's string table like the other catalogues (the review screen, the activity list and the Scanning settings use these keys through PF.t) */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(SP.STRINGS).forEach(function (l) { if (S[l]) { Object.assign(S[l], SP.STRINGS[l]); } }); }

  if (typeof module !== 'undefined' && module.exports) { module.exports = SP; } else { root.PFSplit = SP; }
})(typeof window !== 'undefined' ? window : globalThis);
