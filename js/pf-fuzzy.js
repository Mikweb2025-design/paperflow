/* Paperflow - fuzzy matching, the browser twin of lib/Domain/Fuzzy.php (same integer points, same tie-breaking).
 * Spec and test vectors: docs/dev/archive-domain.md. Used by the command palette. Browser: window.PFFuzzy, Node: require(). */
(function (root) {
  'use strict';
  var F = {};
  var K = { CHAR: 100, BOUNDARY: 200, START: 100, CONSECUTIVE: 150, LEAD_GAP: 5, LEAD_GAP_MAX: 100, GAP_BASE: 50, GAP_STEP: 10, GAP_MAX: 150, EXACT: 500, LEN_DIV: 8, LEN_MAX: 50,
    DATE: 900, AMOUNT: 900, YEAR: 600, NUMBER: 400, MAX_TOKENS: 8, MAX_TOKEN_LEN: 40, MAX_TEXT: 256 };
  F.K = K;
  var NEG = -1e15;
  var MAP = { 'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ā': 'a', 'ă': 'a', 'ą': 'a', 'æ': 'ae', 'ç': 'c', 'ć': 'c', 'č': 'c', 'ď': 'd', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ē': 'e', 'ę': 'e', 'ě': 'e',
    'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ī': 'i', 'ł': 'l', 'ñ': 'n', 'ń': 'n', 'ň': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ø': 'o', 'ő': 'o', 'œ': 'oe', 'ř': 'r', 'š': 's', 'ś': 's', 'ß': 'ss',
    'ť': 't', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ū': 'u', 'ů': 'u', 'ű': 'u', 'ý': 'y', 'ÿ': 'y', 'ž': 'z', 'ź': 'z', 'ż': 'z' };
  var MAP_DE = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue' };
  var LETTER = /^[\p{L}\p{N}]$/u;

  /* folded characters and the code point index of the original character each came from */
  function units(cps, de) {
    var chars = [], orig = [];
    for (var i = 0; i < cps.length; i++) {
      var l = cps[i].toLowerCase();
      var f = (de && MAP_DE[l]) ? MAP_DE[l] : (MAP[l] != null ? MAP[l] : l);
      var fc = Array.from(f);
      for (var k = 0; k < fc.length; k++) { chars.push(fc[k]); orig.push(i); }
    }
    return [chars, orig];
  }
  F.fold = function (s) { return units(Array.from(String(s == null ? '' : s)), false)[0].join(''); };

  function parseNumber(s) {
    var m = /^(\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/.exec(s);
    if (m) { return parseInt(m[1].replace(/[.,]/g, ''), 10) * 100 + (m[2] ? parseInt((m[2] + '0').slice(0, 2), 10) : 0); }
    m = /^(\d+)[.,](\d{1,2})$/.exec(s);
    if (m) { return parseInt(m[1], 10) * 100 + parseInt((m[2] + '0').slice(0, 2), 10); }
    return null;
  }
  function validDate(y, m, d) { var x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; }
  function pad(n, w) { n = String(n); while (n.length < w) { n = '0' + n; } return n; }
  function isoDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else if ((m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) { y += 2000; } } else { return null; }
    return validDate(y, mo, d) ? pad(y, 4) + '-' + pad(mo, 2) + '-' + pad(d, 2) : null;
  }

  F.tokens = function (query) {
    var out = [], parts = String(query == null ? '' : query).trim().split(/\s+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var raw = Array.from(parts[i]).slice(0, K.MAX_TOKEN_LEN).join(''), iso = isoDate(raw), c;
      if (iso !== null && (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$|^\d{4}-\d{2}-\d{2}$/).test(raw)) { out.push({ raw: raw, kind: 'date', value: iso }); }
      else if ((/^(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2})$/).test(raw) && (c = parseNumber(raw)) !== null) { out.push({ raw: raw, kind: 'amount', value: c }); }
      else if (/^\d{1,10}$/.test(raw)) { var n = parseInt(raw, 10), yr = raw.length === 4 && n >= 1900 && n <= 2100; out.push({ raw: raw, kind: yr ? 'year' : 'number', value: yr ? n : raw }); }
      else { out.push({ raw: raw, kind: 'text', value: F.fold(raw) }); }
      if (out.length >= K.MAX_TOKENS) { break; }
    }
    return out;
  };

  function cpIndex(text, jsIndex) { return Array.from(text.slice(0, jsIndex)).length; }
  function mergeRanges(r) {
    r = r.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var out = [];
    r.forEach(function (x) { var n = out.length; if (n > 0 && x[0] <= out[n - 1][1]) { out[n - 1][1] = Math.max(out[n - 1][1], x[1]); } else { out.push([x[0], x[1]]); } });
    return out;
  }
  function datesIn(text) {
    var out = [], re = /(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2}))(?!\d)/g, m;
    while ((m = re.exec(text))) { var iso = isoDate(m[0]); if (iso !== null) { var s = cpIndex(text, m.index); out.push([iso, s, s + Array.from(m[0]).length]); } }
    return out;
  }
  function amountsIn(text) {
    var cps = Array.from(text);
    datesIn(text).forEach(function (d) { for (var i = d[1]; i < d[2]; i++) { cps[i] = ' '; } });
    var blank = cps.join(''), out = [], re = /(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2})(?![\d])/g, m;
    while ((m = re.exec(blank))) { var c = parseNumber(m[0]); if (c !== null) { var s = cpIndex(blank, m.index); out.push([c, s, s + m[0].length]); } }
    return out;
  }

  /* best subsequence alignment of q in t; ties: earliest predecessor, earliest end */
  function dp(q, t, strict) {
    var nq = q.length, n = t.length, i, j, k;
    if (nq > n) { return null; }
    if (strict) { if (t.join('').indexOf(q.join('')) < 0) { return null; } } else { var g = 0; for (i = 0; i < n && g < nq; i++) { if (t[i] === q[g]) { g++; } } if (g < nq) { return null; } }
    var cs = [];
    for (j = 0; j < n; j++) { var b = j === 0 || !LETTER.test(t[j - 1]); cs[j] = K.CHAR + (b ? K.BOUNDARY : 0) + (j === 0 ? K.START : 0); }
    var prev = [], par = [];
    for (j = 0; j < n; j++) { prev[j] = NEG; }
    for (j = 0; j < n; j++) { if (t[j] === q[0]) { prev[j] = cs[j] - Math.min(K.LEAD_GAP_MAX, K.LEAD_GAP * j); } }
    for (i = 1; i < nq; i++) {
      var cur = [], far = NEG, farK = -1;
      for (j = 0; j < n; j++) { cur[j] = NEG; }
      par[i] = {};
      for (j = 0; j < n; j++) {
        k = j - 11;
        if (k >= 0 && prev[k] > far) { far = prev[k]; farK = k; }
        if (t[j] !== q[i]) { continue; }
        var bv = NEG, bk = -1;
        if (!strict) {
          if (far > NEG) { bv = far - K.GAP_MAX; bk = farK; }
          for (k = Math.max(0, j - 10); k <= j - 2; k++) {
            if (prev[k] > NEG) { var v = prev[k] - Math.min(K.GAP_MAX, K.GAP_BASE + K.GAP_STEP * (j - k - 1)); if (v > bv) { bv = v; bk = k; } }
          }
        }
        if (j >= 1 && prev[j - 1] > NEG) { var v2 = prev[j - 1] + K.CONSECUTIVE; if (v2 > bv) { bv = v2; bk = j - 1; } }
        if (bk >= 0) { cur[j] = bv + cs[j]; par[i][j] = bk; }
      }
      prev = cur;
    }
    var bestV = NEG, bestJ = -1;
    for (j = 0; j < n; j++) { if (prev[j] > bestV) { bestV = prev[j]; bestJ = j; } }
    if (bestJ < 0) { return null; }
    var pos = [bestJ];
    for (i = nq - 1; i >= 1; i--) { bestJ = par[i][bestJ]; pos.unshift(bestJ); }
    return [bestV, pos];
  }

  function textMatch(token, P, strict) {
    var q = units(Array.from(token), false)[0];
    if (!q.length) { return null; }
    var variants = [0];
    if (!strict && /[äöüÄÖÜ]/.test(P.text)) { variants.push(1); }
    var best = null;
    for (var vi = 0; vi < variants.length; vi++) {
      var v = variants[vi];
      if (!P.units[v]) { P.units[v] = units(P.cps, v === 1); }
      var tc = P.units[v][0], to = P.units[v][1], r = dp(q, tc, strict);
      if (r === null) { continue; }
      var pts = r[0];
      if (tc.join('') === q.join('')) { pts += K.EXACT; }
      pts -= Math.min(K.LEN_MAX, Math.floor(tc.length / K.LEN_DIV));
      pts = Math.max(1, pts);
      if (best === null || pts > best[0]) { best = [pts, mergeRanges(r[1].map(function (p) { return [to[p], to[p] + 1]; }))]; }
    }
    return best;
  }

  function tokenInField(t, P) {
    var text = P.text, m, s;
    switch (t.kind) {
      case 'date': { var ds = datesIn(text); for (var i = 0; i < ds.length; i++) { if (ds[i][0] === t.value) { return [K.DATE, [[ds[i][1], ds[i][2]]]]; } } return null; }
      case 'amount': { var as = amountsIn(text); for (var j = 0; j < as.length; j++) { if (as[j][0] === t.value) { return [K.AMOUNT, [[as[j][1], as[j][2]]]]; } } return textMatch(t.raw, P, true); }
      case 'year': m = new RegExp('(?<!\\d)' + t.value + '(?!\\d)').exec(text); if (m) { s = cpIndex(text, m.index); return [K.YEAR, [[s, s + 4]]]; } return null;
      case 'number': m = new RegExp('(?<!\\d)' + t.value).exec(text); if (m) { s = cpIndex(text, m.index); return [K.NUMBER + 20 * Math.min(10, t.value.length), [[s, s + t.value.length]]]; } return null;
    }
    return textMatch(t.value, P, false);
  }

  /* every token must match in some field; field f counts max(60, 100-10f) percent. fields: string | array | {key: string} */
  F.match = function (query, fields) {
    var arr = typeof fields === 'string' ? [fields] : fields, keys = Array.isArray(arr) ? arr.map(function (_, i) { return i; }) : Object.keys(arr);
    var toks = F.tokens(query);
    if (!toks.length) { return { score: 0, ranges: {} }; }
    var prep = keys.map(function (k) {
      var text = String(arr[k] == null ? '' : arr[k]), cps = Array.from(text);
      if (cps.length > K.MAX_TEXT) { cps = cps.slice(0, K.MAX_TEXT); text = cps.join(''); }
      return { key: k, text: text, cps: cps, units: [null, null] };
    });
    var total = 0, ranges = {};
    for (var a = 0; a < toks.length; a++) {
      var best = null;
      for (var fi = 0; fi < prep.length; fi++) {
        var r = tokenInField(toks[a], prep[fi]);
        if (r !== null) { var w = Math.floor(r[0] * Math.max(60, 100 - 10 * fi) / 100); if (best === null || w > best[0]) { best = [w, prep[fi].key, r[1]]; } }
      }
      if (best === null) { return null; }
      total += best[0];
      (ranges[best[1]] = ranges[best[1]] || []).push.apply(ranges[best[1]], best[2]);
    }
    Object.keys(ranges).forEach(function (k) { ranges[k] = mergeRanges(ranges[k]); });
    return { score: total / 100, ranges: ranges };
  };
  F.score = function (query, text) { var m = F.match(query, [text]); return m === null ? null : m.score; };
  /* best first, ties keep the input order; textOf(item) -> string | array of fields */
  F.rank = function (query, items, textOf, limit) {
    var out = [];
    items.forEach(function (it, i) { var m = F.match(query, textOf ? textOf(it, i) : it); if (m !== null) { out.push({ item: it, index: i, score: m.score, ranges: m.ranges }); } });
    out.sort(function (x, y) { return y.score - x.score || x.index - y.index; });
    return limit > 0 ? out.slice(0, limit) : out;
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = F; } else { root.PFFuzzy = F; }
})(typeof window !== 'undefined' ? window : globalThis);
