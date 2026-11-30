/* Paperflow - admin settings: OCR tool detection with install hints, defaults, AI toggles, limits, groups. */
(function (root) {
  'use strict';
  var L = (typeof document !== 'undefined' && document.documentElement.lang || 'en').slice(0, 2);
  var T = {
    en: { title: 'Paperflow', intro: 'Paperless document inbox. These values apply to all accounts; users can change their own patterns.', tools: 'Text recognition on this server', level_full: 'Full: digital PDFs, scans and photos',
      level_text: 'Digital PDFs only (install OCR for scans)', level_basic: 'Basic: built-in reader for simple PDFs, scans are sorted by file name', found: 'found', missing: 'missing', langs: 'Tesseract languages', missing_langs: 'Missing languages',
      install: 'Install the tools (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud AI (optional)', ai_ocr: 'Use a Nextcloud AI provider for OCR when no local tool can read an image', ai_refine: 'Let the Nextcloud text model refine uncertain fields (only the extracted text is sent, to the provider configured in this Nextcloud)',
      ai_answer: 'Let the text model phrase the answers of “Ask your documents” (only aggregates are sent)', ai_status: 'Available task types', none: 'none',
      ai_provider: 'AI provider (OpenAI-compatible)', ai_classify: 'Classify every document automatically with this provider',
      ai_classify_hint: 'Off: classification stays local, exactly as before. On: type, correspondent, date, amount and deadline come from the model; your rules still win.',
      ai_base: 'Base URL', ai_key: 'API key', ai_model: 'Text model', ai_ocr_model: 'Vision/OCR model (optional, reads photos)',
      ai_preset: 'Fill in IONOS AI Model Hub', ai_test: 'Test connection', ai_testing: 'Testing…', ai_test_ok: 'Works', ai_test_fail: 'No answer',
      ai_privacy: 'Only the extracted text (or the photo) is sent to this provider. The key is stored in the app configuration.',
      ocr: 'Use the local OCR tools', searchable: 'Replace scanned PDFs with a searchable version (a file version keeps the original)', langs_set: 'OCR languages', max_mb: 'Largest file (MB)', max_pages: 'Pages to read at most',
      defaults: 'Defaults for new users', d_inbox: 'Inbox folder', d_name: 'File name pattern', d_folder: 'Folder pattern', d_threshold: 'Confidence to file on its own (%)', access: 'Access', groups: 'Only these groups (comma separated, empty = everybody)',
      paths: 'Custom tool paths (optional)', save: 'Save', saved: 'Saved', invalid: 'Please check:' },
    de: { title: 'Paperflow', intro: 'Papierloser Posteingang. Diese Werte gelten für alle Konten; Benutzer können ihre eigenen Muster ändern.', tools: 'Texterkennung auf diesem Server', level_full: 'Voll: digitale PDFs, Scans und Fotos',
      level_text: 'Nur digitale PDFs (für Scans OCR installieren)', level_basic: 'Basis: eingebauter Leser für einfache PDFs, Scans werden nach Dateinamen sortiert', found: 'gefunden', missing: 'fehlt', langs: 'Tesseract-Sprachen', missing_langs: 'Fehlende Sprachen',
      install: 'Werkzeuge installieren (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud-KI (optional)', ai_ocr: 'Einen Nextcloud-KI-Anbieter für OCR nutzen, wenn kein lokales Werkzeug ein Bild lesen kann', ai_refine: 'Unsichere Felder vom Nextcloud-Textmodell verbessern lassen (nur der erkannte Text geht an den in dieser Nextcloud eingerichteten Anbieter)',
      ai_answer: 'Antworten von „Frag deine Dokumente“ vom Textmodell formulieren lassen (nur Summen werden gesendet)', ai_status: 'Verfügbare Aufgabentypen', none: 'keine',
      ai_provider: 'KI-Anbieter (OpenAI-kompatibel)', ai_classify: 'Jedes Dokument automatisch mit diesem Anbieter einordnen',
      ai_classify_hint: 'Aus: die Einordnung bleibt lokal, genau wie bisher. An: Art, Absender, Datum, Betrag und Frist kommen vom Modell; deine Regeln haben weiter Vorrang.',
      ai_base: 'Basis-URL', ai_key: 'API-Schlüssel', ai_model: 'Textmodell', ai_ocr_model: 'Vision-/OCR-Modell (optional, liest Fotos)',
      ai_preset: 'IONOS AI Model Hub einsetzen', ai_test: 'Verbindung testen', ai_testing: 'Wird getestet…', ai_test_ok: 'Funktioniert', ai_test_fail: 'Keine Antwort',
      ai_privacy: 'Nur der erkannte Text (oder das Foto) geht an diesen Anbieter. Der Schlüssel liegt in der App-Konfiguration.',
      ocr: 'Lokale OCR-Werkzeuge verwenden', searchable: 'Gescannte PDFs durch eine durchsuchbare Fassung ersetzen (eine Dateiversion behält das Original)', langs_set: 'OCR-Sprachen', max_mb: 'Größte Datei (MB)', max_pages: 'Höchstens so viele Seiten lesen',
      defaults: 'Vorgaben für neue Benutzer', d_inbox: 'Eingangsordner', d_name: 'Dateinamen-Muster', d_folder: 'Ordner-Muster', d_threshold: 'Sicherheit für selbstständiges Ablegen (%)', access: 'Zugriff', groups: 'Nur diese Gruppen (mit Komma getrennt, leer = alle)',
      paths: 'Eigene Pfade der Werkzeuge (optional)', save: 'Speichern', saved: 'Gespeichert', invalid: 'Bitte prüfen:' },
    it: { title: 'Paperflow', intro: 'Posta in arrivo senza carta. Questi valori valgono per tutti gli account; gli utenti possono cambiare i propri schemi.', tools: 'Riconoscimento del testo su questo server', level_full: 'Completo: PDF digitali, scansioni e foto',
      level_text: 'Solo PDF digitali (installa l’OCR per le scansioni)', level_basic: 'Base: lettore integrato per PDF semplici, le scansioni sono ordinate per nome file', found: 'trovato', missing: 'manca', langs: 'Lingue di Tesseract', missing_langs: 'Lingue mancanti',
      install: 'Installare gli strumenti (Debian/Ubuntu, Docker, Alpine)', ai: 'IA di Nextcloud (facoltativa)', ai_ocr: 'Usa un fornitore IA di Nextcloud per l’OCR quando nessuno strumento locale può leggere un’immagine', ai_refine: 'Fai migliorare i campi incerti dal modello di testo di Nextcloud (viene inviato solo il testo estratto, al fornitore configurato in questo Nextcloud)',
      ai_answer: 'Fai formulare le risposte di «Chiedi ai documenti» dal modello di testo (vengono inviati solo i totali)', ai_status: 'Tipi di attività disponibili', none: 'nessuno',
      ai_provider: 'Fornitore IA (compatibile OpenAI)', ai_classify: 'Classifica automaticamente ogni documento con questo fornitore',
      ai_classify_hint: 'Spento: la classificazione resta locale, esattamente come ora. Acceso: tipo, mittente, data, importo e scadenza arrivano dal modello; le tue regole hanno comunque la precedenza.',
      ai_base: 'URL di base', ai_key: 'Chiave API', ai_model: 'Modello di testo', ai_ocr_model: 'Modello visione/OCR (facoltativo, legge le foto)',
      ai_preset: 'Compila IONOS AI Model Hub', ai_test: 'Prova connessione', ai_testing: 'Provo…', ai_test_ok: 'Funziona', ai_test_fail: 'Nessuna risposta',
      ai_privacy: 'Al fornitore viene inviato solo il testo estratto (o la foto). La chiave è salvata nella configurazione dell’app.',
      ocr: 'Usa gli strumenti OCR locali', searchable: 'Sostituisci i PDF scansionati con una versione ricercabile (una versione del file conserva l’originale)', langs_set: 'Lingue OCR', max_mb: 'File più grande (MB)', max_pages: 'Leggi al massimo pagine',
      defaults: 'Valori predefiniti per i nuovi utenti', d_inbox: 'Cartella posta', d_name: 'Schema nome file', d_folder: 'Schema cartelle', d_threshold: 'Sicurezza per archiviare da solo (%)', access: 'Accesso', groups: 'Solo questi gruppi (separati da virgola, vuoto = tutti)',
      paths: 'Percorsi personalizzati degli strumenti (facoltativo)', save: 'Salva', saved: 'Salvato', invalid: 'Controlla:' }
  };
  var t = function (k) { return (T[L] || T.en)[k] || T.en[k] || k; };
  if (typeof module !== 'undefined' && module.exports) { module.exports = T; return; }
  var PF = root.PF || {};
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
      var toolsState = el('span', { class: 'pf-pill ' + (tools.level === 'full' ? 'ok' : tools.level === 'text' ? 'warn' : 'bad'), text: t('level_' + tools.level) });
      host.innerHTML = '';
      host.appendChild(el('header', { class: 'pf-hero' },
        el('div', { class: 'pf-hero-main' }, el('h2', null, el('span', { class: 'pf-logo', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), t('title')), el('p', { class: 'pf-muted', text: t('intro') })),
        el('div', { class: 'pf-hero-pills' },
          el('div', { class: 'pf-hero-stat' }, el('span', { class: 'pf-pill-label', text: t('tools') }), toolsState),
          el('div', { class: 'pf-hero-stat' }, el('span', { class: 'pf-pill-label', text: t('ai_provider') }), aiState))));
      host.appendChild(el('div', { class: 'pf-adm-grid' },
        el('section', { class: 'pf-card pf-span' },
          el('div', { class: 'pf-card-head' }, el('h3', { text: t('ai_provider') }), el('span', { class: 'pf-pill ' + (ext.configured ? 'ok' : 'warn'), text: ext.configured ? (ext.model || '✓') : t('none') })),
          box('ai_classify', t('ai_classify')),
          el('p', { class: 'pf-muted', text: t('ai_classify_hint') }),
          el('div', { class: 'pf-adm-fields' }, txt('ai_base', t('ai_base'), 'text', 'pf-wide'), pw('ai_key', t('ai_key')), txt('ai_model', t('ai_model')), txt('ai_ocr_model', t('ai_ocr_model'))),
          el('div', { class: 'pf-row-actions' }, preset, test, testOut),
          el('p', { class: 'pf-muted pf-small', text: t('ai_privacy') })),
        el('section', { class: 'pf-card' }, el('h3', { text: t('tools') }), el('p', null, el('span', { class: 'pf-level ' + tools.level, text: t('level_' + tools.level) })), toolRows,
          el('p', null, el('b', { text: t('langs') + ': ' }), tools.langs.length ? tools.langs.join(', ') : '–'),
          tools.missingLangs.length ? el('p', { class: 'pf-muted', text: t('missing_langs') + ': ' + tools.missingLangs.join(', ') }) : null,
          el('details', null, el('summary', { text: t('install') }), hints)),
        el('section', { class: 'pf-card' }, el('h3', { text: 'OCR' }), box('ocr', t('ocr')), box('searchable_pdf', t('searchable')), txt('langs', t('langs_set')), txt('max_mb', t('max_mb'), 'number'), txt('max_pages', t('max_pages'), 'number')),
        el('section', { class: 'pf-card' }, el('h3', { text: t('ai') }), box('tp_ocr', t('ai_ocr')), box('ai_refine', t('ai_refine')), cfg.ai_answer !== undefined ? box('ai_answer', t('ai_answer')) : null,
          el('p', { class: 'pf-muted', text: t('ai_status') + ': ' + ([ai.ocr, ai.text ? 'core:text2text' : null].filter(Boolean).join(', ') || t('none')) })),
        el('section', { class: 'pf-card' }, el('h3', { text: t('defaults') }), txt('default_inbox', t('d_inbox')), txt('default_name', t('d_name')), txt('default_folder', t('d_folder')), txt('default_threshold', t('d_threshold'), 'number')),
        el('section', { class: 'pf-card' }, el('h3', { text: t('access') }), txt('groups', t('groups')), el('h3', { text: t('paths') }), txt('path_pdftotext', 'pdftotext'), txt('path_pdftoppm', 'pdftoppm'), txt('path_ocrmypdf', 'ocrmypdf'), txt('path_tesseract', 'tesseract'))));
      host.appendChild(el('p', { class: 'pf-actions' }, save, status));
    }).catch(function (e) { host.textContent = 'Paperflow: ' + e.message; });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})(typeof window !== 'undefined' ? window : globalThis);
