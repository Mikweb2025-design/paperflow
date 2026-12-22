/* Paperflow - What changed? (Insights > What changed?, and a block in the document view): the new version of a letter next to
 * the one before it. The server finds the predecessor and computes the facts and the text comparison (/api/changes,
 * /api/doc/{id}/changes); this file draws them: two sheets of paper with ribbons from old to new, every fact with its sentence
 * on both sides, and the text with the changed words marked. Everything from a document enters the page as text.
 * Browser: PF.views.changes, PF.changesBlock(doc, ctx), PF.changesModal(id, ctx). Node: strings and pure helpers (tests/frontend/changes.test.js). */
(function (root) {
  'use strict';
  var CH = {};

  CH.STRINGS = {
    en: {
      sub_changes: 'What changed?', nvd_changes: 'New versions of letters you already have, and what moved in them',
      ch_title: 'What changed?', ch_sub: 'When a company sends a new version of a letter you already have, Paperflow puts both side by side.',
      ch_since: 'Changed since {d}', ch_same_since: 'Nothing important changed since {d}', ch_compare: 'Compare', ch_compare_older: 'Compare with an earlier letter', ch_details: 'Full comparison',
      ch_k_letters: 'letters with changes', ch_k_year: 'known effect per year', ch_k_year_n: 'from {n} letters that name their period', ch_k_quiet: 'came again unchanged', ch_k_none: 'no letter names its period',
      ch_old: 'Before', ch_new: 'Now', ch_per_year: 'per year',
      ch_basis_stated: 'The letter itself says {p}: difference × {x} per year.', ch_basis_stated1: 'The letter itself says {p}.', ch_basis_rhythm1: 'Your last {n} bills came {p}.', ch_basis_rhythm: 'Your last {n} bills came {p}: difference × {x} per year.', ch_no_year: 'The letters do not say how often this is paid, so there is no figure per year.',
      ch_p_weekly: 'weekly', ch_p_monthly: 'monthly', ch_p_bimonthly: 'every two months', ch_p_quarterly: 'quarterly', ch_p_halfyearly: 'every six months', ch_p_yearly: 'yearly',
      ch_kind_amount: 'Amount', ch_kind_rate: 'Unit price', ch_kind_percent: 'Percentage', ch_kind_date: 'Date', ch_kind_period: 'Period', ch_kind_notice: 'Notice period', ch_kind_term: 'Minimum term', ch_kind_renew: 'Renewal', ch_kind_iban: 'Bank account', ch_total: 'Total amount',
      ch_points: '{n} points', ch_point1: '1 point', ch_days: '{n} days', ch_other_account: 'another account', ch_u_d: '{n} days', ch_u_w: '{n} weeks', ch_u_m: '{n} months', ch_u_y: '{n} years', ch_u_d1: '1 day', ch_u_w1: '1 week', ch_u_m1: '1 month', ch_u_y1: '1 year',
      ch_iban_title: 'The bank account is a different one', ch_iban_text: '{name} names an account in this letter that it never used in your earlier documents. Companies do change banks, but forged letters use the same trick. Before you pay, call them on a number you already have, not the one printed in this letter.', ch_iban_added: 'The old account is still in the letter as well.',
      ch_iban_known: 'Another account than last time, but {name} has used it in your documents before.', ch_iban_debit: 'The letter names another account for the direct debit. Check that it is yours.',
      ch_facts: 'What moved', ch_rolled: 'Dates that only moved on', ch_more: '{n} more', ch_less: 'Show less', ch_times: 'found {n} times', ch_not_in_text: 'Corrected by you or read from the file, not found as a sentence.',
      ch_text: 'The text, word by word', ch_text_sub: 'Line breaks, page numbers, the date of the letter and typical scanning mistakes are left out.', ch_unchanged_lines: '{n} unchanged lines', ch_cut: 'Very long letter: only the first part of the text is compared.', ch_text_same: 'Word for word the same.', ch_no_text: 'One of the two documents has no recognised text, so only the total can be compared.', ch_unlike: 'These two letters have little in common. If this is not the right one, choose another below.',
      ch_words_gone: '{n} words gone', ch_words_new: '{n} words new', ch_nothing: 'No amount, date or term moved between these two letters.',
      ch_pick: 'Compare with another letter', ch_pick_sub: 'Earlier letters from {name}', ch_pick_search: 'Search all documents', ch_pick_none: 'This letter has no predecessor', ch_pick_auto: 'Find it automatically', ch_picked: 'Chosen by you', ch_auto_ref: 'Same contract or customer number', ch_auto_text: 'Same sender, same kind of letter', ch_saved: 'Saved', ch_pick_empty: 'No matching document',
      ch_none_title: 'No earlier version found', ch_none: 'No letter from this sender is similar enough to be sure. You can choose one yourself.', ch_ambiguous: 'Several earlier letters fit equally well, for example for different contracts. Choose the right one yourself.', ch_off: 'You said this letter has no predecessor.',
      ch_empty_title: 'Nothing to compare yet', ch_empty: 'As soon as a second version of a letter arrives, for example next year’s insurance premium or a new electricity tariff, both appear here side by side.', ch_empty_quiet: 'Nothing moved', ch_empty_quiet_text: '{n} letters came again, and no amount, term or account in them changed.',
      ch_list: 'All changes', ch_partial: 'Very large archive: the senders with the newest documents were compared.', ch_range: 'Changes of the last 24 months. {n} pairs compared.', ch_hero_aria: 'Two sheets: {n} changes from {a} to {b}', ch_to_savings: 'What you can save', ch_to_subs: 'Subscriptions', ch_to_sender: 'All from {name}'
    },
    de: {
      sub_changes: 'Was ist neu?', nvd_changes: 'Neue Fassungen von Briefen, die du schon hast, und was sich darin bewegt hat',
      ch_title: 'Was ist neu?', ch_sub: 'Schickt eine Firma eine neue Fassung eines Briefs, den du schon hast, legt Paperflow beide nebeneinander.',
      ch_since: 'Geändert seit {d}', ch_same_since: 'Nichts Wichtiges geändert seit {d}', ch_compare: 'Vergleichen', ch_compare_older: 'Mit einem früheren Brief vergleichen', ch_details: 'Ganzer Vergleich',
      ch_k_letters: 'Briefe mit Änderungen', ch_k_year: 'bekannte Wirkung pro Jahr', ch_k_year_n: 'aus {n} Briefen, die ihren Zeitraum nennen', ch_k_quiet: 'kamen unverändert wieder', ch_k_none: 'kein Brief nennt seinen Zeitraum',
      ch_old: 'Vorher', ch_new: 'Jetzt', ch_per_year: 'pro Jahr',
      ch_basis_stated: 'Im Brief selbst steht {p}: Unterschied × {x} pro Jahr.', ch_basis_stated1: 'Im Brief selbst steht {p}.', ch_basis_rhythm1: 'Deine letzten {n} Rechnungen kamen {p}.', ch_basis_rhythm: 'Deine letzten {n} Rechnungen kamen {p}: Unterschied × {x} pro Jahr.', ch_no_year: 'In den Briefen steht nicht, wie oft das bezahlt wird, deshalb gibt es keinen Betrag pro Jahr.',
      ch_p_weekly: 'wöchentlich', ch_p_monthly: 'monatlich', ch_p_bimonthly: 'alle zwei Monate', ch_p_quarterly: 'vierteljährlich', ch_p_halfyearly: 'halbjährlich', ch_p_yearly: 'jährlich',
      ch_kind_amount: 'Betrag', ch_kind_rate: 'Preis je Einheit', ch_kind_percent: 'Prozentsatz', ch_kind_date: 'Datum', ch_kind_period: 'Zeitraum', ch_kind_notice: 'Kündigungsfrist', ch_kind_term: 'Mindestlaufzeit', ch_kind_renew: 'Verlängerung', ch_kind_iban: 'Bankkonto', ch_total: 'Gesamtbetrag',
      ch_points: '{n} Punkte', ch_point1: '1 Punkt', ch_days: '{n} Tage', ch_other_account: 'anderes Konto', ch_u_d: '{n} Tage', ch_u_w: '{n} Wochen', ch_u_m: '{n} Monate', ch_u_y: '{n} Jahre', ch_u_d1: '1 Tag', ch_u_w1: '1 Woche', ch_u_m1: '1 Monat', ch_u_y1: '1 Jahr',
      ch_iban_title: 'Das Bankkonto ist ein anderes', ch_iban_text: '{name} nennt in diesem Brief ein Konto, das in deinen früheren Dokumenten nie vorkam. Firmen wechseln durchaus die Bank, gefälschte Briefe nutzen aber denselben Trick. Ruf vor dem Bezahlen an, und zwar unter einer Nummer, die du schon hast, nicht unter der aus diesem Brief.', ch_iban_added: 'Das alte Konto steht ebenfalls noch im Brief.',
      ch_iban_known: 'Ein anderes Konto als beim letzten Mal, {name} hat es in deinen Dokumenten aber schon früher verwendet.', ch_iban_debit: 'Der Brief nennt ein anderes Konto für die Lastschrift. Prüfe, ob es deins ist.',
      ch_facts: 'Was sich bewegt hat', ch_rolled: 'Daten, die nur weitergerückt sind', ch_more: '{n} weitere', ch_less: 'Weniger zeigen', ch_times: '{n}-mal gefunden', ch_not_in_text: 'Von dir korrigiert oder aus der Datei gelesen, nicht als Satz gefunden.',
      ch_text: 'Der Text, Wort für Wort', ch_text_sub: 'Zeilenumbrüche, Seitenzahlen, das Briefdatum und typische Lesefehler vom Scannen sind ausgeblendet.', ch_unchanged_lines: '{n} unveränderte Zeilen', ch_cut: 'Sehr langer Brief: Nur der erste Teil des Textes ist verglichen.', ch_text_same: 'Wort für Wort gleich.', ch_no_text: 'Eines der beiden Dokumente hat keinen erkannten Text, deshalb lässt sich nur der Gesamtbetrag vergleichen.', ch_unlike: 'Diese beiden Briefe haben wenig gemeinsam. Ist es nicht der richtige, wähle unten einen anderen.',
      ch_words_gone: '{n} Wörter weg', ch_words_new: '{n} Wörter neu', ch_nothing: 'Zwischen diesen beiden Briefen hat sich kein Betrag, kein Datum und keine Frist bewegt.',
      ch_pick: 'Mit einem anderen Brief vergleichen', ch_pick_sub: 'Frühere Briefe von {name}', ch_pick_search: 'Alle Dokumente durchsuchen', ch_pick_none: 'Dieser Brief hat keinen Vorgänger', ch_pick_auto: 'Automatisch finden', ch_picked: 'Von dir gewählt', ch_auto_ref: 'Gleiche Vertrags- oder Kundennummer', ch_auto_text: 'Gleicher Absender, gleiche Art Brief', ch_saved: 'Gespeichert', ch_pick_empty: 'Kein passendes Dokument',
      ch_none_title: 'Keine frühere Fassung gefunden', ch_none: 'Kein Brief dieses Absenders ist ähnlich genug, um sicher zu sein. Du kannst selbst einen wählen.', ch_ambiguous: 'Mehrere frühere Briefe passen gleich gut, zum Beispiel zu verschiedenen Verträgen. Wähle selbst den richtigen.', ch_off: 'Du hast angegeben, dass dieser Brief keinen Vorgänger hat.',
      ch_empty_title: 'Noch nichts zu vergleichen', ch_empty: 'Sobald ein Brief in einer zweiten Fassung kommt, zum Beispiel der Versicherungsbeitrag fürs nächste Jahr oder ein neuer Stromtarif, liegen hier beide nebeneinander.', ch_empty_quiet: 'Nichts hat sich bewegt', ch_empty_quiet_text: '{n} Briefe kamen wieder, und kein Betrag, keine Frist und kein Konto darin hat sich geändert.',
      ch_list: 'Alle Änderungen', ch_partial: 'Sehr großes Archiv: Verglichen wurden die Absender mit den neuesten Dokumenten.', ch_range: 'Änderungen der letzten 24 Monate. {n} Paare verglichen.', ch_hero_aria: 'Zwei Blätter: {n} Änderungen von {a} bis {b}', ch_to_savings: 'Was du sparen kannst', ch_to_subs: 'Abos', ch_to_sender: 'Alles von {name}'
    },
    it: {
      sub_changes: 'Cosa è cambiato?', nvd_changes: 'Nuove versioni di lettere che hai già, e cosa si è mosso',
      ch_title: 'Cosa è cambiato?', ch_sub: 'Quando un’azienda manda una nuova versione di una lettera che hai già, Paperflow le mette una accanto all’altra.',
      ch_since: 'Cambiato dal {d}', ch_same_since: 'Niente di importante è cambiato dal {d}', ch_compare: 'Confronta', ch_compare_older: 'Confronta con una lettera precedente', ch_details: 'Confronto completo',
      ch_k_letters: 'lettere con modifiche', ch_k_year: 'effetto noto all’anno', ch_k_year_n: 'da {n} lettere che indicano il periodo', ch_k_quiet: 'tornate senza modifiche', ch_k_none: 'nessuna lettera indica il periodo',
      ch_old: 'Prima', ch_new: 'Adesso', ch_per_year: 'all’anno',
      ch_basis_stated: 'La lettera stessa dice {p}: differenza × {x} all’anno.', ch_basis_stated1: 'La lettera stessa dice {p}.', ch_basis_rhythm1: 'Le tue ultime {n} bollette sono arrivate con cadenza {p}.', ch_basis_rhythm: 'Le tue ultime {n} bollette sono arrivate con cadenza {p}: differenza × {x} all’anno.', ch_no_year: 'Le lettere non dicono ogni quanto si paga, quindi non c’è un importo annuo.',
      ch_p_weekly: 'settimanale', ch_p_monthly: 'mensile', ch_p_bimonthly: 'bimestrale', ch_p_quarterly: 'trimestrale', ch_p_halfyearly: 'semestrale', ch_p_yearly: 'annuale',
      ch_kind_amount: 'Importo', ch_kind_rate: 'Prezzo unitario', ch_kind_percent: 'Percentuale', ch_kind_date: 'Data', ch_kind_period: 'Periodo', ch_kind_notice: 'Preavviso di disdetta', ch_kind_term: 'Durata minima', ch_kind_renew: 'Rinnovo', ch_kind_iban: 'Conto bancario', ch_total: 'Importo totale',
      ch_points: '{n} punti', ch_point1: '1 punto', ch_days: '{n} giorni', ch_other_account: 'altro conto', ch_u_d: '{n} giorni', ch_u_w: '{n} settimane', ch_u_m: '{n} mesi', ch_u_y: '{n} anni', ch_u_d1: '1 giorno', ch_u_w1: '1 settimana', ch_u_m1: '1 mese', ch_u_y1: '1 anno',
      ch_iban_title: 'Il conto bancario è un altro', ch_iban_text: '{name} indica in questa lettera un conto mai comparso nei tuoi documenti precedenti. Le aziende possono cambiare banca, ma le lettere false usano lo stesso trucco. Prima di pagare telefona a un numero che hai già, non a quello stampato in questa lettera.', ch_iban_added: 'Nella lettera c’è ancora anche il vecchio conto.',
      ch_iban_known: 'Un conto diverso dall’ultima volta, ma {name} lo ha già usato nei tuoi documenti.', ch_iban_debit: 'La lettera indica un altro conto per l’addebito diretto. Controlla che sia il tuo.',
      ch_facts: 'Cosa si è mosso', ch_rolled: 'Date solo spostate in avanti', ch_more: 'altre {n}', ch_less: 'Mostra meno', ch_times: 'trovato {n} volte', ch_not_in_text: 'Corretto da te o letto dal file, non trovato come frase.',
      ch_text: 'Il testo, parola per parola', ch_text_sub: 'Sono esclusi gli a capo, i numeri di pagina, la data della lettera e i tipici errori di scansione.', ch_unchanged_lines: '{n} righe invariate', ch_cut: 'Lettera molto lunga: è confrontata solo la prima parte del testo.', ch_text_same: 'Identico parola per parola.', ch_no_text: 'Uno dei due documenti non ha testo riconosciuto, quindi si può confrontare solo il totale.', ch_unlike: 'Queste due lettere hanno poco in comune. Se non è quella giusta, scegline un’altra qui sotto.',
      ch_words_gone: '{n} parole tolte', ch_words_new: '{n} parole nuove', ch_nothing: 'Tra queste due lettere non si è mosso nessun importo, data o termine.',
      ch_pick: 'Confronta con un’altra lettera', ch_pick_sub: 'Lettere precedenti di {name}', ch_pick_search: 'Cerca in tutti i documenti', ch_pick_none: 'Questa lettera non ha una precedente', ch_pick_auto: 'Trova in automatico', ch_picked: 'Scelta da te', ch_auto_ref: 'Stesso numero di contratto o cliente', ch_auto_text: 'Stesso mittente, stesso tipo di lettera', ch_saved: 'Salvato', ch_pick_empty: 'Nessun documento corrispondente',
      ch_none_title: 'Nessuna versione precedente trovata', ch_none: 'Nessuna lettera di questo mittente è abbastanza simile per esserne sicuri. Puoi sceglierne una tu.', ch_ambiguous: 'Più lettere precedenti vanno bene allo stesso modo, per esempio per contratti diversi. Scegli tu quella giusta.', ch_off: 'Hai indicato che questa lettera non ha una precedente.',
      ch_empty_title: 'Ancora niente da confrontare', ch_empty: 'Appena arriva la seconda versione di una lettera, per esempio il premio dell’assicurazione per l’anno prossimo o una nuova tariffa elettrica, qui le trovi una accanto all’altra.', ch_empty_quiet: 'Non si è mosso niente', ch_empty_quiet_text: '{n} lettere sono tornate e nessun importo, termine o conto è cambiato.',
      ch_list: 'Tutte le modifiche', ch_partial: 'Archivio molto grande: sono stati confrontati i mittenti con i documenti più recenti.', ch_range: 'Modifiche degli ultimi 24 mesi. {n} coppie confrontate.', ch_hero_aria: 'Due fogli: {n} modifiche dal {a} al {b}', ch_to_savings: 'Quanto puoi risparmiare', ch_to_subs: 'Abbonamenti', ch_to_sender: 'Tutto di {name}'
    }
  };
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(CH.STRINGS).forEach(function (l) { Object.assign(S[l], CH.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ pure helpers */
  var PER_YEAR = { weekly: 52, monthly: 12, bimonthly: 6, quarterly: 4, halfyearly: 2, yearly: 1 };
  CH.PER_YEAR = PER_YEAR;

  /* good or bad for the reader? Only money he pays is judged; a higher sum insured or another date is just a change. */
  CH.tone = function (f, type) {
    if (f.kind === 'iban') { return f.level === 'warn' ? 'bad' : 'flat'; }
    if (!f.delta || (f.kind !== 'rate' && !(f.kind === 'amount' && (f.main || f.yearly)))) { return 'flat'; }
    if (type === 'bank') { return 'flat'; }
    return (f.delta > 0) === (type !== 'payslip') ? 'up' : 'down';
  };

  /* the few facts drawn on the sheets: most important first, dates that only moved on never */
  CH.heroFacts = function (facts, max) {
    return (facts || []).filter(function (f) { return !f.rolled; }).slice(0, max || 6);
  };

  /* one filled band from (x1, y1..y1+h1) to (x2, y2..y2+h2) */
  CH.ribbon = function (x1, y1, h1, x2, y2, h2) {
    var r = function (n) { return Math.round(n * 10) / 10; }, m = r((x1 + x2) / 2);
    return 'M' + r(x1) + ' ' + r(y1) + 'C' + m + ' ' + r(y1) + ' ' + m + ' ' + r(y2) + ' ' + r(x2) + ' ' + r(y2) + 'L' + r(x2) + ' ' + r(y2 + h2) + 'C' + m + ' ' + r(y2 + h2) + ' ' + m + ' ' + r(y1 + h1) + ' ' + r(x1) + ' ' + r(y1 + h1) + 'Z';
  };

  /* stacked sheets: the band leaves on the right, runs down the margin at x + out and comes back in; w = its width */
  CH.bracket = function (x, y1, y2, out, w) {
    var r = function (n) { return Math.round(n * 10) / 10; }, a = y1 - w / 2, b = y2 + w / 2, o = x + out, i = o - w, c = Math.min(12, out - w);
    return 'M' + r(x) + ' ' + r(a) + 'H' + r(o - c - w / 2) + 'Q' + r(o) + ' ' + r(a) + ' ' + r(o) + ' ' + r(a + c + w / 2) + 'V' + r(b - c - w / 2) + 'Q' + r(o) + ' ' + r(b) + ' ' + r(o - c - w / 2) + ' ' + r(b) + 'H' + r(x) +
      'V' + r(b - w) + 'H' + r(i - c) + 'Q' + r(i) + ' ' + r(b - w) + ' ' + r(i) + ' ' + r(b - w - c) + 'V' + r(a + w + c) + 'Q' + r(i) + ' ' + r(a + w) + ' ' + r(i - c) + ' ' + r(a + w) + 'H' + r(x) + 'Z';
  };

  /* keep pills of neighbouring ribbons apart: wanted centres -> centres at least gap apart, in the same order */
  CH.spread = function (ys, gap) {
    var idx = ys.map(function (y, i) { return i; }).sort(function (a, b) { return ys[a] - ys[b] || a - b; }), out = ys.slice();
    for (var pass = 0; pass < 30; pass++) {
      var moved = false;
      for (var k = 1; k < idx.length; k++) {
        var d = gap - (out[idx[k]] - out[idx[k - 1]]);
        if (d > 0.5) { out[idx[k]] += d / 2; out[idx[k - 1]] -= d / 2; moved = true; }
      }
      if (!moved) { break; }
    }
    return out;
  };

  /* unchanged passages of more than `keep` lines become {fold, lines, head, tail}; the rest stays as [op, old, new] */
  CH.fold = function (ops, keep) {
    var k = keep || 4, out = [];
    (ops || []).forEach(function (o, i) {
      if (o[0] !== '=') { out.push({ op: o[0], a: o[1], b: o[2] }); return; }
      var lines = o[2].split('\n'), open = lines.length && lines[lines.length - 1] === '' ? lines.pop() : null;
      if (lines.length <= k) { out.push({ op: '=', b: o[2] }); return; }
      var first = i === 0 ? 0 : 1, last = i === ops.length - 1 ? 0 : 1;
      if (first) { out.push({ op: '=', b: lines[0] + '\n' }); }
      out.push({ op: 'fold', n: lines.length - first - last, b: lines.slice(first, lines.length - last).join('\n') + '\n' });
      if (last) { out.push({ op: '=', b: lines[lines.length - 1] + (open === null ? '' : '\n') }); }
    });
    return out;
  };

  /* known effects per year of what the reader pays, per currency (payslips and bank statements are no costs) */
  CH.yearSum = function (items) {
    var by = {}, n = 0;
    (items || []).forEach(function (x) {
      if (!x.yearly || x.doc.type === 'payslip' || x.doc.type === 'bank') { return; }
      var c = x.yearly.cur || x.doc.currency || 'EUR';
      by[c] = (by[c] || 0) + x.yearly.cents; n++;
    });
    return { n: n, sums: Object.keys(by).map(function (c) { return { cur: c, cents: by[c] }; }).sort(function (a, b) { return Math.abs(b.cents) - Math.abs(a.cents); }) };
  };

  /* cut a sentence into before / value / after, so the value can be marked */
  CH.mark = function (sentence, raw) {
    var i = raw ? sentence.indexOf(raw) : -1;
    return i < 0 ? [sentence, '', ''] : [sentence.slice(0, i), raw, sentence.slice(i + raw.length)];
  };

  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = CH; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var ICON = { amount: 'euro', rate: 'bolt', percent: 'chart', date: 'calendar', period: 'calendar', notice: 'clock', term: 'clock', renew: 'repeat', iban: 'bank' };

  function num(v, max) { return new Intl.NumberFormat(PF.LOCALE[PF.lang] || 'en-GB', { maximumFractionDigits: max == null ? 2 : max }).format(v); }
  function signed(s, v) { return (v > 0 ? '+' : (v < 0 ? '−' : '')) + s; }
  function span(v) { var n = parseInt(v, 10), u = String(v).slice(-1); return n === 1 ? t('ch_u_' + u + '1') : t('ch_u_' + u, { n: n }); }
  function rate(v, unit) { var ct = v / 10000; return ct >= 100 ? num(ct / 100, 4) + ' €/' + unit : num(ct, 4) + ' ct/' + unit; }

  function value(f, v, short) {
    if (f.kind === 'amount') { return PF.money(v, f.cur); }
    if (f.kind === 'rate') { return rate(v, f.unit); }
    if (f.kind === 'percent') { return num(v / 1000, 3) + ' %'; }
    if (f.kind === 'date') { return PF.date(v); }
    if (f.kind === 'period') { var p = v.split('/'); return PF.date(p[0]) + ' – ' + PF.date(p[1]); }
    if (f.kind === 'iban') { var g = PF.ibanFormat(v); return short ? g.slice(0, 4) + ' … ' + g.replace(/\s/g, '').slice(-4) : g; }
    return span(v);
  }
  function diffText(f) {
    if (f.kind === 'iban') { return t('ch_other_account'); }
    if (f.delta == null) { return ''; }
    var a = Math.abs(f.delta);
    if (f.kind === 'amount') { return signed(PF.money(a, f.cur), f.delta); }
    if (f.kind === 'rate') { return signed(rate(a, f.unit), f.delta); }
    if (f.kind === 'percent') { return signed(a === 1000 ? t('ch_point1') : t('ch_points', { n: num(a / 1000, 3) }), f.delta); }
    if (f.kind === 'date') { return signed(t('ch_days', { n: a }), f.delta); }
    return '';
  }
  function pctText(f) { return f.pct == null ? '' : signed(num(Math.abs(f.pct), 1) + ' %', f.pct); }
  function name(f) { return f.main && f.kind === 'amount' ? t('ch_total') : (f.label || t('ch_kind_' + f.kind)); }
  function arrow(f) { return ['amount', 'rate', 'percent'].indexOf(f.kind) < 0 ? '→' : f.delta > 0 ? '▲' : (f.delta < 0 ? '▼' : '→'); }

  /* ------------------------------------------------------------------ the two sheets */
  function lines(widths) { return h('div', { class: 'pf-ch-lines', 'aria-hidden': 'true' }, widths.map(function (w) { return h('i', { style: { width: w + '%' } }); })); }

  function hero(r, onPick) {
    var facts = CH.heroFacts(r.facts, 6), type = r.doc.type;
    var box = h('div', { class: 'pf-ch-hero', role: 'group', 'aria-label': t('ch_hero_aria', { n: facts.length, a: PF.date(r.prev.date), b: PF.date(r.doc.date) }) });
    var svg = PF.svg('svg', { class: 'pf-ch-svg', 'aria-hidden': 'true' });
    var pills = h('div', { class: 'pf-ch-pills', 'aria-hidden': 'true' });
    var rows = [[], []], bands = [], tags = [];
    var light = function (i) {
      box.classList.toggle('focus', i != null);
      facts.forEach(function (f, k) { [rows[0][k], rows[1][k], bands[k], tags[k]].forEach(function (el) { if (el) { el.classList.toggle('on', k === i); } }); });
    };
    var sheet = function (side) {
      var d = side ? r.doc : r.prev, key = side ? 'atNew' : 'atOld';
      var order = facts.map(function (f, i) { return i; }).sort(function (a, b) { return facts[a][key] - facts[b][key] || a - b; });
      var body = h('div', { class: 'pf-ch-paper-body' }, lines([92, 74]));
      order.forEach(function (i, n) {
        var f = facts[i], v = value(f, side ? f.new : f.old, true);
        var row = h('button', { type: 'button', class: 'pf-ch-row t-' + CH.tone(f, type), 'aria-label': name(f) + ': ' + v + (side ? ', ' + [diffText(f), pctText(f)].filter(Boolean).join(', ') : ''),
          onclick: function () { if (onPick) { onPick(i, f); } }, onmouseenter: function () { light(i); }, onmouseleave: function () { light(null); }, onfocus: function () { light(i); }, onblur: function () { light(null); } },
          h('span', { text: name(f) }), h('b', { text: v }), side ? h('em', { text: pctText(f) || diffText(f) }) : null);
        rows[side][i] = row;
        body.appendChild(row);
        body.appendChild(lines(n % 2 ? [88] : [96, 61]));
      });
      if (!facts.length) { body.appendChild(lines([96, 88, 92, 60])); body.appendChild(lines([90, 96, 48])); }
      return h('article', { class: 'pf-ch-paper ' + (side ? 'new' : 'old') },
        h('header', null, h('span', { class: 'pf-ch-when', text: t(side ? 'ch_new' : 'ch_old') }), h('b', { text: d.correspondent || d.name }), h('time', { datetime: d.date || '', text: d.date ? PF.date(d.date, 'long') : '–' })),
        body);
    };
    box.appendChild(sheet(0));
    box.appendChild(h('div', { class: 'pf-ch-gap', 'aria-hidden': 'true' }));
    box.appendChild(sheet(1));
    facts.forEach(function (f, i) {
      bands[i] = PF.svg('path', { class: 'pf-ch-band t-' + CH.tone(f, type) });
      svg.appendChild(bands[i]);
      tags[i] = h('span', { class: 'pf-ch-pill t-' + CH.tone(f, type) }, h('i', { text: arrow(f) }), h('span', { text: pctText(f) || diffText(f) || span(f.new) }));
      pills.appendChild(tags[i]);
    });
    box.appendChild(svg);
    box.appendChild(pills);
    var place = function () {
      var b = box.getBoundingClientRect(), k = box.offsetWidth ? b.width / box.offsetWidth : 0; /* k: drawn inside something scaled */
      if (!k || !facts.length) { return; }
      var rect = function (el) { var r = el.getBoundingClientRect(); return { l: (r.left - b.left) / k, r: (r.right - b.left) / k, t: (r.top - b.top) / k, h: r.height / k }; };
      var stacked = getComputedStyle(box).getPropertyValue('--stack').trim() === '1', mids = [], w = b.width / k, hh = b.height / k;
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hh); svg.setAttribute('width', w); svg.setAttribute('height', hh);
      facts.forEach(function (f, i) {
        var x = rect(rows[0][i]), y = rect(rows[1][i]);
        if (stacked) {
          bands[i].setAttribute('d', CH.bracket(x.r, x.t + x.h / 2, y.t + y.h / 2, 12 + i * 5, 4));
        } else {
          bands[i].setAttribute('d', CH.ribbon(x.r, x.t + 3, x.h - 6, y.l, y.t + 3, y.h - 6));
          /* close to the new value: ribbons cross in the middle */
          mids.push(0.12 * (x.t + x.h / 2) + 0.88 * (y.t + y.h / 2));
          tags[i].style.left = x.r + (y.l - x.r) * 0.6 + 'px';
        }
      });
      CH.spread(mids, 32).forEach(function (m, i) { tags[i].style.top = m + 'px'; });
    };
    if (root.ResizeObserver) { new ResizeObserver(place).observe(box); } else { setTimeout(place, 60); }
    if (!PF.reduced()) {
      PF.animate(pills, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 260, fill: 'backwards' });
      PF.animate(svg, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 700, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    return box;
  }

  PF.changesHero = hero;

  function ibanNote(r) {
    var f = (r.facts || []).filter(function (x) { return x.kind === 'iban'; })[0], who = r.doc.correspondent || r.doc.name;
    if (!f) { return null; }
    if (f.level !== 'warn') { return h('div', { class: 'pf-note' }, PF.icon('bank', 18), h('span', { text: f.level === 'debit' ? t('ch_iban_debit') : t('ch_iban_known', { name: who }) })); }
    return h('section', { class: 'pf-ch-alert', role: 'note', 'aria-label': t('ch_iban_title') },
      h('span', { class: 'pf-ch-alert-ico', 'aria-hidden': 'true' }, PF.icon('alert', 24)),
      h('div', null, h('h3', { text: t('ch_iban_title') }), h('p', { text: t('ch_iban_text', { name: who }) + (f.added ? ' ' + t('ch_iban_added') : '') }),
        h('dl', { class: 'pf-ch-ibans' }, h('div', null, h('dt', { text: t('ch_old') }), h('dd', { text: value(f, f.old) })), h('div', null, h('dt', { text: t('ch_new') }), h('dd', { class: 'new', text: value(f, f.new) })))));
  }

  function basis(y) {
    var x = PER_YEAR[y.period] || 1, p = t('ch_p_' + y.period);
    if (y.basis === 'stated') { return x === 1 ? t('ch_basis_stated1', { p: p }) : t('ch_basis_stated', { p: p, x: x }); }
    return x === 1 ? t('ch_basis_rhythm1', { n: y.bills, p: p }) : t('ch_basis_rhythm', { n: y.bills, p: p, x: x });
  }
  function yearText(y, cur) { return signed(PF.money(Math.abs(y.cents), y.cur || cur), y.cents); }

  function headline(r) {
    var y = r.yearly;
    if (!y) { return null; }
    return h('div', { class: 'pf-ch-year t-' + (r.doc.type === 'bank' ? 'flat' : ((y.cents > 0) === (r.doc.type !== 'payslip') ? 'up' : 'down')) }, h('b', { text: yearText(y, r.doc.currency) }), h('span', { text: t('ch_per_year') }), h('small', { text: basis(y) }));
  }

  function quote(side, sentence, raw) {
    if (!sentence) { return h('blockquote', { class: 'none' }, h('small', { text: t(side) }), h('p', { class: 'pf-muted', text: t('ch_not_in_text') })); }
    var m = CH.mark(sentence, raw);
    return h('blockquote', null, h('small', { text: t(side) }), h('p', null, m[0], m[1] ? h('mark', { text: m[1] }) : null, m[2]));
  }

  function card(f, type) {
    var tone = CH.tone(f, type);
    return h('article', { class: 'pf-ch-fact t-' + tone, tabindex: '-1' },
      h('header', null, h('span', { class: 'pf-ch-ico', 'aria-hidden': 'true' }, PF.icon(ICON[f.kind], 16)), h('h4', { text: name(f) }), f.times > 1 ? h('small', { class: 'pf-muted', text: t('ch_times', { n: f.times }) }) : null),
      h('div', { class: 'pf-ch-move' }, h('s', { text: value(f, f.old) }), h('span', { class: 'pf-ch-arrow', 'aria-hidden': 'true', text: '→' }), h('strong', { text: value(f, f.new) }),
        diffText(f) || pctText(f) ? h('span', { class: 'pf-ch-delta' }, [diffText(f), pctText(f)].filter(Boolean).join(' · ')) : null),
      f.yearly ? h('p', { class: 'pf-ch-basis' }, h('b', { text: yearText(f.yearly, f.cur) + ' ' + t('ch_per_year') }), ' ', basis(f.yearly)) : (f.main ? h('p', { class: 'pf-ch-basis', text: t('ch_no_year') }) : null),
      h('div', { class: 'pf-ch-quotes' }, quote('ch_old', f.oldSentence, f.oldRaw), quote('ch_new', f.newSentence, f.newRaw)));
  }

  function textDiff(d) {
    var pre = h('div', { class: 'pf-ch-text' });
    CH.fold(d.ops).forEach(function (o) {
      if (o.op === 'fold') {
        var b = h('button', { type: 'button', class: 'pf-ch-fold', 'aria-expanded': 'false', onclick: function () { b.replaceWith(h('span', { text: o.b })); } }, PF.icon('more', 14), t('ch_unchanged_lines', { n: o.n }));
        pre.appendChild(b);
      } else if (o.op === '=') { pre.appendChild(h('span', { text: o.b })); } else {
        if (o.a) { pre.appendChild(h('del', { text: o.a.replace(/\s+$/, '') })); pre.appendChild(document.createTextNode(o.b ? ' ' : (/\n$/.test(o.a) ? '\n' : ' '))); }
        if (o.b) { pre.appendChild(h('ins', { text: o.b.replace(/\s+$/, '') })); pre.appendChild(document.createTextNode(/\n$/.test(o.b) ? '\n' : ' ')); }
      }
    });
    return pre;
  }

  function picker(r, save) {
    var list = h('div', { class: 'pf-ch-cands' }), all = null;
    var draw = function (docs) {
      list.innerHTML = '';
      if (!docs.length) { list.appendChild(h('p', { class: 'pf-muted', text: t('ch_pick_empty') })); }
      docs.slice(0, 12).forEach(function (d) {
        var on = r.prev && r.prev.id === d.id;
        list.appendChild(h('button', { type: 'button', class: 'pf-ch-cand' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function () { save(d.id); } },
          h('span', { class: 'pf-ch-cico', style: { '--c': PF.typeColor(d.type) } }, PF.icon(PF.typeIcon(d.type), 15)), h('span', { class: 'pf-ch-cname' }, h('b', { text: d.date ? PF.date(d.date) : '–' }), h('small', { text: d.name })), h('span', { class: 'pf-ch-camt', text: d.amount != null ? PF.money(d.amount, d.currency) : '' })));
      });
    };
    var search = h('input', { type: 'search', class: 'pf-input', placeholder: t('ch_pick_search'), 'aria-label': t('ch_pick_search') });
    var find = function () {
      var q = search.value.trim().toLowerCase();
      if (!q) { draw(r.candidates); return; }
      if (!all) { all = PF.api('GET', '/api/index').then(function (x) { return x.docs || []; }); all.catch(function () { all = null; }); }
      all.then(function (docs) {
        if (search.value.trim().toLowerCase() !== q) { return; }
        draw(docs.filter(function (d) { return d.id !== r.doc.id && q.split(/\s+/).every(function (w) { return (d.name + ' ' + (d.correspondent || '') + ' ' + (d.date || '')).toLowerCase().indexOf(w) >= 0; }); }));
      }).catch(function () { draw([]); });
    };
    search.addEventListener('input', find);
    draw(r.candidates);
    return h('details', { class: 'pf-ch-pick', open: !r.prev }, h('summary', null, PF.icon('search', 15), t('ch_pick')),
      r.doc.correspondent && r.candidates.length ? h('p', { class: 'pf-muted', text: t('ch_pick_sub', { name: r.doc.correspondent }) }) : null, search, list,
      h('div', { class: 'pf-actions' }, r.how !== 'off' ? h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: function () { save(0); } }, PF.icon('close', 14), t('ch_pick_none')) : null,
        r.how !== 'auto' ? h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { save(null); } }, PF.icon('sparkle', 14), t('ch_pick_auto')) : null));
  }

  function whyText(r) { return r.how === 'manual' ? t('ch_picked') : ((r.match.shared || []).length ? t('ch_auto_ref') : t('ch_auto_text')); }
  function noneText(r) { return r.how === 'off' ? t('ch_off') : (r.match.why === 'ambiguous' ? t('ch_ambiguous') : t('ch_none')); }

  /* the whole comparison; save(prevId|0|null) */
  function full(r, save, leave) {
    var out = h('div', { class: 'pf-ch' });
    if (!r.prev) {
      out.appendChild(h('div', { class: 'pf-note' }, PF.icon('search', 18), h('span', { text: noneText(r) })));
      out.appendChild(picker(r, save));
      return out;
    }
    var facts = r.facts, moved = facts.filter(function (f) { return !f.rolled; }), rolled = facts.filter(function (f) { return f.rolled; }), cards = [];
    var go = function (d) { return h('a', { class: 'pf-btn pf-btn-s', href: '#doc/' + d.id, title: d.name, onclick: leave }, PF.icon('file', 14), PF.date(d.date) || d.name); };
    out.appendChild(h('div', { class: 'pf-ch-bar' }, go(r.prev), h('span', { 'aria-hidden': 'true', text: '→' }), go(r.doc), h('span', { class: 'pf-ch-why' }, PF.icon(r.how === 'manual' ? 'edit' : 'link', 13), whyText(r))));
    PF.append(out, ibanNote(r));
    if (r.noText) { out.appendChild(h('div', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('ch_no_text') }))); } else if (r.diff && r.diff.likeness < 0.3) { out.appendChild(h('div', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('ch_unlike') }))); }
    PF.append(out, headline(r));
    out.appendChild(hero(r, function (i, f) { var el = cards[moved.indexOf(f)]; if (el) { if (el.hidden) { more.click(); } el.scrollIntoView({ behavior: PF.reduced() ? 'auto' : 'smooth', block: 'center' }); el.focus({ preventScroll: true }); } }));
    if (r.diff && !r.noText) { out.appendChild(h('p', { class: 'pf-ch-words' }, h('span', { class: 'gone', text: t('ch_words_gone', { n: r.diff.removed }) }), h('span', { class: 'add', text: t('ch_words_new', { n: r.diff.added }) }))); }

    var more = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { cards.forEach(function (c) { c.hidden = false; }); more.remove(); } }, PF.icon('plus', 14), t('ch_more', { n: moved.length - 8 }));
    var sec = h('section', { class: 'pf-ch-facts' }, h('h3', { text: t('ch_facts') }));
    if (!moved.length) { sec.appendChild(h('p', { class: 'pf-muted', text: t('ch_nothing') })); }
    moved.forEach(function (f, i) { var c = card(f, r.doc.type); c.hidden = i >= 8; cards.push(c); sec.appendChild(c); });
    if (moved.length > 8) { sec.appendChild(more); }
    if (rolled.length) {
      sec.appendChild(h('details', { class: 'pf-ch-rolled' }, h('summary', { text: t('ch_rolled') + ' (' + rolled.length + ')' }), h('ul', null, rolled.map(function (f) { return h('li', null, h('span', { text: name(f) }), h('b', { text: value(f, f.old) + ' → ' + value(f, f.new) })); }))));
    }
    out.appendChild(sec);
    if (r.diff && !r.noText) {
      var same = r.diff.ops.every(function (o) { return o[0] === '='; });
      out.appendChild(h('section', { class: 'pf-ch-textsec' }, h('h3', { text: t('ch_text') }), h('p', { class: 'pf-muted', text: same ? t('ch_text_same') : t('ch_text_sub') }), r.diff.cut ? h('p', { class: 'pf-muted', text: t('ch_cut') }) : null, same ? null : textDiff(r.diff)));
    }
    out.appendChild(picker(r, save));
    var up = facts.some(function (f) { return CH.tone(f, r.doc.type) === 'up'; });
    out.appendChild(h('div', { class: 'pf-actions' }, up ? h('a', { class: 'pf-btn pf-btn-s', href: '#insights/savings', onclick: leave }, PF.icon('wallet', 14), t('ch_to_savings')) : null, up ? h('a', { class: 'pf-btn pf-btn-s', href: '#insights/subscriptions', onclick: leave }, PF.icon('repeat', 14), t('ch_to_subs')) : null,
      r.doc.correspondent ? h('a', { class: 'pf-btn pf-btn-s', href: '#c/' + encodeURIComponent(r.doc.correspondent), onclick: leave }, PF.icon('folder', 14), t('ch_to_sender', { name: r.doc.correspondent })) : null));
    return out;
  }

  PF.changesModal = function (id, ctx, onChange) {
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' })), back = document.activeElement, dead = false, dirty = false;
    var body = h('div', { class: 'pf-ch-mbody' }, h('div', { class: 'pf-skel pf-skel-card' }));
    var who = h('p', { class: 'pf-sub' });
    var x = h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close') }, PF.icon('close', 20));
    var box = h('div', { class: 'pf-modal pf-ch-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ch_title') }, h('div', { class: 'pf-ch-mhead' }, h('div', null, h('h2', { text: t('ch_title') }), who), x), body);
    var close = function () {
      if (dead) { return; }
      dead = true;
      document.removeEventListener('keydown', onKey, true);
      PF.animate(box, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 160 }).then(function () { wrap.remove(); if (back && back.isConnected) { back.focus(); } });
      if (dirty && onChange) { onChange(); }
    };
    var onKey = function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') { return; }
      var all = Array.prototype.filter.call(box.querySelectorAll('a[href],button,input,summary'), function (el) { return el.offsetParent !== null && !el.disabled; });
      var a = all[0], z = all[all.length - 1];
      if (!box.contains(document.activeElement) || (e.shiftKey && document.activeElement === a)) { e.preventDefault(); (e.shiftKey ? z : a).focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    var show = function (r) {
      if (dead) { return; }
      who.textContent = [r.doc.correspondent || r.doc.name, PF.typeLabel(r.doc.type)].filter(Boolean).join(' · ');
      body.innerHTML = '';
      body.appendChild(full(r, save, close));
    };
    var fail = function (e) { if (body.querySelector('.pf-skel')) { close(); } ctx.fail(e); };
    var save = function (prev) {
      PF.api('POST', '/api/doc/' + id + '/changes', { prev: prev }).then(function (r) { dirty = true; PF.toast(t('ch_saved')); show(r); box.scrollTop = 0; x.focus(); }).catch(fail);
    };
    x.addEventListener('click', close);
    wrap.firstChild.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    x.focus();
    PF.api('GET', '/api/doc/' + id + '/changes').then(show).catch(fail);
  };

  function chip(f, type) { return h('li', { class: 't-' + CH.tone(f, type) }, h('span', { text: name(f) }), h('b', { text: value(f, f.old, true) + ' → ' + value(f, f.new, true) }), pctText(f) ? h('em', { text: pctText(f) }) : null); }

  /* document view: loads by itself, stays silent when there is nothing to say */
  PF.changesBlock = function (doc, ctx) {
    var box = h('div', { class: 'pf-ch-block', hidden: true });
    if (doc.status !== 'filed' && doc.status !== 'review') { return box; }
    var load = function () {
      PF.api('GET', '/api/doc/' + doc.id + '/changes?brief=1').then(function (r) {
        box.innerHTML = '';
        if (!r || !r.doc || (!r.prev && !(r.candidates || []).length)) { box.hidden = true; return; }
        box.hidden = false;
        var open = function () { PF.changesModal(doc.id, ctx, load); };
        if (!r.prev) { box.className = 'pf-ch-block quiet'; box.appendChild(h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-btn-ghost', onclick: open }, PF.icon('copy', 14), t('ch_compare_older'))); return; }
        var facts = CH.heroFacts(r.facts, 3), warn = facts.some(function (f) { return f.level === 'warn'; });
        box.className = 'pf-ch-block' + (warn ? ' warn' : '');
        PF.append(box, [h('div', { class: 'pf-ch-bh' }, h('span', { class: 'pf-ch-mini', 'aria-hidden': 'true' }, h('i'), h('i')), h('b', { text: t(facts.length ? 'ch_since' : 'ch_same_since', { d: PF.date(r.prev.date) }) }),
          h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: open }, PF.icon('copy', 14), t('ch_compare'))),
        warn ? h('p', { class: 'pf-ch-bw' }, PF.icon('alert', 15), h('span', { text: t('ch_iban_title') })) : null,
        facts.length ? h('ul', { class: 'pf-ch-chips' }, facts.map(function (f) { return chip(f, r.doc.type); })) : null,
        r.yearly ? h('p', { class: 'pf-ch-basis' }, h('b', { text: yearText(r.yearly, r.doc.currency) + ' ' + t('ch_per_year') }), ' ', basis(r.yearly)) : null]);
      }).catch(function () { box.hidden = true; });
    };
    load();
    return box;
  };

  /* ------------------------------------------------------------------ Insights page */
  PF.views.changes = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-ch' }, c.section(t('ch_title'), t('ch_sub')));
    var body = h('div', { class: 'pf-ch' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    host.appendChild(box);
    var load = function () { PF.api('GET', '/api/changes').then(function (r) { draw(body, r, c, load); }).catch(c.fail); };
    load();
  };

  function kpi(v, label, sub, cls) { return h('div', { class: 'pf-card pf-ch-k ' + (cls || '') }, h('b', { text: v }), h('span', { text: label }), sub ? h('small', { text: sub }) : null); }

  function draw(body, r, c, reload) {
    body.innerHTML = '';
    var items = r.items || [];
    if (!items.length) {
      var q = r.quiet > 0;
      body.appendChild(h('section', { class: 'pf-card pf-empty pf-ch-empty' }, h('div', { class: 'pf-ch-ghost', 'aria-hidden': 'true' }, h('i', null, lines([80, 60, 90])), h('em'), h('i', null, lines([80, 70, 50]))), h('h3', { text: t(q ? 'ch_empty_quiet' : 'ch_empty_title') }), h('p', { class: 'pf-muted', text: q ? t('ch_empty_quiet_text', { n: r.quiet }) : t('ch_empty') })));
      return;
    }
    var sum = CH.yearSum(items), top = sum.sums[0];
    var stage = h('section', { class: 'pf-card pf-ch-stage', 'aria-live': 'polite' }), rows = [], token = 0;
    var select = function (i, move) {
      var it = items[i], mine = ++token;
      rows.forEach(function (el, k) { el.classList.toggle('on', k === i); el.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      if (move) { stage.scrollIntoView({ behavior: PF.reduced() ? 'auto' : 'smooth', block: 'start' }); }
      PF.api('GET', '/api/doc/' + it.doc.id + '/changes?brief=1').then(function (d) {
        if (mine !== token || !stage.isConnected) { return; }
        stage.innerHTML = '';
        var open = function () { PF.changesModal(it.doc.id, c, reload); };
        stage.appendChild(h('div', { class: 'pf-ch-sh' }, h('span', { class: 'pf-avatar', style: { background: 'hsl(' + PF.hue(it.doc.correspondent || '') + ' 70% 45%)' }, 'aria-hidden': 'true', text: PF.initials(it.doc.correspondent || '') }), h('div', null, h('h3', { text: it.doc.correspondent || it.doc.name }), h('small', { class: 'pf-muted', text: PF.typeLabel(it.doc.type) })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: open }, PF.icon('copy', 15), t('ch_details'))));
        if (!d.prev) { reload(); return; }
        PF.append(stage, [ibanNote(d), headline(d), hero(d, open)]);
      }).catch(c.fail);
    };
    stage.appendChild(h('div', { class: 'pf-skel pf-skel-card' }));
    body.appendChild(stage);
    body.appendChild(h('div', { class: 'pf-ch-kpis' }, kpi(String(items.length), t('ch_k_letters')),
      top ? kpi(sum.sums.map(function (s) { return signed(PF.money(Math.abs(s.cents), s.cur), s.cents); }).join(' · '), t('ch_k_year'), t('ch_k_year_n', { n: sum.n }), top.cents > 0 ? 't-up' : 't-down') : kpi('–', t('ch_k_year'), t('ch_k_none')),
      kpi(String(r.quiet), t('ch_k_quiet'))));
    var list = h('div', { class: 'pf-ch-list' });
    items.forEach(function (it, i) {
      var f = it.facts[0], tone = CH.tone(f, it.doc.type);
      var el = h('button', { type: 'button', class: 'pf-ch-item' + (it.iban === 'warn' ? ' warn' : ''), 'aria-pressed': 'false', onclick: function () { select(i, true); } },
        h('span', { class: 'pf-avatar', style: { background: 'hsl(' + PF.hue(it.doc.correspondent || '') + ' 70% 45%)' }, 'aria-hidden': 'true', text: PF.initials(it.doc.correspondent || '') }),
        h('span', { class: 'pf-ch-iname' }, h('b', { text: it.doc.correspondent || it.doc.name }), h('small', { text: PF.typeLabel(it.doc.type) + ' · ' + PF.date(it.doc.date) })),
        h('span', { class: 'pf-ch-ifact' }, h('small', { text: name(f) + (it.count > 1 ? ' · ' + t('ch_more', { n: it.count - 1 }) : '') }), h('b', { text: value(f, f.old, true) + ' → ' + value(f, f.new, true) })),
        h('span', { class: 'pf-ch-ival t-' + (it.yearly ? CH.tone({ kind: 'amount', main: true, delta: it.yearly.cents }, it.doc.type) : tone) }, it.yearly ? [h('b', { text: yearText(it.yearly, it.doc.currency) }), h('small', { text: t('ch_per_year') })] : h('b', { text: it.iban === 'warn' ? t('ch_other_account') : (pctText(f) || diffText(f) || '') })));
      rows.push(el);
      list.appendChild(el);
    });
    body.appendChild(h('section', { class: 'pf-card' }, h('h3', { text: t('ch_list') }), list));
    body.appendChild(h('p', { class: 'pf-muted pf-ch-foot' }, t('ch_range', { n: r.compared }) + (r.partial ? ' ' + t('ch_partial') : ''), ' ', h('a', { class: 'pf-link', href: '#insights/savings', text: t('ch_to_savings') })));
    select(0, false);
  }
})(typeof window !== 'undefined' ? window : globalThis);
