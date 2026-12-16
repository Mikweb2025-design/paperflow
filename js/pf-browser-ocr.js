/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Paperflow browser OCR. OCR and PDF creation stay on this device.
 * Pinned Tesseract.js/PDF.js/pdf-lib assets are served by this Nextcloud only.
 */
(function (root) {
  'use strict';
  var E = root.PFOcrEngine || (typeof require === 'function' ? require('./pf-ocr-engine.js') : null);
  var O = Object.assign({}, E);
  O.STRINGS = {
    de: {
      title: 'Aus einem Scan wird Text.', subtitle: 'Erkenne Text direkt auf diesem Gerät und übergib das fertige PDF an Paperflow.',
      back: 'Zurück zu Paperflow', local: 'OCR auf deinem Gerät', release: 'Browser-OCR', source: '1 · Dokument wählen',
      choose: 'PDF oder Bild auswählen', sample: 'Beispiel laden', limits: 'Bild-PDF mit bis zu 5 Seiten oder ein JPG/PNG · maximal 50 MiB',
      language: 'Sprache des Dokuments', german: 'Deutsch', english: 'Englisch', start: 'Text erkennen', cancel: 'Abbrechen',
      idle: 'Bereit, wenn du es bist.', selected: 'Dokument ausgewählt. Starte die Texterkennung.', loading: 'OCR wird vorbereitet …',
      page: 'Seite {n} von {total} wird erkannt …', preparing: 'Seite {n} von {total} wird vorbereitet …', building: 'Durchsuchbares PDF wird erstellt …',
      result: '2 · Erkannten Text prüfen', placeholder: 'Hier erscheint der erkannte Text. Bis zum Upload bleibt das Dokument auf deinem Gerät.',
      finished: '{pages} Seiten erkannt · {seconds} s · {chars} Zeichen', review: 'Bitte Beträge, Daten und Namen prüfen. OCR kann sich irren.',
      download: 'PDF herunterladen', upload: 'An Paperflow übergeben', uploading: 'PDF wird in den Eingang hochgeladen …',
      uploaded: '„{name}“ ist im Paperflow-Eingang. Dort kannst du es sortieren lassen.', open: 'Eingang öffnen',
      privacy: 'Die Erkennung läuft im Browser. Erst „An Paperflow übergeben“ lädt das fertige PDF in deinen Eingang hoch.',
      folder: 'Ziel: /{path}', empty: 'Kein lesbarer Text erkannt. Probiere einen deutlicheren Scan.', cancelled: 'Abgebrochen. Es wurde nichts hochgeladen.',
      too_big: 'Die Datei ist größer als 50 MiB.', type: 'Bitte ein PDF, JPG oder PNG auswählen.', too_many: 'Browser-OCR unterstützt höchstens 5 Seiten.',
      text_layer: 'Dieses PDF enthält bereits Text. Die Originaldatei bleibt unverändert und kann jetzt hochgeladen werden.', password: 'Passwortgeschützte PDFs werden nicht unterstützt.',
      failed: 'Die Erkennung ist fehlgeschlagen: {error}', upload_failed: 'Hochladen fehlgeschlagen: {error}', no_file: 'Bitte zuerst ein Dokument auswählen.',
      preview: 'Vorschau der zuletzt erkannten Seite', filename: 'Datei',
    },
    en: {
      title: 'Turn a scan into text.', subtitle: 'Recognise text on this device and send the finished PDF to Paperflow.',
      back: 'Back to Paperflow', local: 'OCR on your device', release: 'Browser OCR', source: '1 · Choose a document',
      choose: 'Choose a PDF or image', sample: 'Load example', limits: 'Image PDF with up to 5 pages or one JPG/PNG · maximum 50 MiB',
      language: 'Document language', german: 'German', english: 'English', start: 'Recognise text', cancel: 'Cancel',
      idle: 'Ready when you are.', selected: 'Document selected. Start text recognition.', loading: 'Preparing OCR …',
      page: 'Recognising page {n} of {total} …', preparing: 'Preparing page {n} of {total} …', building: 'Creating searchable PDF …',
      result: '2 · Check recognised text', placeholder: 'Recognised text appears here. Your document stays on this device until you upload it.',
      finished: '{pages} pages recognised · {seconds} s · {chars} characters', review: 'Check amounts, dates and names. OCR can make mistakes.',
      download: 'Download PDF', upload: 'Send to Paperflow', uploading: 'Uploading PDF to the inbox …',
      uploaded: '“{name}” is in the Paperflow inbox. You can have it sorted there.', open: 'Open inbox',
      privacy: 'Recognition runs in your browser. Only “Send to Paperflow” uploads the finished PDF to your inbox.',
      folder: 'Destination: /{path}', empty: 'No readable text recognised. Try a clearer scan.', cancelled: 'Cancelled. Nothing was uploaded.',
      too_big: 'The file is larger than 50 MiB.', type: 'Choose a PDF, JPG or PNG.', too_many: 'Browser OCR supports at most 5 pages.',
      text_layer: 'This PDF already contains text. The original file is unchanged and ready to upload.', password: 'Password-protected PDFs are not supported by browser OCR.',
      failed: 'Recognition failed: {error}', upload_failed: 'Upload failed: {error}', no_file: 'Choose a document first.',
      preview: 'Preview of the last recognised page', filename: 'File',
    },
    it: {
      title: 'Da scansione a testo.', subtitle: 'Riconosci il testo su questo dispositivo e invia il PDF a Paperflow.',
      back: 'Torna a Paperflow', local: 'OCR sul tuo dispositivo', release: 'OCR nel browser', source: '1 · Scegli un documento',
      choose: 'Scegli un PDF o immagine', sample: 'Carica esempio', limits: 'PDF immagine fino a 5 pagine o un JPG/PNG · massimo 50 MiB',
      language: 'Lingua del documento', german: 'Tedesco', english: 'Inglese', start: 'Riconosci testo', cancel: 'Annulla',
      idle: 'Pronto quando vuoi.', selected: 'Documento selezionato. Avvia il riconoscimento.', loading: 'Preparazione OCR …',
      page: 'Riconoscimento pagina {n} di {total} …', preparing: 'Preparazione pagina {n} di {total} …', building: 'Creazione PDF ricercabile …',
      result: '2 · Controlla il testo', placeholder: 'Il testo apparirà qui. Il documento resta sul dispositivo fino al caricamento.',
      finished: '{pages} pagine riconosciute · {seconds} s · {chars} caratteri', review: 'Controlla importi, date e nomi. L’OCR può sbagliare.',
      download: 'Scarica PDF', upload: 'Invia a Paperflow', uploading: 'Caricamento del PDF nella posta …',
      uploaded: '“{name}” è nella posta di Paperflow. Puoi ordinarlo lì.', open: 'Apri posta',
      privacy: 'Il riconoscimento avviene nel browser. Solo “Invia a Paperflow” carica il PDF nella posta.',
      folder: 'Destinazione: /{path}', empty: 'Nessun testo leggibile riconosciuto. Prova una scansione più chiara.', cancelled: 'Annullato. Nessun caricamento effettuato.',
      too_big: 'Il file supera 50 MiB.', type: 'Scegli un PDF, JPG o PNG.', too_many: 'L’OCR nel browser supporta al massimo 5 pagine.',
      text_layer: 'Questo PDF contiene già testo. Il file originale resta invariato e può essere caricato.', password: 'I PDF protetti da password non sono supportati.',
      failed: 'Riconoscimento fallito: {error}', upload_failed: 'Caricamento fallito: {error}', no_file: 'Scegli prima un documento.',
      preview: 'Anteprima dell’ultima pagina riconosciuta', filename: 'File',
    },
  };
  O.validate = function (file) { var code = E.validate(file); return code === 'unsupported' ? 'type' : code; };
  O.davUrl = function (dav, inbox, name) { return dav.replace(/\/$/, '') + '/' + inbox.split('/').filter(Boolean).concat(name ? [name] : []).map(encodeURIComponent).join('/'); };
  if (typeof module !== 'undefined' && module.exports) { module.exports = O; }
  root.PFBrowserOcr = O;
  if (typeof document === 'undefined') { return; }
  var host = document.getElementById('pf-browser-ocr');
  if (!host) { return; }
  var cfg = host.dataset, lang = O.STRINGS[cfg.lang] ? cfg.lang : 'en';
  var engine = E.create({ assets: cfg.assets, dataAssets: cfg.dataAssets, fontAssets: cfg.fontAssets });
  if (cfg.embedded === '1') {
    host.hidden = true;
    var pending = null;
    root.addEventListener('message', async function (event) {
      var data = event.data;
      if (event.origin !== root.location.origin || event.source !== root.parent || root.parent === root || !data || data.channel !== 'paperflow-ocr' || !/^[a-z0-9-]{8,80}$/.test(data.id || '')) { return; }
      if (data.type === 'cancel') { if (pending && pending.id === data.id) { pending.controller.abort(); } return; }
      if (data.type !== 'process' || pending || (data.operation !== 'probe' && !(data.file instanceof File))) { return; }
      var job = { id: data.id, controller: new AbortController() }; pending = job;
      var send = function (type, payload) { root.parent.postMessage(Object.assign({ channel: 'paperflow-ocr', id: job.id, type: type }, payload), root.location.origin); };
      try {
        var stack = root.PFStackEngine.create({ assets: cfg.assets, fontAssets: cfg.fontAssets });
        var settings = { signal: job.controller.signal, onProgress: function (progress) { send('progress', { progress: progress }); } };
        var output = data.operation === 'probe' ? await E.probe(engine, { language: data.language, signal: job.controller.signal, onProgress: settings.onProgress }) : data.operation === 'stack-analyze' ? await stack.analyze(data.file, settings) : data.operation === 'stack-cut' ? await stack.cut(data.file, data.choices, settings) : await engine.process(data.file, {
          language: data.language, limits: data.limits, force: data.force === true, inspect: data.inspect === true,
          analyze: data.operation === 'pdf-evidence', signal: settings.signal, onProgress: settings.onProgress,
        });
        send('result', { result: output });
      } catch (e) { send('error', { code: e.name === 'AbortError' ? 'cancelled' : (e.code || 'invalid') }); }
      finally { if (pending === job) { pending = null; } }
    });
    return;
  }
}(typeof window !== 'undefined' ? window : globalThis));
