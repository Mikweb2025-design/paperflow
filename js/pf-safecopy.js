/* Paperflow - Safe copy: a copy of a document for somebody else, with the private details blacked out and the
 * recipient's name and a code stamped across every page. Paperflow reads the text positions of the page, proposes what to
 * hide, you decide, and the copy is rebuilt as pictures only, so nothing can be copied out from under a bar. The register
 * remembers who got which code. Everything is made in the browser with the bundled pdf.js; the original is never changed.
 * Browser: PF.safeCopy(doc), PF.safeCopyBlock(doc), PF.views.safecopy. Node: pure helpers (tests/frontend/safecopy.test.js). */
(function (root) {
  'use strict';
  var SC = {};
  SC.MAX_PAGES = 20;
  SC.CATEGORIES = ['iban', 'card', 'taxid', 'social', 'birth', 'contact', 'reference', 'amount', 'custom', 'manual'];
  SC.PURPOSES = ['rental', 'warranty', 'office', 'other'];
  /* what each purpose hides to begin with; every bar can be switched by hand afterwards */
  SC.PRESETS = {
    rental: ['iban', 'card', 'taxid', 'social', 'birth', 'contact', 'reference'],
    warranty: ['iban', 'card', 'taxid', 'social', 'birth', 'contact'],
    office: ['iban', 'card'],
    other: ['iban', 'card', 'taxid', 'social', 'birth', 'contact', 'reference', 'amount']
  };

  SC.STRINGS = {
    en: {
      sub_safecopy: 'Safe copy', nvd_safecopy: 'Black out private details and see who got which copy',
      sc2_title: 'Safe copy', sc2_sub: 'Pass a document on without passing on everything in it.',
      sc2_hero: 'Private details blacked out. Every copy carries its recipient.',
      sc2_stat_copies: 'Copies handed out', sc2_stat_hidden: 'Details blacked out', sc2_stat_people: 'Recipients',
      sc2_make: 'Make a copy', sc2_search: 'Search your documents…', sc2_search_none: 'No document matches.', sc2_nodocs: 'File a PDF or a photo first, then you can make a safe copy of it.',
      sc2_log: 'Who got what', sc2_log_search: 'Code or name from a copy…', sc2_log_hint: 'Found a copy somewhere? Type the code printed on it.',
      sc2_log_empty: 'No copy handed out yet. The first one you make appears here with its code.', sc2_log_none: 'No copy with this code or name in your register.',
      sc2_original: 'Original', sc2_saved: 'Saved copy', sc2_gone: 'The saved file was moved or deleted', sc2_forget: 'Remove from register', sc2_forget_ask: 'Remove {code} from the register? The saved file stays in your files, but the code will no longer tell you who got it.',
      sc2_btn: 'Safe copy', sc2_btn_again: 'Handed out {n}×, last to {name}', sc2_desk: 'Make a safe copy',
      sc2_who: 'Who gets it?', sc2_who_ph: 'For example: Property management Roth', sc2_purpose: 'What for?',
      sc2_p_rental: 'Flat application', sc2_p_warranty: 'Warranty or complaint', sc2_p_office: 'Office or insurer', sc2_p_other: 'Someone else',
      sc2_found: 'Found on the pages', sc2_found_none: 'Nothing typical found. Draw on the page to black out what you need.',
      sc2_c_iban: 'Bank account', sc2_c_card: 'Card number', sc2_c_taxid: 'Tax number', sc2_c_social: 'Social security no.', sc2_c_birth: 'Date of birth', sc2_c_contact: 'Phone and e-mail', sc2_c_reference: 'Customer and staff numbers', sc2_c_amount: 'Amounts', sc2_c_custom: 'Your words', sc2_c_manual: 'Drawn by hand',
      sc2_word_ph: 'Also hide a word or name', sc2_word_add: 'Hide it', sc2_word_none: '“{word}” was not found on the pages.', sc2_box_add: 'Add a box', sc2_box_help: 'Drag on the page to draw a box. With the keyboard: arrows move the selected box, Shift+arrows resize it, Delete removes it.',
      sc2_box_label: '{cat}, {state}', sc2_on: 'hidden', sc2_off: 'visible', sc2_page: 'Page {n} of {total}', sc2_prev: 'Previous page', sc2_next: 'Next page', sc2_seen: '{n} of {total} pages looked at',
      sc2_notext: 'No readable text on this page, so nothing was found by itself. Draw the boxes by hand.',
      sc2_check: 'Look at every page yourself: Paperflow finds typical patterns and can miss things. Names, addresses, photos and handwriting are not searched.',
      sc2_make_btn: 'Make safe copy', sc2_need_who: 'Say who gets the copy.', sc2_need_pages: 'Look at every page first.', sc2_working: 'Painting the pages…',
      sc2_loading: 'Loading the document…', sc2_error: 'This document could not be opened.', sc2_toomany: 'Too many pages ({n}). Safe copies work up to 20 pages.', sc2_failed: 'The copy could not be saved. Nothing was stored.',
      sc2_done: 'Safe copy ready for {name}', sc2_proof_text: 'Checked: {n} characters of selectable text in the copy', sc2_proof_paint: 'Painted over, not just covered: {n}', sc2_proof_saved: 'Saved in {path}', sc2_proof_register: 'Code noted in your register',
      sc2_download: 'Download', sc2_open_files: 'Show in Files', sc2_close: 'Done',
      sc2_stamp: 'Copy for {name}', sc2_file: 'Safe copy'
    },
    de: {
      sub_safecopy: 'Sichere Kopie', nvd_safecopy: 'Private Angaben schwärzen und sehen, wer welche Kopie bekam',
      sc2_title: 'Sichere Kopie', sc2_sub: 'Ein Dokument weitergeben, ohne alles darin weiterzugeben.',
      sc2_hero: 'Private Angaben geschwärzt. Jede Kopie trägt ihren Empfänger.',
      sc2_stat_copies: 'Weitergegebene Kopien', sc2_stat_hidden: 'Geschwärzte Angaben', sc2_stat_people: 'Empfänger',
      sc2_make: 'Kopie erstellen', sc2_search: 'Dokumente durchsuchen…', sc2_search_none: 'Kein Dokument passt.', sc2_nodocs: 'Lege zuerst ein PDF oder Foto ab, dann kannst du davon eine sichere Kopie machen.',
      sc2_log: 'Wer was bekam', sc2_log_search: 'Code oder Name von einer Kopie…', sc2_log_hint: 'Irgendwo eine Kopie gefunden? Gib den aufgedruckten Code ein.',
      sc2_log_empty: 'Noch keine Kopie weitergegeben. Die erste erscheint hier mit ihrem Code.', sc2_log_none: 'Keine Kopie mit diesem Code oder Namen in deinem Verzeichnis.',
      sc2_original: 'Original', sc2_saved: 'Gespeicherte Kopie', sc2_gone: 'Die gespeicherte Datei wurde verschoben oder gelöscht', sc2_forget: 'Aus dem Verzeichnis entfernen', sc2_forget_ask: '{code} aus dem Verzeichnis entfernen? Die gespeicherte Datei bleibt, aber der Code verrät dann nicht mehr, wer sie bekam.',
      sc2_btn: 'Sichere Kopie', sc2_btn_again: '{n}× weitergegeben, zuletzt an {name}', sc2_desk: 'Sichere Kopie erstellen',
      sc2_who: 'Wer bekommt sie?', sc2_who_ph: 'Zum Beispiel: Hausverwaltung Roth', sc2_purpose: 'Wofür?',
      sc2_p_rental: 'Wohnungsbewerbung', sc2_p_warranty: 'Garantie oder Reklamation', sc2_p_office: 'Amt oder Versicherung', sc2_p_other: 'Jemand anderes',
      sc2_found: 'Auf den Seiten gefunden', sc2_found_none: 'Nichts Typisches gefunden. Ziehe auf der Seite einen Balken über das, was verborgen sein soll.',
      sc2_c_iban: 'Bankkonto', sc2_c_card: 'Kartennummer', sc2_c_taxid: 'Steuernummer', sc2_c_social: 'Sozialversicherungsnr.', sc2_c_birth: 'Geburtsdatum', sc2_c_contact: 'Telefon und E-Mail', sc2_c_reference: 'Kunden- und Personalnummern', sc2_c_amount: 'Beträge', sc2_c_custom: 'Deine Wörter', sc2_c_manual: 'Von Hand gezogen',
      sc2_word_ph: 'Auch ein Wort oder einen Namen verbergen', sc2_word_add: 'Verbergen', sc2_word_none: '„{word}“ wurde auf den Seiten nicht gefunden.', sc2_box_add: 'Balken hinzufügen', sc2_box_help: 'Auf der Seite ziehen, um einen Balken zu zeichnen. Mit Tastatur: Pfeile verschieben den gewählten Balken, Umschalt+Pfeile ändern die Größe, Entf löscht ihn.',
      sc2_box_label: '{cat}, {state}', sc2_on: 'verborgen', sc2_off: 'sichtbar', sc2_page: 'Seite {n} von {total}', sc2_prev: 'Vorherige Seite', sc2_next: 'Nächste Seite', sc2_seen: '{n} von {total} Seiten angesehen',
      sc2_notext: 'Kein lesbarer Text auf dieser Seite, daher wurde nichts von selbst gefunden. Zeichne die Balken von Hand.',
      sc2_check: 'Sieh jede Seite selbst an: Paperflow findet typische Muster und kann etwas übersehen. Namen, Anschriften, Fotos und Handschrift werden nicht gesucht.',
      sc2_make_btn: 'Sichere Kopie erstellen', sc2_need_who: 'Trage ein, wer die Kopie bekommt.', sc2_need_pages: 'Sieh zuerst jede Seite an.', sc2_working: 'Die Seiten werden gemalt…',
      sc2_loading: 'Dokument wird geladen…', sc2_error: 'Dieses Dokument konnte nicht geöffnet werden.', sc2_toomany: 'Zu viele Seiten ({n}). Sichere Kopien gehen bis 20 Seiten.', sc2_failed: 'Die Kopie konnte nicht gespeichert werden. Es wurde nichts abgelegt.',
      sc2_done: 'Sichere Kopie für {name} ist fertig', sc2_proof_text: 'Geprüft: {n} Zeichen markierbarer Text in der Kopie', sc2_proof_paint: 'Übermalt, nicht nur abgedeckt: {n}', sc2_proof_saved: 'Gespeichert in {path}', sc2_proof_register: 'Code im Verzeichnis vermerkt',
      sc2_download: 'Herunterladen', sc2_open_files: 'In Dateien anzeigen', sc2_close: 'Fertig',
      sc2_stamp: 'Kopie für {name}', sc2_file: 'Sichere Kopie'
    },
    it: {
      sub_safecopy: 'Copia sicura', nvd_safecopy: 'Oscura i dati privati e vedi a chi hai dato quale copia',
      sc2_title: 'Copia sicura', sc2_sub: 'Consegna un documento senza consegnare tutto quello che contiene.',
      sc2_hero: 'Dati privati oscurati. Ogni copia porta il nome di chi la riceve.',
      sc2_stat_copies: 'Copie consegnate', sc2_stat_hidden: 'Dati oscurati', sc2_stat_people: 'Destinatari',
      sc2_make: 'Crea una copia', sc2_search: 'Cerca tra i documenti…', sc2_search_none: 'Nessun documento corrisponde.', sc2_nodocs: 'Archivia prima un PDF o una foto, poi potrai farne una copia sicura.',
      sc2_log: 'Chi ha ricevuto cosa', sc2_log_search: 'Codice o nome da una copia…', sc2_log_hint: 'Hai trovato una copia in giro? Scrivi il codice stampato sopra.',
      sc2_log_empty: 'Nessuna copia consegnata. La prima che crei compare qui con il suo codice.', sc2_log_none: 'Nel registro non c\'è una copia con questo codice o nome.',
      sc2_original: 'Originale', sc2_saved: 'Copia salvata', sc2_gone: 'Il file salvato è stato spostato o eliminato', sc2_forget: 'Togli dal registro', sc2_forget_ask: 'Togliere {code} dal registro? Il file salvato resta, ma il codice non dirà più chi l\'ha ricevuto.',
      sc2_btn: 'Copia sicura', sc2_btn_again: 'Consegnata {n}×, l\'ultima a {name}', sc2_desk: 'Crea una copia sicura',
      sc2_who: 'Chi la riceve?', sc2_who_ph: 'Per esempio: Amministrazione Rossi', sc2_purpose: 'Per cosa?',
      sc2_p_rental: 'Richiesta d\'affitto', sc2_p_warranty: 'Garanzia o reclamo', sc2_p_office: 'Ufficio o assicurazione', sc2_p_other: 'Qualcun altro',
      sc2_found: 'Trovato nelle pagine', sc2_found_none: 'Niente di tipico trovato. Trascina sulla pagina per oscurare ciò che serve.',
      sc2_c_iban: 'Conto bancario', sc2_c_card: 'Numero di carta', sc2_c_taxid: 'Codice fiscale', sc2_c_social: 'N. previdenziale', sc2_c_birth: 'Data di nascita', sc2_c_contact: 'Telefono ed e-mail', sc2_c_reference: 'Numeri cliente e matricola', sc2_c_amount: 'Importi', sc2_c_custom: 'Le tue parole', sc2_c_manual: 'Disegnato a mano',
      sc2_word_ph: 'Oscura anche una parola o un nome', sc2_word_add: 'Oscura', sc2_word_none: '«{word}» non è stato trovato nelle pagine.', sc2_box_add: 'Aggiungi un riquadro', sc2_box_help: 'Trascina sulla pagina per disegnare un riquadro. Da tastiera: le frecce spostano il riquadro scelto, Maiusc+frecce lo ridimensionano, Canc lo elimina.',
      sc2_box_label: '{cat}, {state}', sc2_on: 'oscurato', sc2_off: 'visibile', sc2_page: 'Pagina {n} di {total}', sc2_prev: 'Pagina precedente', sc2_next: 'Pagina successiva', sc2_seen: '{n} pagine su {total} controllate',
      sc2_notext: 'Nessun testo leggibile in questa pagina, quindi non è stato trovato nulla da solo. Disegna i riquadri a mano.',
      sc2_check: 'Controlla tu ogni pagina: Paperflow trova gli schemi tipici e può lasciarsi sfuggire qualcosa. Nomi, indirizzi, foto e scrittura a mano non vengono cercati.',
      sc2_make_btn: 'Crea copia sicura', sc2_need_who: 'Indica chi riceve la copia.', sc2_need_pages: 'Guarda prima tutte le pagine.', sc2_working: 'Sto dipingendo le pagine…',
      sc2_loading: 'Caricamento del documento…', sc2_error: 'Impossibile aprire questo documento.', sc2_toomany: 'Troppe pagine ({n}). La copia sicura funziona fino a 20 pagine.', sc2_failed: 'Non è stato possibile salvare la copia. Non è stato archiviato nulla.',
      sc2_done: 'Copia sicura per {name} pronta', sc2_proof_text: 'Controllato: {n} caratteri di testo selezionabile nella copia', sc2_proof_paint: 'Dipinti sopra, non solo coperti: {n}', sc2_proof_saved: 'Salvata in {path}', sc2_proof_register: 'Codice annotato nel registro',
      sc2_download: 'Scarica', sc2_open_files: 'Mostra in File', sc2_close: 'Fatto',
      sc2_stamp: 'Copia per {name}', sc2_file: 'Copia sicura'
    }
  };

  /* ------------------------------------------------------------------ pure: checksums */
  SC.iban = function (raw) {
    var s = String(raw).replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) { return false; }
    var r = s.slice(4) + s.slice(0, 4), mod = 0;
    for (var i = 0; i < r.length; i++) {
      var c = r.charCodeAt(i), v = c >= 65 ? String(c - 55) : r[i];
      for (var j = 0; j < v.length; j++) { mod = (mod * 10 + +v[j]) % 97; }
    }
    return mod === 1;
  };
  SC.luhn = function (raw) {
    var s = String(raw).replace(/[\s-]/g, '');
    if (!/^\d{13,19}$/.test(s) || /^(\d)\1+$/.test(s)) { return false; }
    var sum = 0;
    for (var i = 0; i < s.length; i++) {
      var d = +s[s.length - 1 - i];
      if (i % 2) { d *= 2; if (d > 9) { d -= 9; } }
      sum += d;
    }
    return sum % 10 === 0;
  };
  /* German tax identification number: 11 digits, ISO 7064 MOD 11,10 */
  SC.taxId = function (raw) {
    var s = String(raw).replace(/[\s/]/g, '');
    if (!/^[1-9]\d{10}$/.test(s)) { return false; }
    var p = 10;
    for (var i = 0; i < 10; i++) { var m = (+s[i] + p) % 10; if (m === 0) { m = 10; } p = (2 * m) % 11; }
    return (11 - p) % 10 === +s[10];
  };
  /* Italian codice fiscale with its control letter */
  SC.codiceFiscale = function (raw) {
    var s = String(raw).toUpperCase();
    if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-EHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(s)) { return false; }
    var odd = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
    var sum = 0;
    for (var i = 0; i < 15; i++) {
      var c = s.charCodeAt(i), v = c < 65 ? c - 48 : c - 65;
      sum += i % 2 === 0 ? odd[v] : v;
    }
    return String.fromCharCode(65 + sum % 26) === s[15];
  };

  /* ------------------------------------------------------------------ pure: what is private on one line */
  var DATE = '(?:\\d{1,2}[./-]\\s?\\d{1,2}[./-]\\s?(?:\\d{4}|\\d{2})|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\.?\\s(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|january|february|march|may|june|july|october|december|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\\s\\d{4})';
  /* [category, expression, group to hide, check] in order of priority; a later find never overlaps an earlier one */
  var FIND = [
    ['iban', /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){3,8}/g, 0, 'iban'],
    ['taxid', /(?<![A-Za-z0-9])[A-Za-z]{6}[0-9A-Za-z]{2}[A-Za-z][0-9A-Za-z]{2}[A-Za-z][0-9A-Za-z]{3}[A-Za-z](?![A-Za-z0-9])/g, 0, 'codiceFiscale'],
    ['social', /(?<![A-Za-z0-9])\d{2}[\s-]?(?:0[1-9]|[12]\d|3[01]|[5-8]\d)(?:0[1-9]|1[0-2])\d{2}[\s-]?[A-Z][\s-]?\d{2}[\s-]?\d(?![A-Za-z0-9])/g, 0],
    ['card', /(?<![A-Za-z0-9])(?:\d[ -]?){12,18}\d(?![A-Za-z0-9])/g, 0, 'luhn'],
    ['taxid', /(?<![A-Za-z0-9])\d{2}\s?\d{3}\s?\d{3}\s?\d{3}(?![A-Za-z0-9])/g, 0, 'taxId'],
    ['taxid', /((?:steuer(?:-|\s)?(?:id(?:entifikationsnummer)?|nummer|nr)|st\.?-?nr|tax\s(?:id|number)|codice\sfiscale)\.?\s*[:#]?\s*)(\d[\d\s/]{7,16}\d)/gi, 2],
    ['social', /((?:sv-?(?:nummer|nr)|sozialversicherungs(?:nummer|nr)|rentenversicherungs(?:nummer|nr)|social\s(?:security|insurance)\s(?:number|no)|matricola\sinps)\.?\s*[:#]?\s*)([A-Z0-9][A-Z0-9\s/-]{5,16}\d)/gi, 2],
    ['birth', new RegExp('((?:geburtsdatum|geb\\.(?:\\s?am)?|geboren(?:\\sam)?|date\\sof\\sbirth|born(?:\\son)?|dob|data\\sdi\\snascita|nat[oa]\\sil)\\s*[:.]?\\s*)(' + DATE + ')', 'gi'), 2],
    ['contact', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, 0],
    ['contact', /((?<![A-Za-z])(?:telefon|telefax|tel|fax|mobil|handy|phone|mobile|cell|cellulare|telefono)\.?\s*[:.]?\s*)(\+?[\d(][\d\s()/.-]{5,20}\d)/gi, 2],
    ['contact', /(?<![\w+])\+\d{2}[\d\s()/-]{7,18}\d/g, 0],
    ['reference', /((?<![A-Za-z])(?:kunden-?\s?(?:nummer|nr)|personal-?\s?(?:nummer|nr)|pers\.-?nr|versicherten-?\s?(?:nummer|nr)|mitglieds-?\s?(?:nummer|nr)|vertrags-?\s?(?:nummer|nr)|versicherungsschein-?\s?(?:nummer|nr)|policen-?\s?(?:nummer|nr)|z(?:ä|ae)hler-?\s?(?:nummer|nr)|customer\s(?:number|no)|employee\s(?:number|no|id)|member\s(?:number|no)|policy\s(?:number|no)|contract\s(?:number|no)|codice\scliente|numero\scliente|matricola|numero\s(?:polizza|contratto))\.?\s*[:#]?\s*)([A-Za-z0-9][A-Za-z0-9\/.-]*\d[A-Za-z0-9\/.-]*)/gi, 2],
    ['amount', /(?<![\d.,])-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d.,]?\d)(?:\s?(?:€|EUR))?|(?:€|£|\$)\s?\d{1,3}(?:[,.]\d{3})*(?:\.\d{2})?|(?<![\d.,])\d{1,3}(?:,\d{3})*\.\d{2}\s?(?:EUR|USD|GBP|CHF|€)/g, 0]
  ];

  /* finds in one line of text @return [{cat, start, end}] sorted by start */
  SC.detect = function (text) {
    var line = String(text || ''), taken = [];
    var free = function (a, b) { return taken.every(function (m) { return b <= m.start || a >= m.end; }); };
    FIND.forEach(function (f) {
      var re = new RegExp(f[1].source, f[1].flags), m;
      while ((m = re.exec(line)) !== null) {
        var start = m.index + (f[2] ? m[1].length : 0), value = m[f[2]];
        var end = start + value.length;
        if (f[3] === 'iban') {
          /* the expression may swallow a following word ("... 00 BIC"): drop groups until the checksum fits */
          var parts = value.split(/\s+/);
          while (parts.length > 1 && !SC.iban(parts.join(''))) { parts.pop(); }
          if (!SC.iban(parts.join(''))) { continue; }
          var n = parts.join('').length, i = 0;
          for (; i < value.length && n > 0; i++) { if (!/\s/.test(value[i])) { n--; } }
          end = start + i;
        } else if (f[3] && !SC[f[3]](value)) {
          re.lastIndex = m.index + 1;
          continue;
        }
        if (free(start, end)) { taken.push({ cat: f[0], start: start, end: end }); }
      }
    });
    return taken.sort(function (a, b) { return a.start - b.start; });
  };

  /* every place a word the user typed stands on the line, ignoring case */
  SC.findWord = function (text, word) {
    var w = String(word || '').trim().toLowerCase(), l = String(text || '').toLowerCase(), out = [], at = 0;
    if (w.length < 2) { return out; }
    while ((at = l.indexOf(w, at)) >= 0) { out.push({ cat: 'custom', start: at, end: at + w.length }); at += w.length; }
    return out;
  };

  /* ------------------------------------------------------------------ pure: text pieces -> lines -> boxes */
  /* items [{s, x, y, w, h}] in page pixels (x,y = top left) -> visual lines {text, map: per character [item, offset] or null} */
  SC.lines = function (items) {
    var sorted = (items || []).filter(function (i) { return i && i.s; }).slice().sort(function (a, b) { return (a.y + a.h / 2) - (b.y + b.h / 2) || a.x - b.x; });
    var rows = [];
    sorted.forEach(function (it) {
      var mid = it.y + it.h / 2, row = rows[rows.length - 1];
      if (row && Math.abs(mid - row.mid) <= Math.min(it.h, row.h) * 0.5) { row.items.push(it); } else { rows.push({ mid: mid, h: it.h, items: [it] }); }
    });
    return rows.map(function (row) {
      var text = '', map = [], right = null;
      row.items.sort(function (a, b) { return a.x - b.x; }).forEach(function (it) {
        if (right !== null && it.x - right > it.h * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.s)) { text += ' '; map.push(null); }
        for (var i = 0; i < it.s.length; i++) { text += it.s[i]; map.push([it, i]); }
        right = it.x + it.w;
      });
      return { text: text, map: map };
    });
  };

  /* the rectangles (page pixels) that cover characters start..end of a line; measure(str) gives a relative text width */
  SC.rects = function (line, start, end, measure) {
    var spans = [];
    for (var i = start; i < end; i++) {
      var m = line.map[i];
      if (!m) { continue; }
      var last = spans[spans.length - 1];
      if (last && last.it === m[0]) { last.b = m[1] + 1; } else { spans.push({ it: m[0], a: m[1], b: m[1] + 1 }); }
    }
    return spans.map(function (s) {
      var it = s.it, width = measure || function (x) { return x.length; }, full = width(it.s) || 1;
      var x0 = it.whole ? it.x : it.x + it.w * width(it.s.slice(0, s.a)) / full;
      var x1 = it.whole ? it.x + it.w : it.x + it.w * width(it.s.slice(0, s.b)) / full;
      /* a generous margin: rather a little too much than a readable digit at the edge */
      var px = it.h * 0.3, py = it.h * 0.12;
      return { x: x0 - px, y: it.y - py, w: x1 - x0 + 2 * px, h: it.h + 2 * py };
    });
  };

  /* boxes for one page, normalised 0..1: {cat, x, y, w, h, value} */
  SC.boxes = function (items, W, H, words, measure) {
    var out = [];
    SC.lines(items).forEach(function (line) {
      var found = SC.detect(line.text);
      (words || []).forEach(function (w) { found = found.concat(SC.findWord(line.text, w).map(function (f) { f.word = w; return f; })); });
      found.forEach(function (f) {
        SC.rects(line, f.start, f.end, measure).forEach(function (r) {
          var x = Math.max(0, r.x / W), y = Math.max(0, r.y / H);
          out.push({ cat: f.cat, x: x, y: y, w: Math.min(1 - x, r.w / W), h: Math.min(1 - y, r.h / H), value: line.text.slice(f.start, f.end), word: f.word });
        });
      });
    });
    return out;
  };

  /* what the list shows: enough to recognise it, not the whole value */
  SC.mask = function (value) {
    var v = String(value || '').trim();
    return v.length <= 6 ? v.slice(0, 2) + '••' : v.slice(0, 4) + ' ••• ' + v.slice(-2);
  };

  SC.preset = function (purpose) { return (SC.PRESETS[purpose] || SC.PRESETS.other).concat(['custom', 'manual']); };

  var ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  /* "SC-7KQ4-M2XD" from 8 random bytes */
  SC.code = function (bytes) {
    var s = '';
    for (var i = 0; i < 8; i++) { s += ALPHABET[bytes[i] % ALPHABET.length]; }
    return 'SC-' + s.slice(0, 4) + '-' + s.slice(4);
  };

  /* the register filtered by what was typed: a code (dashes and case do not matter) or part of a name */
  SC.find = function (items, query) {
    var q = String(query || '').trim().toLowerCase(), bare = q.replace(/[^a-z0-9]/g, '');
    if (!q) { return (items || []).slice(); }
    return (items || []).filter(function (e) {
      return (bare.length >= 3 && String(e.code).toLowerCase().replace(/-/g, '').indexOf(bare) >= 0) || String(e.recipient).toLowerCase().indexOf(q) >= 0 || String(e.title || '').toLowerCase().indexOf(q) >= 0;
    });
  };

  SC.totals = function (items) {
    var hidden = 0, people = {};
    (items || []).forEach(function (e) {
      Object.keys(e.hidden || {}).forEach(function (k) { hidden += +e.hidden[k] || 0; });
      people[String(e.recipient).toLowerCase()] = 1;
    });
    return { copies: (items || []).length, hidden: hidden, people: Object.keys(people).length };
  };

  SC.isCopyable = function (doc) {
    var mime = String((doc && doc.mime) || ''), name = String((doc && (doc.name || doc.original)) || '');
    return mime === 'application/pdf' || mime.indexOf('image/') === 0 || /\.(pdf|jpe?g|png|webp)$/i.test(name);
  };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(SC.STRINGS).forEach(function (l) { Object.assign(S[l], SC.STRINGS[l]); }); }

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = SC; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var library = null;
  function pdfLibrary() {
    var cfg = document.getElementById('pf-root').dataset;
    if (!library) {
      library = import(cfg.pdfAssets + '/pdf.mjs').then(function (pdfjs) {
        pdfjs.GlobalWorkerOptions.workerSrc = cfg.pdfAssets + '/pdf.worker.mjs';
        return pdfjs;
      }).catch(function (e) { library = null; throw e; });
    }
    return library;
  }
  function openPdf(bytes) {
    var cfg = document.getElementById('pf-root').dataset;
    return pdfLibrary().then(function (pdfjs) {
      return pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: cfg.pdfFonts, isEvalSupported: false, useWasm: false, useSystemFonts: false }).promise;
    });
  }

  function stampLine(name, code, date) { return t('sc2_stamp', { name: name || '…' }) + '  ·  ' + date + '  ·  ' + code; }
  function stampSize(w) { return Math.max(10, Math.round(w * 0.022)); }
  /* the height of the strip that is added below every page, so that it never covers anything of the document */
  function footHeight(w) { return Math.round(stampSize(w) * 1.9); }
  /* the stamp across the page: recipient, date and code, repeated */
  function paintStamp(c, w, hgt, line) {
    var size = stampSize(w);
    c.save();
    c.beginPath(); c.rect(0, 0, w, hgt); c.clip();
    c.translate(w / 2, hgt / 2);
    c.rotate(-Math.PI / 6);
    c.font = '700 ' + size + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(92, 70, 214, 0.17)';
    var step = c.measureText(line).width + size * 4, reach = Math.ceil(Math.sqrt(w * w + hgt * hgt) / 2);
    for (var row = 0, y = -reach; y <= reach; y += size * 7, row++) {
      for (var x = -reach - (row % 2) * step / 2; x <= reach + step / 2; x += step) { c.fillText(line, x, y); }
    }
    c.restore();
  }
  function paintFoot(c, w, top, line) {
    var foot = footHeight(w);
    c.fillStyle = '#efecfd';
    c.fillRect(0, top, w, foot);
    c.fillStyle = '#3f2ea6';
    c.font = '700 ' + Math.round(stampSize(w) * 0.82) + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(line, w / 2, top + foot / 2, w * 0.96);
  }

  function chipList(hidden) {
    return h('span', { class: 'pf-sc-cats' }, SC.CATEGORIES.filter(function (k) { return hidden && hidden[k]; }).map(function (k) { return h('span', { text: t('sc2_c_' + k) + ' ' + hidden[k] }); }));
  }

  /* ------------------------------------------------------------------ the desk */
  PF.safeCopy = function (doc, onSaved) {
    var opener = document.activeElement;
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }));
    var box = h('div', { class: 'pf-modal pf-sc-desk', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sc2_desk'), tabindex: '-1' });
    wrap.appendChild(box);
    var closed = false, busy = false;
    var onKey = function (e) { if (e.key === 'Escape' && !busy) { close(); } };
    var close = function () {
      if (closed) { return; }
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', close);
      wrap.remove();
      if (opener && opener.isConnected) { opener.focus(); }
    };
    wrap.firstChild.addEventListener('click', function () { if (!busy) { close(); } });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('hashchange', close);
    document.body.appendChild(wrap);
    box.focus();

    var bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    var code = SC.code(bytes);
    var today = new Date(), iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    var date = PF.date(iso);
    var purpose = 'rental', words = [], pages = [], cur = 0, seen = {}, sel = null, measureCtx = document.createElement('canvas').getContext('2d');
    var measure = function (s) { measureCtx.font = '100px sans-serif'; return measureCtx.measureText(s).width; };

    var notice = h('p', { class: 'pf-muted pf-sc-notice', role: 'status', text: t('sc2_loading') });
    var pageCanvas = h('canvas', { class: 'pf-sc-page', role: 'img', 'aria-label': doc.title || doc.correspondent || doc.name || '' });
    var stampCanvas = h('canvas', { class: 'pf-sc-stamp', 'aria-hidden': 'true' });
    var layer = h('div', { class: 'pf-sc-layer' });
    var strip = h('p', { class: 'pf-sc-strip', 'aria-hidden': 'true' });
    var stage = h('div', { class: 'pf-sc-stage', hidden: true }, pageCanvas, stampCanvas, layer);
    var sheet = h('div', { class: 'pf-sc-sheet', hidden: true }, stage, strip);
    var pageWarn = h('p', { class: 'pf-sc-warn', hidden: true }, PF.icon('alert', 15), h('span', { text: t('sc2_notext') }));
    var pageLabel = h('span', { 'aria-live': 'polite' });
    var seenLabel = h('small', { class: 'pf-muted' });
    var prevBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', 'aria-label': t('sc2_prev'), onclick: function () { show(cur - 1); } }, h('span', { class: 'pf-sc-back' }, PF.icon('chevronr', 15)));
    var nextBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', 'aria-label': t('sc2_next'), onclick: function () { show(cur + 1); } }, PF.icon('chevronr', 15));

    var who = h('input', { type: 'text', class: 'pf-input', maxlength: '80', placeholder: t('sc2_who_ph'), autocomplete: 'off', oninput: function () { paint(); refresh(); } });
    var purposeBtns = SC.PURPOSES.map(function (p) {
      return h('button', { type: 'button', class: 'pf-sc-purpose', 'aria-pressed': String(p === purpose), onclick: function () { setPurpose(p); } }, t('sc2_p_' + p));
    });
    var list = h('ul', { class: 'pf-sc-found' });
    var wordIn = h('input', { type: 'text', class: 'pf-input', maxlength: '60', placeholder: t('sc2_word_ph'), 'aria-label': t('sc2_word_ph'), onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); addWord(); } } });
    var goBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: true, onclick: make }, PF.icon('lock', 15), ' ', t('sc2_make_btn'));
    var why = h('p', { class: 'pf-muted pf-sc-why', role: 'status' });

    var side = h('div', { class: 'pf-sc-side' },
      h('label', { class: 'pf-sc-field' }, h('span', { text: t('sc2_who') }), who),
      h('div', { class: 'pf-sc-field', role: 'group', 'aria-label': t('sc2_purpose') }, h('span', { text: t('sc2_purpose') }), h('div', { class: 'pf-sc-purposes' }, purposeBtns)),
      h('div', { class: 'pf-sc-field' }, h('span', { text: t('sc2_found') }), list),
      h('div', { class: 'pf-sc-word' }, wordIn, h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: addWord }, t('sc2_word_add'))),
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: addBox }, PF.icon('plus', 14), ' ', t('sc2_box_add')),
      h('p', { class: 'pf-muted pf-sc-help', text: t('sc2_box_help') }),
      h('p', { class: 'pf-sc-check' }, PF.icon('eye', 16), h('span', { text: t('sc2_check') })));
    var main = h('div', { class: 'pf-sc-main' },
      h('div', { class: 'pf-sc-view' }, notice, sheet),
      h('div', { class: 'pf-sc-pager' }, prevBtn, pageLabel, nextBtn, seenLabel),
      pageWarn);
    box.appendChild(h('div', { class: 'pf-sc-head' },
      h('span', { class: 'pf-sc-badge', 'aria-hidden': 'true' }, PF.icon('lock', 20)),
      h('div', null, h('h2', { text: t('sc2_desk') }), h('p', { class: 'pf-sub', text: [doc.correspondent || doc.title || doc.name, PF.typeLabel(doc.type), doc.date ? PF.date(doc.date) : ''].filter(Boolean).join(' · ') })),
      h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close'), onclick: close }, PF.icon('close', 20))));
    var body = h('div', { class: 'pf-sc-body' }, main, side);
    box.appendChild(body);
    var foot = h('div', { class: 'pf-sc-foot' }, why, h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: close }, t('cancel')), goBtn);
    box.appendChild(foot);

    var all = function () { return pages.reduce(function (a, p) { return a.concat(p.boxes); }, []); };
    var active = function (b) { return b.on; };

    function refresh() {
      var n = Object.keys(seen).length;
      seenLabel.textContent = pages.length > 1 ? t('sc2_seen', { n: n, total: pages.length }) : '';
      var reason = !pages.length ? '' : !who.value.trim() ? t('sc2_need_who') : n < pages.length ? t('sc2_need_pages') : '';
      why.textContent = reason;
      goBtn.disabled = busy || !pages.length || reason !== '';
    }
    function paint() {
      if (!pages.length) { return; }
      var c = stampCanvas.getContext('2d');
      stampCanvas.width = pageCanvas.width; stampCanvas.height = pageCanvas.height;
      c.clearRect(0, 0, stampCanvas.width, stampCanvas.height);
      var line = stampLine(who.value.trim(), code, date);
      paintStamp(c, stampCanvas.width, stampCanvas.height, line);
      strip.textContent = line;
    }
    function place(el, b) { el.style.left = b.x * 100 + '%'; el.style.top = b.y * 100 + '%'; el.style.width = b.w * 100 + '%'; el.style.height = b.h * 100 + '%'; }
    function state(el, b) {
      el.classList.toggle('on', b.on);
      el.classList.toggle('sel', sel === b);
      el.setAttribute('aria-pressed', String(b.on));
      el.setAttribute('aria-label', t('sc2_box_label', { cat: t('sc2_c_' + b.cat) + (b.value ? ' ' + SC.mask(b.value) : ''), state: t(b.on ? 'sc2_on' : 'sc2_off') }));
    }
    function drawBoxes() {
      layer.textContent = '';
      (pages[cur] ? pages[cur].boxes : []).forEach(function (b, i) {
        var el = h('button', { type: 'button', class: 'pf-sc-box', style: { '--i': Math.min(i, 12) } });
        place(el, b); state(el, b);
        b.el = el;
        el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        el.addEventListener('click', function () { sel = b; b.on = !b.on; refreshBoxes(); });
        el.addEventListener('keydown', function (e) {
          var step = 0.008, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (d) {
            e.preventDefault(); sel = b;
            if (e.shiftKey) { b.w = Math.max(0.01, Math.min(1 - b.x, b.w + d[0] * step)); b.h = Math.max(0.006, Math.min(1 - b.y, b.h + d[1] * step)); } else { b.x = Math.max(0, Math.min(1 - b.w, b.x + d[0] * step)); b.y = Math.max(0, Math.min(1 - b.h, b.y + d[1] * step)); }
            place(el, b); state(el, b);
          } else if ((e.key === 'Delete' || e.key === 'Backspace') && b.cat === 'manual') {
            e.preventDefault();
            pages[cur].boxes.splice(pages[cur].boxes.indexOf(b), 1);
            drawBoxes(); drawList();
          }
        });
        layer.appendChild(el);
      });
    }
    function refreshBoxes() {
      (pages[cur] ? pages[cur].boxes : []).forEach(function (b) { if (b.el) { state(b.el, b); } });
      drawList();
    }
    function drawList() {
      var boxes = all();
      var had = document.activeElement && list.contains(document.activeElement) ? document.activeElement.dataset.cat : null;
      list.textContent = '';
      SC.CATEGORIES.forEach(function (cat) {
        var mine = boxes.filter(function (b) { return b.cat === cat; });
        if (!mine.length) { return; }
        var on = mine.filter(active).length;
        var check = h('input', { type: 'checkbox', checked: on === mine.length, 'data-cat': cat, onchange: function () {
          mine.forEach(function (b) { b.on = check.checked; });
          refreshBoxes();
        } });
        check.indeterminate = on > 0 && on < mine.length;
        var values = [];
        mine.forEach(function (b) { if (b.value && values.indexOf(SC.mask(b.value)) < 0) { values.push(SC.mask(b.value)); } });
        list.appendChild(h('li', null, h('label', null, check, h('span', null, h('b', { text: t('sc2_c_' + cat) }), values.length ? h('small', { text: values.slice(0, 3).join(', ') + (values.length > 3 ? ' …' : '') }) : null), h('em', { text: on + '/' + mine.length }))));
        if (had === cat) { check.focus(); }
      });
      if (!list.children.length && pages.length) { list.appendChild(h('li', { class: 'pf-muted', text: t('sc2_found_none') })); }
    }
    function setPurpose(p) {
      purpose = p;
      purposeBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(SC.PURPOSES[i] === p)); });
      var wanted = SC.preset(p);
      all().forEach(function (b) { b.on = wanted.indexOf(b.cat) >= 0; });
      refreshBoxes();
    }
    function detect(p, only) {
      return SC.boxes(p.items, p.w, p.h, only || words, measure).map(function (b) { b.on = SC.preset(purpose).indexOf(b.cat) >= 0; return b; });
    }
    function addWord() {
      var w = wordIn.value.trim();
      if (w.length < 2 || !pages.length) { return; }
      var n = 0;
      pages.forEach(function (p) {
        var found = detect(p, [w]).filter(function (b) { return b.cat === 'custom'; });
        n += found.length;
        p.boxes = p.boxes.concat(found);
      });
      if (!n) { PF.toast(t('sc2_word_none', { word: w }), null, null, 'err'); return; }
      words.push(w); wordIn.value = '';
      drawBoxes(); drawList();
    }
    function addBox() {
      if (!pages.length) { return; }
      var b = { cat: 'manual', x: 0.3, y: 0.45, w: 0.4, h: 0.04, on: true };
      pages[cur].boxes.push(b); sel = b;
      drawBoxes(); drawList();
      b.el.focus();
    }
    /* drawing a box with mouse or finger */
    layer.addEventListener('pointerdown', function (ev) {
      if (!pages.length || ev.button > 0) { return; }
      var r = layer.getBoundingClientRect(), page = cur;
      var at = function (e) { return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
      var from = at(ev), b = { cat: 'manual', x: from[0], y: from[1], w: 0, h: 0, on: true };
      var ghost = h('div', { class: 'pf-sc-box on' });
      layer.appendChild(ghost);
      layer.setPointerCapture(ev.pointerId);
      var move = function (e) { var to = at(e); b.x = Math.min(from[0], to[0]); b.y = Math.min(from[1], to[1]); b.w = Math.abs(to[0] - from[0]); b.h = Math.abs(to[1] - from[1]); place(ghost, b); };
      var up = function () {
        layer.removeEventListener('pointermove', move);
        layer.removeEventListener('pointerup', up);
        layer.removeEventListener('pointercancel', up);
        ghost.remove();
        if (b.w > 0.012 && b.h > 0.006) { pages[page].boxes.push(b); sel = b; drawBoxes(); drawList(); }
      };
      layer.addEventListener('pointermove', move);
      layer.addEventListener('pointerup', up);
      layer.addEventListener('pointercancel', up);
    });

    async function render(i, target) {
      var p = pages[i];
      target.width = p.w; target.height = p.h;
      var c = target.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, p.w, p.h);
      if (p.bitmap) { c.drawImage(p.bitmap, 0, 0, p.w, p.h); } else { await p.page.render({ canvasContext: c, viewport: p.viewport }).promise; }
    }
    var turn = 0;
    async function show(i) {
      if (i < 0 || i >= pages.length) { return; }
      var mine = ++turn;
      cur = i; sel = null;
      var tmp = document.createElement('canvas');
      await render(i, tmp);
      if (mine !== turn || closed) { return; }
      pageCanvas.width = tmp.width; pageCanvas.height = tmp.height;
      pageCanvas.getContext('2d').drawImage(tmp, 0, 0);
      stage.hidden = sheet.hidden = false; notice.hidden = true;
      seen[i] = true;
      prevBtn.disabled = i === 0; nextBtn.disabled = i === pages.length - 1;
      pageLabel.textContent = t('sc2_page', { n: i + 1, total: pages.length });
      pageWarn.hidden = pages[i].items.length > 0;
      paint(); drawBoxes(); refresh();
    }

    /* text positions of a PDF page in the pixels of its rendering */
    function textItems(content, viewport) {
      var out = [];
      content.items.forEach(function (it) {
        if (!it.str || !it.str.trim()) { return; }
        var m = it.transform, along = Math.hypot(m[0], m[1]) || 1, up = Math.hypot(m[2], m[3]) || 1;
        var ux = m[0] / along, uy = m[1] / along, vx = m[2] / up, vy = m[3] / up, hi = it.height || up;
        var pts = [[0, -0.22], [it.width, -0.22], [0, 0.92], [it.width, 0.92]].map(function (c) {
          return viewport.convertToViewportPoint(m[4] + ux * c[0] + vx * hi * c[1], m[5] + uy * c[0] + vy * hi * c[1]);
        });
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys), w = Math.max.apply(null, xs) - x, hgt = Math.max.apply(null, ys) - y;
        /* text that does not run left to right is covered as a whole */
        var flat = Math.abs(pts[1][1] - pts[0][1]) < 1 && pts[1][0] >= pts[0][0];
        out.push(flat ? { s: it.str, x: x, y: y, w: w, h: hgt } : { s: it.str, x: x, y: y, w: w, h: hgt, whole: true });
      });
      return out;
    }

    async function make() {
      var name = who.value.trim();
      if (busy || goBtn.disabled) { return; }
      busy = true; refresh(); goBtn.classList.add('busy'); why.textContent = t('sc2_working');
      try {
        var jpegs = [], hidden = {}, total = 0;
        for (var i = 0; i < pages.length; i++) {
          var cv = document.createElement('canvas');
          await render(i, cv);
          var c = cv.getContext('2d');
          c.fillStyle = '#111018';
          pages[i].boxes.filter(active).forEach(function (b) {
            c.fillRect(Math.floor(b.x * cv.width), Math.floor(b.y * cv.height), Math.ceil(b.w * cv.width) + 1, Math.ceil(b.h * cv.height) + 1);
            hidden[b.cat] = (hidden[b.cat] || 0) + 1; total++;
          });
          var line = stampLine(name, code, date);
          paintStamp(c, cv.width, cv.height, line);
          var full = document.createElement('canvas');
          full.width = cv.width; full.height = cv.height + footHeight(cv.width);
          var fc = full.getContext('2d');
          fc.drawImage(cv, 0, 0);
          paintFoot(fc, full.width, cv.height, line);
          var blob = await new Promise(function (res) { full.toBlob(res, 'image/jpeg', 0.86); });
          jpegs.push({ jpeg: new Uint8Array(await blob.arrayBuffer()) });
          cv.width = cv.height = full.width = full.height = 1;
        }
        var fileName = t('sc2_file') + ' ' + code + '.pdf';
        var out = root.PFPdf.build(jpegs, { title: fileName, date: new Date(), fit: 'image' });
        /* proof: open the finished copy again and count what can be selected */
        var check = await openPdf(out), chars = 0;
        for (var p = 1; p <= check.numPages; p++) {
          var content = await (await check.getPage(p)).getTextContent();
          content.items.forEach(function (it) { chars += (it.str || '').length; });
        }
        if (chars !== 0) { throw new Error('text'); }
        var form = new FormData();
        form.append('file', new Blob([out], { type: 'application/pdf' }), fileName);
        [['docId', doc.id], ['code', code], ['recipient', name], ['purpose', purpose], ['pages', pages.length], ['hidden', JSON.stringify(hidden)]].forEach(function (f) { form.append(f[0], f[1]); });
        var res = await fetch(PF.url('/api/safecopy'), { method: 'POST', headers: { requesttoken: PF.token(), 'OCS-APIRequest': 'true' }, credentials: 'same-origin', body: form });
        var saved = await res.json();
        if (!res.ok) { throw new Error(saved.error || res.status); }
        if (closed) { return; }
        done(saved, out, fileName, chars, total, name);
        if (onSaved) { onSaved(); }
      } catch (e) {
        busy = false; goBtn.classList.remove('busy'); refresh();
        why.textContent = t('sc2_failed');
      }
    }

    function done(saved, pdfBytes, fileName, chars, total, name) {
      busy = false;
      var href = URL.createObjectURL(new Blob([pdfBytes], { type: 'application/pdf' }));
      var proof = function (text, i) { return h('li', { style: { '--i': i } }, h('i', { 'aria-hidden': 'true' }, PF.icon('check', 14)), h('span', { text: text })); };
      var fileUrl = root.OC && root.OC.generateUrl ? root.OC.generateUrl('/f/' + saved.file.fileId) : '/f/' + saved.file.fileId;
      var title = h('h3', { text: t('sc2_done', { name: name }), tabindex: '-1' });
      body.textContent = ''; foot.textContent = '';
      body.classList.add('is-done');
      body.appendChild(h('div', { class: 'pf-sc-done' },
        h('div', { class: 'pf-sc-seal', 'aria-hidden': 'true' }, PF.icon('shield', 34)),
        title,
        h('p', { class: 'pf-sc-code', text: code }),
        h('ul', null, proof(t('sc2_proof_text', { n: chars }), 0), proof(t('sc2_proof_paint', { n: total }), 1), proof(t('sc2_proof_saved', { path: saved.file.path.replace(/^\//, '') }), 2), proof(t('sc2_proof_register'), 3))));
      PF.append(foot, [h('a', { class: 'pf-btn', href: fileUrl }, PF.icon('folder', 15), ' ', t('sc2_open_files')),
        h('a', { class: 'pf-btn pf-btn-primary', href: href, download: fileName }, PF.icon('download', 15), ' ', t('sc2_download')),
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { close(); URL.revokeObjectURL(href); } }, t('sc2_close'))]);
      title.focus();
      PF.confetti(null, null, 40);
    }

    (async function () {
      try {
        var res = await fetch(doc.viewUrl, { cache: 'no-store' });
        if (!res.ok) { throw new Error('fetch'); }
        var data = new Uint8Array(await res.arrayBuffer());
        var isPdf = doc.mime ? doc.mime === 'application/pdf' : /\.pdf$/i.test(String(doc.name || ''));
        if (isPdf) {
          var pdf = await openPdf(data);
          if (pdf.numPages > SC.MAX_PAGES) { notice.textContent = t('sc2_toomany', { n: pdf.numPages }); return; }
          /* text positions found by text recognition, for pages the PDF itself has no text on */
          var stored = null;
          for (var i = 1; i <= pdf.numPages; i++) {
            var page = await pdf.getPage(i), base = page.getViewport({ scale: 1 });
            var view = page.getViewport({ scale: Math.min(1500 / base.width, 2100 / base.height) });
            var p = { page: page, viewport: view, w: Math.ceil(view.width), h: Math.ceil(view.height) };
            p.items = textItems(await page.getTextContent(), view);
            if (!p.items.length) {
              if (stored === null) { stored = await PF.api('GET', '/api/doc/' + doc.id + '/pdf-evidence').then(function (r) { return r.pages || []; }, function () { return []; }); }
              p.items = (stored[i - 1] || []).map(function (l) { return { s: l.text, x: l.rect[0] * p.w, y: l.rect[1] * p.h, w: (l.rect[2] - l.rect[0]) * p.w, h: (l.rect[3] - l.rect[1]) * p.h }; });
            }
            pages.push(p);
          }
        } else {
          var bmp = await createImageBitmap(new Blob([data], { type: doc.mime || 'image/jpeg' }));
          var f = Math.min(1, 1500 / bmp.width, 2100 / bmp.height);
          pages.push({ bitmap: bmp, w: Math.round(bmp.width * f), h: Math.round(bmp.height * f), items: [] });
        }
        if (closed) { return; }
        pages.forEach(function (p) { p.boxes = detect(p); });
        drawList();
        await show(0);
      } catch (e) {
        if (!closed) { notice.hidden = false; notice.textContent = t('sc2_error'); }
      }
    })();
  };

  /* ------------------------------------------------------------------ in the document view */
  PF.safeCopyBlock = function (doc) {
    if (!SC.isCopyable(doc)) { return null; }
    var note = h('small', { class: 'pf-muted' });
    var btn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.safeCopy(doc, load); } }, PF.icon('lock', 14), ' ', t('sc2_btn'));
    function load() {
      PF.api('GET', '/api/safecopies?docId=' + encodeURIComponent(doc.id)).then(function (r) {
        note.textContent = r.items.length ? t('sc2_btn_again', { n: r.total, name: r.items[0].recipient }) : '';
      }, function () {});
    }
    load();
    return h('div', { class: 'pf-note pf-sc-note' }, PF.icon('lock', 16), btn, note);
  };

  /* ------------------------------------------------------------------ Insights > Safe copy */
  function heroArt() {
    var s = PF.svg('svg', { viewBox: '0 0 150 180', class: 'pf-sc-art', 'aria-hidden': 'true' });
    var add = function (tag, attrs) { var e = PF.svg(tag, attrs); s.appendChild(e); return e; };
    add('rect', { x: 12, y: 8, width: 120, height: 164, rx: 10, class: 'sheet' });
    [[26, 30, 66], [26, 44, 90], [26, 72, 40], [26, 100, 92], [26, 128, 58], [26, 142, 82]].forEach(function (l) { add('rect', { x: l[0], y: l[1], width: l[2], height: 6, rx: 3, class: 'line' }); });
    [[72, 68, 46], [26, 83, 78], [26, 112, 52]].forEach(function (b, i) { add('rect', { x: b[0], y: b[1], width: b[2], height: 12, rx: 3, class: 'bar', style: '--i:' + i }); });
    var g = add('g', { class: 'seal' });
    g.appendChild(PF.svg('circle', { cx: 116, cy: 142, r: 27 }));
    g.appendChild(PF.svg('path', { d: 'M104 142l8 8 16-17' }));
    return s;
  }

  PF.views.safecopy = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-sc' }, c.section(t('sc2_title'), t('sc2_sub')));
    var stats = h('div', { class: 'pf-sc-stats' });
    var hero = h('section', { class: 'pf-card pf-sc-hero' }, heroArt(), h('div', null, h('p', { class: 'pf-sc-claim', text: t('sc2_hero') }), stats));
    var results = h('ul', { class: 'pf-sc-docs' });
    var search = h('input', { type: 'search', class: 'pf-input', placeholder: t('sc2_search'), 'aria-label': t('sc2_search'), oninput: function () { drawDocs(); } });
    var logList = h('ul', { class: 'pf-sc-log' });
    var logSearch = h('input', { type: 'search', class: 'pf-input', placeholder: t('sc2_log_search'), 'aria-label': t('sc2_log_search'), oninput: function () { drawLog(); } });
    PF.append(box, [hero,
      h('div', { class: 'pf-sc-cols' },
        h('section', { class: 'pf-card' }, h('h3', { text: t('sc2_make') }), search, results),
        h('section', { class: 'pf-card' }, h('h3', { text: t('sc2_log') }), logSearch, h('p', { class: 'pf-muted pf-sc-help', text: t('sc2_log_hint') }), logList))]);
    host.appendChild(box);
    var docs = [], items = [];

    function drawDocs() {
      var q = search.value.trim().toLowerCase();
      var match = docs.filter(function (d) { return !q || [d.correspondent, d.name, d.title, d.date, PF.typeLabel(d.type)].join(' ').toLowerCase().indexOf(q) >= 0; })
        .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id; }).slice(0, 7);
      results.textContent = '';
      match.forEach(function (d) {
        results.appendChild(h('li', null, h('button', { type: 'button', onclick: function () {
          PF.api('GET', '/api/doc/' + d.id).then(function (full) { PF.safeCopy(full, loadLog); }).catch(c.fail);
        } },
          h('i', { 'aria-hidden': 'true', style: { '--c': PF.typeColor(d.type) } }, PF.icon(PF.typeIcon(d.type), 16)),
          h('span', null, h('b', { text: d.correspondent || d.name || '' }), h('small', { text: [PF.typeLabel(d.type), d.date ? PF.date(d.date) : ''].filter(Boolean).join(' · ') })),
          PF.icon('chevronr', 15))));
      });
      if (!match.length) { results.appendChild(h('li', { class: 'pf-muted', text: t(docs.length ? 'sc2_search_none' : 'sc2_nodocs') })); }
    }
    function drawStats() {
      var total = SC.totals(items);
      stats.textContent = '';
      [['copies', 'sc2_stat_copies'], ['hidden', 'sc2_stat_hidden'], ['people', 'sc2_stat_people']].forEach(function (s) {
        var n = h('b', { text: String(total[s[0]]) });
        stats.appendChild(h('div', null, n, h('span', { text: t(s[1]) })));
      });
    }
    function drawLog() {
      var found = SC.find(items, logSearch.value);
      logList.textContent = '';
      found.slice(0, 60).forEach(function (e) {
        var fileUrl = root.OC && root.OC.generateUrl ? root.OC.generateUrl('/f/' + e.fileId) : '/f/' + e.fileId;
        logList.appendChild(h('li', null,
          h('div', { class: 'pf-sc-row' }, h('b', { text: e.recipient }), h('code', { text: e.code })),
          h('p', { class: 'pf-muted', text: [PF.date(e.date), t('sc2_p_' + e.purpose), e.title].filter(Boolean).join(' · ') }),
          chipList(e.hidden),
          h('div', { class: 'pf-sc-links' },
            h('a', { href: '#doc/' + e.docId }, PF.icon('open', 13), h('span', { text: t('sc2_original') })),
            e.kept === false ? h('em', { class: 'pf-muted', text: t('sc2_gone') }) : h('a', { href: fileUrl }, PF.icon('file', 13), h('span', { text: t('sc2_saved') })),
            h('button', { type: 'button', onclick: function () {
              if (!window.confirm(t('sc2_forget_ask', { code: e.code }))) { return; }
              PF.api('POST', '/api/safecopy/forget', { code: e.code }).then(function (r) { items = r.items; drawStats(); drawLog(); }).catch(c.fail);
            } }, PF.icon('trash', 13), h('span', { text: t('sc2_forget') })))));
      });
      if (!found.length) { logList.appendChild(h('li', { class: 'pf-muted', text: t(items.length ? 'sc2_log_none' : 'sc2_log_empty') })); }
    }
    function loadLog() {
      return PF.api('GET', '/api/safecopies').then(function (r) { if (box.isConnected) { items = r.items; drawStats(); drawLog(); } }).catch(c.fail);
    }
    drawStats();
    loadLog();
    PF.api('GET', '/api/index').then(function (r) { if (box.isConnected) { docs = r.docs.filter(SC.isCopyable); drawDocs(); } }).catch(c.fail);
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = SC; }
})(typeof window !== 'undefined' ? window : globalThis);
