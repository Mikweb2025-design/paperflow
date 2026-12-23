/* Paperflow - admin settings: OCR tool detection with install hints, defaults, AI toggles, limits, groups. */
(function (root) {
  'use strict';
  var L = (typeof document !== 'undefined' && document.documentElement.lang || 'en').slice(0, 2);
  var T = {
    en: { title: 'Paperflow', intro: 'Paperless document inbox. These values apply to all accounts; users can change their own patterns.', found: 'found', missing: 'missing', langs: 'Server languages', browser_langs: 'Browser languages', no_langs: 'No language models available', osd: 'Orientation and script detection (OSD)', limits_upload: 'Upload', limits_inbox: 'Server inbox', upload_pages: 'PDF pages for OCR', missing_langs: 'Missing languages',
      install: 'Install the tools (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud AI (optional)', ai_ocr: 'Use a Nextcloud AI provider for OCR when no local tool can read an image', ai_refine: 'Let the Nextcloud text model refine uncertain fields (only the extracted text is sent, to the provider configured in this Nextcloud)',
      ai_answer: 'Let the text model phrase the answers of “Ask your documents” (only aggregates are sent)', ai_status: 'Available task types', none: 'none',
      ai_provider: 'AI provider (OpenAI-compatible)', ai_classify: 'Classify every document automatically with this provider',
      ai_classify_hint: 'Off: classification stays local, exactly as before. On: type, correspondent, date, amount and deadline come from the model; your rules still win.',
      ai_base: 'Base URL', ai_key: 'API key', ai_model: 'Text model', ai_ocr_model: 'Vision/OCR model (optional, reads photos)',
      ai_preset: 'Fill in IONOS AI Model Hub', ai_test: 'Test connection', ai_testing: 'Testing…', ai_test_ok: 'Works', ai_test_fail: 'No answer',
      ai_privacy: 'Only the extracted text (or the photo) is sent to this provider. The key is stored in the app configuration.',
      server: 'On the server', ocr: 'Use server OCR for incoming files', server_on: 'Server OCR available', server_images: 'Server OCR available for images only', server_disabled: 'Server OCR is disabled', server_unavailable: 'Server OCR unavailable', level_text: 'PDF text only. Without recognised text, Paperflow uses the file name as a hint.', level_basic: 'Built-in PDF reader. Without recognised text, Paperflow uses the file name as a hint.', tool_settings: 'Tools and settings',
      langs_set: 'Server OCR languages', limits: 'Document processing limits', max_mb: 'File size (MiB)', max_pages: 'PDF pages read on the server',
      defaults: 'Defaults for new users', d_inbox: 'Inbox folder', d_name: 'File name pattern', d_folder: 'Folder pattern', d_threshold: 'Confidence to file on its own (%)', access: 'Access', groups: 'Only these groups (comma separated, empty = everybody)',
      paths: 'Custom tool paths (optional)', save: 'Save', saved: 'Saved', invalid: 'Please check:', mailin: 'Mail-in (IMAP inbox)', mail_on: 'Allow Mail-in for users', spaces_on: 'Allow shared spaces for users', mail_allow_local: 'Allow local and private IMAP servers', mail_allow_local_hint: 'Off by default. Only switch on if the mail server runs in your own network; public servers stay reachable.', mail_ports: 'Allowed ports (comma separated)', mail_hosts: 'Allowed hosts (comma separated, empty = any public host)', mail_accounts: 'Mailboxes per user', mail_mb: 'Max attachment size (MB)', mail_mails: 'Max mails per run', mail_bytes: 'Max data per run (MB)', mail_seconds: 'Time budget per run (seconds)' },
    de: { title: 'Paperflow', intro: 'Papierloser Posteingang. Diese Werte gelten für alle Konten; Benutzer können ihre eigenen Muster ändern.', found: 'gefunden', missing: 'fehlt', langs: 'Sprachen auf dem Server', browser_langs: 'Sprachen im Browser', no_langs: 'Keine Sprachmodelle verfügbar', osd: 'Erkennung von Seitenausrichtung und Schrift (OSD)', limits_upload: 'Upload', limits_inbox: 'Posteingang auf dem Server', upload_pages: 'PDF-Seiten für OCR', missing_langs: 'Fehlende Sprachen',
      install: 'Werkzeuge installieren (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud-KI (optional)', ai_ocr: 'Einen Nextcloud-KI-Anbieter für OCR nutzen, wenn kein lokales Werkzeug ein Bild lesen kann', ai_refine: 'Unsichere Felder vom Nextcloud-Textmodell verbessern lassen (nur der erkannte Text geht an den in dieser Nextcloud eingerichteten Anbieter)',
      ai_answer: 'Antworten von „Frag deine Dokumente“ vom Textmodell formulieren lassen (nur Summen werden gesendet)', ai_status: 'Verfügbare Aufgabentypen', none: 'keine',
      ai_provider: 'KI-Anbieter (OpenAI-kompatibel)', ai_classify: 'Jedes Dokument automatisch mit diesem Anbieter einordnen',
      ai_classify_hint: 'Aus: die Einordnung bleibt lokal, genau wie bisher. An: Art, Absender, Datum, Betrag und Frist kommen vom Modell; deine Regeln haben weiter Vorrang.',
      ai_base: 'Basis-URL', ai_key: 'API-Schlüssel', ai_model: 'Textmodell', ai_ocr_model: 'Vision-/OCR-Modell (optional, liest Fotos)',
      ai_preset: 'IONOS AI Model Hub einsetzen', ai_test: 'Verbindung testen', ai_testing: 'Wird getestet…', ai_test_ok: 'Funktioniert', ai_test_fail: 'Keine Antwort',
      ai_privacy: 'Nur der erkannte Text (oder das Foto) geht an diesen Anbieter. Der Schlüssel liegt in der App-Konfiguration.',
      server: 'Auf dem Server', ocr: 'Server-OCR erlauben', server_on: 'Server-OCR verfügbar', server_images: 'Server-OCR nur für Bilder verfügbar', server_disabled: 'Server-OCR ausgeschaltet', server_unavailable: 'Server-OCR nicht verfügbar', level_text: 'PDF-Text ist lesbar. Ohne erkannten Text dient der Dateiname als Hinweis.', level_basic: 'Eingebauter Textleser für PDFs. Ohne erkannten Text dient der Dateiname als Hinweis.', tool_settings: 'Werkzeuge und Einstellungen',
      langs_set: 'Sprachen für Server-OCR', limits: 'Grenzen der Dokumentverarbeitung', max_mb: 'Dateigröße (MiB)', max_pages: 'PDF-Seiten beim Auslesen auf dem Server',
      defaults: 'Vorgaben für neue Benutzer', d_inbox: 'Eingangsordner', d_name: 'Dateinamen-Muster', d_folder: 'Ordner-Muster', d_threshold: 'Sicherheit für selbstständiges Ablegen (%)', access: 'Zugriff', groups: 'Nur diese Gruppen (mit Komma getrennt, leer = alle)',
      paths: 'Eigene Pfade der Werkzeuge (optional)', save: 'Speichern', saved: 'Gespeichert', invalid: 'Bitte prüfen:', mailin: 'Mail-in (IMAP-Postfach)', mail_on: 'Mail-in für Benutzer erlauben', spaces_on: 'Gemeinsame Bereiche für Benutzer erlauben', mail_allow_local: 'Lokale und private IMAP-Server erlauben', mail_allow_local_hint: 'Standardmäßig aus. Nur einschalten, wenn der Mailserver im eigenen Netz läuft; öffentliche Server bleiben erreichbar.', mail_ports: 'Erlaubte Ports (mit Komma getrennt)', mail_hosts: 'Erlaubte Hosts (mit Komma getrennt, leer = jeder öffentliche Host)', mail_accounts: 'Postfächer pro Benutzer', mail_mb: 'Max. Anhangsgröße (MB)', mail_mails: 'Max. Mails pro Lauf', mail_bytes: 'Max. Daten pro Lauf (MB)', mail_seconds: 'Zeitbudget pro Lauf (Sekunden)' },
    it: { title: 'Paperflow', intro: 'Posta in arrivo senza carta. Questi valori valgono per tutti gli account; gli utenti possono cambiare i propri schemi.', found: 'trovato', missing: 'manca', langs: 'Lingue sul server', browser_langs: 'Lingue nel browser', no_langs: 'Nessun modello linguistico disponibile', osd: 'Rilevamento di orientamento e scrittura (OSD)', limits_upload: 'Caricamento', limits_inbox: 'Posta sul server', upload_pages: 'Pagine PDF per OCR', missing_langs: 'Lingue mancanti',
      install: 'Installare gli strumenti (Debian/Ubuntu, Docker, Alpine)', ai: 'IA di Nextcloud (facoltativa)', ai_ocr: 'Usa un fornitore IA di Nextcloud per l’OCR quando nessuno strumento locale può leggere un’immagine', ai_refine: 'Fai migliorare i campi incerti dal modello di testo di Nextcloud (viene inviato solo il testo estratto, al fornitore configurato in questo Nextcloud)',
      ai_answer: 'Fai formulare le risposte di «Chiedi ai documenti» dal modello di testo (vengono inviati solo i totali)', ai_status: 'Tipi di attività disponibili', none: 'nessuno',
      ai_provider: 'Fornitore IA (compatibile OpenAI)', ai_classify: 'Classifica automaticamente ogni documento con questo fornitore',
      ai_classify_hint: 'Spento: la classificazione resta locale, esattamente come ora. Acceso: tipo, mittente, data, importo e scadenza arrivano dal modello; le tue regole hanno comunque la precedenza.',
      ai_base: 'URL di base', ai_key: 'Chiave API', ai_model: 'Modello di testo', ai_ocr_model: 'Modello visione/OCR (facoltativo, legge le foto)',
      ai_preset: 'Compila IONOS AI Model Hub', ai_test: 'Prova connessione', ai_testing: 'Provo…', ai_test_ok: 'Funziona', ai_test_fail: 'Nessuna risposta',
      ai_privacy: 'Al fornitore viene inviato solo il testo estratto (o la foto). La chiave è salvata nella configurazione dell’app.',
      server: 'Sul server', ocr: 'Consenti OCR sul server', server_on: 'OCR sul server disponibile', server_images: 'OCR sul server disponibile solo per le immagini', server_disabled: 'OCR sul server disattivato', server_unavailable: 'OCR sul server non disponibile', level_text: 'Il testo dei PDF è leggibile. In assenza di testo riconosciuto, Paperflow usa il nome del file come indizio.', level_basic: 'Lettore PDF integrato. In assenza di testo riconosciuto, Paperflow usa il nome del file come indizio.', tool_settings: 'Strumenti e impostazioni',
      langs_set: 'Lingue OCR sul server', limits: 'Limiti di elaborazione dei documenti', max_mb: 'Dimensione del file (MiB)', max_pages: 'Pagine PDF lette sul server',
      defaults: 'Valori predefiniti per i nuovi utenti', d_inbox: 'Cartella posta', d_name: 'Schema nome file', d_folder: 'Schema cartelle', d_threshold: 'Sicurezza per archiviare da solo (%)', access: 'Accesso', groups: 'Solo questi gruppi (separati da virgola, vuoto = tutti)',
      paths: 'Percorsi personalizzati degli strumenti (facoltativo)', save: 'Salva', saved: 'Salvato', invalid: 'Controlla:', mailin: 'Mail-in (casella IMAP)', mail_on: 'Consenti Mail-in agli utenti', spaces_on: 'Consenti gli spazi condivisi agli utenti', mail_allow_local: 'Consenti server IMAP locali e privati', mail_allow_local_hint: 'Spento di default. Attivalo solo se il server di posta è nella tua rete; i server pubblici restano raggiungibili.', mail_ports: 'Porte consentite (separate da virgola)', mail_hosts: 'Host consentiti (separati da virgola, vuoto = qualsiasi host pubblico)', mail_accounts: 'Caselle per utente', mail_mb: 'Dimensione massima allegato (MB)', mail_mails: 'Max mail per esecuzione', mail_bytes: 'Max dati per esecuzione (MB)', mail_seconds: 'Tempo massimo per esecuzione (secondi)' }
  };
  var t = function (k) { return (T[L] || T.en)[k] || T.en[k] || (root.PFStrings && ((root.PFStrings[L] || root.PFStrings.en)[k])) || k; };
  if (typeof module !== 'undefined' && module.exports) { module.exports = T; return; }
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') { e.textContent = attrs[k]; } else if (k === 'class') { e.className = attrs[k]; } else if (attrs[k] != null) { e.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c != null) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); } }
    return e;
  }
  var url = function (p) { return root.OC.generateUrl('/apps/paperflow' + p); };
  var req = function (m, p, body) {
    return fetch(url(p), { method: m, headers: { requesttoken: root.OC.requestToken, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.data = j; throw e; } return j; }); });
  };
  function boot() {
    var host = document.getElementById('pf-admin');
    if (!host) { return; }
    host.classList.add('pf-root-admin');
    Promise.all([req('GET', '/admin/config'), req('GET', '/admin/tools')]).then(function (r) {
      var cfg = r[0].config, tools = r[1];
      var inputs = {};
      var box = function (k, label) { var i = el('input', { type: 'checkbox', class: 'pf-switch', id: 'pf-a-' + k }); i.checked = cfg[k] === '1'; inputs[k] = i; return el('label', { class: 'pf-set pf-set-row', for: 'pf-a-' + k }, el('span', null, el('b', { text: label })), i); };
      var txt = function (k, label, type, cls) { var i = el('input', { type: type || 'text', class: 'pf-input' + (cls ? ' ' + cls : ''), id: 'pf-a-' + k, value: cfg[k] || '' }); inputs[k] = i; return el('label', { class: 'pf-set' + (cls ? ' ' + cls : ''), for: 'pf-a-' + k }, el('b', { text: label }), i); };
      var pw = function (k, label) {
        var i = el('input', { type: 'password', class: 'pf-input', id: 'pf-a-' + k, value: cfg[k] || '', autocomplete: 'off', spellcheck: 'false' });
        inputs[k] = i;
        var eye = el('button', { type: 'button', class: 'pf-eye', 'aria-label': 'Show', text: '👁' });
        eye.addEventListener('click', function () { i.type = i.type === 'password' ? 'text' : 'password'; });
        return el('label', { class: 'pf-set', for: 'pf-a-' + k }, el('b', { text: label }), el('span', { class: 'pf-key-row' }, i, eye));
      };
      var ocrMode = el('select', { class: 'pf-input', id: 'pf-a-ocr_import_mode' });
      ['none', 'browser', 'server'].forEach(function (mode) {
        ocrMode.appendChild(el('option', { value: mode, text: t('ocr_choice_' + mode) }));
      });
      ocrMode.value = cfg.ocr_import_mode || 'browser';
      if (!ocrMode.value || (ocrMode.value === 'browser' && cfg.module_browser_ocr === '0')) { ocrMode.value = 'none'; }
      inputs.ocr_import_mode = ocrMode;
      var serverOption = ocrMode.options[2];
      var ocrChoices = el('div', { class: 'pf-set' }, el('h4', null, el('label', { for: ocrMode.id, text: t('ocr_choice_title') })), ocrMode);
      var languageNames = new Intl.DisplayNames([L], { type: 'language' });
      function languageName(code) {
        try { return languageNames.of(code.replace(/_/g, '-')); } catch (e) { return code; }
      }
      function languageList(codes) { return codes.map(languageName).join(', ') || t('no_langs'); }
      var serverLanguages = tools.langs.filter(function (code) { return code !== 'osd' && code !== 'equ'; });
      var serverLanguageNote = el('p', { class: 'pf-muted pf-admin-server-languages' }, el('b', { text: t('langs') }), ' · ', languageList(serverLanguages));
      var browserLanguageNote = el('p', { class: 'pf-muted pf-admin-browser-languages' }, el('b', { text: t('browser_langs') }), ' · ', languageList(tools.browserOcrLanguages));
      var browserLanguage = el('select', { class: 'pf-input', id: 'pf-a-ocr_browser_language' },
        el('option', { value: 'deu+eng', text: languageName('deu') + ' + ' + languageName('eng') }),
        el('option', { value: 'deu', text: languageName('deu') }), el('option', { value: 'eng', text: languageName('eng') }));
      browserLanguage.value = ['deu', 'eng'].includes(cfg.ocr_browser_language) ? cfg.ocr_browser_language : 'deu+eng';
      inputs.ocr_browser_language = browserLanguage;
      var browserLanguageRow = el('label', { class: 'pf-set', for: browserLanguage.id },
        el('b', { text: t('ocr_browser_language') }), browserLanguage);
      var server = tools.serverOcr;
      var serverToggle = server.imageReady ? box('ocr', t('ocr')) : null;
      var serverState = el('div', { role: 'status' });
      var fallback = el('p', { class: 'pf-muted', text: t(tools.tools.pdftotext?.path ? 'level_text' : 'level_basic') });
      function updateOcr() {
        var available = !!inputs.ocr?.checked;
        serverOption.disabled = !available;
        if (serverOption.disabled && ocrMode.value === 'server') { ocrMode.value = 'none'; }
        browserLanguageRow.hidden = ocrMode.value !== 'browser';
        var label = available ? (server.pdfReady ? 'server_on' : 'server_images') : (server.imageReady ? 'server_disabled' : 'server_unavailable');
        serverState.className = 'pf-sc-status ' + (available ? 'on' : 'off');
        serverState.replaceChildren(el('i', { 'aria-hidden': 'true' }), el('b', { text: t(label) }));
        fallback.hidden = available && server.pdfReady;
      }
      ocrMode.addEventListener('change', updateOcr);
      if (serverToggle) { inputs.ocr.addEventListener('change', updateOcr); }
      updateOcr();
      var toolRows = el('div');
      Object.keys(tools.tools).forEach(function (n) {
        var x = tools.tools[n];
        toolRows.appendChild(el('div', { class: 'pf-tool' }, el('b', { text: n }), el('span', { class: x.path ? 'ok' : 'no', text: x.path ? t('found') + ' ' + (x.version || '') : t('missing') })));
      });
      var hints = el('pre', { text: Object.keys(tools.hints).map(function (k) { return '# ' + k + '\n' + tools.hints[k]; }).join('\n\n') });
      var status = el('span', { class: 'pf-save-state', role: 'status' });
      var collect = function () {
        var body = {};
        Object.keys(inputs).forEach(function (k) { body[k] = inputs[k].type === 'checkbox' ? (inputs[k].checked ? '1' : '0') : inputs[k].value; });
        if (ocrMode.value === 'browser') { body.module_browser_ocr = '1'; }
        return body;
      };
      var saveAll = function () { return req('POST', '/admin/config', collect()); };
      var save = el('button', { type: 'button', class: 'pf-btn pf-btn-primary', text: t('save') });
      save.addEventListener('click', function () {
        status.textContent = '…';
        saveAll().then(function () { status.textContent = t('saved'); }).catch(function (e) { status.textContent = t('invalid') + ' ' + ((e.data && e.data.fields) || []).join(', '); });
      });
      var ai = tools.ai || {}, ext = tools.aiExternal || {};
      // AI provider card: credentials, preset and a live test
      var testOut = el('div', { class: 'pf-test-out', role: 'status' });
      var preset = el('button', { type: 'button', class: 'pf-btn pf-btn-ghost', text: t('ai_preset') });
      preset.addEventListener('click', function () {
        inputs.ai_base.value = 'https://openai.inference.de-txl.ionos.com/v1';
        inputs.ai_model.value = 'meta-llama/Llama-3.3-70B-Instruct';
        inputs.ai_ocr_model.value = 'lightonai/LightOnOCR-2-1B';
        inputs.ai_base.focus();
      });
      var test = el('button', { type: 'button', class: 'pf-btn', text: t('ai_test') });
      test.addEventListener('click', function () {
        test.disabled = true;
        testOut.className = 'pf-test-out';
        testOut.textContent = t('ai_testing');
        saveAll().then(function () { return req('POST', '/admin/ai-test'); }).then(function (j) {
          test.disabled = false;
          var x = j.result || {};
          if (j.ok) {
            testOut.className = 'pf-test-out ok';
            testOut.textContent = '✓ ' + t('ai_test_ok') + ': ' + [x.type, x.correspondent, x.amount != null ? (x.amount / 100).toFixed(2) + ' ' + (x.currency || 'EUR') : null, x.date].filter(Boolean).join(' · ');
          } else {
            testOut.className = 'pf-test-out bad';
            testOut.textContent = '✕ ' + t('ai_test_fail') + (j.raw ? ': ' + j.raw : '');
          }
        }).catch(function (e) {
          test.disabled = false;
          testOut.className = 'pf-test-out bad';
          testOut.textContent = '✕ ' + ((e.data && e.data.fields) || []).join(', ') || e.message;
        });
      });
      var aiState = el('span', { class: 'pf-pill ' + (ext.enabled && ext.configured ? 'ok' : 'warn'), text: ext.enabled && ext.configured ? (ext.model || 'AI') : t('none') });
      host.innerHTML = '';
      host.appendChild(el('header', { class: 'pf-hero' },
        el('div', { class: 'pf-hero-main' }, el('h2', null, el('span', { class: 'pf-logo', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), t('title')), el('p', { class: 'pf-muted', text: t('intro') })),
        el('div', { class: 'pf-hero-pills' },
          el('div', { class: 'pf-hero-stat' }, el('span', { class: 'pf-pill-label', text: t('ai_provider') }), aiState))));
      host.appendChild(el('div', { class: 'pf-adm-grid' },
        el('section', { class: 'pf-card pf-span' },
          el('div', { class: 'pf-card-head' }, el('h3', { text: t('ai_provider') }), el('span', { class: 'pf-pill ' + (ext.configured ? 'ok' : 'warn'), text: ext.configured ? (ext.model || '✓') : t('none') })),
          box('ai_classify', t('ai_classify')),
          el('p', { class: 'pf-muted', text: t('ai_classify_hint') }),
          el('div', { class: 'pf-adm-fields' }, txt('ai_base', t('ai_base'), 'text', 'pf-wide'), pw('ai_key', t('ai_key')), txt('ai_model', t('ai_model')), txt('ai_ocr_model', t('ai_ocr_model'))),
          el('div', { class: 'pf-row-actions' }, preset, test, testOut),
          el('p', { class: 'pf-muted pf-small', text: t('ai_privacy') })),
        el('section', { class: 'pf-card pf-span pf-admin-ocr' }, el('h3', { text: t('ocr_settings_title') }),
          el('div', { class: 'pf-admin-ocr-columns' },
            el('div', null, el('h4', { text: t('server') }), serverState, fallback, serverToggle, serverLanguageNote,
              el('details', null, el('summary', { text: t('tool_settings') }),
                txt('langs', t('langs_set')),
                tools.langs.includes('osd') ? el('p', { class: 'pf-muted pf-admin-ocr-osd', text: t('osd') }) : null,
                tools.missingLangs.length ? el('p', { class: 'pf-muted', text: t('missing_langs') + ': ' + languageList(tools.missingLangs) }) : null,
                toolRows,
                el('details', null, el('summary', { text: t('install') }), hints),
                el('h4', { text: t('paths') }), txt('path_pdftotext', 'pdftotext'), txt('path_pdftoppm', 'pdftoppm'), txt('path_ocrmypdf', 'ocrmypdf'), txt('path_tesseract', 'tesseract'))),
            el('div', null, ocrChoices, browserLanguageRow, browserLanguageNote)),
          el('details', { class: 'pf-admin-ocr-limits' }, el('summary', { text: t('limits') }),
            el('div', { class: 'pf-admin-ocr-columns pf-admin-ocr-limit-fields' },
              el('fieldset', null, el('legend', { text: t('limits_upload') }), txt('upload_max_mb', t('max_mb'), 'number'), txt('upload_max_pages', t('upload_pages'), 'number')),
              el('fieldset', null, el('legend', { text: t('limits_inbox') }), txt('max_mb', t('max_mb'), 'number'), txt('max_pages', t('max_pages'), 'number'))))),
        el('section', { class: 'pf-card' }, el('h3', { text: t('ai') }), box('tp_ocr', t('ai_ocr')), box('ai_refine', t('ai_refine')), cfg.ai_answer !== undefined ? box('ai_answer', t('ai_answer')) : null,
          el('p', { class: 'pf-muted', text: t('ai_status') + ': ' + ([ai.ocr, ai.text ? 'core:text2text' : null].filter(Boolean).join(', ') || t('none')) })),
        el('section', { class: 'pf-card' }, el('h3', { text: t('defaults') }), txt('default_inbox', t('d_inbox')), txt('default_name', t('d_name')), txt('default_folder', t('d_folder')), txt('default_threshold', t('d_threshold'), 'number')),
        el('section', { class: 'pf-card' }, el('h3', { text: t('access') }), txt('groups', t('groups')), box('spaces_enabled', t('spaces_on'))),
        el('section', { class: 'pf-card pf-span' }, el('h3', { text: t('mailin') }),
          box('mail_in', t('mail_on')),
          box('mail_allow_local', t('mail_allow_local')),
          el('p', { class: 'pf-muted pf-small', text: t('mail_allow_local_hint') }),
          el('div', { class: 'pf-adm-fields' },
            txt('mail_allowed_ports', t('mail_ports')), txt('mail_allowed_hosts', t('mail_hosts'), 'text', 'pf-wide'),
            txt('mail_max_accounts', t('mail_accounts'), 'number'), txt('mail_max_mb', t('mail_mb'), 'number'),
            txt('mail_max_mails', t('mail_mails'), 'number'), txt('mail_max_bytes_mb', t('mail_bytes'), 'number'),
            txt('mail_run_seconds', t('mail_seconds'), 'number')))));
      host.appendChild(el('p', { class: 'pf-actions' }, save, status));
    }).catch(function (e) { host.textContent = 'Paperflow: ' + e.message; });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})(typeof window !== 'undefined' ? window : globalThis);
