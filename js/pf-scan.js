/* Paperflow - phone document camera: live edge detection, perspective correction, enhancement, multi-page PDF, upload to the Inbox.
 * Pure image functions are exported for tests (node); the UI boots only when #pf-scan exists. No dependencies (uses PFPdf from pf-pdfbuild.js). */
(function (root) {
  'use strict';
  var V = {};

  /* =========================================================================================
   * Strings (en/de/it). The scan page loads only this file and pf-pdfbuild.js, so they live here;
   * PFStrings["scan_<key>"] wins when present (embedding/tests). See docs/dev/scanner.md.
   * ========================================================================================= */
  var STR = {
    en: {
      ocr_enabled: "Recognise text in this browser",
      ocr_limits: "Browser OCR currently supports up to 5 pages and a 50 MiB PDF (about 52.4 MB). Review the text before uploading.",
      ocr_language: "Document language",
      ocr_start: "Recognise text and review",
      ocr_working: "Recognising text on this device…",
      ocr_review: "Check recognised text",
      ocr_hint: "Compare the photo and text. Check amounts, dates and names.",
      ocr_page_position: "Page {n} of {total}",
      ocr_page_prev: "Previous page",
      ocr_page_next: "Next page",
      ocr_page_check: "Check this page",
      ocr_page_blank: "Page marked blank",
      ocr_page_no_text: "No text recognised",
      ocr_photo: "Photo",
      ocr_text: "Text",
      ocr_no_photo: "Photo preview unavailable",
      ocr_zoom: "Enlarge photo",
      ocr_zoom_out: "Fit photo",
      ocr_retake: "Retake this page",
      ocr_partial: "Text recognition is incomplete or could not be verified.",
      ocr_ack: "I have checked the incomplete result and want to keep it.",
      ocr_commit: "Save searchable PDF for review",
      ocr_commit_partial: "Keep incomplete PDF for review",
      ocr_back: "Back to captured pages",
      ocr_cancel: "Cancel recognition",
      ocr_error: "Recognition or saving failed. Your captured pages are retained.",
      ocr_blocked: "Browser OCR is disabled or unsupported. You can explicitly save an image PDF instead.",
      ocr_too_many: "Browser OCR supports at most five pages. Reduce the scan or explicitly save without OCR.",
      ocr_too_big: "The input or recognised PDF exceeds the browser OCR limit of 50 MiB (input: {size} MiB). Your photos are still here. Go back and remove duplicate or unneeded pages, or split them into smaller scans. Grayscale or black and white may also reduce the size. Then try OCR again.",
      ocr_saved: "{name} was saved for document review. The captured original is retained separately.",
      ocr_saved_title: "Saved for review",
      ocr_preview: "Open result PDF",
      ocr_raw: "Save image PDF without OCR",
      ocr_retry_upload: "Retry saving the reviewed result",
      ocr_committing: "Saving your confirmed result…",

      title: 'Scan', app: 'Paperflow Scan', hint_search: 'Point the camera at a document', hint_hold: 'Hold still…', hint_captured: 'Captured', hint_manual: 'Tap the shutter when ready',
      auto: 'Auto', manual: 'Manual', torch: 'Flash', close: 'Close', shutter: 'Take photo', done: 'Done', pages_n: '{n} pages', page_1: '1 page', page_n: 'Page {n}',
      adjust_title: 'Adjust corners', adjust_help: 'Drag the corners onto the edges of the page', retake: 'Retake', rotate: 'Rotate', keep: 'Keep', delete: 'Delete', edit: 'Edit corners', detect: 'Detect again',
      capture_blur: 'Capture may be blurry', capture_motion: 'Camera movement detected', capture_detail: 'Very little detail detected', capture_check: 'Check the text in the processed page. Movement does not always make the photo blurry.', capture_raw: 'The processed preview is unavailable. This is the original camera image.', capture_keep: 'Use anyway',
      more_tools: 'More', tools_title: 'Tools', transfer_title: 'Send to Paperflow', continue: 'Continue', move_earlier: 'Move page earlier', move_later: 'Move page later', photos: 'Photos', review_options: 'Document settings', review_pages: 'Arrange and edit pages', review_title: 'Your document', review_sub: 'Drag pages to reorder', mode: 'Look', mode_color: 'Colour', mode_gray: 'Greyscale', mode_bw: 'Black & white', autorotate: 'Auto-rotate pages',
      filename: 'File name', add_page: 'Add page', save: 'Save to Inbox', building: 'Building PDF…', uploading: 'Uploading…', processing: 'Straightening…',
      saved_title: 'In your Inbox', saved_text: '{name} has arrived. Paperflow reads and files it in a moment.', open_app: 'Open Paperflow', scan_more: 'Scan another',
      err_denied: 'Camera access is blocked. Allow the camera for this site in the browser settings, then try again.', err_nocam: 'No camera found on this device.', err_insecure: 'The camera only works over a secure (https) connection.',
      err_camera: 'The camera could not be started: {error}', err_upload: 'Upload failed: {error}', retry: 'Try again', pick: 'Choose photos', install: 'Install', install_ios: 'Tap Share, then “Add to Home Screen”.', install_browser: 'Open your browser menu and choose “Install app” or “Add to Home screen”, if available.',
      empty: 'No pages yet', discard: 'Discard {n} scanned pages?', offline: 'You are offline. Connect and tap “Try again”.', to_inbox: 'Goes to {path}', dest: 'Destination', dest_personal: 'Personal'
    },
    de: {
      ocr_enabled: "Text in diesem Browser erkennen",
      ocr_limits: "Browser-OCR unterstützt derzeit höchstens 5 Seiten und ein PDF mit 50 MiB (rund 52,4 MB). Den Text vor dem Hochladen prüfen.",
      ocr_language: "Dokumentsprache",
      ocr_start: "Text erkennen und prüfen",
      ocr_working: "Text wird auf diesem Gerät erkannt …",
      ocr_review: "Erkannten Text prüfen",
      ocr_hint: "Vergleiche Foto und Text. Prüfe Beträge, Daten und Namen.",
      ocr_page_position: "Seite {n} von {total}",
      ocr_page_prev: "Vorherige Seite",
      ocr_page_next: "Nächste Seite",
      ocr_page_check: "Diese Seite prüfen",
      ocr_page_blank: "Als leer erkannt",
      ocr_page_no_text: "Kein Text erkannt",
      ocr_photo: "Foto",
      ocr_text: "Text",
      ocr_no_photo: "Fotovorschau nicht verfügbar",
      ocr_zoom: "Foto vergrößern",
      ocr_zoom_out: "Foto einpassen",
      ocr_retake: "Seite neu aufnehmen",
      ocr_partial: "Die Texterkennung ist unvollständig oder konnte nicht bestätigt werden.",
      ocr_ack: "Ich habe das unvollständige Ergebnis geprüft und möchte es übernehmen.",
      ocr_commit: "Durchsuchbares PDF zur Prüfung speichern",
      ocr_commit_partial: "Unvollständiges PDF zur Prüfung übernehmen",
      ocr_back: "Zurück zu den Aufnahmen",
      ocr_cancel: "Erkennung abbrechen",
      ocr_error: "Erkennung oder Speichern fehlgeschlagen. Deine Aufnahmen bleiben erhalten.",
      ocr_blocked: "Browser-OCR ist gesperrt oder wird nicht unterstützt. Du kannst ausdrücklich ein Bild-PDF speichern.",
      ocr_too_many: "Browser-OCR unterstützt höchstens fünf Seiten. Scan verkleinern oder ausdrücklich ohne OCR speichern.",
      ocr_too_big: "Das Ausgangs-PDF oder das erkannte PDF überschreitet die Browser-OCR-Grenze von 50 MiB (Ausgangs-PDF: {size} MiB). Deine Fotos sind noch da. Gehe zurück und entferne doppelte oder nicht benötigte Seiten oder teile sie auf mehrere Scans auf. Auch Graustufen oder Schwarzweiß können die Datei verkleinern. Starte die Texterkennung danach erneut.",
      ocr_saved: "{name} wurde zur Dokumentprüfung gespeichert. Das aufgenommene Original bleibt separat erhalten.",
      ocr_saved_title: "Zur Prüfung gespeichert",
      ocr_preview: "Ergebnis-PDF öffnen",
      ocr_raw: "Bild-PDF ohne OCR speichern",
      ocr_retry_upload: "Geprüftes Ergebnis erneut speichern",
      ocr_committing: "Bestätigtes Ergebnis wird gespeichert …",

      title: 'Scannen', app: 'Paperflow Scan', hint_search: 'Kamera auf ein Dokument richten', hint_hold: 'Ruhig halten…', hint_captured: 'Aufgenommen', hint_manual: 'Auslöser tippen, wenn bereit',
      auto: 'Auto', manual: 'Manuell', torch: 'Licht', close: 'Schließen', shutter: 'Foto aufnehmen', done: 'Fertig', pages_n: '{n} Seiten', page_1: '1 Seite', page_n: 'Seite {n}',
      adjust_title: 'Ecken anpassen', adjust_help: 'Ziehe die Ecken auf die Kanten der Seite', retake: 'Neu aufnehmen', rotate: 'Drehen', keep: 'Übernehmen', delete: 'Löschen', edit: 'Ecken bearbeiten', detect: 'Neu erkennen',
      capture_blur: 'Aufnahme möglicherweise unscharf', capture_motion: 'Kamerabewegung erkannt', capture_detail: 'Wenig Details erkannt', capture_check: 'Prüfe die Schrift auf der aufbereiteten Seite. Bewegung macht ein Foto nicht immer unscharf.', capture_raw: 'Die aufbereitete Vorschau ist nicht verfügbar. Dies ist das ursprüngliche Kamerabild.', capture_keep: 'Trotzdem verwenden',
      more_tools: 'Mehr', tools_title: 'Werkzeuge', transfer_title: 'An Paperflow übergeben', continue: 'Weiter', move_earlier: 'Seite nach vorn', move_later: 'Seite nach hinten', photos: 'Fotos', review_options: 'Dokumenteinstellungen', review_pages: 'Seiten ordnen und bearbeiten', review_title: 'Dein Dokument', review_sub: 'Seiten zum Sortieren ziehen', mode: 'Darstellung', mode_color: 'Farbe', mode_gray: 'Graustufen', mode_bw: 'Schwarz-Weiß', autorotate: 'Seiten automatisch drehen',
      filename: 'Dateiname', add_page: 'Seite hinzufügen', save: 'In den Posteingang', building: 'PDF wird erstellt…', uploading: 'Wird hochgeladen…', processing: 'Wird begradigt…',
      saved_title: 'Im Posteingang', saved_text: '{name} ist angekommen. Paperflow liest und sortiert es gleich ein.', open_app: 'Paperflow öffnen', scan_more: 'Weiteres scannen',
      err_denied: 'Der Kamerazugriff ist blockiert. Erlaube die Kamera für diese Seite in den Browser-Einstellungen und versuche es erneut.', err_nocam: 'Auf diesem Gerät wurde keine Kamera gefunden.', err_insecure: 'Die Kamera funktioniert nur über eine sichere (https) Verbindung.',
      err_camera: 'Die Kamera konnte nicht gestartet werden: {error}', err_upload: 'Hochladen fehlgeschlagen: {error}', retry: 'Erneut versuchen', pick: 'Fotos auswählen', install: 'Installieren', install_ios: 'Tippe auf Teilen und dann „Zum Home-Bildschirm“.', install_browser: 'Öffne das Browsermenü und wähle, falls verfügbar, „App installieren“ oder „Zum Startbildschirm hinzufügen“.',
      empty: 'Noch keine Seiten', discard: '{n} gescannte Seiten verwerfen?', offline: 'Du bist offline. Verbinde dich und tippe auf „Erneut versuchen“.', to_inbox: 'Landet in {path}', dest: 'Ziel', dest_personal: 'Persönlich'
    },
    it: {
      ocr_enabled: "Riconosci testo nel browser",
      ocr_limits: "OCR nel browser: massimo 5 pagine e PDF di 50 MiB (circa 52,4 MB). Controlla il testo prima di caricare.",
      ocr_language: "Lingua del documento",
      ocr_start: "Riconosci e controlla il testo",
      ocr_working: "Riconoscimento su questo dispositivo…",
      ocr_review: "Controlla il testo riconosciuto",
      ocr_hint: "Confronta foto e testo. Controlla importi, date e nomi.",
      ocr_page_position: "Pagina {n} di {total}",
      ocr_page_prev: "Pagina precedente",
      ocr_page_next: "Pagina successiva",
      ocr_page_check: "Controlla questa pagina",
      ocr_page_blank: "Pagina segnalata come vuota",
      ocr_page_no_text: "Nessun testo riconosciuto",
      ocr_photo: "Foto",
      ocr_text: "Testo",
      ocr_no_photo: "Anteprima della foto non disponibile",
      ocr_zoom: "Ingrandisci la foto",
      ocr_zoom_out: "Adatta la foto",
      ocr_retake: "Acquisisci di nuovo questa pagina",
      ocr_partial: "Riconoscimento del testo incompleto o non verificato.",
      ocr_ack: "Ho verificato il risultato incompleto e desidero conservarlo.",
      ocr_commit: "Salva PDF ricercabile per la verifica",
      ocr_commit_partial: "Conserva PDF incompleto per la verifica",
      ocr_back: "Torna alle immagini",
      ocr_cancel: "Annulla riconoscimento",
      ocr_error: "Riconoscimento o salvataggio non riuscito. Le immagini restano disponibili.",
      ocr_blocked: "OCR nel browser disattivato o non supportato. Puoi scegliere di salvare un PDF immagine.",
      ocr_too_many: "Massimo cinque pagine per OCR. Riduci la scansione o salva senza OCR.",
      ocr_too_big: "Il PDF originale o riconosciuto supera il limite OCR di 50 MiB (originale: {size} MiB). Le foto sono ancora disponibili. Torna indietro e rimuovi le pagine duplicate o non necessarie oppure dividi la scansione. Anche grigio o bianco e nero possono ridurre il file. Poi riprova.",
      ocr_saved: "{name} salvato per la verifica. L’originale acquisito resta separato.",
      ocr_saved_title: "Salvato per la verifica",
      ocr_preview: "Apri PDF risultante",
      ocr_raw: "Salva PDF immagine senza OCR",
      ocr_retry_upload: "Riprova il salvataggio verificato",
      ocr_committing: "Salvataggio del risultato confermato…",

      title: 'Scansiona', app: 'Paperflow Scan', hint_search: 'Inquadra un documento', hint_hold: 'Tieni fermo…', hint_captured: 'Acquisito', hint_manual: 'Tocca lo scatto quando sei pronto',
      auto: 'Auto', manual: 'Manuale', torch: 'Luce', close: 'Chiudi', shutter: 'Scatta foto', done: 'Fine', pages_n: '{n} pagine', page_1: '1 pagina', page_n: 'Pagina {n}',
      adjust_title: 'Regola gli angoli', adjust_help: 'Trascina gli angoli sui bordi della pagina', retake: 'Rifai', rotate: 'Ruota', keep: 'Conferma', delete: 'Elimina', edit: 'Modifica angoli', detect: 'Rileva di nuovo',
      capture_blur: 'Foto forse sfocata', capture_motion: 'Movimento della fotocamera rilevato', capture_detail: 'Pochi dettagli rilevati', capture_check: 'Controlla il testo nella pagina elaborata. Il movimento non rende sempre la foto sfocata.', capture_raw: 'Anteprima elaborata non disponibile. Questa è la foto originale.', capture_keep: 'Usa comunque',
      more_tools: 'Altro', tools_title: 'Strumenti', transfer_title: 'Invia a Paperflow', continue: 'Avanti', move_earlier: 'Sposta pagina prima', move_later: 'Sposta pagina dopo', photos: 'Foto', review_options: 'Impostazioni documento', review_pages: 'Ordina e modifica le pagine', review_title: 'Il tuo documento', review_sub: 'Trascina le pagine per riordinarle', mode: 'Aspetto', mode_color: 'Colori', mode_gray: 'Scala di grigi', mode_bw: 'Bianco e nero', autorotate: 'Ruota le pagine automaticamente',
      filename: 'Nome file', add_page: 'Aggiungi pagina', save: 'Salva nella posta', building: 'Creo il PDF…', uploading: 'Caricamento…', processing: 'Raddrizzo…',
      saved_title: 'Nella posta in arrivo', saved_text: '{name} è arrivato. Paperflow lo legge e lo archivia tra un attimo.', open_app: 'Apri Paperflow', scan_more: 'Scansiona un altro',
      err_denied: 'L’accesso alla fotocamera è bloccato. Consenti la fotocamera per questo sito nelle impostazioni del browser e riprova.', err_nocam: 'Nessuna fotocamera trovata su questo dispositivo.', err_insecure: 'La fotocamera funziona solo con una connessione sicura (https).',
      err_camera: 'Impossibile avviare la fotocamera: {error}', err_upload: 'Caricamento non riuscito: {error}', retry: 'Riprova', pick: 'Scegli foto', install: 'Installa', install_ios: 'Tocca Condividi, poi «Aggiungi a Home».', install_browser: 'Apri il menu del browser e scegli «Installa app» o «Aggiungi alla schermata Home», se disponibile.',
      empty: 'Ancora nessuna pagina', discard: 'Scartare {n} pagine scansionate?', offline: 'Sei offline. Connettiti e tocca «Riprova».', to_inbox: 'Finisce in {path}', dest: 'Destinazione', dest_personal: 'Personali'
    }
  };
  V.STRINGS = STR;
  V.lang = 'en';
  V.L = function (key, params) {
    // strings merged into pf-i18n.js as "scan_<key>" win when that file is loaded too
    var G = root.PFStrings, s = (G && G[V.lang] && G[V.lang]['scan_' + key]) || (STR[V.lang] && STR[V.lang][key]) || STR.en[key] || key;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return params && params[k] != null ? params[k] : m; });
  };
  var L = V.L;

  /* =========================================================================================
   * Pure image processing (works on {data, width, height} like ImageData, RGBA)
   * ========================================================================================= */

  /* RGBA -> luminance (Float32Array, 0..255) */
  V.gray = function (data, w, h) {
    var g = new Float32Array(w * h);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) { g[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]; }
    return g;
  };

  /* separable 5-tap Gaussian [1 4 6 4 1]/16 (sigma ~1), clamped borders */
  V.blur = function (src, w, h) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h), x, y, r;
    for (y = 0; y < h; y++) {
      r = y * w;
      for (x = 0; x < w; x++) {
        var a = src[r + Math.max(0, x - 2)], b = src[r + Math.max(0, x - 1)], c = src[r + x], d = src[r + Math.min(w - 1, x + 1)], e = src[r + Math.min(w - 1, x + 2)];
        tmp[r + x] = (a + 4 * b + 6 * c + 4 * d + e) / 16;
      }
    }
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - 2) * w, y1 = Math.max(0, y - 1) * w, y2 = y * w, y3 = Math.min(h - 1, y + 1) * w, y4 = Math.min(h - 1, y + 2) * w;
      for (x = 0; x < w; x++) { out[y2 + x] = (tmp[y0 + x] + 4 * tmp[y1 + x] + 6 * tmp[y2 + x] + 4 * tmp[y3 + x] + tmp[y4 + x]) / 16; }
    }
    return out;
  };

  /* Sobel gradients: returns {mag, gx, gy} */
  V.sobel = function (g, w, h) {
    var n = w * h, mag = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        var tl = g[i - w - 1], tc = g[i - w], tr = g[i - w + 1], ml = g[i - 1], mr = g[i + 1], bl = g[i + w - 1], bc = g[i + w], br = g[i + w + 1];
        var sx = (tr + 2 * mr + br) - (tl + 2 * ml + bl), sy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        gx[i] = sx; gy[i] = sy; mag[i] = Math.sqrt(sx * sx + sy * sy);
      }
    }
    return { mag: mag, gx: gx, gy: gy };
  };

  /* Canny-like edges: non-maximum suppression + hysteresis with automatic thresholds. Returns Uint8Array (1 = edge). */
  V.edges = function (g, w, h, opt) {
    opt = opt || {};
    var s = V.sobel(g, w, h), mag = s.mag, n = w * h;
    // automatic high threshold: percentile of the gradient magnitude, but never below a noise floor
    var max = 0, i;
    for (i = 0; i < n; i++) { if (mag[i] > max) { max = mag[i]; } }
    if (max < 1e-6) { return new Uint8Array(n); }
    var bins = 256, hist = new Uint32Array(bins);
    for (i = 0; i < n; i++) { hist[Math.min(bins - 1, (mag[i] / max * (bins - 1)) | 0)]++; }
    var target = n * (opt.percentile || 0.9), acc = 0, hb = 0;
    for (hb = 0; hb < bins; hb++) { acc += hist[hb]; if (acc >= target) { break; } }
    var high = Math.max(hb / (bins - 1) * max, opt.floor || 40, max * 0.12), low = high * (opt.lowRatio || 0.45);
    var nms = new Float32Array(n);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        i = y * w + x;
        var m = mag[i];
        if (m < low) { continue; }
        var ax = Math.abs(s.gx[i]), ay = Math.abs(s.gy[i]), a, b;
        if (ay <= ax * 0.4142) { a = mag[i - 1]; b = mag[i + 1]; } // horizontal gradient -> compare left/right
        else if (ax <= ay * 0.4142) { a = mag[i - w]; b = mag[i + w]; }
        else if ((s.gx[i] > 0) === (s.gy[i] > 0)) { a = mag[i - w - 1]; b = mag[i + w + 1]; }
        else { a = mag[i - w + 1]; b = mag[i + w - 1]; }
        if (m >= a && m > b) { nms[i] = m; }
      }
    }
    var out = new Uint8Array(n), stack = [];
    for (i = 0; i < n; i++) { if (nms[i] >= high && !out[i]) { out[i] = 1; stack.push(i); } }
    while (stack.length) {
      var p = stack.pop(), px = p % w, py = (p - px) / w;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          var qx = px + dx, qy = py + dy;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) { continue; }
          var q = qy * w + qx;
          if (!out[q] && nms[q] >= low) { out[q] = 1; stack.push(q); }
        }
      }
    }
    return out;
  };

  /* Hough transform with peak picking. Lines in normal form x*cos(t) + y*sin(t) = r. */
  V.hough = function (edge, w, h, opt) {
    opt = opt || {};
    var nT = opt.thetas || 180, diag = Math.ceil(Math.sqrt(w * w + h * h)), nR = 2 * diag + 1;
    var acc = new Uint32Array(nT * nR), cos = new Float32Array(nT), sin = new Float32Array(nT), t, i;
    for (t = 0; t < nT; t++) { cos[t] = Math.cos(t * Math.PI / nT); sin[t] = Math.sin(t * Math.PI / nT); }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (!edge[y * w + x]) { continue; }
        for (t = 0; t < nT; t++) { acc[t * nR + Math.round(x * cos[t] + y * sin[t]) + diag]++; }
      }
    }
    var minVotes = opt.minVotes || Math.max(12, Math.round(Math.min(w, h) * 0.12));
    var peaks = [];
    for (t = 0; t < nT; t++) {
      for (var r = 0; r < nR; r++) {
        var v = acc[t * nR + r];
        if (v < minVotes) { continue; }
        // local maximum in a small window (theta wraps around with flipped rho)
        var isMax = true;
        for (var dt = -2; dt <= 2 && isMax; dt++) {
          for (var dr = -2; dr <= 2; dr++) {
            if (!dt && !dr) { continue; }
            var tt = t + dt, rr = r + dr;
            if (tt < 0) { tt += nT; rr = nR - 1 - rr; } else if (tt >= nT) { tt -= nT; rr = nR - 1 - rr; }
            if (rr < 0 || rr >= nR) { continue; }
            var u = acc[tt * nR + rr];
            if (u > v || (u === v && (dt < 0 || (dt === 0 && dr < 0)))) { isMax = false; break; }
          }
        }
        if (isMax) { peaks.push({ theta: t * Math.PI / nT, rho: r - diag, votes: v }); }
      }
    }
    peaks.sort(function (a, b) { return b.votes - a.votes; });
    // suppress near duplicates (similar angle and distance)
    var out = [], maxLines = opt.maxLines || 14;
    for (i = 0; i < peaks.length && out.length < maxLines; i++) {
      var p = peaks[i], dup = false;
      for (var k = 0; k < out.length; k++) {
        var o = out[k], da = V.angleDiff(p.theta, o.theta);
        var dRho = Math.abs(p.theta - o.theta) > Math.PI / 2 ? Math.abs(p.rho + o.rho) : Math.abs(p.rho - o.rho);
        if (da < 0.12 && dRho < Math.max(6, diag * 0.025)) { dup = true; break; }
      }
      if (!dup) { out.push(p); }
    }
    return out;
  };

  /* smallest difference between two line directions (0..pi/2) */
  V.angleDiff = function (a, b) {
    var d = Math.abs(a - b) % Math.PI;
    return d > Math.PI / 2 ? Math.PI - d : d;
  };

  V.intersect = function (l1, l2) {
    var c1 = Math.cos(l1.theta), s1 = Math.sin(l1.theta), c2 = Math.cos(l2.theta), s2 = Math.sin(l2.theta);
    var det = c1 * s2 - s1 * c2;
    if (Math.abs(det) < 1e-6) { return null; }
    return [(l1.rho * s2 - l2.rho * s1) / det, (c1 * l2.rho - c2 * l1.rho) / det];
  };

  V.area = function (q) {
    var a = 0;
    for (var i = 0; i < q.length; i++) { var p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; }
    return Math.abs(a) / 2;
  };

  V.isConvex = function (q) {
    var sign = 0;
    for (var i = 0; i < 4; i++) {
      var a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      var cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-9) { return false; }
      var s = cr > 0 ? 1 : -1;
      if (!sign) { sign = s; } else if (s !== sign) { return false; }
    }
    return true;
  };

  /* order 4 points as top-left, top-right, bottom-right, bottom-left */
  V.orderQuad = function (pts) {
    var cx = 0, cy = 0;
    pts.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
    var s = pts.slice().sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    // s is clockwise on screen starting near "left" (-pi); rotate so the first is the one with the smallest x+y
    var best = 0;
    for (var i = 1; i < 4; i++) { if (s[i][0] + s[i][1] < s[best][0] + s[best][1]) { best = i; } }
    return [s[best], s[(best + 1) % 4], s[(best + 2) % 4], s[(best + 3) % 4]].map(function (p) { return [p[0], p[1]]; });
  };

  /* fraction of points along segment a-b that lie on (dilated) edge pixels */
  function support(dil, w, h, a, b) {
    var len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(8, Math.round(len / 2)), hit = 0, cnt = 0;
    for (var k = 1; k < n; k++) {
      var f = k / n, x = Math.round(a[0] + (b[0] - a[0]) * f), y = Math.round(a[1] + (b[1] - a[1]) * f);
      if (x < 0 || y < 0 || x >= w || y >= h) { continue; }
      cnt++;
      if (dil[y * w + x]) { hit++; }
    }
    return cnt < n * 0.6 ? 0 : hit / cnt;
  }

  V.dilate = function (e, w, h) {
    var d = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (!e[y * w + x]) { continue; }
        for (var dy = -1; dy <= 1; dy++) { for (var dx = -1; dx <= 1; dx++) { var X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { d[Y * w + X] = 1; } } }
      }
    }
    return d;
  };

  /* refine a side by total least squares over edge pixels close to the segment */
  function refineSide(edge, w, h, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 4) { return null; }
    var ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    var minX = Math.max(0, Math.floor(Math.min(a[0], b[0]) - 3)), maxX = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0]) + 3));
    var minY = Math.max(0, Math.floor(Math.min(a[1], b[1]) - 3)), maxY = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1]) + 3));
    var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, n = 0;
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        if (!edge[y * w + x]) { continue; }
        var px = x - a[0], py = y - a[1], along = px * ux + py * uy, off = px * nx + py * ny;
        if (Math.abs(off) > 2.5 || along < len * 0.08 || along > len * 0.92) { continue; }
        sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; n++;
      }
    }
    if (n < 8) { return null; }
    var mx = sx / n, my = sy / n, cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my;
    // direction of the smallest eigenvector = normal of the line
    var ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy); // direction of the line
    var theta = ang + Math.PI / 2, c = Math.cos(theta), s = Math.sin(theta);
    return { theta: theta, rho: mx * c + my * s };
  }

  /**
   * Finds the best document quadrilateral in an edge map.
   * returns { quad: [[x,y] x4 TL,TR,BR,BL], score, support } or null
   */
  V.detectQuadInEdges = function (edge, w, h, opt) {
    opt = opt || {};
    var lines = V.hough(edge, w, h, opt);
    if (lines.length < 4) { return null; }
    var dil = V.dilate(edge, w, h), imgArea = w * h, minArea = (opt.minArea || 0.1) * imgArea;
    var tol = Math.max(w, h) * 0.03;
    // pairs of roughly parallel lines (perspective allows some convergence) that are far enough apart
    var pairs = [];
    for (var i = 0; i < lines.length; i++) {
      for (var j = i + 1; j < lines.length; j++) {
        if (V.angleDiff(lines[i].theta, lines[j].theta) > 0.85) { continue; }
        var p1 = lines[i], p2 = lines[j];
        // point of p1 closest to the image centre, then its distance to p2
        var c1x = Math.cos(p1.theta), c1y = Math.sin(p1.theta), off = (w / 2) * c1x + (h / 2) * c1y - p1.rho;
        var mx = w / 2 - off * c1x, my = h / 2 - off * c1y;
        var dist = Math.abs(mx * Math.cos(p2.theta) + my * Math.sin(p2.theta) - p2.rho);
        if (dist < Math.min(w, h) * 0.2) { continue; }
        pairs.push([p1, p2]);
      }
    }
    var best = null;
    for (var a = 0; a < pairs.length; a++) {
      for (var b = a + 1; b < pairs.length; b++) {
        var A = pairs[a], B = pairs[b];
        if (Math.min(V.angleDiff(A[0].theta, B[0].theta), V.angleDiff(A[0].theta, B[1].theta), V.angleDiff(A[1].theta, B[0].theta), V.angleDiff(A[1].theta, B[1].theta)) < 0.45) { continue; }
        var c1 = V.intersect(A[0], B[0]), c2 = V.intersect(A[0], B[1]), c3 = V.intersect(A[1], B[1]), c4 = V.intersect(A[1], B[0]);
        if (!c1 || !c2 || !c3 || !c4) { continue; }
        var q = [c1, c2, c3, c4], inside = true;
        for (var k = 0; k < 4; k++) { if (q[k][0] < -tol || q[k][1] < -tol || q[k][0] > w - 1 + tol || q[k][1] > h - 1 + tol) { inside = false; break; } }
        if (!inside || !V.isConvex(q)) { continue; }
        var ar = V.area(q);
        if (ar < minArea || ar > imgArea * 0.995) { continue; }
        q = V.orderQuad(q);
        var sup = [0, 1, 2, 3].map(function (s) { return support(dil, w, h, q[s], q[(s + 1) % 4]); });
        var minSup = Math.min.apply(null, sup), meanSup = (sup[0] + sup[1] + sup[2] + sup[3]) / 4;
        if (minSup < (opt.minSupport || 0.45)) { continue; }
        // reject shapes with very sharp corners (not a sheet of paper in any sane perspective)
        var okAng = true;
        for (k = 0; k < 4; k++) {
          var p = q[k], pr = q[(k + 3) % 4], nx = q[(k + 1) % 4];
          var v1x = pr[0] - p[0], v1y = pr[1] - p[1], v2x = nx[0] - p[0], v2y = nx[1] - p[1];
          var cosA = (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
          if (Math.abs(cosA) > 0.8) { okAng = false; break; }
        }
        if (!okAng) { continue; }
        var score = meanSup * meanSup * (0.35 + Math.sqrt(ar / imgArea));
        if (!best || score > best.score) { best = { quad: q, score: score, support: meanSup }; }
      }
    }
    if (!best) { return null; }
    // sub-pixel refinement of each side, then re-intersect
    var q0 = best.quad, sides = [];
    for (var sd = 0; sd < 4; sd++) { sides.push(refineSide(edge, w, h, q0[sd], q0[(sd + 1) % 4])); }
    if (sides.every(Boolean)) {
      var r = [V.intersect(sides[3], sides[0]), V.intersect(sides[0], sides[1]), V.intersect(sides[1], sides[2]), V.intersect(sides[2], sides[3])];
      if (r.every(Boolean) && V.isConvex(r) && V.quadDistance(r, q0) < Math.max(w, h) * 0.05) { best.quad = r; }
    }
    return best;
  };

  /* full pipeline on an RGBA frame (already downscaled for speed) */
  V.detect = function (img, opt) {
    var w = img.width, h = img.height;
    var g = V.blur(V.blur(V.gray(img.data, w, h), w, h), w, h);
    var e = V.edges(g, w, h, opt);
    return V.detectQuadInEdges(e, w, h, opt);
  };

  V.quadDistance = function (a, b) {
    var m = 0;
    for (var i = 0; i < 4; i++) { m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])); }
    return m;
  };
  V.scaleQuad = function (q, sx, sy) { return q.map(function (p) { return [p[0] * sx, p[1] * (sy == null ? sx : sy)]; }); };
  V.lerpQuad = function (a, b, f) { return a.map(function (p, i) { return [p[0] + (b[i][0] - p[0]) * f, p[1] + (b[i][1] - p[1]) * f]; }); };
  V.insetQuad = function (w, h, f) { var x = w * f, y = h * f; return [[x, y], [w - x, y], [w - x, h - y], [x, h - y]]; };

  /* Compare successive low-resolution camera frames. Exposure changes are
   * removed before measuring spatial differences; no sensor permission or
   * image upload is required. Old frames are never compared after a pause. */
  V.MotionTracker = function () { this.previous = null; this.lastFrame = null; this.lastMovement = null; this.movementStreak = 0; };
  V.MotionTracker.prototype.update = function (img, now) {
    var side = 64, values = new Uint8Array(side * side), sum = 0;
    for (var y = 0; y < side; y++) {
      for (var x = 0; x < side; x++) {
        var px = Math.min(img.width - 1, Math.floor((x + 0.5) * img.width / side));
        var py = Math.min(img.height - 1, Math.floor((y + 0.5) * img.height / side));
        var at = (py * img.width + px) * 4;
        var v = (0.299 * img.data[at] + 0.587 * img.data[at + 1] + 0.114 * img.data[at + 2]) | 0;
        values[y * side + x] = v;
        if (this.previous) { sum += v - this.previous[y * side + x]; }
      }
    }
    if (this.previous && this.lastFrame !== null && now >= this.lastFrame && now - this.lastFrame <= 350) {
      var offset = sum / values.length, total = 0, changed = 0;
      for (var i = 0; i < values.length; i++) {
        var difference = Math.abs(values[i] - this.previous[i] - offset);
        total += difference;
        if (difference > 20) { changed++; }
      }
      if (total / values.length > 6 && changed / values.length > 0.06) {
        this.movementStreak++;
        if (this.movementStreak >= 2) { this.lastMovement = now; }
      } else {
        this.movementStreak = 0;
      }
    } else {
      this.movementStreak = 0;
    }
    this.previous = values;
    this.lastFrame = now;
  };
  V.MotionTracker.prototype.recent = function (now) {
    return this.lastMovement !== null && now >= this.lastMovement && now - this.lastMovement <= 150 &&
      this.lastFrame !== null && now - this.lastFrame <= 200;
  };

  /* At strong edges, compare gradients over 2 and 4 pixels to estimate
   * how far the contrast is spread. Exclude the paper border and check
   * both directions so sideways camera shake cannot hide behind sharp horizontal lines.
   */
  V.captureQuality = function (img, quad) {
    var w = img.width, h = img.height, g = V.gray(img.data, w, h);
    var center = quad.reduce(function (p, q) { return [p[0] + q[0] / 4, p[1] + q[1] / 4]; }, [0, 0]);
    var inner = V.lerpQuad(quad, [center, center, center, center], 0.16);
    var top = Math.max(2, Math.ceil(Math.min.apply(null, inner.map(function (p) { return p[1]; }))));
    var bottom = Math.min(h - 2, Math.ceil(Math.max.apply(null, inner.map(function (p) { return p[1]; }))));
    var edgesX = 0, edgesY = 0, fineX = 0, fineY = 0, wideX = 0, wideY = 0;
    for (var y = top; y < bottom; y++) {
      var left = w, right = 0;
      for (var side = 0; side < 4; side++) {
        var a = inner[side], b = inner[(side + 1) % 4];
        if ((a[1] > y) === (b[1] > y)) { continue; }
        var x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
        left = Math.min(left, x); right = Math.max(right, x);
      }
      var first = y * w + Math.max(2, Math.ceil(left));
      var end = y * w + Math.min(w - 2, Math.ceil(right));
      for (var i = first; i < end; i++) {
        var dx = g[i + 2] - g[i - 2], dy = g[i + 2 * w] - g[i - 2 * w];
        var sx = g[i + 1] - g[i - 1], sy = g[i + w] - g[i - w];
        if (Math.max(Math.abs(dx), Math.abs(sx)) >= 24) {
          edgesX++; fineX += sx * sx; wideX += dx * dx;
        }
        if (Math.max(Math.abs(dy), Math.abs(sy)) >= 24) {
          edgesY++; fineY += sy * sy; wideY += dy * dy;
        }
      }
    }
    if (edgesX < 48 || edgesY < 48) { return 'low_detail'; }
    var score = Math.min(fineX / Math.max(1, wideX), fineY / Math.max(1, wideY));
    return score < 0.39 ? 'blur' : 'clear';
  };

  /* ---- perspective ---- */

  /* solves A x = b (n x n) with Gaussian elimination and partial pivoting; returns null when singular */
  V.solve = function (A, b) {
    var n = b.length, M = A.map(function (row, i) { return row.slice().concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r = c + 1; r < n; r++) { if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) { piv = r; } }
      if (Math.abs(M[piv][c]) < 1e-12) { return null; }
      var tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      for (r = c + 1; r < n; r++) {
        var f = M[r][c] / M[c][c];
        if (!f) { continue; }
        for (var k = c; k <= n; k++) { M[r][k] -= f * M[c][k]; }
      }
    }
    var x = new Array(n);
    for (var i = n - 1; i >= 0; i--) {
      var s = M[i][n];
      for (var j = i + 1; j < n; j++) { s -= M[i][j] * x[j]; }
      x[i] = s / M[i][i];
    }
    return x;
  };

  /* homography H (row-major 9 values, h33 = 1) with H * src[i] ~ dst[i] */
  V.homography = function (src, dst) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var hh = V.solve(A, b);
    return hh ? hh.concat([1]) : null;
  };
  V.applyH = function (H, x, y) {
    var d = H[6] * x + H[7] * y + H[8];
    return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
  };

  /* real-world aspect estimate of the sheet (width / height) from the quad side lengths */
  V.quadAspect = function (q) {
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var wq = (d(q[0], q[1]) + d(q[3], q[2])) / 2, hq = (d(q[0], q[3]) + d(q[1], q[2])) / 2;
    return hq ? wq / hq : 1;
  };
  /* A4 output size for a quad, long side in px */
  V.outputSize = function (q, longSide) {
    longSide = longSide || 1754;
    var shortSide = Math.round(longSide / Math.SQRT2);
    return V.quadAspect(q) > 1.05 ? { width: longSide, height: shortSide } : { width: shortSide, height: longSide };
  };

  V.captureOutputSize = function (q) {
    function length(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    var sourceLong = Math.max(length(q[0], q[1]), length(q[3], q[2]), length(q[0], q[3]), length(q[1], q[2]));
    return V.outputSize(q, Math.max(1754, Math.min(2600, Math.round(sourceLong))));
  };

  /* perspective warp with bilinear sampling. src: {data,width,height}, quad in src pixels (TL,TR,BR,BL) */
  V.warp = function (src, quad, outW, outH, inset) {
    // inset > 0 trims a thin band (fraction of the size) so the desk next to the sheet edge never shows up as a dark border
    var m = (inset || 0) * Math.max(outW, outH);
    var H = V.homography([[-m, -m], [outW - 1 + m, -m], [outW - 1 + m, outH - 1 + m], [-m, outH - 1 + m]], quad);
    var out = new Uint8ClampedArray(outW * outH * 4), sd = src.data, sw = src.width, sh = src.height;
    if (!H) { return { data: out, width: outW, height: outH }; }
    var o = 0;
    for (var y = 0; y < outH; y++) {
      // incremental evaluation of the projective map along the row
      var nx = H[1] * y + H[2], ny = H[4] * y + H[5], nd = H[7] * y + H[8];
      for (var x = 0; x < outW; x++, o += 4) {
        var d = H[6] * x + nd, fx = (H[0] * x + nx) / d, fy = (H[3] * x + ny) / d;
        if (fx < 0) { fx = 0; } else if (fx > sw - 1.001) { fx = sw - 1.001; }
        if (fy < 0) { fy = 0; } else if (fy > sh - 1.001) { fy = sh - 1.001; }
        var x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
        var i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
        var w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        out[o] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
        out[o + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
        out[o + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
        out[o + 3] = 255;
      }
    }
    return { data: out, width: outW, height: outH };
  };

  /* ---- enhancement ---- */
  function percentile(hist, total, p) {
    var t = total * p, acc = 0;
    for (var i = 0; i < 256; i++) { acc += hist[i]; if (acc >= t) { return i; } }
    return 255;
  }

  /* modes: 'color' (paper white balance + levels), 'gray', 'bw' (adaptive threshold). In place, returns img. */
  V.enhance = function (img, mode) {
    var d = img.data, n = img.width * img.height, i, j;
    var hist = new Uint32Array(256), lum = new Uint8ClampedArray(n);
    for (i = 0, j = 0; i < n; i++, j += 4) { var l = (0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) | 0; lum[i] = l; hist[l]++; }
    if (mode === 'bw') { V.threshold(lum, img.width, img.height, d); return img; }
    var lo = percentile(hist, n, 0.01), hi = percentile(hist, n, 0.92);
    if (hi - lo < 40) { hi = Math.min(255, lo + 40); }
    if (mode === 'gray') {
      for (i = 0, j = 0; i < n; i++, j += 4) { var v = curve((lum[i] - lo) / (hi - lo)); d[j] = d[j + 1] = d[j + 2] = v; }
      return img;
    }
    // colour: paper colour = mean of the brightest pixels -> per channel gain so paper becomes white
    var pr = 0, pg = 0, pb = 0, pc = 0;
    for (i = 0, j = 0; i < n; i++, j += 4) { if (lum[i] >= hi) { pr += d[j]; pg += d[j + 1]; pb += d[j + 2]; pc++; } }
    pr = pc ? pr / pc : 255; pg = pc ? pg / pc : 255; pb = pc ? pb / pc : 255;
    var lr = lo * pr / Math.max(1, (pr + pg + pb) / 3), lg = lo * pg / Math.max(1, (pr + pg + pb) / 3), lb = lo * pb / Math.max(1, (pr + pg + pb) / 3);
    for (i = 0, j = 0; i < n; i++, j += 4) {
      d[j] = curve((d[j] - lr) / Math.max(20, pr - lr));
      d[j + 1] = curve((d[j + 1] - lg) / Math.max(20, pg - lg));
      d[j + 2] = curve((d[j + 2] - lb) / Math.max(20, pb - lb));
    }
    return img;
  };
  /* gentle S-curve on 0..1 -> 0..255 (more contrast, whites stay white) */
  function curve(f) {
    if (f <= 0) { return 0; }
    if (f >= 1) { return 255; }
    var s = f * f * (3 - 2 * f);
    return Math.round((0.55 * f + 0.45 * s) * 255);
  }

  /* Bradley adaptive threshold via integral image; writes black/white into RGBA d */
  V.threshold = function (lum, w, h, d, opt) {
    opt = opt || {};
    var win = Math.max(8, Math.round(Math.max(w, h) / (opt.div || 24))), k = opt.k == null ? 0.13 : opt.k;
    var I = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) {
      var rs = 0;
      for (var x = 0; x < w; x++) { rs += lum[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + rs; }
    }
    var out = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - win), y1 = Math.min(h - 1, y + win);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - win), x1 = Math.min(w - 1, x + win), cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = I[(y1 + 1) * (w + 1) + x1 + 1] - I[y0 * (w + 1) + x1 + 1] - I[(y1 + 1) * (w + 1) + x0] + I[y0 * (w + 1) + x0];
        var v = lum[y * w + x] * cnt < sum * (1 - k) ? 0 : 255;
        out[y * w + x] = v ? 0 : 1;
        if (d) { var j = (y * w + x) * 4; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
      }
    }
    return out; // 1 = ink
  };

  /**
   * Text orientation: degrees clockwise (0, 90, 180, 270) the page has to be rotated to be upright.
   * 1. lines vs columns: text lines give many separate ink bands across the line direction, columns of a table only a few
   * 2. up vs down: inside a line the x-height zone sits on the baseline, and ascenders (b d f h k l t, capitals, digits)
   *    are far more common than descenders, so the ink centre of a line lies below its middle when the page is upright.
   * lum: Uint8 luminance, ~700-1000 px on the long side works best. Returns 0 when unsure.
   */
  V.orientation = function (lum, w, h) {
    var ink = V.threshold(lum, w, h, null, { div: 16, k: 0.2 });
    var mx = Math.round(w * 0.04), my = Math.round(h * 0.04); // ignore borders (shadows, sheet edges)
    var rows = new Float64Array(h), cols = new Float64Array(w), total = 0, x, y;
    for (y = my; y < h - my; y++) { for (x = mx; x < w - mx; x++) { if (ink[y * w + x]) { rows[y]++; cols[x]++; total++; } } }
    if (total < w * h * 0.003) { return 0; }
    var smooth = function (p, r) {
      var out = new Float64Array(p.length), acc = 0, n = p.length;
      for (var i = 0; i < n; i++) {
        acc += p[i]; if (i - 2 * r - 1 >= 0) { acc -= p[i - 2 * r - 1]; }
        var c = i - r; if (c >= 0) { out[c] = acc / (2 * r + 1); }
      }
      return out;
    };
    var runs = function (p, a, b, f) {
      var max = 0, i, list = [], st = -1;
      for (i = a; i < b; i++) { max = Math.max(max, p[i]); }
      var thr = max * f;
      for (i = a; i <= b; i++) {
        var on = i < b && p[i] > thr;
        if (on && st < 0) { st = i; } else if (!on && st >= 0) { if (i - st >= 2) { list.push([st, i - 1]); } st = -1; }
      }
      return list;
    };
    // 1. how many separate bands along each axis (heavy smoothing merges letters and words, keeps line gaps)
    var rb = runs(smooth(rows, Math.max(1, Math.round(h * 0.006))), my, h - my, 0.12).length;
    var cb = runs(smooth(cols, Math.max(1, Math.round(w * 0.006))), mx, w - mx, 0.12).length;
    var vertical;
    if (rb >= 3 && rb >= cb * 1.5) { vertical = false; } else if (cb >= 3 && cb >= rb * 1.5) { vertical = true; } else { return 0; }
    // 2. ink centre of every line relative to its middle, across the line direction
    var prof = vertical ? cols : rows, a0 = vertical ? mx : my, b0 = vertical ? w - mx : h - my;
    var bands = runs(prof, a0, b0, 0.04), sum = 0, wsum = 0;
    bands.forEach(function (r) {
      if (r[1] - r[0] < 4) { return; }
      var tot = 0, c = 0;
      for (var i = r[0]; i <= r[1]; i++) { tot += prof[i]; c += prof[i] * i; }
      var off = (c / tot - (r[0] + r[1]) / 2) / (r[1] - r[0] + 1);
      sum += off * tot; wsum += tot;
    });
    var asym = wsum ? sum / wsum : 0;
    if (!vertical) { return asym < -0.015 ? 180 : 0; }
    // lines run vertically. Page turned 90 cw: text "down" points to -x, the heavy zone is left of the middle -> rotate 270
    return asym < 0 ? 270 : 90;
  };

  /* rotate an RGBA image by 0/90/180/270 degrees clockwise */
  V.rotate = function (img, deg) {
    deg = ((deg % 360) + 360) % 360;
    if (!deg) { return img; }
    var w = img.width, h = img.height, s = img.data, W = deg === 180 ? w : h, H = deg === 180 ? h : w;
    var out = new Uint8ClampedArray(W * H * 4);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var X, Y;
        if (deg === 90) { X = h - 1 - y; Y = x; } else if (deg === 180) { X = w - 1 - x; Y = h - 1 - y; } else { X = y; Y = w - 1 - x; }
        var si = (y * w + x) * 4, di = (Y * W + X) * 4;
        out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3];
      }
    }
    return { data: out, width: W, height: H };
  };

  /* ---- stability tracking for auto capture ---- */
  V.Tracker = function (opt) {
    opt = opt || {};
    this.need = opt.frames || 7;          // stable detections in a row before auto capture
    this.tol = opt.tolerance || 0.018;    // max corner movement relative to the frame diagonal
    this.hold = opt.hold || 450;          // ms a lost quad is kept on screen
    this.reset();
  };
  V.Tracker.prototype.reset = function () { this.target = null; this.count = 0; this.lastSeen = -1e9; this.lastCapture = null; this.lastCaptureAt = -1e9; this.anchor = null; this.outlier = null; };
  /* quad in frame pixels or null; diag = frame diagonal; now in ms. Returns {quad, progress 0..1, ready} */
  V.Tracker.prototype.update = function (quad, diag, now) {
    if (quad) {
      var close = this.target && V.quadDistance(quad, this.target) / diag < this.tol;
      var anchored = this.anchor && V.quadDistance(quad, this.anchor) / diag < this.tol * 2;
      if (!this.target) {
        this.target = quad; this.anchor = quad; this.count = 0;
      } else if (close && anchored) {
        this.target = V.lerpQuad(this.target, quad, 0.35);
        this.count++; this.outlier = null;
      } else if (this.outlier && V.quadDistance(quad, this.outlier) / diag < this.tol) {
        this.target = quad; this.anchor = quad; this.count = 0; this.outlier = null;
      } else {
        this.outlier = quad; this.count = Math.max(0, this.count - 1);
      }
      this.lastSeen = now;
    } else if (this.target && now - this.lastSeen > this.hold) {
      this.target = null; this.anchor = null; this.outlier = null; this.count = 0;
    } else if (this.target) {
      this.count = Math.max(0, this.count - 1);
    }
    // after a capture the same sheet must move away, or vanish for a moment, before the next auto capture
    if (this.lastCapture && now - this.lastSeen > 700) { this.lastCapture = null; }
    if (this.lastCapture && this.target && V.quadDistance(this.target, this.lastCapture) / diag > 0.08) { this.lastCapture = null; }
    var fresh = !this.lastCapture && now - this.lastCaptureAt > 1500;
    var progress = this.target && fresh ? Math.min(1, this.count / this.need) : 0;
    return { quad: this.target, progress: progress, ready: progress >= 1 && !!quad && !this.outlier };
  };
  V.Tracker.prototype.captured = function (now) { this.lastCapture = this.target; this.lastCaptureAt = now; this.count = 0; };

  V.defaultName = function (d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    d = d || new Date();
    return 'Scan ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '-' + p(d.getMinutes()) + '-' + p(d.getSeconds());
  };
  V.safeName = function (s) {
    s = String(s || '').replace(/\.pdf$/i, '').replace(/[\x00-\x1F\x7F/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    return (s || V.defaultName()) + '.pdf';
  };
  /* WebDAV URL of a file below the user's root: davRoot ends without slash, folder like "Paperflow/Inbox" */
  V.davUrl = function (davRoot, folder, name) {
    var segs = String(folder || '').split('/').filter(Boolean).map(encodeURIComponent);
    return davRoot.replace(/\/+$/, '') + '/' + segs.concat(name ? [encodeURIComponent(name)] : []).join('/');
  };

  /* =========================================================================================
   * Browser UI
   * ========================================================================================= */
  var ICONS = {
    close: 'M6 6l12 12M18 6L6 18', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', check: 'M5 12l5 5 9-11', rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    pages: 'M8 3h12v15M4 6h12v15H4z', forward: 'M9 5l7 7-7 7', text: 'M4 5h16M12 5v14M8 19h8', more: 'M5 12h.01M12 12h.01M19 12h.01', zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4 4M8 11h6M11 8v6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', plus: 'M12 5v14M5 12h14', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', back: 'M15 5l-7 7 7 7',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', retake: 'M4 7h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10',
    install: 'M12 3v12M7 10l5 5 5-5M5 21h14', detect: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'
  };
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) { return; }
      if (k === 'class') { e.className = v; } else if (k === 'text') { e.textContent = v; } else if (k.slice(0, 2) === 'on' && typeof v === 'function') { e.addEventListener(k.slice(2), v); } else { e.setAttribute(k, v === true ? '' : v); }
    });
    for (var i = 2; i < arguments.length; i++) { add(e, arguments[i]); }
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) { return e; }
    if (Array.isArray(c)) { c.forEach(function (x) { add(e, x); }); return e; }
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    return e;
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) { e.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { if (arguments[i]) { e.appendChild(arguments[i]); } }
    return e;
  }
  function icon(name, size) {
    return svg('svg', { viewBox: '0 0 24 24', width: size || 22, height: size || 22, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'pfs-ico' }, svg('path', { d: ICONS[name] }));
  }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function anim(e, frames, opts) {
    if (!e || !e.animate || reduced()) { return Promise.resolve(); }
    var a = e.animate(frames, opts);
    return a.finished ? a.finished.catch(function () {}) : new Promise(function (r) { a.onfinish = r; });
  }
  function canvas(w, hgt) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hgt)); return c; }
  function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }
  function toBlob(c, type, q) {
    return new Promise(function (resolve, reject) {
      if (c.toBlob) { c.toBlob(function (b) { b ? resolve(b) : reject(new Error('encode')); }, type, q); return; }
      var bin = atob(c.toDataURL(type, q).split(',')[1]), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) { arr[i] = bin.charCodeAt(i); }
      resolve(new Blob([arr], { type: type }));
    });
  }
  function blobBytes(b) {
    if (b.arrayBuffer) { return b.arrayBuffer().then(function (a) { return new Uint8Array(a); }); }
    return new Promise(function (resolve) { var r = new FileReader(); r.onload = function () { resolve(new Uint8Array(r.result)); }; r.readAsArrayBuffer(b); });
  }
  function loadImage(blob) {
    if (root.createImageBitmap) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(blob); }).catch(function () { return viaImg(blob); });
    }
    return viaImg(blob);
  }
  function viaImg(blob) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { resolve(im); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); };
      im.onerror = function () { URL.revokeObjectURL(u); reject(new Error('image')); };
      im.src = u;
    });
  }
  function dims(src) { return { w: src.videoWidth || src.naturalWidth || src.width, h: src.videoHeight || src.naturalHeight || src.height }; }
  /* draws a source scaled so the long side is at most max; returns {canvas, scale} */
  function snapshot(src, max) {
    var d = dims(src), s = Math.min(1, max / Math.max(d.w, d.h)), c = canvas(d.w * s, d.h * s);
    ctx2d(c).drawImage(src, 0, 0, c.width, c.height);
    return { canvas: c, scale: c.width / d.w };
  }
  function lumOf(c) {
    var id = ctx2d(c).getImageData(0, 0, c.width, c.height), n = c.width * c.height, l = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) { l[i] = (0.299 * id.data[j] + 0.587 * id.data[j + 1] + 0.114 * id.data[j + 2]) | 0; }
    return l;
  }
  function vibrate(ms) { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { navigator.vibrate(ms); } } catch (e) { /* not supported */ } }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }

  var DETECT_SIZE = 320, FOCUS_SIZE = 960, CAPTURE_MAX = 3264;

  /* ---------------- pages ---------------- */
  var seq = 0;
  /* page: srcBlob (JPEG of the full frame), srcW/srcH, quad in source pixels, rot (user, degrees cw), autoRot (detected) */
  function newPage(blob, w, hgt, quad) { return { id: 'p' + (++seq), srcBlob: blob, srcW: w, srcH: hgt, quad: quad, rot: 0, autoRot: null, base: null, jpeg: null, thumb: null, outW: 0, outH: 0, job: null }; }

  /* warp (when needed) + enhance + rotate + encode. Returns a promise; concurrent calls are chained per page */
  function processPage(page, opt) {
    opt = opt || {};
    var prev = page.job || Promise.resolve();
    page.job = prev.catch(function () {}).then(function () { return doProcess(page, opt); });
    return page.job;
  }
  function doProcess(page, opt) {
    var warpStep = (!page.base || opt.rewarp) ? loadImage(page.srcBlob).then(function (bm) {
      var c = canvas(page.srcW, page.srcH), g = ctx2d(c);
      g.drawImage(bm, 0, 0, c.width, c.height);
      if (bm.close) { bm.close(); }
      var src = g.getImageData(0, 0, c.width, c.height);
      c.width = c.height = 1; // free memory early (iOS canvas budget)
      var size = V.captureOutputSize(page.quad);
      var out = V.warp(src, page.quad, size.width, size.height, 0.005);
      var oc = canvas(size.width, size.height);
      ctx2d(oc).putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
      page.autoRot = null;
      return toBlob(oc, 'image/jpeg', 0.92).then(function (b) { page.base = b; return oc; });
    }) : loadImage(page.base).then(function (bm) { var c = canvas(bm.width, bm.height); ctx2d(c).drawImage(bm, 0, 0); if (bm.close) { bm.close(); } return c; });
    return warpStep.then(function (c) {
      var g = ctx2d(c), img = g.getImageData(0, 0, c.width, c.height);
      if (page.autoRot == null) {
        var sm = snapshot(c, 900).canvas;
        page.autoRot = V.orientation(lumOf(sm), sm.width, sm.height);
      }
      V.enhance(img, opt.mode || 'color');
      g.putImageData(img, 0, 0);
      var deg = (((opt.autoRotate === false ? 0 : page.autoRot) + page.rot) % 360 + 360) % 360;
      var fc = c;
      if (deg) {
        fc = canvas(deg === 180 ? c.width : c.height, deg === 180 ? c.height : c.width);
        var fg = ctx2d(fc);
        fg.translate(fc.width / 2, fc.height / 2); fg.rotate(deg * Math.PI / 180); fg.drawImage(c, -c.width / 2, -c.height / 2);
      }
      page.outW = fc.width; page.outH = fc.height;
      var th = snapshot(fc, 360).canvas;
      return Promise.all([toBlob(fc, 'image/jpeg', opt.mode === 'bw' ? 0.8 : 0.84), toBlob(th, 'image/jpeg', 0.8)]).then(function (r) {
        return blobBytes(r[0]).then(function (bytes) {
          page.jpeg = bytes;
          if (page.thumb) { URL.revokeObjectURL(page.thumb); }
          page.thumb = URL.createObjectURL(r[1]);
          c.width = c.height = 1; fc.width = fc.height = 1;
          return page;
        });
      });
    });
  }

  /* ---------------- upload (WebDAV) ---------------- */
  function dav(method, url, token, body, onProgress, headers) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, url);
      x.setRequestHeader('requesttoken', token);
      x.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      Object.keys(headers || {}).forEach(function (k) { x.setRequestHeader(k, headers[k]); });
      if (onProgress && x.upload) { x.upload.onprogress = function (e) { if (e.lengthComputable) { onProgress(e.loaded / e.total); } }; }
      x.onload = function () { resolve(x.status); };
      x.onerror = function () { reject(new Error(navigator.onLine === false ? 'offline' : 'network')); };
      x.send(body || null);
    });
  }
  /* PUT the PDF into folder; creates missing folders, never overwrites (adds " (2)" ...). Resolves with the final name. */
  V.uploadPdf = function (cfg, name, blob, onProgress) {
    var attempt = 0;
    var put = function (fileName, madeDirs) {
      return dav('PUT', V.davUrl(cfg.dav, cfg.inbox, fileName), cfg.token, blob, onProgress, { 'Content-Type': 'application/pdf', 'If-None-Match': '*' }).then(function (st) {
        if (st >= 200 && st < 300) { return fileName; }
        if ((st === 409 || st === 404) && !madeDirs) { return mkdirs().then(function () { return put(fileName, true); }); }
        if (st === 412 && attempt < 20) { attempt++; return put(fileName.replace(/( \(\d+\))?\.pdf$/i, ' (' + (attempt + 1) + ').pdf'), madeDirs); }
        throw new Error('HTTP ' + st);
      });
    };
    var mkdirs = function () {
      var segs = String(cfg.inbox || '').split('/').filter(Boolean), chain = Promise.resolve();
      segs.forEach(function (s, i) { chain = chain.then(function () { return dav('MKCOL', V.davUrl(cfg.dav, segs.slice(0, i + 1).join('/')), cfg.token); }); });
      return chain;
    };
    return put(name, false);
  };

  /* ---------------- sortable (pointer based; long-press on touch, small move with a mouse) ---------------- */
  var SORT = { drag: null, start: null, timer: null, bound: false };
  function sortItems(c) { return Array.prototype.slice.call(c.container.querySelectorAll(c.selector)); }
  function sortBegin() {
    var st = SORT.start, r = st.item.getBoundingClientRect();
    SORT.drag = { cfg: st.cfg, item: st.item, dx: st.x - r.left, dy: st.y - r.top };
    st.item.classList.add('pfs-dragging');
    st.cfg.container.classList.add('pfs-sorting');
    vibrate(12);
  }
  function sortMove(x, y) {
    var d = SORT.drag, list = sortItems(d.cfg), over = null, best = Infinity, c = d.cfg.container, cr = c.getBoundingClientRect();
    // layout positions (offsetLeft/Top ignore the running FLIP transforms, so items never swap back and forth)
    var px = x - cr.left - c.clientLeft + c.scrollLeft, py = y - cr.top - c.clientTop + c.scrollTop;
    list.forEach(function (it) {
      if (it === d.item) { return; }
      var dist = Math.hypot(it.offsetLeft + it.offsetWidth / 2 - px, it.offsetTop + it.offsetHeight / 2 - py);
      if (dist < best && dist < Math.max(it.offsetWidth, it.offsetHeight) * 0.5) { best = dist; over = it; }
    });
    if (over) {
      var before = {}, io = list.indexOf(over), id = list.indexOf(d.item);
      list.forEach(function (it) { before[it.dataset.id] = it.getBoundingClientRect(); });
      d.cfg.container.insertBefore(d.item, io > id ? over.nextSibling : over);
      sortItems(d.cfg).forEach(function (it) {
        if (it === d.item) { return; }
        var b = before[it.dataset.id], a = it.getBoundingClientRect();
        if (b && (b.left !== a.left || b.top !== a.top)) { anim(it, [{ transform: 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      });
    }
    d.item.style.transform = 'none';
    var nb = d.item.getBoundingClientRect();
    d.item.style.transform = 'translate(' + (x - d.dx - nb.left) + 'px,' + (y - d.dy - nb.top) + 'px) scale(1.06) rotate(-1.5deg)';
  }
  function sortEnd() {
    clearTimeout(SORT.timer); SORT.timer = null; SORT.start = null;
    var d = SORT.drag;
    if (!d) { return; }
    SORT.drag = null;
    var it = d.item, cur = it.style.transform;
    it.style.transform = '';
    it.classList.remove('pfs-dragging');
    anim(it, [{ transform: cur }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    // swallow the click that follows the drop
    d.cfg.container.dataset.dropped = String(Date.now());
    setTimeout(function () { d.cfg.container.classList.remove('pfs-sorting'); }, 0);
    d.cfg.onDrop(sortItems(d.cfg).map(function (x) { return x.dataset.id; }));
  }
  function sortable(container, selector, onDrop) {
    var cfg = { container: container, selector: selector, onDrop: onDrop };
    if (!SORT.bound) {
      SORT.bound = true;
      root.addEventListener('pointermove', function (e) {
        if (SORT.drag) { e.preventDefault(); sortMove(e.clientX, e.clientY); return; }
        var st = SORT.start;
        if (!st) { return; }
        var dist = Math.hypot(e.clientX - st.x, e.clientY - st.y);
        if (st.touch) { if (dist > 10) { clearTimeout(SORT.timer); SORT.start = null; } } else if (dist > 6) { sortBegin(); sortMove(e.clientX, e.clientY); }
      }, { passive: false });
      root.addEventListener('pointerup', sortEnd);
      root.addEventListener('pointercancel', sortEnd);
      // while a long-pressed item moves the page must not scroll (iOS Safari + Chrome)
      root.addEventListener('touchmove', function (e) { if (SORT.drag) { e.preventDefault(); } }, { passive: false });
    }
    container.addEventListener('pointerdown', function (e) {
      var item = e.target.closest(selector);
      if (!item || !container.contains(item) || e.target.closest('button') || e.button > 0) { return; }
      SORT.start = { cfg: cfg, item: item, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
      if (SORT.start.touch) { clearTimeout(SORT.timer); SORT.timer = setTimeout(function () { if (SORT.start) { sortBegin(); } }, 280); }
    });
    container.addEventListener('contextmenu', function (e) { if (SORT.drag || SORT.timer) { e.preventDefault(); } });
    container.addEventListener('click', function (e) { if (Date.now() - (+container.dataset.dropped || 0) < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  /* ---------------- the app ---------------- */
  function App(rootEl) {
    var ds = rootEl.dataset;
    this.root = rootEl;
    this.cfg = { uid: ds.uid || '', inbox: ds.inbox || 'Paperflow/Inbox', dav: ds.dav || '', token: ds.requesttoken || '', app: ds.app || '/', sw: ds.sw || '', scope: ds.scope || '' };
    /* shared spaces as further destinations; ?space=<id> (from Settings > Spaces) preselects one */
    this.cfg.personalInbox = this.cfg.inbox;
    this.cfg.spaces = [];
    try { this.cfg.spaces = JSON.parse(ds.spaces || '[]'); } catch (e) { /* no spaces */ }
    var want = /[?&]space=(\d+)/.exec((root.location && root.location.search) || '');
    var preset = want && this.cfg.spaces.filter(function (x) { return x.id === +want[1]; })[0];
    if (preset) { this.cfg.inbox = preset.inbox; }
    V.lang = STR[ds.lang] ? ds.lang : ((navigator.language || 'en').slice(0, 2) in STR ? (navigator.language || 'en').slice(0, 2) : 'en');
    document.documentElement.lang = V.lang;
    this.useOcr = ds.browserOcr === '1' && !!root.PFScanOcr && root.PF.browserOcr.support().supported;
    this.ocrLanguage = V.lang === 'en' ? 'eng' : 'deu';
    this.pages = [];
    this.mode = 'color';
    this.autoRotate = true;
    this.torch = false;
    this.screen = 'camera';
    this.tracker = new V.Tracker();
    this.motion = new V.MotionTracker();
    this.disp = null; this.dispAlpha = 0; this.progress = 0;
    this.build();
    this.setAuto(ds.scanAuto !== '0');
    this.bind();
    this.registerSW();
    this.startCamera();
  }
  var P = App.prototype;

  P.build = function () {
    var self = this;
    var r = this.root;
    r.innerHTML = '';
    r.classList.add('pfs-app');
    // camera stage
    this.video = el('video', { class: 'pfs-video', playsinline: true, muted: true, autoplay: true, 'aria-hidden': 'true' });
    this.video.muted = true; this.video.setAttribute('webkit-playsinline', '');
    this.overlay = el('canvas', { class: 'pfs-overlay', 'aria-hidden': 'true' });
    this.flash = el('div', { class: 'pfs-flash', 'aria-hidden': 'true' });
    this.errorBox = el('div', { class: 'pfs-error', hidden: true, role: 'alert' });
    this.stage = el('div', { class: 'pfs-stage' }, this.video, this.overlay, this.flash, this.errorBox);
    // top bar
    this.btnTorch = el('button', { class: 'pfs-icon-btn', type: 'button', hidden: true, 'aria-pressed': 'false', 'aria-label': L('torch'), title: L('torch'), onclick: function () { self.setTorch(!self.torch); } }, icon('bolt'));
    this.btnAuto = el('button', { class: 'pfs-pill pfs-auto', type: 'button', onclick: function () { self.setAuto(!self.auto); } }, icon('scan', 18), el('span', { class: 'pfs-pill-t' }));
    this.btnInstall = el('button', { class: 'pfs-pill pfs-install', type: 'button', hidden: true, onclick: function () { self.install(); } }, icon('install', 16), el('span', { text: L('install') }));
    var top = el('header', { class: 'pfs-top' },
      el('button', { class: 'pfs-icon-btn', type: 'button', 'aria-label': L('close'), title: L('close'), onclick: function () { self.leave(); } }, icon('close')),
      el('div', { class: 'pfs-brand' }, el('span', { class: 'pfs-logo', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), el('span', { text: 'Paperflow' }), el('b', { text: L('title') })),
      el('div', { class: 'pfs-top-r' }, this.btnTorch));
    this.hint = el('div', { class: 'pfs-hint', role: 'status', 'aria-live': 'polite' }, el('span', { class: 'pfs-hint-dot' }), el('span', { class: 'pfs-hint-t', text: '' }));
    // bottom bar
    this.strip = el('div', { class: 'pfs-strip', role: 'list', 'aria-label': L('review_title') });
    this.fileInput = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: function () { self.importFiles(this.files); this.value = ''; } });
    var ringR = 37, circ = 2 * Math.PI * ringR;
    this.ring = svg('circle', { cx: 42, cy: 42, r: ringR, class: 'pfs-ring-p', 'stroke-dasharray': circ.toFixed(2), 'stroke-dashoffset': circ.toFixed(2) });
    this.ringC = circ;
    this.shutter = el('button', { class: 'pfs-shutter', type: 'button', 'aria-label': L('shutter'), onclick: function () { self.capture('manual'); } },
      svg('svg', { viewBox: '0 0 84 84', class: 'pfs-ring', 'aria-hidden': 'true' },
        svg('defs', {}, svg('linearGradient', { id: 'pfs-g', x1: '0', y1: '0', x2: '1', y2: '1' }, svg('stop', { offset: '0', 'stop-color': '#8b7bff' }), svg('stop', { offset: '.55', 'stop-color': '#f472b6' }), svg('stop', { offset: '1', 'stop-color': '#22c3ee' }))),
        svg('circle', { cx: 42, cy: 42, r: ringR, class: 'pfs-ring-bg' }), this.ring),
      el('span', { class: 'pfs-shutter-core' }));
    this.doneCount = el('span', { class: 'pfs-count', text: L('empty') });
    this.btnDone = el('button', { class: 'pfs-done', type: 'button', disabled: true, onclick: function () { self.openReview(); } }, icon('pages', 18), this.doneCount);
    var bottom = el('footer', { class: 'pfs-bottom' }, el('div', { class: 'pfs-camera-options' }, this.btnAuto, this.btnInstall), this.strip,
      el('div', { class: 'pfs-controls' },
        el('button', { class: 'pfs-btn pfs-pick', type: 'button', 'aria-label': L('pick'), title: L('pick'), onclick: function () { self.fileInput.click(); } }, icon('image', 18), L('photos')),
        this.shutter, this.btnDone), this.fileInput);
    this.cam = el('section', { class: 'pfs-cam' }, this.stage, top, this.hint, bottom);
    // review, editor, upload layers
    this.review = el('section', { class: 'pfs-review', hidden: true, 'aria-label': L('review_title') });
    this.tools = el('dialog', { class: 'pfs-tools-sheet', 'aria-labelledby': 'pfs-tools-title' });
    this.tools.addEventListener('close', function () { if (!self.review.hidden) { self.review.querySelector('.pfs-more-button')?.focus(); } });
    this.editor = el('section', { class: 'pfs-editor', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': L('adjust_title') });
    this.sheet = el('section', { class: 'pfs-sheet', hidden: true, role: 'dialog', 'aria-modal': 'true' });
    this.iosTip = el('div', { class: 'pfs-ios-tip', hidden: true, role: 'note', text: L(isIOS() ? 'install_ios' : 'install_browser') });
    add(r, [this.cam, this.review, this.tools, this.editor, this.sheet, this.iosTip]);
    sortable(this.strip, '.pfs-thumb', function (ids) { self.reorder(ids); });
    this.setHint('');
  };

  P.bind = function () {
    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { self.stopCamera(); } else if (self.screen === 'camera') { self.startCamera(); }
    });
    root.addEventListener('resize', function () { self.sizeOverlay(); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.screen === 'editor') { self.closeEditor(true); }
      if ((e.key === ' ' || e.key === 'Enter') && self.screen === 'camera' && e.target === document.body) { e.preventDefault(); self.capture('manual'); }
    });
    root.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); self.installEvt = e; self.btnInstall.hidden = false; });
    this.btnInstall.hidden = standalone();
    root.addEventListener('appinstalled', function () { self.installEvt = null; self.btnInstall.hidden = true; });
    root.addEventListener('pagehide', function () { self.stopCamera(); });
  };

  P.registerSW = function () {
    if (!this.cfg.sw || !('serviceWorker' in navigator) || !root.isSecureContext) { return; }
    navigator.serviceWorker.register(this.cfg.sw, this.cfg.scope ? { scope: this.cfg.scope } : undefined).catch(function () { /* optional */ });
  };
  P.install = function () {
    var self = this;
    if (this.installEvt) { this.installEvt.prompt(); this.installEvt.userChoice.then(function (choice) { self.installEvt = null; self.btnInstall.hidden = choice.outcome === 'accepted' || standalone(); }); return; }
    this.iosTip.hidden = !this.iosTip.hidden;
    if (!this.iosTip.hidden) { anim(this.iosTip, [{ opacity: 0, transform: 'translate(-50%, 10px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 240, easing: 'ease-out' }); setTimeout(function () { self.iosTip.hidden = true; }, 6000); }
  };

  P.setHint = function (key, kind) {
    if (this.hintKey === key) { return; }
    this.hintKey = key;
    this.hint.querySelector('.pfs-hint-t').textContent = key ? L(key) : '';
    this.hint.className = 'pfs-hint' + (key ? ' show' : '') + (kind ? ' ' + kind : '');
  };

  /* ---- camera ---- */
  P.startCamera = function () {
    var self = this;
    if (this.stream || this.starting) { return; }
    if (!root.isSecureContext && location.hostname !== 'localhost') { this.showError('err_insecure'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.showError('err_nocam'); return; }
    this.starting = true;
    var want = { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } };
    navigator.mediaDevices.getUserMedia(want).catch(function (e) {
      if (e && (e.name === 'OverconstrainedError' || e.name === 'NotReadableError')) { return navigator.mediaDevices.getUserMedia({ audio: false, video: true }); }
      throw e;
    }).then(function (stream) {
      self.starting = false;
      if (document.hidden || self.screen !== 'camera') { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      self.stream = stream;
      self.track = stream.getVideoTracks()[0];
      self.video.srcObject = stream;
      self.errorBox.hidden = true;
      var caps = self.track && self.track.getCapabilities ? self.track.getCapabilities() : {};
      self.btnTorch.hidden = !(caps && caps.torch);
      if (self.torch && caps.torch) { self.setTorch(true); }
      if (caps && caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) { self.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {}); }
      return self.video.play().catch(function () {}).then(function () {
        self.cam.classList.add('live');
        self.sizeOverlay();
        self.wake();
        self.loop();
      });
    }).catch(function (e) {
      self.starting = false;
      var n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError') { self.showError('err_denied'); } else if (n === 'NotFoundError' || n === 'OverconstrainedError') { self.showError('err_nocam'); } else { self.showError('err_camera', { error: (e && (e.message || e.name)) || '?' }); }
    });
  };
  P.stopCamera = function () {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); }
    this.stream = null; this.track = null;
    this.cam.classList.remove('live');
    if (this.lock) { try { this.lock.release(); } catch (e) { /* ignore */ } this.lock = null; }
  };
  P.wake = function () {
    var self = this;
    if (navigator.wakeLock && navigator.wakeLock.request && !this.lock) { navigator.wakeLock.request('screen').then(function (l) { self.lock = l; }).catch(function () {}); }
  };
  P.showError = function (key, params) {
    var self = this;
    this.errorBox.innerHTML = '';
    add(this.errorBox, el('div', { class: 'pfs-error-card' },
      el('div', { class: 'pfs-error-ico' }, icon('retake', 30)),
      el('p', { text: L(key, params) }),
      el('div', { class: 'pfs-row' },
        key === 'err_insecure' || key === 'err_nocam' ? null : el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.errorBox.hidden = true; self.startCamera(); } }, icon('rotate', 18), L('retry')),
        el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { self.fileInput.click(); } }, icon('image', 18), L('pick')))));
    this.errorBox.hidden = false;
    this.setHint('');
  };
  P.setTorch = function (on) {
    var self = this;
    this.torch = on;
    this.btnTorch.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.btnTorch.classList.toggle('on', on);
    if (this.track && this.track.applyConstraints) { this.track.applyConstraints({ advanced: [{ torch: on }] }).catch(function () { self.btnTorch.hidden = true; }); }
  };
  P.setAuto = function (on) {
    this.auto = on;
    this.btnAuto.classList.toggle('on', on);
    this.btnAuto.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.btnAuto.querySelector('.pfs-pill-t').textContent = L(on ? 'auto' : 'manual');
    this.tracker.count = 0;
  };
  P.sizeOverlay = function () {
    var c = this.overlay, dpr = Math.min(2, root.devicePixelRatio || 1);
    c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
    this.dpr = dpr;
  };
  /* video pixel -> overlay pixel (object-fit: cover) */
  P.mapper = function () {
    var vw = this.video.videoWidth, vh = this.video.videoHeight, cw = this.overlay.width, ch = this.overlay.height;
    if (!vw || !vh || !cw || !ch) { return null; }
    // cover the screen, unless that would cut off a big part of the frame (landscape stream on a portrait phone)
    var ra = (vw / vh) / (cw / ch), contain = ra > 1.4 || ra < 1 / 1.4;
    if (this.fit !== (contain ? 'contain' : 'cover')) { this.fit = contain ? 'contain' : 'cover'; this.video.style.objectFit = this.fit; }
    var s = contain ? Math.min(cw / vw, ch / vh) : Math.max(cw / vw, ch / vh), ox = (cw - vw * s) / 2, oy = (ch - vh * s) / 2;
    return { s: s, ox: ox, oy: oy, to: function (p) { return [p[0] * s + ox, p[1] * s + oy]; }, from: function (p) { return [(p[0] - ox) / s, (p[1] - oy) / s]; } };
  };

  P.loop = function () {
    var self = this, last = 0, lastT = 0;
    var tick = function (t) {
      self.raf = requestAnimationFrame(tick);
      if (!self.stream || self.screen !== 'camera') { return; }
      var dt = lastT ? Math.min(100, t - lastT) : 16; lastT = t;
      if (t - last > 85 && !self.busy && self.video.readyState >= 2) { last = t; self.detectFrame(t); }
      self.draw(t, dt);
    };
    if (!this.raf) { this.raf = requestAnimationFrame(tick); }
  };
  P.detectFrame = function (t) {
    var v = this.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw) { return; }
    var s = DETECT_SIZE / Math.max(vw, vh), w = Math.round(vw * s), hgt = Math.round(vh * s);
    if (!this.small || this.small.width !== w || this.small.height !== hgt) { this.small = canvas(w, hgt); this.smallCtx = ctx2d(this.small); }
    this.smallCtx.drawImage(v, 0, 0, w, hgt);
    var image = this.smallCtx.getImageData(0, 0, w, hgt);
    this.motion.update(image, t);
    var res = V.detect(image);
    var quad = res ? V.scaleQuad(res.quad, 1 / s) : null;
    var st = this.tracker.update(quad, Math.hypot(vw, vh), t);
    this.progress = this.auto ? st.progress : 0;
    if (!this.errorBox.hidden) { return; }
    if (this.flashUntil && t < this.flashUntil) { return; }
    if (!st.quad) { this.setHint('hint_search'); } else if (!this.auto) { this.setHint('hint_manual', 'found'); } else { this.setHint('hint_hold', 'found'); }
    if (this.auto && st.ready) { this.capture('auto'); }
  };
  P.draw = function (t, dt) {
    var c = this.overlay, g = c.getContext('2d'), m = this.mapper(), dpr = this.dpr || 1;
    g.clearRect(0, 0, c.width, c.height);
    if (!m) { return; }
    var target = this.tracker.target ? this.tracker.target.map(m.to) : null;
    var k = reduced() ? 1 : 1 - Math.pow(0.0008, dt / 1000 * 4);
    if (target) { this.disp = this.disp ? V.lerpQuad(this.disp, target, k) : target; this.dispAlpha = Math.min(1, this.dispAlpha + dt / 180); } else { this.dispAlpha = Math.max(0, this.dispAlpha - dt / 260); }
    // shutter ring
    var shown = this.shownProgress || 0;
    shown += (this.progress - shown) * Math.min(1, dt / 90);
    this.shownProgress = shown;
    this.ring.setAttribute('stroke-dashoffset', (this.ringC * (1 - shown)).toFixed(2));
    this.shutter.classList.toggle('armed', shown > 0.05);
    if (this.dispAlpha <= 0.01 || !this.disp) {
      this.disp = target ? this.disp : null;
      this.drawGuide(g, m, t, dpr);
      return;
    }
    var q = this.disp, a = this.dispAlpha, p = shown;
    g.save();
    g.globalAlpha = a;
    g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (var i = 1; i < 4; i++) { g.lineTo(q[i][0], q[i][1]); } g.closePath();
    var grd = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    grd.addColorStop(0, 'rgba(139,123,255,' + (0.14 + p * 0.16) + ')'); grd.addColorStop(1, 'rgba(34,195,238,' + (0.10 + p * 0.16) + ')');
    g.fillStyle = grd; g.fill();
    var sg = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    sg.addColorStop(0, '#9d8fff'); sg.addColorStop(0.5, p > 0.95 ? '#5eead4' : '#f472b6'); sg.addColorStop(1, '#22c3ee');
    g.strokeStyle = sg; g.lineWidth = 2.5 * dpr; g.lineJoin = 'round';
    g.shadowColor = 'rgba(139,123,255,.5)'; g.shadowBlur = 4 * dpr;
    g.stroke();
    // corner brackets
    g.shadowBlur = 10 * dpr; g.shadowColor = 'rgba(255,255,255,.6)';
    g.strokeStyle = '#fff'; g.lineWidth = 4.5 * dpr; g.lineCap = 'round';
    for (i = 0; i < 4; i++) {
      var cpt = q[i], nx = q[(i + 1) % 4], pv = q[(i + 3) % 4];
      var l1 = Math.min(26 * dpr, Math.hypot(nx[0] - cpt[0], nx[1] - cpt[1]) * 0.22), l2 = Math.min(26 * dpr, Math.hypot(pv[0] - cpt[0], pv[1] - cpt[1]) * 0.22);
      var d1 = Math.hypot(nx[0] - cpt[0], nx[1] - cpt[1]) || 1, d2 = Math.hypot(pv[0] - cpt[0], pv[1] - cpt[1]) || 1;
      g.beginPath();
      g.moveTo(cpt[0] + (nx[0] - cpt[0]) / d1 * l1, cpt[1] + (nx[1] - cpt[1]) / d1 * l1);
      g.lineTo(cpt[0], cpt[1]);
      g.lineTo(cpt[0] + (pv[0] - cpt[0]) / d2 * l2, cpt[1] + (pv[1] - cpt[1]) / d2 * l2);
      g.stroke();
    }
    g.restore();
  };
  /* idle state: soft frame brackets + breathing */
  P.drawGuide = function (g, m, t, dpr) {
    // inside the visible part of the frame
    var vx = Math.max(0, m.ox), vy = Math.max(0, m.oy), w = Math.min(this.overlay.width, this.video.videoWidth * m.s), hgt = Math.min(this.overlay.height, this.video.videoHeight * m.s);
    var bw = Math.min(w * 0.78, hgt * 0.78 / Math.SQRT2), bh = bw * Math.SQRT2, x = vx + (w - bw) / 2, y = vy + (hgt - bh) / 2;
    var br = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(t / 700);
    g.save();
    g.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.25 * br) + ')'; g.lineWidth = 3 * dpr; g.lineCap = 'round';
    var L2 = 30 * dpr;
    [[x, y, 1, 1], [x + bw, y, -1, 1], [x + bw, y + bh, -1, -1], [x, y + bh, 1, -1]].forEach(function (c) {
      g.beginPath(); g.moveTo(c[0] + c[2] * L2, c[1]); g.lineTo(c[0], c[1]); g.lineTo(c[0], c[1] + c[3] * L2); g.stroke();
    });
    if (!reduced()) {
      var f = (t / 2200) % 1, yy = y + bh * f;
      var lg = g.createLinearGradient(x, yy - 40 * dpr, x, yy);
      lg.addColorStop(0, 'rgba(139,123,255,0)'); lg.addColorStop(1, 'rgba(139,123,255,.22)');
      g.fillStyle = lg; g.fillRect(x + 6 * dpr, yy - 40 * dpr, bw - 12 * dpr, 40 * dpr);
      g.fillStyle = 'rgba(190,180,255,.7)'; g.fillRect(x + 6 * dpr, yy, bw - 12 * dpr, 1.5 * dpr);
    }
    g.restore();
  };

  /* ---- capture ---- */
  P.capture = async function (kind) {
    if (this.busy || !this.stream || this.screen !== 'camera' || !this.video.videoWidth) { return; }
    this.busy = true;
    this.progress = 0;
    var frame, preview, page, previewUrl, processed = false, added = false;
    try {
      var vw = this.video.videoWidth, vh = this.video.videoHeight;
      frame = snapshot(this.video, CAPTURE_MAX).canvas;
      var small = snapshot(frame, DETECT_SIZE).canvas;
      var detected = V.detect(ctx2d(small).getImageData(0, 0, small.width, small.height));
      var quadV = detected ? V.scaleQuad(detected.quad, vw / small.width, vh / small.height) : this.tracker.target;
      small.width = small.height = 1;
      var quad = quadV ? V.scaleQuad(quadV, frame.width / vw, frame.height / vh) : V.insetQuad(frame.width, frame.height, 0.1);
      preview = snapshot(frame, FOCUS_SIZE).canvas;
      var previewQuad = V.scaleQuad(quad, preview.width / frame.width, preview.height / frame.height);
      var quality = V.captureQuality(ctx2d(preview).getImageData(0, 0, preview.width, preview.height), previewQuad);
      if (quality === 'clear' && this.motion.recent(performance.now())) { quality = 'motion'; }
      var blob = await toBlob(frame, 'image/jpeg', 0.92);
      page = newPage(blob, frame.width, frame.height, quad);
      if (quality !== 'clear') {
        preview.width = preview.height = 1;
        try {
          await processPage(page, { mode: this.mode, autoRotate: this.autoRotate });
          processed = true;
          previewUrl = URL.createObjectURL(new Blob([page.jpeg], { type: 'image/jpeg' }));
          preview = el('img', { src: previewUrl, alt: L('hint_captured') });
        } catch (previewError) {
          if (root.console) { console.error(previewError); }
          preview = snapshot(frame, CAPTURE_MAX).canvas;
        }
        if (!await this.confirmCapture(preview, quality, processed)) {
          this.tracker.count = 0;
          this.tracker.lastCaptureAt = performance.now();
          this.flashUntil = 0;
          this.setHint(this.auto ? 'hint_hold' : 'hint_manual', 'found');
          return;
        }
      }
      var now = performance.now();
      this.tracker.captured(now);
      vibrate(kind === 'auto' ? [18, 40, 18] : 25);
      this.flashUntil = now + 900;
      this.setHint('hint_captured', 'ok');
      anim(this.flash, [{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      anim(this.shutter, [{ transform: 'scale(1)' }, { transform: 'scale(.86)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      var ghost = this.flyGhost(frame, quadV);
      this.addPage(page);
      added = true;
      this.renderStrip(page.id);
      this.flyTo(ghost, page.id);
    } catch (e) {
      if (root.console) { console.error(e); }
      return;
    } finally {
      if (frame) { frame.width = frame.height = 1; }
      if (preview && preview.tagName === 'CANVAS') { preview.width = preview.height = 1; }
      if (previewUrl) { URL.revokeObjectURL(previewUrl); }
      if (!added && page && page.thumb) { URL.revokeObjectURL(page.thumb); }
      this.busy = false;
    }
    if (kind === 'manual') { this.openEditor(page, true); }
    try {
      if (!processed) { await processPage(page, { mode: this.mode, autoRotate: this.autoRotate }); }
      this.renderStrip();
    } catch (e) { if (root.console) { console.error(e); } }
  };
  P.confirmCapture = function (preview, quality, processed) {
    var self = this, sheet = this.sheet;
    return new Promise(function (resolve) {
      var focusBefore = document.activeElement;
      var finish = function (usePhoto) {
        if (sheet.hidden) { return; }
        sheet.hidden = true;
        sheet.onkeydown = null;
        sheet.removeAttribute('aria-labelledby');
        sheet.removeAttribute('aria-describedby');
        sheet.replaceChildren();
        self.cam.inert = false;
        (focusBefore && self.cam.contains(focusBefore) ? focusBefore : self.shutter).focus();
        resolve(usePhoto);
      };
      var retry = el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { finish(false); } }, icon('retake', 18), L('retake'));
      var keep = el('button', { class: 'pfs-btn', type: 'button', onclick: function () { finish(true); } }, icon('check', 18), L('capture_keep'));
      preview.className = 'pfs-capture-preview';
      preview.setAttribute('role', 'img');
      preview.setAttribute('aria-label', L('hint_captured'));
      var title = el('h2', { id: 'pfs-capture-title', text: L(quality === 'blur' ? 'capture_blur' : quality === 'motion' ? 'capture_motion' : 'capture_detail') });
      var note = el('p', { class: 'pfs-up-text', id: 'pfs-capture-note', text: L(processed ? 'capture_check' : 'capture_raw') });
      var photo = el('div', { class: 'pfs-ocr-photo-frame' }, preview);
      var zoom = processed ? el('button', { class: 'pfs-btn', type: 'button', 'aria-pressed': 'false', onclick: function () {
        photo.classList.toggle('zoomed'); zoom.setAttribute('aria-pressed', String(photo.classList.contains('zoomed')));
      } }, icon('zoom', 18), L('ocr_zoom')) : null;
      sheet.replaceChildren(el('div', { class: 'pfs-up-card pfs-capture-check' }, title, note, photo, el('div', { class: 'pfs-row' }, retry, keep, zoom)));
      sheet.setAttribute('aria-labelledby', title.id);
      sheet.setAttribute('aria-describedby', note.id);
      sheet.onkeydown = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        var last = zoom || keep;
        if (e.key === 'Tab' && document.activeElement === (e.shiftKey ? retry : last)) {
          e.preventDefault(); (e.shiftKey ? last : retry).focus();
        }
      };
      self.cam.inert = true;
      sheet.hidden = false;
      retry.focus();
    });
  };
  /* a copy of the captured sheet (clipped to the quad) that flies into the strip */
  P.flyGhost = function (frame, quadV) {
    if (reduced()) { return null; }
    var m = this.mapper(); if (!m) { return null; }
    var dpr = this.dpr || 1, vw = this.video.videoWidth, vh = this.video.videoHeight;
    var g = el('div', { class: 'pfs-ghost', 'aria-hidden': 'true' });
    var img = snapshot(frame, 720).canvas;
    img.className = 'pfs-ghost-img';
    img.style.width = (vw * m.s / dpr) + 'px'; img.style.height = (vh * m.s / dpr) + 'px';
    img.style.left = (m.ox / dpr) + 'px'; img.style.top = (m.oy / dpr) + 'px';
    var q = (quadV || V.insetQuad(vw, vh, 0.1)).map(m.to).map(function (p) { return [p[0] / dpr, p[1] / dpr]; });
    var minX = Math.min.apply(null, q.map(function (p) { return p[0]; })), minY = Math.min.apply(null, q.map(function (p) { return p[1]; }));
    var maxX = Math.max.apply(null, q.map(function (p) { return p[0]; })), maxY = Math.max.apply(null, q.map(function (p) { return p[1]; }));
    g.style.webkitClipPath = g.style.clipPath = 'polygon(' + q.map(function (p) { return p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px'; }).join(',') + ')';
    g.appendChild(img);
    g.dataset.box = JSON.stringify([minX, minY, maxX - minX, maxY - minY]);
    this.stage.appendChild(g);
    return g;
  };
  P.flyTo = function (ghost, id) {
    if (!ghost) { return; }
    var th = this.strip.querySelector('[data-id="' + id + '"]');
    var box = JSON.parse(ghost.dataset.box), target = th ? th.getBoundingClientRect() : this.btnDone.getBoundingClientRect();
    var sr = this.stage.getBoundingClientRect();
    var s = Math.min(target.width / box[2], target.height / box[3]);
    var tx = target.left - sr.left + target.width / 2 - (box[0] + box[2] / 2), ty = target.top - sr.top + target.height / 2 - (box[1] + box[3] / 2);
    var ox = box[0] + box[2] / 2, oy = box[1] + box[3] / 2;
    ghost.style.transformOrigin = ox + 'px ' + oy + 'px';
    if (th) { th.style.opacity = '0'; }
    anim(ghost, [
      { transform: 'none', filter: 'brightness(1.6)', opacity: 1 },
      { transform: 'translate(0,-12px) scale(1.03)', filter: 'brightness(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ') rotate(-4deg)', filter: 'brightness(1)', opacity: 0.9 }
    ], { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' }).then(function () {
      ghost.remove();
      if (th) { th.style.opacity = ''; anim(th, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
    });
  };

  /* ---- import photos (fallback without camera, or from the gallery) ---- */
  P.importFiles = function (files) {
    var self = this, list = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); });
    var chain = Promise.resolve(), lastPage = null, lastFound = true;
    list.forEach(function (f) {
      chain = chain.then(function () { return loadImage(f); }).then(function (bm) {
        var shot = snapshot(bm, CAPTURE_MAX);
        if (bm.close) { bm.close(); }
        var sm = snapshot(shot.canvas, DETECT_SIZE), res = V.detect(ctx2d(sm.canvas).getImageData(0, 0, sm.canvas.width, sm.canvas.height));
        var quad = res ? V.scaleQuad(res.quad, 1 / sm.scale) : V.insetQuad(shot.canvas.width, shot.canvas.height, 0.02);
        lastFound = !!res;
        return toBlob(shot.canvas, 'image/jpeg', 0.92).then(function (blob) {
          var page = newPage(blob, shot.canvas.width, shot.canvas.height, quad);
          shot.canvas.width = shot.canvas.height = 1;
          self.addPage(page); lastPage = page;
          self.renderStrip(page.id);
          return processPage(page, { mode: self.mode, autoRotate: self.autoRotate }).then(function () { self.renderStrip(); if (self.screen === 'review' && self.review.querySelector('.pfs-review-photo')) { self.renderReview(); } });
        });
      }).catch(function (e) { if (root.console) { console.error(e); } });
    });
    return chain.then(function () { if (lastPage && (list.length === 1 || !lastFound)) { self.openEditor(lastPage, false); } });
  };

  /* ---- strip ---- */
  P.renderStrip = function (fresh) {
    var self = this;
    this.strip.innerHTML = '';
    this.pages.forEach(function (p, i) {
      var t = el('div', { class: 'pfs-thumb' + (p.thumb ? '' : ' pending') + (p.id === fresh ? ' fresh' : ''), role: 'listitem', 'data-id': p.id, tabindex: '0', 'aria-label': L('page_n', { n: i + 1 }),
        onclick: function () { self.openReview(p.id); } },
      p.thumb ? el('img', { src: p.thumb, alt: '', draggable: 'false' }) : el('span', { class: 'pfs-shimmer' }), el('b', { text: String(i + 1) }));
      self.strip.appendChild(t);
    });
    this.strip.scrollLeft = this.strip.scrollWidth;
    var n = this.pages.length;
    this.doneCount.textContent = n === 0 ? L('done') : n === 1 ? L('page_1') : L('pages_n', { n: n });
    this.btnDone.disabled = !n;
    this.cam.classList.toggle('has-pages', n > 0);
  };
  P.reorder = function (ids) {
    var map = {};
    this.pages.forEach(function (p) { map[p.id] = p; });
    this.pages = ids.map(function (id) { return map[id]; }).filter(Boolean);
    this.renderStrip();
    if (this.screen === 'review') { this.renderReview(); }
  };

  /* ---- editor (corner handles + loupe) ---- */
  P.openEditor = function (page, fresh) {
    var self = this;
    this.prevScreen = this.screen === 'editor' ? this.prevScreen : this.screen;
    this.screen = 'editor';
    this.editPage = page; this.editFresh = fresh;
    var ed = this.editor;
    ed.innerHTML = '';
    var cv = el('canvas', { class: 'pfs-edit-img' }), over = svg('svg', { class: 'pfs-edit-svg' }), loupe = el('canvas', { class: 'pfs-loupe', width: 240, height: 240, hidden: true });
    var poly = svg('polygon', { class: 'pfs-edit-poly' }), shade = svg('path', { class: 'pfs-edit-shade', 'fill-rule': 'evenodd' });
    over.appendChild(shade); over.appendChild(poly);
    var handles = [0, 1, 2, 3].map(function (i) { var c = svg('g', { class: 'pfs-handle', tabindex: '0', role: 'slider', 'aria-label': L('adjust_title') + ' ' + (i + 1) }, svg('circle', { r: 22, class: 'pfs-handle-hit' }), svg('circle', { r: 11, class: 'pfs-handle-dot' })); over.appendChild(c); return c; });
    var rotBadge = el('span', { class: 'pfs-rot-badge', hidden: !page.rot, text: page.rot + '°' });
    var stage = el('div', { class: 'pfs-edit-stage' }, cv, over, loupe, rotBadge);
    var keep = el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { self.closeEditor(true); } }, icon('check', 18), L('keep'));
    add(ed, [
      el('header', { class: 'pfs-edit-top' }, el('button', { class: 'pfs-icon-btn', type: 'button', 'aria-label': L('close'), onclick: function () { self.closeEditor(true); } }, icon('back')),
        el('div', {}, el('h2', { text: L('adjust_title') }), el('p', { text: L('adjust_help') }))),
      stage,
      el('footer', { class: 'pfs-edit-bar' },
        el('button', { class: 'pfs-tool', type: 'button', onclick: function () { self.closeEditor(false); self.beginRetake(page); } }, icon('retake'), el('span', { text: L('retake') })),
        el('button', { class: 'pfs-tool', type: 'button', onclick: function () { page.rot = (page.rot + 90) % 360; rotBadge.hidden = !page.rot; rotBadge.textContent = page.rot + '°'; anim(rotBadge, [{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 260 }); } }, icon('rotate'), el('span', { text: L('rotate') })),
        el('button', { class: 'pfs-tool', type: 'button', onclick: function () { redetect(); } }, icon('detect'), el('span', { text: L('detect') })),
        keep)
    ]);
    ed.hidden = false;
    anim(ed, [{ opacity: 0, transform: 'scale(1.03)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    var corners = page.quad.map(function (p) { return p.slice(); }), fit = null, bmp = null;
    this.editCorners = corners;
    var layout = function () {
      if (!bmp) { return; }
      var r = stage.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1), pad = 26;
      var s = Math.min((r.width - pad * 2) / page.srcW, (r.height - pad * 2) / page.srcH), w = page.srcW * s, hh = page.srcH * s;
      fit = { s: s, x: (r.width - w) / 2, y: (r.height - hh) / 2, w: w, h: hh, r: r };
      cv.style.left = fit.x + 'px'; cv.style.top = fit.y + 'px'; cv.style.width = w + 'px'; cv.style.height = hh + 'px';
      cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      over.setAttribute('viewBox', '0 0 ' + r.width + ' ' + r.height);
      render();
    };
    var toScreen = function (p) { return [fit.x + p[0] * fit.s, fit.y + p[1] * fit.s]; };
    var render = function () {
      if (!fit) { return; }
      var q = corners.map(toScreen), pts = q.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      poly.setAttribute('points', pts);
      poly.classList.toggle('bad', !V.isConvex(corners));
      shade.setAttribute('d', 'M' + fit.x + ' ' + fit.y + 'h' + fit.w + 'v' + fit.h + 'h-' + fit.w + 'z M' + q.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L') + 'z');
      handles.forEach(function (hd, i) { hd.setAttribute('transform', 'translate(' + q[i][0].toFixed(1) + ' ' + q[i][1].toFixed(1) + ')'); });
      keep.disabled = !V.isConvex(corners);
    };
    var drawLoupe = function (i) {
      var dpr = 2, zoom = 2.5 * fit.s, size = 120, src = corners[i], lc = loupe.getContext('2d');
      var q = toScreen(src);
      loupe.hidden = false;
      var lx = q[0] - size / 2, ly = q[1] - size - 46;
      if (ly < 8) { ly = q[1] + 46; }
      lx = Math.max(8, Math.min(fit.r.width - size - 8, lx));
      loupe.style.left = lx + 'px'; loupe.style.top = ly + 'px';
      lc.save();
      lc.clearRect(0, 0, 240, 240);
      lc.fillStyle = '#0b0c14'; lc.fillRect(0, 0, 240, 240);
      var k = zoom * dpr;
      lc.setTransform(k, 0, 0, k, 120 - src[0] * k, 120 - src[1] * k);
      lc.drawImage(bmp, 0, 0, page.srcW, page.srcH);
      lc.setTransform(1, 0, 0, 1, 0, 0);
      // quad edges near the corner + crosshair
      lc.strokeStyle = 'rgba(157,143,255,.95)'; lc.lineWidth = 3;
      lc.beginPath();
      corners.forEach(function (p, j) { var x = 120 + (p[0] - src[0]) * k, y = 120 + (p[1] - src[1]) * k; if (j === 0) { lc.moveTo(x, y); } else { lc.lineTo(x, y); } });
      lc.closePath(); lc.stroke();
      lc.strokeStyle = '#fff'; lc.lineWidth = 2;
      lc.beginPath(); lc.moveTo(120, 100); lc.lineTo(120, 140); lc.moveTo(100, 120); lc.lineTo(140, 120); lc.stroke();
      lc.restore();
    };
    var dragging = -1;
    handles.forEach(function (hd, i) {
      hd.addEventListener('pointerdown', function (e) { e.preventDefault(); dragging = i; hd.classList.add('active'); try { hd.setPointerCapture(e.pointerId); } catch (x) { /* svg in old safari */ } drawLoupe(i); vibrate(8); });
      hd.addEventListener('pointermove', function (e) {
        if (dragging !== i || !fit) { return; }
        var x = (e.clientX - fit.r.left - fit.x) / fit.s, y = (e.clientY - fit.r.top - fit.y) / fit.s;
        corners[i] = [Math.max(0, Math.min(page.srcW - 1, x)), Math.max(0, Math.min(page.srcH - 1, y))];
        render(); drawLoupe(i);
      });
      var up = function () { if (dragging === i) { dragging = -1; hd.classList.remove('active'); loupe.hidden = true; } };
      hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
      hd.addEventListener('keydown', function (e) {
        var step = (e.shiftKey ? 10 : 2) / fit.s, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!d) { return; }
        e.preventDefault();
        corners[i] = [Math.max(0, Math.min(page.srcW - 1, corners[i][0] + d[0])), Math.max(0, Math.min(page.srcH - 1, corners[i][1] + d[1]))];
        render();
      });
    });
    var redetect = function () {
      if (!bmp) { return; }
      var sm = snapshot(bmp, DETECT_SIZE * 1.5), res = V.detect(ctx2d(sm.canvas).getImageData(0, 0, sm.canvas.width, sm.canvas.height));
      var target = res ? V.scaleQuad(res.quad, 1 / sm.scale) : V.insetQuad(page.srcW, page.srcH, 0.02);
      var from = corners.map(function (p) { return p.slice(); }), t0 = performance.now(), dur = reduced() ? 1 : 380;
      var step = function (t) { var f = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - f, 3); V.lerpQuad(from, target, e).forEach(function (p, i) { corners[i] = p; }); render(); if (f < 1) { requestAnimationFrame(step); } };
      requestAnimationFrame(step);
    };
    this.editLayout = layout;
    loadImage(page.srcBlob).then(function (b) { bmp = b; self.editBmp = b; layout(); });
    this.editResize = function () { layout(); };
    root.addEventListener('resize', this.editResize);
    setTimeout(function () { keep.focus(); }, 50);
  };
  P.closeEditor = function (keepIt) {
    var self = this, page = this.editPage;
    if (this.screen !== 'editor') { return; }
    root.removeEventListener('resize', this.editResize);
    if (this.editBmp && this.editBmp.close) { this.editBmp.close(); }
    this.editBmp = null;
    if (keepIt && page && this.pages.indexOf(page) >= 0 && V.isConvex(this.editCorners)) {
      var changed = V.quadDistance(this.editCorners, page.quad) > 0.5;
      page.quad = this.editCorners.map(function (p) { return p.slice(); });
      processPage(page, { rewarp: changed, mode: this.mode, autoRotate: this.autoRotate }).then(function () { self.renderStrip(); if (self.screen === 'review' && self.review.querySelector('.pfs-review-photo')) { self.renderReview(); } });
    }
    anim(this.editor, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).then(function () { self.editor.hidden = true; self.editor.innerHTML = ''; });
    this.screen = this.prevScreen || 'camera';
    if (this.screen === 'camera') { this.showCamera(); } else if (this.screen === 'review') { this.renderReview(); }
  };
  P.beginRetake = function (page) {
    this.retakePage = page;
    this.tracker.reset();
    this.flashUntil = 0;
    this.showCamera();
  };
  /* Keep the old page in its slot until the replacement is accepted. */
  P.addPage = function (page) {
    var index = this.pages.indexOf(this.retakePage);
    if (index >= 0) {
      var previous = this.pages[index];
      this.pages[index] = page;
      if (previous.thumb) { URL.revokeObjectURL(previous.thumb); }
    } else { this.pages.push(page); }
    this.retakePage = null;
  };
  P.removePage = function (id) {
    this.pages = this.pages.filter(function (p) { if (p.id === id && p.thumb) { URL.revokeObjectURL(p.thumb); } return p.id !== id; });
    this.renderStrip();
  };

  /* ---- review ---- */
  P.showCamera = function () {
    if (this.tools.open) { this.tools.close(); }
    this.screen = 'camera';
    this.review.hidden = true;
    if (this.reviewPhotoUrl) { URL.revokeObjectURL(this.reviewPhotoUrl); this.reviewPhotoUrl = null; }
    this.cam.hidden = false;
    this.startCamera();
    this.loop();
  };
  P.openReview = function (focusId) {
    var self = this;
    if (!this.pages.length) { return; }
    this.retakePage = null;
    this.screen = 'review';
    if (focusId) { this.reviewPageId = focusId; }
    this.stopCamera();
    this.renderReview();
    this.review.hidden = false;
    this.cam.hidden = true;
    anim(this.review, [{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  P.renderReview = function () {
    var self = this, rv = this.review;
    rv.innerHTML = '';
    if (this.reviewPhotoUrl) { URL.revokeObjectURL(this.reviewPhotoUrl); this.reviewPhotoUrl = null; }
    var selectedIndex = this.pages.findIndex(function (p) { return p.id === self.reviewPageId; });
    if (selectedIndex < 0) { selectedIndex = 0; }
    var selected = this.pages[selectedIndex];
    this.reviewPageId = selected.id;
    var photoUrl = selected.jpeg && selected.jpeg.length ? URL.createObjectURL(new Blob([selected.jpeg], { type: 'image/jpeg' })) : selected.thumb;
    if (photoUrl && photoUrl !== selected.thumb) { this.reviewPhotoUrl = photoUrl; }
    var n = this.pages.length;
    var strip = el('div', { class: 'pfs-page-strip', role: 'group', 'aria-label': L('review_pages') });
    this.pages.forEach(function (page, index) {
      strip.appendChild(el('button', { type: 'button', class: 'pfs-page-thumb', 'data-id': page.id,
        'aria-label': L('page_n', { n: index + 1 }), 'aria-pressed': page === selected ? 'true' : 'false',
        onclick: function () { selectPage(index, '.pfs-page-thumb[aria-pressed="true"]'); } },
      el('div', { class: 'pfs-card-img' + (page.thumb ? '' : ' pending') }, page.thumb ? el('img', { src: page.thumb, alt: '', draggable: 'false' }) : el('span', { class: 'pfs-shimmer' })),
      el('span', { class: 'pfs-card-n', text: String(index + 1) })));
    });
    function selectPage(index, focus) {
      self.reviewPageId = self.pages[index].id;
      self.renderReview();
      (rv.querySelector(focus + ':not(:disabled)') || rv.querySelector('.pfs-review-navigation [aria-label]:not(:disabled)'))?.focus();
    }
    var reviewPhoto = el('div', { class: 'pfs-review-photo', tabindex: '0', 'aria-label': L('ocr_photo') },
      photoUrl ? el('img', { src: photoUrl, alt: L('page_n', { n: selectedIndex + 1 }), draggable: 'false' }) : el('span', { class: 'pfs-shimmer' }));
    var zoomScale = 1, fitWidth = 0, pinch = null;
    function fittedWidth(image) {
      var frame = reviewPhoto.getBoundingClientRect();
      if (image.naturalWidth && image.naturalHeight && frame.width && frame.height) {
        return Math.min(frame.width, frame.height * image.naturalWidth / image.naturalHeight);
      }
      return image.getBoundingClientRect().width / zoomScale;
    }
    function setReviewZoom(scale) {
      var image = reviewPhoto.querySelector('img');
      if (!image) { return; }
      zoomScale = Math.max(1, Math.min(4, scale));
      var enlarged = zoomScale > 1.01;
      reviewPhoto.classList.toggle('zoomed', enlarged);
      image.style.width = enlarged && fitWidth ? (fitWidth * zoomScale) + 'px' : '';
      reviewZoom.setAttribute('aria-pressed', String(enlarged));
      reviewZoom.querySelector('span').textContent = L(enlarged ? 'ocr_zoom_out' : 'ocr_zoom');
      if (!enlarged) { zoomScale = 1; reviewPhoto.scrollTop = reviewPhoto.scrollLeft = 0; }
    }
    var reviewZoom = el('button', { class: 'pfs-btn pfs-review-zoom', type: 'button', disabled: !photoUrl, 'aria-pressed': 'false', onclick: function () {
      var image = reviewPhoto.querySelector('img');
      if (image && zoomScale === 1) { fitWidth = fittedWidth(image); }
      setReviewZoom(zoomScale > 1 ? 1 : 2);
      reviewPhoto.scrollTop = reviewPhoto.scrollLeft = 0;
    } }, icon('zoom', 18), el('span', { text: L('ocr_zoom') }));
    function pinchGeometry(touches) {
      return { x: (touches[0].clientX + touches[1].clientX) / 2, y: (touches[0].clientY + touches[1].clientY) / 2,
        distance: Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY) };
    }
    reviewPhoto.addEventListener('touchstart', function (event) {
      var image = reviewPhoto.querySelector('img');
      if (event.touches.length !== 2 || !image) { return; }
      var geometry = pinchGeometry(event.touches), bounds = image.getBoundingClientRect();
      fitWidth = fittedWidth(image);
      if (!geometry.distance || !bounds.width || !bounds.height || !fitWidth) { return; }
      pinch = { distance: geometry.distance, scale: zoomScale,
        x: (geometry.x - bounds.left) / bounds.width, y: (geometry.y - bounds.top) / bounds.height };
      event.preventDefault();
    }, { passive: false });
    reviewPhoto.addEventListener('touchmove', function (event) {
      if (!pinch || event.touches.length !== 2) { return; }
      var geometry = pinchGeometry(event.touches), image = reviewPhoto.querySelector('img');
      event.preventDefault();
      setReviewZoom(pinch.scale * geometry.distance / pinch.distance);
      if (zoomScale > 1 && image) {
        var bounds = image.getBoundingClientRect();
        reviewPhoto.scrollLeft += bounds.left + pinch.x * bounds.width - geometry.x;
        reviewPhoto.scrollTop += bounds.top + pinch.y * bounds.height - geometry.y;
      }
    }, { passive: false });
    function endReviewPinch(event) { if (event.touches.length < 2) { pinch = null; } }
    reviewPhoto.addEventListener('touchend', endReviewPinch);
    reviewPhoto.addEventListener('touchcancel', endReviewPinch);
    var more = el('button', { class: 'pfs-btn pfs-more-button', type: 'button', 'aria-haspopup': 'dialog',
      onclick: function () { self.renderTools(selected); self.tools.showModal(); } }, icon('more', 18), L('more_tools'));
    var next = el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { self.openTransfer(); } },
      icon('forward', 18), L('continue'));
    add(rv, [
      el('header', { class: 'pfs-rv-top pfs-screen-header' },
        el('button', { class: 'pfs-icon-btn', type: 'button', 'aria-label': L('add_page'), onclick: function () { self.showCamera(); } }, icon('back')),
        el('h2', { tabindex: '-1', text: L('review_title') })),
      el('div', { class: 'pfs-review-main' },
        reviewPhoto,
        el('div', { class: 'pfs-ocr-navigation pfs-review-navigation' },
          el('button', { class: 'pfs-icon-btn pfs-previous', type: 'button', 'aria-label': L('ocr_page_prev'), disabled: selectedIndex === 0, onclick: function () { selectPage(selectedIndex - 1, '.pfs-previous'); } }, icon('back', 18)),
          el('span', { 'aria-live': 'polite', text: L('ocr_page_position', { n: selectedIndex + 1, total: n }) }),
          el('button', { class: 'pfs-icon-btn pfs-next', type: 'button', 'aria-label': L('ocr_page_next'), disabled: selectedIndex === n - 1, onclick: function () { selectPage(selectedIndex + 1, '.pfs-next'); } }, icon('forward', 18))),
        reviewZoom, strip,
        el('div', { class: 'pfs-review-tools', role: 'group', 'aria-label': L('tools_title') },
          el('button', { class: 'pfs-btn', type: 'button', onclick: function () { selected.rot = (selected.rot + 90) % 360; self.refresh(selected); } }, icon('rotate', 18), L('rotate')),
          el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.openEditor(selected, false); } }, icon('scan', 18), L('edit')),
          el('button', { class: 'pfs-btn', type: 'button', onclick: function () {
            self.removePage(selected.id);
            if (!self.pages.length) { self.showCamera(); self.shutter.focus(); return; }
            self.reviewPageId = self.pages[Math.min(selectedIndex, self.pages.length - 1)].id;
            self.renderReview();
            rv.querySelector('h2').focus();
          } }, icon('trash', 18), L('delete')),
          more),
        el('div', { class: 'pfs-review-actions' },
          el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.showCamera(); } }, icon('plus', 18), L('add_page')), next))
    ]);
  };

  P.renderTools = function (selected, focus) {
    var self = this, dialog = this.tools;
    var sorted = el('details', { class: 'pfs-tool-section', open: focus != null });
    var grid = el('div', { class: 'pfs-sort-grid', role: 'list' });
    function move(index, step) {
      var ids = self.pages.map(function (page) { return page.id; });
      var id = ids.splice(index, 1)[0];
      ids.splice(index + step, 0, id);
      self.reorder(ids);
      self.renderTools(selected, id);
    }
    this.pages.forEach(function (page, index) {
      var label = L('page_n', { n: index + 1 });
      grid.appendChild(el('div', { class: 'pfs-sort-item', 'data-id': page.id, role: 'listitem' },
        el('span', { class: 'pfs-sort-label', tabindex: '-1' }, icon('grip', 18), label),
        el('button', { class: 'pfs-icon-btn pfs-move-earlier', type: 'button', disabled: index === 0, 'aria-label': L('move_earlier') + ': ' + label, onclick: function () { move(index, -1); } }, icon('back', 18)),
        el('button', { class: 'pfs-icon-btn pfs-move-later', type: 'button', disabled: index === self.pages.length - 1, 'aria-label': L('move_later') + ': ' + label, onclick: function () { move(index, 1); } }, icon('forward', 18))));
    });
    sortable(grid, '.pfs-sort-item', function (ids) { self.reorder(ids); self.renderTools(selected, ''); });
    sorted.append(el('summary', {}, icon('grip', 18), L('review_pages')), el('p', { class: 'pfs-dest', text: L('review_sub') }), grid);
    var mode = el('select', { class: 'pfs-input', 'aria-label': L('mode'), onchange: function () { self.setMode(this.value); } },
      ['color', 'gray', 'bw'].map(function (value) { return el('option', { value: value, text: L('mode_' + value) }); }));
    mode.value = this.mode;
    dialog.replaceChildren(
      el('h2', { id: 'pfs-tools-title', tabindex: '-1', autofocus: true, text: L('tools_title') }),
      el('button', { class: 'pfs-btn', type: 'button', onclick: function () { dialog.close(); self.beginRetake(selected); self.shutter.focus(); } }, icon('retake', 18), L('ocr_retake')),
      sorted,
      el('label', { class: 'pfs-field' }, el('span', { class: 'pfs-label' }, icon('image', 18), L('mode')), mode),
      el('label', { class: 'pfs-switch' }, icon('rotate', 18), el('span', { text: L('autorotate') }),
        el('input', { type: 'checkbox', checked: this.autoRotate, onchange: function () { self.autoRotate = this.checked; self.refreshAll(); } }), el('span', { class: 'pfs-switch-ui', 'aria-hidden': 'true' })),
      el('button', { class: 'pfs-btn', type: 'button', onclick: function () { dialog.close(); } }, icon('close', 18), L('close')));
    if (focus) { grid.querySelector('[data-id="' + focus + '"] .pfs-sort-label')?.focus(); }
  };

  P.openTransfer = function () {
    var self = this, rv = this.review;
    var keepName = this.nameInput ? this.nameInput.value : V.defaultName();
    var n = this.pages.length;
    /* reading on the phone stores into the personal inbox only; a shared scan is read by the server */
    var available = this.root.dataset.browserOcr === '1' && !!root.PFScanOcr && root.PF.browserOcr.support().supported && this.cfg.inbox === this.cfg.personalInbox;
    this.nameInput = el('input', { class: 'pfs-input', type: 'text', value: keepName, maxlength: '120', autocomplete: 'off', spellcheck: 'false', 'aria-label': L('filename') });
    var heading = el('h2', { tabindex: '-1', text: L('transfer_title') });
    var language = el('select', { class: 'pfs-input', 'aria-label': L('ocr_language'), onchange: function () { self.ocrLanguage = this.value; } },
      el('option', { value: 'deu', text: 'Deutsch' }), el('option', { value: 'eng', text: 'English' }));
    language.value = this.ocrLanguage;
    var withText = el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { self.save(); } }, icon('scan', 18), L('ocr_start'));
    var imageOnly = el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.saveImagePdf(); } }, icon('pages', 18), L('ocr_raw'));
    var languageField = el('label', { class: 'pfs-field' }, el('span', { class: 'pfs-label', text: L('ocr_language') }), language);
    var ocrToggle = el('input', { type: 'checkbox', checked: available && this.useOcr, disabled: !available, onchange: function () { self.useOcr = this.checked; update(); } });
    function update() {
      languageField.hidden = withText.hidden = !ocrToggle.checked;
      imageOnly.classList.toggle('pfs-btn-primary', !ocrToggle.checked);
    }
    update();
    rv.replaceChildren(
      el('header', { class: 'pfs-rv-top pfs-screen-header' },
        el('button', { class: 'pfs-icon-btn', type: 'button', 'aria-label': L('ocr_back'), onclick: function () { self.renderReview(); rv.querySelector('h2').focus(); } }, icon('back')), heading),
      el('div', { class: 'pfs-review-main pfs-transfer' },
        el('strong', { class: 'pfs-transfer-count' }, icon('pages'), n === 1 ? L('page_1') : L('pages_n', { n: n })),
        el('label', { class: 'pfs-field' }, el('span', { class: 'pfs-label', text: L('filename') }), el('div', { class: 'pfs-name' }, this.nameInput, el('span', { class: 'pfs-ext', text: '.pdf' }))),
        this.destinationField(),
        el('p', { class: 'pfs-dest' }, L('to_inbox', { path: '/' + this.cfg.inbox })),
        el('label', { class: 'pfs-switch' }, ocrToggle, el('span', { class: 'pfs-switch-ui', 'aria-hidden': 'true' }), el('span', { text: L('ocr_enabled') })),
        languageField, el('p', { class: 'pfs-dest', text: L(available ? 'ocr_limits' : 'ocr_blocked') }),
        withText, imageOnly));
    rv.scrollTop = 0;
    heading.focus();
  };
  P.destinationField = function () {
    var self = this;
    if (!this.cfg.spaces.length) { return document.createTextNode(''); }
    var select = el('select', { class: 'pfs-input', 'aria-label': L('dest'), onchange: function () {
      self.cfg.inbox = this.value;
      self.showTransfer();
    } }, [el('option', { value: this.cfg.personalInbox, text: L('dest_personal') })].concat(this.cfg.spaces.map(function (x) { return el('option', { value: x.inbox, text: x.name }); })));
    select.value = this.cfg.inbox;
    return el('label', { class: 'pfs-field' }, el('span', { class: 'pfs-label', text: L('dest') }), el('div', { class: 'pfs-name' }, select));
  };
  P.setMode = function (m) {
    if (this.mode === m) { return; }
    this.mode = m;
    this.refreshAll();
  };
  P.refresh = function (p) {
    var self = this, card = this.review.querySelector('[data-id="' + p.id + '"] .pfs-card-img');
    if (card) { card.classList.add('pending'); }
    return processPage(p, { mode: this.mode, autoRotate: this.autoRotate }).then(function () {
      var c = self.review.querySelector('[data-id="' + p.id + '"] .pfs-card-img');
      if (c) { c.classList.remove('pending'); var im = c.querySelector('img'); if (im) { im.src = p.thumb; } else { c.innerHTML = ''; c.appendChild(el('img', { src: p.thumb, alt: '' })); } anim(c, [{ filter: 'brightness(1.5) blur(4px)' }, { filter: 'none' }], { duration: 380 }); }
      if (self.reviewPageId === p.id && self.screen === 'review') {
        var image = self.review.querySelector('.pfs-review-photo img');
        if (!image && p.jpeg && p.jpeg.length) {
          var frame = self.review.querySelector('.pfs-review-photo');
          if (frame) { frame.replaceChildren(); image = el('img', { alt: L('page_n', { n: self.pages.indexOf(p) + 1 }), draggable: 'false' }); frame.appendChild(image); }
        }
        if (image && p.jpeg && p.jpeg.length) {
          if (self.reviewPhotoUrl) { URL.revokeObjectURL(self.reviewPhotoUrl); }
          self.reviewPhotoUrl = URL.createObjectURL(new Blob([p.jpeg], { type: 'image/jpeg' }));
          image.src = self.reviewPhotoUrl;
          var zoomButton = self.review.querySelector('.pfs-review-zoom');
          if (zoomButton) { zoomButton.disabled = false; }
        }
      }
      self.renderStrip();
    });
  };
  P.refreshAll = function () {
    var self = this, chain = Promise.resolve();
    var pages = this.pages.slice();
    var previous = this.refreshPending || chain;
    this.refreshPending = previous.catch(function () {}).then(function () {
      pages.forEach(function (p) {
        chain = chain.then(function () { if (self.pages.includes(p)) { return self.refresh(p); } });
      });
      return chain;
    });
    this.refreshPending.catch(function () { /* Save reports any processing failure. */ });
    return this.refreshPending;
  };

  /* ---- save: build PDF + upload with progress ring ---- */
  P.buildScanFile = async function (name) {
    if (this.refreshPending) { await this.refreshPending; }
    var self = this;
    for (var page of this.pages) { await (page.jpeg && !page.job ? Promise.resolve() : (page.job || processPage(page, { mode: self.mode, autoRotate: self.autoRotate }))); }
    return new File([PFPdf.build(this.pages.map(function (p) { return { jpeg: p.jpeg }; }), { title: name.replace(/\.pdf$/i, ''), author: this.cfg.uid, date: new Date() })], name, { type: 'application/pdf' });
  };
  P.save = async function () {
    if (!this.useOcr) { this.saveImagePdf(); return; }
    if (!this.pages.length || this.saving) { return; }
    var self = this, controller = new AbortController(), scanBytes = 0; this.saving = true;
    this.scanFlow = root.PFScanOcr.browser();
    var status = el('p', { role: 'status', text: L('ocr_working') }), progress = el('progress', { max: '1', value: '0', 'aria-label': L('ocr_working') });
    var card = el('div', { class: 'pfs-up-card' }, el('h2', { text: L('ocr_working') }), status, progress,
      el('button', { class: 'pfs-btn', type: 'button', onclick: function () { controller.abort(); } }, icon('close', 18), L('ocr_cancel')));
    this.sheet.replaceChildren(card); this.sheet.hidden = false;
    this.sheet.setAttribute('aria-label', L('ocr_working'));
    this.review.inert = true;
    card.querySelector('button').focus();
    try {
      if (this.pages.length > 5) { throw new Error('too_many'); }
      var file = await this.buildScanFile(V.safeName(this.nameInput ? this.nameInput.value : ''));
      scanBytes = file.size;
      if (controller.signal.aborted) { throw new DOMException('Cancelled', 'AbortError'); }
      await this.scanFlow.recognize(file, { language: this.ocrLanguage, signal: controller.signal, onProgress: function (event) { progress.value = event.progress || 0; status.textContent = L('page_n', { n: event.page || 1 }); } });
      this.saving = false; this.showOcrReview();
    } catch (e) {
      this.saving = false;
      if (e.name === 'AbortError') { this.closeSaveSheet(); return; }
      status.textContent = L(e.code === 'too_big' || e.message === 'too_big' ? 'ocr_too_big' : e.code === 'too_many' || e.message === 'too_many' ? 'ocr_too_many' : e.message === 'browser_disabled' || e.message === 'browser_unsupported' ? 'ocr_blocked' : 'ocr_error', { size: (scanBytes / 1048576).toFixed(1) });
      progress.hidden = true; card.querySelector('button').remove();
      card.appendChild(el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.closeSaveSheet(); self.renderReview(); self.review.querySelector('h2').focus(); } }, icon('back', 18), L('ocr_back')));
      card.appendChild(el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.closeSaveSheet(); self.save(); } }, icon('rotate', 18), L('retry')));
    }
  };
  P.clearOcrPreview = function () {
    if (this.ocrUrl) { URL.revokeObjectURL(this.ocrUrl); this.ocrUrl = null; }
    if (this.ocrPhotoUrl) { URL.revokeObjectURL(this.ocrPhotoUrl); this.ocrPhotoUrl = null; }
  };
  P.ocrPageReview = function (read, initialIndex) {
    var self = this, total = this.pages.length;
    var results = (read.pages || []).reduce(function (pages, page, order) {
      pages.set(page.page == null ? order + 1 : Number(page.page), page);
      return pages;
    }, new Map());
    var states = this.pages.map(function (_, index) {
      var n = index + 1, page = results.get(n) || {};
      if (page.blank) { return 'ocr_page_blank'; }
      var warnings = read.warnings || [];
      if (page.status === 'failed' || warnings.includes('coverage_uncertain_' + n) || warnings.includes('text_changed_' + n)) {
        return 'ocr_page_check';
      }
      if (!String(page.text || '').trim()) { return 'ocr_page_no_text'; }
      return '';
    });
    var attentionIndex = states.findIndex(function (state) { return state && state !== 'ocr_page_blank'; });
    var index = initialIndex == null ? Math.max(0, attentionIndex) : initialIndex;
    var position = el('h3', { id: 'pfs-ocr-page-position', 'aria-live': 'polite' });
    var pageState = el('p', { class: 'pfs-ocr-page-state', role: 'status' });
    var previous = el('button', { class: 'pfs-btn', type: 'button', 'aria-label': L('ocr_page_prev'), onclick: function () { showPage(index - 1); } }, icon('back', 18));
    var next = el('button', { class: 'pfs-btn pfs-ocr-next', type: 'button', 'aria-label': L('ocr_page_next'), onclick: function () { showPage(index + 1); } }, icon('back', 18));
    var text = el('textarea', { class: 'pfs-input pfs-ocr-text', readonly: true });
    var photo = el('img', { alt: '', draggable: 'false' });
    var photoFrame = el('div', { class: 'pfs-ocr-photo-frame', tabindex: '0', 'aria-label': L('ocr_photo') }, photo);
    var photoMissing = el('p', { class: 'pfs-ocr-page-state', text: L('ocr_no_photo') });
    var zoom = el('button', { class: 'pfs-btn', type: 'button', 'aria-pressed': 'false', onclick: function () {
      this.setAttribute('aria-pressed', String(photoFrame.classList.toggle('zoomed')));
      photoFrame.scrollTop = photoFrame.scrollLeft = 0;
    } }, icon('zoom', 18), L('ocr_zoom'));
    var photoTab = el('button', { type: 'button', 'aria-controls': 'pfs-ocr-photo', 'aria-pressed': 'true', onclick: function () { setView('photo'); } }, icon('image', 18), L('ocr_photo'));
    var textTab = el('button', { type: 'button', 'aria-controls': 'pfs-ocr-text', 'aria-pressed': 'false', onclick: function () { setView('text'); } }, icon('text', 18), L('ocr_text'));
    var views = el('div', { class: 'pfs-ocr-views', 'data-view': 'photo' },
      el('section', { class: 'pfs-ocr-photo', id: 'pfs-ocr-photo', 'aria-label': L('ocr_photo') }, photoFrame, photoMissing, zoom),
      el('section', { class: 'pfs-ocr-text-pane', id: 'pfs-ocr-text', 'aria-label': L('ocr_text') }, text));
    function setView(view) {
      views.dataset.view = view;
      photoTab.setAttribute('aria-pressed', String(view === 'photo'));
      textTab.setAttribute('aria-pressed', String(view === 'text'));
    }
    function showPage(at) {
      if (at < 0 || at >= total) { return; }
      index = at;
      var n = at + 1, page = results.get(n) || {}, captured = self.pages[at];
      position.textContent = L('ocr_page_position', { n: n, total: total });
      pageState.textContent = states[at] ? L(states[at]) : '';
      pageState.hidden = !states[at];
      var moveFocus = (at === 0 && document.activeElement === previous) || (n === total && document.activeElement === next);
      previous.disabled = at === 0;
      next.disabled = n === total;
      if (moveFocus) { (at === 0 ? next : previous).focus(); }
      text.value = page.text || '';
      text.setAttribute('aria-label', L('ocr_text') + ' · ' + L('page_n', { n: n }));
      text.scrollTop = 0;
      if (self.ocrPhotoUrl) { URL.revokeObjectURL(self.ocrPhotoUrl); }
      self.ocrPhotoUrl = captured.jpeg && captured.jpeg.length ? URL.createObjectURL(new Blob([captured.jpeg], { type: 'image/jpeg' })) : null;
      var src = self.ocrPhotoUrl || captured.thumb;
      if (src) { photo.src = src; } else { photo.removeAttribute('src'); }
      photo.alt = L('page_n', { n: n });
      photoFrame.hidden = zoom.hidden = !src;
      photoMissing.hidden = !!src;
      photoFrame.classList.remove('zoomed');
      photoFrame.scrollTop = photoFrame.scrollLeft = 0;
      zoom.setAttribute('aria-pressed', 'false');
    }
    showPage(index);
    var navigation = el('div', { class: 'pfs-ocr-navigation' }, previous, position, next);
    previous.hidden = next.hidden = total < 2;
    return {
      element: el('section', { class: 'pfs-ocr-page', 'aria-labelledby': position.id }, pageState,
        el('div', { class: 'pfs-ocr-view-switch' }, photoTab, textTab), views, navigation),
      index: function () { return index; }
    };
  };
  P.showOcrReview = function (initialIndex) {
    var self = this, result = this.scanFlow.result(), read = result.serverReview || result, partial = read.status !== 'succeeded';
    this.clearOcrPreview();
    var heading = el('h2', { id: 'pfs-ocr-review-title', tabindex: '-1', text: L('ocr_review') });
    var card = el('div', { class: 'pfs-ocr-card' }, heading, el('p', { class: 'pfs-ocr-intro', text: L('ocr_hint') }));
    if (partial) { card.appendChild(el('p', { class: 'pfs-ocr-warning', role: 'alert', text: L('ocr_partial') })); }
    var pageReview = this.ocrPageReview(read, initialIndex);
    card.appendChild(pageReview.element);
    this.ocrUrl = URL.createObjectURL(result.file);
    var preview = el('a', { class: 'pfs-btn', href: this.ocrUrl, target: '_blank', rel: 'noopener' }, icon('open', 18), L('ocr_preview'));
    var acknowledgement = el('input', { type: 'checkbox' });
    var save = el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', disabled: partial }, icon('check', 18), el('span', { text: L(partial ? 'ocr_commit_partial' : 'ocr_commit') }));
    if (partial) { acknowledgement.addEventListener('change', function () { save.disabled = self.saving || !acknowledgement.checked; }); }
    var back = el('button', { class: 'pfs-btn', type: 'button', onclick: function () { leave(); } }, icon('back', 18), L('ocr_back'));
    var retake = el('button', { class: 'pfs-btn', type: 'button', onclick: function () { leave(self.pages[pageReview.index()]); } }, icon('retake', 18), L('ocr_retake'));
    var note = el('p', { role: 'status' });
    async function leave(page) {
      if (self.saving) { return; }
      self.saving = true; back.disabled = retake.disabled = save.disabled = true;
      acknowledgement.disabled = true;
      try {
        await self.scanFlow.cancel();
        self.clearOcrPreview();
        self.scanFlow = null;
        self.sheet.hidden = true;
        self.sheet.removeAttribute('aria-labelledby');
        self.review.inert = false;
        if (page) { self.beginRetake(page); self.shutter.focus(); }
        else { self.renderReview(); self.review.querySelector('h2')?.focus(); }
      } catch (e) {
        note.textContent = L('ocr_error');
        back.disabled = retake.disabled = acknowledgement.disabled = false;
        save.disabled = partial && !acknowledgement.checked;
      } finally { self.saving = false; }
    }
    save.addEventListener('click', async function () {
      if (self.saving) { return; }
      self.saving = true; save.disabled = back.disabled = retake.disabled = acknowledgement.disabled = true;
      note.textContent = L('ocr_committing');
      try {
        var receipt = await self.scanFlow.commit({ confirmed: true, allowPartial: partial && acknowledgement.checked });
        self.clearOcrPreview();
        self.showCompletion(receipt.name, true);
      } catch (e) {
        if (e.code === 'server_review_required') { self.showOcrReview(pageReview.index()); return; }
        note.textContent = L('ocr_error'); save.disabled = false; save.querySelector('span').textContent = L('ocr_retry_upload');
        // Keep the candidate and the confirmed acknowledgement for retry after an uncertain commit.
      } finally { self.saving = false; }
    });
    var actions = el('footer', { class: 'pfs-ocr-actions' });
    if (partial) { actions.appendChild(el('label', { class: 'pfs-ocr-ack' }, acknowledgement, el('span', { text: L('ocr_ack') }))); }
    actions.appendChild(save);
    actions.appendChild(el('div', { class: 'pfs-ocr-actions-secondary' }, retake, preview, back));
    actions.appendChild(note);
    card.appendChild(actions);
    this.sheet.replaceChildren(card); this.sheet.hidden = false;
    this.sheet.setAttribute('aria-labelledby', heading.id);
    this.review.inert = true;
    heading.focus();
  };
  P.closeSaveSheet = function () {
    this.sheet.hidden = true;
    this.sheet.removeAttribute('aria-labelledby');
    this.review.inert = false;
    this.review.querySelector('.pfs-btn-primary:not([hidden])')?.focus();
  };

  P.showCompletion = function (name, recognised) {
    var self = this;
    var heading = el('h2', { id: 'pfs-complete-title', tabindex: '-1', text: L(recognised ? 'ocr_saved_title' : 'saved_title') });
    this.lastSaved = name;
    this.sheet.replaceChildren(el('div', { class: 'pfs-up-card pfs-complete' },
      el('div', { class: 'pfs-complete-mark', 'aria-hidden': 'true' }, icon('check', 44)),
      heading, el('p', { text: L(recognised ? 'ocr_saved' : 'saved_text', { name: name }) }),
      el('div', { class: 'pfs-row' },
        el('a', { class: 'pfs-btn pfs-btn-primary', href: this.cfg.app }, icon('open', 18), L('open_app')),
        el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.reset(); self.shutter.focus(); } }, icon('scan', 18), L('scan_more')))));
    this.sheet.setAttribute('aria-labelledby', heading.id);
    heading.focus();
  };

  P.saveImagePdf = function () {
    var self = this;
    if (!this.pages.length || this.saving) { return; }
    this.saving = true;
    var name = V.safeName(this.nameInput ? this.nameInput.value : '');
    var R = 54, C = 2 * Math.PI * R;
    var prog = svg('circle', { cx: 64, cy: 64, r: R, class: 'pfs-up-p', 'stroke-dasharray': C.toFixed(2), 'stroke-dashoffset': C.toFixed(2) });
    var pct = el('span', { class: 'pfs-up-pct', text: '0%' });
    var title = el('h2', { text: L('building') }), text = el('p', { class: 'pfs-up-text' }), acts = el('div', { class: 'pfs-row', hidden: true });
    var ringBox = el('div', { class: 'pfs-up-ring' },
      svg('svg', { viewBox: '0 0 128 128', 'aria-hidden': 'true' },
        svg('defs', {}, svg('linearGradient', { id: 'pfs-g2', x1: '0', y1: '0', x2: '1', y2: '1' }, svg('stop', { offset: '0', 'stop-color': '#8b7bff' }), svg('stop', { offset: '.6', 'stop-color': '#f472b6' }), svg('stop', { offset: '1', 'stop-color': '#22c3ee' }))),
        svg('circle', { cx: 64, cy: 64, r: R, class: 'pfs-up-bg' }), prog), pct);
    var card = el('div', { class: 'pfs-up-card', role: 'status', 'aria-live': 'polite' }, ringBox, title, text, acts);
    this.sheet.innerHTML = '';
    this.sheet.appendChild(card);
    this.sheet.hidden = false;
    this.sheet.setAttribute('aria-label', L('save'));
    this.review.inert = true;
    card.tabIndex = -1; card.focus();
    anim(card, [{ opacity: 0, transform: 'translateY(24px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    var set = function (f) { f = Math.max(0, Math.min(1, f)); prog.setAttribute('stroke-dashoffset', (C * (1 - f)).toFixed(2)); pct.textContent = Math.round(f * 100) + '%'; };
    var fail = function (e) {
      self.saving = false;
      var msg = e && e.message === 'offline' ? L('offline') : L('err_upload', { error: (e && e.message) || '?' });
      ringBox.classList.add('err'); title.textContent = msg; text.textContent = '';
      acts.innerHTML = '';
      add(acts, [el('button', { class: 'pfs-btn', type: 'button', onclick: function () { self.closeSaveSheet(); } }, icon('close', 18), L('close')), el('button', { class: 'pfs-btn pfs-btn-primary', type: 'button', onclick: function () { self.closeSaveSheet(); self.saveImagePdf(); } }, icon('rotate', 18), L('retry'))]);
      acts.hidden = false;
    };
    // wait for every page, then write the PDF (progress 0..15 %), then upload (15..100 %)
    var done = 0;
    Promise.resolve(this.refreshPending).then(function () { return Promise.all(self.pages.map(function (p) {
      var job = p.jpeg && !p.job ? Promise.resolve() : (p.job || processPage(p, { mode: self.mode, autoRotate: self.autoRotate }));
      return job.then(function () { done++; set(0.1 * done / self.pages.length); });
    })); }).then(function () {
      var bytes = PFPdf.build(self.pages.map(function (p) { return { jpeg: p.jpeg }; }), { title: name.replace(/\.pdf$/i, ''), author: self.cfg.uid, date: new Date() });
      set(0.15);
      title.textContent = L('uploading');
      if (navigator.onLine === false) { throw new Error('offline'); }
      return V.uploadPdf(self.cfg, name, new Blob([bytes], { type: 'application/pdf' }), function (f) { set(0.15 + 0.85 * f); });
    }).then(function (finalName) {
      self.saving = false;
      vibrate([20, 60, 30]);
      self.showCompletion(finalName, false);
    }).catch(fail);
  };
  P.reset = function () {
    this.clearOcrPreview();
    if (this.reviewPhotoUrl) { URL.revokeObjectURL(this.reviewPhotoUrl); this.reviewPhotoUrl = null; }
    this.reviewPageId = null;
    this.scanFlow = null;
    this.pages.forEach(function (p) { if (p.thumb) { URL.revokeObjectURL(p.thumb); } });
    this.pages = [];
    this.nameInput = null;
    this.refreshPending = null;
    this.retakePage = null;
    this.sheet.hidden = true;
    this.sheet.removeAttribute('aria-labelledby');
    this.review.inert = false;
    this.renderStrip();
    this.showCamera();
  };
  P.leave = function () {
    if (this.pages.length && !root.confirm(L('discard', { n: this.pages.length }))) { return; }
    this.stopCamera();
    location.href = this.cfg.app;
  };

  V.App = App;
  V.boot = function () {
    var r = document.getElementById('pf-scan');
    if (r && !r.pfsApp) { r.pfsApp = new App(r); V.app = r.pfsApp; }
    return V.app;
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', V.boot); } else { V.boot(); }
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = V; } else { root.PFScan = V; }
})(typeof window !== 'undefined' ? window : globalThis);
