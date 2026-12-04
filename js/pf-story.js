/* Paperflow - "Your Paperwork Year" story (PFStory): full-screen slides with one animated visual per kind, progress segments, tap / keys / swipe / hold-to-pause,
 * focus trap, reduced-motion fallback and a Share step that draws an anonymised 1080x1350 PNG on a canvas.
 * Self-contained, no dependencies, no build step. Browser: window.PFStory. Node: require() gives mount + the pure helpers (tests/frontend/mega-widgets.test.js).
 * Styles: css/pf-mega.css. Data shapes, events, translation keys: docs/dev/mega-ui.md */
(function (root) {
  'use strict';
  var doc = typeof document !== 'undefined' ? document : null;
  var ST = {};

  /* ------------------------------------------------------------------ strings */
  ST.STRINGS = {
    en: {
      st_aria: 'Your paperwork year', st_close: 'Close', st_prev: 'Previous slide', st_next: 'Next slide', st_pause: 'Pause', st_play: 'Play', st_progress: 'Slide {i} of {n}',
      st_k_intro: 'Your Paperwork Year', st_k_volume: 'Volume', st_k_hoursSaved: 'Time saved', st_k_money: 'Money', st_k_biggest: 'The big one', st_k_topSender: 'Top sender',
      st_k_busiestMonth: 'Busiest month', st_k_onTime: 'On time', st_k_savings: 'Savings', st_k_subscriptions: 'Subscriptions', st_k_funFact: 'Fun fact', st_k_outro: 'That is a wrap', st_k_share: 'Share',
      st_intro: 'Your Paperwork Year {year}', st_volume: 'You filed {n} documents', st_hoursSaved: 'Paperflow saved you about {h} hours', st_money: 'You paid {out} and received {in}',
      st_biggest: 'Your biggest document: {amount}', st_topSender: '{name} wrote to you most: {count} times', st_busiestMonth: '{month} was your busiest month', st_onTime: 'You paid {pct}% of your bills on time',
      st_savings: 'You found {amount} in savings', st_subscriptions: 'Your subscriptions changed by {delta} a year', st_funFact: 'Stacked up, your paperwork would be as tall as {height}', st_outro: 'Here is to a lighter year',
      st_hours_unit: 'hours', st_docs_unit: 'documents', st_in: 'In', st_out: 'Out', st_ended: 'ended', st_added: 'new', st_net: 'net per year', st_of_total: '{n} documents', st_peak: '{n} documents',
      st_share_title: 'Share your year', st_share_note: 'Only anonymised totals go on the picture. No names, no single amounts, no document titles.', st_share_pick: 'Choose what to show',
      st_share_btn: 'Share picture', st_share_back: 'Back', st_share_img_alt: 'Preview of the picture to share', st_share_none: 'Pick at least one fact to share',
      st_f_docs: 'documents filed', st_f_hours: 'hours saved', st_f_saved: 'found in savings', st_f_onTime: 'bills paid on time', st_f_busiest: 'busiest month', st_f_subs: 'subscriptions ended',
      st_img_title: 'My Paperwork Year', st_img_brand: 'Made with Paperflow', st_live_slide: '{i} of {n}: {text}'
    },
    de: {
      st_aria: 'Dein Papierkram-Jahr', st_close: 'Schließen', st_prev: 'Vorherige Folie', st_next: 'Nächste Folie', st_pause: 'Pause', st_play: 'Weiter', st_progress: 'Folie {i} von {n}',
      st_k_intro: 'Dein Papierkram-Jahr', st_k_volume: 'Menge', st_k_hoursSaved: 'Gesparte Zeit', st_k_money: 'Geld', st_k_biggest: 'Der Große', st_k_topSender: 'Top-Absender',
      st_k_busiestMonth: 'Stärkster Monat', st_k_onTime: 'Pünktlich', st_k_savings: 'Ersparnis', st_k_subscriptions: 'Abos', st_k_funFact: 'Fun Fact', st_k_outro: 'Geschafft', st_k_share: 'Teilen',
      st_intro: 'Dein Papierkram-Jahr {year}', st_volume: 'Du hast {n} Dokumente abgelegt', st_hoursSaved: 'Paperflow hat dir etwa {h} Stunden gespart', st_money: 'Du hast {out} bezahlt und {in} erhalten',
      st_biggest: 'Dein größtes Dokument: {amount}', st_topSender: '{name} hat dir am häufigsten geschrieben: {count} Mal', st_busiestMonth: '{month} war dein stärkster Monat', st_onTime: 'Du hast {pct} % deiner Rechnungen pünktlich bezahlt',
      st_savings: 'Du hast {amount} Ersparnis gefunden', st_subscriptions: 'Deine Abos haben sich um {delta} im Jahr verändert', st_funFact: 'Gestapelt wäre dein Papierkram so hoch wie {height}', st_outro: 'Auf ein leichteres Jahr',
      st_hours_unit: 'Stunden', st_docs_unit: 'Dokumente', st_in: 'Eingang', st_out: 'Ausgang', st_ended: 'beendet', st_added: 'neu', st_net: 'netto pro Jahr', st_of_total: '{n} Dokumente', st_peak: '{n} Dokumente',
      st_share_title: 'Teile dein Jahr', st_share_note: 'Auf dem Bild stehen nur anonymisierte Summen. Keine Namen, keine Einzelbeträge, keine Dokumenttitel.', st_share_pick: 'Wähle, was zu sehen sein soll',
      st_share_btn: 'Bild teilen', st_share_back: 'Zurück', st_share_img_alt: 'Vorschau des Bildes zum Teilen', st_share_none: 'Wähle mindestens eine Angabe zum Teilen',
      st_f_docs: 'Dokumente abgelegt', st_f_hours: 'Stunden gespart', st_f_saved: 'Ersparnis gefunden', st_f_onTime: 'Rechnungen pünktlich bezahlt', st_f_busiest: 'stärkster Monat', st_f_subs: 'Abos beendet',
      st_img_title: 'Mein Papierkram-Jahr', st_img_brand: 'Erstellt mit Paperflow', st_live_slide: '{i} von {n}: {text}'
    },
    it: {
      st_aria: 'Il tuo anno di scartoffie', st_close: 'Chiudi', st_prev: 'Slide precedente', st_next: 'Slide successiva', st_pause: 'Pausa', st_play: 'Riprendi', st_progress: 'Slide {i} di {n}',
      st_k_intro: 'Il tuo anno di scartoffie', st_k_volume: 'Quantità', st_k_hoursSaved: 'Tempo risparmiato', st_k_money: 'Soldi', st_k_biggest: 'Il più grande', st_k_topSender: 'Mittente top',
      st_k_busiestMonth: 'Mese più pieno', st_k_onTime: 'In tempo', st_k_savings: 'Risparmi', st_k_subscriptions: 'Abbonamenti', st_k_funFact: 'Curiosità', st_k_outro: 'Fatto', st_k_share: 'Condividi',
      st_intro: 'Il tuo anno di scartoffie {year}', st_volume: 'Hai archiviato {n} documenti', st_hoursSaved: 'Paperflow ti ha fatto risparmiare circa {h} ore', st_money: 'Hai pagato {out} e ricevuto {in}',
      st_biggest: 'Il tuo documento più grande: {amount}', st_topSender: '{name} ti ha scritto più di tutti: {count} volte', st_busiestMonth: '{month} è stato il mese più pieno', st_onTime: 'Hai pagato il {pct}% delle bollette in tempo',
      st_savings: 'Hai trovato {amount} di risparmi', st_subscriptions: 'I tuoi abbonamenti sono cambiati di {delta} all’anno', st_funFact: 'Impilate, le tue carte sarebbero alte come {height}', st_outro: 'A un anno più leggero',
      st_hours_unit: 'ore', st_docs_unit: 'documenti', st_in: 'Entrate', st_out: 'Uscite', st_ended: 'chiusi', st_added: 'nuovi', st_net: 'netto all’anno', st_of_total: '{n} documenti', st_peak: '{n} documenti',
      st_share_title: 'Condividi il tuo anno', st_share_note: 'Nell’immagine ci sono solo totali anonimi. Niente nomi, importi singoli o titoli di documenti.', st_share_pick: 'Scegli cosa mostrare',
      st_share_btn: 'Condividi immagine', st_share_back: 'Indietro', st_share_img_alt: 'Anteprima dell’immagine da condividere', st_share_none: 'Scegli almeno un dato da condividere',
      st_f_docs: 'documenti archiviati', st_f_hours: 'ore risparmiate', st_f_saved: 'di risparmi trovati', st_f_onTime: 'bollette pagate in tempo', st_f_busiest: 'mese più pieno', st_f_subs: 'abbonamenti chiusi',
      st_img_title: 'Il mio anno di scartoffie', st_img_brand: 'Creato con Paperflow', st_live_slide: '{i} di {n}: {text}'
    }
  };
  function fill(s, p) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] != null ? p[k] : m; }); }
  ST.mkL = function (ext, lang) {
    return function (k, p) {
      var v = typeof ext === 'function' ? ext(k, p) : null;
      if (v == null || v === k) { v = fill((ST.STRINGS[lang] && ST.STRINGS[lang][k]) || ST.STRINGS.en[k] || k, p); }
      return v;
    };
  };
  ST.LOCALE = { en: 'en-GB', de: 'de-DE', it: 'it-IT' };

  /* ------------------------------------------------------------------ pure: navigation state machine */
  ST.DEFAULT_MS = 6200;
  /* n = number of steps (slides + share step). dur[i] = ms the step stays (0 = until the user moves on) */
  ST.initState = function (n, dur) { return { i: 0, n: Math.max(0, n | 0), p: 0, paused: false, closed: false, ended: false, dur: dur || [] }; };
  function copy(s, o) { var r = {}; Object.keys(s).forEach(function (k) { r[k] = s[k]; }); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }
  ST.reduce = function (s, a) {
    if (s.closed && a.type !== 'reset') { return s; }
    switch (a.type) {
      case 'next': return s.i < s.n - 1 ? copy(s, { i: s.i + 1, p: 0, ended: false }) : copy(s, { p: s.dur[s.i] ? 1 : s.p, ended: true });
      case 'prev': return s.i > 0 ? copy(s, { i: s.i - 1, p: 0, ended: false }) : copy(s, { p: 0 });
      case 'go': return copy(s, { i: Math.max(0, Math.min(s.n - 1, a.i | 0)), p: 0, ended: false });
      case 'tick': {
        var d = s.dur[s.i];
        if (s.paused || !d || s.ended) { return s; }
        var p = s.p + (a.dt || 0) / d;
        return p >= 1 ? ST.reduce(s, { type: 'next' }) : copy(s, { p: p });
      }
      case 'pause': return s.paused ? s : copy(s, { paused: true });
      case 'resume': return s.paused ? copy(s, { paused: false }) : s;
      case 'close': return copy(s, { closed: true });
      case 'reset': return ST.initState(a.n != null ? a.n : s.n, a.dur || s.dur);
      default: return s;
    }
  };
  ST.tapZone = function (x, w) { return x < w * 0.3 ? 'prev' : 'next'; };
  /* swipe: dx/dy in px, dt in ms -> 'next' | 'prev' | 'close' | null */
  ST.swipe = function (dx, dy, dt) {
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (dt > 900) { return null; }
    if (ay > 90 && ay > ax * 1.5 && dy > 0) { return 'close'; }
    if (ax > 48 && ax > ay * 1.2) { return dx < 0 ? 'next' : 'prev'; }
    return null;
  };
  ST.keyAction = function (key) {
    return ({ ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', ArrowLeft: 'prev', ArrowUp: 'prev', PageUp: 'prev', Escape: 'close', Home: 'first', End: 'last', p: 'toggle', P: 'toggle' })[key] || null;
  };
  ST.durations = function (slides, ms, hasShare) {
    var d = slides.map(function (s) { return s.ms != null ? s.ms : (s.kind === 'outro' ? Math.round(ms * 1.2) : ms); });
    if (hasShare) { d.push(0); }
    return d;
  };

  /* ------------------------------------------------------------------ pure: share facts + layout */
  ST.FACTS = ['docs', 'hours', 'saved', 'onTime', 'busiest', 'subs'];
  ST.DEFAULT_TICKS = ['docs', 'hours', 'saved', 'onTime'];
  function find(slides, kind) { for (var i = 0; i < (slides || []).length; i++) { if (slides[i].kind === kind) { return slides[i]; } } return null; }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function firstNum() { for (var i = 0; i < arguments.length; i++) { var v = num(arguments[i]); if (v != null) { return v; } } return null; }
  ST.monthName = function (m, loc) { try { return new Intl.DateTimeFormat(loc || 'en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m, 1, 12))); } catch (e) { return String(m + 1); } };
  ST.fmtNum = function (n, loc, dec) { try { return new Intl.NumberFormat(loc || 'en-GB', { maximumFractionDigits: dec == null ? 0 : dec }).format(n); } catch (e) { return String(Math.round(n)); } };
  ST.fmtMoney = function (cents, loc, cur) { try { return new Intl.NumberFormat(loc || 'en-GB', { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: Math.abs(cents) >= 10000 ? 0 : 2, minimumFractionDigits: Math.abs(cents) >= 10000 || cents % 100 === 0 ? 0 : 2 }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(0) + ' ' + (cur || ''); } };
  /* the anonymised facts that may appear on the picture: [{id, value (display), label key, raw}] - totals only, never names or single amounts */
  ST.shareFacts = function (slides, totals, loc, cur) {
    totals = totals || {};
    var out = [], push = function (id, raw, value) { if (raw != null) { out.push({ id: id, raw: raw, value: value, labelKey: 'st_f_' + id }); } };
    var docs = firstNum(totals.docs, find(slides, 'volume') && find(slides, 'volume').chart && find(slides, 'volume').chart.count);
    if (docs != null && docs > 0) { push('docs', docs, ST.fmtNum(docs, loc)); }
    var hours = firstNum(totals.hoursSaved, find(slides, 'hoursSaved') && find(slides, 'hoursSaved').chart && find(slides, 'hoursSaved').chart.hours);
    if (hours != null && hours > 0) { push('hours', hours, ST.fmtNum(hours, loc, hours % 1 ? 1 : 0)); }
    var saved = firstNum(totals.savedCents, find(slides, 'savings') && find(slides, 'savings').chart && find(slides, 'savings').chart.cents);
    if (saved != null && saved > 0) { push('saved', saved, ST.fmtMoney(saved, loc, totals.currency || cur)); }
    var ot = firstNum(totals.onTimePct, find(slides, 'onTime') && find(slides, 'onTime').chart && find(slides, 'onTime').chart.pct);
    if (ot != null) { push('onTime', ot, Math.round(ot) + '%'); }
    var bm = find(slides, 'busiestMonth'), pk = bm && bm.chart && num(bm.chart.peak);
    if (pk != null && pk >= 0 && pk < 12) { push('busiest', pk, ST.monthName(pk, loc)); }
    var sb = find(slides, 'subscriptions'), rem = sb && sb.chart && num(sb.chart.removed);
    if (rem != null && rem > 0) { push('subs', rem, String(rem)); }
    return out;
  };
  ST.normTicks = function (ticks, facts) {
    var ids = facts.map(function (f) { return f.id; });
    if (Array.isArray(ticks)) { return ticks.filter(function (t) { return ids.indexOf(t) >= 0; }); }
    if (ticks && typeof ticks === 'object') { return ids.filter(function (id) { return ticks[id]; }); }
    return ST.DEFAULT_TICKS.filter(function (t) { return ids.indexOf(t) >= 0; });
  };
  /* layout of the 1080x1350 picture: title block on top, a grid of fact cards, brand footer. Everything stays inside the canvas and cards never overlap. */
  ST.shareLayout = function (n, W, H) {
    W = W || 1080; H = H || 1350;
    var pad = 72, top = 330, foot = 190, gap = 28, availH = H - top - foot, availW = W - pad * 2;
    var cols = n <= 1 ? 1 : 2, rows = Math.max(1, Math.ceil(n / cols)), cellH = Math.min(n <= 1 ? 520 : 360, Math.floor((availH - gap * (rows - 1)) / rows)), cellW = Math.floor((availW - gap * (cols - 1)) / cols);
    var gridH = rows * cellH + (rows - 1) * gap, y0 = top + Math.max(0, Math.floor((availH - gridH) / 2)), items = [];
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 ? n - r * cols : cols;
      var rowW = inRow * cellW + (inRow - 1) * gap, x0 = pad + Math.floor((availW - rowW) / 2);
      items.push({ x: x0 + c * (cellW + gap), y: y0 + r * (cellH + gap), w: cellW, h: cellH });
    }
    return { W: W, H: H, pad: pad, title: { x: pad, y: 150, w: availW }, footer: { x: pad, y: H - 96, w: availW }, items: items, cols: cols, rows: rows };
  };
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fit(ctx, text, maxW, size, weight, min) {
    var s = size; do { ctx.font = weight + ' ' + s + 'px ' + FONT; if (ctx.measureText(text).width <= maxW || s <= (min || 24)) { break; } s -= 4; } while (s > 0);
    return s;
  }
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  /* draws the picture: brand gradient, soft shapes, one card per ticked fact. o: {t, locale, totals, year, canvas} -> Promise<Blob> */
  ST.renderShareImage = function (slides, ticks, o) {
    o = o || {};
    var lang = o.lang || 'en', L = o.t ? (typeof o.t === 'function' && o.t.__mk ? o.t : ST.mkL(o.t, lang)) : ST.mkL(null, lang), loc = o.locale || ST.LOCALE[lang] || 'en-GB';
    var facts = ST.shareFacts(slides, o.totals, loc, o.currency), ids = ST.normTicks(ticks, facts), chosen = facts.filter(function (f) { return ids.indexOf(f.id) >= 0; });
    var lay = ST.shareLayout(chosen.length, 1080, 1350);
    var cv = o.canvas || (doc && doc.createElement('canvas'));
    if (!cv) { return Promise.reject(new Error('no canvas')); }
    cv.width = lay.W; cv.height = lay.H;
    var ctx = cv.getContext('2d');
    /* background */
    var g = ctx.createLinearGradient(0, 0, lay.W, lay.H); g.addColorStop(0, '#2a1d8f'); g.addColorStop(0.5, '#6d5bf4'); g.addColorStop(1, '#e0559c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, lay.W, lay.H);
    var rg = ctx.createRadialGradient(900, 160, 10, 900, 160, 520); rg.addColorStop(0, 'rgba(34,195,238,.55)'); rg.addColorStop(1, 'rgba(34,195,238,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, lay.W, lay.H);
    var rg2 = ctx.createRadialGradient(120, 1200, 10, 120, 1200, 560); rg2.addColorStop(0, 'rgba(244,114,182,.5)'); rg2.addColorStop(1, 'rgba(244,114,182,0)'); ctx.fillStyle = rg2; ctx.fillRect(0, 0, lay.W, lay.H);
    ctx.save(); ctx.globalAlpha = 0.09; ctx.fillStyle = '#fff';
    [[880, 1010, 0.28, 360], [150, 330, -0.35, 260], [960, 360, 0.5, 200]].forEach(function (p) { ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2]); rr(ctx, -p[3] / 2, -p[3] * 0.65, p[3], p[3] * 1.3, 28); ctx.fill(); ctx.restore(); });
    ctx.restore();
    /* title */
    ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = '600 38px ' + FONT; ctx.fillText((o.year ? String(o.year) : '').toUpperCase(), lay.title.x, lay.title.y);
    var ts = fit(ctx, L('st_img_title'), lay.title.w, 104, 800, 56); ctx.fillStyle = '#fff'; ctx.font = '800 ' + ts + 'px ' + FONT; ctx.fillText(L('st_img_title'), lay.title.x, lay.title.y + ts + 16);
    /* cards */
    chosen.forEach(function (f, i) {
      var b = lay.items[i];
      ctx.save(); ctx.shadowColor = 'rgba(10,8,50,.35)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20; ctx.fillStyle = 'rgba(255,255,255,.17)'; rr(ctx, b.x, b.y, b.w, b.h, 44); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 2; rr(ctx, b.x, b.y, b.w, b.h, 44); ctx.stroke();
      var inner = b.w - 72, vs = fit(ctx, f.value, inner, Math.min(150, Math.floor(b.h * 0.42)), 800, 40);
      ctx.fillStyle = '#fff'; ctx.font = '800 ' + vs + 'px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(f.value, b.x + 36, b.y + b.h / 2 + vs * 0.18);
      var lab = L(f.labelKey), ls = fit(ctx, lab, inner, 38, 600, 24); ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.font = '600 ' + ls + 'px ' + FONT; ctx.fillText(lab, b.x + 36, b.y + b.h / 2 + vs * 0.18 + ls + 22);
    });
    /* footer: brand mark */
    var fx = lay.footer.x, fy = lay.footer.y;
    [[-12, 0.45, 0], [-4, 0.7, 14], [4, 1, 28]].forEach(function (p, i) { ctx.save(); ctx.translate(fx + 26 + p[2] * 0.4, fy + 12); ctx.rotate((p[0] * Math.PI) / 180); ctx.fillStyle = 'rgba(255,255,255,' + p[1] + ')'; rr(ctx, -20, -26, 40, 52, 8); ctx.fill(); ctx.restore(); });
    ctx.fillStyle = '#fff'; ctx.font = '700 40px ' + FONT; ctx.fillText('Paperflow', fx + 86, fy + 22); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '500 30px ' + FONT; ctx.textAlign = 'right'; ctx.fillText(L('st_img_brand'), lay.W - lay.pad, fy + 20); ctx.textAlign = 'left';
    return new Promise(function (resolve, reject) { if (cv.toBlob) { cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('toBlob')); }, 'image/png'); } else { reject(new Error('toBlob')); } });
  };

  /* ------------------------------------------------------------------ pure: visual helpers */
  ST.initials = function (name) { var w = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); };
  ST.hue = function (s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) % 360; } return h; };
  ST.stackSheets = function (n) { return n <= 0 ? 0 : Math.max(3, Math.min(26, Math.round(Math.log10(n + 1) * 9 + 2))); };
  ST.heat = function (values) { var mx = Math.max.apply(null, (values || []).concat([1])); return (values || []).map(function (v) { return Math.max(0, v) / mx; }); };
  ST.ease = function (p) { p = p < 0 ? 0 : (p > 1 ? 1 : p); return 1 - Math.pow(1 - p, 4); };
  ST.flowRatio = function (a, b) { var m = Math.max(a || 0, b || 0, 1); return [Math.max(0.06, (a || 0) / m), Math.max(0.06, (b || 0) / m)]; };

  /* ------------------------------------------------------------------ DOM helpers */
  function svgEl(tag, attrs) {
    var e = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) { e.setAttribute(k, attrs[k]); } });
    for (var i = 2; i < arguments.length; i++) { if (arguments[i]) { e.appendChild(arguments[i]); } }
    return e;
  }
  function el(tag, attrs) {
    var e = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { e.className = v; } else if (k === 'text') { e.textContent = v; }
        else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (s) { if (s.indexOf('-') >= 0) { e.style.setProperty(s, v[s]); } else { e.style[s] = v[s]; } }); }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { e.addEventListener(k.slice(2), v); }
        else { e.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) { app(e, arguments[i]); }
    return e;
  }
  function app(p, c) {
    if (c == null || c === false) { return p; }
    if (Array.isArray(c)) { c.forEach(function (x) { app(p, x); }); return p; }
    p.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    return p;
  }
  var ICONS = { close: 'M6 6l12 12M18 6L6 18', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', pause: 'M8 5v14M16 5v14', play: 'M7 4l13 8-13 8z', share: 'M12 16V4M7 9l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5', check: 'M5 12l5 5 9-11', arrowdown: 'M12 5v14M5 12l7 7 7-7', arrowup: 'M12 19V5M5 12l7-7 7 7' };
  function icon(name, size) { var s = svgEl('svg', { viewBox: '0 0 24 24', width: size || 20, height: size || 20, fill: name === 'play' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }); s.appendChild(svgEl('path', { d: ICONS[name] })); return s; }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ------------------------------------------------------------------ mount */
  ST.mount = function (host, opts) {
    opts = opts || {};
    var lang = opts.lang || 'en', L = ST.mkL(opts.t, lang), loc = opts.locale || ST.LOCALE[lang] || 'en-GB', cur = opts.currency || 'EUR';
    var data = null, slides = [], st = ST.initState(0), rafId = 0, last = 0, counters = [], destroyed = false, opener = null, isOpen = false, shareTicks = null, shareBusy = false, shareTimer = 0, staticMode = false;
    var hasShare = opts.share !== false;

    var segs = el('div', { 'class': 'pf-mega-st-segs', 'aria-hidden': 'true' });
    var kicker = el('div', { 'class': 'pf-mega-st-kick' });
    var closeBtn = el('button', { type: 'button', 'class': 'pf-mega-st-btn pf-mega-st-close', 'aria-label': L('st_close'), onclick: function () { close(); } }, icon('close', 22));
    var pauseBtn = el('button', { type: 'button', 'class': 'pf-mega-st-btn', 'aria-label': L('st_pause'), onclick: function () { userPause(); } }, icon('pause', 18));
    var head = el('div', { 'class': 'pf-mega-st-head' }, kicker, el('div', { 'class': 'pf-mega-st-ctl' }, pauseBtn, closeBtn));
    var stage = el('div', { 'class': 'pf-mega-st-stage' });
    var prevBtn = el('button', { type: 'button', 'class': 'pf-mega-st-btn pf-mega-st-nav pf-mega-st-prev', 'aria-label': L('st_prev'), onclick: function (e) { e.stopPropagation(); go('prev'); } }, icon('prev', 22));
    var nextBtn = el('button', { type: 'button', 'class': 'pf-mega-st-btn pf-mega-st-nav pf-mega-st-next', 'aria-label': L('st_next'), onclick: function (e) { e.stopPropagation(); go('next'); } }, icon('next', 22));
    var live = el('div', { 'class': 'pf-mega-sr', role: 'status', 'aria-live': 'polite' });
    var frame = el('div', { 'class': 'pf-mega-st-frame' }, el('div', { 'class': 'pf-mega-st-bgs', 'aria-hidden': 'true' }), stage, el('div', { 'class': 'pf-mega-st-top' }, segs, head), prevBtn, nextBtn);
    var dlg = el('div', { 'class': 'pf-mega-story' + (opts.inline ? ' is-inline' : ''), role: 'dialog', 'aria-modal': opts.inline ? 'false' : 'true', 'aria-label': L('st_aria'), tabindex: '-1', hidden: true }, frame, live);
    if (opts.theme) { dlg.setAttribute('data-theme', opts.theme); }
    host.appendChild(dlg);

    /* ---- helpers ---- */
    function slideText(s) {
      var p = s.params || {}, v = s.key ? L(s.key, p) : '';
      if (!v || v === s.key) { v = L('st_' + s.kind, fmtParams(s)); }
      return v;
    }
    /* default params for the built-in fallback texts, derived from chart data */
    function fmtParams(s) {
      var c = s.chart || {}, p = s.params || {}, cu = c.currency || (data && data.totals && data.totals.currency) || cur;
      var m = function (x) { return x == null ? '' : ST.fmtMoney(x, loc, cu); };
      return {
        year: p.year != null ? p.year : (data && data.totals && data.totals.year) || (opts.year || ''), n: p.n != null ? p.n : ST.fmtNum(c.count || 0, loc), h: p.h != null ? p.h : ST.fmtNum(c.hours || 0, loc, 1),
        out: p.out != null ? p.out : m(c.outCents), 'in': p['in'] != null ? p['in'] : m(c.inCents), amount: p.amount != null ? p.amount : m(c.cents), name: p.name != null ? p.name : ((c.senders && c.senders[0] && c.senders[0].name) || c.name || ''),
        count: p.count != null ? p.count : ((c.senders && c.senders[0] && c.senders[0].count) || 0), month: p.month != null ? p.month : (c.peak != null ? ST.monthName(c.peak, loc) : ''), pct: p.pct != null ? p.pct : Math.round(c.pct || 0),
        delta: p.delta != null ? p.delta : m(c.netCents), height: p.height != null ? p.height : (c.height || '')
      };
    }
    function summary(s) {
      var c = s.chart || {}, cu = c.currency || cur, parts = [slideText(s)];
      if (s.kind === 'money' && c.inCents != null) { parts.push(L('st_in') + ' ' + ST.fmtMoney(c.inCents, loc, cu) + ', ' + L('st_out') + ' ' + ST.fmtMoney(c.outCents || 0, loc, cu)); }
      if (s.kind === 'busiestMonth' && c.months) { parts.push(c.months.map(function (v, i) { return ST.monthName(i, loc) + ' ' + v; }).join(', ')); }
      if (s.kind === 'topSender' && c.senders) { parts.push(c.senders.slice(0, 5).map(function (x) { return x.name + ' ' + x.count; }).join(', ')); }
      return parts.join('. ');
    }
    function countUp(node, to, fmt, ms, delay) {
      fmt = fmt || function (v) { return ST.fmtNum(v, loc); };
      if (staticMode || !root.requestAnimationFrame) { node.textContent = fmt(to); return; }
      node.textContent = fmt(0);
      var c = { node: node, to: to, fmt: fmt, ms: ms || 1600, t: -(delay || 0), done: false }; counters.push(c);
    }
    function stepCounters(dt) {
      if (!counters.length || st.paused) { return; }
      counters.forEach(function (c) {
        if (c.done) { return; }
        c.t += dt; if (c.t < 0) { return; }
        var p = Math.min(1, c.t / c.ms); c.node.textContent = c.fmt(c.to * ST.ease(p)); if (p >= 1) { c.done = true; }
      });
    }

    /* ---- visuals ---- */
    var V = {};
    V.intro = function (s) {
      var v = el('div', { 'class': 'pf-mega-v pf-mega-v-intro', 'aria-hidden': 'true' });
      for (var i = 0; i < 7; i++) { v.appendChild(el('i', { 'class': 'pf-mega-shape pf-mega-shape-' + (i % 4), style: { '--x': (8 + (i * 37) % 80) + '%', '--y': (6 + (i * 53) % 78) + '%', '--s': (40 + (i * 29) % 70) + 'px', '--d': (i * 0.35) + 's', '--r': ((i * 47) % 70 - 35) + 'deg' } })); }
      v.appendChild(el('div', { 'class': 'pf-mega-logo3' }, el('i'), el('i'), el('i')));
      return v;
    };
    V.volume = function (s) {
      var c = s.chart || {}, n = c.count != null ? c.count : (s.params && s.params.n) || 0, k = ST.stackSheets(n);
      var v = el('div', { 'class': 'pf-mega-v pf-mega-v-volume' }), stack = el('div', { 'class': 'pf-mega-stack', 'aria-hidden': 'true' });
      for (var i = 0; i < k; i++) {
        var j = (i * 7919) % 11 - 5;
        stack.appendChild(el('i', { 'class': 'pf-mega-sheet', style: { '--j': i, '--rot': (j * 0.9) + 'deg', '--dx': (j * 1.6) + 'px', '--n': k } }, el('b'), el('b'), el('b')));
      }
      var big = el('div', { 'class': 'pf-mega-big' }, el('span', { 'class': 'pf-mega-bignum' }), el('small', { text: L('st_docs_unit') }));
      v.appendChild(big); v.appendChild(stack);
      countUp(big.firstChild, n, null, 1800);
      return v;
    };
    V.hoursSaved = function (s) {
      var c = s.chart || {}, h = c.hours != null ? c.hours : 0, v = el('div', { 'class': 'pf-mega-v pf-mega-v-hours' });
      var tilt = ((h * 6) % 360), svg = svgEl('svg', { viewBox: '0 0 220 220', 'class': 'pf-mega-clock', 'aria-hidden': 'true' });
      svg.appendChild(svgEl('circle', { cx: 110, cy: 110, r: 98, 'class': 'pf-mega-clock-face' }));
      svg.appendChild(svgEl('circle', { cx: 110, cy: 110, r: 86, fill: 'none', 'class': 'pf-mega-clock-ring' }));
      for (var i = 0; i < 12; i++) { var a = i * 30 * Math.PI / 180, r1 = i % 3 ? 74 : 68; svg.appendChild(svgEl('line', { x1: 110 + Math.sin(a) * r1, y1: 110 - Math.cos(a) * r1, x2: 110 + Math.sin(a) * 80, y2: 110 - Math.cos(a) * 80, 'class': 'pf-mega-clock-tick' })); }
      var hand = function (cls, len, wid, ang) { var g = svgEl('g', { 'class': cls, style: '--a:' + ang + 'deg' }); g.appendChild(svgEl('line', { x1: 110, y1: 118, x2: 110, y2: 110 - len, 'stroke-width': wid, 'stroke-linecap': 'round' })); return g; };
      svg.appendChild(hand('pf-mega-hand-h', 46, 7, (tilt / 12 + 300) % 360)); svg.appendChild(hand('pf-mega-hand-m', 70, 4.5, tilt));
      svg.appendChild(svgEl('circle', { cx: 110, cy: 110, r: 7, 'class': 'pf-mega-clock-pin' }));
      var big = el('div', { 'class': 'pf-mega-big' }, el('span', { 'class': 'pf-mega-bignum' }), el('small', { text: L('st_hours_unit') }));
      v.appendChild(svg); v.appendChild(big);
      countUp(big.firstChild, h, function (x) { return ST.fmtNum(x, loc, h % 1 ? 1 : 0); }, 1800);
      return v;
    };
    V.money = function (s) {
      var c = s.chart || {}, cu = c.currency || cur, rt = ST.flowRatio(c.inCents, c.outCents), v = el('div', { 'class': 'pf-mega-v pf-mega-v-money' });
      var col = function (cls, label, val, ratio, d) {
        var amt = el('b', { 'class': 'pf-mega-bignum' }), bar = el('div', { 'class': 'pf-mega-bar', style: { '--h': ratio, '--d': d + 's' } }, el('i'));
        countUp(amt, val || 0, function (x) { return ST.fmtMoney(x, loc, cu); }, 1500, d * 1000);
        return el('div', { 'class': 'pf-mega-mcol ' + cls }, amt, el('div', { 'class': 'pf-mega-bartrack', 'aria-hidden': 'true' }, bar), el('span', { 'class': 'pf-mega-mlab', text: label }));
      };
      var flow = el('div', { 'class': 'pf-mega-flow', 'aria-hidden': 'true' }); for (var i = 0; i < 5; i++) { flow.appendChild(el('i', { style: { '--d': (i * 0.45) + 's' } })); }
      v.appendChild(col('is-in', L('st_in'), c.inCents, rt[0], 0.1)); v.appendChild(flow); v.appendChild(col('is-out', L('st_out'), c.outCents, rt[1], 0.3));
      return v;
    };
    V.biggest = function (s) {
      var c = s.chart || {}, cu = c.currency || cur, v = el('div', { 'class': 'pf-mega-v pf-mega-v-biggest', 'aria-hidden': 'true' });
      var amt = el('b', { 'class': 'pf-mega-bignum' });
      countUp(amt, c.cents || 0, function (x) { return ST.fmtMoney(x, loc, cu); }, 1700, 500);
      v.appendChild(el('div', { 'class': 'pf-mega-beam' }));
      v.appendChild(el('div', { 'class': 'pf-mega-spotcard' }, el('div', { 'class': 'pf-mega-spot-top' }, el('span', { 'class': 'pf-mega-spot-logo', text: ST.initials(c.who || c.name || '') }), el('i'), el('i')), el('i', { 'class': 'pf-mega-spot-line' }), el('i', { 'class': 'pf-mega-spot-line s' }), amt, c.date ? el('small', { text: c.date }) : null));
      return v;
    };
    V.topSender = function (s) {
      var c = s.chart || {}, list = (c.senders || []).slice(0, 7), v = el('div', { 'class': 'pf-mega-v pf-mega-v-sender', 'aria-hidden': 'true' }), orbit = el('div', { 'class': 'pf-mega-orbit' });
      var top = list[0] || { name: c.name || '?', count: 1 }, mx = Math.max.apply(null, list.map(function (x) { return x.count; }).concat([1]));
      [1, 2, 3].forEach(function (ring) { orbit.appendChild(el('i', { 'class': 'pf-mega-ring pf-mega-ring-' + ring })); });
      list.slice(1).forEach(function (x, i) {
        var ring = 1 + i % 3, ang = (i * 137.5) % 360, size = 30 + 30 * (x.count / mx);
        orbit.appendChild(el('div', { 'class': 'pf-mega-arm pf-mega-arm-' + ring, style: { '--a': ang + 'deg', '--sp': (22 + ring * 9) + 's' } }, el('span', { 'class': 'pf-mega-bub', style: { '--sz': size + 'px', '--hue': ST.hue(x.name), '--ang': ang + 'deg' }, text: ST.initials(x.name) })));
      });
      orbit.appendChild(el('span', { 'class': 'pf-mega-bub pf-mega-bub-top', style: { '--sz': '92px', '--hue': ST.hue(top.name) }, text: ST.initials(top.name) }));
      v.appendChild(orbit); return v;
    };
    V.busiestMonth = function (s) {
      var c = s.chart || {}, vals = (c.months || []).slice(0, 12); while (vals.length < 12) { vals.push(0); }
      var heat = ST.heat(vals), pk = c.peak != null ? c.peak : vals.indexOf(Math.max.apply(null, vals)), v = el('div', { 'class': 'pf-mega-v pf-mega-v-cal', 'aria-hidden': 'true' }), strip = el('div', { 'class': 'pf-mega-heat' });
      var mon = function (m) { try { return new Intl.DateTimeFormat(loc, { month: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m, 1, 12))); } catch (e) { return String(m + 1); } };
      heat.forEach(function (h, i) { strip.appendChild(el('div', { 'class': 'pf-mega-hc' + (i === pk ? ' is-peak' : ''), style: { '--h': h.toFixed(3), '--i': i } }, el('i'), el('span', { text: mon(i) }))); });
      var peak = el('div', { 'class': 'pf-mega-peak' }, el('b', { 'class': 'pf-mega-bignum' }), el('small', { text: ST.monthName(pk, loc) }));
      countUp(peak.firstChild, vals[pk] || 0, null, 1400, 900);
      v.appendChild(peak); v.appendChild(strip); return v;
    };
    V.onTime = function (s) {
      var c = s.chart || {}, pct = Math.max(0, Math.min(100, c.pct != null ? c.pct : 0)), R = 84, circ = 2 * Math.PI * R, v = el('div', { 'class': 'pf-mega-v pf-mega-v-ring' });
      var svg = svgEl('svg', { viewBox: '0 0 200 200', 'class': 'pf-mega-ringsvg', 'aria-hidden': 'true' });
      svg.appendChild(svgEl('circle', { cx: 100, cy: 100, r: R, fill: 'none', 'stroke-width': 16, 'class': 'pf-mega-rtrack' }));
      var arc = svgEl('circle', { cx: 100, cy: 100, r: R, fill: 'none', 'stroke-width': 16, 'stroke-linecap': 'round', 'class': 'pf-mega-rarc', transform: 'rotate(-90 100 100)' });
      arc.style.strokeDasharray = String(circ); arc.style.strokeDashoffset = String(circ * (1 - pct / 100)); arc.style.setProperty('--circ', String(circ));
      svg.appendChild(arc);
      var mid = el('div', { 'class': 'pf-mega-ringc' }, el('span', { 'class': 'pf-mega-bignum' }), el('small', { text: '%' }));
      countUp(mid.firstChild, pct, function (x) { return String(Math.round(x)); }, 1500, 300);
      v.appendChild(svg); v.appendChild(mid); return v;
    };
    V.savings = function (s) {
      var c = s.chart || {}, cu = c.currency || cur, v = el('div', { 'class': 'pf-mega-v pf-mega-v-save' }), amt = el('b', { 'class': 'pf-mega-bignum' });
      [0, 1, 2].forEach(function (i) { v.appendChild(el('i', { 'class': 'pf-mega-pulse', 'aria-hidden': 'true', style: { '--d': (i * 0.9) + 's' } })); });
      for (var i = 0; i < 9; i++) { v.appendChild(el('i', { 'class': 'pf-mega-coin', 'aria-hidden': 'true', style: { '--x': (8 + (i * 41) % 84) + '%', '--d': (i * 0.42) + 's', '--s': (10 + (i * 7) % 12) + 'px' } })); }
      countUp(amt, c.cents || 0, function (x) { return ST.fmtMoney(x, loc, cu); }, 1800);
      v.appendChild(el('div', { 'class': 'pf-mega-big pf-mega-big-xl' }, amt)); return v;
    };
    V.subscriptions = function (s) {
      var c = s.chart || {}, cu = c.currency || cur, v = el('div', { 'class': 'pf-mega-v pf-mega-v-subs' });
      var row = function (cls, ic, n, label, d) { var num = el('b', { 'class': 'pf-mega-bignum' }); countUp(num, n || 0, null, 1000, d * 1000); return el('div', { 'class': 'pf-mega-arrow ' + cls, style: { '--d': d + 's' } }, el('span', { 'class': 'pf-mega-arrow-ic', 'aria-hidden': 'true' }, icon(ic, 30)), num, el('span', { text: label })); };
      v.appendChild(row('is-down', 'arrowdown', c.removed, L('st_ended'), 0.1)); v.appendChild(row('is-up', 'arrowup', c.added, L('st_added'), 0.4));
      if (c.netCents != null) { v.appendChild(el('div', { 'class': 'pf-mega-net' }, el('b', { text: (c.netCents > 0 ? '+' : '') + ST.fmtMoney(c.netCents, loc, cu) }), el('small', { text: L('st_net') }))); }
      return v;
    };
    V.funFact = function (s) {
      var v = el('div', { 'class': 'pf-mega-v pf-mega-v-fun', 'aria-hidden': 'true' });
      [0, 1, 2].forEach(function (i) { v.appendChild(el('i', { 'class': 'pf-mega-cloud', style: { '--y': (12 + i * 22) + '%', '--d': (-i * 5) + 's', '--w': (90 + i * 26) + 'px' } })); });
      var svg = svgEl('svg', { viewBox: '0 0 120 80', 'class': 'pf-mega-plane' });
      svg.appendChild(svgEl('path', { d: 'M4 40 L116 6 L84 74 L58 50 Z', 'class': 'pf-mega-plane-a' })); svg.appendChild(svgEl('path', { d: 'M58 50 L116 6 L50 62 Z', 'class': 'pf-mega-plane-b' })); svg.appendChild(svgEl('path', { d: 'M58 50 L62 72 L74 58', 'class': 'pf-mega-plane-c', fill: 'none' }));
      v.appendChild(el('div', { 'class': 'pf-mega-fly' }, el('div', { 'class': 'pf-mega-bob' }, svg)));
      v.appendChild(el('div', { 'class': 'pf-mega-tower' }, el('i'), el('i'), el('i'), el('i'), el('i'), el('i')));
      return v;
    };
    V.outro = function (s) {
      var v = el('div', { 'class': 'pf-mega-v pf-mega-v-outro', 'aria-hidden': 'true' });
      for (var i = 0; i < 12; i++) { v.appendChild(el('i', { 'class': 'pf-mega-star', style: { '--x': (6 + (i * 43) % 88) + '%', '--y': (4 + (i * 29) % 70) + '%', '--d': (i * 0.3) + 's', '--s': (6 + (i * 5) % 12) + 'px' } })); }
      var svg = svgEl('svg', { viewBox: '0 0 120 120', 'class': 'pf-mega-seal' });
      svg.appendChild(svgEl('circle', { cx: 60, cy: 60, r: 52, fill: 'none', 'stroke-width': 6, 'class': 'pf-mega-seal-c', pathLength: 100 })); svg.appendChild(svgEl('path', { d: 'M36 62l16 16 32-36', fill: 'none', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'pf-mega-seal-p', pathLength: 100 }));
      v.appendChild(svg); return v;
    };

    /* ---- slides ---- */
    function cancelCounters() { counters = []; }
    function renderStep(animate, dir) {
      cancelCounters(); clearTimeout(shareTimer);
      var s = slides[st.i], old = stage.firstChild, node;
      if (!s) { node = buildShare(); }
      else {
        var kind = V[s.kind] ? s.kind : 'funFact';
        node = el('div', { 'class': 'pf-mega-slide', 'data-kind': kind, 'data-raw': s.kind });
        node.appendChild(V[kind](s));
        var tx = el('div', { 'class': 'pf-mega-sl-text' }, el('div', { 'class': 'pf-mega-sl-k', text: L('st_k_' + s.kind) }), el('h2', { 'class': 'pf-mega-sl-t', text: slideText(s) }));
        node.appendChild(tx);
      }
      node.classList.toggle('pf-mega-static', staticMode);
      var kindNow = s ? s.kind : 'share'; frame.setAttribute('data-kind', kindNow);
      kicker.textContent = s ? L('st_k_' + s.kind) : L('st_k_share');
      stage.appendChild(node);
      if (old) {
        if (animate && !staticMode && old.animate) {
          old.classList.add('is-leaving'); var a = old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (dir === 'prev' ? 5 : -5) + '%)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
          a.onfinish = function () { old.remove(); };
          node.animate([{ opacity: 0, transform: 'translateX(' + (dir === 'prev' ? -6 : 6) + '%)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
        } else { old.remove(); }
      }
      updateChrome();
      live.textContent = L('st_live_slide', { i: st.i + 1, n: st.n, text: s ? summary(s) : L('st_share_title') });
      if (opts.onSlide) { opts.onSlide(st.i, s || null); }
    }
    function updateChrome() {
      Array.prototype.forEach.call(segs.children, function (sg, i) {
        var f = sg.firstChild; sg.classList.toggle('is-done', i < st.i); sg.classList.toggle('is-cur', i === st.i);
        f.style.transform = 'scaleX(' + (i < st.i ? 1 : (i === st.i ? (staticMode || !st.dur[st.i] ? 1 : st.p) : 0)) + ')';
      });
      prevBtn.disabled = st.i === 0; nextBtn.disabled = st.i >= st.n - 1;
      frame.classList.toggle('is-paused', st.paused); dlg.classList.toggle('is-paused', st.paused);
      var pl = st.paused;
      pauseBtn.replaceChild(icon(pl ? 'play' : 'pause', 18), pauseBtn.firstChild); pauseBtn.setAttribute('aria-label', L(pl ? 'st_play' : 'st_pause')); pauseBtn.setAttribute('aria-pressed', pl ? 'true' : 'false');
      pauseBtn.hidden = staticMode || !st.dur[st.i];
    }
    function buildSegs() {
      segs.textContent = '';
      for (var i = 0; i < st.n; i++) { segs.appendChild(el('i', { 'class': 'pf-mega-st-seg' }, el('b'))); }
      segs.setAttribute('aria-label', '');
    }

    /* ---- share step ---- */
    var shareCanvas = null;
    function buildShare() {
      var facts = ST.shareFacts(slides, data && data.totals, loc, cur);
      if (!shareTicks) { shareTicks = ST.normTicks(null, facts); }
      var node = el('div', { 'class': 'pf-mega-slide pf-mega-sharestep', 'data-kind': 'share' });
      shareCanvas = doc.createElement('canvas'); shareCanvas.className = 'pf-mega-share-cv'; shareCanvas.setAttribute('role', 'img'); shareCanvas.setAttribute('aria-label', L('st_share_img_alt'));
      var list = el('div', { 'class': 'pf-mega-share-list', role: 'group', 'aria-label': L('st_share_pick') });
      facts.forEach(function (f) {
        var id = 'pf-mega-fact-' + f.id, cb = el('input', { type: 'checkbox', id: id }); cb.checked = shareTicks.indexOf(f.id) >= 0;
        cb.addEventListener('change', function () { shareTicks = facts.filter(function (x) { return x.id === f.id ? cb.checked : shareTicks.indexOf(x.id) >= 0; }).map(function (x) { return x.id; }); drawPreview(); shareBtn.disabled = !shareTicks.length; msg.textContent = shareTicks.length ? '' : L('st_share_none'); });
        list.appendChild(el('label', { 'class': 'pf-mega-fact', 'for': id }, cb, el('span', { 'class': 'pf-mega-fact-box', 'aria-hidden': 'true' }, icon('check', 14)), el('span', { 'class': 'pf-mega-fact-t' }, el('b', { text: f.value }), el('small', { text: L(f.labelKey) }))));
      });
      var msg = el('p', { 'class': 'pf-mega-share-msg', role: 'status' });
      var shareBtn = el('button', { type: 'button', 'class': 'pf-mega-st-cta', onclick: function () { doShare(shareBtn); } }, icon('share', 18), el('span', { text: L('st_share_btn') }));
      shareBtn.disabled = !shareTicks.length;
      var back = el('button', { type: 'button', 'class': 'pf-mega-st-cta pf-mega-st-cta-ghost', onclick: function () { go('prev'); } }, el('span', { text: L('st_share_back') }));
      node.appendChild(el('div', { 'class': 'pf-mega-share-wrap' }, el('div', { 'class': 'pf-mega-share-prev' }, shareCanvas), el('div', { 'class': 'pf-mega-share-side' }, el('h2', { 'class': 'pf-mega-sl-t', text: L('st_share_title') }), el('p', { 'class': 'pf-mega-share-note', text: L('st_share_note') }), list, msg, el('div', { 'class': 'pf-mega-share-btns' }, shareBtn, back))));
      later(drawPreview, 30);
      return node;
    }
    function later(fn, ms) { shareTimer = setTimeout(fn, ms); }
    function shareOpts() { return { t: L, lang: lang, locale: loc, totals: data && data.totals, year: (data && data.totals && data.totals.year) || opts.year, currency: cur }; }
    L.__mk = true;
    function drawPreview() {
      if (!shareCanvas) { return; }
      ST.renderShareImage(slides, shareTicks, Object.assign(shareOpts(), { canvas: shareCanvas })).catch(function () {});
    }
    function doShare(btn) {
      if (shareBusy || !shareTicks.length) { return; }
      shareBusy = true; btn.disabled = true;
      var cv = doc.createElement('canvas');
      ST.renderShareImage(slides, shareTicks, Object.assign(shareOpts(), { canvas: cv })).then(function (blob) {
        if (opts.onShare) { opts.onShare(blob); }
        else if (doc && root.URL && root.URL.createObjectURL) { var a = doc.createElement('a'); a.href = root.URL.createObjectURL(blob); a.download = 'paperflow-year.png'; doc.body.appendChild(a); a.click(); a.remove(); }
      }).catch(function () {}).then(function () { shareBusy = false; btn.disabled = false; });
    }

    /* ---- control ---- */
    var heldPause = false, userPaused = false;
    function setState(s, dir) {
      var changed = s.i !== st.i; st = s;
      if (changed) { renderStep(true, dir); } else { updateChrome(); }
      if (st.closed) { doClose(); }
    }
    function go(kind) {
      if (kind === 'next') { setState(ST.reduce(st, { type: 'next' }), 'next'); }
      else if (kind === 'prev') { setState(ST.reduce(st, { type: 'prev' }), 'prev'); if (st.p === 0) { restartSlide(); } }
      else if (kind === 'first') { setState(ST.reduce(st, { type: 'go', i: 0 }), 'prev'); }
      else if (kind === 'last') { setState(ST.reduce(st, { type: 'go', i: st.n - 1 }), 'next'); }
      else if (kind === 'close') { close(); }
    }
    function restartSlide() { /* "previous" on the first slide replays it */ if (st.i === 0) { renderStep(false); } }
    function userPause() { userPaused = !userPaused; setState(ST.reduce(st, { type: userPaused ? 'pause' : 'resume' })); }
    function close() { if (!isOpen) { return; } setState(ST.reduce(st, { type: 'close' })); }
    function doClose() {
      isOpen = false; cancelAnimationFrame(rafId); dlg.hidden = true; clearTimeout(shareTimer);
      doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('visibilitychange', onVis);
      if (opener && opener.focus && opener.isConnected !== false) { try { opener.focus(); } catch (e) { /* gone */ } }
      if (opts.onClose) { opts.onClose(); }
    }
    function loop(ts) {
      if (!isOpen) { return; }
      var dt = last ? Math.min(100, ts - last) : 0; last = ts;
      if (!staticMode) {
        var before = st.i; st = ST.reduce(st, { type: 'tick', dt: dt });
        stepCounters(dt);
        if (st.i !== before) { renderStep(true, 'next'); } else if (st.dur[st.i] && !st.paused) { var cur_ = segs.children[st.i]; if (cur_) { cur_.firstChild.style.transform = 'scaleX(' + st.p.toFixed(4) + ')'; } }
      }
      rafId = root.requestAnimationFrame(loop);
    }
    function onVis() { if (doc.hidden) { last = 0; } }
    function focusables() { return Array.prototype.filter.call(dlg.querySelectorAll('button, input, [href], select, textarea, [tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && !n.hidden && n.offsetParent !== null; }); }
    function onKey(e) {
      if (!isOpen) { return; }
      if (e.key === 'Tab') {
        var f = focusables(); if (!f.length) { e.preventDefault(); return; }
        var first = f[0], lastEl = f[f.length - 1], act = doc.activeElement;
        if (!dlg.contains(act)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && (act === first || act === dlg)) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && act === lastEl) { e.preventDefault(); first.focus(); }
        return;
      }
      var inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
      var act2 = ST.keyAction(e.key);
      if (!act2 || (inField && e.key !== 'Escape')) { return; }
      if (act2 === 'toggle') { userPause(); } else { go(act2); }
      e.preventDefault(); e.stopPropagation();
    }
    /* pointer: tap zones, press and hold to pause, swipe */
    var ptr = null;
    frame.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, input, label, a, canvas')) { return; }
      ptr = { x: e.clientX, y: e.clientY, t: Date.now(), held: false, id: e.pointerId };
      ptr.timer = setTimeout(function () { if (ptr) { ptr.held = true; heldPause = true; frame.classList.add('is-held'); if (!st.paused) { st = ST.reduce(st, { type: 'pause' }); updateChrome(); } } }, 240);
    });
    function endPtr(e, cancelled) {
      if (!ptr) { return; }
      var p = ptr; ptr = null; clearTimeout(p.timer); frame.classList.remove('is-held');
      if (p.held) { heldPause = false; if (!userPaused) { st = ST.reduce(st, { type: 'resume' }); updateChrome(); } return; }
      if (cancelled) { return; }
      var dx = e.clientX - p.x, dy = e.clientY - p.y, sw = ST.swipe(dx, dy, Date.now() - p.t);
      if (sw) { go(sw); return; }
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { var r = frame.getBoundingClientRect(); go(ST.tapZone(e.clientX - r.left, r.width)); }
    }
    frame.addEventListener('pointerup', function (e) { endPtr(e, false); });
    frame.addEventListener('pointercancel', function (e) { endPtr(e, true); });
    frame.addEventListener('contextmenu', function (e) { if (ptr) { e.preventDefault(); } });

    function open(i) {
      if (!slides.length) { return; }
      staticMode = reduced();
      var dur = ST.durations(slides, opts.slideMs || ST.DEFAULT_MS, hasShare);
      st = ST.initState(slides.length + (hasShare ? 1 : 0), dur);
      if (i) { st = ST.reduce(st, { type: 'go', i: i }); }
      userPaused = false; if (opts.autoplay === false) { st = ST.reduce(st, { type: 'pause' }); userPaused = true; }
      buildSegs();
      opener = doc.activeElement; isOpen = true; dlg.hidden = false; last = 0;
      stage.textContent = ''; renderStep(false);
      doc.addEventListener('keydown', onKey, true); doc.addEventListener('visibilitychange', onVis);
      try { dlg.focus({ preventScroll: true }); } catch (e) { dlg.focus(); }
      cancelAnimationFrame(rafId); rafId = root.requestAnimationFrame(loop);
    }
    function set(d) {
      if (destroyed) { return; }
      data = d || { slides: [], totals: {} }; slides = (data.slides || []).slice();
      if (isOpen) { var i = Math.min(st.i, slides.length + (hasShare ? 0 : -1)); open(Math.max(0, i)); } else if (opts.autoOpen !== false) { open(0); }
    }
    if (opts.data) { set(opts.data); }
    return {
      set: set, open: open, close: close, el: dlg,
      renderShareImage: function (subset, ticks) { return ST.renderShareImage(subset || slides, ticks, shareOpts()); },
      destroy: function () {
        destroyed = true; cancelAnimationFrame(rafId); clearTimeout(shareTimer);
        doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('visibilitychange', onVis);
        var wasOpen = isOpen; isOpen = false;
        if (dlg.parentNode) { dlg.parentNode.removeChild(dlg); }
        if (wasOpen && opener && opener.focus) { try { opener.focus(); } catch (e) { /* gone */ } }
      }
    };
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = ST; } else { root.PFStory = ST; }
})(typeof window !== 'undefined' ? window : globalThis);
