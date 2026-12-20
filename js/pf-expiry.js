/* Paperflow - Expiry wallet (Insights > Expiry): the documents that run out one day - identity card, passport,
 * driving licence, health card, vehicle registration, inspection and policies - with the countdown to the
 * expiry date written on the document, a 12-month view and a calendar file (.ics) per item. Computed on the
 * server (lib/Domain/Expiry.php) from the dates the documents themselves print; nothing is guessed.
 * Browser: PF.views.expiry. Node: require() gives the strings and the pure helpers (tests/frontend/expiry.test.js). */
(function (root) {
  'use strict';
  var EX = {};

  EX.STRINGS = {
    en: {
      sub_expiry: 'Expiry', nvd_expiry: 'Identity cards, licences and policies before they run out',
      ex_title: 'Expiry wallet', ex_sub: 'Your identity card, passport, licence, health card, vehicle papers and policies - the dates printed on them, counted down. Only dates written on the documents count.',
      ex_tracked: 'tracked expiries', ex_urgent: 'expired or within 30 days', ex_soon90: 'within 90 days', ex_kinds: 'kinds of document',
      ex_next: 'Next to expire', ex_in_days: 'in {n} days', ex_tomorrow: 'tomorrow', ex_today: 'today', ex_expired_since: 'expired {n} days ago',
      ex_until: 'expires {d}', ex_issued: 'issued {d}', ex_open_doc: 'Open the document', ex_calendar: 'Add to calendar (.ics)',
      ex_cat_identity: 'Identity document', ex_cat_vehicle: 'Vehicle', ex_cat_insurance: 'Insurance', ex_cat_other: 'Other document',
      ex_renew_identity: 'Renew before it runs out: your municipality or passport office has the official steps and waiting times.',
      ex_renew_vehicle: 'Renew before it runs out: inspection and tax have fixed official deadlines - check the papers from your authority.',
      ex_renew_insurance: 'Renew before it runs out: an expired policy leaves a gap with no cover. Your insurer confirms the new term in writing.',
      ex_renew_other: 'Renew before it runs out - the document itself says who issues the new one.',
      ex_superseded: 'superseded by a newer document', ex_all: 'All', ex_months_title: 'The next 12 months',
      ex_note: 'Dates are read from your documents. Paperflow never renews anything for you - and always check the official renewal steps.',
      ex_empty: 'No expiry dates found yet', ex_empty_text: 'Scan or upload your identity card, passport, driving licence, vehicle registration or a policy. Paperflow reads the expiry date printed on it and counts down from there.',
      ex_stale: 'older document'
    },
    de: {
      sub_expiry: 'Ablauf', nvd_expiry: 'Ausweis, Führerschein und Policen, bevor sie ablaufen',
      ex_title: 'Ablauf-Wallet', ex_sub: 'Dein Ausweis, Reisepass, Führerschein, deine Gesundheitskarte, Fahrzeugpapiere und Policen - die darauf gedruckten Daten, mit Countdown. Es zählen nur Daten, die auf den Dokumenten stehen.',
      ex_tracked: 'erfasste Abläufe', ex_urgent: 'abgelaufen oder in 30 Tagen', ex_soon90: 'innerhalb von 90 Tagen', ex_kinds: 'Dokumentarten',
      ex_next: 'Läuft als Nächstes ab', ex_in_days: 'in {n} Tagen', ex_tomorrow: 'morgen', ex_today: 'heute', ex_expired_since: 'vor {n} Tagen abgelaufen',
      ex_until: 'läuft ab am {d}', ex_issued: 'ausgestellt am {d}', ex_open_doc: 'Dokument öffnen', ex_calendar: 'Zum Kalender (.ics)',
      ex_cat_identity: 'Ausweisdokument', ex_cat_vehicle: 'Fahrzeug', ex_cat_insurance: 'Versicherung', ex_cat_other: 'Anderes Dokument',
      ex_renew_identity: 'Vor dem Ablauf erneuern: Bürgeramt oder Passbehörde haben die offiziellen Schritte und Wartezeiten.',
      ex_renew_vehicle: 'Vor dem Ablauf erneuern: HU und Steuer haben feste Fristen - lies die Unterlagen deiner Behörde.',
      ex_renew_insurance: 'Vor dem Ablauf erneuern: Eine abgelaufene Police hinterlässt eine Lücke ohne Schutz. Der Versicherer bestätigt die neue Laufzeit schriftlich.',
      ex_renew_other: 'Vor dem Ablauf erneuern - das Dokument selbst sagt, wer das neue ausstellt.',
      ex_superseded: 'durch ein neueres Dokument ersetzt', ex_all: 'Alle', ex_months_title: 'Die nächsten 12 Monate',
      ex_note: 'Daten werden aus deinen Dokumenten gelesen. Paperflow erneuert nichts für dich - prüfe immer die offiziellen Schritte.',
      ex_empty: 'Noch keine Ablaufdaten gefunden', ex_empty_text: 'Scanne oder lade Ausweis, Reisepass, Führerschein, Fahrzeugschein oder eine Police hoch. Paperflow liest das gedruckte Ablaufdatum und zählt von dort abwärts.',
      ex_stale: 'älteres Dokument'
    },
    it: {
      sub_expiry: 'Scadenze', nvd_expiry: 'Carta d’identità, patente e polizze prima che scadano',
      ex_title: 'Portafoglio scadenze', ex_sub: 'Carta d’identità, passaporto, patente, tessera sanitaria, documenti del veicolo e polizze: le date stampate su di essi, con il conto alla rovescia. Contano solo le date scritte sui documenti.',
      ex_tracked: 'scadenze seguite', ex_urgent: 'scadute o entro 30 giorni', ex_soon90: 'entro 90 giorni', ex_kinds: 'tipi di documento',
      ex_next: 'Scade per primo', ex_in_days: 'tra {n} giorni', ex_tomorrow: 'domani', ex_today: 'oggi', ex_expired_since: 'scaduto da {n} giorni',
      ex_until: 'scade il {d}', ex_issued: 'rilasciato il {d}', ex_open_doc: 'Apri il documento', ex_calendar: 'Aggiungi al calendario (.ics)',
      ex_cat_identity: 'Documento d’identità', ex_cat_vehicle: 'Veicolo', ex_cat_insurance: 'Assicurazione', ex_cat_other: 'Altro documento',
      ex_renew_identity: 'Rinnova prima della scadenza: Comune o ufficio passaporti hanno passi ufficiali e tempi di attesa.',
      ex_renew_vehicle: 'Rinnova prima della scadenza: revisione e bollo hanno scadenze ufficiali fisse - controlla i documenti dell’ente.',
      ex_renew_insurance: 'Rinnova prima della scadenza: una polizza scaduta lascia un vuoto senza copertura. L’assicuratore conferma il nuovo periodo per iscritto.',
      ex_renew_other: 'Rinnova prima della scadenza: il documento stesso dice chi rilascia il nuovo.',
      ex_superseded: 'sostituito da un documento più recente', ex_all: 'Tutti', ex_months_title: 'I prossimi 12 mesi',
      ex_note: 'Le date sono lette dai tuoi documenti. Paperflow non rinnova nulla per te: verifica sempre i passi ufficiali di rinnovo.',
      ex_empty: 'Nessuna scadenza trovata finora', ex_empty_text: 'Scansione o carica carta d’identità, passaporto, patente, libretto di circolazione o una polizza. Paperflow legge la data di scadenza stampata e conta da lì.',
      ex_stale: 'documento precedente'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  EX.CATEGORIES = ['identity', 'vehicle', 'insurance', 'other'];
  EX.ICONS = { identity: 'id', vehicle: 'car', insurance: 'shield', other: 'file' };

  EX.bucket = function (daysLeft) {
    daysLeft = +daysLeft || 0;
    return daysLeft < 0 ? 'expired' : (daysLeft <= 30 ? 'critical' : (daysLeft <= 90 ? 'soon' : 'ok'));
  };

  /** ring offsets for a share of time left: empty at 0, full at 1 */
  EX.ring = function (remaining, r) {
    var circ = 2 * Math.PI * r, f = Math.max(0, Math.min(1, +remaining || 0));
    return { circ: circ, off: circ * (1 - f) };
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /** '2027-01-05' -> '20270105' for iCalendar all-day dates */
  EX.icsDate = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? m[1] + m[2] + m[3] : '';
  };

  EX.icsStamp = function (d) {
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  };

  function escIcs(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }

  /** one all-day calendar event (with 30-day and 7-day alarms) for an expiry item; '' without a valid date */
  EX.icsFor = function (item, summary, stamp) {
    var day = EX.icsDate(item && item.end);
    if (!day) { return ''; }
    var uid = 'paperflow-expiry-' + (item.id != null ? item.id : 'x') + '-' + day + '@paperflow';
    var alarms = [30, 7].map(function (days) {
      return ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escIcs(summary), 'TRIGGER:-P' + days + 'D', 'END:VALARM'].join('\r\n');
    }).join('\r\n');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paperflow//Expiry//EN', 'BEGIN:VEVENT',
      'UID:' + uid, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day, 'SUMMARY:' + escIcs(summary), alarms,
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  };

  /** the next 12 calendar months from today, with the live (not superseded) expiries falling in each */
  EX.months = function (items, today) {
    var out = [], base = String(today || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(base)) { return out; }
    var y = +base.slice(0, 4), m = +base.slice(5, 7);
    for (var i = 0; i < 12; i++) {
      var mm = m + i, yy = y + Math.floor((mm - 1) / 12), mo = ((mm - 1) % 12) + 1;
      var key = yy + '-' + pad(mo);
      var inMonth = (items || []).filter(function (it) { return !it.superseded && String(it.end || '').slice(0, 7) === key; });
      out.push({ key: key, year: yy, month: mo, count: inMonth.length, urgent: inMonth.filter(function (it) { return it.daysLeft <= 30; }).length });
    }
    return out;
  };

  /** live items split for the view: current first (server order), superseded last */
  EX.split = function (items) {
    var live = [], old = [];
    (items || []).forEach(function (it) { (it.superseded ? old : live).push(it); });
    return { live: live, old: old };
  };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(EX.STRINGS).forEach(function (l) { Object.assign(S[l], EX.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the view */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = EX; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };

  function ringSvg(remaining, status) {
    var R = 34, g = EX.ring(remaining, R);
    var s = PF.svg('svg', { viewBox: '0 0 84 84', class: 'pf-ring s-' + status, 'aria-hidden': 'true' });
    s.appendChild(PF.svg('circle', { cx: 42, cy: 42, r: R, class: 'pf-ring-bg', 'stroke-width': 8, fill: 'none' }));
    var arc = PF.svg('circle', { cx: 42, cy: 42, r: R, class: 'pf-ring-fg', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round', transform: 'rotate(-90 42 42)', 'stroke-dasharray': g.circ + ' ' + g.circ, 'stroke-dashoffset': String(g.off) });
    s.appendChild(arc);
    return s;
  }

  function daysWord(it) {
    if (it.daysLeft < 0) { return t('ex_expired_since', { n: -it.daysLeft }); }
    if (it.daysLeft === 0) { return t('ex_today'); }
    if (it.daysLeft === 1) { return t('ex_tomorrow'); }
    return t('ex_in_days', { n: it.daysLeft });
  }

  function downloadIcs(it) {
    var summary = t('ex_cat_' + (it.category || 'other')) + (it.title ? ': ' + it.title : '');
    var ics = EX.icsFor(it, summary, EX.icsStamp(new Date()));
    if (!ics) { return; }
    var url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    var a = h('a', { href: url, download: 'paperflow-expiry-' + (it.id != null ? it.id : 'doc') + '.ics' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function card(it, c, i) {
    var big = h('b', { class: 'pf-ring-n', text: '0' });
    var name = it.title || it.correspondent || '';
    var actions = h('div', { class: 'pf-exp-actions' });
    if (it.id != null) {
      actions.appendChild(h('a', { class: 'pf-btn pf-btn-s', href: '#doc/' + it.id }, PF.icon('open', 14), t('ex_open_doc')));
    }
    actions.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { downloadIcs(it); } }, PF.icon('calendar', 14), t('ex_calendar')));
    var rows = h('div', { class: 'pf-exp-body' },
      h('span', { class: 'pf-exp-cat' }, PF.icon(EX.ICONS[it.category] || 'file', 15), ' ', t('ex_cat_' + (it.category || 'other')),
        it.superseded ? h('span', { class: 'pf-exp-sup', text: t('ex_superseded') }) : null),
      h('b', { class: 'pf-exp-name', text: name }),
      h('span', { class: 'pf-exp-until' }, t('ex_until', { d: PF.date(it.end) }), ' · ', h('strong', { text: daysWord(it) })),
      it.date ? h('span', { class: 'pf-muted', text: t('ex_issued', { d: PF.date(it.date) }) }) : null,
      it.amount != null ? h('span', { class: 'pf-muted', text: PF.money(it.amount, it.currency || 'EUR') }) : null,
      h('p', { class: 'pf-exp-renew', text: t('ex_renew_' + (it.category || 'other')) }));
    var el = h('article', { class: 'pf-exp-card s-' + it.status + (it.superseded ? ' superseded' : ''), style: { animationDelay: (i * 70) + 'ms' } },
      h('div', { class: 'pf-ring-wrap' }, ringSvg(it.remaining, it.status), h('span', { class: 'pf-ring-c' }, big, h('small', { text: it.daysLeft < 0 ? t('war_expired') : t('war_days') }))),
      rows, actions);
    PF.countUp(big, Math.abs(it.daysLeft));
    return el;
  }

  PF.views.expiry = function (main, c) {
    main.appendChild(c.section(t('ex_title'), t('ex_sub')));
    var host = h('div', { class: 'pf-exp' });
    main.appendChild(host);
    var sk = PF.skeleton ? PF.skeleton(host, 1) : null;
    PF.api('GET', '/api/expiries').then(function (r) {
      if (sk) { sk.remove(); }
      var parts = EX.split(r.items || []);
      if (!parts.live.length && !parts.old.length) {
        host.appendChild(h('div', { class: 'pf-empty' }, c.emptyArt('id'), h('h3', { text: t('ex_empty') }), h('p', { class: 'pf-sub', text: t('ex_empty_text') }),
          h('a', { class: 'pf-btn pf-btn-primary', href: '#inbox' }, PF.icon('inbox', 16), ' ', t('nav_inbox'))));
        return;
      }
      var cnt = r.counts || {};
      var kinds = {};
      parts.live.forEach(function (it) { kinds[it.category || 'other'] = true; });
      PF.kpis(host, [
        { icon: 'id', value: parts.live.length, label: t('ex_tracked') },
        { icon: 'bell', value: (cnt.expired || 0) + (cnt.critical || 0), label: t('ex_urgent'), cls: (cnt.expired || cnt.critical) ? 'alarm' : '' },
        { icon: 'clock', value: (cnt.critical || 0) + (cnt.soon || 0), label: t('ex_soon90'), cls: cnt.soon ? 'hot' : '' },
        { icon: 'file', value: Object.keys(kinds).length, label: t('ex_kinds') }
      ]);

      if (r.next) {
        var nx = r.next;
        var nxBig = h('b', { class: 'pf-ring-n', text: '0' });
        host.appendChild(h('section', { class: 'pf-card pf-exp-hero s-' + nx.status },
          h('div', { class: 'pf-ring-wrap pf-exp-heroring' }, ringSvg(nx.remaining, nx.status), h('span', { class: 'pf-ring-c' }, nxBig, h('small', { text: nx.daysLeft < 0 ? t('war_expired') : t('war_days') }))),
          h('div', { class: 'pf-exp-herotxt' },
            h('span', { class: 'pf-exp-next-l' }, PF.icon('clock', 15), ' ', t('ex_next')),
            h('h3', { text: (nx.title || nx.correspondent || '') + ' · ' + t('ex_cat_' + (nx.category || 'other')) }),
            h('p', { class: 'pf-exp-until' }, t('ex_until', { d: PF.date(nx.end) }), ' · ', h('strong', { text: daysWord(nx) })),
            h('p', { class: 'pf-exp-renew', text: t('ex_renew_' + (nx.category || 'other')) }),
            h('div', { class: 'pf-exp-actions' },
              nx.id != null ? h('a', { class: 'pf-btn pf-btn-primary pf-btn-s', href: '#doc/' + nx.id }, PF.icon('open', 14), t('ex_open_doc')) : null,
              h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { downloadIcs(nx); } }, PF.icon('calendar', 14), t('ex_calendar'))))));
        PF.countUp(nxBig, Math.abs(nx.daysLeft));
        if (!(cnt.expired || cnt.critical) && PF.confetti) { PF.confetti(null, null, 50); }
      }

      var months = EX.months(r.items || [], r.today || new Date().toISOString().slice(0, 10));
      var maxN = Math.max.apply(null, months.map(function (m) { return m.count; }).concat([1]));
      var strip = h('div', { class: 'pf-exp-months', role: 'img', 'aria-label': t('ex_months_title') });
      months.forEach(function (m, i) {
        var label = new Intl.DateTimeFormat(PF.lang === 'de' ? 'de-DE' : (PF.lang === 'it' ? 'it-IT' : 'en-GB'), { month: 'short' }).format(new Date(m.year, m.month - 1, 1));
        strip.appendChild(h('span', { class: 'pf-exp-month' + (m.count ? ' hot' : '') + (m.urgent ? ' urgent' : ''), title: label + ' ' + m.year + ': ' + m.count, style: { animationDelay: (i * 40) + 'ms' } },
          h('b', { class: 'pf-exp-month-n', text: m.count ? String(m.count) : '' }),
          h('i', { style: { height: Math.max(8, 100 * m.count / maxN) + '%' } }), h('em', { text: label })));
      });
      host.appendChild(h('section', { class: 'pf-card' }, h('h3', { class: 'pf-exp-h', text: t('ex_months_title') }), strip));

      var filter = 'all';
      var gridHost = h('div');
      var draw = function () {
        gridHost.innerHTML = '';
        var grid = h('div', { class: 'pf-exp-grid' });
        var shown = parts.live.filter(function (it) { return filter === 'all' || (it.category || 'other') === filter; });
        shown.forEach(function (it, i) { grid.appendChild(card(it, c, i)); });
        gridHost.appendChild(grid);
        if (parts.old.length && filter === 'all') {
          var oldWrap = h('div', { class: 'pf-exp-old' }, h('h3', { text: t('ex_stale') }));
          var og = h('div', { class: 'pf-exp-grid' });
          parts.old.forEach(function (it, i) { og.appendChild(card(it, c, i)); });
          oldWrap.appendChild(og);
          gridHost.appendChild(oldWrap);
        }
      };
      var chips = h('div', { class: 'pf-chips pf-exp-chips' });
      var mkChip = function (key, label) {
        var b = h('button', { type: 'button', class: 'pf-chip' + (key === filter ? ' on' : ''), 'aria-pressed': key === filter ? 'true' : 'false', text: label, onclick: function () {
          filter = key;
          Array.prototype.forEach.call(chips.children, function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
          b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
          draw();
        } });
        return b;
      };
      chips.appendChild(mkChip('all', t('ex_all')));
      EX.CATEGORIES.forEach(function (k) { if (kinds[k]) { chips.appendChild(mkChip(k, t('ex_cat_' + k))); } });
      host.appendChild(chips);
      host.appendChild(gridHost);
      draw();
      host.appendChild(h('p', { class: 'pf-muted pf-exp-note', text: t('ex_note') }));
    }).catch(c.fail);
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = EX; }
})(typeof window !== 'undefined' ? window : globalThis);
