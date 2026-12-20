/* Paperflow - Sign & return: open a document, draw your signature on the page (or stamp your typed name),
 * and Paperflow saves a signed copy back into the Inbox, where the normal sorting takes it from there.
 * The original is never touched. Pages are rendered in the browser with the bundled pdf.js and rebuilt
 * with the same tiny PDF writer as the phone scanner; nothing leaves your Nextcloud.
 * Browser: PF.signBlock(doc, ctx). Node: pure helpers (tests/frontend/sign.test.js). */
(function (root) {
  'use strict';
  var SG = {};
  SG.MAX_PAGES = 20;

  SG.STRINGS = {
    en: {
      sg_sign: 'Sign', sg_title: 'Sign this document', sg_draw_hint: 'Draw with mouse or finger on the page.',
      sg_type_ph: 'Or type your name', sg_stamp: 'Stamp', sg_clear: 'Clear page', sg_undo: 'Undo stroke',
      sg_save: 'Save signed copy', sg_empty: 'Sign first: draw on the page or stamp your name.', sg_loading: 'Loading the document…',
      sg_error: 'This document could not be opened for signing.', sg_toomany: 'Too many pages ({n}). Signing works up to 20 pages.',
      sg_date_stamp: 'Add the date under the signature', sg_ink_blue: 'Blue ink', sg_ink_black: 'Black ink', sg_page: 'Page {n} of {total}'
    },
    de: {
      sg_sign: 'Signieren', sg_title: 'Dieses Dokument signieren', sg_draw_hint: 'Zeichne mit Maus oder Finger auf der Seite.',
      sg_type_ph: 'Oder Namen tippen', sg_stamp: 'Stempeln', sg_clear: 'Seite löschen', sg_undo: 'Strich zurück',
      sg_save: 'Signierte Kopie speichern', sg_empty: 'Bitte zuerst signieren: auf der Seite zeichnen oder Namen stempeln.', sg_loading: 'Dokument wird geladen…',
      sg_error: 'Dieses Dokument konnte zum Signieren nicht geöffnet werden.', sg_toomany: 'Zu viele Seiten ({n}). Signieren geht bis 20 Seiten.',
      sg_date_stamp: 'Datum unter die Signatur stempeln', sg_ink_blue: 'Blaue Tinte', sg_ink_black: 'Schwarze Tinte', sg_page: 'Seite {n} von {total}'
    },
    it: {
      sg_sign: 'Firma', sg_title: 'Firma questo documento', sg_draw_hint: 'Disegna con mouse o dito sulla pagina.',
      sg_type_ph: 'Oppure scrivi il nome', sg_stamp: 'Timbro', sg_clear: 'Cancella pagina', sg_undo: 'Annulla tratto',
      sg_save: 'Salva copia firmata', sg_empty: 'Firma prima: disegna sulla pagina o timbra il tuo nome.', sg_loading: 'Caricamento del documento…',
      sg_error: 'Impossibile aprire questo documento per firmarlo.', sg_toomany: 'Troppe pagine ({n}). Si firma fino a 20 pagine.',
      sg_date_stamp: 'Aggiungi la data sotto la firma', sg_ink_blue: 'Inchiostro blu', sg_ink_black: 'Inchiostro nero', sg_page: 'Pagina {n} di {total}'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  SG.SUFFIX = { en: 'signed', de: 'unterschrieben', it: 'firmato' };

  /** 'Rechnung.pdf' -> 'Rechnung - firmato.pdf' (trims a previous suffix, keeps the name bounded) */
  SG.fileName = function (name, lang) {
    var base = String(name || 'document.pdf').replace(/^.*[/\\]/, '').replace(/\.pdf$/i, '');
    Object.keys(SG.SUFFIX).forEach(function (l) {
      var suf = ' - ' + SG.SUFFIX[l];
      if (base.slice(-suf.length).toLowerCase() === suf) { base = base.slice(0, -suf.length); }
    });
    base = base.trim().slice(0, 80) || 'document';
    return base + ' - ' + (SG.SUFFIX[lang] || SG.SUFFIX.en) + '.pdf';
  };

  /** normalised bounding box of a page's strokes plus its typed signature, or null when unsigned */
  SG.bbox = function (strokes, typed) {
    var x0 = 1, y0 = 1, x1 = 0, y1 = 0, seen = false;
    (strokes || []).forEach(function (s) {
      (s.pts || []).forEach(function (p) {
        seen = true;
        x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
      });
    });
    if (typed && typed.text) {
      seen = true;
      x0 = Math.min(x0, typed.x - 0.16); y0 = Math.min(y0, typed.y - 0.05);
      x1 = Math.max(x1, typed.x + 0.16); y1 = Math.max(y1, typed.y + 0.05);
    }
    return seen ? { x: Math.max(0, x0), y: Math.max(0, y0), x1: Math.min(1, x1), y1: Math.min(1, y1) } : null;
  };

  /** smoothed path points (midpoints) for a stroke, as [x, y] pairs in the stroke's own coordinates */
  SG.smooth = function (pts) {
    var p = pts || [];
    if (p.length < 3) { return p.slice(); }
    var out = [p[0]];
    for (var i = 1; i < p.length - 1; i++) { out.push([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]); }
    out.push(p[p.length - 1]);
    return out;
  };

  SG.isSignable = function (doc) {
    var mime = String((doc && doc.mime) || '');
    var name = String((doc && (doc.name || doc.original)) || '');
    return mime === 'application/pdf' || mime.indexOf('image/') === 0 || /\.(pdf|jpe?g|png|webp)$/i.test(name);
  };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(SG.STRINGS).forEach(function (l) { Object.assign(S[l], SG.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the signing desk */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = SG; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var library = null;

  function pdfLibrary() {
    var cfg = document.getElementById('pf-root').dataset;
    if (!library) {
      library = import(cfg.pdfAssets + '/pdf.mjs').then(function (pdfjs) {
        pdfjs.GlobalWorkerOptions.workerSrc = cfg.pdfAssets + '/pdf.worker.mjs';
        return pdfjs;
      }).catch(function (e) { library = null; throw e; });
    }
    return library;
  }

  PF.signBlock = function (doc, ctx) {
    if (!SG.isSignable(doc)) { return null; }
    return h('div', { class: 'pf-note' }, PF.icon('edit', 16),
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { PF.signWizard(doc, ctx); } }, PF.icon('edit', 14), ' ', t('sg_sign')));
  };

  PF.signWizard = function (doc, ctx) {
    var wrap = h('div', { class: 'pf-modal-wrap' }, h('div', { class: 'pf-scrim' }));
    var box = h('div', { class: 'pf-modal pf-sg', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sg_title') });
    wrap.appendChild(box);
    var closed = false;
    var onKey = function (e) { if (e.key === 'Escape') { close(); } };
    var close = function () {
      if (closed) { return; }
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      PF.animate(box, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 160 }).then(function () { wrap.remove(); });
    };
    wrap.firstChild.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);

    var notice = h('p', { class: 'pf-muted', role: 'status', text: t('sg_loading') });
    var pageCanvas = h('canvas', { class: 'pf-sg-page', role: 'img', 'aria-label': doc.title || doc.correspondent || '' });
    var ink = h('canvas', { class: 'pf-sg-ink', 'aria-label': t('sg_draw_hint') });
    var typedEl = h('div', { class: 'pf-sg-typed', hidden: true });
    var stage = h('div', { class: 'pf-sg-stage', hidden: true }, pageCanvas, ink, typedEl);
    var pageLabel = h('span', { 'aria-live': 'polite' });
    var prevBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { goPage(cur - 1); } }, PF.icon('chevron', 15));
    var nextBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { goPage(cur + 1); } }, PF.icon('chevronr', 15));
    var nameIn = h('input', { type: 'text', class: 'pf-input pf-sg-namein', placeholder: t('sg_type_ph'), 'aria-label': t('sg_type_ph'), maxlength: '60' });
    var dateChk = h('input', { type: 'checkbox', class: 'pf-switch', checked: true, 'aria-label': t('sg_date_stamp') });
    var inkColor = '#1d3fae';
    var toolBlue = h('button', { type: 'button', class: 'pf-sg-inkbtn on', style: { '--ink': '#1d3fae' }, 'aria-label': t('sg_ink_blue'), onclick: function () { setInk('#1d3fae', toolBlue); } });
    var toolBlack = h('button', { type: 'button', class: 'pf-sg-inkbtn', style: { '--ink': '#17171c' }, 'aria-label': t('sg_ink_black'), onclick: function () { setInk('#17171c', toolBlack); } });
    function setInk(c, btn) {
      inkColor = c;
      [toolBlue, toolBlack].forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
    }
    var saveBtn = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', disabled: true }, PF.icon('check', 15), ' ', t('sg_save'));
    var toolbar = h('div', { class: 'pf-sg-tools' },
      toolBlue, toolBlack,
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { strokes[cur].pop(); drawInk(); refreshSave(); } }, PF.icon('undo', 14), ' ', t('sg_undo')),
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () { strokes[cur] = []; typed[cur] = null; drawInk(); drawTyped(); refreshSave(); } }, PF.icon('trash', 14), ' ', t('sg_clear')),
      nameIn,
      h('button', { type: 'button', class: 'pf-btn pf-btn-s', onclick: function () {
        var v = nameIn.value.trim();
        if (!v) { return; }
        typed[cur] = { text: v, x: 0.5, y: 0.82 };
        drawTyped(); refreshSave();
      } }, PF.icon('edit', 14), ' ', t('sg_stamp')),
      h('label', { class: 'pf-sg-date' }, dateChk, ' ', t('sg_date_stamp')));
    box.appendChild(h('div', { class: 'pf-cx-head' },
      h('span', { class: 'pf-avatar big', style: { background: 'hsl(' + PF.hue(doc.correspondent || '') + ' 70% 48%)' }, text: PF.initials(doc.correspondent || doc.title || '') }),
      h('div', null, h('h2', { text: t('sg_title') }), h('p', { class: 'pf-sub', text: t('sg_draw_hint') })),
      h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('close'), onclick: close }, PF.icon('close', 20))));
    box.appendChild(toolbar);
    box.appendChild(h('div', { class: 'pf-sg-scroll' }, notice, stage));
    box.appendChild(h('div', { class: 'pf-modal-actions pf-sg-foot' },
      h('span', { class: 'pf-sg-nav' }, prevBtn, pageLabel, nextBtn),
      h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: close }, t('cancel')), saveBtn));

    /* ---- state */
    var pdf = null, pages = 0, cur = 0, strokes = {}, typed = {}, drawing = null, dragTyped = null, exporting = false;
    var isPdf = !/^image\//.test(String(doc.mime || '')) && /\.pdf$/i.test(String(doc.name || doc.original || ''));
    var anySignature = function () {
      return Object.keys(strokes).some(function (k) { return strokes[k].length; }) ||
        Object.keys(typed).some(function (k) { return typed[k] && typed[k].text; });
    };
    var refreshSave = function () { saveBtn.disabled = !anySignature() || exporting; };

    function normPos(ev) {
      var r = ink.getBoundingClientRect();
      return [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
    }
    function drawStroke(ctx2, s, w, hgt) {
      var pts = SG.smooth(s.pts);
      if (!pts.length) { return; }
      ctx2.strokeStyle = s.color; ctx2.fillStyle = s.color;
      ctx2.lineWidth = Math.max(2, s.width * w); ctx2.lineCap = 'round'; ctx2.lineJoin = 'round';
      ctx2.beginPath();
      ctx2.moveTo(pts[0][0] * w, pts[0][1] * hgt);
      for (var i = 1; i < pts.length; i++) { ctx2.lineTo(pts[i][0] * w, pts[i][1] * hgt); }
      ctx2.stroke();
      if (pts.length === 1) { ctx2.beginPath(); ctx2.arc(pts[0][0] * w, pts[0][1] * hgt, Math.max(1.5, s.width * w / 2), 0, 7); ctx2.fill(); }
    }
    function drawInk() {
      var c = ink.getContext('2d');
      c.clearRect(0, 0, ink.width, ink.height);
      (strokes[cur] || []).forEach(function (s) { drawStroke(c, s, ink.width, ink.height); });
    }
    function drawTyped() {
      var tp = typed[cur];
      if (!tp || !tp.text) { typedEl.hidden = true; return; }
      typedEl.hidden = false;
      typedEl.textContent = tp.text;
      typedEl.style.left = (tp.x * 100) + '%';
      typedEl.style.top = (tp.y * 100) + '%';
      typedEl.style.fontSize = Math.max(18, stage.clientWidth * 0.055) + 'px';
      typedEl.style.color = inkColor;
    }
    ink.addEventListener('pointerdown', function (ev) {
      if (dragTyped) { return; }
      ink.setPointerCapture(ev.pointerId);
      drawing = { color: inkColor, width: 0.0045, pts: [normPos(ev)] };
      (strokes[cur] = strokes[cur] || []).push(drawing);
      drawInk();
    });
    ink.addEventListener('pointermove', function (ev) {
      if (!drawing) { return; }
      drawing.pts.push(normPos(ev));
      drawInk();
    });
    var endStroke = function () { drawing = null; refreshSave(); };
    ink.addEventListener('pointerup', endStroke);
    ink.addEventListener('pointercancel', endStroke);
    typedEl.addEventListener('pointerdown', function (ev) {
      ev.stopPropagation();
      typedEl.setPointerCapture(ev.pointerId);
      var r = stage.getBoundingClientRect();
      dragTyped = { dx: ev.clientX / r.width - typed[cur].x, dy: ev.clientY / r.height - typed[cur].y };
    });
    typedEl.addEventListener('pointermove', function (ev) {
      if (!dragTyped || !typed[cur]) { return; }
      var r = stage.getBoundingClientRect();
      typed[cur].x = Math.max(0.05, Math.min(0.95, ev.clientX / r.width - dragTyped.dx));
      typed[cur].y = Math.max(0.05, Math.min(0.97, ev.clientY / r.height - dragTyped.dy));
      drawTyped();
    });
    typedEl.addEventListener('pointerup', function () { dragTyped = null; });

    async function renderPage(i, target) {
      if (isPdf) {
        var page = await pdf.getPage(i + 1);
        var base = page.getViewport({ scale: 1 });
        var view = page.getViewport({ scale: Math.min(1600 / base.width, 2200 / base.height) });
        target.width = Math.ceil(view.width); target.height = Math.ceil(view.height);
        await page.render({ canvasContext: target.getContext('2d'), viewport: view }).promise;
      } else {
        var bmp = await createImageBitmap(new Blob([curBytes], { type: doc.mime || 'image/jpeg' }));
        target.width = bmp.width; target.height = bmp.height;
        target.getContext('2d').drawImage(bmp, 0, 0);
      }
    }
    async function showPage(i) {
      cur = i;
      prevBtn.disabled = i === 0; nextBtn.disabled = i === pages - 1;
      pageLabel.textContent = t('sg_page', { n: i + 1, total: pages });
      await renderPage(i, pageCanvas);
      ink.width = pageCanvas.width; ink.height = pageCanvas.height;
      stage.hidden = false; notice.hidden = true;
      drawInk(); drawTyped();
      if (PF.reduced && PF.reduced()) { /* static is fine */ }
    }
    function goPage(i) {
      i = Math.max(0, Math.min(pages - 1, i));
      if (i !== cur) { showPage(i).catch(function () { notice.hidden = false; notice.textContent = t('sg_error'); }); }
    }

    function composite(canvas, pageIdx) {
      var c = canvas.getContext('2d');
      (strokes[pageIdx] || []).forEach(function (s) { drawStroke(c, s, canvas.width, canvas.height); });
      var tp = typed[pageIdx];
      var bb = SG.bbox(strokes[pageIdx] || [], tp);
      if (tp && tp.text) {
        c.fillStyle = inkColor;
        c.font = 'italic ' + Math.round(canvas.width * 0.055) + 'px "Segoe Script","Brush Script MT","Apple Chancery",cursive';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(tp.text, tp.x * canvas.width, tp.y * canvas.height);
      }
      if (dateChk.checked && bb) {
        c.fillStyle = inkColor;
        c.font = Math.round(canvas.width * 0.022) + 'px sans-serif';
        c.textAlign = 'left'; c.textBaseline = 'top';
        c.fillText(PF.date(new Date().toISOString().slice(0, 10), 'long'), bb.x * canvas.width, Math.min(canvas.height * 0.97, bb.y1 * canvas.height + 8));
      }
    }

    saveBtn.addEventListener('click', async function () {
      if (exporting || !anySignature()) { PF.toast(t('sg_empty'), null, null, 'err'); return; }
      exporting = true; refreshSave(); saveBtn.classList.add('busy');
      try {
        var jpegs = [];
        for (var i = 0; i < pages; i++) {
          var c = document.createElement('canvas');
          await renderPage(i, c);
          composite(c, i);
          var bytes = await new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.85); });
          jpegs.push({ jpeg: new Uint8Array(await bytes.arrayBuffer()) });
        }
        var pdfBytes = root.PFPdf.build(jpegs, { title: SG.fileName(doc.name, PF.lang), author: doc.correspondent || '', date: new Date() });
        var file = new File([pdfBytes], SG.fileName(doc.name || doc.title || 'document.pdf', PF.lang), { type: 'application/pdf' });
        close();
        if (ctx && ctx.uploadFiles) { ctx.uploadFiles([file]); }
        PF.confetti(null, null, 50);
      } catch (e) {
        exporting = false; refreshSave(); saveBtn.classList.remove('busy');
        notice.hidden = false; notice.textContent = t('sg_error');
      }
    });

    /* ---- load */
    var curBytes = null;
    (async function () {
      try {
        var res = await fetch(doc.viewUrl, { cache: 'no-store' });
        if (!res.ok) { throw new Error('fetch'); }
        curBytes = new Uint8Array(await res.arrayBuffer());
        if (closed) { return; }
        if (isPdf) {
          var pdfjs = await pdfLibrary();
          var cfg = document.getElementById('pf-root').dataset;
          pdf = await pdfjs.getDocument({ data: curBytes.slice(), standardFontDataUrl: cfg.pdfFonts, isEvalSupported: false, useWasm: false, useSystemFonts: false }).promise;
          pages = pdf.numPages;
          if (pages > SG.MAX_PAGES) { notice.textContent = t('sg_toomany', { n: pages }); return; }
        } else {
          pages = 1;
        }
        await showPage(0);
        refreshSave();
      } catch (e) {
        if (!closed) { notice.textContent = t('sg_error'); }
      }
    })();
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = SG; }
})(typeof window !== 'undefined' ? window : globalThis);
