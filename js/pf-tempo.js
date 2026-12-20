/* Paperflow - Tempo (Insights > Tempo): how fast paper gets off your desk. For every filed document it measures the time from
 * arrival (createdAt) to filing (filedAt), shows the median per month for the last 12 months, the senders whose paper
 * takes longest, and what is still waiting right now. Computed in the browser from the slim document index (/api/index);
 * no extra server state. Browser: PF.views.tempo. Node: require() gives the strings and the pure helpers (tests/frontend/tempo.test.js). */
(function (root) {
  'use strict';
  var TM = {};
  var DAY = 86400;

  TM.STRINGS = {
    en: {
      sub_tempo: 'Tempo', nvd_tempo: 'How fast your paper gets filed, month by month',
      tm_title: 'Tempo', tm_sub: 'From arrival to filed: how long your documents wait. A low median means paper leaves your desk quickly.',
      tm_k_median: 'median time to filing', tm_k_month: 'this month', tm_k_waiting: 'waiting right now', tm_k_oldest: 'oldest waiting',
      tm_months: 'Median days to filing per month', tm_slow: 'Senders that take longest', tm_waiting: 'Waiting right now',
      tm_docs: '{n} documents', tm_doc1: '1 document', tm_none: 'None', tm_nofiled: 'No filed documents in this month', tm_noslow: 'No sender with more than one filed document yet',
      tm_none_waiting: 'Nothing is waiting - the desk is clear', tm_open: 'to review', tm_since: 'since {d}',
      tm_dur_h: '{h} h', tm_dur_d: '{d} days', tm_dur_d1: '1 day', tm_under: 'under a day',
      tm_oldest_doc: 'since {d}', tm_empty: 'Nothing to measure yet', tm_empty_text: 'Once documents are filed, Tempo shows how many days they waited from arrival to filing.',
      tm_hint: 'Measured from the moment a document arrived to the moment it was filed. Documents still to review count as waiting.'
    },
    de: {
      sub_tempo: 'Tempo', nvd_tempo: 'Wie schnell dein Papier abgelegt wird, Monat für Monat',
      tm_title: 'Tempo', tm_sub: 'Von der Ankunft bis zum Ablegen: wie lange deine Dokumente warten. Ein niedriger Median heißt, dass Papier schnell vom Tisch kommt.',
      tm_k_median: 'Median bis zum Ablegen', tm_k_month: 'diesen Monat', tm_k_waiting: 'warten gerade', tm_k_oldest: 'ältestes Warten',
      tm_months: 'Median Tage bis zum Ablegen pro Monat', tm_slow: 'Absender, die am längsten brauchen', tm_waiting: 'Wartet gerade',
      tm_docs: '{n} Dokumente', tm_doc1: '1 Dokument', tm_none: 'Leer', tm_nofiled: 'Keine abgelegten Dokumente in diesem Monat', tm_noslow: 'Noch kein Absender mit mehr als einem abgelegten Dokument',
      tm_none_waiting: 'Nichts wartet – der Tisch ist frei', tm_open: 'zu prüfen', tm_since: 'seit {d}',
      tm_dur_h: '{h} Std', tm_dur_d: '{d} Tage', tm_dur_d1: '1 Tag', tm_under: 'unter einem Tag',
      tm_oldest_doc: 'seit {d}', tm_empty: 'Noch nichts zu messen', tm_empty_text: 'Sobald Dokumente abgelegt sind, zeigt Tempo, wie viele Tage sie von der Ankunft bis zum Ablegen gewartet haben.',
      tm_hint: 'Gemessen vom Eingang eines Dokuments bis zum Ablegen. Dokumente, die noch zu prüfen sind, zählen als wartend.'
    },
    it: {
      sub_tempo: 'Tempo', nvd_tempo: 'Quanto in fretta archivi le carte, mese per mese',
      tm_title: 'Tempo', tm_sub: 'Dall\'arrivo all\'archiviazione: quanto aspettano i tuoi documenti. Una mediana bassa significa che le carte lasciano presto la scrivania.',
      tm_k_median: 'mediana fino all\'archivio', tm_k_month: 'questo mese', tm_k_waiting: 'in attesa ora', tm_k_oldest: 'attesa più lunga',
      tm_months: 'Mediana dei giorni all\'archivio per mese', tm_slow: 'Mittenti che richiedono più tempo', tm_waiting: 'In attesa ora',
      tm_docs: '{n} documenti', tm_doc1: '1 documento', tm_none: 'Vuoto', tm_nofiled: 'Nessun documento archiviato in questo mese', tm_noslow: 'Ancora nessun mittente con più di un documento archiviato',
      tm_none_waiting: 'Niente in attesa – la scrivania è libera', tm_open: 'da controllare', tm_since: 'dal {d}',
      tm_dur_h: '{h} h', tm_dur_d: '{d} giorni', tm_dur_d1: '1 giorno', tm_under: 'meno di un giorno',
      tm_oldest_doc: 'dal {d}', tm_empty: 'Ancora niente da misurare', tm_empty_text: 'Appena i documenti vengono archiviati, Tempo mostra quanti giorni hanno aspettato dall\'arrivo all\'archivio.',
      tm_hint: 'Misurato dal momento in cui il documento arriva al momento in cui viene archiviato. I documenti ancora da controllare contano come in attesa.'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(TM.STRINGS).forEach(function (l) { Object.assign(S[l], TM.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the numbers */
  function median(nums) {
    if (!nums.length) { return null; }
    var v = nums.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  TM.median = median;

  /* last 12 months (YYYY-MM) ending with the month of today */
  TM.months = function (today) {
    var out = [], y = +today.slice(0, 4), m = +today.slice(5, 7);
    for (var i = 11; i >= 0; i--) {
      var mm = m - i, yy = y;
      while (mm <= 0) { mm += 12; yy--; }
      out.push(yy + '-' + (mm < 10 ? '0' : '') + mm);
    }
    return out;
  };

  /* wrap a unix timestamp in seconds to an ISO date (UTC) */
  function isoOf(sec) {
    var d = new Date(Number(sec) * 1000);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
  TM.isoOf = isoOf;

  TM.build = function (docs, today) {
    var filed = [], open = [], bySender = {}, slow = [];
    (docs || []).forEach(function (d) {
      var created = Number(d.createdAt), filedAt = Number(d.filedAt);
      var hasCreated = isFinite(created) && created > 0;
      if (isFinite(filedAt) && filedAt > 0 && hasCreated && filedAt >= created) {
        var days = (filedAt - created) / DAY;
        var month = isoOf(filedAt).slice(0, 7);
        var rec = { id: d.id, correspondent: String(d.correspondent || '').replace(/\s+/g, ' ').trim(), days: days, month: month, created: created, filedAt: filedAt };
        filed.push(rec);
        var key = rec.correspondent.toLowerCase();
        if (key) {
          if (!bySender[key]) { bySender[key] = { name: rec.correspondent, count: 0, waits: [] }; slow.push(bySender[key]); }
          bySender[key].count++;
          bySender[key].waits.push(days);
        }
      } else if (d.status === 'review' && hasCreated) {
        var nowSec = Date.parse(today + 'T00:00:00Z') / 1000;
        open.push({ id: d.id, correspondent: String(d.correspondent || '').replace(/\s+/g, ' ').trim(), name: d.name || '', waiting: Math.max(0, (nowSec - created) / DAY), since: isoOf(created) });
      }
    });
    var allWaits = filed.map(function (r) { return r.days; });
    var monthKey = today.slice(0, 7);
    var thisMonth = filed.filter(function (r) { return r.month === monthKey; }).map(function (r) { return r.days; });
    var months = TM.months(today).map(function (m) {
      var w = filed.filter(function (r) { return r.month === m; }).map(function (r) { return r.days; });
      return { month: m, count: w.length, median: median(w) };
    });
    var senders = slow.map(function (s) { return { name: s.name, count: s.count, median: median(s.waits) }; })
      .filter(function (s) { return s.count >= 2; })
      .sort(function (a, b) { return b.median - a.median || b.count - a.count; });
    open.sort(function (a, b) { return b.waiting - a.waiting; });
    return {
      filedCount: filed.length,
      openCount: open.length,
      stats: {
        median: median(allWaits),
        thisMonth: median(thisMonth),
        thisMonthCount: thisMonth.length,
        oldest: open.length ? open[0] : null
      },
      months: months,
      senders: senders,
      open: open
    };
  };

  /* ------------------------------------------------------------------ UI */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = TM; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var locale = function () { return PF.lang === 'de' ? 'de-DE' : (PF.lang === 'it' ? 'it-IT' : 'en-GB'); };

  function num(v) { return Math.round(v * 10) / 10; }
  function durText(days) {
    if (days === null || days === undefined) { return '–'; }
    if (days < 1) { return t('tm_under'); }
    if (days < 2) { return t('tm_dur_d1'); }
    return t('tm_dur_d', { d: Math.round(days) });
  }
  TM.durText = durText;
  var fmtMonth = function (ym) { return new Intl.DateTimeFormat(locale(), { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z')); };
  var fmtDate = function (iso) { return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')); };

  function kpi(value, label, cls) {
    var el = h('div', { class: 'pf-tm-k ' + (cls || '') }, h('b', { class: 'pf-tm-kn', text: value == null ? '–' : String(value) }), h('span', { text: label }));
    return el;
  }

  PF.views.tempo = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-tm' });
    host.appendChild(box);
    box.appendChild(c.section(t('tm_title'), t('tm_sub')));
    var body = h('div', { class: 'pf-tm-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    PF.api('GET', '/api/index').then(function (r) {
      var today = (c.today && c.today()) || new Date().toISOString().slice(0, 10);
      draw(body, TM.build(r.docs || [], today));
    }).catch(c.fail);
  };

  function draw(body, B) {
    body.innerHTML = '';
    if (!B.filedCount && !B.openCount) {
      body.appendChild(h('section', { class: 'pf-card pf-empty' }, h('h3', { text: t('tm_empty') }), h('p', { class: 'pf-muted', text: t('tm_empty_text') })));
      return;
    }
    var st = B.stats, ol = st.oldest;
    body.appendChild(h('div', { class: 'pf-tm-kpis' },
      kpi(durText(st.median), t('tm_k_median'), 'med'),
      kpi(durText(st.thisMonth), t('tm_k_month') + (st.thisMonthCount ? ' · ' + t('tm_docs', { n: st.thisMonthCount }) : ''), 'month'),
      kpi(B.openCount, t('tm_k_waiting'), B.openCount ? 'wait' : 'ok'),
      kpi(ol ? durText(ol.waiting) : t('tm_none'), t('tm_k_oldest'), 'old')));

    /* month bars */
    var maxV = 0;
    B.months.forEach(function (m) { if (m.median !== null && m.median > maxV) { maxV = m.median; } });
    var chart = h('section', { class: 'pf-card pf-tm-chart' }, h('h3', { text: t('tm_months') }));
    var bars = h('div', { class: 'pf-tm-bars', role: 'img', 'aria-label': t('tm_months') });
    B.months.forEach(function (m) {
      var title = fmtMonth(m.month) + ': ' + (m.median === null ? t('tm_nofiled') : durText(m.median) + ' · ' + t('tm_docs', { n: m.count }));
      var barWrap = h('div', { class: 'pf-tm-barw', title: title },
        h('div', { class: 'pf-tm-barcol' }, m.median !== null
          ? h('i', { class: 'pf-tm-bar', style: { height: Math.max(6, Math.round(100 * m.median / (maxV || 1))) + '%' } })
          : h('i', { class: 'pf-tm-bar none' })),
        h('span', { class: 'pf-tm-barlab', text: fmtMonth(m.month) }),
        m.median !== null ? h('em', { class: 'pf-tm-barval', text: num(m.median) + 'd' }) : null);
      bars.appendChild(barWrap);
    });
    chart.appendChild(bars);
    body.appendChild(chart);

    var grid = h('div', { class: 'pf-tm-grid' });

    /* slowest senders */
    var slow = h('section', { class: 'pf-card pf-tm-slow' }, h('h3', { text: t('tm_slow') }));
    if (!B.senders.length) {
      slow.appendChild(h('p', { class: 'pf-muted', text: t('tm_noslow') }));
    } else {
      B.senders.slice(0, 6).forEach(function (s, i) {
        slow.appendChild(h('a', { class: 'pf-tm-row', href: '#c/' + encodeURIComponent(s.name) },
          h('span', { class: 'pf-tm-rank', text: String(i + 1) }),
          h('span', { class: 'pf-tm-name', text: s.name }),
          h('span', { class: 'pf-tm-cnt', text: t('tm_docs', { n: s.count }) }),
          h('b', { class: 'pf-tm-val', text: durText(s.median) })));
      });
    }
    grid.appendChild(slow);

    /* waiting right now */
    var wait = h('section', { class: 'pf-card pf-tm-wait' }, h('h3', { text: t('tm_waiting') }));
    if (!B.open.length) {
      wait.appendChild(h('p', { class: 'pf-muted', text: t('tm_none_waiting') }));
    } else {
      B.open.slice(0, 8).forEach(function (o) {
        wait.appendChild(h('a', { class: 'pf-tm-row', href: '#doc/' + o.id },
          h('span', { class: 'pf-tm-dot', 'aria-hidden': 'true' }),
          h('span', { class: 'pf-tm-name' }, o.correspondent || o.name || '–', h('small', { class: 'pf-muted', text: ' · ' + t('tm_open') + ' · ' + t('tm_since', { d: fmtDate(o.since) }) })),
          h('b', { class: 'pf-tm-val', text: durText(o.waiting) })));
      });
    }
    grid.appendChild(wait);
    body.appendChild(grid);

    body.appendChild(h('p', { class: 'pf-muted pf-tm-note', text: t('tm_hint') }));
  }
})(typeof window !== 'undefined' ? window : globalThis);
