/* Paperflow - Missing pieces (Insights > Missing pieces): paperwork that comes in a fixed rhythm, drawn as a jigsaw of one year, with
 * the months that are not in the archive as holes. Data from /api/pieces.
 * Browser: PF.views.pieces. Node: require() gives the strings and the pure helpers (tests/frontend/pieces.test.js). */
(function (root) {
  'use strict';
  var PC = {};

  PC.STRINGS = {
    en: {
      sub_pieces: 'Missing pieces', nvd_pieces: 'Payslips, statements and regular bills that are not in your archive',
      pc_title: 'Missing pieces', pc_sub: 'Paperwork that comes in a rhythm, as one puzzle per year. A hole is a month that should be there and is not.',
      pc_years: 'Year', pc_of: '{have} of {all} pieces in place', pc_head_1: '1 piece is missing in {year}', pc_head_n: '{n} pieces are missing in {year}', pc_head_0: '{year} is complete so far',
      pc_head_sub: 'Across {n} regular series.', pc_head_sub1: 'In 1 regular series.', pc_complete_sub: 'Every expected piece since the first one is in your archive.',
      pc_late_1: '1 of them has not arrived yet.', pc_late_n: '{n} of them have not arrived yet.',
      pc_wall: 'The year as a puzzle', pc_legend_have: 'in the archive', pc_legend_missing: 'missing', pc_legend_late: 'not arrived yet', pc_legend_skip: 'not needed', pc_legend_next: 'expected next',
      pc_every_1: 'every month', pc_every_3: 'every 3 months', pc_every_6: 'every 6 months', pc_every_12: 'once a year', pc_ended: 'seems to have ended', pc_shared: 'shared',
      pc_cell_have: '{series}, {month}: in the archive, open', pc_cell_missing: '{series}, {month}: missing', pc_cell_late: '{series}, {month}: not arrived yet', pc_cell_skipped: '{series}, {month}: marked as not needed', pc_cell_next: '{series}: next one expected around {date}',
      pc_holes: 'Still to find', pc_d_missing: 'Missing piece', pc_d_late: 'Not arrived yet', pc_d_skipped: 'Marked as not needed', pc_d_title: '{type} for {month}',
      pc_d_why_missing: 'This series comes {every}. There is a piece before and after this month, but none for it.', pc_d_why_late: 'It usually arrives around {date}. Nothing for this month is in your archive yet.',
      pc_d_numbers: 'The statement numbers prove it: no. {nr} of {year} is not in your archive.', pc_d_usual: 'Usually {amount}.', pc_d_before: 'Piece before', pc_d_after: 'Piece after',
      pc_copy: 'Copy a request for a copy', pc_copied: 'Request copied', pc_add: 'Add it to the inbox', pc_skip: 'I do not need this', pc_unskip: 'Count it again', pc_mute: 'Stop watching this series', pc_unmute: 'Watch again',
      pc_muted: 'Series you no longer watch',
      pc_request: 'Hello,\n\ncould you please send me a copy of this document: {type} for {month}{number}? It is missing from my records.\n\nThank you', pc_request_nr: ' (statement no. {nr})',
      pc_empty_title: 'No regular series yet', pc_empty: 'A series appears once a sender has at least a few documents in a clear rhythm: four monthly payslips or statements, or three quarterly or yearly letters.',
      pc_foot: 'Only months between and after documents you have. Nothing is assumed before the first one.', pc_more: 'The first {n} of {total} series are shown.', pc_partial: 'Only the newest 3000 documents were read.'
    },
    de: {
      sub_pieces: 'Fehlende Teile', nvd_pieces: 'Gehaltsabrechnungen, Auszüge und regelmäßige Rechnungen, die im Archiv fehlen',
      pc_title: 'Fehlende Teile', pc_sub: 'Unterlagen, die regelmäßig kommen, als ein Puzzle pro Jahr. Ein Loch ist ein Monat, der da sein müsste und fehlt.',
      pc_years: 'Jahr', pc_of: '{have} von {all} Teilen vorhanden', pc_head_1: '{year} fehlt 1 Teil', pc_head_n: '{year} fehlen {n} Teile', pc_head_0: '{year} ist bisher vollständig',
      pc_head_sub: 'In {n} regelmäßigen Reihen.', pc_head_sub1: 'In 1 regelmäßigen Reihe.', pc_complete_sub: 'Jedes erwartete Teil seit dem ersten liegt in deinem Archiv.',
      pc_late_1: '1 davon ist noch nicht angekommen.', pc_late_n: '{n} davon sind noch nicht angekommen.',
      pc_wall: 'Das Jahr als Puzzle', pc_legend_have: 'im Archiv', pc_legend_missing: 'fehlt', pc_legend_late: 'noch nicht angekommen', pc_legend_skip: 'nicht nötig', pc_legend_next: 'als Nächstes erwartet',
      pc_every_1: 'jeden Monat', pc_every_3: 'alle 3 Monate', pc_every_6: 'alle 6 Monate', pc_every_12: 'einmal im Jahr', pc_ended: 'scheint beendet', pc_shared: 'geteilt',
      pc_cell_have: '{series}, {month}: im Archiv, öffnen', pc_cell_missing: '{series}, {month}: fehlt', pc_cell_late: '{series}, {month}: noch nicht angekommen', pc_cell_skipped: '{series}, {month}: als nicht nötig markiert', pc_cell_next: '{series}: das nächste wird um den {date} erwartet',
      pc_holes: 'Noch zu besorgen', pc_d_missing: 'Fehlendes Teil', pc_d_late: 'Noch nicht angekommen', pc_d_skipped: 'Als nicht nötig markiert', pc_d_title: '{type} für {month}',
      pc_d_why_missing: 'Diese Reihe kommt {every}. Vor und nach diesem Monat gibt es ein Teil, für ihn selbst aber keines.', pc_d_why_late: 'Es kommt meist um den {date}. Für diesen Monat liegt noch nichts in deinem Archiv.',
      pc_d_numbers: 'Die Auszugsnummern belegen es: Nr. {nr} aus {year} liegt nicht in deinem Archiv.', pc_d_usual: 'Üblicherweise {amount}.', pc_d_before: 'Teil davor', pc_d_after: 'Teil danach',
      pc_copy: 'Bitte um eine Kopie kopieren', pc_copied: 'Anfrage kopiert', pc_add: 'In den Eingang legen', pc_skip: 'Brauche ich nicht', pc_unskip: 'Wieder mitzählen', pc_mute: 'Diese Reihe nicht mehr beobachten', pc_unmute: 'Wieder beobachten',
      pc_muted: 'Nicht mehr beobachtete Reihen',
      pc_request: 'Guten Tag,\n\nkönnten Sie mir bitte eine Kopie dieses Dokuments schicken: {type} für {month}{number}? Es fehlt in meinen Unterlagen.\n\nVielen Dank', pc_request_nr: ' (Auszug Nr. {nr})',
      pc_empty_title: 'Noch keine regelmäßige Reihe', pc_empty: 'Eine Reihe entsteht, sobald ein Absender einige Dokumente in klarem Rhythmus hat: vier monatliche Abrechnungen oder Auszüge, oder drei vierteljährliche oder jährliche Schreiben.',
      pc_foot: 'Nur Monate zwischen und nach deinen Dokumenten. Vor dem ersten wird nichts angenommen.', pc_more: 'Die ersten {n} von {total} Reihen werden gezeigt.', pc_partial: 'Nur die neuesten 3000 Dokumente wurden gelesen.'
    },
    it: {
      sub_pieces: 'Pezzi mancanti', nvd_pieces: 'Buste paga, estratti conto e bollette regolari che mancano in archivio',
      pc_title: 'Pezzi mancanti', pc_sub: 'I documenti che arrivano con regolarità, come un puzzle per anno. Un buco è un mese che dovrebbe esserci e non c\'è.',
      pc_years: 'Anno', pc_of: '{have} pezzi su {all} al loro posto', pc_head_1: 'Nel {year} manca 1 pezzo', pc_head_n: 'Nel {year} mancano {n} pezzi', pc_head_0: 'Il {year} è completo finora',
      pc_head_sub: 'In {n} serie regolari.', pc_head_sub1: 'In 1 serie regolare.', pc_complete_sub: 'Ogni pezzo atteso dal primo in poi è nel tuo archivio.',
      pc_late_1: '1 di questi non è ancora arrivato.', pc_late_n: '{n} di questi non sono ancora arrivati.',
      pc_wall: 'L\'anno come puzzle', pc_legend_have: 'in archivio', pc_legend_missing: 'manca', pc_legend_late: 'non ancora arrivato', pc_legend_skip: 'non serve', pc_legend_next: 'atteso prossimamente',
      pc_every_1: 'ogni mese', pc_every_3: 'ogni 3 mesi', pc_every_6: 'ogni 6 mesi', pc_every_12: 'una volta l\'anno', pc_ended: 'sembra terminata', pc_shared: 'condivisa',
      pc_cell_have: '{series}, {month}: in archivio, apri', pc_cell_missing: '{series}, {month}: manca', pc_cell_late: '{series}, {month}: non ancora arrivato', pc_cell_skipped: '{series}, {month}: segnato come non necessario', pc_cell_next: '{series}: il prossimo è atteso intorno al {date}',
      pc_holes: 'Ancora da recuperare', pc_d_missing: 'Pezzo mancante', pc_d_late: 'Non ancora arrivato', pc_d_skipped: 'Segnato come non necessario', pc_d_title: '{type}: {month}',
      pc_d_why_missing: 'Questa serie arriva {every}. C\'è un pezzo prima e uno dopo questo mese, ma nessuno per il mese stesso.', pc_d_why_late: 'Di solito arriva intorno al {date}. Per questo mese in archivio non c\'è ancora nulla.',
      pc_d_numbers: 'Lo dimostrano i numeri degli estratti: il n. {nr} del {year} non è nel tuo archivio.', pc_d_usual: 'Di solito {amount}.', pc_d_before: 'Pezzo precedente', pc_d_after: 'Pezzo successivo',
      pc_copy: 'Copia una richiesta di duplicato', pc_copied: 'Richiesta copiata', pc_add: 'Aggiungilo in arrivo', pc_skip: 'Non mi serve', pc_unskip: 'Conta di nuovo', pc_mute: 'Non seguire più questa serie', pc_unmute: 'Segui di nuovo',
      pc_muted: 'Serie che non segui più',
      pc_request: 'Buongiorno,\n\npotreste inviarmi una copia di questo documento: {type}, {month}{number}? Manca nel mio archivio.\n\nGrazie', pc_request_nr: ' (estratto n. {nr})',
      pc_empty_title: 'Ancora nessuna serie regolare', pc_empty: 'Una serie nasce quando un mittente ha alcuni documenti con un ritmo chiaro: quattro buste paga o estratti mensili, oppure tre lettere trimestrali o annuali.',
      pc_foot: 'Solo mesi tra e dopo i documenti che hai. Prima del primo non si presume nulla.', pc_more: 'Sono mostrate le prime {n} serie su {total}.', pc_partial: 'Sono stati letti solo i 3000 documenti più recenti.'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(PC.STRINGS).forEach(function (l) { Object.assign(S[l], PC.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers */
  var HOLE = { missing: true, late: true };

  /* the years that have something to show, oldest first */
  PC.years = function (series) {
    var seen = {};
    (series || []).forEach(function (s) { s.cells.forEach(function (c) { if (c.state !== 'next') { seen[c.ym.slice(0, 4)] = true; } }); });
    return Object.keys(seen).sort();
  };

  /* the year to open first: the newest one of the last two with a hole, else the newest */
  PC.pickYear = function (series) {
    var ys = PC.years(series);
    for (var i = ys.length - 1; i >= 0 && i >= ys.length - 2; i--) { if (PC.tally(series, ys[i]).holes) { return ys[i]; } }
    return ys.length ? ys[ys.length - 1] : null;
  };

  /* one row per watched series that has a cell in the year: 12 entries, null where nothing is expected */
  PC.rows = function (series, year) {
    var out = [];
    (series || []).forEach(function (s) {
      if (s.muted) { return; }
      var months = [null, null, null, null, null, null, null, null, null, null, null, null], any = false;
      s.cells.forEach(function (c) { if (c.ym.slice(0, 4) === year) { months[+c.ym.slice(5) - 1] = c; any = any || c.state !== 'next'; } });
      if (any) { out.push({ s: s, months: months }); }
    });
    return out;
  };

  /* have / all expected (not counted: skipped and next) and the holes of a year, oldest first */
  PC.tally = function (series, year) {
    var have = 0, holes = [];
    var rows = PC.rows(series, year);
    rows.forEach(function (r) {
      r.months.forEach(function (c) {
        if (!c) { return; }
        if (c.state === 'have') { have++; }
        if (HOLE[c.state]) { holes.push({ s: r.s, c: c }); }
      });
    });
    holes.sort(function (a, b) { return a.c.ym < b.c.ym ? -1 : a.c.ym > b.c.ym ? 1 : 0; });
    return { have: have, holes: holes.length, list: holes, all: have + holes.length, series: rows.length };
  };

  /* one jigsaw piece in a 40x40 box: the tab of a piece fits the notch of its right neighbour; no notch on the first, no tab on the last */
  PC.piece = function (notch, tab) {
    return 'M0 0H40' + (tab ? 'V14C43 14 48 12 48 20S43 26 40 26' : '') + 'V40H0' + (notch ? 'V26C3 26 8 28 8 20S3 14 0 14' : '') + 'Z';
  };

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = PC; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  var monthName = function (ym, style) { return new Intl.DateTimeFormat(PF.LOCALE[PF.lang] || 'en-GB', { month: style || 'long', year: style ? undefined : 'numeric', timeZone: 'UTC' }).format(new Date(ym + '-15T12:00:00Z')); };
  var nameOf = function (s) { return PF.typeLabel(s.type, false) + ' · ' + s.sender; };

  function shape(state, notch, tab) {
    var s = PF.svg('svg', { viewBox: '0 0 40 40', class: 'pf-pc-shape', 'aria-hidden': 'true' });
    s.appendChild(PF.svg('path', { d: PC.piece(notch, tab) }));
    var mark = { have: 'M13 21l5 5 10-11', missing: 'M17 16a4 4 0 1 1 5.500 3.700c-1.200.500-1.500 1.200-1.500 2.800M21 28v.100', late: 'M20 13v7l4 3', skipped: 'M14 20h12' }[state];
    if (mark) { s.appendChild(PF.svg('path', { d: mark, class: 'm' })); }
    return s;
  }

  function ring(have, all) {
    var r = 52, len = 2 * Math.PI * r, part = all ? have / all : 0;
    var s = PF.svg('svg', { viewBox: '0 0 128 128', class: 'pf-pc-ring', role: 'img', 'aria-label': t('pc_of', { have: have, all: all }) });
    s.appendChild(PF.svg('circle', { cx: 64, cy: 64, r: r, class: 'bg' }));
    var arc = PF.svg('circle', { cx: 64, cy: 64, r: r, class: 'arc' + (have === all ? ' full' : ''), transform: 'rotate(-90 64 64)', 'stroke-dasharray': (len * part) + ' ' + len });
    s.appendChild(arc);
    var big = PF.svg('text', { x: 64, y: 66, 'text-anchor': 'middle', class: 'big' }); big.textContent = String(have);
    var small = PF.svg('text', { x: 64, y: 87, 'text-anchor': 'middle', class: 'small' }); small.textContent = '/ ' + all;
    s.appendChild(big); s.appendChild(small);
    if (!PF.reduced() && have) { PF.animate(arc, [{ strokeDasharray: '0 ' + len }, { strokeDasharray: (len * part) + ' ' + len }], { duration: 900, easing: 'cubic-bezier(.3,.6,.3,1)' }); }
    return s;
  }

  function copy(text) {
    var done = function () { PF.toast(t('pc_copied')); };
    try { navigator.clipboard.writeText(text).then(done, function () { PF.toast(text); }); } catch (e) { PF.toast(text); }
  }

  PF.views.pieces = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-pc' }, c.section(t('pc_title'), t('pc_sub')));
    var body = h('div', { class: 'pf-pc-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    host.appendChild(box);
    var data = null, year = null, sel = null, token = 0;
    function load() {
      var mine = ++token;
      return PF.api('GET', '/api/pieces').then(function (r) { if (mine === token && box.isConnected) { data = r; draw(); } }).catch(c.fail);
    }
    function mark(series, ym, on) { PF.api('POST', '/api/pieces/skip', { series: series, ym: ym, on: on }).then(load).catch(c.fail); }

    function detail(s, cell) {
      var type = PF.typeLabel(s.type, false), month = monthName(cell.ym), nr = cell.numbers ? (cell.numbers.from === cell.numbers.to ? String(cell.numbers.from) : cell.numbers.from + '–' + cell.numbers.to) : null;
      var link = function (label, d) { return d ? h('a', { class: 'pf-pc-doc', href: '#doc/' + d.id }, h('small', { text: label + ' · ' + PF.date(d.date) }), h('span', { text: d.name })) : null; };
      var why = cell.state === 'late' ? t('pc_d_why_late', { date: PF.date(cell.expected) }) : (cell.state === 'missing' ? t('pc_d_why_missing', { every: t('pc_every_' + s.step) }) : null);
      return h('section', { class: 'pf-card pf-pc-detail is-' + cell.state, tabindex: '-1', 'aria-label': t('pc_d_title', { type: type, month: month }) },
        h('div', { class: 'pf-pc-big s-' + cell.state, style: '--c:' + PF.typeColor(s.type) }, shape(cell.state, true, true)),
        h('div', { class: 'pf-pc-info' },
          h('small', { class: 'pf-pc-kicker', text: t('pc_d_' + cell.state) }),
          h('h3', { text: t('pc_d_title', { type: type, month: month }) }),
          h('p', { class: 'pf-pc-who', text: s.sender }),
          why ? h('p', { text: why }) : null,
          nr ? h('p', { class: 'pf-pc-proof' }, PF.icon('check', 14), h('span', { text: t('pc_d_numbers', { nr: nr, year: cell.numbers.year }) })) : null,
          s.amount != null ? h('p', { class: 'pf-muted', text: t('pc_d_usual', { amount: PF.money(s.amount, s.currency) }) }) : null,
          cell.before || cell.after ? h('div', { class: 'pf-pc-docs' }, link(t('pc_d_before'), cell.before), link(t('pc_d_after'), cell.after)) : null,
          h('div', { class: 'pf-pc-actions' },
            cell.state === 'skipped'
              ? h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { mark(s.id, cell.ym, false); } }, PF.icon('undo', 14), t('pc_unskip'))
              : [h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-primary', onclick: function () { copy(t('pc_request', { type: type, month: month, number: nr ? t('pc_request_nr', { nr: nr }) : '' })); } }, PF.icon('copy', 14), t('pc_copy')),
                h('a', { class: 'pf-btn pf-btn-s', href: '#inbox' }, PF.icon('inbox', 14), t('pc_add')),
                h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { mark(s.id, cell.ym, true); } }, PF.icon('close', 14), t('pc_skip'))],
            h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { sel = null; mark(s.id, '', true); } }, t('pc_mute')))));
    }

    function draw() {
      body.innerHTML = '';
      var series = data.series, years = PC.years(series.filter(function (s) { return !s.muted; })), muted = series.filter(function (s) { return s.muted; });
      var mutedBox = muted.length ? h('section', { class: 'pf-card pf-pc-muted' }, h('h3', { text: t('pc_muted') }), h('div', { class: 'pf-pc-chips' }, muted.map(function (s) {
        return h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { mark(s.id, '', false); } }, PF.icon('undo', 13), h('span', { text: nameOf(s) + ' · ' + t('pc_unmute') }));
      }))) : null;
      if (!years.length) {
        var ghost = h('div', { class: 'pf-pc-ghost', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(function (i) { return h('span', { class: i === 2 ? 's-missing' : 's-have' }, shape(i === 2 ? 'missing' : 'have', i > 0, i < 3)); }));
        PF.append(body, [h('section', { class: 'pf-card pf-empty pf-pc-empty' }, ghost, h('h3', { text: t('pc_empty_title') }), h('p', { class: 'pf-muted', text: t('pc_empty') })), mutedBox]);
        return;
      }
      if (years.indexOf(year) < 0) { year = PC.pickYear(series); sel = null; }
      var tally = PC.tally(series, year), rows = PC.rows(series, year);
      var late = tally.list.filter(function (x) { return x.c.state === 'late'; }).length;
      var detailSlot = h('div', { class: 'pf-pc-slot', 'aria-live': 'polite' }), cellButtons = {};
      var select = function (s, cell, scroll) {
        sel = s.id + ':' + cell.ym;
        Object.keys(cellButtons).forEach(function (k) { cellButtons[k].forEach(function (el) { el.classList.toggle('on', k === sel); el.setAttribute('aria-pressed', k === sel ? 'true' : 'false'); }); });
        detailSlot.innerHTML = '';
        var d = detail(s, cell);
        detailSlot.appendChild(d);
        if (scroll) { d.focus({ preventScroll: true }); d.scrollIntoView({ behavior: PF.reduced() ? 'auto' : 'smooth', block: 'nearest' }); }
      };
      var remember = function (key, el) { (cellButtons[key] = cellButtons[key] || []).push(el); return el; };

      var yearBar = h('div', { class: 'pf-pc-years', role: 'group', 'aria-label': t('pc_years') }, years.slice(-6).map(function (y) {
        var n = PC.tally(series, y).holes;
        return h('button', { type: 'button', class: 'pf-pc-year' + (y === year ? ' on' : ''), 'aria-pressed': y === year ? 'true' : 'false', onclick: function () { year = y; sel = null; draw(); var b = body.querySelector('.pf-pc-year.on'); if (b) { b.focus(); } } }, h('span', { text: y }), n ? h('b', { text: String(n) }) : null);
      }));
      var head = tally.holes === 0 ? t('pc_head_0', { year: year }) : t(tally.holes === 1 ? 'pc_head_1' : 'pc_head_n', { year: year, n: tally.holes });
      body.appendChild(h('section', { class: 'pf-card pf-pc-hero' + (tally.holes ? ' has-holes' : ' is-full') }, ring(tally.have, tally.all),
        h('div', { class: 'pf-pc-heading' }, h('h3', { text: head }), h('p', { text: t('pc_of', { have: tally.have, all: tally.all }) + '. ' + (tally.holes ? t(tally.series === 1 ? 'pc_head_sub1' : 'pc_head_sub', { n: tally.series }) : t('pc_complete_sub')) + (late ? ' ' + t(late === 1 ? 'pc_late_1' : 'pc_late_n', { n: late }) : '') }), yearBar)));

      var monthsHead = h('div', { class: 'pf-pc-months', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (m) {
        var ym = year + '-' + (m < 9 ? '0' : '') + (m + 1);
        return h('span', null, h('span', { class: 'l', text: monthName(ym, 'short').replace('.', '') }), h('span', { class: 's', text: monthName(ym, 'narrow') }));
      }));
      var order = 0;
      var wall = h('ul', { class: 'pf-pc-rows' }, rows.map(function (r) {
        var s = r.s, label = nameOf(s);
        var strip = h('div', { class: 'pf-pc-strip' }, r.months.map(function (cell, i) {
          if (!cell) { return h('span', { class: 'pf-pc-none', 'aria-hidden': 'true' }, h('i')); }
          var notch = i > 0 && !!r.months[i - 1], tab = i < 11 && !!r.months[i + 1];
          var words = { series: label, month: monthName(cell.ym), date: cell.expected ? PF.date(cell.expected) : '' };
          var attrs = { class: 'pf-pc-cell s-' + cell.state, style: '--c:' + PF.typeColor(s.type) + ';--i:' + (order++ % 48), 'aria-label': t('pc_cell_' + cell.state, words), title: t('pc_cell_' + cell.state, words) };
          if (cell.state === 'have') { attrs.href = '#doc/' + cell.docs[0].id; return h('a', attrs, shape('have', notch, tab)); }
          if (cell.state === 'next') { attrs.role = 'img'; return h('span', attrs, shape('next', notch, tab)); }
          attrs.type = 'button'; attrs['aria-pressed'] = 'false'; attrs.onclick = function () { select(s, cell, true); };
          return remember(s.id + ':' + cell.ym, h('button', attrs, shape(cell.state, notch, tab)));
        }));
        var holes = r.months.filter(function (x) { return x && (x.state === 'missing' || x.state === 'late'); }).length;
        return h('li', { class: 'pf-pc-row' },
          h('div', { class: 'pf-pc-name' }, h('b', { text: s.sender }), h('small', { text: [PF.typeLabel(s.type, false), t('pc_every_' + s.step), s.ended ? t('pc_ended') : '', s.shared ? t('pc_shared') : ''].filter(Boolean).join(' · ') }), holes ? h('em', { 'aria-hidden': 'true', text: String(holes) }) : null),
          strip);
      }));
      var legend = h('div', { class: 'pf-pc-legend' }, [['have', 'have'], ['missing', 'missing'], ['late', 'late'], ['skipped', 'skip'], ['next', 'next']].map(function (l) {
        return h('span', { class: 's-' + l[0] }, h('i', { 'aria-hidden': 'true' }), t('pc_legend_' + l[1]));
      }));
      body.appendChild(h('section', { class: 'pf-card pf-pc-wall', 'aria-label': t('pc_wall') }, h('h3', { text: t('pc_wall') }), monthsHead, wall, legend));
      body.appendChild(detailSlot);

      if (tally.holes) {
        body.appendChild(h('section', { class: 'pf-card pf-pc-todo' }, h('h3', { text: t('pc_holes') }), h('div', { class: 'pf-pc-chips' }, tally.list.map(function (x) {
          return remember(x.s.id + ':' + x.c.ym, h('button', { type: 'button', class: 'pf-pc-chip s-' + x.c.state, 'aria-pressed': 'false', onclick: function () { select(x.s, x.c, true); } },
            h('b', { text: monthName(x.c.ym) }), h('span', { text: nameOf(x.s) })));
        }))));
      }
      PF.append(body, [mutedBox, h('p', { class: 'pf-muted pf-pc-foot', text: [t('pc_foot'), data.total > series.length ? t('pc_more', { n: series.length, total: data.total }) : '', data.partial ? t('pc_partial') : ''].filter(Boolean).join(' ') })]);

      /* the open piece: the one chosen before, else the oldest hole */
      var found = null;
      rows.forEach(function (r) { r.months.forEach(function (x) { if (x && sel === r.s.id + ':' + x.ym && x.state !== 'have' && x.state !== 'next') { found = { s: r.s, c: x }; } }); });
      found = found || tally.list[0];
      if (found) { select(found.s, found.c, false); }
    }
    load();
  };
})(typeof window !== 'undefined' ? window : globalThis);
