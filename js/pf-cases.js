/* Paperflow - Cases (Vorgänge, pratiche): everything about one real-life event in one place: documents, a smart checklist of what is still missing,
 * deadlines, notes, a timeline and a dossier export. Reached from the Archive ("Documents | Cases"), the command palette and "Add to case".
 * Browser: PF.cases (+ PF.views.cases / PF.views.case). Node: require() gives the strings and the pure helpers (tests/frontend/cases.test.js). */
(function (root) {
  'use strict';
  var CS = {};
  CS.COLORS = { violet: '#8b5cf6', blue: '#3b82f6', teal: '#14b8a6', green: '#10b981', amber: '#f59e0b', orange: '#f97316', red: '#ef4444', pink: '#ec4899', slate: '#64748b' };
  CS.ICONS = ['folder', 'home', 'car', 'shield', 'briefcase', 'heart', 'receipt', 'star', 'users', 'clock'];
  CS.TYPES = ['invoice', 'receipt', 'contract', 'insurance', 'tax', 'bank', 'payslip', 'medical', 'warranty', 'letter', 'other'];

  CS.STRINGS = {
    en: {
      cs_title: 'Cases', cs_sub: 'Everything about one event in one place: documents, what is still missing, deadlines and a dossier you can hand over.', cs_seg_docs: 'Documents', cs_seg_cases: 'Cases', cs_seg_aria: 'Archive view',
      cs_new: 'New case', cs_empty: 'No cases yet', cs_empty_text: 'A case bundles everything about a move, a car, a claim or a tax return. Pick a template and Paperflow finds what you already have.',
      cs_open_n: '{n} open', cs_done_n: '{n} closed', cs_filter_open: 'Open', cs_filter_done: 'Closed', cs_progress: '{done} of {total}', cs_progress_aria: '{done} of {total} items complete',
      cs_missing: 'Missing', cs_missing_more: '+{n} more', cs_all_there: 'Everything is here', cs_next: 'Next: {label}', cs_updated: 'Updated {d}', cs_docs_n: '{n} documents', cs_no_deadline: 'No deadline',
      cs_disclaimer: 'Checklists are indicative and not legal advice. Rules differ by country and by situation.',
      cs_tpl_title: 'Start a new case', cs_tpl_sub: 'Pick a template. You can change every item afterwards.', cs_tpl_items: '{n} items', cs_tpl_docs: '{n} documents', cs_tpl_tasks: '{n} to-dos',
      cs_name: 'Title', cs_name_ph: 'e.g. Move to Seestrasse', cs_start: 'Reference date', cs_start_help: 'Due dates are set relative to it: the move date, the damage date, the start date.', cs_create: 'Create case', cs_back_tpl: 'Other template',
      cs_color: 'Colour', cs_icon: 'Icon', cs_note: 'Note', cs_note_ph: 'Free notes, plain text', cs_edit: 'Edit case', cs_save: 'Save', cs_saved: 'Case saved',
      cs_close_case: 'Close case', cs_reopen: 'Reopen', cs_closed_toast: 'Case closed. Its to-dos left your calendar and the radar.', cs_reopened_toast: 'Case reopened',
      cs_delete: 'Delete case', cs_delete_title: 'Delete this case?', cs_delete_text: 'The checklist, notes and timeline are removed. Your documents stay in the archive.', cs_deleted: 'Case deleted. Your documents are untouched.',
      cs_back: 'All cases', cs_status_done: 'Closed', cs_status_open: 'Open',
      cs_found: 'Found {n} of {total} in your archive', cs_found_none: 'Nothing found yet', cs_found_sub: 'Paperflow suggests documents for the open slots. Nothing is added until you confirm.', cs_search_again: 'Search again',
      cs_accept_all: 'Add all {n}', cs_accept: 'Add', cs_other: 'Others', cs_added: 'Added {n} to the case', cs_undone: 'Undone', cs_why: 'Because of',
      cs_conf_high: 'Very likely', cs_conf_medium: 'Probably', cs_conf_low: 'Maybe', cs_reason_type: 'type', cs_reason_keyword: 'title', cs_reason_sender: 'sender', cs_reason_date: 'date', cs_reason_amount: 'amount', cs_reason_case: 'case details',
      cs_scan_upload: 'Scan / Upload', cs_scan: 'Scan', cs_upload: 'Upload', cs_choose: 'Choose from archive', cs_uploaded_wait: 'Uploaded. Paperflow offers it for this slot as soon as it is sorted.',
      cs_arrival: 'New document for "{label}"', cs_arrival_use: 'Use for this slot', cs_arrival_no: 'Not now',
      cs_slot_pick: 'Choose a document', cs_slot_pick_sub: 'For "{label}"', cs_slot_search: 'Search your archive', cs_slot_none: 'No documents found', cs_slot_clear: 'Take out of slot', cs_slot_skip: 'Not needed', cs_slot_unskip: 'Needed after all',
      cs_checklist: 'Checklist', cs_add_item: 'Add item', cs_item_label: 'Item', cs_item_kind: 'Kind', cs_kind_document: 'Document', cs_kind_task: 'To-do', cs_item_type: 'Expected type', cs_item_any: 'Any type',
      cs_item_due: 'Due date', cs_item_kw: 'Keywords (optional)', cs_item_kw_ph: 'lease, contract', cs_item_edit: 'Edit item', cs_item_delete: 'Remove item', cs_tick: 'Mark as done', cs_untick: 'Mark as open', cs_item_saved: 'Item saved',
      cs_timeline: 'Timeline', cs_today: 'Today', cs_tl_empty: 'Nothing on the timeline yet', cs_tl_deadline: 'Due: {label}', cs_tl_done: 'Done: {label}',
      cs_note_add: 'Add note', cs_note_ph2: 'Write a note for the timeline…', cs_note_delete: 'Delete note', cs_note_date: 'Date',
      cs_sys_created: 'Case created', cs_sys_closed: 'Case closed', cs_sys_reopened: 'Case reopened', cs_sys_dossier: 'Dossier created',
      cs_documents: 'Documents', cs_docs_empty: 'No documents yet', cs_docs_add: 'Add documents', cs_remove_doc: 'Remove from case', cs_removed: 'Removed from the case. The document stays in the archive.',
      cs_add_to_case: 'Add to case', cs_pick_case: 'Choose a case', cs_pick_new: 'New case…', cs_added_to: 'Added to "{title}"', cs_in_cases: 'In cases', cs_no_cases: 'Not in a case yet', cs_no_open_cases: 'No open case yet',
      cs_dossier: 'Dossier', cs_dossier_sub: 'A ZIP with the numbered originals and an index PDF: cover, contents, checklist and timeline.', cs_dossier_build: 'Build dossier', cs_dossier_busy: 'Binding the dossier…',
      cs_dossier_done: 'Dossier ready: {n} documents', cs_dossier_zip: 'Download ZIP', cs_dossier_pdf: 'Download merged PDF', cs_dossier_info: '{n} documents · {size} · {d}', cs_dossier_rebuild: 'Build again',
      cs_dossier_where: 'Saved in your files under Paperflow/Cases', cs_dossier_empty: 'Add documents first',
      cs_too_big_count: 'Too many files for one dossier ({n}, limit {limit}). Take a few documents out.', cs_too_big_size: 'The documents are too large together ({size}, limit {limit}).', cs_too_big_file: 'One file is larger than {limit}.',
      cs_too_big_share: 'The dossier is larger than {limit}: too big to share by link.', cs_rate: 'Too many exports in a row. Try again in a few minutes.',
      cs_share: 'Share read-only', cs_share_days: 'Valid for', cs_share_days_n: '{n} days', cs_share_pw: 'Password (optional)', cs_share_create: 'Create link', cs_share_copy: 'Copy link', cs_share_copied: 'Link copied',
      cs_share_info: 'A read-only link with an expiry date. Anyone with the link (and the password) can download the dossier ZIP, for example your accountant or insurer.',
      cs_complete: 'Complete', cs_complete_sub: 'Everything is collected. Build the dossier or close the case.',
      cs_limit: 'Limit reached', cs_gone: 'This case no longer exists', cs_invalid: 'Please check the input',
      cs_pal_new: 'New case', cs_pal_new_d: 'Start from a template: moving, car, claim, tax return…', cs_pal_cases: 'Cases', cs_pal_cases_d: 'All your cases and what is missing', cs_pal_open: 'Open case', cs_sheet_hint: 'Add to a case',
      kind_case: 'Case to-do', pl_g_cases: 'Cases'
    },
    de: {
      cs_title: 'Vorgänge', cs_sub: 'Alles zu einem Ereignis an einem Ort: Dokumente, was noch fehlt, Fristen und eine Mappe zum Weitergeben.', cs_seg_docs: 'Dokumente', cs_seg_cases: 'Vorgänge', cs_seg_aria: 'Archivansicht',
      cs_new: 'Neuer Vorgang', cs_empty: 'Noch keine Vorgänge', cs_empty_text: 'Ein Vorgang bündelt alles zu einem Umzug, einem Auto, einem Schaden oder der Steuererklärung. Wähle eine Vorlage, Paperflow findet, was du schon hast.',
      cs_open_n: '{n} offen', cs_done_n: '{n} abgeschlossen', cs_filter_open: 'Offen', cs_filter_done: 'Abgeschlossen', cs_progress: '{done} von {total}', cs_progress_aria: '{done} von {total} Punkten erledigt',
      cs_missing: 'Fehlt', cs_missing_more: '+{n} weitere', cs_all_there: 'Alles da', cs_next: 'Als Nächstes: {label}', cs_updated: 'Aktualisiert {d}', cs_docs_n: '{n} Dokumente', cs_no_deadline: 'Keine Frist',
      cs_disclaimer: 'Checklisten sind Richtwerte und keine Rechtsberatung. Regeln unterscheiden sich nach Land und Situation.',
      cs_tpl_title: 'Neuen Vorgang starten', cs_tpl_sub: 'Wähle eine Vorlage. Jeden Punkt kannst du danach ändern.', cs_tpl_items: '{n} Punkte', cs_tpl_docs: '{n} Dokumente', cs_tpl_tasks: '{n} Aufgaben',
      cs_name: 'Titel', cs_name_ph: 'z. B. Umzug Seestraße', cs_start: 'Stichtag', cs_start_help: 'Fristen werden relativ dazu gesetzt: Umzugstag, Schadentag, Starttermin.', cs_create: 'Vorgang anlegen', cs_back_tpl: 'Andere Vorlage',
      cs_color: 'Farbe', cs_icon: 'Symbol', cs_note: 'Notiz', cs_note_ph: 'Freie Notizen, nur Text', cs_edit: 'Vorgang bearbeiten', cs_save: 'Speichern', cs_saved: 'Vorgang gespeichert',
      cs_close_case: 'Vorgang abschließen', cs_reopen: 'Wieder öffnen', cs_closed_toast: 'Vorgang abgeschlossen. Seine Aufgaben sind aus Kalender und Radar verschwunden.', cs_reopened_toast: 'Vorgang wieder geöffnet',
      cs_delete: 'Vorgang löschen', cs_delete_title: 'Diesen Vorgang löschen?', cs_delete_text: 'Checkliste, Notizen und Verlauf werden entfernt. Deine Dokumente bleiben im Archiv.', cs_deleted: 'Vorgang gelöscht. Deine Dokumente sind unberührt.',
      cs_back: 'Alle Vorgänge', cs_status_done: 'Abgeschlossen', cs_status_open: 'Offen',
      cs_found: '{n} von {total} in deinem Archiv gefunden', cs_found_none: 'Noch nichts gefunden', cs_found_sub: 'Paperflow schlägt Dokumente für die offenen Felder vor. Nichts wird ohne deine Bestätigung hinzugefügt.', cs_search_again: 'Erneut suchen',
      cs_accept_all: 'Alle {n} hinzufügen', cs_accept: 'Hinzufügen', cs_other: 'Andere', cs_added: '{n} zum Vorgang hinzugefügt', cs_undone: 'Rückgängig gemacht', cs_why: 'Wegen',
      cs_conf_high: 'Sehr wahrscheinlich', cs_conf_medium: 'Wahrscheinlich', cs_conf_low: 'Vielleicht', cs_reason_type: 'Art', cs_reason_keyword: 'Titel', cs_reason_sender: 'Absender', cs_reason_date: 'Datum', cs_reason_amount: 'Betrag', cs_reason_case: 'Vorgang',
      cs_scan_upload: 'Scannen / Hochladen', cs_scan: 'Scannen', cs_upload: 'Hochladen', cs_choose: 'Aus dem Archiv wählen', cs_uploaded_wait: 'Hochgeladen. Paperflow bietet es für dieses Feld an, sobald es einsortiert ist.',
      cs_arrival: 'Neues Dokument für „{label}“', cs_arrival_use: 'Für dieses Feld verwenden', cs_arrival_no: 'Nicht jetzt',
      cs_slot_pick: 'Dokument wählen', cs_slot_pick_sub: 'Für „{label}“', cs_slot_search: 'Im Archiv suchen', cs_slot_none: 'Keine Dokumente gefunden', cs_slot_clear: 'Aus dem Feld nehmen', cs_slot_skip: 'Nicht nötig', cs_slot_unskip: 'Doch nötig',
      cs_checklist: 'Checkliste', cs_add_item: 'Punkt hinzufügen', cs_item_label: 'Punkt', cs_item_kind: 'Art', cs_kind_document: 'Dokument', cs_kind_task: 'Aufgabe', cs_item_type: 'Erwartete Dokumentart', cs_item_any: 'Jede Art',
      cs_item_due: 'Fällig am', cs_item_kw: 'Stichwörter (optional)', cs_item_kw_ph: 'Mietvertrag, Vertrag', cs_item_edit: 'Punkt bearbeiten', cs_item_delete: 'Punkt entfernen', cs_tick: 'Als erledigt markieren', cs_untick: 'Als offen markieren', cs_item_saved: 'Punkt gespeichert',
      cs_timeline: 'Verlauf', cs_today: 'Heute', cs_tl_empty: 'Im Verlauf ist noch nichts', cs_tl_deadline: 'Fällig: {label}', cs_tl_done: 'Erledigt: {label}',
      cs_note_add: 'Notiz hinzufügen', cs_note_ph2: 'Notiz für den Verlauf schreiben…', cs_note_delete: 'Notiz löschen', cs_note_date: 'Datum',
      cs_sys_created: 'Vorgang angelegt', cs_sys_closed: 'Vorgang abgeschlossen', cs_sys_reopened: 'Vorgang wieder geöffnet', cs_sys_dossier: 'Mappe erstellt',
      cs_documents: 'Dokumente', cs_docs_empty: 'Noch keine Dokumente', cs_docs_add: 'Dokumente hinzufügen', cs_remove_doc: 'Aus dem Vorgang nehmen', cs_removed: 'Aus dem Vorgang genommen. Das Dokument bleibt im Archiv.',
      cs_add_to_case: 'Zu Vorgang hinzufügen', cs_pick_case: 'Vorgang wählen', cs_pick_new: 'Neuer Vorgang…', cs_added_to: 'Zu „{title}“ hinzugefügt', cs_in_cases: 'In Vorgängen', cs_no_cases: 'In keinem Vorgang', cs_no_open_cases: 'Noch kein offener Vorgang',
      cs_dossier: 'Mappe', cs_dossier_sub: 'Ein ZIP mit den nummerierten Originalen und einem Index-PDF: Deckblatt, Inhalt, Checkliste und Verlauf.', cs_dossier_build: 'Mappe erstellen', cs_dossier_busy: 'Die Mappe wird gebunden…',
      cs_dossier_done: 'Mappe fertig: {n} Dokumente', cs_dossier_zip: 'ZIP herunterladen', cs_dossier_pdf: 'Zusammengeführtes PDF herunterladen', cs_dossier_info: '{n} Dokumente · {size} · {d}', cs_dossier_rebuild: 'Neu erstellen',
      cs_dossier_where: 'Gespeichert in deinen Dateien unter Paperflow/Cases', cs_dossier_empty: 'Zuerst Dokumente hinzufügen',
      cs_too_big_count: 'Zu viele Dateien für eine Mappe ({n}, Grenze {limit}). Nimm einige Dokumente heraus.', cs_too_big_size: 'Die Dokumente sind zusammen zu groß ({size}, Grenze {limit}).', cs_too_big_file: 'Eine Datei ist größer als {limit}.',
      cs_too_big_share: 'Die Mappe ist größer als {limit}: zu groß zum Teilen per Link.', cs_rate: 'Zu viele Exporte hintereinander. Versuche es in ein paar Minuten erneut.',
      cs_share: 'Nur lesend teilen', cs_share_days: 'Gültig für', cs_share_days_n: '{n} Tage', cs_share_pw: 'Passwort (optional)', cs_share_create: 'Link erstellen', cs_share_copy: 'Link kopieren', cs_share_copied: 'Link kopiert',
      cs_share_info: 'Ein Link nur zum Lesen mit Ablaufdatum. Wer den Link (und das Passwort) hat, kann das Mappen-ZIP herunterladen, etwa deine Steuerberatung oder Versicherung.',
      cs_complete: 'Vollständig', cs_complete_sub: 'Alles ist beisammen. Erstelle die Mappe oder schließe den Vorgang ab.',
      cs_limit: 'Grenze erreicht', cs_gone: 'Diesen Vorgang gibt es nicht mehr', cs_invalid: 'Bitte die Eingabe prüfen',
      cs_pal_new: 'Neuer Vorgang', cs_pal_new_d: 'Mit einer Vorlage starten: Umzug, Auto, Schaden, Steuererklärung…', cs_pal_cases: 'Vorgänge', cs_pal_cases_d: 'Alle Vorgänge und was fehlt', cs_pal_open: 'Vorgang öffnen', cs_sheet_hint: 'Zu einem Vorgang hinzufügen',
      kind_case: 'Vorgang-Aufgabe', pl_g_cases: 'Vorgänge'
    },
    it: {
      cs_title: 'Pratiche', cs_sub: 'Tutto su un evento in un unico posto: documenti, cosa manca ancora, scadenze e un fascicolo da consegnare.', cs_seg_docs: 'Documenti', cs_seg_cases: 'Pratiche', cs_seg_aria: 'Vista archivio',
      cs_new: 'Nuova pratica', cs_empty: 'Ancora nessuna pratica', cs_empty_text: 'Una pratica raccoglie tutto su un trasloco, un\'auto, un sinistro o la dichiarazione dei redditi. Scegli un modello e Paperflow trova ciò che hai già.',
      cs_open_n: '{n} aperte', cs_done_n: '{n} chiuse', cs_filter_open: 'Aperte', cs_filter_done: 'Chiuse', cs_progress: '{done} di {total}', cs_progress_aria: '{done} di {total} voci completate',
      cs_missing: 'Manca', cs_missing_more: '+{n} altre', cs_all_there: 'C\'è tutto', cs_next: 'Prossima: {label}', cs_updated: 'Aggiornata {d}', cs_docs_n: '{n} documenti', cs_no_deadline: 'Nessuna scadenza',
      cs_disclaimer: 'Le liste sono indicative e non costituiscono consulenza legale. Le regole cambiano da paese a paese e da caso a caso.',
      cs_tpl_title: 'Avvia una nuova pratica', cs_tpl_sub: 'Scegli un modello. Potrai modificare ogni voce in seguito.', cs_tpl_items: '{n} voci', cs_tpl_docs: '{n} documenti', cs_tpl_tasks: '{n} attività',
      cs_name: 'Titolo', cs_name_ph: 'es. Trasloco in via Roma', cs_start: 'Data di riferimento', cs_start_help: 'Le scadenze sono calcolate rispetto a essa: data del trasloco, del danno, di inizio.', cs_create: 'Crea pratica', cs_back_tpl: 'Altro modello',
      cs_color: 'Colore', cs_icon: 'Icona', cs_note: 'Nota', cs_note_ph: 'Note libere, solo testo', cs_edit: 'Modifica pratica', cs_save: 'Salva', cs_saved: 'Pratica salvata',
      cs_close_case: 'Chiudi pratica', cs_reopen: 'Riapri', cs_closed_toast: 'Pratica chiusa. Le sue attività sono uscite da calendario e radar.', cs_reopened_toast: 'Pratica riaperta',
      cs_delete: 'Elimina pratica', cs_delete_title: 'Eliminare questa pratica?', cs_delete_text: 'Lista, note e cronologia vengono rimosse. I tuoi documenti restano nell\'archivio.', cs_deleted: 'Pratica eliminata. I tuoi documenti non sono stati toccati.',
      cs_back: 'Tutte le pratiche', cs_status_done: 'Chiusa', cs_status_open: 'Aperta',
      cs_found: 'Trovati {n} su {total} nel tuo archivio', cs_found_none: 'Ancora nulla trovato', cs_found_sub: 'Paperflow propone documenti per le voci aperte. Nulla viene aggiunto senza la tua conferma.', cs_search_again: 'Cerca di nuovo',
      cs_accept_all: 'Aggiungi tutti ({n})', cs_accept: 'Aggiungi', cs_other: 'Altri', cs_added: '{n} aggiunti alla pratica', cs_undone: 'Annullato', cs_why: 'Per',
      cs_conf_high: 'Molto probabile', cs_conf_medium: 'Probabile', cs_conf_low: 'Forse', cs_reason_type: 'tipo', cs_reason_keyword: 'titolo', cs_reason_sender: 'mittente', cs_reason_date: 'data', cs_reason_amount: 'importo', cs_reason_case: 'pratica',
      cs_scan_upload: 'Scansiona / Carica', cs_scan: 'Scansiona', cs_upload: 'Carica', cs_choose: 'Scegli dall\'archivio', cs_uploaded_wait: 'Caricato. Paperflow lo propone per questa voce non appena è smistato.',
      cs_arrival: 'Nuovo documento per «{label}»', cs_arrival_use: 'Usa per questa voce', cs_arrival_no: 'Non ora',
      cs_slot_pick: 'Scegli un documento', cs_slot_pick_sub: 'Per «{label}»', cs_slot_search: 'Cerca nell\'archivio', cs_slot_none: 'Nessun documento trovato', cs_slot_clear: 'Togli dalla voce', cs_slot_skip: 'Non serve', cs_slot_unskip: 'Serve comunque',
      cs_checklist: 'Lista', cs_add_item: 'Aggiungi voce', cs_item_label: 'Voce', cs_item_kind: 'Tipo di voce', cs_kind_document: 'Documento', cs_kind_task: 'Attività', cs_item_type: 'Tipo atteso', cs_item_any: 'Qualsiasi tipo',
      cs_item_due: 'Scadenza', cs_item_kw: 'Parole chiave (facoltativo)', cs_item_kw_ph: 'contratto, affitto', cs_item_edit: 'Modifica voce', cs_item_delete: 'Rimuovi voce', cs_tick: 'Segna come fatta', cs_untick: 'Segna come aperta', cs_item_saved: 'Voce salvata',
      cs_timeline: 'Cronologia', cs_today: 'Oggi', cs_tl_empty: 'Ancora nulla nella cronologia', cs_tl_deadline: 'Scade: {label}', cs_tl_done: 'Fatto: {label}',
      cs_note_add: 'Aggiungi nota', cs_note_ph2: 'Scrivi una nota per la cronologia…', cs_note_delete: 'Elimina nota', cs_note_date: 'Data',
      cs_sys_created: 'Pratica creata', cs_sys_closed: 'Pratica chiusa', cs_sys_reopened: 'Pratica riaperta', cs_sys_dossier: 'Fascicolo creato',
      cs_documents: 'Documenti', cs_docs_empty: 'Ancora nessun documento', cs_docs_add: 'Aggiungi documenti', cs_remove_doc: 'Togli dalla pratica', cs_removed: 'Tolto dalla pratica. Il documento resta nell\'archivio.',
      cs_add_to_case: 'Aggiungi a pratica', cs_pick_case: 'Scegli una pratica', cs_pick_new: 'Nuova pratica…', cs_added_to: 'Aggiunto a «{title}»', cs_in_cases: 'Nelle pratiche', cs_no_cases: 'In nessuna pratica', cs_no_open_cases: 'Ancora nessuna pratica aperta',
      cs_dossier: 'Fascicolo', cs_dossier_sub: 'Uno ZIP con gli originali numerati e un PDF indice: copertina, sommario, lista e cronologia.', cs_dossier_build: 'Crea fascicolo', cs_dossier_busy: 'Rilego il fascicolo…',
      cs_dossier_done: 'Fascicolo pronto: {n} documenti', cs_dossier_zip: 'Scarica ZIP', cs_dossier_pdf: 'Scarica PDF unito', cs_dossier_info: '{n} documenti · {size} · {d}', cs_dossier_rebuild: 'Crea di nuovo',
      cs_dossier_where: 'Salvato nei tuoi file in Paperflow/Cases', cs_dossier_empty: 'Aggiungi prima dei documenti',
      cs_too_big_count: 'Troppi file per un fascicolo ({n}, limite {limit}). Togli qualche documento.', cs_too_big_size: 'I documenti insieme sono troppo grandi ({size}, limite {limit}).', cs_too_big_file: 'Un file supera {limit}.',
      cs_too_big_share: 'Il fascicolo supera {limit}: troppo grande per essere condiviso con un link.', cs_rate: 'Troppe esportazioni di fila. Riprova tra qualche minuto.',
      cs_share: 'Condividi in sola lettura', cs_share_days: 'Valido per', cs_share_days_n: '{n} giorni', cs_share_pw: 'Password (facoltativa)', cs_share_create: 'Crea link', cs_share_copy: 'Copia link', cs_share_copied: 'Link copiato',
      cs_share_info: 'Un link in sola lettura con scadenza. Chi ha il link (e la password) può scaricare lo ZIP del fascicolo, ad esempio il commercialista o l\'assicurazione.',
      cs_complete: 'Completa', cs_complete_sub: 'È tutto raccolto. Crea il fascicolo o chiudi la pratica.',
      cs_limit: 'Limite raggiunto', cs_gone: 'Questa pratica non esiste più', cs_invalid: 'Controlla i dati inseriti',
      cs_pal_new: 'Nuova pratica', cs_pal_new_d: 'Parti da un modello: trasloco, auto, sinistro, dichiarazione…', cs_pal_cases: 'Pratiche', cs_pal_cases_d: 'Tutte le pratiche e cosa manca', cs_pal_open: 'Apri pratica', cs_sheet_hint: 'Aggiungi a una pratica',
      kind_case: 'Attività pratica', pl_g_cases: 'Pratiche'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(CS.STRINGS).forEach(function (l) { Object.assign(S[l], CS.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers (no DOM) */
  function dayNumber(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; }
  CS.days = function (iso, today) { var a = dayNumber(iso), b = dayNumber(today); return a == null || b == null ? null : a - b; };
  CS.hex = function (c) { return CS.COLORS[c] || CS.COLORS.violet; };
  CS.icon = function (n) { return CS.ICONS.indexOf(n) >= 0 ? n : 'folder'; };
  CS.hashFor = function (id) { return '#case/' + (parseInt(id, 10) || 0); };
  /* 0..100, never more, never NaN */
  CS.pct = function (done, total) { done = +done || 0; total = +total || 0; return total <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(done * 100 / total))); };
  /* the progress ring: stroke-dasharray for a circle of radius r */
  CS.ring = function (done, total, r) { var c = 2 * Math.PI * r, f = (+total > 0) ? Math.max(0, Math.min(1, (+done || 0) / +total)) : 0; return { circ: Math.round(c * 100) / 100, dash: Math.round(c * f * 100) / 100, pct: CS.pct(done, total) }; };
  CS.complete = function (p) { return !!p && p.total > 0 && p.done >= p.total; };
  /* 'filled' (document in the slot), 'skipped' (ticked without a document), 'missing', 'task', 'taskdone' */
  CS.slotState = function (it) {
    if (!it) { return 'missing'; }
    if (it.kind === 'task') { return it.done ? 'taskdone' : 'task'; }
    if (it.docId != null || (it.doc && it.doc.id)) { return 'filled'; }
    return it.done ? 'skipped' : 'missing';
  };
  CS.isOpenItem = function (it) { var s = CS.slotState(it); return s === 'missing' || s === 'task'; };
  /* due state of an item: {days, urgency} or null */
  CS.dueState = function (due, today) {
    var d = CS.days(due, today);
    if (d == null) { return null; }
    return { days: d, urgency: d < 0 ? 'overdue' : (d <= 3 ? 'urgent' : (d <= 14 ? 'soon' : 'later')) };
  };
  /* open cases first (most recently touched first), then the closed ones */
  CS.sort = function (list) {
    return (list || []).slice().sort(function (a, b) {
      var ao = a.status === 'open' ? 0 : 1, bo = b.status === 'open' ? 0 : 1;
      return ao - bo || (b.updated || 0) - (a.updated || 0) || (b.id || 0) - (a.id || 0);
    });
  };
  CS.counts = function (list) { var o = 0, d = 0; (list || []).forEach(function (c) { if (c.status === 'open') { o++; } else { d++; } }); return { open: o, done: d }; };
  /* "Found 5 of 9": the numbers shown above the proposals */
  CS.foundLine = function (sg) { return { n: (sg.found || 0) + (sg.filled || 0), found: sg.found || 0, total: sg.total || 0 }; };
  CS.confKey = function (c) { return c === 'high' ? 'cs_conf_high' : (c === 'medium' ? 'cs_conf_medium' : 'cs_conf_low'); };
  /* the timeline with a "today" marker between the past and the future (dates ascending; undated entries keep their place at the end) */
  CS.withToday = function (timeline, today) {
    var out = [], placed = false;
    (timeline || []).forEach(function (e) {
      if (!placed && e.date && e.date > today) { out.push({ kind: 'today', date: today }); placed = true; }
      out.push(e);
    });
    if (!placed) { out.push({ kind: 'today', date: today }); }
    return out;
  };
  /* a doc of the case list, for a short "what is it" line */
  CS.docLine = function (d) { return [d.correspondent, d.typeLabel].filter(Boolean).join(' · '); };
  /* what the user typed -> allowed pieces (the server validates again) */
  CS.cleanTitle = function (s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120); };
  /* the slot the user came from when uploading, kept for the session: {caseId, itemId, ts} */
  CS.pending = {
    KEY: 'pf-case-pending',
    set: function (store, caseId, itemId, ts) { try { store.setItem(CS.pending.KEY, JSON.stringify({ caseId: +caseId, itemId: itemId ? +itemId : null, ts: +ts })); } catch (e) { /* private mode */ } },
    get: function (store, caseId, now, maxAgeSec) {
      try {
        var v = JSON.parse(store.getItem(CS.pending.KEY) || 'null');
        if (!v || v.caseId !== +caseId || !(v.ts > 0) || now - v.ts > (maxAgeSec || 86400)) { return null; }
        return v;
      } catch (e) { return null; }
    },
    clear: function (store) { try { store.removeItem(CS.pending.KEY); } catch (e) { /* ignore */ } }
  };
  /* palette entries of the open cases */
  CS.paletteItems = function (cases, t) {
    return (cases || []).filter(function (c) { return c.status === 'open'; }).slice(0, 30).map(function (c) {
      return { id: 'case:' + c.id, group: 'cases', title: c.title, subtitle: t('cs_pal_open') + ' · ' + t('cs_progress', { done: c.progress ? c.progress.done : 0, total: c.progress ? c.progress.total : 0 }), icon: CS.icon(c.icon), keywords: 'case vorgang pratica ' + c.title };
    });
  };
  /* the limits message of a too_big answer */
  CS.tooBigKey = function (reason) { return reason === 'count' ? 'cs_too_big_count' : (reason === 'file' ? 'cs_too_big_file' : (reason === 'share' ? 'cs_too_big_share' : 'cs_too_big_size')); };

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = CS; } return; }

  /* ------------------------------------------------------------------ UI */
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var store = (function () { try { return root.sessionStorage; } catch (e) { return null; } })();
  var nowSec = function () { return Math.floor(Date.now() / 1000); };
  CS.list = null;

  function ico(name, size) { return PF.icon(CS.icon(name), size || 20); }
  function fail(c, e) {
    if (e && e.status === 404) { PF.toast(t('cs_gone'), null, null, 'err'); location.hash = '#cases'; return; }
    if (e && e.status === 429) { PF.toast(t('cs_rate'), null, null, 'err'); return; }
    if (e && e.status === 413 && e.data) { PF.toast(tooBig(e.data), null, null, 'err'); return; }
    if (e && e.status === 400) { PF.toast(((e.data && e.data.fields) || [''])[0] === 'limit' ? t('cs_limit') : t('cs_invalid'), null, null, 'err'); return; }
    if (c && c.fail) { c.fail(e); } else { PF.toast(t('err'), null, null, 'err'); }
  }
  function tooBig(d) {
    var big = d.reason === 'count';
    return t(CS.tooBigKey(d.reason), { n: d.actual, limit: big ? d.limit : PF.size(d.limit), size: PF.size(d.actual) });
  }
  function ring(done, total, size, stroke) {
    var r = (size - stroke) / 2, g = CS.ring(done, total, r), c = size / 2;
    var svg = PF.svg('svg', { viewBox: '0 0 ' + size + ' ' + size, width: size, height: size, class: 'pf-cs-ring' + (CS.complete({ done: done, total: total }) ? ' full' : ''), role: 'img', 'aria-label': t('cs_progress_aria', { done: done, total: total }) });
    svg.appendChild(PF.svg('circle', { cx: c, cy: c, r: r, class: 'pf-cs-ring-bg', 'stroke-width': stroke, fill: 'none' }));
    var arc = PF.svg('circle', { cx: c, cy: c, r: r, class: 'pf-cs-ring-arc', 'stroke-width': stroke, fill: 'none', 'stroke-linecap': 'round', transform: 'rotate(-90 ' + c + ' ' + c + ')', 'stroke-dasharray': g.dash + ' ' + g.circ });
    arc.style.setProperty('--circ', String(g.circ)); arc.style.setProperty('--dash', String(g.dash));
    svg.appendChild(arc);
    return svg;
  }
  function ringBox(done, total, size, stroke) {
    return h('div', { class: 'pf-cs-ringbox', style: { width: size + 'px', height: size + 'px' } }, ring(done, total, size, stroke), h('b', { class: 'pf-cs-ringnum', text: done + '/' + total }));
  }
  function seg(active) {
    var mk = function (id, key, hash) {
      return h('button', { type: 'button', role: 'tab', class: 'pf-cs-segbtn' + (active === id ? ' on' : ''), 'aria-selected': active === id ? 'true' : 'false', onclick: function () { if (active !== id) { location.hash = hash; } } }, h('span', { text: t(key) }));
    };
    return h('div', { class: 'pf-cs-seg', role: 'tablist', 'aria-label': t('cs_seg_aria') }, mk('docs', 'cs_seg_docs', '#archive'), mk('cases', 'cs_seg_cases', '#cases'));
  }
  CS.seg = seg;
  function disclaimer() { return h('p', { class: 'pf-cs-note', role: 'note' }, PF.icon('alert', 14), h('span', { text: t('cs_disclaimer') })); }
  function art(kind) {
    var s = PF.svg('svg', { viewBox: '0 0 200 130', class: 'pf-cs-art', 'aria-hidden': 'true' });
    s.appendChild(PF.svg('ellipse', { cx: 100, cy: 118, rx: 70, ry: 7, class: 'pf-cs-art-sh' }));
    s.appendChild(PF.svg('path', { d: 'M40 46h44l10 12h66a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6z', class: 'pf-cs-art-folder' }));
    s.appendChild(PF.svg('rect', { x: 62, y: 30, width: 56, height: 44, rx: 5, class: 'pf-cs-art-sheet a', transform: 'rotate(-6 90 52)' }));
    s.appendChild(PF.svg('rect', { x: 84, y: 26, width: 56, height: 44, rx: 5, class: 'pf-cs-art-sheet b', transform: 'rotate(5 110 48)' }));
    s.appendChild(PF.svg('path', { d: 'M40 70h140v46a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6z', class: 'pf-cs-art-front' }));
    if (kind === 'check') { s.appendChild(PF.svg('path', { d: 'M86 92l10 10 20-22', class: 'pf-cs-art-tick', fill: 'none' })); }
    return s;
  }
  function reload(c) { CS.list = null; return CS.load().then(function () { return c; }); }
  CS.load = function () {
    return PF.api('GET', '/api/cases').then(function (o) { CS.list = o; return o; });
  };
  CS.preload = function () { if (!CS.list) { CS.load().catch(function () {}); } return CS.list; };
  CS.cases = function () { return (CS.list && CS.list.cases) || []; };

  /* ---- create dialog: a template, a title and a reference date */
  CS.newDialog = function (c, opts) {
    opts = opts || {};
    var load = CS.list ? Promise.resolve(CS.list) : CS.load();
    load.then(function (o) {
      var chosen = null, titleIn, startIn, colorSel, iconSel, body = h('div', { class: 'pf-cs-newbody' });
      var m;
      var grid = function () {
        body.innerHTML = '';
        body.appendChild(h('p', { class: 'pf-sub', text: t('cs_tpl_sub') }));
        var g = h('div', { class: 'pf-cs-tpls', role: 'list' });
        o.templates.forEach(function (tp) {
          g.appendChild(h('button', { type: 'button', role: 'listitem', class: 'pf-cs-tpl', style: { '--c': CS.hex(tp.color) }, onclick: function () { chosen = tp; form(); } },
            h('span', { class: 'pf-cs-tpl-ico' }, ico(tp.icon, 22)), h('b', { text: tp.name }), h('small', { text: tp.desc }),
            tp.count ? h('em', { text: t('cs_tpl_items', { n: tp.count }) }) : null));
        });
        body.appendChild(g); body.appendChild(disclaimer());
      };
      var form = function () {
        body.innerHTML = '';
        titleIn = h('input', { type: 'text', class: 'pf-input', maxlength: o.limits.title, value: opts.title || '', placeholder: t('cs_name_ph'), 'aria-label': t('cs_name'), 'data-autofocus': '1' });
        startIn = h('input', { type: 'date', class: 'pf-input', value: o.today, 'aria-label': t('cs_start'), min: '1990-01-01', max: '2100-12-31' });
        var go = function () {
          var title = CS.cleanTitle(titleIn.value, o.limits.title);
          if (!title) { titleIn.focus(); titleIn.setAttribute('aria-invalid', 'true'); return; }
          create.disabled = true;
          PF.api('POST', '/api/cases', { title: title, template: chosen.key, start: startIn.value || null }).then(function (r) {
            CS.list = null; m.close();
            if (opts.onCreated) { opts.onCreated(r); } else { location.hash = CS.hashFor(r.case.id); }
          }).catch(function (e) { create.disabled = false; fail(c, e); });
        };
        titleIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        var create = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: go }, ico(chosen.icon, 16), h('span', { text: t('cs_create') }));
        body.appendChild(h('div', { class: 'pf-cs-chosen', style: { '--c': CS.hex(chosen.color) } }, h('span', { class: 'pf-cs-tpl-ico' }, ico(chosen.icon, 22)), h('div', null, h('b', { text: chosen.name }), h('small', { text: chosen.desc })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: grid, text: t('cs_back_tpl') })));
        body.appendChild(h('label', { class: 'pf-field' }, h('span', { text: t('cs_name') }), titleIn));
        body.appendChild(h('label', { class: 'pf-field' }, h('span', { text: t('cs_start') }), startIn, h('small', { class: 'pf-muted', text: t('cs_start_help') })));
        body.appendChild(disclaimer());
        body.appendChild(h('div', { class: 'pf-modal-actions' }, create));
        titleIn.focus();
      };
      m = PF.ws.modal({ title: t('cs_tpl_title'), cls: 'pf-cs-modal', body: body });
      if (opts.template) { chosen = o.templates.filter(function (x) { return x.key === opts.template; })[0]; }
      if (chosen) { form(); } else { grid(); }
    }).catch(function (e) { fail(c, e); });
  };

  /* ---- edit dialog */
  function editDialog(c, data, done) {
    var o = CS.list || { limits: { title: 120, note: 4000 } };
    var cs = data.case, color = cs.color, icon = cs.icon;
    var title = h('input', { type: 'text', class: 'pf-input', maxlength: 120, value: cs.title, 'aria-label': t('cs_name') });
    var note = h('textarea', { class: 'pf-input', rows: 4, maxlength: 4000, placeholder: t('cs_note_ph'), 'aria-label': t('cs_note') });
    note.value = cs.note || '';
    var start = h('input', { type: 'date', class: 'pf-input', value: cs.start || '', 'aria-label': t('cs_start') });
    var colors = h('div', { class: 'pf-cs-pick', role: 'radiogroup', 'aria-label': t('cs_color') }), icons = h('div', { class: 'pf-cs-pick', role: 'radiogroup', 'aria-label': t('cs_icon') });
    var paint = function () {
      colors.innerHTML = ''; icons.innerHTML = '';
      Object.keys(CS.COLORS).forEach(function (k) { colors.appendChild(h('button', { type: 'button', role: 'radio', class: 'pf-cs-sw' + (k === color ? ' on' : ''), 'aria-checked': k === color ? 'true' : 'false', 'aria-label': k, style: { '--c': CS.hex(k) }, onclick: function () { color = k; paint(); } })); });
      CS.ICONS.forEach(function (k) { icons.appendChild(h('button', { type: 'button', role: 'radio', class: 'pf-cs-ic' + (k === icon ? ' on' : ''), 'aria-checked': k === icon ? 'true' : 'false', 'aria-label': k, onclick: function () { icon = k; paint(); } }, PF.icon(k, 18))); });
    };
    paint();
    var m = PF.ws.modal({ title: t('cs_edit'), cls: 'pf-cs-modal', body: [h('label', { class: 'pf-field' }, h('span', { text: t('cs_name') }), title), h('label', { class: 'pf-field' }, h('span', { text: t('cs_note') }), note),
      h('label', { class: 'pf-field' }, h('span', { text: t('cs_start') }), start), h('div', { class: 'pf-field' }, h('span', { text: t('cs_color') }), colors), h('div', { class: 'pf-field' }, h('span', { text: t('cs_icon') }), icons)],
    actions: [h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('cancel'), onclick: function () { m.close(); } }),
      h('button', { type: 'button', class: 'pf-btn pf-btn-primary', text: t('cs_save'), onclick: function () {
        var ttl = CS.cleanTitle(title.value, 120);
        if (!ttl) { title.focus(); return; }
        PF.api('PUT', '/api/cases/' + cs.id, { title: ttl, note: note.value, color: color, icon: icon, start: start.value || null }).then(function (r) { CS.list = null; m.close(); PF.toast(t('cs_saved')); done(r); }).catch(function (e) { fail(c, e); });
      } })] });
  }

  /* ---- "Add to case": for one document or a selection */
  CS.addToCase = function (c, docIds, after) {
    docIds = (docIds || []).slice(0, 300);
    if (!docIds.length) { return; }
    var load = CS.list ? Promise.resolve(CS.list) : CS.load();
    load.then(function (o) {
      var open = CS.sort(o.cases).filter(function (x) { return x.status === 'open'; });
      var list = h('div', { class: 'pf-cs-pickcases', role: 'list' });
      var m;
      var attach = function (cs) {
        PF.api('POST', '/api/cases/' + cs.id + '/docs', { docIds: docIds }).then(function (r) {
          CS.list = null; m.close();
          PF.toast(t('cs_added_to', { title: cs.title }), t('undo'), function () { PF.api('POST', '/api/cases/' + cs.id + '/undo').then(function () { CS.list = null; PF.toast(t('cs_undone')); if (after) { after(); } }).catch(function (e) { fail(c, e); }); });
          if (after) { after(r); }
        }).catch(function (e) { fail(c, e); });
      };
      open.forEach(function (cs) {
        list.appendChild(h('button', { type: 'button', role: 'listitem', class: 'pf-cs-pickcase', 'data-autofocus': '1', style: { '--c': CS.hex(cs.color) }, onclick: function () { attach(cs); } },
          h('span', { class: 'pf-cs-tpl-ico' }, ico(cs.icon, 18)), h('b', { text: cs.title }), h('small', { text: t('cs_progress', { done: cs.progress.done, total: cs.progress.total }) })));
      });
      if (!open.length) { list.appendChild(h('p', { class: 'pf-muted', text: t('cs_no_open_cases') })); }
      list.appendChild(h('button', { type: 'button', role: 'listitem', class: 'pf-cs-pickcase new', onclick: function () {
        m.close();
        CS.newDialog(c, { onCreated: function (r) { PF.api('POST', '/api/cases/' + r.case.id + '/docs', { docIds: docIds }).then(function () { CS.list = null; location.hash = CS.hashFor(r.case.id); }).catch(function (e) { fail(c, e); }); } });
      } }, h('span', { class: 'pf-cs-tpl-ico' }, PF.icon('plus', 18)), h('b', { text: t('cs_pick_new') })));
      m = PF.ws.modal({ title: t('cs_add_to_case'), cls: 'pf-cs-modal', body: [list] });
    }).catch(function (e) { fail(c, e); });
  };

  /* ---- the cases of one document, shown in the document view */
  CS.docBlock = function (c, docId) {
    var box = h('section', { class: 'pf-cs-docblock' });
    var paint = function (cases) {
      box.innerHTML = '';
      box.appendChild(h('h3', { text: t('cs_in_cases') }));
      var row = h('div', { class: 'pf-cs-chips' });
      cases.forEach(function (cs) { row.appendChild(h('a', { class: 'pf-cs-chip', href: CS.hashFor(cs.id), style: { '--c': CS.hex(cs.color) } }, ico(cs.icon, 14), h('span', { text: cs.title }))); });
      if (!cases.length) { row.appendChild(h('span', { class: 'pf-muted', text: t('cs_no_cases') })); }
      row.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { CS.addToCase(c, [docId], function () { refresh(); }); } }, PF.icon('folder', 14), h('span', { text: t('cs_add_to_case') })));
      box.appendChild(row);
    };
    var refresh = function () { PF.api('GET', '/api/cases/doc/' + docId).then(function (r) { paint(r.cases); }).catch(function () { box.remove(); }); };
    refresh();
    return box;
  };

  /* ================================================================== overview */
  PF.views.cases = function (host, c, sub) {
    host.innerHTML = '';
    var filter = 'open';
    var wrap = h('div', { class: 'pf-cs' });
    host.appendChild(wrap);
    wrap.appendChild(seg('cases'));
    var head = h('div', { class: 'pf-sec-head' }, h('div', null, h('h2', { text: t('cs_title') }), h('p', { class: 'pf-sub', text: t('cs_sub') })),
      h('div', { class: 'pf-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { CS.newDialog(c); } }, PF.icon('plus', 16), h('span', { text: t('cs_new') }))));
    wrap.appendChild(head);
    var filters = h('div', { class: 'pf-cs-filter', role: 'group', 'aria-label': t('cs_title') });
    var grid = h('div', { class: 'pf-cs-grid', 'aria-live': 'polite' });
    wrap.appendChild(filters); wrap.appendChild(grid);
    wrap.appendChild(disclaimer());
    for (var i = 0; i < 3; i++) { grid.appendChild(h('div', { class: 'pf-skel pf-cs-skel' })); }
    var cardOf = function (cs) {
      var p = cs.progress, full = CS.complete(p);
      var next = cs.next ? CS.dueState(cs.next.date, CS.list.today) : null;
      var miss = h('div', { class: 'pf-cs-miss' });
      if (cs.status === 'open') {
        if (cs.missingCount) {
          miss.appendChild(h('span', { class: 'pf-cs-misslbl', text: t('cs_missing') }));
          cs.missing.forEach(function (m) { miss.appendChild(h('span', { class: 'pf-cs-chip miss', text: m.label })); });
          if (cs.missingCount > cs.missing.length) { miss.appendChild(h('span', { class: 'pf-cs-chip more', text: t('cs_missing_more', { n: cs.missingCount - cs.missing.length }) })); }
        } else { miss.appendChild(h('span', { class: 'pf-cs-chip ok' }, PF.icon('check', 13), h('span', { text: t('cs_all_there') }))); }
      } else { miss.appendChild(h('span', { class: 'pf-cs-chip' }, PF.icon('lock', 13), h('span', { text: t('cs_status_done') }))); }
      var nextLine = cs.status === 'open' ? h('div', { class: 'pf-cs-next' + (next ? ' u-' + next.urgency : '') }, PF.icon('calendar', 14),
        h('span', { text: cs.next ? t('cs_next', { label: cs.next.label }) + ' · ' + (next.days === 0 ? t('rd_today') : (next.days === 1 ? t('rd_tomorrow') : (next.days > 0 ? t('rd_in', { n: next.days }) : t('rd_ago', { n: -next.days })))) : t('cs_no_deadline') })) : null;
      return h('a', { class: 'pf-cs-card' + (cs.status !== 'open' ? ' closed' : '') + (full ? ' full' : ''), href: CS.hashFor(cs.id), style: { '--c': CS.hex(cs.color) }, 'aria-label': cs.title + ', ' + t('cs_progress', { done: p.done, total: p.total }) },
        h('div', { class: 'pf-cs-card-top' }, ringBox(p.done, p.total, 64, 7), h('div', { class: 'pf-cs-card-title' }, h('span', { class: 'pf-cs-tpl-ico' }, ico(cs.icon, 16)), h('b', { text: cs.title }),
          h('small', { class: 'pf-muted', text: t('cs_docs_n', { n: cs.docs }) + ' · ' + t('cs_updated', { d: PF.date(new Date(cs.updated * 1000).toISOString().slice(0, 10), 'short') }) }))),
        miss, nextLine);
    };
    var paint = function () {
      var o = CS.list, cnt = CS.counts(o.cases);
      filters.innerHTML = '';
      [['open', 'cs_filter_open', cnt.open], ['done', 'cs_filter_done', cnt.done]].forEach(function (f) {
        filters.appendChild(h('button', { type: 'button', class: 'pf-chip' + (filter === f[0] ? ' on' : ''), 'aria-pressed': filter === f[0] ? 'true' : 'false', onclick: function () { filter = f[0]; paint(); } }, h('span', { text: t(f[1]) }), h('b', { text: String(f[2]) })));
      });
      grid.innerHTML = '';
      var list = CS.sort(o.cases).filter(function (x) { return (x.status === 'open') === (filter === 'open'); });
      if (!list.length) {
        grid.appendChild(h('div', { class: 'pf-cs-empty' }, art(), h('h3', { text: o.cases.length ? (filter === 'open' ? t('cs_all_there') : t('cs_docs_empty')) : t('cs_empty') }), o.cases.length ? null : h('p', { class: 'pf-muted', text: t('cs_empty_text') }),
          filter === 'open' ? h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { CS.newDialog(c); } }, PF.icon('plus', 16), h('span', { text: t('cs_new') })) : null));
        return;
      }
      list.forEach(function (cs, i) { var el = cardOf(cs); el.style.setProperty('--i', String(Math.min(i, 10))); grid.appendChild(el); });
    };
    CS.load().then(function () {
      paint();
      if (sub === 'new') { history.replaceState(null, '', '#cases'); CS.newDialog(c); }
    }).catch(function (e) { grid.innerHTML = ''; fail(c, e); });
  };

  /* ================================================================== one case */
  PF.views.case = function (host, c, id) {
    host.innerHTML = '';
    var wrap = h('div', { class: 'pf-cs pf-cs-page' });
    host.appendChild(wrap);
    var D = null, sg = null, arrivalTimer = null, polls = 0, building = false;
    var stop = function () { if (arrivalTimer) { clearInterval(arrivalTimer); arrivalTimer = null; } };
    root.addEventListener('hashchange', stop, { once: true });
    var act = function (p, then) { return p.then(function (r) { D = r; then && then(r); paint(); return r; }).catch(function (e) { fail(c, e); }); };
    var loadSug = function () {
      if (!D || D.case.status !== 'open') { sg = null; return Promise.resolve(); }
      return PF.api('GET', '/api/cases/' + id + '/suggestions').then(function (r) { sg = r; paint(); }).catch(function () { sg = null; });
    };
    var open = function () { return PF.api('GET', '/api/cases/' + id).then(function (r) { D = r; paint(); return loadSug(); }).then(checkArrivals).catch(function (e) { fail(c, e); }); };

    /* the document that arrived after "Scan / Upload": offered for the slot, confirmed by the user */
    var arrival = null;
    var checkArrivals = function () {
      var pend = store ? CS.pending.get(store, id, nowSec()) : null;
      if (!pend || !D || D.case.status !== 'open') { return Promise.resolve(); }
      return PF.api('GET', '/api/cases/' + id + '/arrivals?since=' + pend.ts + (pend.itemId ? '&slot=' + pend.itemId : '')).then(function (r) {
        var a = r.arrivals && r.arrivals[0];
        if (a && (!arrival || arrival.doc.id !== a.doc.id)) { arrival = a; paint(); }
        else if (!a) { arrival = null; }
      }).catch(function () {});
    };
    var watch = function () {
      stop(); polls = 0;
      arrivalTimer = setInterval(function () { polls++; if (polls > 40 || document.hidden) { if (polls > 40) { stop(); } return; } checkArrivals(); }, 5000);
    };
    var upload = function (it) {
      var inp = h('input', { type: 'file', multiple: false, accept: '.pdf,.jpg,.jpeg,.png,.tif,.tiff,.webp,.heic,.heif', style: { display: 'none' } });
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; inp.remove();
        if (!f) { return; }
        var d = c.S.data;
        PF.upload(d.davRoot, d.settings.inbox, f).then(function () {
          if (store) { CS.pending.set(store, id, it.id, nowSec() - 5); }
          PF.toast(t('cs_uploaded_wait'), t('nav_inbox'), function () { c.go('inbox'); });
          watch();
        }).catch(function (e) { fail(c, e); });
      });
      document.body.appendChild(inp); inp.click();
    };

    var confirmArrival = function (yes) {
      var a = arrival; arrival = null;
      if (store) { CS.pending.clear(store); }
      if (!yes || !a) { paint(); return; }
      act(PF.api('POST', '/api/cases/' + id + '/docs', { docIds: [a.doc.id], itemId: a.itemId }), function () { slotPop(a.itemId); PF.toast(t('cs_added', { n: 1 }), t('undo'), doUndo); loadSug(); });
    };
    var slotPop = function (itemId) { setTimeout(function () { var el = wrap.querySelector('[data-item="' + itemId + '"]'); if (el) { el.classList.add('pop'); setTimeout(function () { el.classList.remove('pop'); }, 900); } }, 30); };
    var doUndo = function () { act(PF.api('POST', '/api/cases/' + id + '/undo'), function () { PF.toast(t('cs_undone')); loadSug(); }); };

    /* ---- pick a document for one slot from the archive */
    var pickDoc = function (it) {
      var q = h('input', { type: 'search', class: 'pf-input', placeholder: t('cs_slot_search'), 'aria-label': t('cs_slot_search'), 'data-autofocus': '1' });
      var list = h('div', { class: 'pf-cs-pickdocs', role: 'list' });
      var m, timer;
      var paintList = function (docs) {
        list.innerHTML = '';
        if (!docs.length) { list.appendChild(h('p', { class: 'pf-muted', text: t('cs_slot_none') })); return; }
        docs.slice(0, 30).forEach(function (d) {
          list.appendChild(h('button', { type: 'button', role: 'listitem', class: 'pf-cs-pickdoc', onclick: function () { m.close(); act(PF.api('POST', '/api/cases/' + id + '/docs', { docIds: [d.id], itemId: it.id }), function () { slotPop(it.id); PF.toast(t('cs_added', { n: 1 }), t('undo'), doUndo); loadSug(); }); } },
            h('b', { text: d.correspondent || d.name }), h('small', { text: [PF.typeLabel(d.type), d.date ? PF.date(d.date) : ''].filter(Boolean).join(' · ') })));
        });
      };
      var run = function () {
        var term = q.value.trim().toLowerCase();
        PF.api('GET', '/api/docs?status=filed').then(function (r) {
          var all = (r.docs || []).slice();
          if (term) { all = all.filter(function (d) { return ((d.correspondent || '') + ' ' + (d.name || '') + ' ' + (d.title || '') + ' ' + (d.type || '')).toLowerCase().indexOf(term) >= 0; }); }
          else if (it.type) { all = all.filter(function (d) { return d.type === it.type; }).concat(all.filter(function (d) { return d.type !== it.type; })); }
          paintList(all);
        }).catch(function () { paintList([]); });
      };
      q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 150); });
      m = PF.ws.modal({ title: t('cs_slot_pick'), sub: t('cs_slot_pick_sub', { label: it.label }), cls: 'pf-cs-modal', body: [q, list] });
      run();
    };

    /* ---- item editor */
    var itemDialog = function (it) {
      var types = PF.allTypes ? PF.allTypes() : CS.TYPES;
      var label = h('input', { type: 'text', class: 'pf-input', maxlength: 160, value: it ? it.label : '', 'aria-label': t('cs_item_label'), 'data-autofocus': '1' });
      var kind = h('select', { class: 'pf-input', 'aria-label': t('cs_item_kind') }, h('option', { value: 'document', text: t('cs_kind_document') }), h('option', { value: 'task', text: t('cs_kind_task') }));
      kind.value = it ? it.kind : 'document';
      var type = h('select', { class: 'pf-input', 'aria-label': t('cs_item_type') }, h('option', { value: '', text: t('cs_item_any') }));
      types.forEach(function (k) { type.appendChild(h('option', { value: k, text: PF.typeLabel(k) })); });
      type.value = it && it.type ? it.type : '';
      var due = h('input', { type: 'date', class: 'pf-input', value: it && it.due ? it.due : '', 'aria-label': t('cs_item_due') });
      var kw = h('input', { type: 'text', class: 'pf-input', maxlength: 200, value: it ? it.keywords || '' : '', placeholder: t('cs_item_kw_ph'), 'aria-label': t('cs_item_kw') });
      var m = PF.ws.modal({ title: it ? t('cs_item_edit') : t('cs_add_item'), cls: 'pf-cs-modal', body: [h('label', { class: 'pf-field' }, h('span', { text: t('cs_item_label') }), label), h('label', { class: 'pf-field' }, h('span', { text: t('cs_item_kind') }), kind),
        h('label', { class: 'pf-field' }, h('span', { text: t('cs_item_type') }), type), h('label', { class: 'pf-field' }, h('span', { text: t('cs_item_due') }), due), h('label', { class: 'pf-field' }, h('span', { text: t('cs_item_kw') }), kw)],
      actions: [it ? h('button', { type: 'button', class: 'pf-btn pf-btn-danger', text: t('cs_item_delete'), onclick: function () { m.close(); act(PF.api('DELETE', '/api/cases/' + id + '/items/' + it.id), function () { loadSug(); }); } }) : null,
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', text: t('cs_save'), onclick: function () {
          var l = CS.cleanTitle(label.value, 160);
          if (!l) { label.focus(); return; }
          var body = { label: l, kind: kind.value, type: kind.value === 'document' && type.value ? type.value : '', due: due.value || '', keywords: kw.value };
          m.close();
          act(it ? PF.api('PUT', '/api/cases/' + id + '/items/' + it.id, body) : PF.api('POST', '/api/cases/' + id + '/items', body), function () { PF.toast(t('cs_item_saved')); loadSug(); });
        } })] });
    };

    var proposalFor = function (itemId) { return sg && sg.proposals ? sg.proposals.filter(function (p) { return p.itemId === itemId; })[0] : null; };
    var accept = function (pairs) {
      PF.api('POST', '/api/cases/' + id + '/fill', { pairs: pairs }).then(function (r) {
        D = r; paint(); pairs.forEach(function (p) { slotPop(p.itemId); });
        var full = CS.complete(r.progress);
        if (full) { PF.confetti(null, null, 60); }
        PF.toast(t('cs_added', { n: pairs.length }), t('undo'), doUndo);
        loadSug();
      }).catch(function (e) { fail(c, e); loadSug(); });
    };

    /* ---- slots */
    var slot = function (it) {
      var st = CS.slotState(it), p = st === 'missing' ? proposalFor(it.id) : null, due = it.due ? CS.dueState(it.due, D.today) : null;
      var closed = D.case.status !== 'open';
      var el = h('li', { class: 'pf-cs-slot s-' + st + (p ? ' has-sug' : ''), 'data-item': String(it.id) });
      var left;
      if (it.kind === 'task') {
        left = h('button', { type: 'button', class: 'pf-cs-tick' + (it.done ? ' on' : ''), role: 'checkbox', 'aria-checked': it.done ? 'true' : 'false', 'aria-label': it.done ? t('cs_untick') : t('cs_tick'), disabled: closed,
          onclick: function () { act(PF.api('PUT', '/api/cases/' + id + '/items/' + it.id, { done: !it.done }), function (r) { if (CS.complete(r.progress)) { PF.confetti(null, null, 50); } }); } }, PF.icon('check', 16));
      } else if (st === 'filled') {
        var d = it.doc;
        left = d && d.thumbUrl ? h('button', { type: 'button', class: 'pf-cs-thumb', 'aria-label': d.title || d.correspondent || d.name, onclick: function () { c.openDoc(d.id); } }, h('img', { src: d.thumbUrl, alt: '', loading: 'lazy' }))
          : h('button', { type: 'button', class: 'pf-cs-thumb ph', 'aria-label': (d && (d.correspondent || d.name)) || '', onclick: function () { if (d) { c.openDoc(d.id); } } }, PF.icon('file', 20));
      } else if (st === 'skipped') { left = h('span', { class: 'pf-cs-tick on skip', 'aria-hidden': 'true' }, PF.icon('check', 16)); } else { left = h('span', { class: 'pf-cs-hole', 'aria-hidden': 'true' }, PF.icon('file', 18)); }
      var main = h('div', { class: 'pf-cs-slot-main' }, h('b', { class: 'pf-cs-slot-label', text: it.label }));
      if (st === 'filled' && it.doc) { main.appendChild(h('span', { class: 'pf-cs-slot-doc' }, h('span', { text: it.doc.correspondent || it.doc.name }), it.doc.date ? h('small', { class: 'pf-muted', text: PF.date(it.doc.date) }) : null)); }
      if (due) { main.appendChild(h('small', { class: 'pf-cs-due u-' + due.urgency }, PF.icon('calendar', 12), h('span', { text: PF.date(it.due, 'short') + ' · ' + (due.days === 0 ? t('rd_today') : (due.days === 1 ? t('rd_tomorrow') : (due.days > 0 ? t('rd_in', { n: due.days }) : t('rd_ago', { n: -due.days })))) }))); }
      el.appendChild(left); el.appendChild(main);
      var actions = h('div', { class: 'pf-cs-slot-act' });
      if (!closed) {
        if (st === 'missing') {
          if (p) {
            actions.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', onclick: function () { accept([{ itemId: it.id, docId: p.docId }]); } }, PF.icon('check', 14), h('span', { text: t('cs_accept') })));
          }
          actions.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s' + (p ? '' : ' pf-btn-primary'), onclick: function () { upload(it); } }, PF.icon('upload', 14), h('span', { text: t('cs_scan_upload') })));
          actions.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { pickDoc(it); } }, PF.icon('search', 14), h('span', { text: t('cs_choose') })));
        } else if (st === 'filled') {
          actions.appendChild(h('button', { type: 'button', class: 'pf-icon-btn', title: t('cs_slot_clear'), 'aria-label': t('cs_slot_clear'), onclick: function () { act(PF.api('PUT', '/api/cases/' + id + '/items/' + it.id, { docId: null }), function () { loadSug(); }); } }, PF.icon('undo', 16)));
        } else if (st === 'skipped') {
          actions.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', text: t('cs_slot_unskip'), onclick: function () { act(PF.api('PUT', '/api/cases/' + id + '/items/' + it.id, { done: false }), function () { loadSug(); }); } }));
        }
        if (st === 'missing') { actions.appendChild(h('button', { type: 'button', class: 'pf-icon-btn', title: t('cs_slot_skip'), 'aria-label': t('cs_slot_skip') + ': ' + it.label, onclick: function () { act(PF.api('PUT', '/api/cases/' + id + '/items/' + it.id, { done: true }), function () { loadSug(); }); } }, PF.icon('skip', 16))); }
        actions.appendChild(h('button', { type: 'button', class: 'pf-icon-btn', title: t('cs_item_edit'), 'aria-label': t('cs_item_edit') + ': ' + it.label, onclick: function () { itemDialog(it); } }, PF.icon('edit', 15)));
      }
      el.appendChild(actions);
      if (p) {
        var d2 = p.doc;
        el.appendChild(h('div', { class: 'pf-cs-sug', role: 'group', 'aria-label': t('cs_found_sub') },
          h('span', { class: 'pf-cs-conf c-' + p.confidence, text: t(CS.confKey(p.confidence)) }),
          h('span', { class: 'pf-cs-sug-doc' }, h('b', { text: d2.correspondent || d2.name }), h('small', { class: 'pf-muted', text: [d2.typeLabel, d2.date ? PF.date(d2.date) : '', d2.amount != null ? PF.money(d2.amount, d2.currency) : ''].filter(Boolean).join(' · ') })),
          h('small', { class: 'pf-muted pf-cs-why', text: t('cs_why') + ': ' + p.reasons.map(function (r) { return t('cs_reason_' + r); }).join(', ') })));
      }
      return el;
    };

    /* ---- timeline */
    var timeline = function () {
      var ul = h('ol', { class: 'pf-cs-tl' });
      var rows = CS.withToday(D.timeline, D.today);
      rows.forEach(function (e) {
        if (e.kind === 'today') { ul.appendChild(h('li', { class: 'pf-cs-tl-today', 'aria-label': t('cs_today') }, h('span', { text: t('cs_today') }))); return; }
        var text = e.kind === 'system' ? t('cs_sys_' + e.text) : (e.kind === 'deadline' ? t(e.done ? 'cs_tl_done' : 'cs_tl_deadline', { label: e.text }) : e.text);
        var icon = e.kind === 'doc' ? 'file' : (e.kind === 'deadline' ? 'calendar' : (e.kind === 'note' ? 'edit' : 'star'));
        var li = h('li', { class: 'pf-cs-tl-item k-' + e.kind + (e.done ? ' done' : '') + (e.date && e.date > D.today ? ' future' : '') },
          h('i', { class: 'pf-cs-tl-dot', 'aria-hidden': 'true' }, PF.icon(icon, 12)),
          h('div', { class: 'pf-cs-tl-body' }, h('time', { datetime: e.date || '', text: e.date ? PF.date(e.date, 'long') : '' }),
            e.kind === 'doc' && e.docId ? h('button', { type: 'button', class: 'pf-cs-tl-link', text: text, onclick: function () { c.openDoc(e.docId); } }) : h('span', { class: 'pf-cs-tl-text', text: text }),
            e.sub ? h('small', { class: 'pf-muted', text: e.sub }) : null));
        if (e.kind === 'note' && e.eventId && D.case.status === 'open') { li.querySelector('.pf-cs-tl-body').appendChild(h('button', { type: 'button', class: 'pf-icon-btn pf-cs-tl-x', title: t('cs_note_delete'), 'aria-label': t('cs_note_delete'), onclick: function () { act(PF.api('DELETE', '/api/cases/' + id + '/events/' + e.eventId)); } }, PF.icon('close', 13))); }
        ul.appendChild(li);
      });
      return ul;
    };

    /* ---- dossier */
    var buildDossier = function (btn) {
      if (building) { return; }
      building = true; paint();
      PF.api('POST', '/api/cases/' + id + '/dossier').then(function (r) {
        D = r; building = false; paint();
        var sealed = wrap.querySelector('.pf-cs-book'); if (sealed) { sealed.classList.add('closed'); }
        PF.toast(t('cs_dossier_done', { n: r.dossier ? r.dossier.count : 0 }));
      }).catch(function (e) { building = false; paint(); fail(c, e); });
    };
    var shareDialog = function () {
      var days = h('select', { class: 'pf-input', 'aria-label': t('cs_share_days') }, [7, 14, 30, 90].map(function (n) { return h('option', { value: String(n), text: t('cs_share_days_n', { n: n }) }); }));
      days.value = '14';
      var pw = h('input', { type: 'text', class: 'pf-input', maxlength: 100, autocomplete: 'off', placeholder: t('cs_share_pw'), 'aria-label': t('cs_share_pw') });
      var out = h('div', { class: 'pf-cs-shareout' });
      var m = PF.ws.modal({ title: t('cs_share'), sub: t('cs_share_info'), cls: 'pf-cs-modal', body: [h('label', { class: 'pf-field' }, h('span', { text: t('cs_share_days') }), days), h('label', { class: 'pf-field' }, h('span', { text: t('cs_share_pw') }), pw), out],
        actions: [h('button', { type: 'button', class: 'pf-btn pf-btn-primary', text: t('cs_share_create'), onclick: function (ev) {
          var b = ev.currentTarget; b.disabled = true;
          PF.api('POST', '/api/cases/' + id + '/share', { days: +days.value, password: pw.value }).then(function (r) {
            b.disabled = false; D = r; out.innerHTML = '';
            var url = r.share && r.share.url || '';
            var inp = h('input', { type: 'text', class: 'pf-input', readonly: true, value: url, 'aria-label': t('cs_share') });
            out.appendChild(inp); out.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s', text: t('cs_share_copy'), onclick: function () { inp.select(); try { navigator.clipboard.writeText(url); } catch (e) { document.execCommand('copy'); } PF.toast(t('cs_share_copied')); } }));
          }).catch(function (e) { b.disabled = false; fail(c, e); });
        } })] });
    };
    var dossierBox = function () {
      var dos = D.dossier, nd = D.docs.length;
      var box = h('section', { class: 'pf-cs-dossier pf-card' });
      var book = h('div', { class: 'pf-cs-book' + (dos && !building ? ' closed' : '') + (building ? ' busy' : ''), 'aria-hidden': 'true' }, h('i', { class: 'pf-cs-book-back' }), h('i', { class: 'pf-cs-book-pages' }), h('i', { class: 'pf-cs-book-cover' }, PF.icon('folder', 22)));
      var body = h('div', { class: 'pf-cs-dossier-body' }, h('h3', { text: t('cs_dossier') }), h('p', { class: 'pf-muted', text: building ? t('cs_dossier_busy') : t('cs_dossier_sub') }));
      var row = h('div', { class: 'pf-actions' });
      row.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: building || !nd, 'aria-busy': building ? 'true' : 'false', title: nd ? '' : t('cs_dossier_empty'), onclick: buildDossier }, PF.icon('download', 16), h('span', { text: dos ? t('cs_dossier_rebuild') : t('cs_dossier_build') })));
      if (dos && dos.zip) { row.appendChild(h('a', { class: 'pf-btn', href: PF.url('/api/cases/' + id + '/dossier/zip'), download: dos.zip.name }, PF.icon('archive', 16), h('span', { text: t('cs_dossier_zip') }))); }
      if (dos && dos.pdf) { row.appendChild(h('a', { class: 'pf-btn', href: PF.url('/api/cases/' + id + '/dossier/pdf'), download: dos.pdf.name }, PF.icon('file', 16), h('span', { text: t('cs_dossier_pdf') }))); }
      if (dos && dos.zip) { row.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: shareDialog }, PF.icon('send', 16), h('span', { text: t('cs_share') }))); }
      body.appendChild(row);
      if (dos) { body.appendChild(h('small', { class: 'pf-muted', text: t('cs_dossier_info', { n: dos.count, size: PF.size(dos.zip ? dos.zip.size : 0), d: PF.date(new Date(dos.created * 1000).toISOString().slice(0, 10)) }) + ' · ' + t('cs_dossier_where') })); }
      box.appendChild(book); box.appendChild(body);
      return box;
    };

    var paint = function () {
      var focus = document.activeElement && document.activeElement.closest && document.activeElement.closest('.pf-cs-page') ? document.activeElement : null;
      wrap.innerHTML = '';
      if (!D) { wrap.appendChild(h('div', { class: 'pf-skel pf-cs-skel' })); return; }
      var cs = D.case, closed = cs.status !== 'open', p = D.progress, full = CS.complete(p);
      wrap.style.setProperty('--c', CS.hex(cs.color));
      wrap.appendChild(h('a', { class: 'pf-cs-back', href: '#cases' }, PF.icon('arrowup', 14), h('span', { text: t('cs_back') })));
      /* header */
      var hd = h('header', { class: 'pf-cs-head' + (full ? ' full' : '') + (closed ? ' closed' : '') },
        ringBox(p.done, p.total, 96, 9),
        h('div', { class: 'pf-cs-head-main' },
          h('h2', null, h('span', { class: 'pf-cs-tpl-ico' }, ico(cs.icon, 20)), h('span', { text: cs.title })),
          h('p', { class: 'pf-muted' }, t('cs_progress', { done: p.done, total: p.total }) + ' · ' + (closed ? t('cs_status_done') : t('cs_status_open')) + (cs.start ? ' · ' + PF.date(cs.start) : '')),
          cs.note ? h('p', { class: 'pf-cs-notebox', text: cs.note }) : null),
        h('div', { class: 'pf-cs-head-act' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { editDialog(c, D, function (r) { D = r; paint(); }); } }, PF.icon('edit', 14), h('span', { text: t('cs_edit') })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { act(PF.api('POST', '/api/cases/' + id + '/status', { status: closed ? 'open' : 'done' }), function (r) { CS.list = null; PF.toast(closed ? t('cs_reopened_toast') : t('cs_closed_toast')); if (!closed) { sg = null; } else { loadSug(); } }); } }, PF.icon(closed ? 'refresh' : 'lock', 14), h('span', { text: closed ? t('cs_reopen') : t('cs_close_case') })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-danger', onclick: function () {
            PF.ws.confirm(t('cs_delete_title'), t('cs_delete_text'), t('cs_delete'), true).then(function (ok) { if (!ok) { return; } PF.api('DELETE', '/api/cases/' + id).then(function () { CS.list = null; PF.toast(t('cs_deleted')); location.hash = '#cases'; }).catch(function (e) { fail(c, e); }); });
          } }, PF.icon('trash', 14), h('span', { text: t('cs_delete') }))));
      wrap.appendChild(hd);
      if (full && !closed) { wrap.appendChild(h('div', { class: 'pf-cs-complete', role: 'status' }, PF.icon('check', 20), h('div', null, h('b', { text: t('cs_complete') }), h('small', { text: t('cs_complete_sub') })))); }
      /* an arrival after Scan / Upload */
      if (arrival) {
        wrap.appendChild(h('div', { class: 'pf-cs-arrival', role: 'alert' }, PF.icon('sparkle', 18), h('div', null, h('b', { text: t('cs_arrival', { label: arrival.label }) }), h('small', { class: 'pf-muted', text: CS.docLine(arrival.doc) })),
          h('div', { class: 'pf-actions' }, h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', text: t('cs_arrival_use'), onclick: function () { confirmArrival(true); } }), h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', text: t('cs_arrival_no'), onclick: function () { confirmArrival(false); } }))));
      }
      /* auto-fill banner */
      if (!closed && sg) {
        var line = CS.foundLine(sg);
        if (sg.proposals && sg.proposals.length) {
          wrap.appendChild(h('div', { class: 'pf-cs-banner' }, h('span', { class: 'pf-cs-banner-ico' }, PF.icon('sparkle', 20)), h('div', { class: 'pf-cs-banner-text' }, h('b', { text: t('cs_found', { n: line.n, total: line.total }) }), h('small', { text: t('cs_found_sub') })),
            h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { accept(sg.proposals.map(function (x) { return { itemId: x.itemId, docId: x.docId }; })); } }, PF.icon('check', 16), h('span', { text: sg.proposals.length > 1 ? t('cs_accept_all', { n: sg.proposals.length }) : t('cs_accept') }))));
        } else if (sg.open) {
          wrap.appendChild(h('div', { class: 'pf-cs-banner quiet' }, h('span', { class: 'pf-cs-banner-ico' }, PF.icon('search', 20)), h('div', { class: 'pf-cs-banner-text' }, h('b', { text: t('cs_found_none') })), h('button', { type: 'button', class: 'pf-btn pf-btn-s', text: t('cs_search_again'), onclick: loadSug })));
        }
      }
      /* two columns on wide screens: checklist + documents | timeline + dossier */
      var colL = h('div', { class: 'pf-cs-col' }), colR = h('div', { class: 'pf-cs-col' });
      var items = h('ul', { class: 'pf-cs-slots' });
      D.items.forEach(function (it) { items.appendChild(slot(it)); });
      var cl = h('section', { class: 'pf-cs-sec pf-card' }, h('div', { class: 'pf-cs-sec-head' }, h('h3', { text: t('cs_checklist') }), closed ? null : h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { itemDialog(null); } }, PF.icon('plus', 14), h('span', { text: t('cs_add_item') }))), items);
      if (!D.items.length) { cl.appendChild(h('div', { class: 'pf-cs-empty small' }, art(), h('p', { class: 'pf-muted', text: t('cs_tl_empty') }))); }
      cl.appendChild(disclaimer());
      colL.appendChild(cl);
      var dl = h('ul', { class: 'pf-cs-docs' });
      D.docs.forEach(function (d) {
        dl.appendChild(h('li', { class: 'pf-cs-doc' }, h('button', { type: 'button', class: 'pf-cs-doc-open', onclick: function () { c.openDoc(d.id); } }, d.thumbUrl ? h('img', { src: d.thumbUrl, alt: '', loading: 'lazy' }) : PF.icon('file', 18),
          h('span', null, h('b', { text: d.correspondent || d.name }), h('small', { class: 'pf-muted', text: [d.typeLabel, d.date ? PF.date(d.date) : ''].filter(Boolean).join(' · ') }))),
        closed ? null : h('button', { type: 'button', class: 'pf-icon-btn', title: t('cs_remove_doc'), 'aria-label': t('cs_remove_doc') + ': ' + (d.correspondent || d.name), onclick: function () { act(PF.api('DELETE', '/api/cases/' + id + '/docs/' + d.id), function () { PF.toast(t('cs_removed')); loadSug(); }); } }, PF.icon('close', 14))));
      });
      colL.appendChild(h('section', { class: 'pf-cs-sec pf-card' }, h('div', { class: 'pf-cs-sec-head' }, h('h3', { text: t('cs_documents') + ' · ' + D.docs.length })), D.docs.length ? dl : h('div', { class: 'pf-cs-empty small' }, art(), h('p', { class: 'pf-muted', text: t('cs_docs_empty') }))));
      colR.appendChild(dossierBox());
      /* notes + timeline */
      var ta = h('textarea', { class: 'pf-input', rows: 2, maxlength: 2000, placeholder: t('cs_note_ph2'), 'aria-label': t('cs_note_add') });
      var addNote = function () { var v = ta.value.trim(); if (!v) { ta.focus(); return; } act(PF.api('POST', '/api/cases/' + id + '/events', { text: v })); };
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); addNote(); } });
      colR.appendChild(h('section', { class: 'pf-cs-sec pf-card' }, h('div', { class: 'pf-cs-sec-head' }, h('h3', { text: t('cs_timeline') })),
        closed ? null : h('div', { class: 'pf-cs-noteform' }, ta, h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: addNote }, PF.icon('plus', 14), h('span', { text: t('cs_note_add') }))), timeline()));
      wrap.appendChild(h('div', { class: 'pf-cs-cols' }, colL, colR));
      if (focus && focus.id) { var again = document.getElementById(focus.id); if (again) { again.focus(); } }
    };

    PF.api('GET', '/api/cases').then(function (o) { CS.list = o; return open(); }).catch(function (e) { fail(c, e); });
    paint();
    if (store && CS.pending.get(store, id, nowSec())) { watch(); }
  };

  PF.cases = CS;
  if (typeof module !== 'undefined' && module.exports) { module.exports = CS; }
})(typeof window !== 'undefined' ? window : globalThis);
