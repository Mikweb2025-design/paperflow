/* Paperflow - Red thread (Insights > Red thread, block in the document view): the correspondence behind a claim, file, invoice or contract
 * number woven into one thread, what they sent on the left, what you did on the right, and whose turn it is. Data from /api/threads.
 * Browser: PF.views.thread, PF.threadBlock. Node: require() gives the strings and the pure helpers (tests/frontend/thread.test.js). */
(function (root) {
  'use strict';
  var TH = {};

  TH.STRINGS = {
    en: {
      sub_thread: 'Red thread', nvd_thread: 'Follow a claim, invoice or contract number through all letters and see whose turn it is',
      th_title: 'Red thread', th_sub: 'Every number that runs through more than one letter, as one story: what they wrote, what you did, and whose turn it is.',
      th_search: 'Type a number from a letter, a bill or a phone call', th_find: 'Follow', th_clear: 'All threads',
      th_st_you: 'Your turn', th_st_them: 'Waiting for them', th_st_done: 'Paid', th_st_quiet: 'Nothing open',
      th_kind_claim: 'Claim number', th_kind_case: 'File number', th_kind_invoice: 'Invoice number', th_kind_order: 'Order number', th_kind_policy: 'Policy number', th_kind_contract: 'Contract number', th_kind_meter: 'Meter number', th_kind_customer: 'Customer number', th_kind_search: 'Number you typed',
      th_role_bill: 'Bill', th_role_reminder: 'Reminder', th_role_credit: 'Credit note', th_role_confirm: 'Confirmation', th_role_yours: 'Your letter', th_role_payment: 'Bank statement', th_role_letter: 'Letter', th_role_answered: 'You answered',
      th_them: 'What arrived', th_you: 'Your side', th_letters: '{n} letters', th_letter1: '1 letter', th_span: '{a} to {b}', th_more_senders: '{name} and {n} more', th_also: 'also {kind} {value}', th_unknown_sender: 'Unknown sender',
      th_pay_title: 'Your turn: pay {amount}', th_pay_sub: 'Due {date} ({rel}). The bill is not marked as paid.',
      th_answer_title: 'Your turn: they are waiting for your answer', th_answer_sub: 'Asked to answer by {date} ({rel}).',
      th_them_title: 'Waiting for them', th_them_sub: 'Your last step was {n} days ago ({date}). Nothing newer has arrived.', th_them_today: 'Your last step was today. Nothing newer has arrived.',
      th_done_title: 'All paid', th_done_sub: 'Every bill on this thread is marked as paid.',
      th_quiet_title: 'Nothing open', th_quiet_sub: 'No unpaid bill and no written request with a date was found on this thread.',
      th_show: 'Open the letter', th_answered: 'I have answered this', th_unanswer: 'Take back', th_answered_on: 'Marked as answered on {date}', th_paid: 'paid', th_open_amount: 'not marked as paid', th_shared: 'shared',
      th_later: '{n} days later', th_later_m: '{n} months later', th_earlier: 'Show {n} earlier letters', th_copy: 'Copy for a phone call', th_copied: 'Summary copied',
      th_list: 'Your threads', th_more_threads: 'The {n} most urgent of {total} are shown. Type a number to find any other.', th_partial: 'Only the newest 3000 documents were read.',
      th_empty_title: 'No thread yet', th_empty: 'A thread appears as soon as two letters carry the same number, for example a claim number in the insurer\'s letter and in the garage\'s bill.',
      th_none_title: 'This number is not in your documents', th_none: 'Check the digits, or try only a part of the number.', th_short: 'Type at least four characters of the number.',
      th_block: 'Red thread', th_block_open: 'Follow the thread',
      th_foot: 'Only numbers printed in your documents. "Your turn" comes only from an unpaid due date or a written request with a date.'
    },
    de: {
      sub_thread: 'Roter Faden', nvd_thread: 'Schaden-, Rechnungs- oder Vertragsnummer durch alle Briefe verfolgen und sehen, wer am Zug ist',
      th_title: 'Roter Faden', th_sub: 'Jede Nummer, die durch mehr als einen Brief läuft, als eine Geschichte: was sie geschrieben haben, was du getan hast und wer am Zug ist.',
      th_search: 'Nummer aus einem Brief, einer Rechnung oder einem Telefonat eingeben', th_find: 'Verfolgen', th_clear: 'Alle Fäden',
      th_st_you: 'Du bist am Zug', th_st_them: 'Warten auf sie', th_st_done: 'Bezahlt', th_st_quiet: 'Nichts offen',
      th_kind_claim: 'Schadennummer', th_kind_case: 'Aktenzeichen', th_kind_invoice: 'Rechnungsnummer', th_kind_order: 'Bestellnummer', th_kind_policy: 'Policennummer', th_kind_contract: 'Vertragsnummer', th_kind_meter: 'Zählernummer', th_kind_customer: 'Kundennummer', th_kind_search: 'Eingegebene Nummer',
      th_role_bill: 'Rechnung', th_role_reminder: 'Mahnung', th_role_credit: 'Gutschrift', th_role_confirm: 'Bestätigung', th_role_yours: 'Dein Schreiben', th_role_payment: 'Kontoauszug', th_role_letter: 'Brief', th_role_answered: 'Du hast geantwortet',
      th_them: 'Was ankam', th_you: 'Deine Seite', th_letters: '{n} Briefe', th_letter1: '1 Brief', th_span: '{a} bis {b}', th_more_senders: '{name} und {n} weitere', th_also: 'auch {kind} {value}', th_unknown_sender: 'Unbekannter Absender',
      th_pay_title: 'Du bist am Zug: {amount} zahlen', th_pay_sub: 'Fällig am {date} ({rel}). Die Rechnung ist nicht als bezahlt markiert.',
      th_answer_title: 'Du bist am Zug: sie warten auf deine Antwort', th_answer_sub: 'Antwort erbeten bis {date} ({rel}).',
      th_them_title: 'Warten auf sie', th_them_sub: 'Dein letzter Schritt war vor {n} Tagen ({date}). Seitdem ist nichts Neues angekommen.', th_them_today: 'Dein letzter Schritt war heute. Seitdem ist nichts Neues angekommen.',
      th_done_title: 'Alles bezahlt', th_done_sub: 'Jede Rechnung an diesem Faden ist als bezahlt markiert.',
      th_quiet_title: 'Nichts offen', th_quiet_sub: 'An diesem Faden wurde keine offene Rechnung und keine schriftliche Bitte mit Datum gefunden.',
      th_show: 'Brief öffnen', th_answered: 'Darauf habe ich geantwortet', th_unanswer: 'Zurücknehmen', th_answered_on: 'Am {date} als beantwortet markiert', th_paid: 'bezahlt', th_open_amount: 'nicht als bezahlt markiert', th_shared: 'geteilt',
      th_later: '{n} Tage später', th_later_m: '{n} Monate später', th_earlier: '{n} frühere Briefe zeigen', th_copy: 'Für ein Telefonat kopieren', th_copied: 'Zusammenfassung kopiert',
      th_list: 'Deine Fäden', th_more_threads: 'Die {n} dringendsten von {total} werden gezeigt. Gib eine Nummer ein, um jeden anderen zu finden.', th_partial: 'Nur die neuesten 3000 Dokumente wurden gelesen.',
      th_empty_title: 'Noch kein Faden', th_empty: 'Ein Faden entsteht, sobald zwei Briefe dieselbe Nummer tragen, zum Beispiel die Schadennummer im Brief der Versicherung und auf der Rechnung der Werkstatt.',
      th_none_title: 'Diese Nummer steht in keinem deiner Dokumente', th_none: 'Prüfe die Ziffern oder gib nur einen Teil der Nummer ein.', th_short: 'Gib mindestens vier Zeichen der Nummer ein.',
      th_block: 'Roter Faden', th_block_open: 'Faden verfolgen',
      th_foot: 'Nur Nummern, die in deinen Dokumenten stehen. „Du bist am Zug“ entsteht nur aus einem offenen Fälligkeitsdatum oder einer schriftlichen Bitte mit Datum.'
    },
    it: {
      sub_thread: 'Filo rosso', nvd_thread: 'Segui un numero di sinistro, fattura o contratto in tutte le lettere e vedi a chi tocca',
      th_title: 'Filo rosso', th_sub: 'Ogni numero che attraversa più di una lettera, come un\'unica storia: cosa hanno scritto, cosa hai fatto tu e a chi tocca.',
      th_search: 'Scrivi un numero da una lettera, una fattura o una telefonata', th_find: 'Segui', th_clear: 'Tutti i fili',
      th_st_you: 'Tocca a te', th_st_them: 'Si aspetta loro', th_st_done: 'Pagato', th_st_quiet: 'Niente in sospeso',
      th_kind_claim: 'Numero di sinistro', th_kind_case: 'Numero di pratica', th_kind_invoice: 'Numero di fattura', th_kind_order: 'Numero d\'ordine', th_kind_policy: 'Numero di polizza', th_kind_contract: 'Numero di contratto', th_kind_meter: 'Numero del contatore', th_kind_customer: 'Numero cliente', th_kind_search: 'Numero cercato',
      th_role_bill: 'Fattura', th_role_reminder: 'Sollecito', th_role_credit: 'Nota di credito', th_role_confirm: 'Conferma', th_role_yours: 'La tua lettera', th_role_payment: 'Estratto conto', th_role_letter: 'Lettera', th_role_answered: 'Hai risposto',
      th_them: 'Cosa è arrivato', th_you: 'La tua parte', th_letters: '{n} lettere', th_letter1: '1 lettera', th_span: 'da {a} a {b}', th_more_senders: '{name} e altri {n}', th_also: 'anche {kind} {value}', th_unknown_sender: 'Mittente sconosciuto',
      th_pay_title: 'Tocca a te: pagare {amount}', th_pay_sub: 'Scadenza {date} ({rel}). La fattura non risulta pagata.',
      th_answer_title: 'Tocca a te: aspettano la tua risposta', th_answer_sub: 'Risposta richiesta entro il {date} ({rel}).',
      th_them_title: 'Si aspetta loro', th_them_sub: 'Il tuo ultimo passo è di {n} giorni fa ({date}). Non è arrivato altro.', th_them_today: 'Il tuo ultimo passo è di oggi. Non è arrivato altro.',
      th_done_title: 'Tutto pagato', th_done_sub: 'Ogni fattura su questo filo risulta pagata.',
      th_quiet_title: 'Niente in sospeso', th_quiet_sub: 'Su questo filo non ci sono fatture da pagare né richieste scritte con una data.',
      th_show: 'Apri la lettera', th_answered: 'Ho risposto a questa', th_unanswer: 'Annulla', th_answered_on: 'Segnata come risposta il {date}', th_paid: 'pagata', th_open_amount: 'non segnata come pagata', th_shared: 'condivisa',
      th_later: '{n} giorni dopo', th_later_m: '{n} mesi dopo', th_earlier: 'Mostra {n} lettere precedenti', th_copy: 'Copia per una telefonata', th_copied: 'Riassunto copiato',
      th_list: 'I tuoi fili', th_more_threads: 'Sono mostrati i {n} più urgenti su {total}. Scrivi un numero per trovare gli altri.', th_partial: 'Sono stati letti solo i 3000 documenti più recenti.',
      th_empty_title: 'Ancora nessun filo', th_empty: 'Un filo nasce quando due lettere portano lo stesso numero, per esempio il numero di sinistro nella lettera dell\'assicurazione e sulla fattura del carrozziere.',
      th_none_title: 'Questo numero non è nei tuoi documenti', th_none: 'Controlla le cifre o scrivi solo una parte del numero.', th_short: 'Scrivi almeno quattro caratteri del numero.',
      th_block: 'Filo rosso', th_block_open: 'Segui il filo',
      th_foot: 'Solo numeri stampati nei tuoi documenti. «Tocca a te» nasce soltanto da una scadenza non pagata o da una richiesta scritta con una data.'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(TH.STRINGS).forEach(function (l) { Object.assign(S[l], TH.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers */
  function days(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }

  /* the rows of the weave: every letter, plus a "you answered" step where the user said so */
  TH.steps = function (thread) {
    var out = [];
    (thread.knots || []).forEach(function (k, i) {
      out.push({ knot: k, side: k.side, role: k.role, date: k.date, i: i });
      if (k.answered) { out.push({ knot: k, side: 'you', role: 'answered', date: k.answered, i: i }); }
    });
    return out.sort(function (a, b) { return (a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : a.i - b.i || (a.role === 'answered' ? 1 : -1); });
  };

  /* a pause worth naming between two steps: null, {k:'th_later', n} (days) or {k:'th_later_m', n} (months) */
  TH.pause = function (a, b) {
    if (!a || !b) { return null; }
    var d = days(a, b);
    if (d < 45) { return null; }
    return d < 70 ? { k: 'th_later', n: d } : { k: 'th_later_m', n: Math.round(d / 30.4375) };
  };

  /* whose column the ball lies in */
  TH.ball = function (status) { return status === 'you' ? 'you' : (status === 'them' ? 'them' : null); };

  /* a smooth woven path through the knot points [{x,y}] */
  TH.path = function (pts) {
    if (!pts.length) { return ''; }
    var f = function (n) { return Math.round(n * 10) / 10; }, d = 'M' + f(pts[0].x) + ' ' + f(pts[0].y);
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], m = (a.y + b.y) / 2;
      d += ' C' + f(a.x) + ' ' + f(m) + ' ' + f(b.x) + ' ' + f(m) + ' ' + f(b.x) + ' ' + f(b.y);
    }
    return d;
  };

  /* plain text of a thread, to read out on a hotline; t = translator, date/money = formatters */
  TH.summary = function (th, t, date, money) {
    var lines = [t('th_kind_' + th.kind) + ': ' + th.ref, th.sender || t('th_unknown_sender')];
    TH.steps(th).forEach(function (s) {
      var k = s.knot;
      lines.push((s.date ? date(s.date) : '-') + '  ' + t('th_role_' + s.role) + (s.role !== 'answered' && k.correspondent ? ' · ' + k.correspondent : '') + (s.role !== 'answered' && k.amount != null && s.role !== 'payment' ? ' · ' + money(k.amount, k.currency) : ''));
    });
    return lines.join('\n');
  };

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = TH; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var pick = null; /* the thread to open when the page is shown (from the document view) */
  var ST_ICON = { you: 'bolt', them: 'clock', done: 'check', quiet: 'check' };

  function ball(size) {
    var s = PF.svg('svg', { viewBox: '0 0 48 48', width: size || 48, height: size || 48, class: 'pf-th-ball', 'aria-hidden': 'true' });
    s.appendChild(PF.svg('circle', { cx: 24, cy: 24, r: 19, class: 'b' }));
    ['M8 17c10-3 24 3 31 15', 'M6 26c9-5 23-2 29 12', 'M12 10c11 1 25 9 28 22', 'M20 6c10 4 19 12 22 21', 'M9 33c4-11 17-23 29-23', 'M15 40c2-12 12-24 25-28'].forEach(function (d) { s.appendChild(PF.svg('path', { d: d })); });
    return s;
  }
  function chip(status) { return h('span', { class: 'pf-th-chip s-' + status }, PF.icon(ST_ICON[status], 13), t('th_st_' + status)); }
  function who(th) { var n = th.sender || t('th_unknown_sender'); return th.others ? t('th_more_senders', { name: n, n: th.others }) : n; }
  function count(n) { return n === 1 ? t('th_letter1') : t('th_letters', { n: n }); }
  function span(th) { return th.first && th.last && th.first !== th.last ? t('th_span', { a: PF.date(th.first), b: PF.date(th.last) }) : PF.date(th.first); }

  function verdict(th, today) {
    var a = th.action, title, sub;
    if (th.status === 'you' && a.type === 'pay') { title = t('th_pay_title', { amount: PF.money(a.amount, a.currency) }); sub = t('th_pay_sub', { date: PF.date(a.date), rel: PF.relDue(a.date, today) }); }
    else if (th.status === 'you') { title = t('th_answer_title'); sub = t('th_answer_sub', { date: PF.date(a.date), rel: PF.relDue(a.date, today) }); }
    else if (th.status === 'them') { var n = days(th.since, today); title = t('th_them_title'); sub = n > 0 ? t('th_them_sub', { n: n, date: PF.date(th.since) }) : t('th_them_today'); }
    else { title = t('th_' + th.status + '_title'); sub = t('th_' + th.status + '_sub'); }
    return h('div', { class: 'pf-th-verdict s-' + th.status, role: 'status' },
      h('span', { class: 'pf-th-vico', 'aria-hidden': 'true' }, th.status === 'you' || th.status === 'them' ? ball(46) : PF.icon('check', 26)),
      h('div', null, h('h4', { text: title }), h('p', { text: sub }), a && a.sentence ? h('blockquote', { text: a.sentence }) : null),
      a ? h('a', { class: 'pf-btn pf-btn-primary pf-btn-s', href: '#doc/' + a.docId }, PF.icon('file', 14), t('th_show')) : null);
  }

  function card(step, th, mark) {
    var k = step.knot, role = step.role;
    if (role === 'answered') {
      return h('div', { class: 'pf-th-card mine' }, h('div', { class: 'pf-th-meta' }, h('b', { text: t('th_role_answered') }), h('time', { datetime: step.date, text: PF.date(step.date) })),
        h('p', { class: 'pf-th-note', text: t('th_answered_on', { date: PF.date(step.date) }) }), h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { mark(k.docId, false); } }, PF.icon('undo', 13), t('th_unanswer')));
    }
    var money = k.amount != null && role !== 'payment' ? PF.money(k.amount, k.currency) : null;
    var owes = (role === 'bill' || role === 'reminder') && k.due;
    return h('div', { class: 'pf-th-card r-' + role },
      h('div', { class: 'pf-th-meta' }, h('b', { text: t('th_role_' + role) }), h('time', { datetime: k.date || '', text: k.date ? PF.date(k.date) : '–' })),
      h('a', { class: 'pf-th-name', href: '#doc/' + k.docId, title: k.name }, h('span', { text: k.correspondent || k.name })),
      money ? h('div', { class: 'pf-th-money' }, h('strong', { text: money }), owes ? h('span', { class: k.paid ? 'ok' : 'open', text: k.paid ? t('th_paid') : t('th_open_amount') }) : null) : null,
      k.line ? h('p', { class: 'pf-th-line', text: k.line }) : null,
      k.shared ? h('small', { class: 'pf-muted', text: t('th_shared') }) : null,
      k.ask && !k.answered ? h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { mark(k.docId, true); } }, PF.icon('check', 13), t('th_answered')) : null);
  }

  /* the weave: two columns, the thread runs between them and ends in the ball on the side that has to move */
  function weave(th, mark) {
    var box = h('div', { class: 'pf-th-weave' }), svg = PF.svg('svg', { class: 'pf-th-svg', 'aria-hidden': 'true' });
    var glow = PF.svg('path', { class: 'glow' }), line = PF.svg('path', { class: 'line' }), dots = PF.svg('g', {});
    [glow, line, dots].forEach(function (el) { svg.appendChild(el); });
    var steps = TH.steps(th), hidden = Math.max(0, steps.length - 8), list = h('ol', { class: 'pf-th-rows' }), rows = [], drawn = false;
    var prev = null;
    steps.forEach(function (s, i) {
      var p = TH.pause(prev, s.date);
      prev = s.date;
      var row = h('li', { class: 'pf-th-row ' + s.side }, p ? h('span', { class: 'pf-th-pause', text: t(p.k, { n: p.n }) }) : null, h('span', { class: 'pf-th-pt', 'aria-hidden': 'true' }), card(s, th, mark));
      row.hidden = i < hidden;
      rows.push({ el: row, side: s.side, role: s.role });
      list.appendChild(row);
    });
    var side = TH.ball(th.status), end = null;
    if (side) {
      end = h('li', { class: 'pf-th-row end ' + side }, h('div', { class: 'pf-th-endball s-' + th.status }, ball(40), h('b', { text: t('th_st_' + th.status) })));
      list.appendChild(end);
    }
    var more = hidden ? h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-th-more', onclick: function () { rows.forEach(function (r) { r.el.hidden = false; }); more.remove(); place(); } }, PF.icon('plus', 14), t('th_earlier', { n: hidden })) : null;
    box.appendChild(h('div', { class: 'pf-th-heads', 'aria-hidden': 'true' }, h('span', { text: t('th_them') }), h('span', { text: t('th_you') })));
    PF.append(box, [more, h('div', { class: 'pf-th-stage' }, svg, list)]);
    function place() {
      var stage = list.parentNode;
      if (!stage || !stage.offsetWidth) { return; }
      var narrow = stage.offsetWidth < 620, all = rows.filter(function (r) { return !r.el.hidden; }).concat(end ? [{ el: end, side: side, role: 'end' }] : []);
      stage.classList.toggle('narrow', narrow);
      var b = stage.getBoundingClientRect(), k = b.width / stage.offsetWidth || 1, mid = stage.offsetWidth / 2;
      var pts = all.map(function (r) {
        if (r.role === 'end') { /* the thread runs into the ball */
          var bb = r.el.querySelector('.pf-th-ball').getBoundingClientRect();
          return { x: (bb.left - b.left + bb.width / 2) / k, y: (bb.top - b.top + bb.height / 2) / k, role: r.role, side: r.side };
        }
        var pt = r.el.querySelector('.pf-th-pt').getBoundingClientRect();
        var x = narrow ? (r.side === 'you' ? 34 : 14) : mid + (r.side === 'you' ? 22 : -22);
        return { x: x, y: (pt.top - b.top) / k + pt.height / k / 2, role: r.role, side: r.side };
      });
      var hgt = stage.offsetHeight;
      svg.setAttribute('viewBox', '0 0 ' + stage.offsetWidth + ' ' + hgt); svg.setAttribute('width', stage.offsetWidth); svg.setAttribute('height', hgt);
      var d = TH.path(pts);
      glow.setAttribute('d', d); line.setAttribute('d', d);
      while (dots.firstChild) { dots.removeChild(dots.firstChild); }
      pts.forEach(function (p) { if (p.role !== 'end') { dots.appendChild(PF.svg('circle', { cx: p.x, cy: p.y, r: 6.5, class: 'knot ' + p.side })); } });
      if (!drawn && !PF.reduced() && d && line.getTotalLength) {
        drawn = true;
        var len = line.getTotalLength();
        [line, glow].forEach(function (el) { PF.animate(el, [{ strokeDasharray: len, strokeDashoffset: len }, { strokeDasharray: len, strokeDashoffset: 0 }], { duration: 1100, easing: 'cubic-bezier(.3,.6,.3,1)' }); });
      }
    }
    if (root.ResizeObserver) { new ResizeObserver(place).observe(list); } else { setTimeout(place, 60); }
    return box;
  }

  function copy(text) {
    var done = function () { PF.toast(t('th_copied')); };
    try { navigator.clipboard.writeText(text).then(done, function () { PF.toast(text); }); } catch (e) { PF.toast(text); }
  }

  function hero(th, today, mark) {
    var also = (th.also || []).map(function (a) { return t('th_also', { kind: t('th_kind_' + a.kind), value: a.value }); }).join(' · ');
    return h('section', { class: 'pf-card pf-th-hero', 'aria-label': t('th_kind_' + th.kind) + ' ' + th.ref },
      h('header', null, h('div', { class: 'pf-th-id' }, h('small', { text: t('th_kind_' + th.kind) }), h('h3', { text: th.ref }), h('p', { text: [who(th), count(th.count), span(th)].filter(Boolean).join(' · ') }), also ? h('p', { class: 'pf-muted', text: also }) : null),
        h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { copy(TH.summary(th, t, PF.date, PF.money)); } }, PF.icon('phone', 14), t('th_copy'))),
      verdict(th, today),
      weave(th, mark));
  }

  PF.views.thread = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-th' }, c.section(t('th_title'), t('th_sub')));
    var input = h('input', { type: 'search', class: 'pf-input', placeholder: t('th_search'), 'aria-label': t('th_search'), maxlength: '40', autocomplete: 'off' });
    var clear = h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', hidden: true, onclick: function () { input.value = ''; load(''); input.focus(); } }, PF.icon('close', 14), t('th_clear'));
    var body = h('div', { class: 'pf-th-body', 'aria-live': 'polite' }, h('div', { class: 'pf-skel pf-skel-card' }));
    var current = pick, token = 0, query = '';
    pick = null;
    box.appendChild(h('form', { class: 'pf-th-search', role: 'search', onsubmit: function (e) { e.preventDefault(); load(input.value.trim()); } },
      h('span', { class: 'pf-th-lens', 'aria-hidden': 'true' }, PF.icon('search', 17)), input, h('button', { type: 'submit', class: 'pf-btn pf-btn-primary' }, t('th_find')), clear));
    box.appendChild(body);
    host.appendChild(box);
    function mark(id, on) {
      PF.api('POST', '/api/doc/' + id + '/answered', { on: on }).then(function () { return load(query, true); }).catch(c.fail);
    }
    function load(q, quiet) {
      var mine = ++token;
      query = q;
      if (!quiet) { current = q ? null : current; }
      return PF.api('GET', '/api/threads' + (q ? '?q=' + encodeURIComponent(q) : '')).then(function (r) { if (mine === token && box.isConnected) { draw(r); } }).catch(c.fail);
    }
    function draw(r) {
      body.innerHTML = '';
      clear.hidden = !r.query;
      var list = r.threads;
      if (!list.length) {
        var key = r.short ? 'short' : (r.query ? 'none' : 'empty');
        body.appendChild(h('section', { class: 'pf-card pf-empty pf-th-empty' }, h('div', { class: 'pf-th-ghost', 'aria-hidden': 'true' }, ball(64)),
          h('h3', { text: t(key === 'empty' ? 'th_empty_title' : (key === 'none' ? 'th_none_title' : 'th_short')) }), key === 'short' ? null : h('p', { class: 'pf-muted', text: t(key === 'none' ? 'th_none' : 'th_empty') })));
        return;
      }
      var at = 0;
      list.forEach(function (th, i) { if (th.key === current) { at = i; } });
      var stage = h('div', { class: 'pf-th-slot' }), items = [];
      var select = function (i, scroll) {
        current = list[i].key;
        items.forEach(function (el, k) { el.classList.toggle('on', k === i); el.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
        stage.innerHTML = '';
        stage.appendChild(hero(list[i], r.today, mark));
        if (scroll) { stage.scrollIntoView({ behavior: PF.reduced() ? 'auto' : 'smooth', block: 'start' }); }
      };
      body.appendChild(h('div', { class: 'pf-th-tally' }, ['you', 'them', 'done', 'quiet'].map(function (s) {
        return h('div', { class: 'pf-th-t s-' + s + (r.count[s] ? '' : ' none') }, h('b', { text: String(r.count[s]) }), h('span', { text: t('th_st_' + s) }));
      })));
      body.appendChild(stage);
      if (list.length > 1) {
        var grid = h('div', { class: 'pf-th-list' });
        list.forEach(function (th, i) {
          var el = h('button', { type: 'button', class: 'pf-th-item s-' + th.status, 'aria-pressed': 'false', onclick: function () { select(i, true); } },
            h('span', { class: 'pf-th-itop' }, h('small', { text: t('th_kind_' + th.kind) }), chip(th.status)),
            h('b', { text: th.ref }), h('span', { class: 'pf-th-iwho', text: who(th) }),
            h('span', { class: 'pf-th-dots', 'aria-hidden': 'true' }, th.knots.slice(-10).map(function (k) { return h('i', { class: k.side }); })),
            h('small', { class: 'pf-muted', text: count(th.count) + ' · ' + span(th) }));
          items.push(el);
          grid.appendChild(el);
        });
        body.appendChild(h('section', { class: 'pf-card pf-th-all' }, h('h3', { text: t('th_list') }), grid));
      }
      body.appendChild(h('p', { class: 'pf-muted pf-th-foot', text: [t('th_foot'), r.total > list.length ? t('th_more_threads', { n: list.length, total: r.total }) : '', r.partial ? t('th_partial') : ''].filter(Boolean).join(' ') }));
      select(at, false);
    }
    load('');
  };

  /* document view: a small pointer into the thread, silent when the document is on none */
  PF.threadBlock = function (doc) {
    var box = h('div', { class: 'pf-th-block', hidden: true });
    if (doc.status !== 'filed' && doc.status !== 'review') { return box; }
    PF.api('GET', '/api/doc/' + doc.id + '/threads').then(function (r) {
      if (!r.threads || !r.threads.length) { return; }
      box.hidden = false;
      box.appendChild(h('div', { class: 'pf-th-bh' }, ball(22), h('b', { text: t('th_block') })));
      r.threads.forEach(function (th) {
        box.appendChild(h('a', { class: 'pf-th-blink', href: '#insights/thread', onclick: function () { pick = th.key; }, 'aria-label': t('th_block_open') + ': ' + t('th_kind_' + th.kind) + ' ' + th.ref },
          h('span', null, h('small', { text: t('th_kind_' + th.kind) + ' · ' + count(th.count) }), h('b', { text: th.ref })), chip(th.status)));
      });
    }).catch(function () {});
    return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);
