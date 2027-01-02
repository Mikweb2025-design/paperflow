/* Paperflow - the engine of "Paid?": reads a bank export (CSV, CAMT.053 XML, MT940) and pairs its bookings with bills. It runs in the
 * browser only: no request, no storage, no logging, so the export never leaves the device. Pure functions, no DOM.
 * The signals and the name and number rules are those of lib/Domain/PaymentMatcher.php and BankStatement.php (same test vectors).
 * XML goes through a small reader of its own that knows no DOCTYPE and no entities except the five built-in ones, so nothing can be
 * fetched or blown up. Browser: PFPaid. Node: require() (tests/frontend/paid.test.js). */
(function (root) {
  'use strict';
  var PE = {};
  PE.MAX_BYTES = 12 * 1024 * 1024;
  PE.MAX_ROWS = 20000;
  PE.MAX_NODES = 1500000;
  PE.MAX_CELL = 4000;

  function fail(code, detail) { var e = new Error(code); e.code = code; e.detail = detail || ''; return e; }

  /* ------------------------------------------------------------------ small helpers */
  var DAY = 86400000;
  PE.iso = function (y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) { y += y >= 70 ? 1900 : 2000; }
    var t = new Date(Date.UTC(y, m - 1, d));
    return y >= 1950 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
  };
  PE.day = function (iso) { var p = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return p ? Math.round(Date.UTC(+p[1], +p[2] - 1, +p[3]) / DAY) : null; };
  PE.fromDay = function (n) { return new Date(n * DAY).toISOString().slice(0, 10); };
  PE.fold = function (s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };
  PE.flat = function (s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  PE.ibanOk = function (raw) {
    var s = PE.flat(raw);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) { return false; }
    var r = s.slice(4) + s.slice(0, 4), mod = 0;
    for (var i = 0; i < r.length; i++) {
      var c = r.charCodeAt(i), v = c >= 65 ? c - 55 : c - 48;
      mod = (v > 9 ? mod * 100 + v : mod * 10 + v) % 97;
    }
    return mod === 1;
  };
  /* valid IBANs inside a text, with or without spaces and directly followed by other words */
  PE.ibansIn = function (text) {
    var out = [], m, re = /(^|[^A-Z0-9])([A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,34})/g, u = String(text || '').toUpperCase().slice(0, PE.MAX_CELL);
    while ((m = re.exec(u))) {
      var f = m[2].replace(/ /g, '');
      for (var n = Math.min(34, f.length); n >= 15; n--) { if (PE.ibanOk(f.slice(0, n))) { if (out.indexOf(f.slice(0, n)) < 0) { out.push(f.slice(0, n)); } break; } }
    }
    return out;
  };

  /* ------------------------------------------------------------------ bytes -> text -> format */
  PE.decode = function (bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length > PE.MAX_BYTES) { throw fail('too_big'); }
    var enc = null;
    if (b[0] === 0xFF && b[1] === 0xFE) { enc = 'utf-16le'; } else if (b[0] === 0xFE && b[1] === 0xFF) { enc = 'utf-16be'; } else if (b.length > 3 && b[1] === 0 && b[3] === 0) { enc = 'utf-16le'; } else if (b.length > 3 && b[0] === 0 && b[2] === 0) { enc = 'utf-16be'; }
    if (enc) { return new TextDecoder(enc).decode(b).replace(/^\ufeff/, ''); }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\ufeff/, ''); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  };
  PE.sniff = function (text) {
    var head = text.slice(0, 4000).replace(/^\s+/, '');
    if (/^%PDF/.test(head)) { return 'pdf'; }
    if (/^PK\x03\x04/.test(head)) { return 'zip'; }
    if (/^\u00d0\u00cf\u0011\u00e0/.test(head)) { return 'xls'; }
    if (head[0] === '<') { return 'xml'; }
    if (/^:20:/m.test(head) && /^:(?:25|60F|60M|61):/m.test(head)) { return 'mt940'; }
    return 'csv';
  };

  /* one file -> {format, account, from, to, stated, rows: [{date, value, amount, cur, name, iban, ref, text, type}], skipped} */
  PE.parse = function (bytes, today) {
    var text = PE.decode(bytes).replace(/\r\n?/g, '\n').replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-');
    var f = PE.sniff(text), r;
    if (f === 'pdf' || f === 'zip' || f === 'xls') { throw fail(f); }
    r = f === 'xml' ? PE.camt(text) : f === 'mt940' ? PE.mt940(text) : PE.csv(text);
    r.format = f === 'xml' ? 'camt' : f;
    if (!r.rows.length) { throw fail('no_rows'); }
    var days = r.rows.map(function (x) { return x.date; }).sort();
    r.stated = !!(r.from && r.to);
    if (!r.from || r.from > days[0]) { r.from = days[0]; }
    if (!r.to || r.to < days[days.length - 1]) { r.to = days[days.length - 1]; }
    // a period that ends in the future proves nothing about the days that have not happened when the file was made
    [r.made, today].forEach(function (d) { if (d && r.to > d && d >= days[days.length - 1]) { r.to = d; } });
    return r;
  };

  /* ------------------------------------------------------------------ CSV */
  PE.rows = function (text, delim, max) {
    var out = [], row = [], cell = '', q = false, n = text.length, i = 0;
    var push = function () { row.push(cell.length > PE.MAX_CELL ? cell.slice(0, PE.MAX_CELL) : cell); cell = ''; };
    while (i < n) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
        var e = text.indexOf('"', i); if (e < 0) { e = n; }
        cell += text.slice(i, e); i = e; continue;
      }
      if (c === '"' && cell.trim() === '') { q = true; cell = ''; i++; continue; }
      if (c === delim) { push(); i++; continue; }
      if (c === '\n') {
        push();
        if (row.length > 1 || row[0].trim() !== '') { out.push(row); if (max && out.length >= max) { return out; } }
        row = []; i++; continue;
      }
      var j = i + 1;
      while (j < n && text[j] !== delim && text[j] !== '\n' && text[j] !== '"') { j++; }
      cell += text.slice(i, j); i = j;
    }
    push();
    if (row.length > 1 || row[0].trim() !== '') { out.push(row); }
    return out;
  };

  var head = function (s) {
    return PE.fold(String(s).replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue')).replace(/["']/g, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/_/g, ' ').replace(/\*/g, '')
      .replace(/\s*\/\s*/g, '/').replace(/\b(?:in )?(?:eur|euro)\b|€/g, ' ').replace(/[.:]+$/g, '').replace(/\s+/g, ' ').trim();
  };
  var COLS = {
    date: ['buchungstag', 'buchungsdatum', 'booking date', 'data contabile', 'data operazione', 'data registrazione', 'buchung', 'transaction date', 'completed date', 'date completed', 'datum', 'date', 'data'],
    value: ['valutadatum', 'wertstellung', 'wertstellungsdatum', 'value date', 'data valuta', 'wert', 'valuta', 'started date'],
    amount: ['betrag', 'umsatz', 'amount', 'importo', 'betrag der buchung'],
    debit: ['soll', 'belastung', 'belastungen', 'ausgang', 'ausgaben', 'addebiti', 'addebito', 'uscite', 'dare', 'debit', 'money out', 'paid out'],
    credit: ['haben', 'gutschrift', 'gutschriften', 'eingang', 'einnahmen', 'accrediti', 'accredito', 'entrate', 'avere', 'credit', 'money in', 'paid in'],
    sign: ['soll/haben', 's/h', 'soll/haben kennzeichen', 'sollhabenkennzeichen', 'dare/avere', 'd/a', 'segno', 'credit/debit'],
    name: ['beguenstigter/zahlungspflichtiger', 'auftraggeber/empfaenger', 'empfaenger/auftraggeber', 'auftraggeber/beguenstigter', 'beguenstigter/auftraggeber', 'name zahlungsbeteiligter', 'empfaenger/zahlungspflichtiger', 'auftraggeber/zahlungsempfaenger',
      'partner name', 'payee', 'counterparty', 'counterparty name', 'beneficiario/ordinante', 'ordinante/beneficiario', 'controparte', 'beneficiario', 'ordinante', 'empfaenger', 'auftraggeber', 'name'],
    nameOut: ['zahlungsempfaengerin', 'zahlungsempfaenger'],
    nameIn: ['zahlungspflichtiger', 'zahlungspflichtige'],
    iban: ['kontonummer/iban', 'iban/kontonummer', 'iban zahlungsbeteiligter', 'partner iban', 'counterparty iban', 'iban controparte', 'iban beneficiario', 'iban', 'account number', 'kontonummer'],
    ref: ['verwendungszweck', 'payment reference', 'causale', 'remittance information', 'descrizione completa', 'reference', 'descrizione operazione', 'descrizione operazioni', 'descrizione', 'dettagli', 'details', 'buchungsdetails', 'description', 'buchungstext'],
    type: ['buchungstext', 'umsatzart', 'umsatztyp', 'vorgang', 'transaction type', 'type', 'tipo operazione', 'operazione', 'tipologia'],
    cur: ['waehrung', 'currency', 'divisa'],
    account: ['auftragskonto', 'iban auftragskonto', 'iban kontoinhaber', 'eigenes konto', 'own account', 'account iban', 'iban conto'],
    state: ['status', 'state', 'stato', 'info']
  };
  var EXTRA = /^(?:verwendungszweck|payment reference|causale|descrizione|descrizione (?:completa|operazion[ei])|dettagli|details|description|buchungstext|vorgang|kundenreferenz|bemerkung|notiz|notes?|reference|remittance information|operazione|glaeubiger|mandatsreferenz)\b/;
  var PENDING = /vorgemerkt|vormerk|pending|ausstehend|non contabilizzat|da contabilizzare|in sospeso|in attesa|reverted|declined|failed|storniert vor/;

  PE.header = function (row) {
    var names = row.map(head), map = {}, used = {};
    Object.keys(COLS).forEach(function (k) {
      for (var i = 0; i < COLS[k].length; i++) {
        var at = -1;
        for (var j = 0; j < names.length; j++) { if (names[j] === COLS[k][i] && !used[j]) { at = j; break; } }
        if (at >= 0) { map[k] = at; if (k !== 'type') { used[at] = k !== 'ref' || names[at] !== 'buchungstext'; } break; }
      }
    });
    if (map.date == null || (map.amount == null && map.debit == null && map.credit == null)) { return null; }
    // "Descrizione" next to "Causale": the short one is who got the money
    if (map.name == null && map.nameOut == null && map.ref != null && ['causale', 'descrizione completa', 'verwendungszweck', 'dettagli'].indexOf(names[map.ref]) >= 0) {
      ['descrizione', 'description', 'operazione'].some(function (n) { var j = names.indexOf(n); if (j >= 0 && j !== map.ref) { map.name = j; return true; } return false; });
    } else if (map.name == null && map.nameOut == null && map.ref != null && names[map.ref] === 'description') { map.name = map.ref; }
    map.extra = names.map(function (n, j) { return EXTRA.test(n) ? j : -1; }).filter(function (j) { return j >= 0; });
    return map;
  };

  PE.csvDate = function (s, us) {
    s = String(s || '').trim();
    var m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s);
    if (m) { return PE.iso(m[1], m[2], m[3]); }
    m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}|\d{2})(?!\d)/.exec(s);
    return m ? (us ? PE.iso(m[3], m[1], m[2]) : PE.iso(m[3], m[2], m[1])) : null;
  };
  /* comma: the file writes decimals with a comma */
  PE.csvAmount = function (s, comma) {
    s = String(s || '').replace(/eur|€|chf|usd|\$|\s|'|"/gi, '');
    var neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    s = s.replace(/[()+-]/g, '');
    if (!/^\d[\d.,]*$/.test(s)) { return null; }
    s = comma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    if (!/^\d+(?:\.\d+)?$/.test(s)) { return null; }
    var c = Math.round(parseFloat(s) * 100);
    return c > 1e13 ? null : neg ? -c : c;
  };
  PE.commaDecimals = function (cells) {
    var comma = 0, point = 0;
    cells.forEach(function (c) { c = String(c || '').replace(/[^\d.,]/g, ''); if (/,\d{1,2}$/.test(c)) { comma++; } else if (/\.\d{1,2}$/.test(c)) { point++; } });
    return comma >= point;
  };

  /* no known heading: find the columns by what is in them */
  function guess(rows) {
    var width = Math.max.apply(null, rows.slice(0, 50).map(function (r) { return r.length; })), map = { extra: [] }, best = 0, body = rows.slice(0, 400);
    for (var j = 0; j < width; j++) {
      var dates = 0, nums = 0, neg = 0, flips = 0, last = 0, filled = 0;
      body.forEach(function (r) {
        var v = String(r[j] || '').trim();
        if (!v) { return; }
        filled++;
        if (PE.csvDate(v)) { dates++; return; }
        if (/\d[.,]\d{2}\D*$/.test(v) && PE.csvAmount(v, /,\d{2}\D*$/.test(v)) != null) { nums++; var s = /-/.test(v) ? -1 : 1; if (s < 0) { neg++; } if (last && s !== last) { flips++; } last = s; }
      });
      if (dates >= 2 && dates >= filled * 0.7) { if (map.date == null) { map.date = j; } else if (map.value == null) { map.value = j; } } else if (nums >= 2 && nums >= filled * 0.7) { if (neg && neg + flips + 1 > best) { best = neg + flips + 1; map.amount = j; } } else if (filled) { map.extra.push(j); }
    }
    return map.date != null && map.amount != null ? map : null;
  }

  function period(text) {
    var d = '(\\d{1,2}[.\\/]\\d{1,2}[.\\/]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})', m = new RegExp('(?:zeitraum|periodo|umsaetze|ums[aä]tze|von|vom|dal|from|period|movimenti)[^\\n\\d]{0,40}' + d + '[^\\n\\d]{1,12}' + d, 'i').exec(text);
    var a = m && PE.csvDate(m[1]), b = m && PE.csvDate(m[2]);
    var made = /(?:erstellt am|erzeugt am|stand|created|generat[oa] il|data di (?:estrazione|creazione))[^\n\d]{0,12}(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}|\d{4}-\d{2}-\d{2})/i.exec(text);
    return { from: a && b && a <= b ? a : null, to: a && b && a <= b ? b : null, made: made ? PE.csvDate(made[1]) : null };
  }

  PE.csv = function (text) {
    var pick = null, guessed = false;
    [';', '\t', ',', '|'].forEach(function (d) {
      if (pick) { return; }
      var probe = PE.rows(text.slice(0, 200000), d, 60);
      for (var i = 0; i < probe.length; i++) { var m = probe[i].length > 2 ? PE.header(probe[i]) : null; if (m) { pick = { delim: d, at: i, map: m }; return; } }
    });
    if (!pick) {
      [';', '\t', ',', '|'].forEach(function (d) {
        if (pick) { return; }
        var probe = PE.rows(text.slice(0, 400000), d, 400), m = probe.length > 1 ? guess(probe) : null;
        if (m) { pick = { delim: d, at: -1, map: m }; guessed = true; }
      });
    }
    if (!pick) { throw fail('no_columns', text.split('\n', 1)[0].slice(0, 120)); }
    var rows = PE.rows(text, pick.delim, PE.MAX_ROWS + 200), map = pick.map, body = rows.slice(pick.at + 1);
    if (body.length > PE.MAX_ROWS) { throw fail('too_many'); }
    var pre = rows.slice(0, Math.max(0, pick.at)).map(function (r) { return r.join(' '); }).join('\n'), p = period(pre);
    var col = function (k) { return map[k] == null ? [] : body.map(function (r) { return r[map[k]]; }); };
    var comma = PE.commaDecimals(col('amount').concat(col('debit'), col('credit')));
    var us = (function () { var first = false, second = false; col('date').forEach(function (v) { var m = /^(\d{1,2})\/(\d{1,2})\//.exec(String(v || '').trim()); if (m) { if (+m[1] > 12) { first = true; } if (+m[2] > 12) { second = true; } } }); return second && !first; })();
    // "Valuta" is the value date in German and the currency in Italian exports
    if (map.value != null && map.cur == null && col('value').some(function (v) { return /^[A-Z]{3}$/.test(String(v || '').trim()); })) { map.cur = map.value; delete map.value; }
    // amounts without a sign next to a column that only says S or H
    if (map.sign == null && map.amount != null && !col('amount').some(function (v) { return /-/.test(v || ''); })) {
      for (var j = 0; j < (body[0] || []).length; j++) { if (body.length && body.every(function (r) { return /^(?:[SHDCA]|)$/i.test(String(r[j] || '').trim()); }) && body.some(function (r) { return /^[SD]$/i.test(String(r[j] || '').trim()); })) { map.sign = j; break; } }
    }
    var out = [], skipped = 0, account = PE.ibansIn(pre)[0] || null;
    body.forEach(function (r) {
      var get = function (k) { return map[k] == null ? '' : String(r[map[k]] == null ? '' : r[map[k]]).replace(/\s+/g, ' ').trim(); };
      var date = PE.csvDate(get('date'), us), amount = null;
      if (!date) { if (r.length > 2) { skipped++; } return; }
      if (map.state != null && PENDING.test(PE.fold(get('state')))) { skipped++; return; }
      if (get('amount') !== '') { amount = PE.csvAmount(get('amount'), comma); }
      if (amount == null) {
        var deb = PE.csvAmount(get('debit'), comma), cred = PE.csvAmount(get('credit'), comma);
        amount = deb ? -Math.abs(deb) : cred ? Math.abs(cred) : null;
      } else if (map.sign != null && amount > 0 && /^(?:s|d|soll|dare|debit)/i.test(get('sign'))) { amount = -amount; }
      if (!amount) { skipped++; return; }
      if (account === null && map.account != null && PE.ibanOk(get('account'))) { account = PE.flat(get('account')); }
      var seen = {}, parts = map.extra.map(function (j) { return String(r[j] || '').replace(/\s+/g, ' ').trim(); }).filter(function (v) { if (!v || seen[v]) { return false; } seen[v] = 1; return true; });
      var name = get('name') || (amount < 0 ? get('nameOut') || get('nameIn') : get('nameIn') || get('nameOut')), cur = get('cur').toUpperCase(), all = parts.join(' ');
      out.push(tx({ date: date, value: PE.csvDate(get('value'), us), amount: amount, cur: /^[A-Z]{3}$/.test(cur) ? cur : 'EUR', name: name, iban: PE.ibanOk(get('iban')) ? PE.flat(get('iban')) : null, ref: get('ref') || all, text: all, type: get('type') }));
    });
    return { account: account, from: p.from, to: p.to, made: p.made, rows: out, skipped: skipped, guessed: guessed };
  };

  /* ------------------------------------------------------------------ one booking: SEPA marks out of the purpose, name out of the text */
  function tx(t) {
    var ref = t.ref || '', m;
    if ((m = /SVWZ\+\s*(.+?)(?=\s*(?:EREF|MREF|CRED|KREF|ABWA|ABWE|IBAN|BIC)[+:]|$)/.exec(ref))) { ref = m[1]; }
    if (!t.name && (m = /(?:auftraggeber|empf[aä]nger|zahlungsempf[aä]nger|beneficiario|ordinante|a favore di|bonifico a|payee)\s*[:.]?\s+(.{3,70}?)(?=\s+(?:buchungstext|kto|iban|bic|causale|ref|verwendungszweck|per |trn|cro)\b|\s*$)/i.exec(t.text || ''))) { t.name = m[1]; }
    t.name = (t.name || '').trim().slice(0, 140) || null;
    t.ref = ref.trim().slice(0, 500) || null;
    t.text = [t.type, t.text].filter(Boolean).join(' ').slice(0, 2000);
    if (!t.iban) { t.iban = PE.ibansIn(t.text)[0] || null; }
    return t;
  }

  /* ------------------------------------------------------------------ XML: a reader without DOCTYPE and without entities of its own */
  var NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function unescape(s) {
    return s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, function (m, e) {
      if (e[0] === '#') { var c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 31 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : ' '; }
      if (!NAMED[e]) { throw fail('xml_entity'); }
      return NAMED[e];
    });
  }
  PE.xml = function (s) {
    if (/<!(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST)/i.test(s)) { throw fail('xml_entity'); }
    var top = { n: '', c: [], t: '', a: '' }, stack = [top], i = 0, nodes = 0;
    while (i < s.length) {
      var lt = s.indexOf('<', i), cur = stack[stack.length - 1];
      if (lt < 0) { break; }
      if (lt > i) { var txt = s.slice(i, lt); if (txt.trim()) { cur.t += unescape(txt); } }
      if (s.startsWith('<!--', lt)) { i = s.indexOf('-->', lt + 4); if (i < 0) { throw fail('xml'); } i += 3; continue; }
      if (s.startsWith('<![CDATA[', lt)) { var ce = s.indexOf(']]>', lt); if (ce < 0) { throw fail('xml'); } cur.t += s.slice(lt + 9, ce); i = ce + 3; continue; }
      var gt = s.indexOf('>', lt);
      if (gt < 0) { throw fail('xml'); }
      var tag = s.slice(lt + 1, gt);
      i = gt + 1;
      if (tag[0] === '?' || tag[0] === '!') { continue; }
      if (tag[0] === '/') { if (stack.length < 2 || stack[stack.length - 1].n !== local(tag.slice(1))) { throw fail('xml'); } stack.pop(); continue; }
      var self = tag[tag.length - 1] === '/', sp = tag.search(/[\s\/]/), node = { n: local(sp < 0 ? tag : tag.slice(0, sp)), a: sp < 0 ? '' : tag.slice(sp), c: [], t: '' };
      if (++nodes > PE.MAX_NODES) { throw fail('too_many'); }
      cur.c.push(node);
      if (!self) { stack.push(node); if (stack.length > 60) { throw fail('xml'); } }
    }
    if (stack.length !== 1) { throw fail('xml'); }
    return top;
  };
  function local(n) { n = n.trim(); var i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1); }
  function all(node, path) {
    return path.split('/').reduce(function (set, name) { var out = []; set.forEach(function (x) { x.c.forEach(function (k) { if (k.n === name) { out.push(k); } }); }); return out; }, [node]);
  }
  function one(node, path) { var l = all(node, path); return l.length ? l[0].t.trim() : ''; }
  function find(node, names, out) { node.c.forEach(function (k) { if (names.indexOf(k.n) >= 0) { out.push(k); } else if (out.length < 500) { find(k, names, out); } }); return out; }

  PE.camt = function (s) {
    var doc = PE.xml(s), stmts = find(doc, ['Stmt', 'Rpt', 'Ntfctn'], []), rows = [], spans = [], skipped = 0, acc = {}, from = null, to = null, made = null;
    if (!stmts.length) { throw fail('not_camt'); }
    var cents = function (v) { return /^\d+(?:\.\d+)?$/.test(v) ? Math.round(parseFloat(v) * 100) : null; };
    stmts.forEach(function (st) {
      var own = PE.flat(one(st, 'Acct/Id/IBAN')) || null;
      if (own) { acc[own] = 1; }
      var a = one(st, 'FrToDt/FrDtTm').slice(0, 10) || one(st, 'FrToDt/FrDt'), b = one(st, 'FrToDt/ToDtTm').slice(0, 10) || one(st, 'FrToDt/ToDt'), c = one(st, 'CreDtTm').slice(0, 10);
      if (PE.day(a) && (!from || a < from)) { from = a; }
      if (PE.day(b) && (!to || b > to)) { to = b; }
      if (PE.day(c) && (!made || c > made)) { made = c; }
      var first = rows.length;
      all(st, 'Ntry').forEach(function (e) {
        var sts = one(e, 'Sts/Cd') || one(e, 'Sts');
        if (sts === 'PDNG' || sts === 'INFO' || sts === 'FUTR') { skipped++; return; }
        // the indicator already says which way this entry went, also for a reversal
        var sum = cents(one(e, 'Amt')), dir = one(e, 'CdtDbtInd') === 'DBIT' ? -1 : 1, cur = (/Ccy\s*=\s*["']([A-Z]{3})/.exec((all(e, 'Amt')[0] || {}).a || '') || [])[1] || 'EUR';
        var date = one(e, 'BookgDt/Dt') || one(e, 'BookgDt/DtTm').slice(0, 10) || one(e, 'ValDt/Dt'), info = one(e, 'AddtlNtryInf') + (one(e, 'RvslInd') === 'true' ? ' reversal' : '');
        if (!sum || !PE.day(date)) { skipped++; return; }
        var det = all(e, 'NtryDtls/TxDtls'), parts = det.map(function (d) { return cents(one(d, 'Amt') || one(d, 'AmtDtls/TxAmt/Amt')); });
        var split = det.length > 1 && parts.every(function (x) { return x; }) && parts.reduce(function (x, y) { return x + y; }, 0) === sum;
        var make = function (amount, ds) {
          var side = dir < 0 ? 'Cdtr' : 'Dbtr', d0 = ds[0] || { c: [] };
          var ref = ds.map(function (d) { return all(d, 'RmtInf/Ustrd').map(function (n) { return n.t.trim(); }).concat(all(d, 'RmtInf/Strd').map(function (n) { return [one(n, 'CdtrRefInf/Ref')].concat(all(n, 'RfrdDocInf/Nb').map(function (x) { return x.t.trim(); })).filter(Boolean).join(' '); })).join(' '); }).join(' ').trim();
          var e2e = ds.map(function (d) { var v = one(d, 'Refs/EndToEndId'); return v === 'NOTPROVIDED' ? '' : v; }).join(' ').trim();
          var nm = one(d0, 'RltdPties/Ultmt' + side + '/Nm') || one(d0, 'RltdPties/Ultmt' + side + '/Pty/Nm') || one(d0, 'RltdPties/' + side + '/Nm') || one(d0, 'RltdPties/' + side + '/Pty/Nm');
          var ib = PE.flat(one(d0, 'RltdPties/' + side + 'Acct/Id/IBAN'));
          rows.push(tx({ date: date, value: one(e, 'ValDt/Dt') || null, amount: dir * amount, cur: cur, name: ds.length > 1 ? '' : nm, iban: ds.length < 2 && PE.ibanOk(ib) ? ib : null, ref: ref || e2e || info, text: [info, ref, e2e, ds.map(function (d) { return one(d, 'AddtlTxInf') + ' ' + one(d, 'RtrInf/AddtlInf'); }).join(' ')].join(' ').replace(/\s+/g, ' ').trim(), type: '', account: own }));
          if (rows.length > PE.MAX_ROWS) { throw fail('too_many'); }
        };
        if (split) { det.forEach(function (d, i) { make(parts[i], [d]); }); } else { make(sum, det); }
      });
      var days = rows.slice(first).map(function (x) { return x.date; }).concat(PE.day(a) ? a : [], PE.day(b) ? (PE.day(c) && c < b ? c : b) : []).sort();
      if (days.length) { spans.push({ account: own, from: days[0], to: days[days.length - 1] }); }
    });
    var own = Object.keys(acc);
    return { account: own.length === 1 ? own[0] : null, accounts: own, from: from, to: to, made: made, rows: rows, skipped: skipped, spans: spans };
  };

  /* ------------------------------------------------------------------ MT940 */
  PE.mt940 = function (s) {
    var rows = [], account = null, from = null, to = null, cur = 'EUR', skipped = 0, tags = [];
    s.split('\n').forEach(function (l) {
      var m = /^:(\d{2}[A-Z]?):(.*)$/.exec(l);
      if (m) { tags.push([m[1], m[2]]); } else if (tags.length && l !== '-' && !/^[{}]/.test(l)) { tags[tags.length - 1][1] += '\n' + l; }
    });
    tags.forEach(function (g, i) {
      var v = g[1], m;
      if (g[0] === '25') { var f = PE.ibansIn(v.replace(/\//g, ' '))[0]; if (f) { account = f; } } else if ((m = /^60[FM]$/.test(g[0]) && /^[CD](\d{2})(\d{2})(\d{2})([A-Z]{3})/.exec(v))) {
        cur = m[4]; var a = PE.iso(m[1], m[2], m[3]); if (a && (!from || a < from)) { from = a; }
      } else if ((m = /^62[FM]$/.test(g[0]) && /^[CD](\d{2})(\d{2})(\d{2})/.exec(v))) { var b = PE.iso(m[1], m[2], m[3]); if (b && (!to || b > to)) { to = b; } } else if (g[0] === '61') {
        m = /^(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?(RC|RD|C|D)[A-Z]?(\d+),(\d{0,2})/.exec(v);
        var val = m && PE.iso(m[1], m[2], m[3]);
        if (!val) { skipped++; return; }
        var date = val;
        // the booking day has no year: take the one closest to the value date
        if (m[4]) { var y = +val.slice(0, 4), near = [y - 1, y, y + 1].map(function (x) { return PE.iso(x, m[4], m[5]); }).filter(Boolean).sort(function (p, q) { return Math.abs(PE.day(p) - PE.day(val)) - Math.abs(PE.day(q) - PE.day(val)); }); date = near[0] || val; }
        var cents = +m[7] * 100 + +((m[8] + '00').slice(0, 2)), info = tags[i + 1] && tags[i + 1][0] === '86' ? tags[i + 1][1] : '', name = '', ref = '', iban = '', type = '';
        if (/^\d{3}\?/.test(info.replace(/\n/g, ''))) {
          info.replace(/\n/g, '').slice(3).split('?').forEach(function (p) {
            var k = +p.slice(0, 2), t = p.slice(2);
            if (k === 0) { type = t; } else if ((k >= 20 && k <= 29) || (k >= 60 && k <= 63)) { ref += t; } else if (k === 31) { iban = t; } else if (k === 32 || k === 33) { name += t; }
          });
        } else {
          ref = info.replace(/\n/g, ' ').trim();
          var n = /\/(?:BENM|ORDP)\/\/?(?:NAME\/)?([^\/]+)/.exec(ref) || /\/NAME\/([^\/]+)/.exec(ref); if (n) { name = n[1]; }
        }
        rows.push(tx({ date: date, value: val, amount: (m[6] === 'D' || m[6] === 'RC' ? -1 : 1) * cents, cur: cur, name: name, iban: PE.ibanOk(iban) ? PE.flat(iban) : null, ref: ref, text: ref, type: type + (m[6].length > 1 ? ' reversal' : '') }));
        if (rows.length > PE.MAX_ROWS) { throw fail('too_many'); }
      }
    });
    return { account: account, from: from, to: to, rows: rows.filter(function (r) { return r.amount; }), skipped: skipped };
  };

  /* ------------------------------------------------------------------ names (PaymentMatcher::normalizeName, nameSimilarity, jaroWinkler) */
  var nameCache = new Map();
  PE.name = function (s) {
    s = String(s || '');
    var hit = nameCache.get(s);
    if (hit !== undefined) { return hit; }
    var k = ' ' + PE.fold(s) + ' ';
    k = k.replace(/(^|[^a-z0-9])(?:gmbh|mbh|ag|kg|ohg|ug|se|e\.?\s?v|co|s\.?p\.?a|s\.?r\.?l\.?s|s\.?r\.?l|s\.?n\.?c|s\.?a\.?s|spa|srl|ltd|limited|llc|inc|plc|corp|bv|nv|sa|sarl|gbr|haftungsbeschrankt)(?=[^a-z0-9]|$)\.?/g, '$1 ');
    k = k.replace(/[^a-z0-9]+/g, ' ').replace(/ (?:e k|kgaa|gmbh co|und|and|the|di|de|der|die|das|scarl|soc coop|onlus|fa|firma|ditta)(?= )/g, ' ').replace(/ (?:e k|und|and|the|di|de|der|die|das)(?= )/g, ' ');
    k = k.replace(/(?:^| )(?:[a-z] ){1,3}[a-z](?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (nameCache.size > 20000) { nameCache.clear(); }
    nameCache.set(s, k);
    return k;
  };
  PE.jaro = function (a, b) {
    if (a === b) { return 1; }
    var la = a.length, lb = b.length, r = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1), ma = [], mb = [], m = 0, i, j, t = 0, k = 0;
    if (!la || !lb) { return 0; }
    for (i = 0; i < la; i++) { for (j = Math.max(0, i - r); j < Math.min(lb, i + r + 1); j++) { if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break; } } }
    if (!m) { return 0; }
    for (i = 0; i < la; i++) { if (ma[i]) { while (!mb[k]) { k++; } if (a[i] !== b[k]) { t++; } k++; } }
    var s = (m / la + m / lb + (m - t / 2) / m) / 3, p = 0;
    for (i = 0; i < Math.min(4, la, lb) && a[i] === b[i]; i++) { p++; }
    return s + p * 0.1 * (1 - s);
  };
  var long = function (w) { return w.length >= 3; };
  PE.sim = function (a, b, text) {
    var ka = PE.name(a), kb = PE.name(b), best = 0;
    if (!ka) { return 0; }
    var ta = ka.split(' ').filter(long);
    if (kb) {
      if (ka === kb) { return 1; }
      best = PE.jaro(ka, kb);
      var tb = kb.split(' ').filter(long);
      if (ta.length && tb.length) {
        var common = ta.filter(function (w) { return tb.indexOf(w) >= 0; }).length, min = Math.min(ta.length, tb.length);
        best = Math.max(best, common / min * (common >= 2 || min === 1 ? 0.95 : 0.8));
      }
    }
    if (best < 0.85 && text) {
      var f = ' ' + PE.name(text) + ' ';
      if (ta.length && ta.every(function (w) { return f.indexOf(' ' + w + ' ') >= 0; })) { best = Math.max(best, 0.9); }
    }
    return best;
  };

  /* ------------------------------------------------------------------ numbers in the purpose text */
  /* every way the words of a purpose can be read as one number: banks break long purposes anywhere */
  PE.readings = function (text) {
    var words = String(text || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).slice(0, 120), out = {};
    for (var i = 0; i < words.length; i++) {
      var s = '';
      for (var j = i; j < words.length && j < i + 6; j++) {
        s += words[j];
        if (s.length > 34) { break; }
        if (!/\d/.test(s)) { continue; }
        out[s] = Math.min(out[s] || 9, j - i + 1);
        var bare = s.replace(/^[A-Z]+/, '');
        if (bare !== s && bare.length >= 5) { out[bare] = Math.min(out[bare] || 9, j - i + 1); }
      }
    }
    return out;
  };
  var usable = function (k) { return k.length >= 3 && /\d/.test(k) && !/^(?:19|20)\d\d$/.test(k); };

  /* ------------------------------------------------------------------ several files -> one list of bookings and what they cover */
  var cash = /bargeld|geldautomat|atm\b|cash ?withdrawal|prelievo|prelevament|auszahlung ga/, fee = /entgelt|kontof[uü]hr|abschluss|commission[ei]|canone (?:conto|mensile)|imposta di bollo|sollzinsen|account fee|interest charge/;
  function same(a, b) { return (a.iban && a.iban === b.iban) || (a.name && b.name ? PE.sim(a.name, b.name) >= 0.7 : true); }
  PE.join = function (files, today) {
    var txs = [], spans = {}, accounts = {};
    files.forEach(function (f, fi) {
      (f.accounts || [f.account]).forEach(function (a) { if (a) { accounts[a] = 1; } });
      // one span per account: October of one account and November of another do not make two months of both
      (f.spans && f.spans.length ? f.spans : [f]).forEach(function (p) { var k = p.account || f.account || '?' + fi, to = PE.day(p.to); (spans[k] = spans[k] || []).push([PE.day(p.from), today ? Math.min(to, PE.day(today)) : to]); });
      var old = {}, taken = {};
      txs.forEach(function (x) { (old[x.date + '|' + x.amount] = old[x.date + '|' + x.amount] || []).push(x); });
      f.rows.forEach(function (r) {
        var own = r.account || f.account || null;
        // the same booking in two overlapping exports counts once; two equal ones in the same file stay two
        var dup = (old[r.date + '|' + r.amount] || []).filter(function (x) { return !taken[x.i] && (!x.account || !own || x.account === own) && same(x, r); })[0];
        if (dup) { taken[dup.i] = 1; return; }
        txs.push(Object.assign({}, r, { account: own, file: fi, i: txs.length }));
      });
    });
    var counts = {};
    txs.forEach(function (x) {
      var k = x.date + '|' + x.amount + '|' + PE.flat(x.name) + '|' + PE.flat(x.ref).slice(0, 40);
      counts[k] = (counts[k] || 0) + 1; x.key = k + '|' + counts[k]; x.day = PE.day(x.date);
      var low = PE.fold(x.text + ' ' + (x.name || ''));
      x.own = !!(x.iban && accounts[x.iban] && x.iban !== x.account); x.cash = x.amount < 0 && cash.test(low); x.fee = x.amount < 0 && !x.iban && fee.test(low);
    });
    var cover = [];
    Object.keys(spans).forEach(function (k) {
      spans[k].sort(function (a, b) { return a[0] - b[0]; }).forEach(function (s) {
        var last = cover[cover.length - 1];
        // months exported one by one: the next file starts on the day after
        if (last && last.k === k && s[0] <= last.to + 1) { last.to = Math.max(last.to, s[1]); } else { cover.push({ k: k, from: s[0], to: s[1] }); }
      });
    });
    return { txs: txs, cover: cover, accounts: Object.keys(accounts) };
  };

  /* ------------------------------------------------------------------ matching */
  var RETURN = /r[uü]cklast|retoure|r[uü]ck[uü]berweisung|reversal|storno|insoluto|respint|rimborso|erstattung|refund|returned|r[uü]ckgabe|r[uü]ckzahlung/;
  var close = function (d) { d = Math.abs(d); return d <= 7 ? 10 : d <= 14 ? 7 : d <= 30 ? 4 : d <= 60 ? 2 : 0; };

  /* the discount a bill prints, if this amount and day fit it */
  PE.discount = function (bill, cents, day) {
    var found = null;
    (bill.discounts || []).forEach(function (d) {
      if (Math.abs(bill.amount - Math.round(bill.amount * d.permille / 1000) - cents) <= 1) { found = { pct: d.permille / 10, days: d.days, inTime: d.days == null || bill.day == null || day == null || day - bill.day <= d.days + 3 }; }
    });
    return found;
  };

  /**
   * bills: from /api/paid. cut: {'billId~txKey': true} pairs the user took apart. Returns {ties, loose} where a tie is
   * {id, kind, bills: [id], txs: [index], level: 3 sure | 2 likely | 1 maybe, why: [{code, ...}]}.
   * kinds: one, group (one booking, several bills), parts (several bookings, one bill), off (number fits, amount does not), twice, back, known.
   */
  PE.match = function (txs, bills, opts) {
    opts = opts || {};
    var cut = opts.cut || {}, mine = {}, ties = [], usedTx = {}, usedBill = {}, hints = {};
    (opts.accounts || []).forEach(function (a) { mine[a] = 1; });
    var by = {}, byAmount = new Map(), byNumber = new Map(), byRef = new Map(), byIban = new Map(), byRun = new Map();
    var add = function (map, k, b) { var l = map.get(k); if (!l) { map.set(k, [b]); } else if (l.indexOf(b) < 0) { l.push(b); } };
    bills.forEach(function (b) {
      by[b.id] = b; b.unsure = false; b.day = PE.day(b.date); b.dueDay = PE.day(b.due); b.no = PE.flat(b.invoiceNo);
      add(byAmount, b.amount, b);
      (b.discounts || []).forEach(function (d) { var v = b.amount - Math.round(b.amount * d.permille / 1000); [v - 1, v, v + 1].forEach(function (x) { add(byAmount, x, b); }); });
      if (usable(b.no)) {
        add(byNumber, b.no, b);
        var run = (String(b.invoiceNo).match(/\d+/g) || []).sort(function (x, y) { return y.length - x.length; })[0] || '';
        run = run.replace(/^0+/, '');
        if (run.length >= 4 && run !== b.no && !/^(?:19|20)\d\d$/.test(run)) { add(byRun, run, b); }
      }
      (b.refs || []).forEach(function (r) { if (r.key !== b.no && r.key.length >= 5) { add(byRef, r.key, b); } });
      if (b.iban && !mine[b.iban]) { add(byIban, b.iban, b); }
    });
    // what each booking quotes: a number that several bills share (contract, meter) says less than an invoice number
    txs.forEach(function (x) {
      x.nums = []; x.runs = []; x.says = [];
      var r = PE.readings([x.ref, x.text].join(' '));
      Object.keys(r).forEach(function (k) {
        var n = byNumber.get(k);
        if (n && (k.length >= 5 || r[k] === 1)) { n.forEach(function (b) { if (n.length === 1 && k.length >= 5) { x.nums.push(b.id); } else if (n.length === 1) { x.runs.push(b.id); } else { x.says.push({ id: b.id, kind: 'invoice', key: k }); } }); }
        (byRef.get(k) || []).forEach(function (b) { x.says.push({ id: b.id, kind: (b.refs.filter(function (q) { return q.key === k; })[0] || {}).kind, key: k }); });
        if (r[k] === 1 && /^\d+$/.test(k)) { (byRun.get(k.replace(/^0+/, '')) || []).forEach(function (b) { x.runs.push(b.id); }); }
      });
    });
    var ok = function (x, b) { return !cut[b.id + '~' + x.key]; };
    var fits = function (x, b) { return x.cur === b.currency && (b.kind === 'credit' ? x.amount > 0 : x.amount < 0) && !x.own && ok(x, b); };
    var free = function (x) { return !usedTx[x.i]; };
    var payee = function (x, b) { return b.iban && x.iban && b.iban === x.iban ? 1 : PE.sim(b.sender, x.name, x.text); };
    var put = function (kind, bs, xs, level, why, more) {
      var t = Object.assign({ kind: kind, bills: bs.map(function (b) { return b.id; }), txs: xs.map(function (x) { return x.i; }), level: level, why: why }, more || {});
      t.id = kind + ':' + t.bills.join(',') + ':' + xs.map(function (x) { return x.key; }).join('+');
      xs.forEach(function (x) { usedTx[x.i] = t; }); ties.push(t); return t;
    };

    /* all the evidence for one pair; null when it cannot be */
    function look(x, b) {
      if (!fits(x, b)) { return null; }
      var paid = Math.abs(x.amount), why = [], s = 0, disc = null, num = x.nums.indexOf(b.id) >= 0, run = x.runs.indexOf(b.id) >= 0, said = x.says.filter(function (q) { return q.id === b.id; })[0];
      if (paid === b.amount) { s += 40; why.push({ code: 'amount', v: paid }); } else if ((disc = PE.discount(b, paid, x.day)) && disc.inTime) { s += 36; why.push({ code: 'discount', v: disc.pct }); } else { return null; }
      if (num) { s += 35; why.push({ code: 'number', v: b.invoiceNo }); } else if (run) { s += 20; why.push({ code: 'number_part', v: b.invoiceNo }); }
      if (said) { s += 18; why.push({ code: 'ref', v: said.key, kind: said.kind }); }
      var iban = !!(b.iban && x.iban === b.iban && !mine[b.iban]), sim = PE.sim(b.sender, x.name, x.text);
      if (iban) { s += 25; why.push({ code: 'iban', v: x.iban }); }
      if (sim >= 0.85) { s += 20; why.push({ code: 'name', v: x.name || b.sender }); } else if (sim >= 0.7) { s += 10; why.push({ code: 'name_like', v: x.name }); } else if (sim < 0.6 && x.name && !iban) { s -= 15; if (b.sender) { why.push({ code: 'name_other', v: x.name }); } }
      // when it can have been: not before the bill, and without a number not long after the due date
      var d = b.day == null ? null : x.day - b.day, aim = b.dueDay != null ? b.dueDay : b.day;
      if (d != null && d < (num ? -30 : b.kind === 'receipt' ? -1 : -3)) { return null; }
      if (d == null && aim == null && !num && !iban) { return null; }
      var end = b.kind === 'receipt' ? (b.day == null ? null : b.day + 7) : aim == null ? null : aim + (num ? 1100 : b.dueDay != null ? 90 : 120);
      if (end != null && x.day > end) { return null; }
      var dist = aim == null ? 999 : Math.abs(x.day - aim);
      s += close(dist);
      if (d != null) { why.push({ code: 'date', v: d }); }
      var level = num || (iban && !disc) || (run && (sim >= 0.7 || iban)) || (said && (sim >= 0.7 || iban)) ? 3 : run || said || sim >= 0.7 || iban ? 2 : !x.name && !disc && dist <= 14 ? 1 : 0;
      if (level === 3 && num && sim < 0.7 && x.name && x.iban && b.iban && !iban) { level = 2; why.push({ code: 'iban_other', v: x.iban }); }
      return level ? { x: x, b: b, s: s, dist: dist, level: level, why: why, disc: disc } : null;
    }

    // 0. payments confirmed earlier: the booking is found again, nothing to decide
    bills.forEach(function (b) {
      (b.payments || []).forEach(function (p) {
        var c = txs.filter(function (x) { return free(x) && x.date === p.date && Math.abs(x.amount) === (p.of || p.amount) && (x.amount > 0) === ((p.kind === 'back') !== (b.kind === 'credit')) && x.cur === b.currency; });
        c.sort(function (x, y) { return (y.nums.indexOf(b.id) >= 0) - (x.nums.indexOf(b.id) >= 0) || payee(y, b) - payee(x, b); });
        if (!c[0]) { return; }
        if (p.of) {
          var g = ties.filter(function (t) { return t.kind === 'known' && t.of === p.of && t.txs[0] === c[0].i; })[0];
          if (g) { g.bills.push(b.id); usedBill[b.id] = g; return; }
        }
        usedBill[b.id] = put('known', [b], [c[0]], 3, [{ code: 'known' }], { of: p.of || 0 });
      });
      if ((b.payments || []).length && !usedBill[b.id]) { usedBill[b.id] = { kind: 'before' }; }
    });

    // a collective booking: of these bills exactly one selection adds up to the cent
    function subset(list, sum) {
      var hits = [], n = list.length, steps = 0;
      (function go(i, left, got) {
        if (hits.length > 1 || ++steps > 60000) { return; }
        if (left === 0 && got.length >= 2) { hits.push(got.slice()); return; }
        for (var j = i; j < n; j++) { var v = list[j].kind === 'credit' ? -list[j].amount : list[j].amount; got.push(list[j]); go(j + 1, left - v, got); got.pop(); }
      })(0, sum, []);
      return hits.length === 1 && steps <= 60000 ? hits[0] : null;
    }
    // 1. a booking that quotes several bills
    txs.forEach(function (x) {
      if (!free(x) || x.amount >= 0 || x.own) { return; }
      var bs = x.nums.map(function (id) { return by[id]; }).filter(function (b, i, l) { return l.indexOf(b) === i && !usedBill[b.id] && b.currency === x.cur && ok(x, b); });
      if (bs.length < 2) { return; }
      var sum = bs.reduce(function (s, b) { return s + (b.kind === 'credit' ? -b.amount : b.amount); }, 0);
      if (sum === -x.amount) {
        var t = put('group', bs, [x], 3, [{ code: 'numbers', v: bs.length }, { code: 'sum', v: -x.amount }]);
        bs.forEach(function (b) { usedBill[b.id] = t; });
      } else { usedTx[x.i] = { kind: 'multi' }; hints[x.i] = { code: 'multi', n: bs.length, diff: -x.amount - sum }; bs.forEach(function (b) { b.unsure = true; }); }
    });

    // 2. one booking, one bill, same amount: the best evidence goes first
    var pairs = [];
    txs.forEach(function (x) {
      if (!free(x) || x.own) { return; }
      (byAmount.get(Math.abs(x.amount)) || []).forEach(function (b) { if (!usedBill[b.id]) { var p = look(x, b); if (p) { pairs.push(p); } } });
    });
    pairs.sort(function (a, b) { return b.s - a.s || a.dist - b.dist || a.x.i - b.x.i || a.b.id - b.b.id; });
    var ofTx = {}, ofBill = {};
    pairs.forEach(function (p) { (ofTx[p.x.i] = ofTx[p.x.i] || []).push(p); (ofBill[p.b.id] = ofBill[p.b.id] || []).push(p); });
    pairs.forEach(function (p) {
      if (!free(p.x) || usedBill[p.b.id]) { return; }
      var rivals = {};
      ofTx[p.x.i].concat(ofBill[p.b.id]).forEach(function (q) {
        // two bookings that both quote this bill are no doubt about the bill: the second one is a double payment
        if (q !== p && !(q.b === p.b && p.x.nums.indexOf(p.b.id) >= 0) && free(q.x) && !usedBill[q.b.id] && p.s - q.s <= 5 && Math.abs(p.dist - q.dist) < 10) { rivals[q.x === p.x ? 'b' + q.b.id : 'x' + q.x.i] = 1; }
      });
      var n = Object.keys(rivals).length, level = n ? Math.min(2, p.level) : p.level;
      if (n && p.level === 1) { return; }
      usedBill[p.b.id] = put('one', [p.b], [p.x], level, n ? p.why.concat([{ code: 'rival', v: n }]) : p.why, { disc: p.disc });
    });

    var open = function (b) { return !usedBill[b.id] && !b.paid; };
    var before = function (b) { return (b.payments || []).reduce(function (s, p) { return s + (p.kind === 'back' ? -p.amount : p.amount); }, 0); };
    var partly = function (b) { var n = before(b); return n > 0 && n < b.amount && !b.accepted; };
    // 3. bookings that quote the bill but are not its amount: instalments when they add up, otherwise a difference
    var quoting = {};
    txs.forEach(function (x) { if (free(x) && x.nums.length) { x.nums.forEach(function (id) { if (x.nums.length === 1 || x.nums.every(function (q) { return q === id; })) { var b = by[id]; if ((!usedBill[id] || partly(b)) && fits(x, b) && (b.day == null || x.day >= b.day - 30)) { (quoting[id] = quoting[id] || []).push(x); } } }); } });
    Object.keys(quoting).forEach(function (id) {
      var b = by[id], xs = quoting[id].filter(function (x, i, l) { return l.indexOf(x) === i; }), sum = xs.reduce(function (s, x) { return s + Math.abs(x.amount); }, before(b)), who = Math.max.apply(null, xs.map(function (x) { return payee(x, b); }));
      var why = [{ code: 'number', v: b.invoiceNo }].concat(who >= 0.7 && xs[0].name ? [{ code: 'name', v: xs[0].name }] : []);
      if (sum === b.amount) { usedBill[id] = put('parts', [b], xs, 3, why.concat([{ code: 'sum', v: sum }])); return; }
      var late = xs.length === 1 ? PE.discount(b, sum, xs[0].day) : null;
      usedBill[id] = put('off', [b], xs, who >= 0.7 || !xs[0].name ? 3 : 2, why.concat([{ code: late ? 'discount_late' : 'diff', v: late ? late.days : sum - b.amount, pct: late ? late.pct : undefined }]));
    });
    // 4. same payee, no numbers: a selection of open bills, or equal instalments of one bill
    var open4 = bills.filter(function (b) { return open(b) && b.kind !== 'receipt'; }), bySender = {};
    open4.forEach(function (b) { var k = PE.name(b.sender); if (k) { (bySender[k] = bySender[k] || []).push(b); } });
    txs.forEach(function (x) {
      if (!free(x) || x.amount >= 0 || x.own) { return; }
      var c = ((x.iban && byIban.get(x.iban)) || []).concat(bySender[PE.name(x.name)] || []).filter(function (b, i, l) { return l.indexOf(b) === i && open(b) && b.kind !== 'receipt' && fits({ cur: x.cur, amount: b.kind === 'credit' ? 1 : -1, own: false, key: x.key }, b) && b.day != null && x.day >= b.day - 3 && x.day <= (b.dueDay || b.day) + 90; });
      if (c.length < 2 || c.length > 14) { return; }
      var hit = subset(c, -x.amount);
      if (!hit) { return; }
      var t = put('group', hit, [x], 2, [hit[0].iban && hit[0].iban === x.iban ? { code: 'iban', v: x.iban } : { code: 'name', v: x.name }, { code: 'sum', v: -x.amount }, { code: 'only_sum' }]);
      hit.forEach(function (b) { usedBill[b.id] = t; });
    });
    open4.forEach(function (b) {
      if (usedBill[b.id] || !b.iban || b.kind === 'credit' || b.day == null) { return; }
      var same = {};
      txs.forEach(function (x) { if (free(x) && x.iban === b.iban && fits(x, b) && x.day >= b.day && x.day <= b.day + 800) { (same[x.amount] = same[x.amount] || []).push(x); } });
      Object.keys(same).some(function (a) {
        var k = b.amount / -a;
        if (k < 2 || k > 24 || k !== Math.round(k) || same[a].length !== k) { return false; }
        usedBill[b.id] = put('parts', [b], same[a], 2, [{ code: 'iban', v: b.iban }, { code: 'sum', v: b.amount }, { code: 'equal', v: k }]); return true;
      });
    });

    // 5. the same bill once more
    var left = new Map();
    txs.forEach(function (x) { if (free(x) && !x.own) { var l = left.get(x.amount); if (l) { l.push(x); } else { left.set(x.amount, [x]); } } });
    bills.forEach(function (b) {
      var t = usedBill[b.id];
      if (!t || b.kind === 'receipt' || b.kind === 'credit' || ['one', 'known', 'before', 'parts'].indexOf(t.kind) < 0 || t.level < 2) { return; }
      var first = t.txs ? txs[t.txs[0]] : null;
      (left.get(-b.amount) || []).forEach(function (x) {
        if (!free(x) || !fits(x, b)) { return; }
        var gap = first ? Math.abs(x.day - first.day) : null, num = x.nums.indexOf(b.id) >= 0 && x.nums.every(function (q) { return q === b.id; });
        if (num && (b.day == null || x.day >= b.day - 30)) {
          put('twice', [b], [x], 3, [{ code: 'number', v: b.invoiceNo }, { code: 'amount', v: b.amount }].concat(gap == null ? [] : [{ code: 'gap', v: gap }]));
        } else if (first && gap <= 20 && first.nums.indexOf(b.id) < 0 && !x.nums.length && PE.flat(x.ref) && PE.flat(x.ref) === PE.flat(first.ref) && ((x.iban && x.iban === first.iban) || (x.name && PE.sim(x.name, first.name) >= 0.85)) && payee(x, b) >= 0.7) {
          put('twice', [b], [x], 2, [{ code: 'same_words' }, { code: 'amount', v: b.amount }, { code: 'gap', v: gap }]);
        }
      });
    });
    // 6. money that came back
    txs.forEach(function (x) {
      if (!free(x) || x.amount <= 0 || x.own) { return; }
      var quoted = x.nums.map(function (id) { return by[id]; }).filter(function (b) { return b && b.kind !== 'credit' && b.currency === x.cur && ok(x, b) && x.amount <= b.amount * 2; });
      if (quoted.length === 1 && usedBill[quoted[0].id]) { put('back', quoted, [x], 3, [{ code: 'number', v: quoted[0].invoiceNo }, { code: 'back', v: x.amount }]); return; }
      var best = null;
      ties.forEach(function (t) {
        if (t.kind === 'back' || t.bills.length !== 1 || t.level < 2 || by[t.bills[0]].kind === 'credit' || !ok(x, by[t.bills[0]])) { return; }
        t.txs.forEach(function (i) {
          var d = txs[i], gap = x.day - d.day;
          if (d.amount !== -x.amount || d.backed || gap < 0 || gap > 60 || d.cur !== x.cur || !((d.iban && d.iban === x.iban) || (d.name && PE.sim(d.name, x.name, x.text) >= 0.85))) { return; }
          if (!best || gap < best.gap) { best = { gap: gap, d: d, b: by[t.bills[0]], iban: d.iban && d.iban === x.iban }; }
        });
      });
      if (!best) { return; }
      best.d.backed = true;
      put('back', [best.b], [x], RETURN.test(PE.fold(x.text)) ? 3 : 2, [{ code: 'amount', v: x.amount }, best.iban ? { code: 'iban', v: x.iban } : { code: 'name', v: x.name }, { code: 'gap', v: best.gap }]);
    });
    // a booking that quotes a bill which is settled without it (a fee, a second instalment too many)
    txs.forEach(function (x) { delete x.backed; if (free(x) && x.amount < 0 && x.nums.length && usedBill[x.nums[0]]) { hints[x.i] = { code: 'settled', id: x.nums[0] }; } });
    return { ties: ties, used: usedTx, hints: hints };
  };

  /* ------------------------------------------------------------------ what it means for each bill */
  /* days late; a due date on a weekend moves to Monday (PaidCheck::late) */
  PE.late = function (day, due) {
    if (day == null || due == null) { return 0; }
    var w = new Date(due * DAY).getUTCDay(), last = due + (w === 6 ? 2 : w === 0 ? 1 : 0);
    return day <= last ? 0 : day - due;
  };
  /* payments -> state, as PaidCheck::settle does on the server */
  PE.settle = function (amount, pays, ok, due) {
    var net = 0, full = 0, at = null;
    pays.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind === 'back') - (b.kind === 'back'); }).forEach(function (p) {
      var was = net;
      net += p.kind === 'back' ? -p.amount : p.amount;
      if (p.amount === amount) { full += p.kind === 'back' ? -1 : 1; }
      if (p.kind !== 'back' && was < amount && (net >= amount || ok)) { at = p.date; }
    });
    if (net <= 0) { return { state: 'returned', net: net, diff: net - amount, late: 0, at: null }; }
    var state = net === amount ? 'paid' : net < amount ? (ok ? 'accepted' : 'short') : full >= 2 ? 'twice' : ok ? 'accepted' : 'over';
    return { state: state, net: net, diff: net - amount, late: state === 'short' ? 0 : PE.late(PE.day(at), due), at: at };
  };

  /**
   * sure: {tieId: true} ties the user confirmed, fine: {billId: true} differences the user accepts.
   * -> {billId: {state, ties, maybe, payments, fresh, late, diff, ...}}. States: paid, accepted, short, over, twice, returned, check (only proposals), missing (no
   * payment though one account covers the whole time), early (the export starts after the bill), later (the export ends before it can be
   * said), elsewhere (the bill says it was paid another way), done (marked paid, nothing to add), quiet (never claimed open).
   */
  PE.judge = function (bills, txs, res, cover, opts) {
    opts = opts || {};
    var sure = opts.sure || {}, fine = opts.fine || {}, out = {}, of = {};
    res.ties.forEach(function (t) { t.bills.forEach(function (id) { (of[id] = of[id] || []).push(t); }); });
    bills.forEach(function (b) {
      var mine = of[b.id] || [], yes = mine.filter(function (t) { return t.level === 3 || sure[t.id]; }), maybe = mine.filter(function (t) { return yes.indexOf(t) < 0; }), pays = [], fresh = [], disc = false;
      (b.payments || []).forEach(function (p) { pays.push(p); });
      yes.forEach(function (t) {
        if (t.kind === 'known') { return; }
        t.txs.forEach(function (i) {
          var x = txs[i], p = { date: x.date, amount: t.kind === 'group' ? b.amount : Math.abs(x.amount), kind: t.kind === 'back' ? 'back' : 'pay' };
          if (t.kind === 'group') { p.of = Math.abs(x.amount); }
          pays.push(p); fresh.push(p);
        });
        if (t.disc) { disc = true; }
      });
      var ok = !!(b.accepted || disc || fine[b.id]), r = { id: b.id, ties: yes, maybe: maybe, payments: pays, fresh: fresh, ok: ok, disc: disc };
      if (pays.length) {
        Object.assign(r, PE.settle(b.amount, pays, ok, b.dueDay));
        if (b.kind === 'credit') { r.late = 0; }
      } else if (maybe.length || b.unsure) { r.state = 'check'; } else if (b.paid) { r.state = 'done'; } else if (b.kind !== 'bill') { r.state = 'quiet'; } else if (b.elsewhere) { r.state = 'elsewhere'; } else if (b.day == null) { r.state = 'quiet'; } else {
        // only one account that shows the whole time from the bill to a few days after the due date can say "not found"
        var end = (b.dueDay != null ? Math.max(b.dueDay, b.day) : b.day + 30) + 5, whole = cover.some(function (c) { return c.from <= b.day && c.to >= end; });
        r.state = whole ? 'missing' : cover.some(function (c) { return c.to >= end; }) ? 'early' : 'later'; r.until = end;
      }
      out[b.id] = r;
    });
    return out;
  };

  /* debits without a bill, one line per payee, those you have bills from first */
  PE.strangers = function (txs, res, bills) {
    var groups = {}, names = {}, ibans = {};
    bills.forEach(function (b) { var k = PE.name(b.sender); if (k) { names[k] = b.sender; } if (b.iban) { ibans[b.iban] = b.sender; } });
    var keys = Object.keys(names);
    txs.forEach(function (x) {
      if (x.amount >= 0 || x.own || x.cash || x.fee || (res.used[x.i] && res.used[x.i].kind !== 'multi')) { return; }
      var nk = PE.name(x.name), k = nk || x.iban || PE.name(x.ref).slice(0, 24) || '?';
      var g = groups[k + x.cur] = groups[k + x.cur] || { key: k + x.cur, name: x.name || x.ref || '', cur: x.cur, sum: 0, txs: [], iban: x.iban };
      g.sum -= x.amount; g.txs.push(x.i);
    });
    return Object.keys(groups).map(function (k) {
      var g = groups[k], nk = PE.name(g.name);
      g.known = (g.iban && ibans[g.iban]) || (nk && names[nk]) || (nk && names[keys.filter(function (n) { return PE.sim(g.name, n) >= 0.9; })[0]]) || null;
      g.txs.sort(function (a, b) { return txs[b].day - txs[a].day; });
      return g;
    }).sort(function (a, b) { return (b.known ? 1 : 0) - (a.known ? 1 : 0) || b.sum - a.sum; });
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = PE; }
  root.PFPaid = PE;
})(typeof window !== 'undefined' ? window : globalThis);
