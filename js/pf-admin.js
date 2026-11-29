/* Paperflow - admin settings: OCR tool detection with install hints, defaults, AI toggles, limits, groups. */
(function (root) {
  'use strict';
  var L = (typeof document !== 'undefined' && document.documentElement.lang || 'en').slice(0, 2);
  var T = {
    en: { title: 'Paperflow', intro: 'Paperless document inbox. These values apply to all accounts; users can change their own patterns.', tools: 'Text recognition on this server', level_full: 'Full: digital PDFs, scans and photos',
      level_text: 'Digital PDFs only (install OCR for scans)', level_basic: 'Basic: built-in reader for simple PDFs, scans are sorted by file name', found: 'found', missing: 'missing', langs: 'Tesseract languages', missing_langs: 'Missing languages',
      install: 'Install the tools (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud AI (optional)', ai_ocr: 'Use a Nextcloud AI provider for OCR when no local tool can read an image', ai_refine: 'Let the Nextcloud text model refine uncertain fields (only the extracted text is sent, to the provider configured in this Nextcloud)',
      ai_answer: 'Let the text model phrase the answers of “Ask your documents” (only aggregates are sent)', ai_status: 'Available task types', none: 'none',
      ocr: 'Use the local OCR tools', searchable: 'Replace scanned PDFs with a searchable version (a file version keeps the original)', langs_set: 'OCR languages', max_mb: 'Largest file (MB)', max_pages: 'Pages to read at most',
      defaults: 'Defaults for new users', d_inbox: 'Inbox folder', d_name: 'File name pattern', d_folder: 'Folder pattern', d_threshold: 'Confidence to file on its own (%)', access: 'Access', groups: 'Only these groups (comma separated, empty = everybody)',
      paths: 'Custom tool paths (optional)', save: 'Save', saved: 'Saved', invalid: 'Please check:' },
    de: { title: 'Paperflow', intro: 'Papierloser Posteingang. Diese Werte gelten für alle Konten; Benutzer können ihre eigenen Muster ändern.', tools: 'Texterkennung auf diesem Server', level_full: 'Voll: digitale PDFs, Scans und Fotos',
      level_text: 'Nur digitale PDFs (für Scans OCR installieren)', level_basic: 'Basis: eingebauter Leser für einfache PDFs, Scans werden nach Dateinamen sortiert', found: 'gefunden', missing: 'fehlt', langs: 'Tesseract-Sprachen', missing_langs: 'Fehlende Sprachen',
      install: 'Werkzeuge installieren (Debian/Ubuntu, Docker, Alpine)', ai: 'Nextcloud-KI (optional)', ai_ocr: 'Einen Nextcloud-KI-Anbieter für OCR nutzen, wenn kein lokales Werkzeug ein Bild lesen kann', ai_refine: 'Unsichere Felder vom Nextcloud-Textmodell verbessern lassen (nur der erkannte Text geht an den in dieser Nextcloud eingerichteten Anbieter)',
      ai_answer: 'Antworten von „Frag deine Dokumente“ vom Textmodell formulieren lassen (nur Summen werden gesendet)', ai_status: 'Verfügbare Aufgabentypen', none: 'keine',
      ocr: 'Lokale OCR-Werkzeuge verwenden', searchable: 'Gescannte PDFs durch eine durchsuchbare Fassung ersetzen (eine Dateiversion behält das Original)', langs_set: 'OCR-Sprachen', max_mb: 'Größte Datei (MB)', max_pages: 'Höchstens so viele Seiten lesen',
      defaults: 'Vorgaben für neue Benutzer', d_inbox: 'Eingangsordner', d_name: 'Dateinamen-Muster', d_folder: 'Ordner-Muster', d_threshold: 'Sicherheit für selbstständiges Ablegen (%)', access: 'Zugriff', groups: 'Nur diese Gruppen (mit Komma getrennt, leer = alle)',
      paths: 'Eigene Pfade der Werkzeuge (optional)', save: 'Speichern', saved: 'Gespeichert', invalid: 'Bitte prüfen:' },
    it: { title: 'Paperflow', intro: 'Posta in arrivo senza carta. Questi valori valgono per tutti gli account; gli utenti possono cambiare i propri schemi.', tools: 'Riconoscimento del testo su questo server', level_full: 'Completo: PDF digitali, scansioni e foto',
      level_text: 'Solo PDF digitali (installa l’OCR per le scansioni)', level_basic: 'Base: lettore integrato per PDF semplici, le scansioni sono ordinate per nome file', found: 'trovato', missing: 'manca', langs: 'Lingue di Tesseract', missing_langs: 'Lingue mancanti',
      install: 'Installare gli strumenti (Debian/Ubuntu, Docker, Alpine)', ai: 'IA di Nextcloud (facoltativa)', ai_ocr: 'Usa un fornitore IA di Nextcloud per l’OCR quando nessuno strumento locale può leggere un’immagine', ai_refine: 'Fai migliorare i campi incerti dal modello di testo di Nextcloud (viene inviato solo il testo estratto, al fornitore configurato in questo Nextcloud)',
      ai_answer: 'Fai formulare le risposte di «Chiedi ai documenti» dal modello di testo (vengono inviati solo i totali)', ai_status: 'Tipi di attività disponibili', none: 'nessuno',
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
      var txt = function (k, label, type) { var i = el('input', { type: type || 'text', class: 'pf-input', id: 'pf-a-' + k, value: cfg[k] || '' }); inputs[k] = i; return el('label', { class: 'pf-set', for: 'pf-a-' + k }, el('b', { text: label }), i); };
      var toolRows = el('div');
      Object.keys(tools.tools).forEach(function (n) {
        var x = tools.tools[n];
        toolRows.appendChild(el('div', { class: 'pf-tool' }, el('b', { text: n }), el('span', { class: x.path ? 'ok' : 'no', text: x.path ? t('found') + ' ' + (x.version || '') : t('missing') })));
      });
      var hints = el('pre', { text: Object.keys(tools.hints).map(function (k) { return '# ' + k + '\n' + tools.hints[k]; }).join('\n\n') });
      var status = el('span', { class: 'pf-muted', role: 'status' });
      var save = el('button', { type: 'button', class: 'pf-btn pf-btn-primary', text: t('save') });
      save.addEventListener('click', function () {
        var body = {};
        Object.keys(inputs).forEach(function (k) { body[k] = inputs[k].type === 'checkbox' ? (inputs[k].checked ? '1' : '0') : inputs[k].value; });
        req('POST', '/admin/config', body).then(function () { status.textContent = t('saved'); }).catch(function (e) { status.textContent = t('invalid') + ' ' + ((e.data && e.data.fields) || []).join(', '); });
      });
      var ai = tools.ai || {};
      host.innerHTML = '';
      host.appendChild(el('h2', null, el('span', { class: 'pf-logo', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), t('title')));
      host.appendChild(el('p', { class: 'pf-muted', text: t('intro') }));
      host.appendChild(el('div', { class: 'pf-adm-grid' },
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
