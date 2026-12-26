/* Paperflow - Promised money (Insights > Promised money, block in the document view): refunds and credits that letters announce,
 * each followed to the booking on a bank statement, or to the fact that there is none. Data from /api/promises.
 * Browser: PF.views.promises, PF.promiseBlock. Node: require() gives the strings and the pure helpers (tests/frontend/promises.test.js). */
(function (root) {
  'use strict';
  var PM = {};

  PM.STRINGS = {
    en: {
      sub_promises: 'Promised money', nvd_promises: 'Refunds and credits your letters announce, checked against your bank statements',
      pm_title: 'Promised money', pm_sub: 'Every refund and credit your letters announce, followed to your bank statements. What never arrived stays here.',
      pm_owed: 'still owed to you', pm_all_in: 'Everything promised has arrived', pm_of_1: '1 promise is open.', pm_of_n: '{n} promises are open.', pm_in_1: '1 has arrived ({amount}).', pm_in_n: '{n} have arrived ({amount}).',
      pm_jar: '{arrived} arrived, {open} still open', pm_g_overdue: 'not found, date passed', pm_g_check: 'please check', pm_g_waiting: 'on the way', pm_g_arrived: 'arrived',
      pm_st_overdue: 'Not found', pm_st_maybe: 'Is this it?', pm_st_unchecked: 'Cannot check yet', pm_st_waiting: 'On the way', pm_st_offset: 'To be offset', pm_st_arrived: 'Arrived', pm_st_got: 'Arrived', pm_st_settled: 'Offset',
      pm_why_overdue: 'No booking of {amount} is on your filed statements, which reach to {covered}. Due {days} days ago.',
      pm_why_maybe: 'A booking with exactly this amount is there, but it names neither this sender nor a number of the letter.',
      pm_why_unchecked: 'The date has passed, but your newest booking is from {covered}. Add a newer statement and Paperflow looks again.',
      pm_why_unchecked_none: 'The date has passed, but there is no bank statement in your archive yet. Add one and Paperflow looks for this amount.',
      pm_why_waiting: 'Expected by {date}.', pm_why_waiting_assumed: 'The letter names no date. Paperflow waits until {date}.',
      pm_why_offset: 'The letter says it will be set off against a later bill. No later bill from this sender shows the amount yet.',
      pm_why_arrived: 'Found on your statement after {days} days.', pm_why_got: 'You marked this as arrived.', pm_why_settled: 'A later bill of this sender shows the amount.',
      pm_letter: 'Letter', pm_due: 'Expected', pm_account: 'Your account', pm_says: 'The letter says', pm_credit_note: 'Credit note', pm_open: 'Open the letter', pm_statement: 'Open the statement', pm_later: 'Open the later bill', pm_also: 'Also in: {name}', pm_shared: 'shared', pm_unknown: 'Unknown sender',
      pm_got: 'It arrived', pm_yes: 'Yes, that is it', pm_no: 'No, another booking', pm_drop: 'Not money for me', pm_back: 'Take back', pm_copy: 'Copy a reminder', pm_copied: 'Reminder copied', pm_add: 'Add a statement',
      pm_dropped: 'Marked as not money for you',
      pm_mail: 'Hello,\n\nin your letter of {date} you announced a payment of {amount} to me{ref}. I cannot find it on my account.\n\nPlease transfer the amount within 14 days or tell me where it was booked.\n\nThank you', pm_mail_ref: ' (reference {ref})',
      pm_empty_title: 'No promise found yet', pm_empty: 'As soon as a letter announces a refund or a credit with an amount, it appears here and Paperflow looks for it on your bank statements.',
      pm_foot: 'Recognised from fixed phrasings in German, Italian and English, so some promises can be missed. Only the {n} bank statements in your archive are checked.', pm_foot1: 'Recognised from fixed phrasings in German, Italian and English, so some promises can be missed. Only the 1 bank statement in your archive is checked.',
      pm_foot0: 'Recognised from fixed phrasings in German, Italian and English, so some promises can be missed. There is no bank statement in your archive yet.',
      pm_more: 'The first {n} of {total} are shown.', pm_partial: 'Only the newest 3000 documents were read.', pm_block: 'Promised money', pm_block_open: 'See all promises'
    },
    de: {
      sub_promises: 'Versprochenes Geld', nvd_promises: 'Erstattungen und Guthaben aus deinen Briefen, mit den Kontoauszügen abgeglichen',
      pm_title: 'Versprochenes Geld', pm_sub: 'Jede Erstattung und jedes Guthaben aus deinen Briefen, verfolgt bis auf deine Kontoauszüge. Was nie ankam, bleibt hier.',
      pm_owed: 'stehen dir noch zu', pm_all_in: 'Alles Versprochene ist angekommen', pm_of_1: '1 Zusage ist offen.', pm_of_n: '{n} Zusagen sind offen.', pm_in_1: '1 ist angekommen ({amount}).', pm_in_n: '{n} sind angekommen ({amount}).',
      pm_jar: '{arrived} angekommen, {open} noch offen', pm_g_overdue: 'nicht gefunden, Datum vorbei', pm_g_check: 'bitte prüfen', pm_g_waiting: 'unterwegs', pm_g_arrived: 'angekommen',
      pm_st_overdue: 'Nicht gefunden', pm_st_maybe: 'Ist es das?', pm_st_unchecked: 'Noch nicht prüfbar', pm_st_waiting: 'Unterwegs', pm_st_offset: 'Wird verrechnet', pm_st_arrived: 'Angekommen', pm_st_got: 'Angekommen', pm_st_settled: 'Verrechnet',
      pm_why_overdue: 'Auf deinen abgelegten Auszügen, die bis {covered} reichen, steht keine Buchung über {amount}. Fällig seit {days} Tagen.',
      pm_why_maybe: 'Es gibt eine Buchung mit genau diesem Betrag, sie nennt aber weder diesen Absender noch eine Nummer aus dem Brief.',
      pm_why_unchecked: 'Das Datum ist vorbei, aber deine neueste Buchung ist vom {covered}. Lege einen neueren Auszug ab, dann sucht Paperflow erneut.',
      pm_why_unchecked_none: 'Das Datum ist vorbei, aber in deinem Archiv liegt noch kein Kontoauszug. Lege einen ab, dann sucht Paperflow den Betrag.',
      pm_why_waiting: 'Erwartet bis {date}.', pm_why_waiting_assumed: 'Der Brief nennt kein Datum. Paperflow wartet bis {date}.',
      pm_why_offset: 'Laut Brief wird der Betrag mit einer späteren Rechnung verrechnet. Noch keine spätere Rechnung dieses Absenders zeigt ihn.',
      pm_why_arrived: 'Nach {days} Tagen auf deinem Auszug gefunden.', pm_why_got: 'Du hast es als angekommen markiert.', pm_why_settled: 'Eine spätere Rechnung dieses Absenders zeigt den Betrag.',
      pm_letter: 'Brief', pm_due: 'Erwartet', pm_account: 'Dein Konto', pm_says: 'Im Brief steht', pm_credit_note: 'Gutschrift', pm_open: 'Brief öffnen', pm_statement: 'Auszug öffnen', pm_later: 'Spätere Rechnung öffnen', pm_also: 'Auch in: {name}', pm_shared: 'geteilt', pm_unknown: 'Unbekannter Absender',
      pm_got: 'Ist angekommen', pm_yes: 'Ja, das ist es', pm_no: 'Nein, andere Buchung', pm_drop: 'Kein Geld für mich', pm_back: 'Zurücknehmen', pm_copy: 'Erinnerung kopieren', pm_copied: 'Erinnerung kopiert', pm_add: 'Auszug ablegen',
      pm_dropped: 'Als „kein Geld für mich“ markiert',
      pm_mail: 'Guten Tag,\n\nin Ihrem Schreiben vom {date} haben Sie mir eine Zahlung von {amount} angekündigt{ref}. Auf meinem Konto kann ich sie nicht finden.\n\nBitte überweisen Sie den Betrag innerhalb von 14 Tagen oder teilen Sie mir mit, wo er verbucht wurde.\n\nVielen Dank', pm_mail_ref: ' (Referenz {ref})',
      pm_empty_title: 'Noch keine Zusage gefunden', pm_empty: 'Sobald ein Brief eine Erstattung oder ein Guthaben mit Betrag ankündigt, erscheint es hier, und Paperflow sucht es auf deinen Kontoauszügen.',
      pm_foot: 'Erkannt an festen Formulierungen auf Deutsch, Italienisch und Englisch, manche Zusage kann daher fehlen. Geprüft werden nur die {n} Kontoauszüge in deinem Archiv.', pm_foot1: 'Erkannt an festen Formulierungen auf Deutsch, Italienisch und Englisch, manche Zusage kann daher fehlen. Geprüft wird nur der 1 Kontoauszug in deinem Archiv.',
      pm_foot0: 'Erkannt an festen Formulierungen auf Deutsch, Italienisch und Englisch, manche Zusage kann daher fehlen. In deinem Archiv liegt noch kein Kontoauszug.',
      pm_more: 'Die ersten {n} von {total} werden gezeigt.', pm_partial: 'Nur die neuesten 3000 Dokumente wurden gelesen.', pm_block: 'Versprochenes Geld', pm_block_open: 'Alle Zusagen ansehen'
    },
    it: {
      sub_promises: 'Soldi promessi', nvd_promises: 'Rimborsi e accrediti annunciati nelle lettere, controllati sugli estratti conto',
      pm_title: 'Soldi promessi', pm_sub: 'Ogni rimborso e accredito annunciato nelle tue lettere, seguito fino agli estratti conto. Quello che non è mai arrivato resta qui.',
      pm_owed: 'ti spettano ancora', pm_all_in: 'Tutto quello promesso è arrivato', pm_of_1: '1 promessa è aperta.', pm_of_n: '{n} promesse sono aperte.', pm_in_1: '1 è arrivata ({amount}).', pm_in_n: '{n} sono arrivate ({amount}).',
      pm_jar: '{arrived} arrivati, {open} ancora aperti', pm_g_overdue: 'non trovato, data passata', pm_g_check: 'da controllare', pm_g_waiting: 'in arrivo', pm_g_arrived: 'arrivato',
      pm_st_overdue: 'Non trovato', pm_st_maybe: 'È questo?', pm_st_unchecked: 'Non ancora verificabile', pm_st_waiting: 'In arrivo', pm_st_offset: 'Da compensare', pm_st_arrived: 'Arrivato', pm_st_got: 'Arrivato', pm_st_settled: 'Compensato',
      pm_why_overdue: 'Sugli estratti conto archiviati, che arrivano al {covered}, non c\'è nessun accredito di {amount}. Atteso da {days} giorni.',
      pm_why_maybe: 'C\'è un accredito esattamente di questo importo, ma non cita né questo mittente né un numero della lettera.',
      pm_why_unchecked: 'La data è passata, ma il tuo movimento più recente è del {covered}. Aggiungi un estratto più nuovo e Paperflow ricontrolla.',
      pm_why_unchecked_none: 'La data è passata, ma in archivio non c\'è ancora nessun estratto conto. Aggiungine uno e Paperflow cerca questo importo.',
      pm_why_waiting: 'Atteso entro il {date}.', pm_why_waiting_assumed: 'La lettera non indica una data. Paperflow aspetta fino al {date}.',
      pm_why_offset: 'La lettera dice che sarà compensato in una bolletta successiva. Nessuna bolletta successiva di questo mittente riporta ancora l\'importo.',
      pm_why_arrived: 'Trovato sull\'estratto conto dopo {days} giorni.', pm_why_got: 'L\'hai segnato come arrivato.', pm_why_settled: 'Una bolletta successiva di questo mittente riporta l\'importo.',
      pm_letter: 'Lettera', pm_due: 'Atteso', pm_account: 'Il tuo conto', pm_says: 'La lettera dice', pm_credit_note: 'Nota di credito', pm_open: 'Apri la lettera', pm_statement: 'Apri l\'estratto conto', pm_later: 'Apri la bolletta successiva', pm_also: 'Anche in: {name}', pm_shared: 'condiviso', pm_unknown: 'Mittente sconosciuto',
      pm_got: 'È arrivato', pm_yes: 'Sì, è questo', pm_no: 'No, un altro movimento', pm_drop: 'Non sono soldi per me', pm_back: 'Annulla', pm_copy: 'Copia un sollecito', pm_copied: 'Sollecito copiato', pm_add: 'Aggiungi un estratto',
      pm_dropped: 'Segnati come soldi non tuoi',
      pm_mail: 'Buongiorno,\n\nnella vostra lettera del {date} mi avete annunciato un pagamento di {amount}{ref}. Sul mio conto non lo trovo.\n\nVi prego di accreditare l\'importo entro 14 giorni o di indicarmi dove è stato registrato.\n\nGrazie', pm_mail_ref: ' (riferimento {ref})',
      pm_empty_title: 'Ancora nessuna promessa', pm_empty: 'Appena una lettera annuncia un rimborso o un accredito con un importo, compare qui e Paperflow lo cerca sui tuoi estratti conto.',
      pm_foot: 'Riconosciute da formule fisse in tedesco, italiano e inglese, quindi qualche promessa può sfuggire. Sono controllati solo i {n} estratti conto in archivio.', pm_foot1: 'Riconosciute da formule fisse in tedesco, italiano e inglese, quindi qualche promessa può sfuggire. È controllato solo 1 estratto conto in archivio.',
      pm_foot0: 'Riconosciute da formule fisse in tedesco, italiano e inglese, quindi qualche promessa può sfuggire. In archivio non c\'è ancora nessun estratto conto.',
      pm_more: 'Sono mostrate le prime {n} su {total}.', pm_partial: 'Sono stati letti solo i 3000 documenti più recenti.', pm_block: 'Soldi promessi', pm_block_open: 'Vedi tutte le promesse'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(PM.STRINGS).forEach(function (l) { Object.assign(S[l], PM.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers */
  PM.GROUP = { overdue: 'overdue', maybe: 'check', unchecked: 'check', waiting: 'waiting', offset: 'waiting', arrived: 'arrived', got: 'arrived', settled: 'arrived' };

  /* where the coin sits between the letter (0) and the account (1) */
  PM.progress = function (p) {
    if (PM.GROUP[p.status] === 'arrived') { return 1; }
    if (p.status === 'maybe') { return 0.82; }
    var span = Math.round((Date.parse(p.deadline) - Date.parse(p.date)) / 86400000);
    var part = span > 0 ? p.days / span : 1;
    return Math.max(0.04, Math.min(0.82, part * 0.82));
  };

  /* the coins of the jar, newest promises first: at most `max` inside and `max` waiting outside */
  PM.coins = function (items, currency, max) {
    var inside = [], outside = [];
    (items || []).forEach(function (p) {
      if (p.currency !== currency) { return; }
      var g = PM.GROUP[p.status];
      (g === 'arrived' ? inside : outside).push(g);
    });
    return { inside: inside.slice(0, max), outside: outside.slice(0, max) };
  };

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = PM; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  var money = function (c, cur) { return PF.money(c, cur); };
  var svgEl = function (tag, attrs, text) { var e = PF.svg(tag, attrs); if (text != null) { e.textContent = text; } return e; };

  function jar(data, total) {
    var coins = PM.coins(data.items, total.currency, 12);
    var s = svgEl('svg', { viewBox: '0 0 160 190', class: 'pf-pm-jar', role: 'img', 'aria-label': t('pm_jar', { arrived: money(total.arrived, total.currency), open: money(total.open, total.currency) }) });
    var coin = function (x, y, cls, i) {
      var g = svgEl('g', { class: 'coin g-' + cls });
      g.appendChild(svgEl('ellipse', { cx: x, cy: y + 4, rx: 19, ry: 7, class: 'edge' }));
      g.appendChild(svgEl('ellipse', { cx: x, cy: y, rx: 19, ry: 7, class: 'face' }));
      g.appendChild(svgEl('ellipse', { cx: x, cy: y, rx: 10, ry: 3.4, class: 'mark' }));
      s.appendChild(g);
      PF.animate(g, [{ transform: 'translateY(-26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 70 * i, easing: 'cubic-bezier(.3,.7,.3,1.2)', fill: 'backwards' });
    };
    // open money hovers above the lid, arrived money lies in the jar
    coins.outside.slice(0, 6).forEach(function (g, i) { coin(36 + (i % 3) * 44, 44 - Math.floor(i / 3) * 22 - (i % 2) * 4, g, i + 4); });
    coins.inside.forEach(function (g, i) { coin(48 + (i % 3) * 32 + (Math.floor(i / 3) % 2) * 4, 166 - Math.floor(i / 3) * 16, 'arrived', i); });
    s.appendChild(svgEl('path', { class: 'glass', d: 'M36 72h88v10c10 6 14 14 14 24v58c0 12-8 20-20 20H42c-12 0-20-8-20-20v-58c0-10 4-18 14-24z' }));
    s.appendChild(svgEl('rect', { class: 'lid', x: 30, y: 62, width: 100, height: 12, rx: 5 }));
    s.appendChild(svgEl('path', { class: 'shine', d: 'M34 110v46' }));
    return s;
  }

  function copy(text) {
    var done = function () { PF.toast(t('pm_copied')); };
    try { navigator.clipboard.writeText(text).then(done, function () { PF.toast(text); }); } catch (e) { PF.toast(text); }
  }

  function why(p, covered) {
    if (p.status === 'overdue') { return t('pm_why_overdue', { amount: money(p.cents, p.currency), covered: PF.date(covered), days: p.late }); }
    if (p.status === 'unchecked') { return covered ? t('pm_why_unchecked', { covered: PF.date(covered) }) : t('pm_why_unchecked_none'); }
    if (p.status === 'waiting') { return t(p.assumed ? 'pm_why_waiting_assumed' : 'pm_why_waiting', { date: PF.date(p.deadline) }); }
    if (p.status === 'arrived') { return t('pm_why_arrived', { days: Math.max(0, p.days) }); }
    return t('pm_why_' + p.status);
  }

  function track(p) {
    var pos = PM.progress(p), done = PM.GROUP[p.status] === 'arrived';
    var node = function (icon, label, sub, cls) { return h('div', { class: 'pf-pm-node ' + cls }, h('i', { 'aria-hidden': 'true' }, PF.icon(icon, 16)), h('b', { text: label }), h('small', { text: sub })); };
    var coin = h('span', { class: 'pf-pm-coin', 'aria-hidden': 'true', style: '--p:' + pos }, PF.icon(done ? 'check' : p.status === 'maybe' || p.status === 'unchecked' ? 'search' : 'coins', 14));
    var line = h('div', { class: 'pf-pm-line', 'aria-hidden': 'true' }, h('span', { class: 'fill', style: '--p:' + pos }), coin);
    return h('div', { class: 'pf-pm-track' }, node('file', t('pm_letter'), PF.date(p.date), 'start'), line,
      node('bank', done ? t('pm_account') : t('pm_due'), done ? (p.booking ? PF.date(p.booking.date) : p.later ? PF.date(p.later.date) : '') : PF.date(p.deadline), 'end'));
  }

  function card(p, data, reload, fail, i) {
    var sender = p.sender || t('pm_unknown');
    var mark = function (m) { PF.api('POST', '/api/doc/' + p.docId + '/promise', { cents: p.cents, mark: m }).then(reload).catch(fail); };
    var btn = function (label, icon, fn, cls) { return h('button', { type: 'button', class: 'pf-btn pf-btn-s ' + (cls || ''), onclick: fn }, icon ? PF.icon(icon, 14) : null, label); };
    var actions = [];
    if (p.status === 'overdue') {
      actions.push(btn(t('pm_copy'), 'copy', function () { copy(t('pm_mail', { date: PF.date(p.date), amount: money(p.cents, p.currency), ref: p.ref ? t('pm_mail_ref', { ref: p.ref }) : '' })); }, 'pf-btn-primary'));
    }
    if (p.status === 'unchecked') { actions.push(h('a', { class: 'pf-btn pf-btn-s pf-btn-primary', href: '#inbox' }, PF.icon('inbox', 14), t('pm_add'))); }
    if (p.status === 'maybe') { actions.push(btn(t('pm_yes'), 'check', function () { mark('got'); }, 'pf-btn-primary'), btn(t('pm_no'), 'close', function () { mark('no'); })); }
    if (['overdue', 'unchecked', 'waiting', 'offset'].indexOf(p.status) >= 0) { actions.push(btn(t('pm_got'), 'check', function () { mark('got'); })); }
    if (p.status === 'got') { actions.push(btn(t('pm_back'), 'undo', function () { mark(''); })); }
    if (p.status !== 'arrived' && p.status !== 'got' && p.status !== 'settled') { actions.push(btn(t('pm_drop'), null, function () { mark('drop'); }, 'pf-btn-ghost')); }
    var link = function (id, label) { return h('a', { class: 'pf-pm-doc', href: '#doc/' + id }, PF.icon('open', 13), h('span', { text: label })); };
    return h('li', { class: 'pf-card pf-pm-item g-' + PM.GROUP[p.status], style: '--i:' + Math.min(i, 8), 'aria-label': sender + ', ' + money(p.cents, p.currency) + ', ' + t('pm_st_' + p.status) },
      h('header', null,
        h('div', { class: 'pf-pm-who' }, h('h3', { text: sender }), h('small', { text: [p.creditNote ? t('pm_credit_note') : '', p.ref, p.shared ? t('pm_shared') : ''].filter(Boolean).join(' · ') })),
        h('div', { class: 'pf-pm-sum' }, h('b', { text: money(p.cents, p.currency) }), h('span', { class: 'pf-pm-chip', text: t('pm_st_' + p.status) }))),
      track(p),
      h('p', { class: 'pf-pm-why', text: why(p, data.covered) }),
      p.creditNote ? null : h('figure', { class: 'pf-pm-quote' }, h('figcaption', { text: t('pm_says') }), h('blockquote', { text: p.sentence })),
      p.booking ? h('p', { class: 'pf-pm-booking' }, PF.icon('bank', 14), h('span', { text: [PF.date(p.booking.date), '+' + money(p.cents, p.currency), p.booking.counterparty, p.booking.reference].filter(Boolean).join(' · ') })) : null,
      h('div', { class: 'pf-pm-links' }, link(p.docId, t('pm_open')), p.booking ? link(p.booking.statementId, t('pm_statement')) : null, p.later ? link(p.later.id, t('pm_later')) : null,
        p.also.map(function (a) { return link(a.id, t('pm_also', { name: a.name })); })),
      actions.length ? h('div', { class: 'pf-pm-actions' }, actions) : null);
  }

  PF.views.promises = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-pm' }, c.section(t('pm_title'), t('pm_sub')));
    var body = h('div', { class: 'pf-pm-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    host.appendChild(box);
    var token = 0;
    function load() {
      var mine = ++token;
      return PF.api('GET', '/api/promises').then(function (r) { if (mine === token && box.isConnected) { draw(r); } }).catch(c.fail);
    }

    function draw(data) {
      body.innerHTML = '';
      var dropped = data.dropped.length ? h('section', { class: 'pf-card pf-pm-dropped' }, h('h3', { text: t('pm_dropped') }), h('div', { class: 'pf-pm-chips' }, data.dropped.map(function (p) {
        return h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.api('POST', '/api/doc/' + p.docId + '/promise', { cents: p.cents, mark: '' }).then(load).catch(c.fail); } },
          PF.icon('undo', 13), h('span', { text: (p.sender || t('pm_unknown')) + ' · ' + money(p.cents, p.currency) + ' · ' + t('pm_back') }));
      }))) : null;
      var foot = h('p', { class: 'pf-muted pf-pm-foot', text: [data.statements === 0 ? t('pm_foot0') : data.statements === 1 ? t('pm_foot1') : t('pm_foot', { n: data.statements }), data.total > data.items.length ? t('pm_more', { n: data.items.length, total: data.total }) : '', data.partial ? t('pm_partial') : ''].filter(Boolean).join(' ') });
      if (!data.items.length) {
        var none = { items: [], currency: 'EUR' };
        PF.append(body, [h('section', { class: 'pf-card pf-empty pf-pm-empty' }, jar(none, { currency: 'EUR', arrived: 0, open: 0 }), h('h3', { text: t('pm_empty_title') }), h('p', { class: 'pf-muted', text: t('pm_empty') })), dropped, foot]);
        return;
      }
      var main = data.totals[0];
      var head = main.open ? h('h3', { class: 'pf-pm-big' }, h('b', { text: money(main.open, main.currency) }), h('span', { text: t('pm_owed') })) : h('h3', { class: 'pf-pm-big done' }, h('b', { text: money(main.arrived, main.currency) }), h('span', { text: t('pm_all_in') }));
      var line = [main.openCount ? t(main.openCount === 1 ? 'pm_of_1' : 'pm_of_n', { n: main.openCount }) : '', main.arrivedCount ? t(main.arrivedCount === 1 ? 'pm_in_1' : 'pm_in_n', { n: main.arrivedCount, amount: money(main.arrived, main.currency) }) : ''].filter(Boolean).join(' ');
      var groups = ['overdue', 'check', 'waiting', 'arrived'].filter(function (g) { return main[g] > 0; });
      var meter = h('div', { class: 'pf-pm-meter', 'aria-hidden': 'true' }, groups.map(function (g) { return h('span', { class: 'g-' + g, style: 'flex-grow:' + main[g] }); }));
      var legend = h('ul', { class: 'pf-pm-legend' }, groups.map(function (g) { return h('li', { class: 'g-' + g }, h('i', { 'aria-hidden': 'true' }), h('span', { text: t('pm_g_' + g) }), h('b', { text: money(main[g], main.currency) })); }));
      var others = data.totals.slice(1).filter(function (x) { return x.open; }).map(function (x) { return money(x.open, x.currency); });
      body.appendChild(h('section', { class: 'pf-card pf-pm-hero' + (main.overdue ? ' has-late' : main.open ? '' : ' all-in') }, jar(data, main),
        h('div', { class: 'pf-pm-heading' }, head, h('p', { text: line + (others.length ? ' + ' + others.join(' + ') : '') }), meter, legend)));
      body.appendChild(h('ul', { class: 'pf-pm-list' }, data.items.map(function (p, i) { return card(p, data, load, c.fail, i); })));
      PF.append(body, [dropped, foot]);
    }
    load();
  };

  /* document view: what this letter promises and whether it arrived, silent when it promises nothing */
  PF.promiseBlock = function (doc) {
    var box = h('div', { class: 'pf-pm-block', hidden: true });
    if (doc.status !== 'filed' && doc.status !== 'review' || doc.type === 'bank') { return box; }
    PF.api('GET', '/api/doc/' + doc.id + '/promises').then(function (r) {
      if (!r.items || !r.items.length) { return; }
      box.hidden = false;
      box.appendChild(h('div', { class: 'pf-pm-bh' }, PF.icon('coins', 18), h('b', { text: t('pm_block') })));
      r.items.forEach(function (p) {
        box.appendChild(h('a', { class: 'pf-pm-blink g-' + PM.GROUP[p.status], href: '#insights/promises', 'aria-label': t('pm_block_open') + ': ' + money(p.cents, p.currency) + ', ' + t('pm_st_' + p.status) },
          h('b', { text: money(p.cents, p.currency) }), h('span', { class: 'pf-pm-chip', text: t('pm_st_' + p.status) })));
      });
    }).catch(function () {});
    return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);
