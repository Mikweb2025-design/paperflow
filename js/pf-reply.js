/* Paperflow - Reply to a letter: the wizard behind the Reply button in the document view. Four tones
 * (accept, dispute, ask for an extension, ask for information), everything prefilled from the document and
 * your profile, a live letter preview from the server (lib/Domain/Reply.php), and the finished PDF in
 * /Paperflow/Outbox. Sending it stays your job.
 * Browser: PF.replyBlock(doc, ctx) and PF.replyWizard(doc, ctx, onDone). Node: helpers (tests/frontend/reply.test.js). */
(function (root) {
  'use strict';
  var RP = {};

  RP.STRINGS = {
    en: {
      rp_reply: 'Reply', rp_title: 'Reply to this letter', rp_create: 'Create the letter PDF',
      rp_tone_accept: 'Accept', rp_tone_dispute: 'Dispute', rp_tone_extend: 'Ask for an extension', rp_tone_info: 'Ask for information',
      rp_subject: 'Subject', rp_body: 'Text of the letter (edit freely)', rp_note: 'The PDF lands in Paperflow/Outbox. Sending it - by mail or post - stays yours.',
      rp_done: 'Your letter is ready', rp_tone: 'Tone'
    },
    de: {
      rp_reply: 'Antworten', rp_title: 'Auf diesen Brief antworten', rp_create: 'Brief-PDF erstellen',
      rp_tone_accept: 'Zustimmen', rp_tone_dispute: 'Widersprechen', rp_tone_extend: 'Um Aufschub bitten', rp_tone_info: 'Informationen erbitten',
      rp_subject: 'Betreff', rp_body: 'Brieftext (frei bearbeitbar)', rp_note: 'Die PDF landet in Paperflow/Outbox. Das Senden - per Post oder E-Mail - bleibt deins.',
      rp_done: 'Dein Brief ist bereit', rp_tone: 'Ton'
    },
    it: {
      rp_reply: 'Rispondi', rp_title: 'Rispondi a questa lettera', rp_create: 'Crea il PDF della lettera',
      rp_tone_accept: 'Accetta', rp_tone_dispute: 'Contesta', rp_tone_extend: 'Chiedi una proroga', rp_tone_info: 'Chiedi informazioni',
      rp_subject: 'Oggetto', rp_body: 'Testo della lettera (modifica liberamente)', rp_note: 'Il PDF finisce in Paperflow/Outbox. L’invio - per posta o e-mail - resta tuo.',
      rp_done: 'La tua lettera è pronta', rp_tone: 'Tono'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  RP.TONES = ['accept', 'dispute', 'extend', 'info'];
  RP.ICONS = { accept: 'check', dispute: 'alert', extend: 'clock', info: 'ask' };

  /** the editable body text <-> paragraphs, the same split the server applies */
  RP.splitBody = function (text) {
    return String(text || '').split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  };
  RP.joinBody = function (paragraphs) { return (paragraphs || []).join('\n\n'); };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(RP.STRINGS).forEach(function (l) { Object.assign(S[l], RP.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the wizard */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = RP; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  PF.replyBlock = function (doc, ctx) {
    return h('div', { class: 'pf-note' }, PF.icon('mail', 16),
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.replyWizard(doc, ctx, null); } }, PF.icon('mail', 14), ' ', t('rp_reply')));
  };

  PF.replyWizard = function (doc, ctx, onDone) {
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }));
    var box = h('div', { class: 'pf-modal pf-cx pf-rp', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rp_title') });
    wrap.appendChild(box);
    var replyClosed = false;
    var onKey = function (e) { if (e.key === 'Escape') { close(); } };
    var close = function () {
      if (replyClosed) { return; }
      replyClosed = true;
      document.removeEventListener('keydown', onKey, true);
      PF.animate(box, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 160 }).then(function () { wrap.remove(); });
    };
    wrap.firstChild.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    box.appendChild(h('div', { class: 'pf-loading' }, h('span', { class: 'pf-logo' }, h('i'), h('i'), h('i'))));
    document.body.appendChild(wrap);

    PF.api('GET', '/api/reply/draft/' + doc.id).then(function (d) {
      box.innerHTML = '';
      var x = JSON.parse(JSON.stringify(d.input));
      var bodyDirty = false, lastLetter = d.letter || null;
      var preview = h('div', { class: 'pf-letter', 'aria-live': 'polite' });
      var timer = null;
      var payload = function () {
        return {
          sender: x.sender, recipient: x.recipient, refs: x.refs, tone: x.tone, subject: x.subject || '',
          lang: x.lang, place: x.place || '', body: bodyDirty ? RP.splitBody(bodyEl.value) : []
        };
      };
      var draw = function (letter) {
        if (!letter) { return; }
        lastLetter = letter;
        var esc = PF.esc;
        preview.innerHTML = '<div class="pf-l-from">' + [letter.sender.name].concat(letter.sender.lines || []).filter(Boolean).map(esc).join('<br>') + '</div>' +
          '<div class="pf-l-to">' + [letter.recipient.name].concat(letter.recipient.lines || []).filter(Boolean).map(esc).join('<br>') + '</div>' +
          '<div class="pf-l-date">' + esc(letter.date || '') + '</div>' +
          '<div class="pf-l-subj">' + esc(letter.subject || '') + '</div>' +
          (letter.refs && letter.refs.length ? '<div class="pf-l-refs">' + letter.refs.map(esc).join('<br>') + '</div>' : '') +
          '<p>' + esc(letter.salutation || '') + '</p>' +
          (letter.paragraphs || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
          '<p>' + esc(letter.closing || '') + '</p>' +
          '<div class="pf-l-sign">' + esc(letter.sender.name || '') + '</div>';
      };
      var refresh = function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          PF.api('POST', '/api/reply/preview', payload()).then(function (r) {
            draw(r.letter);
            if (!bodyDirty && r.letter && bodyEl) { bodyEl.value = RP.joinBody(r.letter.paragraphs); }
          }).catch(function () {});
        }, 250);
      };
      var input = function (val, onInput, attrs) {
        var i = h('input', Object.assign({ type: 'text', class: 'pf-input', value: val || '' }, attrs || {}));
        i.addEventListener('input', function () { onInput(i.value); refresh(); });
        return i;
      };
      var area = function (lines, onInput, label) {
        var a = h('textarea', { class: 'pf-input pf-area', rows: 3, 'aria-label': label });
        a.value = (lines || []).join('\n');
        a.addEventListener('input', function () { onInput(a.value.split('\n')); refresh(); });
        return a;
      };

      var tones = h('div', { class: 'pf-rp-tones', role: 'radiogroup', 'aria-label': t('rp_tone') });
      RP.TONES.forEach(function (tone) {
        var b = h('button', { type: 'button', class: 'pf-rp-tone' + (tone === x.tone ? ' on' : ''), role: 'radio', 'aria-checked': tone === x.tone ? 'true' : 'false', onclick: function () {
          x.tone = tone;
          Array.prototype.forEach.call(tones.children, function (el) { el.classList.remove('on'); el.setAttribute('aria-checked', 'false'); });
          b.classList.add('on'); b.setAttribute('aria-checked', 'true');
          refresh();
        } }, PF.icon(RP.ICONS[tone], 17), h('span', { text: t('rp_tone_' + tone) }));
        tones.appendChild(b);
      });

      var REFS = ['customer', 'contract', 'policy', 'phone', 'meter'];
      var refInputs = REFS.map(function (k) {
        return h('label', { class: 'pf-set' }, h('small', { text: t('cx_ref_' + k) }), input(x.refs[k], function (v) { if (v) { x.refs[k] = v; } else { delete x.refs[k]; } }));
      });
      var langSel = h('select', { class: 'pf-input' }, ['de', 'it', 'en'].map(function (l) { return h('option', { value: l, selected: l === x.lang, text: { de: 'Deutsch', it: 'Italiano', en: 'English' }[l] }); }));
      langSel.addEventListener('change', function () { x.lang = langSel.value; refresh(); });
      var bodyEl = h('textarea', { class: 'pf-input pf-area', rows: 6, 'aria-label': t('rp_body') });
      bodyEl.value = RP.joinBody((d.letter || {}).paragraphs || []);
      bodyEl.addEventListener('input', function () { bodyDirty = true; refresh(); });

      var send = h('button', { type: 'button', class: 'pf-btn pf-btn-primary' }, PF.icon('download', 16), t('rp_create'));
      send.addEventListener('click', function () {
        send.disabled = true; send.classList.add('busy');
        PF.api('POST', '/api/reply', payload()).then(function (r) {
          box.innerHTML = '';
          var url = root.OC && root.OC.linkToRemote ? root.OC.linkToRemote('dav') + '/files/' + encodeURIComponent((root.OC.getCurrentUser && root.OC.getCurrentUser().uid) || '') + r.file.path.split('/').map(encodeURIComponent).join('/') : null;
          box.appendChild(h('div', { class: 'pf-cx-done' },
            h('div', { class: 'pf-cx-env', 'aria-hidden': 'true' }, h('i'), h('b')),
            h('h2', { text: t('rp_done') }), h('p', { class: 'pf-sub', text: t('cx_done_text', { path: r.file.path }) }),
            h('p', { class: 'pf-muted', text: t('rp_note') }),
            h('div', { class: 'pf-modal-actions' },
              h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { if (navigator.clipboard && r.letter) { navigator.clipboard.writeText(r.letter.text).then(function () { PF.toast(t('cx_copied')); }); } } }, PF.icon('file', 15), t('cx_copy')),
              url ? h('a', { class: 'pf-btn', href: url, download: r.file.name }, PF.icon('download', 15), t('download')) : null,
              h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { close(); if (onDone) { onDone(r); } } }, PF.icon('check', 15), t('done')))));
          PF.confetti(null, null, 40);
        }).catch(function (e) { send.disabled = false; send.classList.remove('busy'); PF.toast(t('err') + (e && e.message ? ' (' + e.message + ')' : ''), null, null, 'err'); });
      });

      box.appendChild(h('div', { class: 'pf-cx-head' },
        h('span', { class: 'pf-avatar big', style: { background: 'hsl(' + PF.hue(d.doc.correspondent || '') + ' 70% 48%)' }, text: PF.initials(d.doc.correspondent || '') }),
        h('div', null, h('h2', { text: t('rp_title') }), h('p', { class: 'pf-sub', text: d.doc.correspondent || '' })),
        h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close'), onclick: close }, PF.icon('close', 20))));
      box.appendChild(tones);
      box.appendChild(h('div', { class: 'pf-cx-body' },
        h('div', { class: 'pf-cx-form' },
          h('fieldset', null, h('legend', { text: t('cx_from') }), input(x.sender.name, function (v) { x.sender.name = v; }, { 'aria-label': t('cx_from') }), area(x.sender.lines, function (l) { x.sender.lines = l; }, t('cx_from')),
            h('label', { class: 'pf-set' }, h('small', { text: t('cx_place') }), input(x.place, function (v) { x.place = v; }))),
          h('fieldset', null, h('legend', { text: t('cx_to') }), input(x.recipient.name, function (v) { x.recipient.name = v; }, { 'aria-label': t('cx_to') }), area(x.recipient.lines, function (l) { x.recipient.lines = l; }, t('cx_to'))),
          h('fieldset', { class: 'pf-cx-refs' }, h('legend', { text: t('cx_refs') }), refInputs),
          h('fieldset', null, h('legend', { text: t('rp_subject') }), input(x.subject, function (v) { x.subject = v; }, { 'aria-label': t('rp_subject') })),
          h('fieldset', null, h('legend', { text: t('rp_body') }), bodyEl),
          h('fieldset', null, h('legend', { text: t('cx_lang') }), langSel)),
        preview));
      box.appendChild(h('div', { class: 'pf-modal-actions' }, h('span', { class: 'pf-muted pf-rp-note', text: t('rp_note') }), send));
      draw(d.letter);
    }).catch(function (e) {
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'pf-cx-error' }, h('p', { text: t('err') }), h('button', { type: 'button', class: 'pf-btn', onclick: close }, PF.icon('close', 15), t('close'))));
      if (window.console) { console.warn(e); }
    });
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = RP; }
})(typeof window !== 'undefined' ? window : globalThis);
