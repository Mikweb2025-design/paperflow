/* Paperflow - Mail-in (IMAP inbox): settings card, setup wizard with live connection test and preview, Inbox status chip and import strip,
 * provenance chip "From mail: sender · date" and the envelope-to-document animation. Server: lib/Mail/* and lib/Controller/MailController.php.
 * Browser: PF.mail. Node: require() gives the strings and the pure helpers (tests/frontend/mail.test.js).
 * User text (labels, subjects, senders, file names) only ever goes in through textContent. */
(function (root) {
  'use strict';
  var M = {};
  var MAX_SENDERS = 200;

  M.STRINGS = {
    en: {
      ml_title: 'Mail-in', ml_sub: 'Connect an IMAP mailbox and Paperflow files the attachments like any other document. Only attachments are read; bodies are never stored.',
      ml_disabled: 'Mail-in is switched off by the administrator.',
      ml_accounts: 'Mail accounts', ml_no_accounts: 'No mailbox connected yet. Connect an IMAP mailbox and Paperflow checks it every 10 minutes for new documents.',
      ml_add: 'Add mail account', ml_add_first: 'Connect a mailbox', ml_edit: 'Edit mail account', ml_check: 'Check now', ml_checking: 'Checking…', ml_check_all: 'Check all accounts',
      ml_last_check: 'Last check: {ago}', ml_never: 'not checked yet', ml_next_in: 'Next automatic check in {n} min', ml_last_summary: 'Last result: {s}',
      ml_recent_runs: 'Recent checks', ml_runs_empty: 'No checks yet.', ml_run_ok: 'ok', ml_run_fail: 'failed', ml_limit_n: '{n} of {max} accounts used',
      ml_rate_limited: 'Too many checks. Try again in {n} seconds.', ml_check_none: 'No enabled account to check.', ml_check_done: 'Check finished: {s}',
      ml_err: 'Could not save the mail account.', ml_err_disabled: 'Mail-in is switched off by the administrator.', ml_err_limit: 'You already use the maximum number of mail accounts.',
      ml_err_fields: 'Please check: {f}', ml_err_delete: 'Could not delete the mail account.', ml_err_check: 'The check failed.', ml_err_id: 'This mail account no longer exists.',
      ml_delete: 'Delete account', ml_delete_title: 'Delete the mail account “{label}”?', ml_delete_text: 'The connection data and the import history of this account are deleted. Documents that were already imported stay in your archive.', ml_delete_ok: 'Delete account', ml_deleted: 'Mail account deleted',
      ml_status_new: 'not checked yet', ml_status_ok: 'working', ml_status_error: 'temporary problem', ml_status_auth: 'login failed', ml_status_cert: 'certificate problem', ml_status_blocked: 'blocked by server policy', ml_status_off: 'paused',
      ml_enabled: 'Check this mailbox automatically', ml_enabled_help: 'Off: the mailbox is paused and not checked by the background job or by “Check now”.',
      ml_rule_title: 'Which mails count', ml_rule_help: 'Only mails that match this rule are read. Attachments are imported into the normal Inbox and go through review and rules like any upload.',
      ml_rule_senders: 'Only from allowed senders', ml_rule_tag: 'Only mails to the tag address', ml_rule_any: 'Every mail with a document attachment',
      ml_senders: 'Allowed senders or domains', ml_senders_ph: 'billing@example.com, invoices.example.org', ml_senders_help: 'Separated by commas or new lines. An email address matches exactly; a domain matches all addresses below it. Starts empty: nothing is imported until you add a sender or choose another rule.',
      ml_tag: 'Tag address', ml_tag_ph: 'name+paperflow@example.com', ml_tag_help: 'Matches mails to any address with “+tag” in the local part. Empty uses +paperflow on any domain.',
      ml_since: 'Import mails newer than', ml_since_7: 'Last 7 days', ml_since_30: 'Last 30 days', ml_since_90: 'Last 90 days', ml_since_help: 'Mails older than this date are skipped. The default is the day the account was set up.',
      ml_unread: 'Only unread mails', ml_unread_help: 'Skip mails that are already marked as read in the mailbox.',
      ml_max: 'At most mails per check', ml_max_help: 'Between 1 and {max}. The rest is picked up on the next check.',
      ml_after: 'After a mail was processed', ml_mark_read: 'Mark mails as read', ml_mark_read_help: 'Processed mails get the read flag in your mailbox. Off leaves them unread.',
      ml_move: 'Move mails to folder (optional)', ml_move_ph: 'Paperflow/Imported', ml_move_help: 'The folder is created if it does not exist. Leave empty to keep mails in the inbox folder.',
      ml_delete_after: 'Delete mails after import', ml_delete_after_help: 'Opt-in. The mail is removed from the mailbox after it was processed. The imported documents stay in Paperflow.',
      ml_delete_warn: 'Warning: deleting mails cannot be undone. Only turn this on if you keep your documents in Paperflow anyway.',
      ml_textpdf: 'Mails without a document: keep the text as PDF', ml_textpdf_help: 'Text-only mails (and mails whose only attachments are skipped) are stored as a clearly labelled text PDF. Attachments are still never imported as executable or archive files.',
      ml_connected: 'Mailbox', ml_pin_set: 'certificate fingerprint pinned', ml_pin_none: 'certificate checked normally',
      ml_f_label: 'Name of this account', ml_f_label_ph: 'Work mailbox', ml_f_provider: 'Provider', ml_f_host: 'IMAP server', ml_f_host_ph: 'imap.example.com', ml_f_port: 'Port', ml_f_security: 'Encryption',
      ml_f_security_tls: 'TLS (port 993)', ml_f_security_starttls: 'STARTTLS (port 143)', ml_sec_tls: 'TLS', ml_sec_starttls: 'STARTTLS', ml_f_user: 'User name', ml_f_user_ph: 'you@example.com', ml_f_password: 'Password or app password',
      ml_f_password_edit: 'New password (leave empty to keep the saved one)', ml_f_password_keep: 'A password is saved. Enter a new one only to change it; changing server or user name always needs the password again.',
      ml_f_pin: 'Certificate fingerprint (optional)', ml_f_pin_ph: '64 hex characters', ml_f_pin_help: 'Only for self-signed certificates. When set, the connection is pinned to exactly this SHA-256 fingerprint and the normal CA check is skipped.',
      ml_f_folder: 'Mail folder', ml_f_folder_ph: 'INBOX', ml_f_folder_help: 'Folder to read, usually INBOX.',
      ml_field_label: 'name', ml_field_provider: 'provider', ml_field_host: 'server', ml_field_port: 'port', ml_field_security: 'encryption', ml_field_username: 'user name', ml_field_password: 'password', ml_field_pin: 'fingerprint', ml_field_folder: 'folder',
      ml_field_ruleMode: 'rule', ml_field_tagAddress: 'tag address', ml_field_sinceDate: 'date', ml_field_maxPerRun: 'mails per check', ml_field_moveFolder: 'move folder', ml_field_allowedSenders: 'senders', ml_field_unreadOnly: 'unread only', ml_field_markRead: 'mark read', ml_field_deleteAfter: 'delete after import', ml_field_textPdf: 'text as PDF', ml_field_enabled: 'enabled',
      ml_wiz_title: 'Connect a mailbox', ml_wiz_edit: 'Edit mail account', ml_wiz_step1: 'Provider', ml_wiz_step2: 'Connection', ml_wiz_step3: 'Test', ml_wiz_step4: 'Preview', ml_wiz_step5: 'Rules',
      ml_wiz_next: 'Continue', ml_wiz_back: 'Back', ml_wiz_cancel: 'Cancel', ml_wiz_provider: 'Choose your mail provider', ml_wiz_provider_help: 'The server settings are filled in for you. You can change every value.',
      ml_wiz_connect: 'Connection data', ml_wiz_test: 'Test connection', ml_wiz_testing: 'Testing connection…', ml_wiz_retest: 'Test again', ml_wiz_preview: 'Preview imports', ml_wiz_previewing: 'Reading the last mails…',
      ml_wiz_import: 'Save and check now', ml_wiz_save: 'Save account', ml_wiz_skip_test: 'Continue without test', ml_wiz_saved: 'Mail account saved', ml_wiz_done: 'Done',
      ml_step_server: 'Server found', ml_step_tls: 'Encrypted connection', ml_step_login: 'Login', ml_step_folder: 'Folder', ml_step_pending: 'waiting', ml_step_running: 'checking…', ml_step_ok: 'ok', ml_step_fail: 'failed',
      ml_step_server_ok: 'resolved to {ip}', ml_step_tls_ok: '{version} · {cipher}', ml_step_tls_issuer: 'Issued by {issuer}', ml_step_tls_valid: 'Valid until {date}', ml_step_tls_pinned: 'Pinned fingerprint', ml_step_folder_ok: '{name} · {n} mails', ml_step_folder_missing: 'Folder “{name}” not found',
      ml_pin_prompt: 'Use this fingerprint?', ml_pin_prompt_text: 'The certificate could not be verified normally. Compare the SHA-256 fingerprint with the one shown by your mail server and pin it only if it matches.', ml_pin_use: 'Pin this fingerprint', ml_pin_copy: 'Copy fingerprint',
      ml_wiz_rules_title: 'Rules and after-processing', ml_wiz_rules_sub: 'Decide which mails are imported and what happens to them afterwards.',
      ml_wiz_confirm: 'Save account', ml_wiz_confirm_text: 'Paperflow will check this mailbox every 10 minutes and import matching attachments into your Inbox. You can pause or change it at any time.',
      ml_wiz_no_preview: 'Run a successful connection test first to see a preview.',
      ml_prev_title: 'What would be imported', ml_prev_sub: 'The last {n} mails in “{folder}”, checked against your rules. Nothing is saved by this preview.',
      ml_prev_none: 'No mails found in this folder.', ml_prev_failed: 'Could not read the preview.', ml_prev_will: 'will be imported', ml_prev_skip: 'skipped: {reason}', ml_prev_docs: '{n} documents', ml_prev_doc: '1 document', ml_prev_allow: 'Allow this sender', ml_prev_allowed: 'Sender allowed', ml_prev_atts: 'Attachments', ml_prev_import_note: 'Text kept as PDF', ml_prev_confirm_ok: 'Import now',
      ml_prev_confirm_title: 'Import these mails now?', ml_prev_confirm_text: '{n} mails would be imported into your Inbox. Documents are reviewed and filed by your normal rules.',
      ml_notes_title: 'Good to know', ml_notes_gmail: 'Gmail needs an app password (with 2-step verification on) or OAuth, which Paperflow does not support. Create an app password in your Google account.', ml_notes_outlook: 'Microsoft 365 often blocks password login and requires OAuth. Try an app password; if the login fails, OAuth-only accounts are not supported.', ml_notes_icloud: 'iCloud needs an app password created in your Apple account.', ml_notes_gmx: 'Use your mailbox password. IMAP must be enabled in the GMX settings.', ml_notes_webde: 'Use your mailbox password. IMAP must be enabled in the web.de settings.', ml_notes_ionos: 'Use your mailbox password. IMAP is enabled by default.', ml_notes_strato: 'Use your mailbox password. IMAP is enabled by default.', ml_notes_fastmail: 'Fastmail needs an app password; normal account passwords do not work for IMAP.', ml_notes_posteo: 'Use your mailbox password. Posteo supports IMAP over TLS.', ml_notes_mailboxorg: 'Use your mailbox password; app passwords are optional.', ml_notes_libero: 'Use your mailbox password. IMAP must be enabled.', ml_notes_aruba: 'Use your mailbox password. IMAP is enabled by default.', ml_notes_proton: 'Proton needs the Proton Bridge running locally. The bridge uses a local address and a self-signed certificate; the administrator must allow local servers and you pin the certificate fingerprint.', ml_notes_custom: 'Enter server, port and encryption yourself. Only encrypted connections are allowed.',
      ml_local_hint: 'Local address: the administrator must allow local mail servers.', ml_oauth_hint: 'OAuth-only accounts are not supported.',
      ml_subject: 'Subject contains (optional)', ml_subject_ph: 'invoice, receipt, statement', ml_subject_help: 'Separate words with commas. Only mails whose subject contains one of them are imported; upper and lower case do not matter.', ml_skipimg: 'Ignore image attachments', ml_skipimg_help: 'Pictures such as JPG or PNG (logos, signatures, photos) are not imported; PDF documents still are.', ml_field_subjectFilter: 'subject filter', ml_r_subject: 'subject does not match', ml_r_image: 'image ignored', ml_r_sender: 'sender not allowed', ml_r_tag: 'tag address missing', ml_r_old: 'older than setup date', ml_r_read: 'already read', ml_r_duplicate: 'duplicate', ml_r_no_document: 'no document', ml_r_too_big: 'too big', ml_r_too_small: 'too small', ml_r_unsupported: 'unsupported file', ml_r_invite: 'calendar invite', ml_r_error: 'error', ml_r_text: 'text as PDF', ml_r_unknown: 'skipped',
      ml_ek_auth: 'Login failed. Check user name and password (app password?).', ml_ek_blocked: 'This server address is not allowed by the administrator.', ml_ek_budget: 'The check took too long or was too large and was stopped.', ml_ek_cert: 'The certificate could not be verified.', ml_ek_host: 'Server name is invalid or points to a blocked address.', ml_ek_limit: 'A limit was exceeded.', ml_ek_mime: 'The mail could not be read safely.', ml_ek_net: 'Could not reach the server.', ml_ek_protocol: 'The server sent an invalid response.', ml_ek_starttls: 'The server does not offer STARTTLS.', ml_ek_timeout: 'The server did not answer in time.', ml_ek_tls: 'The encrypted connection failed.', ml_ek_folder: 'The mail folder was not found.', ml_ek_invalid: 'Some fields are missing or invalid.', ml_ek_disabled: 'Mail-in is switched off.', ml_ek_not_found: 'Account not found.', ml_ek_rate_limited: 'Too many requests. Please wait a moment.', ml_ek_server: 'Unexpected server error.', ml_ek_forbidden: 'You are not allowed to use Mail-in.',
      ml_chip_checking: 'Mail-in · checking…', ml_chip_never: 'Mail-in · not checked yet', ml_chip_ok: 'Mail-in · last check {ago} · {n} new', ml_chip_fail: 'Mail-in · last check {ago} · problem', ml_chip_setup: 'Set up Mail-in', ml_chip_none: 'No mailbox connected', ml_chip_new: '{n} new', ml_chip_title: 'Open Mail-in settings',
      ml_recent_title: 'Recent mail imports', ml_recent_none: 'No documents imported from mail yet.', ml_recent_imported: 'imported', ml_recent_open: 'Open',
      ml_prov_prefix: 'From mail:', ml_prov_title: 'Imported from a mail', ml_prov_subject: 'Subject', ml_prov_domain: 'Sender domain',
      ml_anim_aria: 'Mail documents move into the Inbox'
    },
    de: {
      ml_title: 'Mail-in', ml_sub: 'Verbinde ein IMAP-Postfach und Paperflow legt die Anhänge wie jedes andere Dokument ab. Gelesen werden nur Anhänge; Mailtexte werden nie gespeichert.',
      ml_disabled: 'Mail-in ist vom Administrator ausgeschaltet.',
      ml_accounts: 'Mail-Konten', ml_no_accounts: 'Noch kein Postfach verbunden. Verbinde ein IMAP-Postfach und Paperflow prüft es alle 10 Minuten auf neue Dokumente.',
      ml_add: 'Mail-Konto hinzufügen', ml_add_first: 'Postfach verbinden', ml_edit: 'Mail-Konto bearbeiten', ml_check: 'Jetzt prüfen', ml_checking: 'Prüfe…', ml_check_all: 'Alle Konten prüfen',
      ml_last_check: 'Letzte Prüfung: {ago}', ml_never: 'noch nicht geprüft', ml_next_in: 'Nächste automatische Prüfung in {n} Min.', ml_last_summary: 'Letztes Ergebnis: {s}',
      ml_recent_runs: 'Letzte Prüfungen', ml_runs_empty: 'Noch keine Prüfungen.', ml_run_ok: 'ok', ml_run_fail: 'fehlgeschlagen', ml_limit_n: '{n} von {max} Konten belegt',
      ml_rate_limited: 'Zu viele Prüfungen. Bitte in {n} Sekunden erneut versuchen.', ml_check_none: 'Kein eingeschaltetes Konto zum Prüfen.', ml_check_done: 'Prüfung fertig: {s}',
      ml_err: 'Das Mail-Konto konnte nicht gespeichert werden.', ml_err_disabled: 'Mail-in ist vom Administrator ausgeschaltet.', ml_err_limit: 'Du nutzt bereits die maximale Zahl an Mail-Konten.',
      ml_err_fields: 'Bitte prüfen: {f}', ml_err_delete: 'Das Mail-Konto konnte nicht gelöscht werden.', ml_err_check: 'Die Prüfung ist fehlgeschlagen.', ml_err_id: 'Dieses Mail-Konto gibt es nicht mehr.',
      ml_delete: 'Konto löschen', ml_delete_title: 'Mail-Konto „{label}“ löschen?', ml_delete_text: 'Zugangsdaten und Importverlauf dieses Kontos werden gelöscht. Bereits importierte Dokumente bleiben im Archiv.', ml_delete_ok: 'Konto löschen', ml_deleted: 'Mail-Konto gelöscht',
      ml_status_new: 'noch nicht geprüft', ml_status_ok: 'funktioniert', ml_status_error: 'vorübergehendes Problem', ml_status_auth: 'Anmeldung fehlgeschlagen', ml_status_cert: 'Zertifikatsproblem', ml_status_blocked: 'von der Serverrichtlinie blockiert', ml_status_off: 'pausiert',
      ml_enabled: 'Dieses Postfach automatisch prüfen', ml_enabled_help: 'Aus: das Postfach ist pausiert und wird weder vom Hintergrundjob noch von „Jetzt prüfen“ geprüft.',
      ml_rule_title: 'Welche Mails zählen', ml_rule_help: 'Nur Mails, die zu dieser Regel passen, werden gelesen. Anhänge landen im normalen Posteingang und durchlaufen Prüfung und Regeln wie jeder Upload.',
      ml_rule_senders: 'Nur von erlaubten Absendern', ml_rule_tag: 'Nur Mails an die Tag-Adresse', ml_rule_any: 'Jede Mail mit einem Dokumentanhang',
      ml_senders: 'Erlaubte Absender oder Domains', ml_senders_ph: 'rechnung@beispiel.de, rechnungen.beispiel.org', ml_senders_help: 'Mit Komma oder Zeilenumbruch getrennt. Eine E-Mail-Adresse passt genau; eine Domain passt für alle Adressen darunter. Startet leer: es wird nichts importiert, bis du einen Absender hinzufügst oder eine andere Regel wählst.',
      ml_tag: 'Tag-Adresse', ml_tag_ph: 'name+paperflow@beispiel.de', ml_tag_help: 'Passt für Mails an Adressen mit „+tag“ im Teil vor dem @. Leer nutzt +paperflow auf jeder Domain.',
      ml_since: 'Mails importieren, die neuer sind als', ml_since_7: 'Letzte 7 Tage', ml_since_30: 'Letzte 30 Tage', ml_since_90: 'Letzte 90 Tage', ml_since_help: 'Ältere Mails werden übersprungen. Standard ist der Tag, an dem das Konto eingerichtet wurde.',
      ml_unread: 'Nur ungelesene Mails', ml_unread_help: 'Mails überspringen, die im Postfach schon als gelesen markiert sind.',
      ml_max: 'Höchstens Mails pro Prüfung', ml_max_help: 'Zwischen 1 und {max}. Der Rest kommt bei der nächsten Prüfung dran.',
      ml_after: 'Nach einer verarbeiteten Mail', ml_mark_read: 'Mails als gelesen markieren', ml_mark_read_help: 'Verarbeitete Mails bekommen im Postfach die Gelesen-Markierung. Aus lässt sie ungelesen.',
      ml_move: 'Mails in Ordner verschieben (optional)', ml_move_ph: 'Paperflow/Importiert', ml_move_help: 'Der Ordner wird angelegt, wenn er fehlt. Leer lassen, um Mails im Posteingangsordner zu behalten.',
      ml_delete_after: 'Mails nach dem Import löschen', ml_delete_after_help: 'Optional. Die Mail wird nach der Verarbeitung aus dem Postfach entfernt. Die importierten Dokumente bleiben in Paperflow.',
      ml_delete_warn: 'Achtung: Gelöschte Mails lassen sich nicht zurückholen. Nur einschalten, wenn du deine Dokumente ohnehin in Paperflow behältst.',
      ml_textpdf: 'Mails ohne Dokument: Text als PDF behalten', ml_textpdf_help: 'Reine Textmails (und Mails, deren einzige Anhänge übersprungen werden) werden als klar gekennzeichnetes Text-PDF gespeichert. Ausführbare Dateien und Archive werden weiterhin nie importiert.',
      ml_connected: 'Postfach', ml_pin_set: 'Zertifikats-Fingerabdruck festgelegt', ml_pin_none: 'Zertifikat normal geprüft',
      ml_f_label: 'Name dieses Kontos', ml_f_label_ph: 'Arbeitspostfach', ml_f_provider: 'Anbieter', ml_f_host: 'IMAP-Server', ml_f_host_ph: 'imap.beispiel.de', ml_f_port: 'Port', ml_f_security: 'Verschlüsselung',
      ml_f_security_tls: 'TLS (Port 993)', ml_f_security_starttls: 'STARTTLS (Port 143)', ml_sec_tls: 'TLS', ml_sec_starttls: 'STARTTLS', ml_f_user: 'Benutzername', ml_f_user_ph: 'du@beispiel.de', ml_f_password: 'Passwort oder App-Passwort',
      ml_f_password_edit: 'Neues Passwort (leer lassen behält das gespeicherte)', ml_f_password_keep: 'Ein Passwort ist gespeichert. Nur zum Ändern neu eingeben; bei geändertem Server oder Benutzernamen braucht es das Passwort immer neu.',
      ml_f_pin: 'Zertifikats-Fingerabdruck (optional)', ml_f_pin_ph: '64 Hex-Zeichen', ml_f_pin_help: 'Nur für selbstsignierte Zertifikate. Gesetzt wird die Verbindung auf genau diesen SHA-256-Fingerabdruck festgelegt und die normale CA-Prüfung übersprungen.',
      ml_f_folder: 'Mail-Ordner', ml_f_folder_ph: 'INBOX', ml_f_folder_help: 'Ordner zum Lesen, meist INBOX.',
      ml_field_label: 'Name', ml_field_provider: 'Anbieter', ml_field_host: 'Server', ml_field_port: 'Port', ml_field_security: 'Verschlüsselung', ml_field_username: 'Benutzername', ml_field_password: 'Passwort', ml_field_pin: 'Fingerabdruck', ml_field_folder: 'Ordner',
      ml_field_ruleMode: 'Regel', ml_field_tagAddress: 'Tag-Adresse', ml_field_sinceDate: 'Datum', ml_field_maxPerRun: 'Mails pro Prüfung', ml_field_moveFolder: 'Verschiebe-Ordner', ml_field_allowedSenders: 'Absender', ml_field_unreadOnly: 'nur ungelesen', ml_field_markRead: 'als gelesen markieren', ml_field_deleteAfter: 'nach Import löschen', ml_field_textPdf: 'Text als PDF', ml_field_enabled: 'aktiviert',
      ml_wiz_title: 'Postfach verbinden', ml_wiz_edit: 'Mail-Konto bearbeiten', ml_wiz_step1: 'Anbieter', ml_wiz_step2: 'Verbindung', ml_wiz_step3: 'Test', ml_wiz_step4: 'Vorschau', ml_wiz_step5: 'Regeln',
      ml_wiz_next: 'Weiter', ml_wiz_back: 'Zurück', ml_wiz_cancel: 'Abbrechen', ml_wiz_provider: 'Mail-Anbieter wählen', ml_wiz_provider_help: 'Die Serverdaten werden eingetragen. Du kannst jeden Wert ändern.',
      ml_wiz_connect: 'Verbindungsdaten', ml_wiz_test: 'Verbindung testen', ml_wiz_testing: 'Teste Verbindung…', ml_wiz_retest: 'Erneut testen', ml_wiz_preview: 'Import-Vorschau', ml_wiz_previewing: 'Lese die letzten Mails…',
      ml_wiz_import: 'Speichern und jetzt prüfen', ml_wiz_save: 'Konto speichern', ml_wiz_skip_test: 'Ohne Test weiter', ml_wiz_saved: 'Mail-Konto gespeichert', ml_wiz_done: 'Fertig',
      ml_step_server: 'Server gefunden', ml_step_tls: 'Verschlüsselte Verbindung', ml_step_login: 'Anmeldung', ml_step_folder: 'Ordner', ml_step_pending: 'wartet', ml_step_running: 'prüfe…', ml_step_ok: 'ok', ml_step_fail: 'fehlgeschlagen',
      ml_step_server_ok: 'aufgelöst zu {ip}', ml_step_tls_ok: '{version} · {cipher}', ml_step_tls_issuer: 'Ausgestellt von {issuer}', ml_step_tls_valid: 'Gültig bis {date}', ml_step_tls_pinned: 'Fester Fingerabdruck', ml_step_folder_ok: '{name} · {n} Mails', ml_step_folder_missing: 'Ordner „{name}“ nicht gefunden',
      ml_pin_prompt: 'Diesen Fingerabdruck verwenden?', ml_pin_prompt_text: 'Das Zertifikat konnte nicht normal geprüft werden. Vergleiche den SHA-256-Fingerabdruck mit dem deines Mailservers und lege ihn nur fest, wenn er passt.', ml_pin_use: 'Fingerabdruck festlegen', ml_pin_copy: 'Fingerabdruck kopieren',
      ml_wiz_rules_title: 'Regeln und Nachbearbeitung', ml_wiz_rules_sub: 'Bestimme, welche Mails importiert werden und was danach mit ihnen passiert.',
      ml_wiz_confirm: 'Konto speichern', ml_wiz_confirm_text: 'Paperflow prüft dieses Postfach alle 10 Minuten und importiert passende Anhänge in den Posteingang. Du kannst jederzeit pausieren oder ändern.',
      ml_wiz_no_preview: 'Erst einen erfolgreichen Verbindungstest machen, um eine Vorschau zu sehen.',
      ml_prev_title: 'Was importiert würde', ml_prev_sub: 'Die letzten {n} Mails in „{folder}“, geprüft mit deinen Regeln. Diese Vorschau speichert nichts.',
      ml_prev_none: 'Keine Mails in diesem Ordner gefunden.', ml_prev_failed: 'Die Vorschau konnte nicht gelesen werden.', ml_prev_will: 'wird importiert', ml_prev_skip: 'übersprungen: {reason}', ml_prev_docs: '{n} Dokumente', ml_prev_doc: '1 Dokument', ml_prev_allow: 'Absender erlauben', ml_prev_allowed: 'Absender erlaubt', ml_prev_atts: 'Anhänge', ml_prev_import_note: 'Text als PDF behalten', ml_prev_confirm_ok: 'Jetzt importieren',
      ml_prev_confirm_title: 'Diese Mails jetzt importieren?', ml_prev_confirm_text: '{n} Mails würden in den Posteingang importiert. Dokumente werden nach deinen normalen Regeln geprüft und abgelegt.',
      ml_notes_title: 'Gut zu wissen', ml_notes_gmail: 'Gmail braucht ein App-Passwort (bei aktiver 2-Faktor-Anmeldung) oder OAuth, das Paperflow nicht unterstützt. Lege ein App-Passwort im Google-Konto an.', ml_notes_outlook: 'Microsoft 365 blockiert oft die Passwort-Anmeldung und verlangt OAuth. Versuche ein App-Passwort; schlägt die Anmeldung fehl, werden reine OAuth-Konten nicht unterstützt.', ml_notes_icloud: 'iCloud braucht ein App-Passwort aus deinem Apple-Konto.', ml_notes_gmx: 'Nutze dein Postfach-Passwort. IMAP muss in den GMX-Einstellungen aktiviert sein.', ml_notes_webde: 'Nutze dein Postfach-Passwort. IMAP muss in den web.de-Einstellungen aktiviert sein.', ml_notes_ionos: 'Nutze dein Postfach-Passwort. IMAP ist standardmäßig aktiv.', ml_notes_strato: 'Nutze dein Postfach-Passwort. IMAP ist standardmäßig aktiv.', ml_notes_fastmail: 'Fastmail braucht ein App-Passwort; normale Kontopasswörter funktionieren für IMAP nicht.', ml_notes_posteo: 'Nutze dein Postfach-Passwort. Posteo unterstützt IMAP über TLS.', ml_notes_mailboxorg: 'Nutze dein Postfach-Passwort; App-Passwörter sind optional.', ml_notes_libero: 'Nutze dein Postfach-Passwort. IMAP muss aktiviert sein.', ml_notes_aruba: 'Nutze dein Postfach-Passwort. IMAP ist standardmäßig aktiv.', ml_notes_proton: 'Proton braucht die lokal laufende Proton Bridge. Die Bridge nutzt eine lokale Adresse und ein selbstsigniertes Zertifikat; der Administrator muss lokale Server erlauben und du legst den Fingerabdruck fest.', ml_notes_custom: 'Server, Port und Verschlüsselung selbst eintragen. Es sind nur verschlüsselte Verbindungen erlaubt.',
      ml_local_hint: 'Lokale Adresse: der Administrator muss lokale Mailserver erlauben.', ml_oauth_hint: 'Reine OAuth-Konten werden nicht unterstützt.',
      ml_subject: 'Betreff enthält (optional)', ml_subject_ph: 'Rechnung, Quittung, Kontoauszug', ml_subject_help: 'Wörter mit Komma trennen. Nur Mails, deren Betreff eines davon enthält, werden importiert; Groß- und Kleinschreibung ist egal.', ml_skipimg: 'Bildanhänge ignorieren', ml_skipimg_help: 'Bilder wie JPG oder PNG (Logos, Signaturen, Fotos) werden nicht importiert, PDF-Dokumente weiterhin.', ml_field_subjectFilter: 'Betreff-Filter', ml_r_subject: 'Betreff passt nicht', ml_r_image: 'Bild ignoriert', ml_r_sender: 'Absender nicht erlaubt', ml_r_tag: 'Tag-Adresse fehlt', ml_r_old: 'älter als Einrichtungsdatum', ml_r_read: 'schon gelesen', ml_r_duplicate: 'Duplikat', ml_r_no_document: 'kein Dokument', ml_r_too_big: 'zu groß', ml_r_too_small: 'zu klein', ml_r_unsupported: 'nicht unterstützte Datei', ml_r_invite: 'Kalendereinladung', ml_r_error: 'Fehler', ml_r_text: 'Text als PDF', ml_r_unknown: 'übersprungen',
      ml_ek_auth: 'Anmeldung fehlgeschlagen. Benutzername und Passwort prüfen (App-Passwort?).', ml_ek_blocked: 'Diese Serveradresse ist vom Administrator nicht erlaubt.', ml_ek_budget: 'Die Prüfung dauerte zu lange oder war zu groß und wurde gestoppt.', ml_ek_cert: 'Das Zertifikat konnte nicht geprüft werden.', ml_ek_host: 'Der Servername ist ungültig oder zeigt auf eine blockierte Adresse.', ml_ek_limit: 'Ein Limit wurde überschritten.', ml_ek_mime: 'Die Mail konnte nicht sicher gelesen werden.', ml_ek_net: 'Der Server war nicht erreichbar.', ml_ek_protocol: 'Der Server hat eine ungültige Antwort gesendet.', ml_ek_starttls: 'Der Server bietet kein STARTTLS an.', ml_ek_timeout: 'Der Server hat nicht rechtzeitig geantwortet.', ml_ek_tls: 'Die verschlüsselte Verbindung ist fehlgeschlagen.', ml_ek_folder: 'Der Mail-Ordner wurde nicht gefunden.', ml_ek_invalid: 'Einige Felder fehlen oder sind ungültig.', ml_ek_disabled: 'Mail-in ist ausgeschaltet.', ml_ek_not_found: 'Konto nicht gefunden.', ml_ek_rate_limited: 'Zu viele Anfragen. Bitte kurz warten.', ml_ek_server: 'Unerwarteter Serverfehler.', ml_ek_forbidden: 'Du darfst Mail-in nicht nutzen.',
      ml_chip_checking: 'Mail-in · prüfe…', ml_chip_never: 'Mail-in · noch nicht geprüft', ml_chip_ok: 'Mail-in · letzte Prüfung {ago} · {n} neu', ml_chip_fail: 'Mail-in · letzte Prüfung {ago} · Problem', ml_chip_setup: 'Mail-in einrichten', ml_chip_none: 'Kein Postfach verbunden', ml_chip_new: '{n} neu', ml_chip_title: 'Mail-in-Einstellungen öffnen',
      ml_recent_title: 'Letzte Mail-Importe', ml_recent_none: 'Noch keine Dokumente aus Mails importiert.', ml_recent_imported: 'importiert', ml_recent_open: 'Öffnen',
      ml_prov_prefix: 'Aus Mail:', ml_prov_title: 'Aus einer Mail importiert', ml_prov_subject: 'Betreff', ml_prov_domain: 'Absender-Domain',
      ml_anim_aria: 'Mail-Dokumente wandern in den Posteingang'
    },
    it: {
      ml_title: 'Mail-in', ml_sub: 'Collega una casella IMAP e Paperflow archivia gli allegati come qualsiasi altro documento. Vengono letti solo gli allegati; il corpo delle mail non viene mai salvato.',
      ml_disabled: 'Mail-in è disattivato dall’amministratore.',
      ml_accounts: 'Account di posta', ml_no_accounts: 'Nessuna casella collegata. Collega una casella IMAP e Paperflow la controlla ogni 10 minuti per nuovi documenti.',
      ml_add: 'Aggiungi account di posta', ml_add_first: 'Collega una casella', ml_edit: 'Modifica account di posta', ml_check: 'Controlla ora', ml_checking: 'Controllo…', ml_check_all: 'Controlla tutti gli account',
      ml_last_check: 'Ultimo controllo: {ago}', ml_never: 'non ancora controllato', ml_next_in: 'Prossimo controllo automatico tra {n} min', ml_last_summary: 'Ultimo risultato: {s}',
      ml_recent_runs: 'Ultimi controlli', ml_runs_empty: 'Nessun controllo per ora.', ml_run_ok: 'ok', ml_run_fail: 'non riuscito', ml_limit_n: '{n} di {max} account usati',
      ml_rate_limited: 'Troppi controlli. Riprova tra {n} secondi.', ml_check_none: 'Nessun account attivo da controllare.', ml_check_done: 'Controllo finito: {s}',
      ml_err: 'Non è stato possibile salvare l’account di posta.', ml_err_disabled: 'Mail-in è disattivato dall’amministratore.', ml_err_limit: 'Stai già usando il numero massimo di account di posta.',
      ml_err_fields: 'Controlla: {f}', ml_err_delete: 'Non è stato possibile eliminare l’account di posta.', ml_err_check: 'Il controllo non è riuscito.', ml_err_id: 'Questo account di posta non esiste più.',
      ml_delete: 'Elimina account', ml_delete_title: 'Eliminare l’account di posta «{label}»?', ml_delete_text: 'I dati di connessione e lo storico degli import di questo account vengono eliminati. I documenti già importati restano nell’archivio.', ml_delete_ok: 'Elimina account', ml_deleted: 'Account di posta eliminato',
      ml_status_new: 'non ancora controllato', ml_status_ok: 'funziona', ml_status_error: 'problema temporaneo', ml_status_auth: 'accesso non riuscito', ml_status_cert: 'problema di certificato', ml_status_blocked: 'bloccato dalla politica del server', ml_status_off: 'in pausa',
      ml_enabled: 'Controlla questa casella automaticamente', ml_enabled_help: 'Spento: la casella è in pausa e non viene controllata né dal job in background né da «Controlla ora».',
      ml_rule_title: 'Quali mail contano', ml_rule_help: 'Vengono lette solo le mail che rispettano questa regola. Gli allegati entrano nella Posta in arrivo normale e passano da revisione e regole come ogni caricamento.',
      ml_rule_senders: 'Solo da mittenti consentiti', ml_rule_tag: 'Solo mail all’indirizzo con tag', ml_rule_any: 'Ogni mail con un allegato documento',
      ml_senders: 'Mittenti o domini consentiti', ml_senders_ph: 'fatture@esempio.it, fatture.esempio.org', ml_senders_help: 'Separati da virgola o a capo. Un indirizzo email corrisponde esattamente; un dominio corrisponde a tutti gli indirizzi sotto di esso. Parte vuoto: non si importa nulla finché non aggiungi un mittente o scegli un’altra regola.',
      ml_tag: 'Indirizzo con tag', ml_tag_ph: 'nome+paperflow@esempio.it', ml_tag_help: 'Corrisponde alle mail indirizzate a un indirizzo con «+tag» nella parte prima della @. Vuoto usa +paperflow su qualsiasi dominio.',
      ml_since: 'Importa mail più recenti del', ml_since_7: 'Ultimi 7 giorni', ml_since_30: 'Ultimi 30 giorni', ml_since_90: 'Ultimi 90 giorni', ml_since_help: 'Le mail più vecchie di questa data vengono saltate. Il valore predefinito è il giorno di creazione dell’account.',
      ml_unread: 'Solo mail non lette', ml_unread_help: 'Salta le mail già segnate come lette nella casella.',
      ml_max: 'Al massimo mail per controllo', ml_max_help: 'Tra 1 e {max}. Il resto viene ripreso al controllo successivo.',
      ml_after: 'Dopo l’elaborazione di una mail', ml_mark_read: 'Segna le mail come lette', ml_mark_read_help: 'Le mail elaborate ricevono il flag letto nella casella. Spento le lascia non lette.',
      ml_move: 'Sposta le mail in una cartella (facoltativo)', ml_move_ph: 'Paperflow/Importate', ml_move_help: 'La cartella viene creata se manca. Lascia vuoto per tenere le mail nella cartella in arrivo.',
      ml_delete_after: 'Elimina le mail dopo l’import', ml_delete_after_help: 'Opzionale. La mail viene rimossa dalla casella dopo l’elaborazione. I documenti importati restano in Paperflow.',
      ml_delete_warn: 'Attenzione: le mail eliminate non si possono recuperare. Attivalo solo se tieni comunque i documenti in Paperflow.',
      ml_textpdf: 'Mail senza documento: tieni il testo come PDF', ml_textpdf_help: 'Le mail di solo testo (e quelle i cui unici allegati vengono saltati) vengono salvate come PDF di testo chiaramente etichettato. File eseguibili e archivi non vengono mai importati.',
      ml_connected: 'Casella', ml_pin_set: 'impronta del certificato fissata', ml_pin_none: 'certificato verificato normalmente',
      ml_f_label: 'Nome di questo account', ml_f_label_ph: 'Posta di lavoro', ml_f_provider: 'Fornitore', ml_f_host: 'Server IMAP', ml_f_host_ph: 'imap.esempio.it', ml_f_port: 'Porta', ml_f_security: 'Cifratura',
      ml_f_security_tls: 'TLS (porta 993)', ml_f_security_starttls: 'STARTTLS (porta 143)', ml_sec_tls: 'TLS', ml_sec_starttls: 'STARTTLS', ml_f_user: 'Nome utente', ml_f_user_ph: 'tu@esempio.it', ml_f_password: 'Password o password per app',
      ml_f_password_edit: 'Nuova password (lascia vuoto per tenere quella salvata)', ml_f_password_keep: 'Una password è salvata. Inseriscine una nuova solo per cambiarla; cambiando server o nome utente serve sempre la password.',
      ml_f_pin: 'Impronta del certificato (facoltativa)', ml_f_pin_ph: '64 caratteri esadecimali', ml_f_pin_help: 'Solo per certificati autofirmati. Se impostata, la connessione viene fissata esattamente a questa impronta SHA-256 e il normale controllo CA viene saltato.',
      ml_f_folder: 'Cartella di posta', ml_f_folder_ph: 'INBOX', ml_f_folder_help: 'Cartella da leggere, di solito INBOX.',
      ml_field_label: 'nome', ml_field_provider: 'fornitore', ml_field_host: 'server', ml_field_port: 'porta', ml_field_security: 'cifratura', ml_field_username: 'nome utente', ml_field_password: 'password', ml_field_pin: 'impronta', ml_field_folder: 'cartella',
      ml_field_ruleMode: 'regola', ml_field_tagAddress: 'indirizzo con tag', ml_field_sinceDate: 'data', ml_field_maxPerRun: 'mail per controllo', ml_field_moveFolder: 'cartella di spostamento', ml_field_allowedSenders: 'mittenti', ml_field_unreadOnly: 'solo non lette', ml_field_markRead: 'segna come lette', ml_field_deleteAfter: 'elimina dopo import', ml_field_textPdf: 'testo come PDF', ml_field_enabled: 'attivo',
      ml_wiz_title: 'Collega una casella', ml_wiz_edit: 'Modifica account di posta', ml_wiz_step1: 'Fornitore', ml_wiz_step2: 'Connessione', ml_wiz_step3: 'Test', ml_wiz_step4: 'Anteprima', ml_wiz_step5: 'Regole',
      ml_wiz_next: 'Continua', ml_wiz_back: 'Indietro', ml_wiz_cancel: 'Annulla', ml_wiz_provider: 'Scegli il fornitore di posta', ml_wiz_provider_help: 'I dati del server vengono compilati per te. Puoi cambiare ogni valore.',
      ml_wiz_connect: 'Dati di connessione', ml_wiz_test: 'Prova connessione', ml_wiz_testing: 'Provo la connessione…', ml_wiz_retest: 'Riprova', ml_wiz_preview: 'Anteprima import', ml_wiz_previewing: 'Leggo le ultime mail…',
      ml_wiz_import: 'Salva e controlla ora', ml_wiz_save: 'Salva account', ml_wiz_skip_test: 'Continua senza test', ml_wiz_saved: 'Account di posta salvato', ml_wiz_done: 'Fine',
      ml_step_server: 'Server trovato', ml_step_tls: 'Connessione cifrata', ml_step_login: 'Accesso', ml_step_folder: 'Cartella', ml_step_pending: 'in attesa', ml_step_running: 'controllo…', ml_step_ok: 'ok', ml_step_fail: 'non riuscito',
      ml_step_server_ok: 'risolto in {ip}', ml_step_tls_ok: '{version} · {cipher}', ml_step_tls_issuer: 'Emesso da {issuer}', ml_step_tls_valid: 'Valido fino al {date}', ml_step_tls_pinned: 'Impronta fissata', ml_step_folder_ok: '{name} · {n} mail', ml_step_folder_missing: 'Cartella «{name}» non trovata',
      ml_pin_prompt: 'Usare questa impronta?', ml_pin_prompt_text: 'Non è stato possibile verificare il certificato normalmente. Confronta l’impronta SHA-256 con quella del tuo server di posta e fissala solo se corrisponde.', ml_pin_use: 'Fissa questa impronta', ml_pin_copy: 'Copia impronta',
      ml_wiz_rules_title: 'Regole e dopo l’elaborazione', ml_wiz_rules_sub: 'Decidi quali mail vengono importate e cosa succede loro dopo.',
      ml_wiz_confirm: 'Salva account', ml_wiz_confirm_text: 'Paperflow controllerà questa casella ogni 10 minuti e importerà gli allegati corrispondenti nella Posta in arrivo. Puoi metterlo in pausa o cambiarlo in qualsiasi momento.',
      ml_wiz_no_preview: 'Prima esegui un test di connessione riuscito per vedere un’anteprima.',
      ml_prev_title: 'Cosa verrebbe importato', ml_prev_sub: 'Le ultime {n} mail in «{folder}», verificate con le tue regole. Questa anteprima non salva nulla.',
      ml_prev_none: 'Nessuna mail trovata in questa cartella.', ml_prev_failed: 'Non è stato possibile leggere l’anteprima.', ml_prev_will: 'verrà importata', ml_prev_skip: 'saltata: {reason}', ml_prev_docs: '{n} documenti', ml_prev_doc: '1 documento', ml_prev_allow: 'Consenti questo mittente', ml_prev_allowed: 'Mittente consentito', ml_prev_atts: 'Allegati', ml_prev_import_note: 'Testo come PDF', ml_prev_confirm_ok: 'Importa ora',
      ml_prev_confirm_title: 'Importare queste mail ora?', ml_prev_confirm_text: '{n} mail verrebbero importate nella Posta in arrivo. I documenti vengono rivisti e archiviati dalle tue regole normali.',
      ml_notes_title: 'Buono a sapersi', ml_notes_gmail: 'Gmail richiede una password per app (con la verifica in due passaggi attiva) o OAuth, che Paperflow non supporta. Crea una password per app nel tuo account Google.', ml_notes_outlook: 'Microsoft 365 spesso blocca l’accesso con password e richiede OAuth. Prova una password per app; se l’accesso non riesce, gli account solo OAuth non sono supportati.', ml_notes_icloud: 'iCloud richiede una password per app creata nel tuo account Apple.', ml_notes_gmx: 'Usa la password della casella. IMAP deve essere attivo nelle impostazioni GMX.', ml_notes_webde: 'Usa la password della casella. IMAP deve essere attivo nelle impostazioni web.de.', ml_notes_ionos: 'Usa la password della casella. IMAP è attivo di default.', ml_notes_strato: 'Usa la password della casella. IMAP è attivo di default.', ml_notes_fastmail: 'Fastmail richiede una password per app; le password normali dell’account non funzionano per IMAP.', ml_notes_posteo: 'Usa la password della casella. Posteo supporta IMAP su TLS.', ml_notes_mailboxorg: 'Usa la password della casella; le password per app sono facoltative.', ml_notes_libero: 'Usa la password della casella. IMAP deve essere attivo.', ml_notes_aruba: 'Usa la password della casella. IMAP è attivo di default.', ml_notes_proton: 'Proton richiede Proton Bridge in esecuzione in locale. Il bridge usa un indirizzo locale e un certificato autofirmato; l’amministratore deve consentire i server locali e tu fissi l’impronta del certificato.', ml_notes_custom: 'Inserisci server, porta e cifratura da solo. Sono ammesse solo connessioni cifrate.',
      ml_local_hint: 'Indirizzo locale: l’amministratore deve consentire i server di posta locali.', ml_oauth_hint: 'Gli account solo OAuth non sono supportati.',
      ml_subject: 'L’oggetto contiene (facoltativo)', ml_subject_ph: 'fattura, ricevuta, estratto conto', ml_subject_help: 'Separa le parole con la virgola. Vengono importate solo le mail il cui oggetto ne contiene almeno una; maiuscole e minuscole non contano.', ml_skipimg: 'Ignora gli allegati immagine', ml_skipimg_help: 'Le immagini come JPG o PNG (loghi, firme, foto) non vengono importate, i documenti PDF sì.', ml_field_subjectFilter: 'filtro oggetto', ml_r_subject: 'oggetto non corrispondente', ml_r_image: 'immagine ignorata', ml_r_sender: 'mittente non consentito', ml_r_tag: 'indirizzo con tag mancante', ml_r_old: 'più vecchia della data di configurazione', ml_r_read: 'già letta', ml_r_duplicate: 'duplicato', ml_r_no_document: 'nessun documento', ml_r_too_big: 'troppo grande', ml_r_too_small: 'troppo piccolo', ml_r_unsupported: 'file non supportato', ml_r_invite: 'invito di calendario', ml_r_error: 'errore', ml_r_text: 'testo come PDF', ml_r_unknown: 'saltata',
      ml_ek_auth: 'Accesso non riuscito. Controlla nome utente e password (password per app?).', ml_ek_blocked: 'Questo indirizzo server non è consentito dall’amministratore.', ml_ek_budget: 'Il controllo ha richiesto troppo tempo o era troppo grande ed è stato fermato.', ml_ek_cert: 'Non è stato possibile verificare il certificato.', ml_ek_host: 'Il nome del server non è valido o punta a un indirizzo bloccato.', ml_ek_limit: 'È stato superato un limite.', ml_ek_mime: 'Non è stato possibile leggere la mail in sicurezza.', ml_ek_net: 'Server non raggiungibile.', ml_ek_protocol: 'Il server ha inviato una risposta non valida.', ml_ek_starttls: 'Il server non offre STARTTLS.', ml_ek_timeout: 'Il server non ha risposto in tempo.', ml_ek_tls: 'La connessione cifrata non è riuscita.', ml_ek_folder: 'La cartella di posta non è stata trovata.', ml_ek_invalid: 'Alcuni campi mancano o non sono validi.', ml_ek_disabled: 'Mail-in è disattivato.', ml_ek_not_found: 'Account non trovato.', ml_ek_rate_limited: 'Troppe richieste. Attendi un momento.', ml_ek_server: 'Errore del server imprevisto.', ml_ek_forbidden: 'Non puoi usare Mail-in.',
      ml_chip_checking: 'Mail-in · controllo…', ml_chip_never: 'Mail-in · non ancora controllato', ml_chip_ok: 'Mail-in · ultimo controllo {ago} · {n} nuovi', ml_chip_fail: 'Mail-in · ultimo controllo {ago} · problema', ml_chip_setup: 'Configura Mail-in', ml_chip_none: 'Nessuna casella collegata', ml_chip_new: '{n} nuovi', ml_chip_title: 'Apri le impostazioni Mail-in',
      ml_recent_title: 'Ultimi import da mail', ml_recent_none: 'Nessun documento importato da mail per ora.', ml_recent_imported: 'importato', ml_recent_open: 'Apri',
      ml_prov_prefix: 'Da mail:', ml_prov_title: 'Importato da una mail', ml_prov_subject: 'Oggetto', ml_prov_domain: 'Dominio del mittente',
      ml_anim_aria: 'I documenti delle mail entrano nella Posta in arrivo'
    }
  };


  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(M.STRINGS).forEach(function (l) { Object.assign(S[l], M.STRINGS[l]); }); }

  /* ---- pure helpers (mirror lib/Mail/*; the server decides) ---- */
  M.parseSenders = function (text) {
    var parts = Array.isArray(text) ? text : String(text == null ? '' : text).split(/[\s,;]+/), out = [];
    parts.forEach(function (s) {
      s = String(s == null ? '' : s).trim().toLowerCase().replace(/^@+/, '');
      if (s && s.length <= 190 && out.indexOf(s) < 0) { out.push(s); }
    });
    return out.slice(0, 200);
  };
  M.formatSenders = function (list) { return (Array.isArray(list) ? list : M.parseSenders(list)).join(', '); };
  M.dateOnly = function (v) { var s = String(v == null ? '' : v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; };
  M.sinceDays = function (todayIso, days) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(todayIso || ''));
    if (!m) { return ''; }
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
    d.setUTCDate(d.getUTCDate() - (+days || 0));
    return d.toISOString().slice(0, 10);
  };
  M.pinNormalize = function (s) { return String(s == null ? '' : s).toLowerCase().replace(/[:\s-]+/g, '').trim(); };
  M.providerMonogram = function (p) { return String((p && (p.monogram || (p.label || '').trim().charAt(0))) || '?').slice(0, 1).toUpperCase(); };
  M.providerById = function (providers, key) {
    var list = Array.isArray(providers) ? providers : [];
    for (var i = 0; i < list.length; i++) { if (list[i] && list[i].key === key) { return list[i]; } }
    return null;
  };
  M.emptyForm = function (providers, todayIso) {
    return { id: null, label: '', provider: '', host: '', port: 993, security: 'tls', username: '', password: '', pin: '', folder: 'INBOX',
      ruleMode: 'senders', allowedSenders: [], tagAddress: '', sinceDate: todayIso || '', unreadOnly: false, maxPerRun: 50,
      markRead: true, moveFolder: '', deleteAfter: false, textPdf: false, subjectFilter: '', skipImages: false, enabled: true, hasPassword: false };
  };
  M.accountToForm = function (acc) {
    acc = acc || {};
    var f = M.emptyForm([], M.dateOnly(acc.sinceDate));
    f.id = acc.id != null ? acc.id : null;
    ['label', 'provider', 'host', 'username', 'folder', 'ruleMode', 'tagAddress', 'moveFolder', 'subjectFilter'].forEach(function (k) { if (acc[k] != null) { f[k] = acc[k]; } });
    f.port = acc.port != null ? +acc.port : 993;
    f.security = acc.security === 'starttls' ? 'starttls' : 'tls';
    f.pin = acc.pin || '';
    f.allowedSenders = Array.isArray(acc.allowedSenders) ? acc.allowedSenders.slice() : M.parseSenders(acc.allowedSenders || '');
    f.sinceDate = M.dateOnly(acc.sinceDate);
    f.unreadOnly = acc.unreadOnly === true;
    f.maxPerRun = acc.maxPerRun != null ? +acc.maxPerRun : 50;
    f.markRead = acc.markRead !== false;
    f.deleteAfter = acc.deleteAfter === true;
    f.textPdf = acc.textPdf === true;
    f.skipImages = acc.skipImages === true;
    f.enabled = acc.enabled !== false;
    f.hasPassword = acc.hasPassword === true;
    f.password = '';
    return f;
  };
  /* form -> request body; on edit an empty password is left out so the saved one stays */
  M.formToPayload = function (f, opts) {
    opts = opts || {};
    var out = {
      label: String(f.label || '').trim(), provider: String(f.provider || ''), host: String(f.host || '').trim(), port: f.port === '' || f.port == null ? 0 : Number(f.port),
      security: f.security === 'starttls' ? 'starttls' : 'tls', username: String(f.username || '').trim(), pin: M.pinNormalize(f.pin),
      folder: String(f.folder || '').trim() || 'INBOX', ruleMode: f.ruleMode || 'senders', allowedSenders: Array.isArray(f.allowedSenders) ? f.allowedSenders.slice() : M.parseSenders(f.allowedSenders || ''),
      tagAddress: String(f.tagAddress || '').trim(), sinceDate: M.dateOnly(f.sinceDate), unreadOnly: f.unreadOnly === true,
      maxPerRun: f.maxPerRun === '' || f.maxPerRun == null ? 0 : Number(f.maxPerRun), markRead: f.markRead !== false,
      moveFolder: String(f.moveFolder || '').trim(), deleteAfter: f.deleteAfter === true, textPdf: f.textPdf === true, subjectFilter: String(f.subjectFilter || '').trim(), skipImages: f.skipImages === true, enabled: f.enabled !== false
    };
    if (f.id != null && f.id !== '') { out.id = +f.id; }
    if (f.password) { out.password = String(f.password); }
    if (opts.forTest || opts.forPreview) { delete out.label; delete out.maxPerRun; }
    if (opts.forTest || opts.forPreview) {
      if (f.id != null && f.id !== '') { out.accountId = +f.id; }
      delete out.id;
    }
    return out;
  };
  M.accountPayload = function (acc, overrides) {
    var f = M.accountToForm(acc);
    f.password = '';
    if (overrides) { Object.keys(overrides).forEach(function (k) { f[k] = overrides[k]; }); }
    return M.formToPayload(f);
  };
  M.statusKey = function (acc) {
    if (!acc || acc.enabled === false || acc.enabled === 0) { return 'ml_status_off'; }
    var s = acc.status || 'new';
    return ['new', 'ok', 'error', 'auth', 'cert', 'blocked'].indexOf(s) >= 0 ? 'ml_status_' + s : 'ml_status_new';
  };
  M.reasonKey = function (reason) { var k = 'ml_r_' + String(reason || ''); return S && S.en && S.en[k] ? k : 'ml_r_unknown'; };
  M.errorKey = function (kind) { var k = 'ml_ek_' + String(kind || ''); return S && S.en && S.en[k] ? k : 'ml_ek_server'; };
  M.fieldKey = function (field) { var k = 'ml_field_' + String(field || ''); return S && S.en && S.en[k] ? k : ''; };
  M.provParts = function (doc) {
    if (!doc || !doc.mailSender) { return null; }
    var d = M.dateOnly(doc.mailDate);
    return { sender: String(doc.mailSender), date: d, subject: String(doc.mailSubject || ''), domain: String(doc.mailDomain || '') };
  };
  M.recentMailDocs = function (recent) { return (Array.isArray(recent) ? recent : []).filter(function (x) { return x && x.mailSender; }); };

  var PF = root.PF;
  if (!PF || !PF.h || typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) { module.exports = M; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  M.status = null;
  M.checking = false;
  M.emit = function () {
    try { document.dispatchEvent(new root.CustomEvent('pf-mail-change', { detail: { status: M.status, checking: M.checking } })); } catch (e) { /* old browser */ }
  };
  M.errorText = function (e, fallbackKey) {
    var d = (e && e.data) || {};
    if (d.rateLimited || d.error === 'rate_limited' || (e && e.status === 429)) { return t('ml_rate_limited', { n: d.retryAfter || 30 }); }
    if (d.error === 'disabled') { return t('ml_err_disabled'); }
    if (d.error === 'limit') { return t('ml_err_limit'); }
    if (d.error === 'id') { return t('ml_err_id'); }
    if (d.error === 'invalid' && Array.isArray(d.fields)) {
      return t('ml_err_fields', { f: d.fields.map(function (f) { var k = M.fieldKey(f); return k ? t(k) : String(f); }).join(', ') });
    }
    if (d.error) { return t(M.errorKey(d.error)); }
    return t(fallbackKey || 'ml_err');
  };

  /* ------------------------------------------------------------------ API actions */
  M.loadStatus = function () {
    return PF.api('GET', '/api/mail/status').then(function (st) { M.status = st; return st; });
  };
  M.checkNow = function (accountId) {
    if (M.checking) { return Promise.resolve(null); }
    M.checking = true;
    M.emit();
    var body = accountId != null ? { accountId: +accountId } : {};
    return PF.api('POST', '/api/mail/check', body).then(function (r) {
      M.checking = false;
      if (r && r.status) { M.status = r.status; }
      M.emit();
      return r;
    }).catch(function (e) {
      M.checking = false;
      M.emit();
      throw e;
    });
  };
  M.summaryOf = function (r) {
    var list = (r && r.results) || [];
    if (!list.length) { return ''; }
    return list.map(function (x) { return x.ok ? (x.summary || '') : (x.label ? x.label + ': ' : '') + t(M.errorKey(x.error)); }).filter(Boolean).join(' · ');
  };
  M.checkAndToast = function (accountId, onDone) {
    return M.checkNow(accountId).then(function (r) {
      if (!r) { return r; }
      var s = M.summaryOf(r);
      PF.toast(r.ok ? t('ml_check_done', { s: s || 'ok' }) : (s || t('ml_err_check')), null, null, r.ok ? undefined : 'err');
      if (onDone) { onDone(r); }
      return r;
    }).catch(function (e) {
      PF.toast(M.errorText(e, 'ml_err_check'), null, null, 'err');
      if (onDone) { onDone(null); }
    });
  };

  /* ------------------------------------------------------------------ Inbox chip, strip, provenance, animation */
  M.inboxChip = function (c) {
    var ico = h('span', { class: 'pf-mail-chip-ico', 'aria-hidden': 'true' }, PF.icon('mail', 15));
    var txt = h('span', { class: 'pf-mail-chip-txt' });
    var dot = h('span', { class: 'pf-mail-chip-dot', 'aria-hidden': 'true' });
    var btn = h('button', { type: 'button', class: 'pf-mail-chip', title: t('ml_chip_title'), onclick: function () { location.hash = '#settings/mailin'; } }, ico, dot, txt);
    function render() {
      var st = M.status;
      btn.classList.toggle('checking', !!M.checking);
      btn.setAttribute('aria-busy', M.checking ? 'true' : 'false');
      btn.hidden = false;
      if (M.checking) { txt.textContent = t('ml_chip_checking'); btn.setAttribute('aria-label', t('ml_chip_checking')); return; }
      if (!st) { txt.textContent = t('ml_chip_none'); btn.setAttribute('aria-label', t('ml_chip_none')); return; }
      if (st.enabled === false) { btn.hidden = true; return; }
      var accounts = st.accounts || [];
      if (!accounts.length) {
        txt.textContent = t('ml_chip_setup');
        btn.setAttribute('aria-label', t('ml_chip_setup'));
        btn.classList.add('setup');
        return;
      }
      btn.classList.remove('setup');
      var ago = st.lastCheck ? PF.ago(st.lastCheck) : '';
      var last = (st.recentRuns || [])[0];
      var s, cls = '';
      if (!st.lastCheck) { s = t('ml_chip_never'); }
      else if (last && !last.ok) { s = t('ml_chip_fail', { ago: ago }); cls = 'fail'; }
      else { s = t('ml_chip_ok', { ago: ago, n: last ? last.docs : 0 }); cls = 'ok'; }
      btn.classList.toggle('ok', cls === 'ok');
      btn.classList.toggle('fail', cls === 'fail');
      txt.textContent = s;
      btn.setAttribute('aria-label', s + ' · ' + t('ml_chip_title'));
    }
    function onChange() { if (!btn.isConnected) { document.removeEventListener('pf-mail-change', onChange); return; } render(); }
    document.addEventListener('pf-mail-change', onChange);
    render();
    M.loadStatus().then(render).catch(function () { btn.hidden = true; });
    return btn;
  };

  M.inboxStrip = function (c) {
    if (!c || !c.S || !c.S.data || !c.docCard) { return null; }
    var list = M.recentMailDocs(c.S.data.recent).slice(0, 8);
    if (!list.length) { return null; }
    var row = h('div', { class: 'pf-mail-strip-row' }, list.map(function (d) { return c.docCard(d, { compact: true }); }));
    return h('section', { class: 'pf-card pf-mail-strip' },
      h('div', { class: 'pf-mail-strip-head' },
        h('h3', null, PF.icon('mail', 16), h('span', { text: t('ml_recent_title') })),
        h('a', { class: 'pf-btn pf-btn-ghost pf-btn-s', href: '#settings/mailin', text: t('ml_title') })),
      row);
  };

  M.provChip = function (doc, opts) {
    var p = M.provParts(doc);
    if (!p) { return null; }
    var text = t('ml_prov_prefix') + ' ' + p.sender + (p.date ? ' · ' + PF.date(p.date) : '');
    var title = [t('ml_prov_title'), p.subject ? t('ml_prov_subject') + ': ' + p.subject : null, p.domain ? t('ml_prov_domain') + ': ' + p.domain : null].filter(Boolean).join(' · ');
    return h('span', { class: 'pf-mail-prov' + (opts && opts.block ? ' block' : ''), title: title }, PF.icon('mail', 12), h('span', { text: text }));
  };

  /* decorative envelope -> document morph; CSS only animates transform and opacity */
  M.animateImport = function (host, count) {
    if (!host || PF.reduced()) { return; }
    var old = host.querySelector('.pf-mail-anim');
    if (old) { old.remove(); }
    var n = Math.max(1, Math.min(3, +count || 1));
    var envs = [];
    for (var i = 0; i < n; i++) {
      envs.push(h('span', { class: 'pf-mail-env e' + (i + 1), 'aria-hidden': 'true' }, PF.icon('mail', 18)));
    }
    var box = h('div', { class: 'pf-mail-anim', role: 'img', 'aria-label': t('ml_anim_aria') },
      h('div', { class: 'pf-mail-anim-stage' }, envs,
        h('span', { class: 'pf-mail-tray', 'aria-hidden': 'true' }, PF.icon('inbox', 22)),
        h('span', { class: 'pf-mail-doc', 'aria-hidden': 'true' }, PF.icon('file', 18))));
    host.appendChild(box);
    if (root.requestAnimationFrame) { root.requestAnimationFrame(function () { box.classList.add('run'); }); } else { box.classList.add('run'); }
    setTimeout(function () { box.remove(); }, 2600);
  };

  /* ------------------------------------------------------------------ Settings > Mail-in */
  M.settings = function (host, c) {
    var wrap = h('div', { class: 'pf-settings pf-mail-settings' });
    host.appendChild(wrap);
    var head = h('div', { class: 'pf-mail-head' });
    var cards = h('div', { class: 'pf-mail-cards' });
    wrap.appendChild(head);
    wrap.appendChild(cards);

    function reload() {
      return M.loadStatus().then(function () {
        draw();
        if (c && c.load) { c.load().catch(function () {}); }
      }).catch(function (e) {
        PF.toast(M.errorText(e, 'ml_err'), null, null, 'err');
        draw();
      });
    }
    function runCheck(id) {
      if (M.checking) { return; }
      var p = M.checkNow(id);
      draw();
      p.then(function (r) {
        if (!r) { return; }
        var s = M.summaryOf(r);
        PF.toast(r.ok ? t('ml_check_done', { s: s || 'ok' }) : (s || t('ml_err_check')), null, null, r.ok ? undefined : 'err');
        return reload();
      }).catch(function (e) {
        PF.toast(M.errorText(e, 'ml_err_check'), null, null, 'err');
        draw();
      });
    }
    function toggle(acc, on, input) {
      input.disabled = true;
      PF.api('POST', '/api/mail/accounts', M.accountPayload(acc, { enabled: on })).then(function () {
        return reload();
      }).catch(function (e) {
        input.checked = !on;
        input.disabled = false;
        PF.toast(M.errorText(e, 'ml_err'), null, null, 'err');
      });
    }
    function remove(acc) {
      PF.ws.confirm(t('ml_delete_title', { label: acc.label }), t('ml_delete_text'), t('ml_delete_ok'), true).then(function (yes) {
        if (!yes) { return; }
        PF.api('DELETE', '/api/mail/accounts/' + acc.id).then(function (r) {
          if (r && r.status) { M.status = r.status; }
          M.emit();
          PF.toast(t('ml_deleted'));
          return reload();
        }).catch(function (e) { PF.toast(M.errorText(e, 'ml_err_delete'), null, null, 'err'); });
      });
    }
    function accountCard(acc) {
      var providers = (M.status && M.status.providers) || [];
      var p = M.providerById(providers, acc.provider);
      var color = (p && p.color) || '#5a6577';
      var mono = p ? M.providerMonogram(p) : String(acc.label || '?').slice(0, 1).toUpperCase();
      var stKey = M.statusKey(acc);
      var rule = t('ml_rule_' + (acc.ruleMode || 'senders'));
      var sw = h('input', { type: 'checkbox', class: 'pf-switch', id: 'pf-mail-en-' + acc.id, checked: acc.enabled ? true : false, onchange: function () { toggle(acc, sw.checked, sw); } });
      var card = h('section', { class: 'pf-card pf-mail-acc' + (acc.enabled ? '' : ' off') },
        h('div', { class: 'pf-mail-acc-top' },
          h('span', { class: 'pf-mail-mono', style: { '--c': color }, 'aria-hidden': 'true', text: mono }),
          h('div', { class: 'pf-mail-acc-id' },
            h('h3', { text: acc.label || acc.username }),
            h('p', { class: 'pf-muted', text: [acc.username, acc.host + ':' + acc.port, t(acc.security === 'starttls' ? 'ml_sec_starttls' : 'ml_sec_tls')].join(' · ') })),
          h('span', { class: 'pf-mail-status s-' + stKey.replace('ml_status_', '') }, h('i', { 'aria-hidden': 'true' }), h('span', { text: t(stKey) }))),
        h('div', { class: 'pf-mail-acc-meta' },
          h('span', null, PF.icon('clock', 14), h('span', { text: acc.lastCheck ? t('ml_last_check', { ago: PF.ago(acc.lastCheck) }) : t('ml_never') })),
          acc.enabled && acc.nextCheck ? h('span', null, PF.icon('refresh', 14), h('span', { text: t('ml_next_in', { n: Math.max(1, Math.ceil((acc.nextCheck - Date.now() / 1000) / 60)) }) })) : null,
          h('span', null, PF.icon('shield', 14), h('span', { text: rule }))),
        acc.lastSummary ? h('p', { class: 'pf-mail-last' }, PF.icon('check', 14), h('span', { text: t('ml_last_summary', { s: acc.lastSummary }) })) : null,
        acc.statusDetail && !acc.enabled === false && acc.status && acc.status !== 'ok' && acc.status !== 'new' ? h('p', { class: 'pf-note warn pf-mail-detail' }, h('span', { text: t(M.errorKey(acc.status)) })) : null,
        acc.hasPin ? h('p', { class: 'pf-muted pf-small' }, PF.icon('lock', 12), h('span', { text: t('ml_pin_set') })) : null,
        h('div', { class: 'pf-mail-acc-actions' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', disabled: !acc.enabled || M.checking, onclick: function () { runCheck(acc.id); } }, PF.icon('refresh', 14), h('span', { text: M.checking ? t('ml_checking') : t('ml_check') })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () { M.wizard({ c: c, status: M.status, account: acc, onSaved: reload }); } }, PF.icon('edit', 14), h('span', { text: t('ml_edit') })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s pf-danger', onclick: function () { remove(acc); } }, PF.icon('trash', 14), h('span', { text: t('ml_delete') })),
          h('label', { class: 'pf-set pf-set-row pf-mail-acc-switch', for: 'pf-mail-en-' + acc.id }, h('span', { text: t('ml_enabled') }), sw)));
      return card;
    }

    function draw() {
      head.innerHTML = '';
      cards.innerHTML = '';
      var st = M.status;
      var accounts = (st && st.accounts) || [];
      var hasOn = accounts.some(function (a) { return a.enabled; });
      var actions = [];
      if (st && st.enabled !== false && accounts.length) {
        actions.push(h('button', { type: 'button', class: 'pf-btn', disabled: M.checking || !hasOn, onclick: function () { runCheck(null); } }, PF.icon('refresh', 16), h('span', { text: M.checking ? t('ml_checking') : t('ml_check_all') })));
      }
      if (st && st.enabled !== false) {
        actions.push(h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { M.wizard({ c: c, status: st, onSaved: reload }); } }, PF.icon('plus', 16), h('span', { text: t('ml_add') })));
      }
      head.appendChild(c.section(t('ml_title'), t('ml_sub'), actions, true));
      if (!st) { cards.appendChild(h('p', { class: 'pf-muted', text: '…' })); return; }
      if (st.enabled === false) {
        cards.appendChild(h('section', { class: 'pf-card' }, h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('ml_disabled') }))));
        return;
      }
      if (!accounts.length) {
        cards.appendChild(h('section', { class: 'pf-card pf-mail-empty' },
          h('span', { class: 'pf-mail-empty-ico', 'aria-hidden': 'true' }, PF.icon('mail', 30)),
          h('h3', { text: t('ml_no_accounts') }),
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { M.wizard({ c: c, status: st, onSaved: reload }); } }, PF.icon('plus', 16), h('span', { text: t('ml_add_first') }))));
      } else {
        accounts.forEach(function (acc) { cards.appendChild(accountCard(acc)); });
        var max = (st.limits && st.limits.maxAccounts) || 0;
        if (max) { cards.appendChild(h('p', { class: 'pf-muted pf-mail-limit', text: t('ml_limit_n', { n: accounts.length, max: max }) })); }
      }
      if (st.recentRuns && st.recentRuns.length) {
        cards.appendChild(h('section', { class: 'pf-card pf-mail-runs-card' },
          h('h3', { text: t('ml_recent_runs') }),
          h('ul', { class: 'pf-mail-runs' }, st.recentRuns.map(function (r) {
            return h('li', { class: r.ok ? 'ok' : 'fail' },
              h('span', { class: 'pf-mail-run-dot', 'aria-hidden': 'true' }),
              h('span', { class: 'pf-mail-run-main' }, h('b', { text: (r.label || t('ml_accounts')) + ' · ' + (r.ok ? t('ml_run_ok') : t('ml_run_fail')) }), h('small', { text: [r.summary, PF.ago(r.created)].filter(Boolean).join(' · ') })));
          }))));
      }
    }
    draw();
    M.loadStatus().then(draw).catch(function (e) { cards.innerHTML = ''; cards.appendChild(h('p', { class: 'pf-note warn' }, h('span', { text: M.errorText(e, 'ml_err') }))); });
  };

  /* ------------------------------------------------------------------ setup wizard */
  M.wizard = function (opts) {
    opts = opts || {};
    var c = opts.c || {};
    var providers = (opts.status && opts.status.providers) || (M.status && M.status.providers) || [];
    var editing = !!opts.account;
    var today = c.today ? c.today() : new Date().toISOString().slice(0, 10);
    var form = editing ? M.accountToForm(opts.account) : M.emptyForm(providers, today);
    if (!editing) { form.provider = ''; }
    var orig = editing ? { host: opts.account.host, username: opts.account.username } : null;
    var state = { step: editing ? 2 : 1, test: null, testOk: false, preview: null, saving: false, formError: '', seq: 0, previewSeq: 0 };
    var modal = PF.ws.modal({ title: editing ? t('ml_wiz_edit') : t('ml_wiz_title'), cls: 'pf-modal-m pf-mail-modal', body: [] });
    var box = modal.box;
    var bar = h('ol', { class: 'pf-mail-steps' });
    var stepHost = h('div', { class: 'pf-mail-step' });
    var foot = h('div', { class: 'pf-modal-actions pf-mail-wiz-foot' });
    box.appendChild(bar);
    box.appendChild(stepHost);
    box.appendChild(foot);

    function provider() { return M.providerById(providers, form.provider); }
    function fieldLabel(key) { var k = M.fieldKey(key); return k ? t(k) : key; }
    function setConnectionDirty() { state.test = null; state.testOk = false; state.preview = null; state.formError = ''; }
    function setRulesDirty() { state.preview = null; state.formError = ''; }
    function missingConnection() {
      var miss = [];
      if (!String(form.host || '').trim()) { miss.push('host'); }
      if (!String(form.username || '').trim()) { miss.push('username'); }
      if (!form.port || !isFinite(Number(form.port)) || Number(form.port) < 1 || Number(form.port) > 65535) { miss.push('port'); }
      if (!form.password && !form.hasPassword) { miss.push('password'); }
      if (editing && orig && !form.password && (String(form.host || '').trim() !== orig.host || String(form.username || '').trim() !== orig.username)) { if (miss.indexOf('password') < 0) { miss.push('password'); } }
      return miss;
    }
    function validateConnection() {
      var miss = missingConnection();
      if (miss.length) { state.formError = t('ml_err_fields', { f: miss.map(fieldLabel).join(', ') }); return false; }
      state.formError = '';
      return true;
    }
    function field(labelText, input, help, cls) {
      return h('label', { class: 'pf-set' + (cls ? ' ' + cls : '') }, h('b', { text: labelText }), input, help ? h('small', { class: 'pf-muted', text: help }) : null);
    }
    function checkRow(id, labelText, help, checked, onChange) {
      var inp = h('input', { type: 'checkbox', class: 'pf-switch', id: id, checked: checked ? true : false });
      inp.addEventListener('change', function () { onChange(inp.checked); });
      return h('label', { class: 'pf-set pf-set-row pf-mail-checkrow', for: id }, h('span', { class: 'pf-mail-checkrow-txt' }, h('b', { text: labelText }), help ? h('small', { class: 'pf-muted', text: help }) : null), inp);
    }
    function noteBox(p) {
      if (!p) { return null; }
      var key = 'ml_notes_' + p.note;
      var lines = [];
      if (S && S.en && S.en[key]) { lines.push(t(key)); }
      if (p.local) { lines.push(t('ml_local_hint')); }
      if (p.key === 'gmail' || p.key === 'outlook') { lines.push(t('ml_oauth_hint')); }
      if (!lines.length) { return null; }
      return h('div', { class: 'pf-note pf-mail-prov-note' }, PF.icon('shield', 16), h('div', null, lines.map(function (x) { return h('p', { text: x }); })));
    }
    function mono(p, cls) {
      return h('span', { class: 'pf-mail-mono ' + (cls || ''), style: { '--c': (p && p.color) || '#5a6577' }, 'aria-hidden': 'true', text: p ? M.providerMonogram(p) : '?' });
    }

    /* ---- step 1: provider ---- */
    function chooseProvider(p) {
      form.provider = p.key;
      form.host = p.host || '';
      form.port = p.port || 993;
      form.security = p.security === 'starttls' ? 'starttls' : 'tls';
      if (!form.label || providers.some(function (x) { return x.label === form.label; })) { form.label = p.label; }
      setConnectionDirty();
      render();
    }
    function buildStep1() {
      var grid = h('div', { class: 'pf-mail-providers' }, providers.map(function (p) {
        var on = form.provider === p.key;
        return h('button', { type: 'button', class: 'pf-mail-pick' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', style: { '--c': p.color || '#5a6577' }, onclick: function () { chooseProvider(p); } },
          mono(p), h('span', { class: 'pf-mail-pick-name', text: p.label }));
      }));
      var p = provider();
      return h('div', { class: 'pf-mail-wiz-pane' },
        h('h3', { text: t('ml_wiz_provider') }),
        h('p', { class: 'pf-muted', text: t('ml_wiz_provider_help') }),
        grid,
        p ? noteBox(p) : null);
    }

    /* ---- step 2: connection ---- */
    function buildStep2() {
      var p = provider();
      var labelIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-label', maxlength: 120, autocomplete: 'off', spellcheck: 'false', placeholder: t('ml_f_label_ph'), value: form.label || '' });
      labelIn.addEventListener('input', function () { form.label = labelIn.value; });
      var hostIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-host', autocomplete: 'off', spellcheck: 'false', inputmode: 'url', placeholder: t('ml_f_host_ph'), value: form.host || '' });
      hostIn.addEventListener('input', function () { form.host = hostIn.value; setConnectionDirty(); });
      var portIn = h('input', { type: 'number', class: 'pf-input', id: 'pf-mail-port', min: 1, max: 65535, inputmode: 'numeric', value: String(form.port || 993) });
      portIn.addEventListener('input', function () { form.port = portIn.value; setConnectionDirty(); });
      var secSel = h('select', { class: 'pf-input', id: 'pf-mail-security' },
        h('option', { value: 'tls', text: t('ml_f_security_tls') }), h('option', { value: 'starttls', text: t('ml_f_security_starttls') }));
      secSel.value = form.security === 'starttls' ? 'starttls' : 'tls';
      secSel.addEventListener('change', function () {
        var old = form.security;
        form.security = secSel.value;
        if (form.security === 'starttls' && String(form.port) === '993') { form.port = 143; portIn.value = '143'; }
        if (form.security === 'tls' && String(form.port) === '143') { form.port = 993; portIn.value = '993'; }
        if (old !== form.security) { setConnectionDirty(); }
      });
      var userIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-user', autocomplete: 'username', spellcheck: 'false', placeholder: t('ml_f_user_ph'), value: form.username || '' });
      userIn.addEventListener('input', function () { form.username = userIn.value; setConnectionDirty(); });
      var passIn = h('input', { type: 'password', class: 'pf-input', id: 'pf-mail-pass', autocomplete: 'new-password', spellcheck: 'false', value: form.password || '' });
      passIn.addEventListener('input', function () { form.password = passIn.value; setConnectionDirty(); });
      var pinIn = h('input', { type: 'text', class: 'pf-input pf-mail-mono-in', id: 'pf-mail-pin', autocomplete: 'off', spellcheck: 'false', placeholder: t('ml_f_pin_ph'), value: form.pin || '' });
      pinIn.addEventListener('input', function () { form.pin = pinIn.value; setConnectionDirty(); });
      var folderIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-folder', autocomplete: 'off', spellcheck: 'false', placeholder: t('ml_f_folder_ph'), value: form.folder || 'INBOX' });
      folderIn.addEventListener('input', function () { form.folder = folderIn.value; setConnectionDirty(); });
      return h('div', { class: 'pf-mail-wiz-pane' },
        h('h3', { text: t('ml_wiz_connect') }),
        p ? h('div', { class: 'pf-mail-wiz-prov' }, mono(p), h('b', { text: p.label })) : null,
        p ? noteBox(p) : null,
        h('div', { class: 'pf-mail-fields' },
          field(t('ml_f_label'), labelIn),
          field(t('ml_f_host'), hostIn, null, 'pf-mail-wide'),
          h('div', { class: 'pf-mail-row2' }, field(t('ml_f_port'), portIn), field(t('ml_f_security'), secSel)),
          field(t('ml_f_user'), userIn),
          field(editing && form.hasPassword ? t('ml_f_password_edit') : t('ml_f_password'), passIn, editing && form.hasPassword ? t('ml_f_password_keep') : null),
          field(t('ml_f_pin'), pinIn, t('ml_f_pin_help')),
          field(t('ml_f_folder'), folderIn, t('ml_f_folder_help'))),
        state.formError ? h('p', { class: 'pf-note warn', role: 'alert' }, h('span', { text: state.formError })) : null);
    }

    /* ---- step 3: live test ---- */
    function certDate(v) {
      if (v == null || v === '') { return ''; }
      var d = typeof v === 'number' ? new Date(v * 1000) : new Date(v);
      if (isNaN(d.getTime()) && typeof v === 'string') { d = new Date(v + ' 12:00 UTC'); }
      if (isNaN(d.getTime())) { return ''; }
      return PF.date(d.toISOString().slice(0, 10));
    }
    function stepDetail(key, st, status) {
      if (status === 'pending' || status === 'running') { return ''; }
      var err = state.test && state.test.error;
      if (key === 'server') {
        return status === 'ok' && st && st.resolvedIp ? t('ml_step_server_ok', { ip: st.resolvedIp }) : '';
      }
      if (key === 'tls') {
        if (status === 'ok' && st) {
          var parts = [];
          if (st.version || st.cipher) { parts.push(t('ml_step_tls_ok', { version: st.version || 'TLS', cipher: st.cipher || '' })); }
          if (st.issuer) { parts.push(t('ml_step_tls_issuer', { issuer: st.issuer })); }
          var d = certDate(st.validTo);
          if (d) { parts.push(t('ml_step_tls_valid', { date: d })); }
          if (st.pinned) { parts.push(t('ml_step_tls_pinned')); }
          return parts.join(' · ');
        }
        if (status === 'fail' && err && ['tls', 'cert', 'starttls'].indexOf(err) >= 0) { return t(M.errorKey(err)); }
        return '';
      }
      if (key === 'login') {
        if (status === 'fail' && err === 'auth') { return t(M.errorKey('auth')); }
        return '';
      }
      if (key === 'folder') {
        if (status === 'ok' && st) { return t('ml_step_folder_ok', { name: st.name || form.folder || 'INBOX', n: st.count || 0 }); }
        if (status === 'fail') {
          if (err === 'folder') { return t('ml_step_folder_missing', { name: (st && st.name) || form.folder || 'INBOX' }); }
          if (err) { return t(M.errorKey(err)); }
        }
        return '';
      }
      return '';
    }
    function buildChecks() {
      var keys = ['server', 'tls', 'login', 'folder'];
      var res = state.test && state.test.res;
      var display = (state.test && state.test.display) || {};
      return h('ul', { class: 'pf-mail-checks', role: 'list' }, keys.map(function (key, i) {
        var status = display[key] || (state.test && state.test.running ? (i === 0 ? 'running' : 'pending') : (res && res.steps && res.steps[i] && res.steps[i].ok ? 'ok' : 'fail'));
        if (state.test && state.test.running && !display[key]) { status = i === 0 ? 'running' : 'pending'; }
        var st = res && res.steps ? res.steps[i] : null;
        var icoName = status === 'ok' ? 'check' : (status === 'fail' ? 'close' : (status === 'running' ? 'refresh' : 'clock'));
        return h('li', { class: 'pf-mail-check s-' + status, dataset: { step: key } },
          h('span', { class: 'pf-mail-check-ico', 'aria-hidden': 'true' }, PF.icon(icoName, 15)),
          h('div', { class: 'pf-mail-check-txt' }, h('b', { text: t('ml_step_' + key) }), h('small', { text: stepDetail(key, st, status) })),
          h('span', { class: 'pf-mail-check-state', text: t('ml_step_' + status) }));
      }));
    }
    function redrawChecks() {
      if (state.step !== 3 || !state._checksHost || !state._checksHost.isConnected) { return; }
      state._checksHost.replaceWith(buildChecks());
      state._checksHost = stepHost.querySelector('.pf-mail-checks');
    }
    function buildPinPrompt(fp) {
      var copyBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () {
        if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(fp).then(function () { PF.toast(t('about_copied')); }).catch(function () {});
        }
      } }, PF.icon('copy', 14), h('span', { text: t('ml_pin_copy') }));
      var useBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-primary pf-btn-s', onclick: function () {
        form.pin = fp; pinInSync(); goTest();
      } }, PF.icon('lock', 14), h('span', { text: t('ml_pin_use') }));
      return h('div', { class: 'pf-note warn pf-mail-pin' },
        h('div', { class: 'pf-mail-pin-head' }, PF.icon('shield', 16), h('b', { text: t('ml_pin_prompt') })),
        h('p', { text: t('ml_pin_prompt_text') }),
        h('code', { class: 'pf-mail-pin-code', text: fp }),
        h('div', { class: 'pf-mail-pin-actions' }, copyBtn, useBtn));
    }
    function pinInSync() { /* the form value is read when step 2 is rebuilt */ }
    function buildStep3() {
      var tst = state.test || { running: false, res: null, error: null, display: {} };
      state._checksHost = buildChecks();
      var parts = [h('h3', { text: t('ml_wiz_test') }),
        tst.running ? h('p', { class: 'pf-muted pf-mail-testing' }, h('span', { class: 'pf-mail-spin', 'aria-hidden': 'true' }), h('span', { text: t('ml_wiz_testing') })) : null,
        state._checksHost];
      if (!tst.running && tst.res && !tst.res.ok && tst.error) {
        var tlsStep = (tst.res.steps || [])[1];
        if (tlsStep && tlsStep.fingerprint && (tst.error === 'cert' || tst.error === 'tls')) {
          parts.push(buildPinPrompt(String(tlsStep.fingerprint)));
        } else {
          parts.push(h('p', { class: 'pf-note warn', role: 'alert' }, PF.icon('alert', 16), h('span', { text: t(M.errorKey(tst.error)) })));
        }
      }
      if (!tst.running && !tst.res && tst.error) {
        parts.push(h('p', { class: 'pf-note warn', role: 'alert' }, PF.icon('alert', 16), h('span', { text: t(M.errorKey(tst.error)) })));
      }
      if (!tst.running && tst.res && tst.res.ok) {
        parts.push(h('p', { class: 'pf-note ok', role: 'status' }, PF.icon('check', 16), h('span', { text: t('ml_step_ok') })));
      }
      return h('div', { class: 'pf-mail-wiz-pane' }, parts);
    }
    function goTest() {
      if (!validateConnection()) { render(); return; }
      state.step = 3;
      state.test = { running: true, res: null, error: null, display: { server: 'running', tls: 'pending', login: 'pending', folder: 'pending' } };
      state.testOk = false;
      state.preview = null;
      render();
      runTest();
    }
    function runTest() {
      var seq = ++state.seq;
      var body = M.formToPayload(form, { forTest: true });
      PF.api('POST', '/api/mail/test', body).then(function (res) {
        if (seq !== state.seq || !box.isConnected) { return; }
        state.test.res = res;
        var keys = ['server', 'tls', 'login', 'folder'];
        var p = Promise.resolve();
        keys.forEach(function (key, i) {
          p = p.then(function () {
            if (seq !== state.seq || !box.isConnected) { return; }
            state.test.display[key] = 'running';
            redrawChecks();
            return PF.wait(130);
          }).then(function () {
            if (seq !== state.seq || !box.isConnected) { return; }
            var st = res.steps && res.steps[i];
            state.test.display[key] = st && st.ok ? 'ok' : 'fail';
            redrawChecks();
          });
        });
        return p.then(function () {
          if (seq !== state.seq || !box.isConnected) { return; }
          state.test.running = false;
          state.test.error = res.ok ? null : (res.error || 'server');
          state.test.message = res.message || '';
          state.testOk = !!res.ok;
          var steps = res.steps || [];
          state.test.display = {};
          keys.forEach(function (k, i) { state.test.display[k] = steps[i] && steps[i].ok ? 'ok' : 'fail'; });
          render();
        });
      }).catch(function (e) {
        if (seq !== state.seq || !box.isConnected) { return; }
        var kind = (e && e.data && e.data.error) || (e && e.status === 429 ? 'rate_limited' : 'server');
        state.test = { running: false, res: null, error: kind, message: '', display: { server: 'fail', tls: 'pending', login: 'pending', folder: 'pending' } };
        state.testOk = false;
        render();
      });
    }

    /* ---- step 4: preview ---- */
    function mailDate(v) { var d = M.dateOnly(v); return d ? PF.date(d) : ''; }
    function buildPreviewRow(m) {
      var importOk = m.verdict === 'import';
      var sender = m.from || m.email || m.domain || '';
      var sub = m.subject || '—';
      var verdict = importOk
        ? t('ml_prev_will') + (m.reason === 'text' ? ' · ' + t('ml_prev_import_note') : '') + (m.docs ? ' · ' + (m.docs === 1 ? t('ml_prev_doc') : t('ml_prev_docs', { n: m.docs })) : '')
        : t('ml_prev_skip', { reason: t(M.reasonKey(m.reason)) });
      var atts = (m.attachments || []).length ? h('ul', { class: 'pf-mail-pm-atts' }, m.attachments.map(function (a) {
        return h('li', { class: a.reason ? 'skip' : 'ok' },
          PF.icon(a.reason ? 'skip' : 'file', 12),
          h('span', { class: 'pf-mail-pm-att-name', text: a.name || '—' }),
          a.size != null ? h('span', { class: 'pf-mail-pm-att-size', text: PF.size(a.size) }) : null,
          a.reason ? h('span', { class: 'pf-mail-pm-att-why', text: t(M.reasonKey(a.reason)) }) : null);
      })) : null;
      var allowBtn = (!importOk && m.reason === 'sender' && m.allowSender) ? h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s pf-mail-allow', onclick: function () { allowSender(m); } }, PF.icon('plus', 14), h('span', { text: t('ml_prev_allow') })) : null;
      return h('article', { class: 'pf-mail-pm ' + (importOk ? 'import' : 'skip') },
        h('div', { class: 'pf-mail-pm-top' },
          h('div', { class: 'pf-mail-pm-who' }, h('b', { text: sender }), h('small', { text: [m.email && m.email !== sender ? m.email : null, mailDate(m.date)].filter(Boolean).join(' · ') })),
          h('span', { class: 'pf-mail-pm-verdict' }, h('span', { text: verdict }))),
        h('p', { class: 'pf-mail-pm-sub', text: sub }),
        atts,
        allowBtn ? h('div', { class: 'pf-mail-pm-actions' }, allowBtn) : null);
    }
    function allowSender(m) {
      if (!m || !m.allowSender) { return; }
      if (form.id != null) {
        PF.api('POST', '/api/mail/accounts/' + form.id + '/allow', { sender: m.allowSender }).then(function (acc) {
          if (acc && Array.isArray(acc.allowedSenders)) { form.allowedSenders = acc.allowedSenders.slice(); }
          PF.toast(t('ml_prev_allowed'));
          runPreview();
        }).catch(function (e) { PF.toast(M.errorText(e, 'ml_prev_failed'), null, null, 'err'); });
      } else {
        form.allowedSenders = M.parseSenders((form.allowedSenders || []).concat([m.allowSender]));
        form.ruleMode = 'senders';
        PF.toast(t('ml_prev_allowed'));
        runPreview();
      }
    }
    function runPreview() {
      if (!state.testOk) { return; }
      var my = ++state.previewSeq;
      state.preview = { loading: true, ok: false, mails: [], errorText: null, folder: form.folder || 'INBOX' };
      if (state.step === 4) { render(); }
      var body = M.formToPayload(form, { forPreview: true });
      body.count = 10;
      PF.api('POST', '/api/mail/preview', body).then(function (res) {
        if (my !== state.previewSeq || !box.isConnected) { return; }
        if (res && res.ok) {
          state.preview = { loading: false, ok: true, mails: res.mails || [], folder: res.folder || form.folder || 'INBOX', errorText: null };
        } else if (res && res.rateLimited) {
          state.preview = { loading: false, ok: false, mails: [], errorText: t('ml_rate_limited', { n: res.retryAfter || 30 }) };
        } else {
          state.preview = { loading: false, ok: false, mails: [], errorText: t(M.errorKey((res && res.error) || 'server')) };
        }
        if (state.step === 4) { render(); }
      }).catch(function (e) {
        if (my !== state.previewSeq || !box.isConnected) { return; }
        state.preview = { loading: false, ok: false, mails: [], errorText: M.errorText(e, 'ml_prev_failed') };
        if (state.step === 4) { render(); }
      });
    }
    function buildStep4() {
      var pv = state.preview;
      var parts = [h('h3', { text: t('ml_prev_title') }),
        h('p', { class: 'pf-muted', text: t('ml_prev_sub', { n: 10, folder: (pv && pv.folder) || form.folder || 'INBOX' }) })];
      if (!pv || pv.loading) {
        parts.push(h('div', { class: 'pf-mail-prev-loading', role: 'status' }, h('span', { class: 'pf-mail-spin', 'aria-hidden': 'true' }), h('span', { text: t('ml_wiz_previewing') })));
      } else if (!pv.ok) {
        parts.push(h('p', { class: 'pf-note warn', role: 'alert' }, PF.icon('alert', 16), h('span', { text: pv.errorText || t('ml_prev_failed') })));
      } else if (!pv.mails.length) {
        parts.push(h('p', { class: 'pf-muted', text: t('ml_prev_none') }));
      } else {
        parts.push(h('div', { class: 'pf-mail-prev' }, pv.mails.map(buildPreviewRow)));
      }
      return h('div', { class: 'pf-mail-wiz-pane' }, parts);
    }

    /* ---- step 5: rules and after-processing ---- */
    function buildStep5() {
      var ruleOpts = ['senders', 'tag', 'any'];
      var ruleInputs = [];
      var sendersTa = h('textarea', { class: 'pf-input', id: 'pf-mail-senders', rows: 3, placeholder: t('ml_senders_ph') });
      sendersTa.value = M.formatSenders(form.allowedSenders);
      sendersTa.addEventListener('input', function () { form.allowedSenders = M.parseSenders(sendersTa.value); setRulesDirty(); });
      var sendersWrap = field(t('ml_senders'), sendersTa, t('ml_senders_help'));
      var tagIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-tag', autocomplete: 'off', spellcheck: 'false', placeholder: t('ml_tag_ph'), value: form.tagAddress || '' });
      tagIn.addEventListener('input', function () { form.tagAddress = tagIn.value; setRulesDirty(); });
      var tagWrap = field(t('ml_tag'), tagIn, t('ml_tag_help'));
      function syncRules() {
        sendersWrap.hidden = form.ruleMode !== 'senders';
        tagWrap.hidden = form.ruleMode !== 'tag';
      }
      syncRules();
      var ruleSet = h('fieldset', { class: 'pf-mail-ruleset' },
        h('legend', { text: t('ml_rule_title') }),
        h('p', { class: 'pf-muted', text: t('ml_rule_help') }),
        h('div', { class: 'pf-mail-ruleopts' }, ruleOpts.map(function (mode, i) {
          var id = 'pf-mail-rule-' + mode;
          var inp = h('input', { type: 'radio', name: 'pf-mail-rule-mode', id: id, value: mode, checked: form.ruleMode === mode ? true : false });
          inp.addEventListener('change', function () { if (inp.checked) { form.ruleMode = mode; setRulesDirty(); syncRules(); } });
          ruleInputs.push(inp);
          return h('label', { class: 'pf-mail-ruleopt', for: id }, inp, h('span', { text: t('ml_rule_' + mode) }));
        })));
      var subjIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-subject', autocomplete: 'off', maxlength: 500, placeholder: t('ml_subject_ph'), value: form.subjectFilter || '' });
      subjIn.addEventListener('input', function () { form.subjectFilter = subjIn.value; setRulesDirty(); });
      var sinceIn = h('input', { type: 'date', class: 'pf-input', id: 'pf-mail-since', value: form.sinceDate || today });
      sinceIn.addEventListener('change', function () { form.sinceDate = sinceIn.value; setRulesDirty(); });
      function quick(days) {
        return h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () { form.sinceDate = M.sinceDays(today, days); sinceIn.value = form.sinceDate; setRulesDirty(); } }, h('span', { text: t('ml_since_' + days) }));
      }
      var sinceWrap = h('div', { class: 'pf-set' },
        h('label', { for: 'pf-mail-since' }, h('b', { text: t('ml_since') })),
        h('div', { class: 'pf-mail-since-row' }, sinceIn, h('div', { class: 'pf-mail-quick' }, quick(7), quick(30), quick(90))),
        h('small', { class: 'pf-muted', text: t('ml_since_help') }));
      var maxIn = h('input', { type: 'number', class: 'pf-input', id: 'pf-mail-max', min: 1, max: 500, inputmode: 'numeric', value: String(form.maxPerRun || 50) });
      maxIn.addEventListener('input', function () { form.maxPerRun = maxIn.value; });
      var moveIn = h('input', { type: 'text', class: 'pf-input', id: 'pf-mail-move', autocomplete: 'off', spellcheck: 'false', placeholder: t('ml_move_ph'), value: form.moveFolder || '' });
      moveIn.addEventListener('input', function () { form.moveFolder = moveIn.value; });
      var deleteWarn = h('p', { class: 'pf-note warn pf-mail-delete-warn', hidden: !form.deleteAfter }, PF.icon('alert', 16), h('span', { text: t('ml_delete_warn') }));
      return h('div', { class: 'pf-mail-wiz-pane' },
        h('h3', { text: t('ml_wiz_rules_title') }),
        h('p', { class: 'pf-muted', text: t('ml_wiz_rules_sub') }),
        ruleSet,
        sendersWrap, tagWrap,
        field(t('ml_subject'), subjIn, t('ml_subject_help')),
        checkRow('pf-mail-skipimg', t('ml_skipimg'), t('ml_skipimg_help'), form.skipImages, function (v) { form.skipImages = v; setRulesDirty(); }),
        sinceWrap,
        h('h4', { class: 'pf-mail-subhead', text: t('ml_after') }),
        checkRow('pf-mail-unread', t('ml_unread'), t('ml_unread_help'), form.unreadOnly, function (v) { form.unreadOnly = v; setRulesDirty(); }),
        field(t('ml_max'), maxIn, t('ml_max_help', { max: 500 })),
        checkRow('pf-mail-markread', t('ml_mark_read'), t('ml_mark_read_help'), form.markRead, function (v) { form.markRead = v; }),
        field(t('ml_move'), moveIn, t('ml_move_help')),
        checkRow('pf-mail-delete', t('ml_delete_after'), t('ml_delete_after_help'), form.deleteAfter, function (v) { form.deleteAfter = v; deleteWarn.hidden = !v; }),
        deleteWarn,
        checkRow('pf-mail-textpdf', t('ml_textpdf'), t('ml_textpdf_help'), form.textPdf, function (v) { form.textPdf = v; setRulesDirty(); }),
        checkRow('pf-mail-enabled', t('ml_enabled'), t('ml_enabled_help'), form.enabled, function (v) { form.enabled = v; }),
        state.formError ? h('p', { class: 'pf-note warn', role: 'alert' }, h('span', { text: state.formError })) : null);
    }

    /* ---- foot, steps, save ---- */
    function btn(text, cls, onclick, opts2) {
      opts2 = opts2 || {};
      var b = h('button', { type: 'button', class: 'pf-btn ' + (cls || ''), disabled: opts2.disabled ? true : false, onclick: onclick }, opts2.icon ? PF.icon(opts2.icon, 15) : null, h('span', { text: text }));
      return b;
    }
    function save(check) {
      if (state.saving) { return; }
      if (check) {
        PF.ws.confirm(t('ml_wiz_confirm'), t('ml_wiz_confirm_text'), t('ml_wiz_import')).then(function (yes) { if (yes) { doSave(true); } });
        return;
      }
      doSave(false);
    }
    function doSave(check) {
      state.saving = true;
      state.formError = '';
      render();
      var body = M.formToPayload(form);
      PF.api('POST', '/api/mail/accounts', body).then(function (acc) {
        state.saving = false;
        modal.close();
        PF.toast(t('ml_wiz_saved'));
        if (opts.onSaved) { try { opts.onSaved(acc); } catch (e) { /* ignore */ } }
        if (check && acc && acc.id != null) {
          M.checkAndToast(acc.id, function () { if (opts.onSaved) { try { opts.onSaved(acc); } catch (e) { /* ignore */ } } });
        }
      }).catch(function (e) {
        state.saving = false;
        state.formError = M.errorText(e, 'ml_err');
        render();
      });
    }
    function canReach(n) {
      if (n <= 2) { return true; }
      if (n === 3) { return missingConnection().length === 0; }
      if (n === 4) { return state.testOk; }
      if (n === 5) { return state.testOk && state.preview && state.preview.ok; }
      return false;
    }
    function goToStep(n) {
      if (n === state.step) { return; }
      if (n === 1 || n === 2) { state.step = n; render(); return; }
      if (n === 3) {
        if (!canReach(3)) { return; }
        state.step = 3;
        if (!state.test && !state.testOk) { goTest(); } else { render(); }
        return;
      }
      if (n === 4) {
        if (!state.testOk) { return; }
        state.step = 4;
        if (!state.preview || !state.preview.ok) { state.preview = { loading: true, ok: false, mails: [], errorText: null, folder: form.folder || 'INBOX' }; render(); runPreview(); }
        else { render(); }
        return;
      }
      if (n === 5) {
        if (!canReach(5)) { return; }
        state.step = 5; render();
      }
    }
    function renderBar() {
      bar.innerHTML = '';
      ['ml_wiz_step1', 'ml_wiz_step2', 'ml_wiz_step3', 'ml_wiz_step4', 'ml_wiz_step5'].forEach(function (key, i) {
        var n = i + 1, cur = state.step === n, done = n < state.step && canReach(n), reach = canReach(n) || cur;
        var b = h('button', { type: 'button', class: 'pf-mail-stepbtn' + (cur ? ' on' : '') + (done ? ' done' : ''), disabled: !reach || cur, 'aria-current': cur ? 'step' : null, onclick: function () { goToStep(n); } },
          h('span', { class: 'pf-mail-stepnum', 'aria-hidden': 'true', text: cur ? String(n) : (done ? '✓' : String(n)) }),
          h('span', { class: 'pf-mail-steplbl', text: t(key) }));
        bar.appendChild(h('li', { class: cur ? 'on' : '' }, b));
      });
    }
    function renderFoot() {
      foot.innerHTML = '';
      var step = state.step;
      if (step === 1) {
        foot.appendChild(btn(t('cancel'), 'pf-btn-ghost', function () { modal.close(); }));
        foot.appendChild(btn(t('ml_wiz_next'), 'pf-btn-primary', function () { if (!form.provider) { return; } state.step = 2; render(); }, { disabled: !form.provider }));
        return;
      }
      if (step === 2) {
        foot.appendChild(btn(t('ml_wiz_back'), 'pf-btn-ghost', function () { state.step = 1; render(); }));
        foot.appendChild(btn(t('ml_wiz_cancel'), 'pf-btn-ghost', function () { modal.close(); }));
        foot.appendChild(btn(t('ml_wiz_test'), 'pf-btn-primary', goTest, { icon: 'shield' }));
        return;
      }
      if (step === 3) {
        var running = state.test && state.test.running;
        foot.appendChild(btn(t('ml_wiz_back'), 'pf-btn-ghost', function () { state.step = 2; render(); }, { disabled: running }));
        foot.appendChild(btn(t('ml_wiz_retest'), 'pf-btn', goTest, { icon: 'refresh', disabled: running }));
        foot.appendChild(btn(t('ml_wiz_next'), 'pf-btn-primary', function () { goToStep(4); }, { disabled: running || !state.testOk }));
        return;
      }
      if (step === 4) {
        var pv = state.preview;
        foot.appendChild(btn(t('ml_wiz_back'), 'pf-btn-ghost', function () { state.step = 3; render(); }, { disabled: pv && pv.loading }));
        foot.appendChild(btn(t('ml_wiz_preview'), 'pf-btn', function () { runPreview(); }, { icon: 'refresh', disabled: pv && pv.loading }));
        foot.appendChild(btn(t('ml_wiz_next'), 'pf-btn-primary', function () { state.step = 5; render(); }, { disabled: !(pv && pv.ok) }));
        return;
      }
      foot.appendChild(btn(t('ml_wiz_back'), 'pf-btn-ghost', function () { state.step = 4; render(); }, { disabled: state.saving }));
      foot.appendChild(btn(t('ml_wiz_cancel'), 'pf-btn-ghost', function () { modal.close(); }, { disabled: state.saving }));
      foot.appendChild(btn(t('ml_wiz_save'), 'pf-btn', function () { save(false); }, { disabled: state.saving }));
      foot.appendChild(btn(t('ml_wiz_import'), 'pf-btn-primary', function () { save(true); }, { icon: 'check', disabled: state.saving }));
    }
    function render() {
      if (!box.isConnected) { return; }
      renderBar();
      stepHost.innerHTML = '';
      var content = state.step === 1 ? buildStep1() : (state.step === 2 ? buildStep2() : (state.step === 3 ? buildStep3() : (state.step === 4 ? buildStep4() : buildStep5())));
      stepHost.appendChild(content);
      renderFoot();
      PF.animate(stepHost, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
      var focus = stepHost.querySelector('[data-autofocus]');
      if (focus) { focus.focus(); }
    }
    render();
    return modal;
  };

  PF.mail = M;
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; }
})(typeof window !== 'undefined' ? window : globalThis);
