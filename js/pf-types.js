/* Paperflow - your own document types and the subcategory of a document.
 * Settings > General gets the card "Document types" (add, edit, delete your own types next to the built-in ones); the review card and the document sheet
 * get a "Subcategory" field with suggestions from what you already used for the same type. The server (lib/Domain/CustomTypes.php) validates everything again.
 * Browser: PF.typesCard, PF.subField, PF.subChip. Node: require() gives the strings and the pure helpers (tests/frontend/types.test.js).
 * Labels and subcategories are user text: they only ever go in through textContent. */
(function (root) {
  'use strict';
  var T = {};

  T.MAX_TYPES = 20; T.MAX_LABEL = 40; T.MAX_FOLDER = 40; T.MAX_KEYWORDS = 20; T.MAX_KEYWORD = 40; T.MAX_SUB = 60;
  /* same palette as the server; each colour has at least 4.5:1 against white and 3:1 against a dark background, and the name is always shown next to it */
  T.PALETTE = ['#2563eb', '#0f766e', '#9333ea', '#c2410c', '#db2777', '#4d7c0f', '#0e7490', '#a16207'];

  T.STRINGS = {
    en: {
      ty_base: 'Base type', ty_base_none: 'No special processing', ty_base_help: 'Choose how payment, subscription and warranty features handle this type. Counts as spending controls the spending totals.', ty_title: 'Document types', ty_sub: 'Add your own types next to the built-in ones. A document that contains one of your keywords is suggested with that type. You can use the types in rules, filters, file names and folders.',
      ty_builtin: 'Built-in types', ty_builtin_note: 'These stay as they are.', ty_own: 'Your types', ty_none: 'You have not added a type yet.', ty_add: 'Add type', ty_edit: 'Edit type', ty_edit_x: 'Edit {name}', ty_delete_x: 'Delete {name}',
      ty_name: 'Name', ty_name_ph: 'e.g. Home', ty_name_help: 'Up to {n} characters, plain text. It is also used in file and folder names.', ty_color: 'Colour', ty_color_pick: 'Colour: {name}',
      ty_col_0: 'blue', ty_col_1: 'teal', ty_col_2: 'purple', ty_col_3: 'orange', ty_col_4: 'pink', ty_col_5: 'green', ty_col_6: 'cyan', ty_col_7: 'gold',
      ty_folder: 'Folder name (optional)', ty_folder_help: 'Used for {type} in folder patterns, e.g. Archive/2026/Manuals. Empty: the name above is used. Example: name “Manual”, folder name “Manuals”. Up to {n} characters, no slashes. Documents that are already filed stay where they are until they are filed again.', ty_folder_prev: 'Folder: {path}', ty_err_folder: 'Check the folder name: up to {n} characters, no slashes, not only dots.',
      ty_keywords: 'Keywords (optional)', ty_keywords_ph: 'rent, landlord, utility bill', ty_keywords_help: 'Separated by commas, up to {n}. Matched at the start of a word, upper or lower case.',
      ty_spending: 'Counts as spending', ty_spending_help: 'The amounts of these documents appear in the spending charts and in the year story.', ty_spending_on: 'counts as spending',
      ty_n_kw: '{n} keywords', ty_no_kw: 'no keywords', ty_save: 'Save type', ty_cancel: 'Cancel', ty_saved: 'Type saved', ty_deleted: 'Type deleted: {n} documents are “Other” again',
      ty_limit: 'You can add at most {n} types of your own.', ty_err_label: 'Enter a name of up to {n} characters, without < or >.', ty_err_taken: 'A type with this name already exists.', ty_err_keywords: 'Check the keywords: at most {n}, each 2 to 40 characters.', ty_err: 'The type could not be saved.',
      ty_del_title: 'Delete the type “{name}”?', ty_del_text: '{docs} documents have this type and go back to “Other”. {rules} rules use it and are removed or lose that action. The files and folders stay where they are.', ty_del_ok: 'Delete type',
      sc_label: 'Subcategory', sc_recent: 'Used before:', sc_pick: 'Use "{v}"', sc_ph: 'optional, e.g. Person or event', sc_help: 'A detail below the type, up to {n} characters. No slashes or angle brackets.', sc_trimmed: 'Not allowed here: / \\ < >',
      sc_all: 'All subcategories', sc_filter: 'Subcategory', sc_bb: 'Subcategory', sc_bb_ph: 'Subcategory (empty clears it)', sc_chip: 'Subcategory: {v}', sc_none: 'None',
      f_subcategory: 'Subcategory', rf_subcategory: 'Subcategory', ra_subcategory: 'subcategory “{v}”'
    },
    de: {
      ty_base: 'Basisart', ty_base_none: 'Keine besondere Verarbeitung', ty_base_help: 'Bestimmt die Zahlungs-, Abo- und Garantiefunktionen. „Zählt als Ausgabe“ steuert die Ausgabensummen.', ty_title: 'Dokumentarten', ty_sub: 'Füge eigene Arten zu den eingebauten hinzu. Ein Dokument mit einem deiner Stichwörter wird mit dieser Art vorgeschlagen. Die Arten lassen sich in Regeln, Filtern, Dateinamen und Ordnern verwenden.',
      ty_builtin: 'Eingebaute Arten', ty_builtin_note: 'Diese bleiben, wie sie sind.', ty_own: 'Deine Arten', ty_none: 'Du hast noch keine eigene Art angelegt.', ty_add: 'Art hinzufügen', ty_edit: 'Art bearbeiten', ty_edit_x: '{name} bearbeiten', ty_delete_x: '{name} löschen',
      ty_name: 'Name', ty_name_ph: 'z. B. Wohnung', ty_name_help: 'Bis {n} Zeichen, einfacher Text. Wird auch in Datei- und Ordnernamen verwendet.', ty_color: 'Farbe', ty_color_pick: 'Farbe: {name}',
      ty_col_0: 'Blau', ty_col_1: 'Petrol', ty_col_2: 'Lila', ty_col_3: 'Orange', ty_col_4: 'Rosa', ty_col_5: 'Grün', ty_col_6: 'Cyan', ty_col_7: 'Gold',
      ty_folder: 'Ordnername (optional)', ty_folder_help: 'Wird für {type} in Ordnermustern verwendet, z. B. Archiv/2026/Anleitungen. Leer: es wird der Name oben genommen. Beispiel: Name „Anleitung“, Ordnername „Anleitungen“. Bis {n} Zeichen, keine Schrägstriche. Bereits abgelegte Dokumente bleiben, wo sie sind, bis sie erneut abgelegt werden.', ty_folder_prev: 'Ordner: {path}', ty_err_folder: 'Prüfe den Ordnernamen: bis {n} Zeichen, keine Schrägstriche, nicht nur Punkte.',
      ty_keywords: 'Stichwörter (optional)', ty_keywords_ph: 'Miete, Vermieter, Nebenkosten', ty_keywords_help: 'Mit Komma getrennt, höchstens {n}. Gefunden werden Wortanfänge, Groß- und Kleinschreibung egal.',
      ty_spending: 'Zählt als Ausgabe', ty_spending_help: 'Die Beträge dieser Dokumente erscheinen in den Ausgaben-Diagrammen und im Jahresrückblick.', ty_spending_on: 'zählt als Ausgabe',
      ty_n_kw: '{n} Stichwörter', ty_no_kw: 'keine Stichwörter', ty_save: 'Art speichern', ty_cancel: 'Abbrechen', ty_saved: 'Art gespeichert', ty_deleted: 'Art gelöscht: {n} Dokumente sind wieder „Sonstiges“',
      ty_limit: 'Du kannst höchstens {n} eigene Arten anlegen.', ty_err_label: 'Gib einen Namen mit bis zu {n} Zeichen ein, ohne < oder >.', ty_err_taken: 'Eine Art mit diesem Namen gibt es schon.', ty_err_keywords: 'Prüfe die Stichwörter: höchstens {n}, je 2 bis 40 Zeichen.', ty_err: 'Die Art konnte nicht gespeichert werden.',
      ty_del_title: 'Die Art „{name}“ löschen?', ty_del_text: '{docs} Dokumente haben diese Art und werden wieder „Sonstiges“. {rules} Regeln nutzen sie und werden entfernt oder verlieren diese Aktion. Dateien und Ordner bleiben, wo sie sind.', ty_del_ok: 'Art löschen',
      sc_label: 'Unterkategorie', sc_recent: 'Schon benutzt:', sc_pick: '„{v}“ übernehmen', sc_ph: 'optional, z. B. Person oder Ereignis', sc_help: 'Ein Detail unter der Art, bis {n} Zeichen. Ohne Schrägstriche oder spitze Klammern.', sc_trimmed: 'Hier nicht erlaubt: / \\ < >',
      sc_all: 'Alle Unterkategorien', sc_filter: 'Unterkategorie', sc_bb: 'Unterkategorie', sc_bb_ph: 'Unterkategorie (leer = entfernen)', sc_chip: 'Unterkategorie: {v}', sc_none: 'Keine',
      f_subcategory: 'Unterkategorie', rf_subcategory: 'Unterkategorie', ra_subcategory: 'Unterkategorie „{v}“'
    },
    it: {
      ty_base: 'Tipo di base', ty_base_none: 'Nessuna elaborazione specifica', ty_base_help: 'Determina le funzioni di pagamento, abbonamento e garanzia. Conta come spesa controlla i totali delle spese.', ty_title: 'Tipi di documento', ty_sub: 'Aggiungi tipi tuoi a quelli integrati. Un documento che contiene una delle tue parole chiave viene proposto con quel tipo. I tipi si possono usare in regole, filtri, nomi di file e cartelle.',
      ty_builtin: 'Tipi integrati', ty_builtin_note: 'Restano come sono.', ty_own: 'I tuoi tipi', ty_none: 'Non hai ancora aggiunto nessun tipo.', ty_add: 'Aggiungi tipo', ty_edit: 'Modifica tipo', ty_edit_x: 'Modifica {name}', ty_delete_x: 'Elimina {name}',
      ty_name: 'Nome', ty_name_ph: 'es. Abitazione', ty_name_help: 'Fino a {n} caratteri, testo semplice. Si usa anche nei nomi di file e cartelle.', ty_color: 'Colore', ty_color_pick: 'Colore: {name}',
      ty_col_0: 'blu', ty_col_1: 'petrolio', ty_col_2: 'viola', ty_col_3: 'arancione', ty_col_4: 'rosa', ty_col_5: 'verde', ty_col_6: 'ciano', ty_col_7: 'oro',
      ty_folder: 'Nome cartella (facoltativo)', ty_folder_help: 'Si usa per {type} nei modelli di cartella, es. Archivio/2026/Manuali. Vuoto: si usa il nome sopra. Esempio: nome «Manuale», nome cartella «Manuali». Fino a {n} caratteri, senza barre. I documenti già archiviati restano dove sono finché non vengono archiviati di nuovo.', ty_folder_prev: 'Cartella: {path}', ty_err_folder: 'Controlla il nome cartella: fino a {n} caratteri, senza barre, non solo punti.',
      ty_keywords: 'Parole chiave (facoltative)', ty_keywords_ph: 'affitto, locatore, spese condominiali', ty_keywords_help: 'Separate da virgole, al massimo {n}. Si cercano all’inizio della parola, maiuscole o minuscole.',
      ty_spending: 'Conta come spesa', ty_spending_help: 'Gli importi di questi documenti compaiono nei grafici delle spese e nel riepilogo dell’anno.', ty_spending_on: 'conta come spesa',
      ty_n_kw: '{n} parole chiave', ty_no_kw: 'nessuna parola chiave', ty_save: 'Salva tipo', ty_cancel: 'Annulla', ty_saved: 'Tipo salvato', ty_deleted: 'Tipo eliminato: {n} documenti tornano «Altro»',
      ty_limit: 'Puoi aggiungere al massimo {n} tipi tuoi.', ty_err_label: 'Inserisci un nome fino a {n} caratteri, senza < o >.', ty_err_taken: 'Esiste già un tipo con questo nome.', ty_err_keywords: 'Controlla le parole chiave: al massimo {n}, da 2 a 40 caratteri ciascuna.', ty_err: 'Non è stato possibile salvare il tipo.',
      ty_del_title: 'Eliminare il tipo «{name}»?', ty_del_text: '{docs} documenti hanno questo tipo e tornano «Altro». {rules} regole lo usano e vengono rimosse o perdono quell’azione. File e cartelle restano dove sono.', ty_del_ok: 'Elimina tipo',
      sc_label: 'Sottocategoria', sc_recent: 'Già usate:', sc_pick: 'Usa «{v}»', sc_ph: 'facoltativa, es. Persona o evento', sc_help: 'Un dettaglio sotto il tipo, fino a {n} caratteri. Niente barre o parentesi angolari.', sc_trimmed: 'Non consentito qui: / \\ < >',
      sc_all: 'Tutte le sottocategorie', sc_filter: 'Sottocategoria', sc_bb: 'Sottocategoria', sc_bb_ph: 'Sottocategoria (vuoto = toglie)', sc_chip: 'Sottocategoria: {v}', sc_none: 'Nessuna',
      f_subcategory: 'Sottocategoria', rf_subcategory: 'Sottocategoria', ra_subcategory: 'sottocategoria «{v}»'
    }
  };

  /* ---- pure helpers (mirror lib/Domain/CustomTypes.php; the server decides) ---- */

  /* name: no tags, no control characters, single spaces */
  T.cleanLabel = function (s) { return String(s == null ? '' : s).replace(/<[^>]*>?/g, ' ').replace(/[<>]/g, ' ').replace(/[\u0000-\u001F\u007F\u2028\u2029]+|\s+/g, ' ').trim(); };
  /* optional folder name: like the name, but one path segment (no slash or backslash, not only dots); returns {value, ok}, '' = not set */
  T.cleanFolder = function (s) {
    var v = T.cleanLabel(s);
    if (v === '') { return { value: '', ok: true }; }
    return { value: v, ok: v.length <= T.MAX_FOLDER && !/[\/\\]/.test(v) && !/^[.\s]+$/.test(v) };
  };
  /* "rent, Landlord ,rent" -> {list: ['rent','landlord'], ok: true}; too many or too long keywords make it not ok */
  T.parseKeywords = function (text) {
    var parts = Array.isArray(text) ? text : String(text == null ? '' : text).split(/[,;\n\r]+/), out = [], ok = true;
    parts.forEach(function (k) {
      k = T.cleanLabel(k).toLowerCase();
      if (!k) { return; }
      if (k.length < 2 || k.length > T.MAX_KEYWORD) { ok = false; return; }
      if (out.indexOf(k) < 0) { out.push(k); }
    });
    if (out.length > T.MAX_KEYWORDS) { ok = false; out = out.slice(0, T.MAX_KEYWORDS); }
    return { list: out, ok: ok };
  };
  /* the characters a subcategory may not contain are dropped while typing; returns {value, trimmed} */
  T.cleanSub = function (s) {
    var raw = String(s == null ? '' : s), v = raw.replace(/[\u0000-\u001F\u007F\u2028\u2029\/\\<>]+/g, '');
    return { value: v, trimmed: v !== raw };
  };
  /* what is sent: trimmed, single spaces, at most 60 characters, '' when empty */
  T.subValue = function (s) { return T.cleanSub(s).value.replace(/\s+/g, ' ').trim().slice(0, T.MAX_SUB); };
  T.validSub = function (s) {
    var v = String(s == null ? '' : s);
    if (v.trim() === '') { return true; }
    return !/[\u0000-\u001F\u007F\u2028\u2029\/\\<>]/.test(v) && v.replace(/\s+/g, ' ').trim().length <= T.MAX_SUB && !/^[.\s]+$/.test(v);
  };
  /* the suggestions for one type from the server's map (type -> list), at most 50, those that start with what is typed first */
  T.suggest = function (map, type, typed) {
    var list = (map && Array.isArray(map[type]) ? map[type] : []).filter(function (x) { return typeof x === 'string' && x; }).slice(0, 50);
    var q = String(typed || '').trim().toLowerCase();
    if (!q) { return list; }
    var starts = [], rest = [];
    list.forEach(function (x) { var l = x.toLowerCase(); if (l.indexOf(q) === 0) { starts.push(x); } else if (l.indexOf(q) > 0) { rest.push(x); } });
    return starts.concat(rest);
  };
  /* what was used before: the values of this type first, then those of all other types, no duplicates (ignoring case), at most 50 */
  T.suggestAll = function (map, type) {
    var out = [], seen = {};
    var add = function (list) { (Array.isArray(list) ? list : []).forEach(function (x) { if (typeof x !== 'string' || !x) { return; } var k = x.toLowerCase(); if (!seen[k] && out.length < 50) { seen[k] = true; out.push(x); } }); };
    if (map) { add(map[type]); Object.keys(map).forEach(function (k) { if (k !== type) { add(map[k]); } }); }
    return out;
  };
  /* the keywords of the user's own types, for the demo of the detection in the browser (same rule as the server: start of a word, lowercase) */
  T.matches = function (text, keywords) {
    var s = String(text || '').toLowerCase();
    return (keywords || []).filter(function (k) {
      var i = s.indexOf(k);
      while (i >= 0) { if (i === 0 || !/[\p{L}\p{N}]/u.test(s.charAt(i - 1))) { return true; } i = s.indexOf(k, i + 1); }
      return false;
    });
  };
  T.colorName = function (hex) { var i = T.PALETTE.indexOf(String(hex || '').toLowerCase()); return i < 0 ? '' : 'ty_col_' + i; };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(T.STRINGS).forEach(function (l) { Object.assign(S[l], T.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.h || typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) { module.exports = T; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  /* the chip of a type: colour dot or icon AND the name as text (never colour alone) */
  var typeChip = function (ty) { return h('span', { class: 'pf-type-chip', style: { '--c': PF.typeColor(ty) } }, PF.icon(PF.typeIcon(ty), 12), h('span', { text: PF.typeLabel(ty) })); };

  /* a small chip with the subcategory, next to the type chip; null when there is none */
  PF.subChip = function (doc) {
    if (!doc || !doc.subcategory) { return null; }
    return h('span', { class: 'pf-sub-chip', title: t('sc_chip', { v: doc.subcategory }) }, h('span', { class: 'pf-sr', text: t('sc_label') + ': ' }), h('span', { text: doc.subcategory }));
  };

  /* the "Subcategory" field of the document form: opts {value, type, source:()=>map, onChange(value)}; returns {el, setType(type)} */
  var subSeq = 0;
  PF.subField = function (opts) {
    var id = 'pf-sub-' + (++subSeq), type = opts.type;
    var input = h('input', { type: 'text', class: 'pf-sub-in', maxlength: T.MAX_SUB, list: id + '-l', autocomplete: 'off', spellcheck: 'false', placeholder: t('sc_ph'), 'aria-describedby': id + '-h', value: opts.value || '' });
    var dl = h('datalist', { id: id + '-l' });
    var hint = h('small', { class: 'pf-muted', id: id + '-h', role: 'status', text: t('sc_help', { n: T.MAX_SUB }) });
    var recent = h('div', { class: 'pf-sub-recent', role: 'group', 'aria-label': t('sc_recent'), hidden: true });
    var fill = function () {
      dl.innerHTML = '';
      var all = T.suggestAll(opts.source ? opts.source() : {}, type);
      all.forEach(function (x) { dl.appendChild(h('option', { value: x })); });
      recent.innerHTML = '';
      var shown = all.filter(function (x) { return x.toLowerCase() !== T.subValue(input.value).toLowerCase(); }).slice(0, 6);
      recent.hidden = !shown.length;
      if (shown.length) { recent.appendChild(h('span', { class: 'pf-sub-recent-l', text: t('sc_recent') })); }
      shown.forEach(function (x) {
        recent.appendChild(h('button', { type: 'button', class: 'pf-sub-pick', title: t('sc_pick', { v: x }), 'aria-label': t('sc_pick', { v: x }), onclick: function () { input.value = x; opts.onChange(T.subValue(x)); hint.textContent = t('sc_help', { n: T.MAX_SUB }); fill(); input.focus(); } }, x));
      });
    };
    input.addEventListener('input', function () {
      var c = T.cleanSub(input.value);
      if (c.trimmed) { input.value = c.value; hint.textContent = t('sc_trimmed'); } else { hint.textContent = t('sc_help', { n: T.MAX_SUB }); }
      opts.onChange(T.subValue(input.value));
      fill();
    });
    fill();
    var el = h('label', { class: 'pf-field pf-field-sub', style: { '--c': 'var(--pf-accent)' } }, h('span', { class: 'pf-field-l', text: t('sc_label') }), input, dl, recent, hint);
    return { el: el, input: input, setType: function (ty) { type = ty; fill(); } };
  };

  /* ---- the settings card ---- */
  PF.typesCard = function (opts) {
    opts = opts || {};
    var card = h('section', { class: 'pf-card pf-ty-card', id: 'pf-types' });
    var editing = null, busy = false;
    var toastErr = function (e) {
      var f = (e && e.data && e.data.fields) || [], k = (e && e.data && e.data.error) || '';
      var msg = k === 'limit' ? t('ty_limit', { n: T.MAX_TYPES }) : (f.indexOf('label_taken') >= 0 ? t('ty_err_taken') : (f.indexOf('folder') >= 0 ? t('ty_err_folder', { n: T.MAX_FOLDER }) : f.indexOf('label') >= 0 ? t('ty_err_label', { n: T.MAX_LABEL }) : (f.indexOf('keywords') >= 0 ? t('ty_err_keywords', { n: T.MAX_KEYWORDS }) : t('ty_err'))));
      PF.toast(msg, null, null, 'err');
    };
    var applyList = function (list) { PF.setCustomTypes(list); if (opts.onChange) { opts.onChange(list); } };

    var editor = function () {
      var e = editing, color = e.color;
      var name = h('input', { type: 'text', class: 'pf-input', maxlength: T.MAX_LABEL, value: e.label, placeholder: t('ty_name_ph'), 'aria-label': t('ty_name'), 'data-autofocus': '1' });
      var folder = h('input', { type: 'text', class: 'pf-input', maxlength: T.MAX_FOLDER, value: e.folder || '', placeholder: e.label || t('ty_name_ph'), 'aria-label': t('ty_folder'), 'aria-describedby': 'pf-ty-folder-h', spellcheck: 'false', autocomplete: 'off' });
      var folderPrev = h('small', { class: 'pf-ty-fprev', id: 'pf-ty-folder-h', role: 'status' });
      var kw = h('input', { type: 'text', class: 'pf-input', value: (e.keywords || []).join(', '), placeholder: t('ty_keywords_ph'), 'aria-label': t('ty_keywords'), spellcheck: 'false', autocomplete: 'off' });
      var spend = h('input', { type: 'checkbox', class: 'pf-switch', checked: !!e.spending });
      var base = h('select', { class: 'pf-input', 'aria-label': t('ty_base') },
        h('option', { value: '', text: t('ty_base_none') }), PF.TYPES.map(function (type) {
          return h('option', { value: type, text: PF.typeLabel(type), selected: type === e.baseType });
        }));
      var spendingChosen = Boolean(e.key);
      spend.addEventListener('change', function () { spendingChosen = true; });
      base.addEventListener('change', function () {
        if (!spendingChosen) { spend.checked = ['invoice', 'receipt', 'insurance', 'medical', 'tax'].indexOf(base.value) >= 0; }
      });
      var swatches = h('div', { class: 'pf-ty-colors', role: 'radiogroup', 'aria-label': t('ty_color') });
      var paint = function () {
        swatches.innerHTML = '';
        T.PALETTE.forEach(function (c, i) {
          var on = c === color;
          swatches.appendChild(h('button', { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', class: 'pf-ty-sw' + (on ? ' on' : ''), style: { '--c': c }, title: t('ty_col_' + i), 'aria-label': t('ty_color_pick', { name: t('ty_col_' + i) }),
            onclick: function () { color = c; paint(); preview(); } }, on ? PF.icon('check', 14) : null));
        });
      };
      var prevBox = h('div', { class: 'pf-ty-prev', 'aria-hidden': 'true' });
      var preview = function () { prevBox.innerHTML = ''; prevBox.appendChild(h('span', { class: 'pf-type-chip', style: { '--c': color } }, PF.icon('tag', 12), h('span', { text: T.cleanLabel(name.value) || t('ty_name_ph') }))); };
      /* where the documents of this type go: the folder pattern of the user with {type} = folder name (else the name), like the server builds it */
      var pattern = 'Paperflow/Archive/{year}/{type}';
      var folderPreview = function () {
        var f = T.cleanFolder(folder.value), nm = T.cleanLabel(name.value);
        folder.placeholder = nm || t('ty_name_ph');
        var path = '';
        PF.custom.cpreview = { key: 'cpreview', label: nm || t('ty_name_ph'), folder: f.ok ? f.value : '', color: color, keywords: [], spending: false };
        try { path = PF.pattern(pattern, { type: 'cpreview', date: new Date().getFullYear() + '-01-01' }, true); } finally { delete PF.custom.cpreview; }
        folderPrev.textContent = f.ok ? t('ty_folder_prev', { path: path + '/' }) : t('ty_err_folder', { n: T.MAX_FOLDER });
        folderPrev.classList.toggle('pf-ty-bad', !f.ok);
      };
      PF.api('GET', '/api/settings').then(function (d) { if (d && typeof d.folderPattern === 'string' && d.folderPattern.trim()) { pattern = d.folderPattern; folderPreview(); } }).catch(function () {});
      name.addEventListener('input', function () { preview(); folderPreview(); });
      folder.addEventListener('input', folderPreview);
      paint(); preview(); folderPreview();
      var save = function () {
        var label = T.cleanLabel(name.value), k = T.parseKeywords(kw.value);
        if (!label || label.length > T.MAX_LABEL) { PF.toast(t('ty_err_label', { n: T.MAX_LABEL }), null, null, 'err'); name.focus(); return; }
        var fo = T.cleanFolder(folder.value);
        if (!fo.ok) { PF.toast(t('ty_err_folder', { n: T.MAX_FOLDER }), null, null, 'err'); folder.focus(); return; }
        if (!k.ok) { PF.toast(t('ty_err_keywords', { n: T.MAX_KEYWORDS }), null, null, 'err'); kw.focus(); return; }
        if (busy) { return; }
        busy = true;
        var body = { label: label, color: color, keywords: k.list, spending: spend.checked, folder: fo.value };
        if (base.value || e.baseType) { body.baseType = base.value; }
        if (e.key) { body.key = e.key; }
        PF.api('POST', '/api/types', body).then(function (r) { busy = false; applyList(r.types); editing = null; draw(); PF.toast(t('ty_saved')); }).catch(function (x) { busy = false; toastErr(x); });
      };
      var form = h('form', { class: 'pf-ty-form', 'aria-label': e.key ? t('ty_edit') : t('ty_add'), novalidate: 'novalidate' },
        h('h4', { text: e.key ? t('ty_edit') : t('ty_add') }),
        h('label', { class: 'pf-set' }, h('b', { text: t('ty_name') }), name, h('small', { class: 'pf-muted', text: t('ty_name_help', { n: T.MAX_LABEL }) })),
        h('label', { class: 'pf-set' }, h('b', { text: t('ty_folder') }), folder, h('small', { class: 'pf-muted', text: t('ty_folder_help', { n: T.MAX_FOLDER }) }), folderPrev),
        h('label', { class: 'pf-set' }, h('b', { text: t('ty_base') }), base, h('small', { class: 'pf-muted', text: t('ty_base_help') })),
        h('div', { class: 'pf-set' }, h('b', { text: t('ty_color') }), swatches, prevBox),
        h('label', { class: 'pf-set' }, h('b', { text: t('ty_keywords') }), kw, h('small', { class: 'pf-muted', text: t('ty_keywords_help', { n: T.MAX_KEYWORDS }) })),
        h('label', { class: 'pf-set pf-set-row' }, h('span', null, h('b', { text: t('ty_spending') }), h('small', { class: 'pf-muted', text: t('ty_spending_help' ) })), spend),
        h('div', { class: 'pf-ty-actions' },
          h('button', { type: 'submit', class: 'pf-btn pf-btn-primary' }, PF.icon('check', 16), t('ty_save')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('ty_cancel'), onclick: function () { editing = null; draw(); } })));
      form.addEventListener('submit', function (ev) { ev.preventDefault(); save(); });
      form.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); editing = null; draw(); } });
      return form;
    };

    var remove = function (c) {
      PF.api('GET', '/api/types/' + c.key + '/usage').then(function (u) {
        var ask = PF.ws && PF.ws.confirm ? PF.ws.confirm(t('ty_del_title', { name: c.label }), t('ty_del_text', { docs: u.docs, rules: u.rules }), t('ty_del_ok'), true) : Promise.resolve(root.confirm(t('ty_del_title', { name: c.label }) + '\n' + t('ty_del_text', { docs: u.docs, rules: u.rules })));
        return ask.then(function (ok) {
          if (!ok) { return null; }
          return PF.api('DELETE', '/api/types/' + c.key).then(function (r) { applyList(r.types); if (opts.onDeleted) { opts.onDeleted(r); } draw(); PF.toast(t('ty_deleted', { n: r.docs })); });
        });
      }).catch(function (x) { toastErr(x); });
    };

    var draw = function () {
      card.innerHTML = '';
      card.appendChild(h('h3', { text: t('ty_title') }));
      card.appendChild(h('p', { class: 'pf-muted pf-ty-sub', text: t('ty_sub') }));
      card.appendChild(h('div', { class: 'pf-set' }, h('b', { text: t('ty_builtin') }),
        h('ul', { class: 'pf-ty-built', 'aria-label': t('ty_builtin') }, PF.TYPES.map(function (ty) { return h('li', null, typeChip(ty)); })), h('small', { class: 'pf-muted', text: t('ty_builtin_note') })));
      var own = PF.customList;
      var list = h('ul', { class: 'pf-ty-own', 'aria-label': t('ty_own') });
      own.forEach(function (c) {
        list.appendChild(h('li', { class: 'pf-ty-row' },
          typeChip(c.key),
          h('span', { class: 'pf-ty-meta pf-muted', text: (c.keywords.length ? t('ty_n_kw', { n: c.keywords.length }) : t('ty_no_kw')) + (c.spending ? ' · ' + t('ty_spending_on') : '') }),
          h('span', { class: 'pf-ty-btns' },
            h('button', { type: 'button', class: 'pf-icon-btn', title: t('ty_edit'), 'aria-label': t('ty_edit_x', { name: c.label }), onclick: function () { editing = { key: c.key, label: c.label, color: c.color, keywords: c.keywords.slice(), spending: c.spending, baseType: c.baseType || '', folder: c.folder || '' }; draw(); } }, PF.icon('edit', 16)),
            h('button', { type: 'button', class: 'pf-icon-btn', title: t('delete'), 'aria-label': t('ty_delete_x', { name: c.label }), onclick: function () { remove(c); } }, PF.icon('trash', 16)))));
      });
      card.appendChild(h('div', { class: 'pf-set' }, h('b', { text: t('ty_own') }), own.length ? list : h('p', { class: 'pf-muted', text: t('ty_none') })));
      if (editing) { card.appendChild(editor()); return; }
      var full = own.length >= T.MAX_TYPES;
      card.appendChild(h('div', { class: 'pf-ty-actions' },
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: full, onclick: function () { editing = { key: null, label: '', color: T.PALETTE[own.length % T.PALETTE.length], keywords: [], spending: false }; draw(); var n = card.querySelector('.pf-ty-form input'); if (n) { n.focus(); } } }, PF.icon('plus', 16), t('ty_add')),
        full ? h('small', { class: 'pf-muted', text: t('ty_limit', { n: T.MAX_TYPES }) }) : null));
    };
    draw();
    return card;
  };

  PF.typeTools = T;
  if (typeof module !== 'undefined' && module.exports) { module.exports = T; }
})(typeof window !== 'undefined' ? window : globalThis);
