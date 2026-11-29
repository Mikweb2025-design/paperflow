/* Paperflow - minimal PDF writer for the phone scanner: one JPEG per page (DCTDecode), A4 pages, correct xref. No dependencies. */
(function (root) {
  'use strict';
  var PFPdf = {};
  // A4 in PDF points (1/72 inch)
  PFPdf.A4 = { w: 595.28, h: 841.89 };

  /* ASCII string -> bytes (PDF syntax is ASCII; text strings are escaped below) */
  function bytes(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) { out[i] = s.charCodeAt(i) & 0xff; }
    return out;
  }
  function num(n) { return (Math.round(n * 100) / 100).toString(); }
  /* PDF text string: UTF-16BE with BOM as hex, safe for any title */
  function textString(s) {
    var hex = 'FEFF';
    s = String(s == null ? '' : s);
    for (var i = 0; i < s.length; i++) { hex += ('000' + s.charCodeAt(i).toString(16).toUpperCase()).slice(-4); }
    return '<' + hex + '>';
  }
  function pdfDate(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return '(D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z)';
  }

  /* Reads width/height/components from a baseline or progressive JPEG (SOF marker). Returns null when it is not a JPEG. */
  PFPdf.jpegInfo = function (b) {
    if (!b || b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) { return null; }
    var i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      var m = b[i + 1];
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7) || m === 0xFF) { i += (m === 0xFF ? 1 : 2); continue; }
      var len = (b[i + 2] << 8) | b[i + 3];
      if ((m >= 0xC0 && m <= 0xCF) && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8], components: b[i + 9] };
      }
      i += 2 + len;
    }
    return null;
  };

  /**
   * pages: [{ jpeg: Uint8Array, width?: px, height?: px }]   (size read from the JPEG when omitted)
   * opts: { title, author, date: Date, fit: 'a4' (default, portrait or landscape A4 by image ratio) | 'image' (page = image ratio, A4 width) }
   * returns Uint8Array with the complete PDF file.
   */
  PFPdf.build = function (pages, opts) {
    opts = opts || {};
    if (!pages || !pages.length) { throw new Error('no pages'); }
    var chunks = [], offsets = [], pos = 0;
    var push = function (part) { var b = typeof part === 'string' ? bytes(part) : part; chunks.push(b); pos += b.length; };
    var n = pages.length;
    // object numbers: 1 catalog, 2 pages, 3 info, then 3 per page (page, contents, image)
    var pageObj = function (i) { return 4 + i * 3; };
    var total = 3 + n * 3;
    var begin = function (id) { offsets[id] = pos; push(id + ' 0 obj\n'); };
    var end = function () { push('\nendobj\n'); };

    // header + binary comment so transfer tools treat the file as binary
    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

    begin(1); push('<< /Type /Catalog /Pages 2 0 R >>'); end();
    var kids = [];
    for (var k = 0; k < n; k++) { kids.push(pageObj(k) + ' 0 R'); }
    begin(2); push('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>'); end();
    begin(3); push('<< /Producer (Paperflow Scanner) /Creator (Paperflow)' + (opts.title ? ' /Title ' + textString(opts.title) : '') + (opts.author ? ' /Author ' + textString(opts.author) : '') + ' /CreationDate ' + pdfDate(opts.date || new Date()) + ' >>'); end();

    for (var i = 0; i < n; i++) {
      var pg = pages[i], jpg = pg.jpeg;
      if (!(jpg instanceof Uint8Array)) { jpg = new Uint8Array(jpg); }
      var info = PFPdf.jpegInfo(jpg);
      if (!info) { throw new Error('page ' + (i + 1) + ' is not a JPEG'); }
      var iw = pg.width || info.width, ih = pg.height || info.height;
      var landscape = iw > ih;
      var pw = landscape ? PFPdf.A4.h : PFPdf.A4.w, ph = landscape ? PFPdf.A4.w : PFPdf.A4.h;
      if (opts.fit === 'image') { ph = pw * ih / iw; }
      // fit the image inside the page keeping its ratio, centred
      var s = Math.min(pw / iw, ph / ih), dw = iw * s, dh = ih * s, dx = (pw - dw) / 2, dy = (ph - dh) / 2;
      var content = 'q\n' + num(dw) + ' 0 0 ' + num(dh) + ' ' + num(dx) + ' ' + num(dy) + ' cm\n/Im' + i + ' Do\nQ\n';
      var po = pageObj(i);
      begin(po);
      push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(pw) + ' ' + num(ph) + '] /Resources << /XObject << /Im' + i + ' ' + (po + 2) + ' 0 R >> /ProcSet [/PDF /ImageC /ImageB] >> /Contents ' + (po + 1) + ' 0 R >>');
      end();
      begin(po + 1); push('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'); end();
      begin(po + 2);
      var cs = info.components === 1 ? '/DeviceGray' : (info.components === 4 ? '/DeviceCMYK' : '/DeviceRGB');
      push('<< /Type /XObject /Subtype /Image /Width ' + info.width + ' /Height ' + info.height + ' /ColorSpace ' + cs + ' /BitsPerComponent 8 /Filter /DCTDecode' + (info.components === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : '') + ' /Length ' + jpg.length + ' >>\nstream\n');
      push(jpg);
      push('\nendstream');
      end();
    }

    var xref = pos;
    var x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (var o = 1; o <= total; o++) { x += ('0000000000' + offsets[o]).slice(-10) + ' 00000 n \n'; }
    push(x);
    push('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');

    var out = new Uint8Array(pos), at = 0;
    chunks.forEach(function (c) { out.set(c, at); at += c.length; });
    return out;
  };

  /* Validation helper (used by the tests): parses xref + trailer and checks every offset points at "N 0 obj". */
  PFPdf.inspect = function (b) {
    var tail = '';
    for (var i = Math.max(0, b.length - 64); i < b.length; i++) { tail += String.fromCharCode(b[i]); }
    var m = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail);
    if (!m) { return { ok: false, error: 'no startxref' }; }
    var at = +m[1], head = '';
    for (var j = at; j < Math.min(b.length, at + 20); j++) { head += String.fromCharCode(b[j]); }
    if (head.indexOf('xref') !== 0) { return { ok: false, error: 'startxref does not point at xref' }; }
    var rest = '';
    for (var r = at; r < b.length; r++) { rest += String.fromCharCode(b[r]); }
    var lines = rest.split('\n'), cnt = +lines[1].split(' ')[1], bad = [];
    for (var e = 1; e < cnt; e++) {
      var line = lines[2 + e] + '\n';
      if (line.length !== 20) { bad.push(e + ': entry length ' + line.length); continue; }
      var off = parseInt(line.slice(0, 10), 10), expect = e + ' 0 obj', got = '';
      for (var q = off; q < off + expect.length; q++) { got += String.fromCharCode(b[q]); }
      if (got !== expect) { bad.push(e + ': offset ' + off + ' has "' + got + '"'); }
    }
    var trailer = /trailer\s*<<([^]*?)>>/.exec(rest);
    var pages = 0, all = '';
    for (var z = 0; z < Math.min(b.length, at); z++) { all += String.fromCharCode(b[z]); }
    var cm = /\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(all);
    if (cm) { pages = +cm[1]; }
    return { ok: bad.length === 0 && !!trailer, objects: cnt - 1, pages: pages, errors: bad, size: /\/Size (\d+)/.exec(trailer ? trailer[1] : '') ? +/\/Size (\d+)/.exec(trailer[1])[1] : 0 };
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = PFPdf; } else { root.PFPdf = PFPdf; }
})(typeof window !== 'undefined' ? window : globalThis);
