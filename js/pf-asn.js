/* Paperflow - archive serial numbers (ASN): a number per document that is also a QR label for the paper original.
 * The document sheet gets a small block (give the next number, type one, print a label), Settings > Scanning gets the label sheet maker,
 * and #asn/42 (what the QR code holds) opens the document. Numbers, sheets and PDF are made on the server (lib/Domain/Asn.php).
 * Browser: PF.asnBlock, PF.asnLabelsCard. Node: require() gives the strings and helpers (tests/frontend/asn.test.js). */
(function (root) {
  'use strict';
  var A = {};

  A.STRINGS = {
    en: {
      asn_title: 'Paper archive number', asn_chip: 'ASN {n}', asn_none: 'No number yet', asn_assign: 'Give the next number', asn_assigned: 'Archive number {n} given', asn_ph: 'Number', asn_set: 'Set',
      asn_remove: 'Remove', asn_label: 'Print label', asn_help: 'Stick a label with this number on the paper original. Scan the label with your phone camera and this document opens.',
      asn_taken: 'This number belongs to another document', asn_bad: 'Enter a whole number, for example 42', asn_removed: 'Archive number removed', asn_notfound: 'No document has archive number {n} yet',
      asn_lab_title: 'Archive labels', asn_lab_text: 'QR stickers for the paper originals. Print a sheet on label paper and stick one on each paper or folder. Scanning a sticker with the phone camera opens the document here. A number belongs to a document once you give it in the document.',
      asn_lab_from: 'First number', asn_lab_count: 'Number of labels', asn_lab_skip: 'Already used on the first sheet', asn_lab_layout: 'Label paper', asn_lab_l24: '24 per sheet, 70 × 36 mm', asn_lab_l65: '65 per sheet, 38.1 × 21.2 mm',
      asn_lab_guides: 'Draw outlines (to test on plain paper)', asn_lab_make: 'Create label sheet', asn_lab_next: 'Next free number: {n}', asn_pal: 'Archive labels', asn_pal_d: 'Print QR labels for your paper originals',
      f_asn: 'Archive number', f_asn_taken: 'Archive number already used'
    },
    de: {
      asn_title: 'Archivnummer (Papier)', asn_chip: 'ASN {n}', asn_none: 'Noch keine Nummer', asn_assign: 'Nächste Nummer vergeben', asn_assigned: 'Archivnummer {n} vergeben', asn_ph: 'Nummer', asn_set: 'Setzen',
      asn_remove: 'Entfernen', asn_label: 'Etikett drucken', asn_help: 'Klebe ein Etikett mit dieser Nummer auf das Papieroriginal. Scannst du das Etikett mit der Handykamera, öffnet sich dieses Dokument.',
      asn_taken: 'Diese Nummer gehört zu einem anderen Dokument', asn_bad: 'Gib eine ganze Zahl ein, zum Beispiel 42', asn_removed: 'Archivnummer entfernt', asn_notfound: 'Kein Dokument hat die Archivnummer {n}',
      asn_lab_title: 'Archiv-Etiketten', asn_lab_text: 'QR-Aufkleber für die Papieroriginale. Einen Bogen auf Etikettenpapier drucken und je einen auf Papier oder Ordner kleben. Scannst du einen Aufkleber mit der Handykamera, öffnet sich hier das Dokument. Eine Nummer gehört erst zu einem Dokument, wenn du sie im Dokument vergibst.',
      asn_lab_from: 'Erste Nummer', asn_lab_count: 'Anzahl Etiketten', asn_lab_skip: 'Auf dem ersten Bogen schon benutzt', asn_lab_layout: 'Etikettenpapier', asn_lab_l24: '24 pro Bogen, 70 × 36 mm', asn_lab_l65: '65 pro Bogen, 38,1 × 21,2 mm',
      asn_lab_guides: 'Umrisse zeichnen (Test auf normalem Papier)', asn_lab_make: 'Etikettenbogen erstellen', asn_lab_next: 'Nächste freie Nummer: {n}', asn_pal: 'Archiv-Etiketten', asn_pal_d: 'QR-Etiketten für deine Papieroriginale drucken',
      f_asn: 'Archivnummer', f_asn_taken: 'Archivnummer schon vergeben'
    },
    it: {
      asn_title: 'Numero di archivio (carta)', asn_chip: 'ASN {n}', asn_none: 'Ancora nessun numero', asn_assign: 'Assegna il prossimo numero', asn_assigned: 'Numero di archivio {n} assegnato', asn_ph: 'Numero', asn_set: 'Imposta',
      asn_remove: 'Rimuovi', asn_label: 'Stampa etichetta', asn_help: 'Attacca un’etichetta con questo numero sull’originale di carta. Inquadrando l’etichetta con la fotocamera del telefono si apre questo documento.',
      asn_taken: 'Questo numero appartiene a un altro documento', asn_bad: 'Inserisci un numero intero, per esempio 42', asn_removed: 'Numero di archivio rimosso', asn_notfound: 'Nessun documento ha il numero di archivio {n}',
      asn_lab_title: 'Etichette d’archivio', asn_lab_text: 'Adesivi QR per gli originali di carta. Stampa un foglio su carta per etichette e attacca un adesivo su ogni foglio o raccoglitore. Inquadrando un adesivo con il telefono si apre qui il documento. Un numero appartiene a un documento solo quando lo assegni nel documento.',
      asn_lab_from: 'Primo numero', asn_lab_count: 'Numero di etichette', asn_lab_skip: 'Già usate sul primo foglio', asn_lab_layout: 'Carta per etichette', asn_lab_l24: '24 per foglio, 70 × 36 mm', asn_lab_l65: '65 per foglio, 38,1 × 21,2 mm',
      asn_lab_guides: 'Disegna i contorni (prova su carta normale)', asn_lab_make: 'Crea il foglio di etichette', asn_lab_next: 'Prossimo numero libero: {n}', asn_pal: 'Etichette d’archivio', asn_pal_d: 'Stampa etichette QR per gli originali di carta',
      f_asn: 'Numero di archivio', f_asn_taken: 'Numero di archivio già usato'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  A.pad = function (n) { var s = String(Math.floor(Number(n))); while (s.length < 6) { s = '0' + s; } return s; };
  /* "42", "ASN 42", "#000042" -> 42; anything else null */
  A.parse = function (v) { var m = /^\s*(?:asn|#)?\s*(\d{1,10})\s*$/i.exec(String(v == null ? '' : v)); if (!m) { return null; } var n = parseInt(m[1], 10); return n >= 1 && n <= 2000000000 ? n : null; };
  /* the search text of a document for the palette: "ASN 42 000042" */
  A.searchText = function (d) { return d && d.asn ? 'ASN ' + d.asn + ' ' + A.pad(d.asn) : ''; };
  /* query string of the label sheet request */
  A.labelQuery = function (o) {
    var q = ['from=' + (A.parse(o.from) || 0), 'count=' + Math.max(1, Math.min(480, parseInt(o.count, 10) || 24)), 'skip=' + Math.max(0, parseInt(o.skip, 10) || 0), 'layout=' + (o.layout === 'l65' ? 'l65' : 'l24')];
    if (o.guides) { q.push('guides=1'); }
    return q.join('&');
  };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(A.STRINGS).forEach(function (l) { Object.assign(S[l], A.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = A; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  PF.asnText = A.searchText;

  /* the block in the document sheet */
  PF.asnBlock = function (doc, reload) {
    var box = h('section', { class: 'pf-asn' }, h('h3', { text: t('asn_title') }));
    var fail = function (e) {
      var f = (e && e.data && e.data.fields) || [];
      PF.toast(f.indexOf('asn_taken') >= 0 ? t('asn_taken') : (f.indexOf('asn') >= 0 ? t('asn_bad') : t('err')), null, null, 'err');
    };
    var put = function (body, msg) { return PF.api('PUT', '/api/doc/' + doc.id, body).then(function () { if (msg) { PF.toast(msg); } reload(); }).catch(fail); };
    var input = h('input', { type: 'text', inputmode: 'numeric', class: 'pf-input pf-asn-in', placeholder: t('asn_ph'), 'aria-label': t('asn_ph'), autocomplete: 'off' });
    var setBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { var n = A.parse(input.value); if (n == null) { PF.toast(t('asn_bad'), null, null, 'err'); return; } put({ asn: n }); } }, t('asn_set'));
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); setBtn.click(); } });
    if (doc.asn) {
      box.appendChild(h('div', { class: 'pf-asn-row' }, h('span', { class: 'pf-asn-chip' }, PF.icon('tag', 14), h('b', { text: A.pad(doc.asn) }), h('small', { text: 'ASN' })),
        h('a', { class: 'pf-btn pf-btn-s', href: PF.url('/api/asn/labels?' + A.labelQuery({ from: doc.asn, count: 1 })), download: '' }, PF.icon('download', 14), t('asn_label')),
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', onclick: function () { put({ asn: null }, t('asn_removed')); } }, t('asn_remove'))));
    } else {
      box.appendChild(h('div', { class: 'pf-asn-row' }, h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', onclick: function () {
        PF.api('POST', '/api/asn/assign', { id: doc.id }).then(function (r) { PF.toast(t('asn_assigned', { n: r.asn })); reload(); }).catch(fail);
      } }, PF.icon('plus', 14), t('asn_assign')), input, setBtn));
    }
    box.appendChild(h('p', { class: 'pf-muted pf-asn-help', text: t('asn_help') }));
    return box;
  };

  /* the label sheet maker (Settings > Scanning) */
  PF.asnLabelsCard = function () {
    var card = h('section', { class: 'pf-card pf-asn-card' }, h('h3', { text: t('asn_lab_title') }), h('p', { class: 'pf-muted', text: t('asn_lab_text') }));
    var from = h('input', { type: 'text', inputmode: 'numeric', class: 'pf-input pf-num', 'aria-label': t('asn_lab_from') });
    var count = h('input', { type: 'number', min: 1, max: 480, value: 24, class: 'pf-input pf-num', 'aria-label': t('asn_lab_count') });
    var skip = h('input', { type: 'number', min: 0, max: 64, value: 0, class: 'pf-input pf-num', 'aria-label': t('asn_lab_skip') });
    var layout = h('select', { class: 'pf-input', 'aria-label': t('asn_lab_layout') }, h('option', { value: 'l24', text: t('asn_lab_l24') }), h('option', { value: 'l65', text: t('asn_lab_l65') }));
    var guides = h('input', { type: 'checkbox', class: 'pf-switch' });
    var next = h('small', { class: 'pf-muted' });
    var field = function (label, el) { return h('label', { class: 'pf-set' }, h('b', { text: label }), el); };
    card.appendChild(h('div', { class: 'pf-asn-form' }, field(t('asn_lab_from'), from), field(t('asn_lab_count'), count), field(t('asn_lab_skip'), skip), field(t('asn_lab_layout'), layout)));
    card.appendChild(h('label', { class: 'pf-set pf-set-row' }, h('span', null, h('b', { text: t('asn_lab_guides') })), guides));
    card.appendChild(h('div', { class: 'pf-asn-make' }, h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
      location.href = PF.url('/api/asn/labels?' + A.labelQuery({ from: from.value, count: count.value, skip: skip.value, layout: layout.value, guides: guides.checked }));
    } }, PF.icon('download', 16), t('asn_lab_make')), next));
    PF.api('GET', '/api/asn').then(function (r) { from.value = r.next; next.textContent = t('asn_lab_next', { n: r.next }); }).catch(function () {});
    return card;
  };

  /* Settings > Scanning gets the label sheet maker below the existing cards */
  var scanning = PF.views.scanning;
  if (scanning) { PF.views.scanning = function (host, c) { var r = scanning.apply(this, arguments); (host.querySelector('.pf-scanning') || host).appendChild(PF.asnLabelsCard()); return r; }; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = A; }
})(typeof window !== 'undefined' ? window : globalThis);
