/* Paperflow - Autopilot: rule actions "add to case" and "add task", the Autopilot switch in Settings and the "Run autopilot" button in Review.
 * The decisions are made on the server (lib/Domain/Autopilot.php); every run is one undoable entry in the history.
 * Browser: PF.autopilot. Node: require() gives the strings and the pure helpers (tests/frontend/autopilot.test.js). */
(function (root) {
  'use strict';
  var AP = {};

  AP.STRINGS = {
    en: {
      set_autopilot: 'Autopilot', set_autopilot_help: 'Files every readable document of a known type on its own, even below the confidence threshold. Rules that add to a case or create a task run too. Every run can be undone with one click.',
      ra_case: 'add to case {v}', ra_task: 'add task {v}',
      ap_run: 'Run autopilot', ap_running: 'Working…', ap_none: 'Nothing to do: no rule applies and nothing is clear enough to file',
      ap_done: '{n} documents handled: {f} filed, {c} added to cases, {t} tasks', ap_skipped: '{n} skipped', ap_undo: 'Undo', ap_error: 'The autopilot could not run',
      ap_task_label: 'Task, e.g. Pay the invoice', ap_task_due: 'Due date (optional)', ap_case_pick: 'Choose a case…', ap_case_none: 'No case yet: create one in Archive > Cases', ap_task_hint: 'A task needs a case: add “add to case” as well'
    },
    de: {
      set_autopilot: 'Autopilot', set_autopilot_help: 'Legt jedes lesbare Dokument bekannter Art von allein ab, auch unterhalb der Sicherheitsschwelle. Regeln, die zu einem Vorgang hinzufügen oder eine Aufgabe anlegen, laufen mit. Jeder Lauf lässt sich mit einem Klick rückgängig machen.',
      ra_case: 'zum Vorgang {v} hinzufügen', ra_task: 'Aufgabe {v} anlegen',
      ap_run: 'Autopilot starten', ap_running: 'Arbeitet…', ap_none: 'Nichts zu tun: keine Regel trifft zu und nichts ist sicher genug zum Ablegen',
      ap_done: '{n} Dokumente bearbeitet: {f} abgelegt, {c} zu Vorgängen, {t} Aufgaben', ap_skipped: '{n} übersprungen', ap_undo: 'Rückgängig', ap_error: 'Der Autopilot konnte nicht laufen',
      ap_task_label: 'Aufgabe, z. B. Rechnung bezahlen', ap_task_due: 'Fällig am (optional)', ap_case_pick: 'Vorgang wählen…', ap_case_none: 'Noch kein Vorgang: lege einen unter Archiv > Vorgänge an', ap_task_hint: 'Eine Aufgabe braucht einen Vorgang: füge auch „zum Vorgang hinzufügen“ hinzu'
    },
    it: {
      set_autopilot: 'Pilota automatico', set_autopilot_help: 'Archivia da solo ogni documento leggibile di tipo noto, anche sotto la soglia di sicurezza. Le regole che aggiungono a una pratica o creano un compito girano comunque. Ogni esecuzione si annulla con un clic.',
      ra_case: 'aggiungi alla pratica {v}', ra_task: 'crea compito {v}',
      ap_run: 'Avvia il pilota automatico', ap_running: 'In corso…', ap_none: 'Niente da fare: nessuna regola si applica e nulla è abbastanza chiaro da archiviare',
      ap_done: '{n} documenti gestiti: {f} archiviati, {c} aggiunti a pratiche, {t} compiti', ap_skipped: '{n} saltati', ap_undo: 'Annulla', ap_error: 'Impossibile eseguire il pilota automatico',
      ap_task_label: 'Compito, es. Pagare la fattura', ap_task_due: 'Scadenza (facoltativa)', ap_case_pick: 'Scegli una pratica…', ap_case_none: 'Nessuna pratica: creane una in Archivio > Pratiche', ap_task_hint: 'Un compito richiede una pratica: aggiungi anche “aggiungi alla pratica”'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  /* "Pay | 2026-12-31" <-> {label, due}: the rule stores one string, the editor shows two fields */
  AP.parseTask = function (value) {
    var p = String(value || '').split('|');
    var due = (p[1] || '').trim();
    return { label: (p[0] || '').trim(), due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '' };
  };
  AP.joinTask = function (label, due) {
    label = String(label || '').trim(); due = String(due || '').trim();
    return label === '' ? '' : label + (/^\d{4}-\d{2}-\d{2}$/.test(due) ? '|' + due : '');
  };
  /* does this rule's action list hold a task without a case? */
  AP.taskWithoutCase = function (actions) {
    var has = function (k) { return (actions || []).some(function (a) { return a.action === k && String(a.value || '').trim() !== ''; }); };
    return has('task') && !has('case');
  };
  /* result of POST /api/autopilot -> {kind:'none'|'done', params} */
  AP.outcome = function (r) {
    r = r || {};
    if (!r.processed) { return { kind: 'none', params: {} }; }
    return { kind: 'done', params: { n: r.processed, f: r.filed || 0, c: r.cases || 0, t: r.tasks || 0 }, skipped: r.skipped || 0, logId: r.logId || null };
  };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(AP.STRINGS).forEach(function (l) { Object.assign(S[l], AP.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ browser glue */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = AP; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  var casesCache = null;
  function loadCases() {
    if (casesCache) { return Promise.resolve(casesCache); }
    return PF.api('GET', '/api/cases').then(function (r) { casesCache = (r && r.cases) || []; return casesCache; }).catch(function () { return []; });
  }

  /* value input for the action "add to case": a select of the user's cases */
  AP.caseSelect = function (obj, onChange) {
    var s = h('select', { class: 'pf-input', 'aria-label': t('ra_case', { v: '' }) }, h('option', { value: '', text: t('ap_case_pick') }));
    loadCases().then(function (cases) {
      if (!cases.length) { s.innerHTML = ''; s.appendChild(h('option', { value: '', text: t('ap_case_none') })); return; }
      cases.forEach(function (c) { s.appendChild(h('option', { value: String(c.id), selected: String(obj.value) === String(c.id), text: c.title })); });
    });
    s.addEventListener('change', function () { obj.value = s.value; if (onChange) { onChange(); } });
    return s;
  };

  /* value input for the action "add task": label + optional due date */
  AP.taskInput = function (obj, onChange) {
    var cur = AP.parseTask(obj.value);
    var label = h('input', { type: 'text', class: 'pf-input', value: cur.label, maxlength: 120, placeholder: t('ap_task_label'), 'aria-label': t('ap_task_label') });
    var due = h('input', { type: 'date', class: 'pf-input', value: cur.due, 'aria-label': t('ap_task_due'), title: t('ap_task_due') });
    var sync = function () { obj.value = AP.joinTask(label.value, due.value); if (onChange) { onChange(); } };
    label.addEventListener('input', sync); due.addEventListener('input', sync); sync();
    return h('div', { class: 'pf-ap-task' }, label, due);
  };

  /* the button in Review: runs the autopilot (level "full": rules and filing), then offers one undo for the whole run */
  AP.runButton = function (opts) {
    var label = h('span', { text: t('ap_run') });
    var btn = h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-ap-run', onclick: function () {
      btn.disabled = true; label.textContent = t('ap_running');
      PF.api('POST', '/api/autopilot', { full: true }).then(function (r) {
        btn.disabled = false; label.textContent = t('ap_run');
        var o = AP.outcome(r);
        if (o.kind === 'none') { PF.toast(t('ap_none')); return; }
        var msg = t('ap_done', o.params) + (o.skipped ? ' · ' + t('ap_skipped', { n: o.skipped }) : '');
        PF.toast(msg, o.logId ? t('ap_undo') : null, o.logId ? function () { opts.undo(o.logId); } : null);
        opts.after && opts.after(o);
      }).catch(function () { btn.disabled = false; label.textContent = t('ap_run'); PF.toast(t('ap_error'), null, null, 'error'); });
    } }, PF.icon('sparkle', 16), label);
    return btn;
  };

  PF.autopilot = AP;
  if (typeof module !== 'undefined' && module.exports) { module.exports = AP; }
})(typeof window !== 'undefined' ? window : globalThis);
