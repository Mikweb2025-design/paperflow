/* Paperflow - Factory reset (issue #26): a card at the bottom of Settings > General. A strong warning with the real numbers,
 * two choices that both default to "keep" (settings, files) and a word to type. The server does the work (lib/Service/Resets.php).
 * Browser: PF.reset. Node: require() gives the strings and the pure helpers (tests/frontend/reset.test.js). */
(function (root) {
  'use strict';
  var RS = {};
  RS.WORD = 'RESET';

  RS.STRINGS = {
    en: {
      rs_title: 'Start over', rs_help: 'Forgets everything Paperflow has learned about your documents and starts from scratch. Your settings and your files can stay.',
      rs_open: 'Reset Paperflow…', rs_cancel: 'Cancel', rs_go: 'Reset now', rs_working: 'Resetting…',
      rs_warn_title: 'This cannot be undone.', rs_warn_forget: 'Paperflow forgets:',
      rs_n_docs: 'Documents: {n} (records, recognised text, history, learned tags)', rs_n_cases: 'Cases with checklists and tasks: {n}', rs_n_events: 'Calendar entries it created: {n}',
      rs_n_links: 'Open “send to accountant” links: {n} (they are closed)', rs_n_learned: 'learned senders, reports, savings, cancellations and the other results',
      rs_n_rules: 'Rules: {n}', rs_n_mail: 'Mail accounts: {n} (with their passwords)',
      rs_keep_settings: 'Keep my settings', rs_keep_settings_help: 'Preferences, rules, custom document types, saved views, notes and the mail accounts stay. Mail accounts keep their read position, so old mails are not imported again.',
      rs_keep_files: 'Keep my files in Nextcloud', rs_keep_files_help: 'The documents stay where they are. Paperflow just no longer knows about them.',
      rs_files_gone: 'Files moved to the Nextcloud trash: {n}. You can still restore them from there.',
      rs_nothing: 'There is nothing to reset yet.', rs_type: 'Type {word} to confirm', rs_type_label: 'Confirmation word',
      rs_done: 'Paperflow was reset. Documents forgotten: {d}.', rs_done_files: ' Files in the trash: {f}.', rs_done_failed: ' Files that could not be removed: {x}.',
      rs_error: 'The reset did not work. Nothing was lost that was not already removed; see the Nextcloud log.', rs_load_error: 'Could not load what would be reset.',
    },
    de: {
      rs_title: 'Neu anfangen', rs_help: 'Vergisst alles, was Paperflow über deine Dokumente gelernt hat, und beginnt von vorn. Deine Einstellungen und deine Dateien können bleiben.',
      rs_open: 'Paperflow zurücksetzen…', rs_cancel: 'Abbrechen', rs_go: 'Jetzt zurücksetzen', rs_working: 'Setze zurück…',
      rs_warn_title: 'Das lässt sich nicht rückgängig machen.', rs_warn_forget: 'Paperflow vergisst:',
      rs_n_docs: 'Dokumente: {n} (Einträge, erkannter Text, Verlauf, gelernte Schlagwörter)', rs_n_cases: 'Vorgänge mit Checklisten und Aufgaben: {n}', rs_n_events: 'Kalendereinträge, die es angelegt hat: {n}',
      rs_n_links: 'Offene „An Steuerberater senden“-Links: {n} (sie werden geschlossen)', rs_n_learned: 'gelernte Absender, Berichte, Sparfunde, Kündigungen und die übrigen Ergebnisse',
      rs_n_rules: 'Regeln: {n}', rs_n_mail: 'Mail-Konten: {n} (mit ihren Passwörtern)',
      rs_keep_settings: 'Meine Einstellungen behalten', rs_keep_settings_help: 'Einstellungen, Regeln, eigene Dokumentarten, gespeicherte Ansichten, Notizen und die Mail-Konten bleiben. Mail-Konten behalten ihre Leseposition, alte Mails werden also nicht erneut importiert.',
      rs_keep_files: 'Meine Dateien in Nextcloud behalten', rs_keep_files_help: 'Die Dokumente bleiben, wo sie sind. Paperflow kennt sie nur nicht mehr.',
      rs_files_gone: 'Dateien, die in den Nextcloud-Papierkorb verschoben werden: {n}. Dort kannst du sie wiederherstellen.',
      rs_nothing: 'Es gibt noch nichts zurückzusetzen.', rs_type: 'Zur Bestätigung {word} eintippen', rs_type_label: 'Bestätigungswort',
      rs_done: 'Paperflow wurde zurückgesetzt. Vergessene Dokumente: {d}.', rs_done_files: ' Dateien im Papierkorb: {f}.', rs_done_failed: ' Dateien, die nicht entfernt werden konnten: {x}.',
      rs_error: 'Das Zurücksetzen hat nicht funktioniert. Es ging nichts verloren, was nicht schon entfernt war; siehe Nextcloud-Log.', rs_load_error: 'Konnte nicht laden, was zurückgesetzt würde.',
    },
    it: {
      rs_title: 'Ricomincia da capo', rs_help: 'Dimentica tutto ciò che Paperflow ha imparato sui tuoi documenti e riparte da zero. Impostazioni e file possono restare.',
      rs_open: 'Reimposta Paperflow…', rs_cancel: 'Annulla', rs_go: 'Reimposta ora', rs_working: 'Reimposto…',
      rs_warn_title: 'Non si può annullare.', rs_warn_forget: 'Paperflow dimentica:',
      rs_n_docs: 'Documenti: {n} (schede, testo riconosciuto, cronologia, tag imparati)', rs_n_cases: 'Pratiche con checklist e compiti: {n}', rs_n_events: 'Voci di calendario create da lui: {n}',
      rs_n_links: 'Link aperti “invia al commercialista”: {n} (vengono chiusi)', rs_n_learned: 'mittenti imparati, rapporti, risparmi, disdette e gli altri risultati',
      rs_n_rules: 'Regole: {n}', rs_n_mail: 'Account di posta: {n} (con le password)',
      rs_keep_settings: 'Tieni le mie impostazioni', rs_keep_settings_help: 'Preferenze, regole, tipi di documento personalizzati, viste salvate, note e account di posta restano. Gli account di posta mantengono la posizione di lettura, così le vecchie mail non vengono importate di nuovo.',
      rs_keep_files: 'Tieni i miei file in Nextcloud', rs_keep_files_help: 'I documenti restano dove sono. Paperflow semplicemente non li conosce più.',
      rs_files_gone: 'File spostati nel cestino di Nextcloud: {n}. Da lì puoi ancora ripristinarli.',
      rs_nothing: 'Non c’è ancora nulla da reimpostare.', rs_type: 'Scrivi {word} per confermare', rs_type_label: 'Parola di conferma',
      rs_done: 'Paperflow è stato reimpostato. Documenti dimenticati: {d}.', rs_done_files: ' File nel cestino: {f}.', rs_done_failed: ' File che non si sono potuti rimuovere: {x}.',
      rs_error: 'La reimpostazione non è riuscita. Non si è perso nulla che non fosse già stato rimosso; vedi il log di Nextcloud.', rs_load_error: 'Impossibile caricare cosa verrebbe reimpostato.',
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  /* may the red button be pressed? the word is checked here for comfort and again on the server */
  RS.canConfirm = function (text) { return String(text == null ? '' : text).trim().toUpperCase() === RS.WORD; };

  /* the lines of the warning: only what exists, with its count */
  RS.lines = function (p) {
    p = p || {};
    var out = [];
    var add = function (key, n) { if (n > 0) { out.push({ key: key, n: n }); } };
    add('rs_n_docs', p.docs | 0); add('rs_n_cases', p.cases | 0); add('rs_n_events', p.events | 0); add('rs_n_links', p.links | 0);
    if ((p.docs | 0) > 0 || (p.cases | 0) > 0) { out.push({ key: 'rs_n_learned', n: 0 }); }
    return out;
  };
  /* what the second choice adds to the warning */
  RS.settingsLines = function (p, keepSettings) {
    p = p || {};
    var out = [];
    if (!keepSettings) { if ((p.rules | 0) > 0) { out.push({ key: 'rs_n_rules', n: p.rules | 0 }); } if ((p.mailAccounts | 0) > 0) { out.push({ key: 'rs_n_mail', n: p.mailAccounts | 0 }); } }
    return out;
  };
  /* the request body of POST /api/reset */
  RS.payload = function (keepSettings, keepFiles, word) { return { keepSettings: keepSettings !== false, keepFiles: keepFiles !== false, confirm: String(word || '').trim() }; };
  /* the toast after the reset */
  RS.outcome = function (r) {
    r = r || {}; var f = r.files || {};
    return { docs: r.docs | 0, trashed: f.trashed | 0, failed: f.failed | 0 };
  };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(RS.STRINGS).forEach(function (l) { Object.assign(S[l], RS.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ browser glue */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = RS; } return; }
  var h = PF.h, t = PF.t;

  /* the card for the bottom of Settings > General */
  RS.card = function () {
    var panel = h('div', { class: 'pf-rs-panel', hidden: 'hidden' });
    var open = h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-rs-open' }, PF.icon('trash', 16), h('span', { text: t('rs_open') }));
    var card = h('section', { class: 'pf-card pf-rs' }, h('h3', { text: t('rs_title') }), h('p', { class: 'pf-muted', text: t('rs_help') }), open, panel);
    var busy = false;

    function build(p) {
      panel.textContent = '';
      var keepSettings = true, keepFiles = true;
      var info = RS.lines(p);
      if (p.empty) { panel.appendChild(h('p', { class: 'pf-muted', text: t('rs_nothing') })); panel.hidden = false; return; }
      var list = h('ul', { class: 'pf-rs-list' });
      var warn = h('div', { class: 'pf-rs-warn', role: 'alert' }, h('b', { text: t('rs_warn_title') }), h('p', { text: t('rs_warn_forget') }), list);
      var fileNote = h('p', { class: 'pf-rs-filenote', hidden: 'hidden' });
      var word = h('input', { type: 'text', class: 'pf-input pf-rs-word', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': t('rs_type_label'), placeholder: RS.WORD });
      var go = h('button', { type: 'button', class: 'pf-btn pf-btn-danger pf-rs-go', disabled: 'disabled' }, PF.icon('trash', 16), h('span', { text: t('rs_go') }));
      var cancel = h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { if (!busy) { panel.hidden = true; open.hidden = false; } } }, t('rs_cancel'));
      var line = function (l) { return h('li', { text: l.key === 'rs_n_learned' ? t(l.key) : t(l.key, { n: l.n }) }); };
      var paint = function () {
        list.textContent = '';
        info.concat(RS.settingsLines(p, keepSettings)).forEach(function (l) { list.appendChild(line(l)); });
        var gone = !keepFiles && (p.files | 0) > 0;
        fileNote.hidden = !gone; fileNote.textContent = gone ? t('rs_files_gone', { n: p.files | 0 }) : '';
      };
      var check = function (label, help, on, set) {
        var box = h('input', { type: 'checkbox' }); box.checked = on;
        box.addEventListener('change', function () { set(box.checked); paint(); });
        return h('label', { class: 'pf-rs-check' }, box, h('span', null, h('b', { text: label }), h('small', { class: 'pf-muted', text: help })));
      };
      word.addEventListener('input', function () { go.disabled = busy || !RS.canConfirm(word.value); });
      go.addEventListener('click', function () {
        if (busy || !RS.canConfirm(word.value)) { return; }
        busy = true; go.disabled = true; cancel.disabled = true; go.lastChild.textContent = t('rs_working');
        PF.api('POST', '/api/reset', RS.payload(keepSettings, keepFiles, word.value)).then(function (r) {
          var o = RS.outcome(r);
          PF.toast(t('rs_done', { d: o.docs }) + (o.trashed ? t('rs_done_files', { f: o.trashed }) : '') + (o.failed ? t('rs_done_failed', { x: o.failed }) : ''));
          setTimeout(function () { try { root.location.reload(); } catch (e) { /* the page stays as it is */ } }, 1400);
        }).catch(function () {
          busy = false; cancel.disabled = false; go.lastChild.textContent = t('rs_go'); go.disabled = !RS.canConfirm(word.value);
          PF.toast(t('rs_error'), null, null, 'error');
        });
      });
      panel.appendChild(warn);
      panel.appendChild(check(t('rs_keep_settings'), t('rs_keep_settings_help'), true, function (v) { keepSettings = v; }));
      panel.appendChild(check(t('rs_keep_files'), t('rs_keep_files_help'), true, function (v) { keepFiles = v; }));
      panel.appendChild(fileNote);
      panel.appendChild(h('label', { class: 'pf-rs-confirm' }, h('span', { text: t('rs_type', { word: RS.WORD }) }), word));
      panel.appendChild(h('div', { class: 'pf-rs-actions' }, go, cancel));
      paint(); panel.hidden = false;
    }

    open.addEventListener('click', function () {
      open.disabled = true;
      PF.api('GET', '/api/reset').then(function (p) { open.disabled = false; open.hidden = !p.empty ? true : false; build(p); })
        .catch(function () { open.disabled = false; PF.toast(t('rs_load_error'), null, null, 'error'); });
    });
    return card;
  };

  PF.reset = RS;
  if (typeof module !== 'undefined' && module.exports) { module.exports = RS; }
})(typeof window !== 'undefined' ? window : globalThis);
