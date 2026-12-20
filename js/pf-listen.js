/* Paperflow - Listen: hear the document. One button in the document view reads a short spoken brief aloud
 * (kind and sender, date, amount, due date, expiry when the expiry wallet knows one) and then the beginning
 * of the extracted text - in the voice of the interface language, on the device itself. Nothing leaves the
 * Nextcloud; speechSynthesis never sends the text anywhere.
 * Browser: PF.listenBlock(doc). Node: require() gives the strings and the pure helpers (tests/frontend/listen.test.js). */
(function (root) {
  'use strict';
  var LS = {};

  LS.STRINGS = {
    en: {
      ls_listen: 'Listen', ls_stop: 'Stop', ls_failed: 'Listening is not available in this browser.',
      ls_s_type: 'Document.', ls_s_from: 'From {name}.', ls_s_date: 'Dated {d}.', ls_s_amount: 'Amount {v}.',
      ls_s_due: 'Payment due {d}.', ls_s_expiry: 'Expires on {d}.', ls_s_paid: 'Already marked as paid.', ls_s_text: 'The text begins.'
    },
    de: {
      ls_listen: 'Anhören', ls_stop: 'Stopp', ls_failed: 'Anhören ist in diesem Browser nicht verfügbar.',
      ls_s_type: 'Dokument.', ls_s_from: 'Von {name}.', ls_s_date: 'Datiert vom {d}.', ls_s_amount: 'Betrag {v}.',
      ls_s_due: 'Zahlbar bis {d}.', ls_s_expiry: 'Läuft ab am {d}.', ls_s_paid: 'Bereits als bezahlt markiert.', ls_s_text: 'Der Text beginnt.'
    },
    it: {
      ls_listen: 'Ascolta', ls_stop: 'Ferma', ls_failed: 'L’ascolto non è disponibile in questo browser.',
      ls_s_type: 'Documento.', ls_s_from: 'Da {name}.', ls_s_date: 'Data del {d}.', ls_s_amount: 'Importo {v}.',
      ls_s_due: 'Da pagare entro il {d}.', ls_s_expiry: 'Scade il {d}.', ls_s_paid: 'Già segnato come pagato.', ls_s_text: 'Il testo inizia.'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  /** whitespace-collapsed text, cut at the last sentence end within maxChars (never mid-word when avoidable) */
  LS.excerpt = function (text, maxChars) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    var max = Math.max(80, +maxChars || 900);
    if (t.length <= max) { return t; }
    var cut = t.slice(0, max);
    var end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (end >= max * 0.4) { return cut.slice(0, end + 1); }
    var sp = cut.lastIndexOf(' ');
    return (sp > 0 ? cut.slice(0, sp) : cut).trim();
  };

  /** pieces of at most maxLen characters, cut at word boundaries (long utterances stall some engines) */
  LS.chunk = function (text, maxLen) {
    var out = [], s = String(text || '').trim(), max = Math.max(40, +maxLen || 180);
    while (s.length > max) {
      var cut = s.slice(0, max);
      var sp = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' '));
      if (sp < max * 0.35) { sp = cut.lastIndexOf(' '); }
      if (sp <= 0) { sp = max; }
      out.push(s.slice(0, sp + (s[sp] === ' ' ? 0 : 1)).trim());
      s = s.slice(sp + 1).trim();
    }
    if (s) { out.push(s); }
    return out.filter(Boolean);
  };

  /** the best voice for a language ('de', 'it', 'en'): exact match first, then the same language family, else null */
  LS.pickVoice = function (voices, lang) {
    var list = voices || [], want = String(lang || 'en').toLowerCase().slice(0, 2);
    var exact = list.filter(function (v) { return String(v.lang || '').toLowerCase().replace('_', '-') === want; })[0];
    if (exact) { return exact; }
    return list.filter(function (v) { return String(v.lang || '').toLowerCase().replace('_', '-').slice(0, 2) === want; })[0] || null;
  };

  /** join brief sentences, dropping empties and making sure each ends like a sentence */
  LS.brief = function (sentences) {
    return (sentences || []).map(function (s) { return String(s || '').trim(); }).filter(Boolean).map(function (s) {
      return /[.!?…]$/.test(s) ? s : s + '.';
    }).join(' ');
  };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(LS.STRINGS).forEach(function (l) { Object.assign(S[l], LS.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the block */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = LS; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var LANGTAG = { de: 'de-DE', it: 'it-IT', en: 'en-GB' };

  PF.listenBlock = function (doc) {
    if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) { return null; }
    var speaking = false, btn = null, ico = null, lab = null;
    function setState(on) {
      speaking = on;
      if (!btn) { return; }
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.classList.toggle('on', on);
      if (lab) { lab.textContent = on ? t('ls_stop') : t('ls_listen'); }
      if (ico) { ico.innerHTML = ''; ico.appendChild(PF.icon(on ? 'stop' : 'listen', 15)); }
    }
    function stop() {
      try { root.speechSynthesis.cancel(); } catch (e) { /* already quiet */ }
      setState(false);
    }
    function speak(text) {
      var tag = LANGTAG[PF.lang] || 'en-GB';
      var chunks = LS.chunk(text, 180);
      if (!chunks.length) { return; }
      var voice = LS.pickVoice(root.speechSynthesis.getVoices(), PF.lang);
      root.speechSynthesis.cancel();
      setState(true);
      chunks.forEach(function (piece, i) {
        var u = new root.SpeechSynthesisUtterance(piece);
        u.lang = tag; u.rate = 1;
        if (voice) { u.voice = voice; }
        if (i === chunks.length - 1) { u.onend = function () { setState(false); }; u.onerror = function () { setState(false); }; }
        root.speechSynthesis.speak(u);
      });
    }
    function start() {
      var parts = [t('ls_s_type')];
      var name = doc.correspondent || doc.title || '';
      if (name) { parts.push(t('ls_s_from', { name: name })); }
      if (doc.date) { parts.push(t('ls_s_date', { d: PF.date(doc.date) })); }
      if (doc.amount != null) { parts.push(t('ls_s_amount', { v: PF.money(doc.amount, doc.currency || 'EUR') })); }
      if (doc.due && !doc.paid) { parts.push(t('ls_s_due', { d: PF.date(doc.due) })); }
      if (doc.paid) { parts.push(t('ls_s_paid')); }
      var brief = LS.brief(parts);
      var withText = function (extra) {
        var text = brief + (extra ? ' ' + extra : '');
        var body = LS.excerpt(doc.text || '', 900);
        if (body) { text += ' ' + t('ls_s_text') + ' ' + body; }
        speak(text);
      };
      if (PF.api && doc.id != null) {
        PF.api('GET', '/api/expiries').then(function (r) {
          var it = (r.items || []).filter(function (x) { return x.id === doc.id && !x.superseded; })[0];
          withText(it ? t('ls_s_expiry', { d: PF.date(it.end) }) : '');
        }).catch(function () { withText(brief); });
      } else {
        withText(brief);
      }
    }
    ico = h('span', { class: 'pf-listen-ico', 'aria-hidden': 'true' }, PF.icon('listen', 15));
    lab = h('span', { text: t('ls_listen') });
    btn = h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-listen', 'aria-pressed': 'false', onclick: function () { speaking ? stop() : start(); } }, ico, lab);
    return h('div', { class: 'pf-note pf-listen-wrap' }, PF.icon('listen', 16), btn);
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = LS; }
})(typeof window !== 'undefined' ? window : globalThis);
