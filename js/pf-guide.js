/* Paperflow - Guide: a built-in manual (Settings > Guide) with every area, every function and every setting, searchable.
 * Titles and texts of the pages and settings are taken from the strings the screens use themselves, so the guide cannot drift;
 * only what has no text elsewhere is written here (DE/IT/EN). Browser: PF.guide. Node: require() gives the data and the pure
 * helpers (tests/frontend/guide.test.js). */
(function (root) {
  'use strict';
  var G = {};

  G.STRINGS = {
    en: {
      sub_guide: 'Guide', nvd_guide: 'Every function and every setting, in one searchable manual',
      gd_title: 'Guide', gd_intro: 'Everything Paperflow does and every setting, in one place. Type to search, or open a section.', gd_search: 'Search the guide…', gd_empty: 'Nothing found for “{q}”.',
      gd_where: 'Where: {path}', gd_n: '{n} entries',
      gd_s_start: 'Getting started', gd_s_areas: 'The five areas', gd_s_insights: 'Insights pages', gd_s_features: 'Functions', gd_s_settings: 'Settings, one by one', gd_s_keys: 'Keyboard',
      gd_t_start1: '1. Put documents in', gd_x_start1: 'Upload files with “+”, scan with your phone, drop PDFs into the inbox folder in Nextcloud, or let Mail-in fetch attachments from a mailbox.',
      gd_t_start2: '2. Paperflow reads and sorts', gd_x_start2: 'It recognises the text, finds sender, date, amount and type, names the file and moves it into your archive folders. Whatever it is unsure about waits in Review.',
      gd_t_start3: '3. You check, search and use', gd_x_start3: 'Confirm what is unsure, find anything with the search, and let Insights show deadlines, subscriptions, warranties and tax. Everything can be undone.',
      gd_x_cases: 'One folder per event in your life (a move, a car, a job change): its documents, a checklist of what is still missing, deadlines and a dossier you can hand over.',
      gd_x_stack: 'Splits one long scan of many documents into single documents, automatically at separator sheets or after you confirm the proposed cuts in Review.',
      gd_x_rules: 'Teach Paperflow how to file: “if the sender is … then set the type, tag it, file it, add it to a case or create a task”. Rules run in order on every new document.',
      gd_x_autopilot: 'One switch that files every readable document of a known type by itself, and runs your case and task rules. Every run is one entry in the history with a single Undo.',
      gd_x_ask: 'Ask in plain words, for example “How much did I spend on electricity this year?”. Answers come from your own documents.',
      gd_x_shares: 'Packs selected documents or a tax year into a ZIP with a cover sheet and shares it as a read-only link with an expiry and an optional password.',
      gd_x_scanner: 'A website you install on your phone: photograph pages, review them and send one clean PDF. Phones can also share files to Paperflow.',
      gd_x_mail: 'Connect an IMAP mailbox: attachments are filed like any other document. Mails are never changed or deleted.',
      gd_x_ocr: 'Text recognition on the server or in your browser, with a preview to compare before you accept it.',
      gd_x_types: 'Add your own document types with colour and keywords; they work in rules, search and Insights.',
      gd_x_asn: 'A running number you can write on the paper original, so you find the document again in seconds.',
      gd_x_views: 'Save a filter in the archive as a view, and open a sender’s page to see everything from one correspondent.',
      gd_x_reminders: 'Payment deadlines and warranty ends remind you, and can become events in a private calendar “Paperflow” with an alarm.',
      gd_x_undo: 'Every automatic step (filing, rules, autopilot, splitting) is written to the history and can be undone.',
      gd_x_binder: 'How ready your paperwork is for the people who would have to act for you, and one PDF with insurances, contracts, accounts and deadlines. It never holds a password.',
      gd_x_spaces: 'A shared space is an archive you keep with others (Settings > Spaces): create it, invite a user, and pick it as destination when you upload or scan. Members see the same categories, details and search. Personal documents stay private. Own documents can be moved into a space from the document view. Paperflow learns, per sender, whether their documents usually belong in a space or stay personal, routes the next one there on its own when it is sure, and suggests it in review when it is not. Due dates and warranty ends of shared documents remind every member. Rules can belong to one space, and a rule action can move matching documents into a space.',
      gd_x_reset: 'Factory reset: forgets everything Paperflow learned and starts over. You choose whether your settings and your files stay. It needs a typed confirmation and cannot be undone.',
      gd_x_palette: 'Ctrl/Cmd + K opens the palette: jump to any page, search documents, run actions.',
      gd_x_mailin: 'Connect up to a few IMAP mailboxes (host, port, folder); passwords are stored encrypted and only attachments are read.',
      gd_x_rules_page: 'List, order, edit and delete your rules; “New rule” opens the editor with conditions and actions.',
      gd_k_palette: 'Ctrl/Cmd + K or /: open the palette and search', gd_k_help: '?: show all keys', gd_k_esc: 'Esc: close',
      gd_k_review: 'In Review: → / Enter / A accept, ← / S skip, X ignore, E edit the first field',
      gd_t_theme: 'Appearance and density', gd_x_theme: 'Light, dark or automatic, comfortable or compact; remembered for you.',
    },
    de: {
      sub_guide: 'Anleitung', nvd_guide: 'Jede Funktion und jede Einstellung in einem durchsuchbaren Handbuch',
      gd_title: 'Anleitung', gd_intro: 'Alles, was Paperflow kann, und jede Einstellung an einem Ort. Tippen zum Suchen oder einen Abschnitt öffnen.', gd_search: 'Anleitung durchsuchen…', gd_empty: 'Nichts gefunden für „{q}“.',
      gd_where: 'Wo: {path}', gd_n: '{n} Einträge',
      gd_s_start: 'Erste Schritte', gd_s_areas: 'Die fünf Bereiche', gd_s_insights: 'Seiten unter Einblicke', gd_s_features: 'Funktionen', gd_s_settings: 'Einstellungen, eine nach der anderen', gd_s_keys: 'Tastatur',
      gd_t_start1: '1. Dokumente hineingeben', gd_x_start1: 'Dateien mit „+“ hochladen, mit dem Handy scannen, PDFs in den Posteingangsordner in Nextcloud legen oder Mail-in Anhänge aus einem Postfach holen lassen.',
      gd_t_start2: '2. Paperflow liest und sortiert', gd_x_start2: 'Es erkennt den Text, findet Absender, Datum, Betrag und Art, benennt die Datei und legt sie in deine Archivordner. Was unsicher ist, wartet in der Prüfung.',
      gd_t_start3: '3. Du prüfst, suchst und nutzt', gd_x_start3: 'Bestätige Unsicheres, finde alles mit der Suche und lass dir unter Einblicke Fristen, Abos, Garantien und Steuer zeigen. Alles lässt sich rückgängig machen.',
      gd_x_cases: 'Eine Mappe pro Ereignis deines Lebens (Umzug, Auto, Jobwechsel): ihre Dokumente, eine Checkliste für Fehlendes, Fristen und ein Dossier zum Weitergeben.',
      gd_x_stack: 'Teilt einen langen Scan mit vielen Dokumenten in einzelne Dokumente, automatisch an Trennblättern oder nachdem du die vorgeschlagenen Schnitte in der Prüfung bestätigt hast.',
      gd_x_rules: 'Bring Paperflow das Ablegen bei: „Wenn der Absender … ist, dann Art setzen, taggen, ablegen, zu einem Vorgang hinzufügen oder eine Aufgabe anlegen“. Regeln laufen der Reihe nach bei jedem neuen Dokument.',
      gd_x_autopilot: 'Ein Schalter, der jedes lesbare Dokument bekannter Art von allein ablegt und deine Vorgangs- und Aufgabenregeln ausführt. Jeder Lauf ist ein Eintrag im Verlauf mit einem einzigen Rückgängig.',
      gd_x_ask: 'Frag in normalen Worten, zum Beispiel „Wie viel habe ich dieses Jahr für Strom ausgegeben?“. Die Antworten kommen aus deinen eigenen Dokumenten.',
      gd_x_shares: 'Packt ausgewählte Dokumente oder ein Steuerjahr mit Deckblatt in eine ZIP-Datei und teilt sie als Link zum Lesen mit Ablaufdatum und optionalem Passwort.',
      gd_x_scanner: 'Eine Webseite, die du auf dem Handy installierst: Seiten fotografieren, prüfen und als ein sauberes PDF senden. Handys können Dateien auch an Paperflow teilen.',
      gd_x_mail: 'Verbinde ein IMAP-Postfach: Anhänge werden wie jedes andere Dokument abgelegt. Mails werden nie verändert oder gelöscht.',
      gd_x_ocr: 'Texterkennung auf dem Server oder im Browser, mit Vorschau zum Vergleichen, bevor du sie übernimmst.',
      gd_x_types: 'Lege eigene Dokumentarten mit Farbe und Stichwörtern an; sie wirken in Regeln, Suche und Einblicken.',
      gd_x_asn: 'Eine laufende Nummer, die du auf das Papieroriginal schreibst, damit du das Dokument in Sekunden wiederfindest.',
      gd_x_views: 'Speichere einen Filter im Archiv als Ansicht und öffne die Seite eines Absenders, um alles von einem Korrespondenten zu sehen.',
      gd_x_reminders: 'Zahlungsfristen und Garantieenden erinnern dich und können als Termine in einen privaten Kalender „Paperflow“ mit Alarm.',
      gd_x_undo: 'Jeder automatische Schritt (Ablegen, Regeln, Autopilot, Teilen) steht im Verlauf und lässt sich rückgängig machen.',
      gd_x_binder: 'Wie bereit deine Unterlagen für die Menschen sind, die für dich handeln müssten, und ein PDF mit Versicherungen, Verträgen, Konten und Fristen. Es enthält nie ein Passwort.',
      gd_x_spaces: 'Ein gemeinsamer Bereich ist ein Archiv, das du mit anderen führst (Einstellungen > Bereiche): anlegen, Benutzer einladen und beim Hochladen oder Scannen als Ziel wählen. Mitglieder sehen dieselben Kategorien, Angaben und dieselbe Suche. Persönliche Dokumente bleiben privat. Eigene Dokumente verschiebst du in der Dokumentansicht in einen Bereich. Paperflow lernt je Absender, ob dessen Dokumente meist in einen Bereich oder persönlich gehören, schickt das nächste dann von selbst dorthin, wenn es sicher ist, und schlägt es in der Prüfung vor, wenn nicht. Fristen und Garantieenden gemeinsamer Dokumente erinnern alle Mitglieder. Regeln können zu einem Bereich gehören, und eine Regelaktion kann passende Dokumente in einen Bereich verschieben.',
      gd_x_reset: 'Zurücksetzen auf Werkseinstellungen: vergisst alles, was Paperflow gelernt hat, und beginnt neu. Du wählst, ob Einstellungen und Dateien bleiben. Es braucht eine getippte Bestätigung und lässt sich nicht rückgängig machen.',
      gd_x_palette: 'Strg/Cmd + K öffnet die Palette: zu jeder Seite springen, Dokumente suchen, Aktionen ausführen.',
      gd_x_mailin: 'Verbinde einige IMAP-Postfächer (Server, Port, Ordner); Passwörter werden verschlüsselt gespeichert und nur Anhänge gelesen.',
      gd_x_rules_page: 'Regeln auflisten, ordnen, bearbeiten und löschen; „Neue Regel“ öffnet den Editor mit Bedingungen und Aktionen.',
      gd_k_palette: 'Strg/Cmd + K oder /: Palette öffnen und suchen', gd_k_help: '?: alle Tasten zeigen', gd_k_esc: 'Esc: schließen',
      gd_k_review: 'In der Prüfung: → / Enter / A übernehmen, ← / S überspringen, X ignorieren, E erstes Feld bearbeiten',
      gd_t_theme: 'Darstellung und Dichte', gd_x_theme: 'Hell, dunkel oder automatisch, bequem oder kompakt; wird für dich gemerkt.',
    },
    it: {
      sub_guide: 'Guida', nvd_guide: 'Ogni funzione e ogni impostazione in un manuale ricercabile',
      gd_title: 'Guida', gd_intro: 'Tutto ciò che fa Paperflow e ogni impostazione in un posto solo. Scrivi per cercare o apri una sezione.', gd_search: 'Cerca nella guida…', gd_empty: 'Nessun risultato per “{q}”.',
      gd_where: 'Dove: {path}', gd_n: '{n} voci',
      gd_s_start: 'Per cominciare', gd_s_areas: 'Le cinque aree', gd_s_insights: 'Pagine di Analisi', gd_s_features: 'Funzioni', gd_s_settings: 'Impostazioni, una per una', gd_s_keys: 'Tastiera',
      gd_t_start1: '1. Metti i documenti', gd_x_start1: 'Carica file con “+”, scansiona con il telefono, metti i PDF nella cartella di posta in entrata in Nextcloud, oppure lascia che Mail-in prenda gli allegati da una casella.',
      gd_t_start2: '2. Paperflow legge e smista', gd_x_start2: 'Riconosce il testo, trova mittente, data, importo e tipo, dà un nome al file e lo sposta nelle tue cartelle d’archivio. Ciò di cui non è sicuro aspetta in Da controllare.',
      gd_t_start3: '3. Tu controlli, cerchi e usi', gd_x_start3: 'Conferma ciò che è incerto, trova tutto con la ricerca e lascia che Analisi mostri scadenze, abbonamenti, garanzie e tasse. Tutto si può annullare.',
      gd_x_cases: 'Una cartella per ogni evento della tua vita (un trasloco, un’auto, un cambio di lavoro): i suoi documenti, una checklist di ciò che manca, scadenze e un dossier da consegnare.',
      gd_x_stack: 'Divide una lunga scansione di molti documenti in documenti singoli, in automatico ai fogli separatori o dopo che hai confermato i tagli proposti in Da controllare.',
      gd_x_rules: 'Insegna a Paperflow come archiviare: “se il mittente è … allora imposta il tipo, aggiungi un tag, archivia, aggiungi a una pratica o crea un compito”. Le regole girano in ordine su ogni nuovo documento.',
      gd_x_autopilot: 'Un interruttore che archivia da solo ogni documento leggibile di tipo noto ed esegue le tue regole per pratiche e compiti. Ogni esecuzione è una voce nella cronologia con un solo Annulla.',
      gd_x_ask: 'Chiedi a parole tue, per esempio “Quanto ho speso di luce quest’anno?”. Le risposte vengono dai tuoi documenti.',
      gd_x_shares: 'Mette documenti scelti o un anno fiscale in uno ZIP con copertina e lo condivide come link di sola lettura con scadenza e password facoltativa.',
      gd_x_scanner: 'Un sito che installi sul telefono: fotografa le pagine, controllale e invia un PDF pulito. I telefoni possono anche condividere file con Paperflow.',
      gd_x_mail: 'Collega una casella IMAP: gli allegati vengono archiviati come ogni altro documento. Le mail non vengono mai modificate né cancellate.',
      gd_x_ocr: 'Riconoscimento del testo sul server o nel browser, con anteprima per confrontare prima di accettare.',
      gd_x_types: 'Aggiungi tipi di documento tuoi con colore e parole chiave; funzionano in regole, ricerca e Analisi.',
      gd_x_asn: 'Un numero progressivo da scrivere sull’originale di carta, per ritrovare il documento in pochi secondi.',
      gd_x_views: 'Salva un filtro dell’archivio come vista e apri la pagina di un mittente per vedere tutto di un corrispondente.',
      gd_x_reminders: 'Scadenze di pagamento e fine garanzia ti avvisano e possono diventare eventi in un calendario privato “Paperflow” con allarme.',
      gd_x_undo: 'Ogni passo automatico (archiviazione, regole, autopilota, divisione) finisce nella cronologia e si può annullare.',
      gd_x_binder: 'Quanto sono pronti i tuoi documenti per chi dovrebbe agire al posto tuo, e un PDF con assicurazioni, contratti, conti e scadenze. Non contiene mai una password.',
      gd_x_spaces: 'Uno spazio condiviso è un archivio da tenere con altri (Impostazioni > Spazi): crealo, invita un utente e sceglilo come destinazione quando carichi o scansioni. I membri vedono le stesse categorie, gli stessi dettagli e la stessa ricerca. I documenti personali restano privati. I tuoi documenti si spostano in uno spazio dalla vista documento. Paperflow impara, per ogni mittente, se i suoi documenti vanno di solito in uno spazio o restano personali: quando è sicuro ci manda il prossimo da solo, altrimenti lo suggerisce in revisione. Scadenze e fine garanzia dei documenti condivisi ricordano a tutti i membri. Le regole possono appartenere a uno spazio, e un’azione della regola può spostare i documenti che corrispondono in uno spazio.',
      gd_x_reset: 'Ripristino di fabbrica: dimentica tutto ciò che Paperflow ha imparato e riparte da capo. Scegli tu se impostazioni e file restano. Richiede una conferma scritta e non si può annullare.',
      gd_x_palette: 'Ctrl/Cmd + K apre la tavolozza: vai a qualsiasi pagina, cerca documenti, esegui azioni.',
      gd_x_mailin: 'Collega alcune caselle IMAP (server, porta, cartella); le password sono cifrate e vengono letti solo gli allegati.',
      gd_x_rules_page: 'Elenca, ordina, modifica ed elimina le regole; “Nuova regola” apre l’editor con condizioni e azioni.',
      gd_k_palette: 'Ctrl/Cmd + K oppure /: apri la tavolozza e cerca', gd_k_help: '?: mostra tutti i tasti', gd_k_esc: 'Esc: chiudi',
      gd_k_review: 'In Da controllare: → / Invio / A accetta, ← / S salta, X ignora, E modifica il primo campo',
      gd_t_theme: 'Aspetto e densità', gd_x_theme: 'Chiaro, scuro o automatico, comodo o compatto; ricordato per te.',
    }
  };

  /* ------------------------------------------------------------------ the content: entries refer to string keys */
  /* an entry: {t: title key, x: text key, where: path, k: id}. Titles and texts that exist on the screens are reused. */
  var e = function (k, t, x, where) { return { id: k, t: t, x: x, where: where || '' }; };
  G.SECTIONS = [
    { id: 'start', title: 'gd_s_start', items: [e('start1', 'gd_t_start1', 'gd_x_start1'), e('start2', 'gd_t_start2', 'gd_x_start2'), e('start3', 'gd_t_start3', 'gd_x_start3')] },
    { id: 'areas', title: 'gd_s_areas', items: [
      e('inbox', 'nav_inbox', 'nvd_inbox', '#inbox'), e('review', 'nav_review', 'nvd_review', '#review'), e('archive', 'nav_archive', 'nvd_archive', '#archive'),
      e('insights', 'nav_insights', 'nvd_insights', '#insights'), e('settings', 'nav_settings', 'nvd_settings', '#settings')] },
    { id: 'insights', title: 'gd_s_insights', items: ['changes', 'thread', 'pieces', 'promises', 'paid', 'safecopy', 'radar', 'money', 'income', 'flow', 'payrun', 'binder', 'subscriptions', 'warranties', 'expiry', 'trail', 'tempo', 'tax', 'expenses', 'savings', 'year', 'retention']
      .map(function (s) { return e('in_' + s, 'sub_' + s, 'nvd_' + s, '#insights/' + s); }) },
    { id: 'features', title: 'gd_s_features', items: [
      e('f_cases', 'cs_title', 'gd_x_cases', '#cases'), e('f_stack', 'sc_stack', 'gd_x_stack', '#settings/scanning'), e('f_rules', 'sub_rules', 'gd_x_rules', '#settings/rules'),
      e('f_autopilot', 'set_autopilot', 'gd_x_autopilot', '#settings'), e('f_ask', 'nv_add_ask', 'gd_x_ask', '+'), e('f_shares', 'gd_t_shares', 'gd_x_shares', '#archive'),
      e('f_scanner', 'sc_phone', 'gd_x_scanner', '#settings/scanning'), e('f_mail', 'sub_mailin', 'gd_x_mail', '#settings/mailin'), e('f_ocr', 'ocr_settings_title', 'gd_x_ocr', '#settings/scanning'),
      e('f_types', 'ty_title', 'gd_x_types', '#settings'), e('f_asn', 'asn_title', 'gd_x_asn', '#archive'), e('f_views', 'gd_t_views', 'gd_x_views', '#archive'),
      e('f_reminders', 'set_reminders', 'gd_x_reminders', '#settings'), e('f_undo', 'gd_t_undo', 'gd_x_undo', '#review'), e('f_binder', 'sub_binder', 'gd_x_binder', '#insights/binder'),
      e('f_spaces', 'sp_title', 'gd_x_spaces', '#settings/spaces'), e('f_reset', 'rs_title', 'gd_x_reset', '#settings'), e('f_palette', 'nv_palette', 'gd_x_palette', 'Ctrl/Cmd + K'),
      e('f_listen', 'gd_t_listen', 'gd_x_listen', '#archive'), e('f_expiry_radar', 'sub_expiry', 'gd_x_expiry_radar', '#insights/radar'),
      e('f_sign', 'gd_t_sign', 'gd_x_sign', '#archive'), e('f_reply', 'gd_t_reply', 'gd_x_reply', '#archive')] },
    { id: 'settings', title: 'gd_s_settings', items: [
      e('s_inbox', 'set_inbox', 'set_inbox_help', '#settings'), e('s_watch', 'set_watch', 'set_watch_help', '#settings'), e('s_instant', 'set_instant', 'set_instant_help', '#settings'),
      e('s_name', 'set_name', 'set_ph_once', '#settings'), e('s_folder', 'set_folder', null, '#settings'), e('s_relocate', 'mv_title', 'mv_help', '#settings'), e('s_autofile', 'set_autofile', 'set_autofile_help', '#settings'),
      e('s_autopilot', 'set_autopilot', 'set_autopilot_help', '#settings'), e('s_threshold', 'set_threshold', 'set_threshold_help', '#settings'), e('s_typetag', 'set_typetag', 'set_typetag_help', '#settings'),
      e('s_notify_review', 'set_notify_review', null, '#settings'), e('s_notify_year', 'set_notify_year', null, '#settings'), e('s_days', 'set_days', 'gd_x_reminders', '#settings'),
      e('s_calendar', 'set_calendar', 'set_calendar_help', '#settings'), e('s_theme', 'gd_t_theme', 'gd_x_theme', '#settings'),
      e('s_rules', 'sub_rules', 'gd_x_rules_page', '#settings/rules'), e('s_capture', 'sc_capture_default', 'sc_capture_help', '#settings/scanning'),
      e('s_stack_auto', 'sc_auto', 'sc_auto_help', '#settings/scanning'), e('s_stack_mode', 'sc_mode', 'sc_mode_help', '#settings/scanning'),
      e('s_ocr', 'ocr_choice_title', 'ocr_choice_server_help', '#settings/scanning'), e('s_mail', 'sub_mailin', 'gd_x_mailin', '#settings/mailin'), e('s_reset', 'rs_title', 'rs_help', '#settings')] },
    { id: 'keys', title: 'gd_s_keys', items: [e('k_palette', 'gd_k_palette', null), e('k_help', 'gd_k_help', null), e('k_review', 'gd_k_review', null), e('k_esc', 'gd_k_esc', null)] },
  ];
  /* two titles that exist nowhere else */
  G.STRINGS.en.gd_t_shares = 'Send to accountant'; G.STRINGS.de.gd_t_shares = 'An Steuerberater senden'; G.STRINGS.it.gd_t_shares = 'Invia al commercialista';
  G.STRINGS.en.gd_t_views = 'Saved views and senders'; G.STRINGS.de.gd_t_views = 'Gespeicherte Ansichten und Absender'; G.STRINGS.it.gd_t_views = 'Viste salvate e mittenti';
  G.STRINGS.en.gd_t_undo = 'Undo and history'; G.STRINGS.de.gd_t_undo = 'Rückgängig und Verlauf'; G.STRINGS.it.gd_t_undo = 'Annulla e cronologia';
  G.STRINGS.en.gd_t_listen = 'Hear a document'; G.STRINGS.de.gd_t_listen = 'Dokument anhören'; G.STRINGS.it.gd_t_listen = 'Ascolta un documento';
  G.STRINGS.en.gd_x_listen = 'The Listen button in the document view reads a short brief aloud (kind, sender, date, amount, due date, expiry) and the start of the text, in the voice of your interface language - handy when your eyes are tired. It happens on your device; no text leaves your Nextcloud.';
  G.STRINGS.de.gd_x_listen = 'Der Anhören-Knopf in der Dokumentansicht liest eine kurze Zusammenfassung vor (Art, Absender, Datum, Betrag, Fälligkeit, Ablauf) und den Textanfang - in der Stimme deiner Sprache. Das passiert auf deinem Gerät; kein Text verlässt deine Nextcloud.';
  G.STRINGS.it.gd_x_listen = 'Il pulsante Ascolta nella vista documento legge ad alta voce un breve riepilogo (tipo, mittente, data, importo, scadenza, scadenza del documento) e l’inizio del testo, nella voce della tua lingua. Succede sul tuo dispositivo; nessun testo lascia la tua Nextcloud.';
  G.STRINGS.en.gd_x_expiry_radar = 'The deadline radar also shows your expiry-wallet documents (identity card, licence, policies): their expiry dates are blips like any other deadline. Expired ones glow in the red core.';
  G.STRINGS.de.gd_x_expiry_radar = 'Das Fristen-Radar zeigt auch die Dokumente aus dem Ablauf-Wallet (Ausweis, Führerschein, Policen): Ihre Ablaufdaten sind Punkte wie jede andere Frist. Abgelaufene glühen im roten Kern.';
  G.STRINGS.it.gd_x_expiry_radar = 'Il radar scadenze mostra anche i documenti del portafoglio scadenze (carta d’identità, patente, polizze): le loro date di scadenza sono punti come ogni altra scadenza. Quelli scaduti brillano nel nucleo rosso.';
  G.STRINGS.en.gd_t_sign = 'Sign & return'; G.STRINGS.de.gd_t_sign = 'Signieren & zurücksenden'; G.STRINGS.it.gd_t_sign = 'Firma e restituisci';
  G.STRINGS.en.gd_x_sign = 'The Sign button in the document view opens the page: draw your signature with mouse or finger, or stamp your typed name, optionally with today’s date underneath. Saving puts a signed copy back into the Inbox - the original is never changed.';
  G.STRINGS.de.gd_x_sign = 'Der Signieren-Knopf in der Dokumentansicht öffnet die Seite: Zeichne deine Unterschrift mit Maus oder Finger oder stemple deinen getippten Namen, auf Wunsch mit heutigem Datum darunter. Speichern legt eine signierte Kopie in den Posteingang - das Original bleibt unverändert.';
  G.STRINGS.it.gd_x_sign = 'Il pulsante Firma nella vista documento apre la pagina: disegna la tua firma con mouse o dito, oppure timbra il nome scritto, se vuoi con la data di oggi sotto. Salvare mette una copia firmata nella posta in arrivo: l’originale non viene mai modificato.';
  G.STRINGS.en.gd_t_reply = 'Reply to a letter'; G.STRINGS.de.gd_t_reply = 'Auf einen Brief antworten'; G.STRINGS.it.gd_t_reply = 'Rispondi a una lettera';
  G.STRINGS.en.gd_x_reply = 'The Reply button writes the answer for you: four tones (accept, dispute, ask for an extension, ask for information), recipient and references prefilled from the document, your text freely editable, with a live letter preview. The PDF lands in Paperflow/Outbox - sending it stays yours.';
  G.STRINGS.de.gd_x_reply = 'Der Antworten-Knopf schreibt die Antwort für dich: vier Töne (zustimmen, widersprechen, um Aufschub bitten, Informationen erbitten), Empfänger und Referenzen aus dem Dokument vorausgefüllt, dein Text frei bearbeitbar, mit Live-Vorschau. Die PDF landet in Paperflow/Outbox - das Senden bleibt deins.';
  G.STRINGS.it.gd_x_reply = 'Il pulsante Rispondi scrive la risposta per te: quattro toni (accetta, contesta, chiedi una proroga, chiedi informazioni), destinatario e riferimenti presi dal documento, testo liberamente modificabile, con anteprima dal vivo. Il PDF finisce in Paperflow/Outbox: l’invio resta tuo.';

  /* ------------------------------------------------------------------ pure helpers */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(G.STRINGS).forEach(function (l) { Object.assign(S[l], G.STRINGS[l]); }); }

  /* every string key a section list refers to (for the tests) */
  G.keys = function () {
    var out = [];
    G.SECTIONS.forEach(function (s) { out.push(s.title); s.items.forEach(function (i) { out.push(i.t); if (i.x) { out.push(i.x); } }); });
    return out;
  };
  /* resolve the entries into plain text with the given translate function: [{id,title,items:[{id,title,text,where}]}] */
  G.resolve = function (tr) {
    return G.SECTIONS.map(function (s) {
      return { id: s.id, title: tr(s.title), items: s.items.map(function (i) { return { id: i.id, title: tr(i.t), text: i.x ? tr(i.x) : '', where: i.where }; }) };
    });
  };
  /* filter by a search text: every word must appear in the title, the text or the place; sections without a hit disappear */
  G.filter = function (resolved, q) {
    var words = String(q == null ? '' : q).toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { return resolved; }
    var out = [];
    resolved.forEach(function (s) {
      var items = s.items.filter(function (i) {
        var hay = (i.title + ' ' + i.text + ' ' + i.where).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
      if (items.length) { out.push({ id: s.id, title: s.title, items: items }); }
    });
    return out;
  };
  G.count = function (resolved) { return resolved.reduce(function (n, s) { return n + s.items.length; }, 0); };

  /* ------------------------------------------------------------------ browser glue */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = G; } return; }
  var h = PF.h, t = PF.t;

  G.view = function (host) {
    var q = h('input', { type: 'search', class: 'pf-input pf-gd-search', placeholder: t('gd_search'), 'aria-label': t('gd_search') });
    var body = h('div', { class: 'pf-gd-body' });
    var all = G.resolve(function (k) { return t(k); });
    var link = function (where) {
      if (/^#/.test(where)) { return h('a', { class: 'pf-gd-where', href: where }, t('gd_where', { path: where })); }
      return h('span', { class: 'pf-gd-where', text: t('gd_where', { path: where }) });
    };
    function paint() {
      body.textContent = '';
      var list = G.filter(all, q.value);
      if (!list.length) { body.appendChild(h('p', { class: 'pf-muted pf-gd-empty', text: t('gd_empty', { q: q.value.trim() }) })); return; }
      var searching = q.value.trim() !== '';
      list.forEach(function (s, idx) {
        var d = h('details', { class: 'pf-card pf-gd-sec', open: (searching || idx === 0) ? 'open' : null },
          h('summary', null, h('b', { text: s.title }), h('span', { class: 'pf-muted', text: t('gd_n', { n: s.items.length }) })));
        s.items.forEach(function (i) {
          d.appendChild(h('div', { class: 'pf-gd-item', id: 'gd-' + i.id }, h('b', { text: i.title }), i.text ? h('p', { text: i.text }) : null, i.where ? link(i.where) : null));
        });
        body.appendChild(d);
      });
    }
    q.addEventListener('input', paint);
    host.appendChild(h('section', { class: 'pf-card pf-gd' }, h('h3', { text: t('gd_title') }), h('p', { class: 'pf-muted', text: t('gd_intro') }), q));
    host.appendChild(body);
    paint();
  };

  PF.guide = G;
  if (typeof module !== 'undefined' && module.exports) { module.exports = G; }
})(typeof window !== 'undefined' ? window : globalThis);
