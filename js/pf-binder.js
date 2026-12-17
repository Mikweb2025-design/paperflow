/* Paperflow - Emergency binder (Insights > Binder, "Notfallmappe"): how ready your paperwork is for the people who would have to act for you,
 * and one PDF with insurances, contracts, accounts, deadlines and your own notes. Computed from the archive on the server (lib/Domain/Binder.php);
 * nothing is filed or changed by itself, you press the button. No passwords are ever asked for or stored.
 * Browser: PF.views.binder. Node: require() gives the strings and the pure helpers (tests/frontend/binder.test.js). */
(function (root) {
  'use strict';
  var BD = {};

  BD.STRINGS = {
    en: {
      sub_binder: 'Binder', nvd_binder: 'Everything your family would need, in one PDF',
      bd_title: 'Emergency binder', bd_sub: 'If something happened to you, who would know where the insurances, accounts and contracts are? Paperflow reads it from your archive.',
      bd_ready: 'ready', bd_tier_start: 'Just getting started', bd_tier_base: 'A good base', bd_tier_good: 'Well prepared', bd_tier_ready: 'Family-ready',
      bd_core_line: '{c} of {n} core essentials on file', bd_monthly_line: 'About {v} leave your account every month in regular payments', bd_docs_line: 'Worked out from {n} documents',
      bd_make: 'Create the PDF binder', bd_made: 'Last created {d}', bd_note_pw: 'The PDF contains account numbers but never a password. Keep it somewhere safe.',
      bd_ess: 'The essentials', bd_ess_sub: 'Found in your archive. Gaps are shown as they are, nothing is guessed.', bd_opt: 'If it applies to you',
      bd_found: 'On file', bd_check: 'Old, please check', bd_missing: 'Not found', bd_last: 'last {d}', bd_more: '+{n} more', bd_iban_n: '{n} own IBAN saved',
      bd_add_hint: 'Scan or upload it to the Inbox', bd_add_go: 'Open the Inbox',
      bd_e_health: 'Health insurance', bd_e_liability: 'Personal liability', bd_e_home: 'Home: lease or purchase', bd_e_bank: 'Bank account', bd_e_energy: 'Electricity, gas, water', bd_e_tax: 'Tax notice',
      bd_e_legal: 'Power of attorney, living will, will', bd_e_household: 'Household contents', bd_e_life: 'Life insurance', bd_e_disability: 'Disability insurance', bd_e_pension: 'Pension',
      bd_e_car: 'Car', bd_e_telecom: 'Phone and internet', bd_e_employer: 'Employer',
      bd_notes: 'People and places', bd_notes_sub: 'The things no document says. Typed by you, stored in your Nextcloud, printed in the PDF.', bd_save: 'Save', bd_saved: 'Notes saved', bd_save_error: 'The notes could not be saved',
      bd_n_owner: 'Your name', bd_n_trusted: 'Person to call first', bd_n_trustedPhone: 'Their phone', bd_n_doctor: 'Doctor', bd_n_lawyer: 'Lawyer, notary or tax advisor', bd_n_originals: 'Where the paper originals are',
      bd_n_vault: 'Where passwords and keys are kept (no passwords here!)', bd_n_wishes: 'Wishes and notes',
      bd_ins: 'Insurances', bd_rec: 'Contracts and regular payments', bd_acc: 'Bank accounts', bd_dl: 'Open deadlines', bd_none: 'Nothing found yet', bd_month: '/ month', bd_cancel_by: 'cancel by {d}', bd_overdue: 'overdue',
      bd_ref: 'No. {r}', bd_open_doc: 'Open the document', bd_empty: 'Your archive is still empty', bd_empty_text: 'The binder grows with your archive. Drop a few insurance letters, a bank statement and a utility bill into the Inbox to start.'
    },
    de: {
      sub_binder: 'Notfallmappe', nvd_binder: 'Alles, was deine Familie braucht, in einer PDF',
      bd_title: 'Notfallmappe', bd_sub: 'Wenn dir etwas passiert: Wer weiß, wo Versicherungen, Konten und Verträge sind? Paperflow liest es aus deinem Archiv.',
      bd_ready: 'bereit', bd_tier_start: 'Am Anfang', bd_tier_base: 'Gute Basis', bd_tier_good: 'Gut vorbereitet', bd_tier_ready: 'Familientauglich',
      bd_core_line: '{c} von {n} wichtigen Unterlagen vorhanden', bd_monthly_line: 'Etwa {v} gehen jeden Monat per laufender Zahlung von deinem Konto', bd_docs_line: 'Ermittelt aus {n} Dokumenten',
      bd_make: 'PDF-Mappe erstellen', bd_made: 'Zuletzt erstellt am {d}', bd_note_pw: 'Die PDF enthält Kontonummern, aber nie ein Passwort. Bewahre sie sicher auf.',
      bd_ess: 'Das Wichtigste', bd_ess_sub: 'Aus deinem Archiv gefunden. Lücken werden so gezeigt, wie sie sind, nichts wird geraten.', bd_opt: 'Falls zutreffend',
      bd_found: 'Vorhanden', bd_check: 'Alt, bitte prüfen', bd_missing: 'Nicht gefunden', bd_last: 'zuletzt {d}', bd_more: '+{n} weitere', bd_iban_n: '{n} eigene IBAN gespeichert',
      bd_add_hint: 'Scannen oder in den Posteingang hochladen', bd_add_go: 'Posteingang öffnen',
      bd_e_health: 'Krankenversicherung', bd_e_liability: 'Privathaftpflicht', bd_e_home: 'Wohnen: Miet- oder Kaufvertrag', bd_e_bank: 'Bankkonto', bd_e_energy: 'Strom, Gas, Wasser', bd_e_tax: 'Steuerbescheid',
      bd_e_legal: 'Vollmacht, Patientenverfügung, Testament', bd_e_household: 'Hausrat', bd_e_life: 'Lebensversicherung', bd_e_disability: 'Berufsunfähigkeit', bd_e_pension: 'Rente',
      bd_e_car: 'Auto', bd_e_telecom: 'Telefon und Internet', bd_e_employer: 'Arbeitgeber',
      bd_notes: 'Menschen und Orte', bd_notes_sub: 'Was in keinem Dokument steht. Von dir eingetragen, in deiner Nextcloud gespeichert, in der PDF gedruckt.', bd_save: 'Speichern', bd_saved: 'Notizen gespeichert', bd_save_error: 'Die Notizen konnten nicht gespeichert werden',
      bd_n_owner: 'Dein Name', bd_n_trusted: 'Zuerst anrufen', bd_n_trustedPhone: 'Telefon dieser Person', bd_n_doctor: 'Hausarzt', bd_n_lawyer: 'Anwalt, Notar oder Steuerberater', bd_n_originals: 'Wo die Originale liegen',
      bd_n_vault: 'Wo Passwörter und Schlüssel liegen (keine Passwörter hier!)', bd_n_wishes: 'Wünsche und Hinweise',
      bd_ins: 'Versicherungen', bd_rec: 'Verträge und laufende Zahlungen', bd_acc: 'Bankkonten', bd_dl: 'Offene Fristen', bd_none: 'Noch nichts gefunden', bd_month: '/ Monat', bd_cancel_by: 'kündbar bis {d}', bd_overdue: 'überfällig',
      bd_ref: 'Nr. {r}', bd_open_doc: 'Dokument öffnen', bd_empty: 'Dein Archiv ist noch leer', bd_empty_text: 'Die Mappe wächst mit deinem Archiv. Leg ein paar Versicherungsbriefe, einen Kontoauszug und eine Stromrechnung in den Posteingang.'
    },
    it: {
      sub_binder: 'Emergenza', nvd_binder: 'Tutto ciò che serve alla tua famiglia, in un solo PDF',
      bd_title: 'Cartella d’emergenza', bd_sub: 'Se ti succedesse qualcosa, chi saprebbe dove sono assicurazioni, conti e contratti? Paperflow lo ricava dal tuo archivio.',
      bd_ready: 'pronta', bd_tier_start: 'Si parte', bd_tier_base: 'Buona base', bd_tier_good: 'Ben preparata', bd_tier_ready: 'Pronta per la famiglia',
      bd_core_line: '{c} su {n} documenti essenziali presenti', bd_monthly_line: 'Circa {v} escono ogni mese dal tuo conto in pagamenti ricorrenti', bd_docs_line: 'Calcolata su {n} documenti',
      bd_make: 'Crea il PDF della cartella', bd_made: 'Ultima creazione {d}', bd_note_pw: 'Il PDF contiene numeri di conto ma mai una password. Conservalo in un posto sicuro.',
      bd_ess: 'L’essenziale', bd_ess_sub: 'Trovato nel tuo archivio. Le lacune sono mostrate come sono, nulla è inventato.', bd_opt: 'Se ti riguarda',
      bd_found: 'Presente', bd_check: 'Vecchio, controlla', bd_missing: 'Non trovato', bd_last: 'ultimo {d}', bd_more: '+{n} altri', bd_iban_n: '{n} IBAN proprio salvato',
      bd_add_hint: 'Scansionalo o caricalo nella posta in arrivo', bd_add_go: 'Apri la posta in arrivo',
      bd_e_health: 'Assicurazione sanitaria', bd_e_liability: 'Responsabilità civile', bd_e_home: 'Casa: affitto o acquisto', bd_e_bank: 'Conto bancario', bd_e_energy: 'Luce, gas, acqua', bd_e_tax: 'Avviso fiscale',
      bd_e_legal: 'Procura, DAT, testamento', bd_e_household: 'Assicurazione casa', bd_e_life: 'Assicurazione vita', bd_e_disability: 'Invalidità', bd_e_pension: 'Pensione',
      bd_e_car: 'Auto', bd_e_telecom: 'Telefono e internet', bd_e_employer: 'Datore di lavoro',
      bd_notes: 'Persone e luoghi', bd_notes_sub: 'Ciò che nessun documento dice. Scritto da te, salvato nella tua Nextcloud, stampato nel PDF.', bd_save: 'Salva', bd_saved: 'Note salvate', bd_save_error: 'Impossibile salvare le note',
      bd_n_owner: 'Il tuo nome', bd_n_trusted: 'Chi chiamare per primo', bd_n_trustedPhone: 'Telefono', bd_n_doctor: 'Medico', bd_n_lawyer: 'Avvocato, notaio o commercialista', bd_n_originals: 'Dove sono gli originali cartacei',
      bd_n_vault: 'Dove sono password e chiavi (qui nessuna password!)', bd_n_wishes: 'Desideri e note',
      bd_ins: 'Assicurazioni', bd_rec: 'Contratti e pagamenti ricorrenti', bd_acc: 'Conti bancari', bd_dl: 'Scadenze aperte', bd_none: 'Ancora nulla', bd_month: '/ mese', bd_cancel_by: 'disdetta entro {d}', bd_overdue: 'scaduto',
      bd_ref: 'N. {r}', bd_open_doc: 'Apri il documento', bd_empty: 'Il tuo archivio è ancora vuoto', bd_empty_text: 'La cartella cresce con l’archivio. Metti nella posta in arrivo qualche lettera di assicurazione, un estratto conto e una bolletta.'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  BD.ICONS = { health: 'heart', liability: 'shield', home: 'home', bank: 'bank', energy: 'receipt', tax: 'briefcase', legal: 'file', household: 'home', life: 'heart', disability: 'shield', pension: 'wallet', car: 'car', telecom: 'mail', employer: 'briefcase' };
  BD.NOTE_KEYS = ['owner', 'trusted', 'trustedPhone', 'doctor', 'lawyer', 'originals', 'vault', 'wishes'];
  BD.tier = function (score) { return score >= 90 ? 'ready' : (score >= 65 ? 'good' : (score >= 35 ? 'base' : 'start')); };
  BD.clampScore = function (s) { s = Math.round(+s || 0); return s < 0 ? 0 : (s > 100 ? 100 : s); };
  /* circle stroke values for a progress ring of radius r */
  BD.ring = function (score, r) { var c = 2 * Math.PI * r; return { circ: c, off: c * (1 - BD.clampScore(score) / 100) }; };
  BD.ease = function (p) { p = p < 0 ? 0 : (p > 1 ? 1 : p); return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); };
  BD.split = function (essentials) {
    var core = [], opt = [];
    (essentials || []).forEach(function (e) { (e.core ? core : opt).push(e); });
    return { core: core, optional: opt };
  };
  /* the gaps first: missing, then old, then found, each in the server's order */
  BD.sortByNeed = function (list) {
    var rank = { missing: 0, check: 1, found: 2 };
    return (list || []).map(function (e, i) { return { e: e, i: i }; }).sort(function (a, b) { return (rank[a.e.status] - rank[b.e.status]) || (a.i - b.i); }).map(function (x) { return x.e; });
  };
  BD.noteValues = function (form) { var out = {}; BD.NOTE_KEYS.forEach(function (k) { out[k] = String((form && form[k]) || '').trim(); }); return out; };
  BD.pdfUrl = function (base, lang) { return base + '/api/binder/pdf?lang=' + encodeURIComponent(lang || 'en'); };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(BD.STRINGS).forEach(function (l) { Object.assign(S[l], BD.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the view */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = BD; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var api = function (m, p, b) { return PF.api(m, '/api/binder' + p, b); };
  var reduced = function () { return !!(PF.reduced && PF.reduced()); };

  PF.views.binder = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-bd' });
    host.appendChild(box);
    box.appendChild(c.section(t('bd_title'), t('bd_sub')));
    var body = h('div', { class: 'pf-bd-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    api('GET', '').then(function (d) { draw(body, c, d); }).catch(c.fail);
  };

  function ringSvg(score) {
    var NS = 'http://www.w3.org/2000/svg', r = 54, g = BD.ring(score, r);
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 132 132'); svg.setAttribute('class', 'pf-bd-ringsvg'); svg.setAttribute('aria-hidden', 'true');
    var mk = function (cls) { var e = document.createElementNS(NS, 'circle'); e.setAttribute('cx', '66'); e.setAttribute('cy', '66'); e.setAttribute('r', String(r)); e.setAttribute('class', cls); svg.appendChild(e); return e; };
    mk('pf-bd-track');
    var arc = mk('pf-bd-arc');
    arc.setAttribute('stroke-dasharray', String(g.circ));
    arc.setAttribute('stroke-dashoffset', String(g.circ));
    var go = function () { arc.setAttribute('stroke-dashoffset', String(g.off)); };
    if (reduced()) { go(); } else { requestAnimationFrame(function () { requestAnimationFrame(go); }); }
    return svg;
  }

  function countUp(el, to) {
    if (reduced() || to <= 0) { el.textContent = String(to); return; }
    var t0 = null, dur = 1100;
    (function step(ts) {
      if (t0 === null) { t0 = ts; }
      var p = (ts - t0) / dur;
      el.textContent = String(Math.round(to * BD.ease(p)));
      if (p < 1 && el.isConnected) { requestAnimationFrame(step); } else { el.textContent = String(to); }
    })(performance.now());
  }

  function draw(body, c, d) {
    body.innerHTML = '';
    var score = BD.clampScore(d.score), tier = BD.tier(score), cur = d.currency || 'EUR';

    /* ---- hero: the ring, the numbers, the button */
    var num = h('b', { class: 'pf-bd-num', text: reduced() ? String(score) : '0' });
    var hero = h('section', { class: 'pf-card pf-bd-hero t-' + tier },
      h('div', { class: 'pf-bd-ring', role: 'img', 'aria-label': score + '% ' + t('bd_ready') }, ringSvg(score), h('div', { class: 'pf-bd-ringtxt' }, h('span', null, num, h('i', { text: '%' })), h('small', { text: t('bd_ready') }))),
      h('div', { class: 'pf-bd-herotxt' },
        h('h3', { text: t('bd_tier_' + tier) }),
        h('p', { class: 'pf-muted', text: t('bd_core_line', { c: d.coreFound, n: d.coreTotal }) }),
        d.monthlyCents > 0 ? h('p', { class: 'pf-muted', text: t('bd_monthly_line', { v: PF.money(d.monthlyCents, cur) }) }) : null,
        h('p', { class: 'pf-muted pf-bd-small', text: t('bd_docs_line', { n: d.docCount }) }),
        h('div', { class: 'pf-bd-actions' },
          h('a', { class: 'pf-btn pf-btn-hero pf-bd-make', href: BD.pdfUrl(PF.url(''), PF.lang), download: '', onclick: function () { setTimeout(function () { var m = host2(); if (m) { m.textContent = t('bd_made', { d: PF.date(d.today, 'long') }); } }, 400); } }, PF.icon('download', 18), h('span', { text: t('bd_make') })),
          h('span', { class: 'pf-muted pf-bd-made', id: 'pf-bd-made', text: d.lastPdf ? t('bd_made', { d: PF.date(d.lastPdf, 'long') }) : '' })),
        h('p', { class: 'pf-muted pf-bd-small', text: t('bd_note_pw') })));
    function host2() { return document.getElementById('pf-bd-made'); }
    body.appendChild(hero);
    countUp(num, score);

    if (!d.docCount) {
      body.appendChild(h('div', { class: 'pf-empty slim' }, c.emptyArt('hello'), h('h3', { text: t('bd_empty') }), h('p', { class: 'pf-sub', text: t('bd_empty_text') }), h('a', { class: 'pf-btn', href: '#inbox' }, PF.icon('inbox', 16), t('bd_add_go'))));
    }

    /* ---- the essentials */
    var sp = BD.split(d.essentials);
    body.appendChild(h('div', { class: 'pf-bd-head' }, h('h3', { text: t('bd_ess') }), h('p', { class: 'pf-muted', text: t('bd_ess_sub') })));
    body.appendChild(grid(BD.sortByNeed(sp.core), 0));
    body.appendChild(h('div', { class: 'pf-bd-head' }, h('h3', { text: t('bd_opt') })));
    body.appendChild(grid(BD.sortByNeed(sp.optional), sp.core.length));

    function grid(list, base) {
      return h('ul', { class: 'pf-bd-grid' }, list.map(function (e, idx) {
        var st = e.status, label = t('bd_e_' + e.key);
        var chip = h('span', { class: 'pf-bd-chip ' + st }, st === 'found' ? PF.icon('check', 13) : (st === 'check' ? PF.icon('alert', 13) : null), t('bd_' + st));
        var docs = (e.docs || []).slice(0, 2).map(function (x) {
          return h('a', { class: 'pf-bd-doc', href: '#doc/' + x.id, title: t('bd_open_doc') }, h('span', { text: x.name }), x.date ? h('small', { class: 'pf-muted', text: PF.date(x.date, 'short') }) : null);
        });
        var extra = e.count > 2 ? h('small', { class: 'pf-muted', text: t('bd_more', { n: e.count - 2 }) }) : null;
        var own = e.key === 'bank' && e.ownIbans ? h('small', { class: 'pf-muted', text: t('bd_iban_n', { n: e.ownIbans }) }) : null;
        return h('li', { class: 'pf-bd-card ' + st, style: { '--i': Math.min(base + idx, 14) } },
          h('div', { class: 'pf-bd-ico', 'aria-hidden': 'true' }, PF.icon(BD.ICONS[e.key] || 'file', 20)),
          h('div', { class: 'pf-bd-ctx' }, h('b', { text: label }), chip,
            st === 'missing' ? h('a', { class: 'pf-bd-add', href: '#inbox' }, t('bd_add_hint')) : h('div', { class: 'pf-bd-docs' }, docs, extra, own)));
      }));
    }

    /* ---- the notes you type yourself */
    var vals = d.notes || {}, fields = {};
    var form = h('div', { class: 'pf-bd-form' });
    BD.NOTE_KEYS.forEach(function (k) {
      var long = k === 'wishes' || k === 'vault' || k === 'originals';
      var el = h(long ? 'textarea' : 'input', { class: 'pf-input', rows: k === 'wishes' ? 4 : 2, value: vals[k] || '', type: long ? null : 'text', autocomplete: 'off', maxlength: k === 'wishes' ? 1500 : 300, 'aria-label': t('bd_n_' + k), placeholder: t('bd_n_' + k) });
      if (long) { el.value = vals[k] || ''; }
      fields[k] = el;
      form.appendChild(h('label', { class: 'pf-bd-field' + (long ? ' wide' : '') }, h('span', { class: 'pf-muted', text: t('bd_n_' + k) }), el));
    });
    var save = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
      save.disabled = true;
      var out = {}; BD.NOTE_KEYS.forEach(function (k) { out[k] = fields[k].value; });
      api('POST', '/notes', BD.noteValues(out)).then(function () { save.disabled = false; PF.toast(t('bd_saved')); }).catch(function () { save.disabled = false; PF.toast(t('bd_save_error'), null, null, 'error'); });
    } }, PF.icon('check', 16), t('bd_save'));
    body.appendChild(h('section', { class: 'pf-card pf-bd-notes' }, h('h3', { text: t('bd_notes') }), h('p', { class: 'pf-muted', text: t('bd_notes_sub') }), form, h('div', null, save)));

    /* ---- what the PDF will list */
    function list(title, rows, draw) {
      var det = h('details', { class: 'pf-card pf-bd-list' }, h('summary', null, h('b', { text: title }), h('span', { class: 'pf-bd-count', text: String(rows.length) })));
      det.appendChild(rows.length ? h('ul', null, rows.map(draw)) : h('p', { class: 'pf-muted', text: t('bd_none') }));
      body.appendChild(det);
    }
    list(t('bd_ins'), d.insurances || [], function (i) {
      return h('li', null, h('span', null, h('b', { text: i.name }), i.kinds && i.kinds.length ? h('small', { class: 'pf-muted', text: ' · ' + i.kinds.map(function (k) { return t('bd_e_' + k); }).join(', ') }) : null,
        i.ref ? h('small', { class: 'pf-muted', text: ' · ' + t('bd_ref', { r: i.ref }) }) : null), i.amount != null ? h('b', { class: 'pf-bd-amt', text: PF.money(i.amount, i.currency || cur) }) : null,
        i.docIds && i.docIds[0] ? h('a', { class: 'pf-bd-open', href: '#doc/' + i.docIds[0], 'aria-label': t('bd_open_doc') }, PF.icon('open', 14)) : null);
    });
    list(t('bd_rec'), d.recurring || [], function (r) {
      return h('li', null, h('span', null, h('b', { text: r.name }), r.cancelBy ? h('small', { class: 'pf-muted', text: ' · ' + t('bd_cancel_by', { d: PF.date(r.cancelBy, 'short') }) }) : null),
        h('b', { class: 'pf-bd-amt', text: PF.money(r.monthly, r.currency || cur) + ' ' + t('bd_month') }),
        r.docId ? h('a', { class: 'pf-bd-open', href: '#doc/' + r.docId, 'aria-label': t('bd_open_doc') }, PF.icon('open', 14)) : null);
    });
    list(t('bd_acc'), d.accounts || [], function (a) {
      return h('li', null, h('span', null, h('b', { class: 'pf-bd-iban', text: a.iban }), a.bank ? h('small', { class: 'pf-muted', text: ' · ' + a.bank }) : null), null,
        a.docId ? h('a', { class: 'pf-bd-open', href: '#doc/' + a.docId, 'aria-label': t('bd_open_doc') }, PF.icon('open', 14)) : null);
    });
    list(t('bd_dl'), d.deadlines || [], function (x) {
      return h('li', { class: x.overdue ? 'late' : '' }, h('span', null, h('b', { text: x.name }), h('small', { class: x.overdue ? 'pf-bd-late' : 'pf-muted', text: ' · ' + PF.date(x.due, 'short') + (x.overdue ? ' · ' + t('bd_overdue') : '') })),
        x.amount != null ? h('b', { class: 'pf-bd-amt', text: PF.money(x.amount, x.currency || cur) }) : null, h('a', { class: 'pf-bd-open', href: '#doc/' + x.id, 'aria-label': t('bd_open_doc') }, PF.icon('open', 14)));
    });
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = BD; }
})(typeof window !== 'undefined' ? window : globalThis);
