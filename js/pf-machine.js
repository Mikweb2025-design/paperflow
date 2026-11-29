/* Paperflow - the sorting machine: inbox tray -> scanner (scan line, fields typing in, highlights) -> drawers by type. */
(function (root) {
  'use strict';
  var PF = root.PF, h = PF.h;
  var FIELD_COLORS = { date: '#6d5bf4', amount: '#10b981', iban: '#0ea5e9', invoiceNo: '#f59e0b', due: '#ef4444', correspondent: '#ec4899' };
  PF.FIELD_COLORS = FIELD_COLORS;

  /* the document "paper": thumbnail with highlight boxes, or a rendering of the text with marks */
  PF.paper = function (doc, opts) {
    opts = opts || {};
    var page = h('div', { class: 'pf-page' + (opts.small ? ' small' : '') });
    var boxes = h('div', { class: 'pf-boxes', 'aria-hidden': 'true' });
    var fallback = function () {
      page.classList.add('textual');
      page.querySelector('img') && page.querySelector('img').remove();
      var lines = h('div', { class: 'pf-page-text' });
      var text = doc.snippet || doc.text || '';
      if (text) {
        var hl = (doc.fields && doc.fields.highlights) || {};
        var html = PF.esc(text.slice(0, 1400));
        Object.keys(hl).forEach(function (k) { var v = PF.esc(hl[k]); if (v && html.indexOf(v) >= 0) { html = html.replace(v, '<mark style="--c:' + (FIELD_COLORS[k] || '#6d5bf4') + '" data-f="' + k + '">' + v + '</mark>'); } });
        lines.innerHTML = html;
      } else {
        lines.appendChild(h('div', { class: 'pf-page-hero', style: { color: PF.typeColor(doc.type) } }, PF.icon('file', 34), h('b', { text: doc.correspondent || doc.original || doc.name || '' }), doc.amount != null ? h('span', { text: PF.money(doc.amount, doc.currency) }) : null));
        for (var i = 0; i < 9; i++) { lines.appendChild(h('i', { class: 'pf-skel', style: { width: (40 + ((i * 37) % 55)) + '%' } })); }
      }
      page.insertBefore(lines, boxes.parentNode === page ? boxes : null);
    };
    var src = doc.thumbUrl || (doc.fileId && /^image\//.test(doc.mime || '') ? (root.OC ? root.OC.generateUrl('/core/preview?fileId=' + doc.fileId + '&x=600&y=800&a=1') : null) : null);
    if (src && !opts.textOnly) {
      var img = h('img', { src: src, alt: '', loading: opts.lazy ? 'lazy' : 'eager', decoding: 'async' });
      img.addEventListener('error', fallback);
      img.addEventListener('load', function () { page.classList.add('loaded'); });
      page.appendChild(img);
    } else {
      fallback();
    }
    page.appendChild(boxes);
    page._boxes = boxes;
    return page;
  };

  PF.drawBoxes = function (page, doc, animate) {
    var b = (doc.fields && doc.fields.boxes) || {};
    var host = page._boxes;
    if (!host) { return; }
    host.innerHTML = '';
    if (page.classList.contains('textual')) {
      page.querySelectorAll('mark').forEach(function (m, i) { m.style.animationDelay = (animate ? i * 260 : 0) + 'ms'; m.classList.add('on'); });
      return;
    }
    Object.keys(b).forEach(function (k, i) {
      var r = b[k];
      var el = h('span', { class: 'pf-box', style: { left: (r.x * 100 - 0.8) + '%', top: (r.y * 100 - 0.6) + '%', width: (r.w * 100 + 1.6) + '%', height: (r.h * 100 + 1.2) + '%', '--c': FIELD_COLORS[k] || '#6d5bf4', animationDelay: (animate ? 200 + i * 260 : 0) + 'ms' } }, h('em', { text: PF.t('f_' + k) }));
      host.appendChild(el);
    });
  };

  function Machine(host, opts) {
    this.host = host;
    this.opts = opts || {};
    this.pending = [];
    this.counts = {};
    this.review = 0;
    this.busy = false;
    this.build();
  }

  Machine.prototype.build = function () {
    var self = this;
    this.trayStack = h('div', { class: 'pf-tray-stack', 'aria-live': 'polite' });
    this.trayCount = h('b', { class: 'pf-tray-count', text: '0' });
    this.tray = h('div', { class: 'pf-tray' },
      h('div', { class: 'pf-tray-head' }, PF.icon('inbox', 18), h('span', { text: PF.t('inbox') }), this.trayCount),
      this.trayStack,
      h('div', { class: 'pf-tray-slot', 'aria-hidden': 'true' }));
    this.page = h('div', { class: 'pf-scan-page idle' }, h('div', { class: 'pf-scan-idle' }, h('div', { class: 'pf-scan-lens' }), h('span', { text: PF.t('scanner_idle') })));
    this.scanline = h('div', { class: 'pf-scanline', 'aria-hidden': 'true' });
    this.status = h('div', { class: 'pf-scan-status', role: 'status' }, h('span', { class: 'pf-led' }), h('span', { class: 'pf-scan-msg', text: PF.t('scanner_ready') }));
    var rows = ['type', 'correspondent', 'date', 'amount', 'iban', 'due'];
    this.rows = {};
    var readout = h('dl', { class: 'pf-readout' });
    rows.forEach(function (k) {
      var val = h('dd', { class: 'pf-ro-val' }, '—');
      var bar = h('span', { class: 'pf-conf-fill' });
      var row = h('div', { class: 'pf-ro-row', dataset: { f: k }, style: { '--c': FIELD_COLORS[k] || '#6d5bf4' } }, h('dt', { text: PF.t('f_' + k) }), val, h('span', { class: 'pf-conf' }, bar));
      self.rows[k] = { row: row, val: val, bar: bar };
      readout.appendChild(row);
    });
    this.readout = readout;
    this.scanner = h('div', { class: 'pf-scanner' },
      h('div', { class: 'pf-scan-bed' }, this.page, this.scanline, h('div', { class: 'pf-scan-glass' })),
      h('div', { class: 'pf-scan-side' }, this.status, readout));
    this.drawers = {};
    var cab = h('div', { class: 'pf-cabinet', role: 'list', 'aria-label': PF.t('drawers') });
    PF.TYPES.forEach(function (t) {
      var n = h('b', { class: 'pf-dr-n', text: '0' });
      var d = h('button', { type: 'button', class: 'pf-drawer', role: 'listitem', dataset: { type: t }, style: { '--c': PF.typeColor(t) }, onclick: function () { if (self.opts.onDrawer) { self.opts.onDrawer(t); } } },
        h('span', { class: 'pf-dr-inside', 'aria-hidden': 'true' }),
        h('span', { class: 'pf-dr-front' }, h('span', { class: 'pf-dr-handle', 'aria-hidden': 'true' }), h('span', { class: 'pf-dr-label', text: PF.typeLabel(t, true) }), n));
      self.drawers[t] = { el: d, n: n };
      cab.appendChild(d);
    });
    var rn = h('b', { class: 'pf-dr-n', text: '0' });
    var rv = h('button', { type: 'button', class: 'pf-drawer pf-drawer-review', role: 'listitem', dataset: { type: 'review' }, onclick: function () { if (self.opts.onDrawer) { self.opts.onDrawer('review'); } } },
      h('span', { class: 'pf-dr-inside', 'aria-hidden': 'true' }),
      h('span', { class: 'pf-dr-front' }, PF.icon('review', 16), h('span', { class: 'pf-dr-label', text: PF.t('needs_look') }), rn));
    this.drawers.review = { el: rv, n: rn };
    cab.appendChild(rv);
    this.cabinet = cab;
    this.host.innerHTML = '';
    this.host.appendChild(h('div', { class: 'pf-machine' }, this.tray, h('div', { class: 'pf-belt', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), this.scanner, h('div', { class: 'pf-belt', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), cab));
  };

  Machine.prototype.setPending = function (list) {
    var self = this;
    this.pending = list.slice();
    this.trayStack.innerHTML = '';
    list.slice(0, 7).reverse().forEach(function (f, i, arr) {
      var depth = arr.length - 1 - i;
      var card = h('div', { class: 'pf-paper', dataset: { file: f.fileId }, style: { '--d': depth, '--r': (((f.fileId * 7) % 9) - 4) * 0.7 + 'deg' } },
        h('span', { class: 'pf-paper-ico' }, PF.icon(/pdf/.test(f.mime) ? 'file' : 'eye', 16)), h('span', { class: 'pf-paper-name', text: f.name }), h('small', { text: PF.size(f.size) }));
      self.trayStack.appendChild(card);
    });
    this.trayCount.textContent = String(list.length);
    this.tray.classList.toggle('empty', list.length === 0);
  };

  Machine.prototype.setCounts = function (counts, review) {
    var self = this;
    this.counts = Object.assign({}, counts);
    this.review = review;
    PF.TYPES.forEach(function (t) { self.drawers[t].n.textContent = String(counts[t] || 0); self.drawers[t].el.classList.toggle('has', (counts[t] || 0) > 0); });
    this.drawers.review.n.textContent = String(review);
    this.drawers.review.el.classList.toggle('has', review > 0);
  };

  Machine.prototype.msg = function (text, state) {
    this.status.querySelector('.pf-scan-msg').textContent = text;
    this.status.className = 'pf-scan-status' + (state ? ' ' + state : '');
  };

  Machine.prototype.resetReadout = function () {
    var self = this;
    Object.keys(this.rows).forEach(function (k) { self.rows[k].val.textContent = '—'; self.rows[k].val.className = 'pf-ro-val'; self.rows[k].bar.style.width = '0'; self.rows[k].row.classList.remove('found', 'low'); });
  };

  /* top card of the tray glides into the scanner bed */
  Machine.prototype.feed = function (file) {
    var card = this.trayStack.querySelector('[data-file="' + file.fileId + '"]') || this.trayStack.lastElementChild;
    var self = this;
    this.page.className = 'pf-scan-page feeding';
    this.page.innerHTML = '';
    var sheet = h('div', { class: 'pf-page skeleton' }, h('div', { class: 'pf-page-text' }, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (i) { return h('i', { class: 'pf-skel', style: { width: (35 + ((i * 41) % 60)) + '%' } }); })), h('div', { class: 'pf-feed-name', text: file.name }));
    this.page.appendChild(sheet);
    if (!card || PF.reduced()) { if (card) { card.remove(); } return Promise.resolve(); }
    var a = card.getBoundingClientRect(), b = this.page.getBoundingClientRect();
    var ghost = card.cloneNode(true);
    ghost.classList.add('pf-ghost');
    Object.assign(ghost.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: 0, zIndex: 50 });
    document.body.appendChild(ghost);
    card.remove();
    sheet.style.opacity = '0';
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    return PF.animate(ghost, [
      { transform: 'translate(0,0) rotate(var(--r,0deg))' },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 60) + 'px) rotate(-4deg) scale(1.05)', offset: 0.5 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (b.width / a.width) + ',' + (b.height / a.height) + ')', opacity: 0.2 }
    ], { duration: 620, easing: 'cubic-bezier(.45,0,.2,1)' }).then(function () {
      ghost.remove();
      sheet.style.opacity = '';
      self.page.className = 'pf-scan-page';
    });
  };

  Machine.prototype.scanning = function (on) {
    this.scanner.classList.toggle('scanning', on);
  };

  /* fields type in one after the other, confidence bars fill, highlights appear on the page */
  Machine.prototype.reveal = function (doc) {
    var self = this;
    var page = PF.paper(doc, { textOnly: false });
    this.page.innerHTML = '';
    this.page.appendChild(page);
    PF.animate(page, [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'none' }], { duration: 380 });
    var f = doc.fields || {}, c = f.conf || {};
    var vals = {
      type: [PF.typeLabel(doc.type), c.type], correspondent: [doc.correspondent || '—', c.correspondent], date: [doc.date ? PF.date(doc.date) : '—', c.date],
      amount: [doc.amount != null ? PF.money(doc.amount, doc.currency) : '—', c.amount], iban: [doc.iban ? PF.ibanFormat(doc.iban) : '—', doc.iban ? 0.99 : 0],
      due: [doc.due ? PF.date(doc.due) + ' · ' + PF.t('kind_' + (doc.dueKind || 'payment')) : '—', doc.due ? 0.8 : 0]
    };
    var seq = Promise.resolve();
    Object.keys(this.rows).forEach(function (k) {
      seq = seq.then(function () {
        var r = self.rows[k], v = vals[k];
        var found = v[0] !== '—';
        r.row.classList.toggle('found', found);
        r.row.classList.toggle('low', found && (v[1] || 0) < 0.6);
        if (k === 'type') { r.val.classList.add('pf-chip-val'); r.val.style.setProperty('--c', PF.typeColor(doc.type)); }
        r.bar.style.width = Math.round((v[1] || 0) * 100) + '%';
        return PF.typewriter(r.val, v[0], 14).then(function () { return PF.wait(found ? 70 : 20); });
      });
    });
    setTimeout(function () { PF.drawBoxes(page, doc, true); }, 250);
    return seq;
  };

  /* the page flies on an arc into its drawer, which opens, swallows it and counts up */
  Machine.prototype.fly = function (doc, fromEl, delay) {
    var target = doc.status === 'filed' ? this.drawers[doc.type] : this.drawers.review;
    if (!target) { target = this.drawers.other; }
    var self = this;
    var bump = function () {
      var key = doc.status === 'filed' ? doc.type : 'review';
      if (key === 'review') { self.review++; } else { self.counts[key] = (self.counts[key] || 0) + 1; }
      target.n.textContent = String(key === 'review' ? self.review : self.counts[key]);
      target.el.classList.add('has');
      PF.animate(target.n, [{ transform: 'scale(1)' }, { transform: 'scale(1.6)', color: 'var(--c)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      self.sparkle(target.el);
    };
    var src = fromEl || this.page;
    if (PF.reduced() || !src.getBoundingClientRect) { bump(); return Promise.resolve(); }
    var a = src.getBoundingClientRect(), b = target.el.getBoundingClientRect();
    var ghost = src.cloneNode(true);
    ghost.classList.add('pf-ghost', 'pf-flying');
    Object.assign(ghost.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: 0, zIndex: 60 });
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height * 0.35 - (a.top + a.height / 2);
    var lift = Math.min(160, 60 + Math.abs(dx) * 0.25);
    var s1 = Math.max(0.08, (b.width * 0.42) / a.width);
    return PF.wait(delay || 0).then(function () {
      document.body.appendChild(ghost);
      target.el.classList.add('open');
      return PF.animate(ghost, [
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx * 0.4 + 'px,' + (dy * 0.4 - lift) + 'px) scale(' + (0.55 + s1 / 2) + ') rotate(-10deg)', opacity: 1, offset: 0.42 },
        { transform: 'translate(' + dx * 0.92 + 'px,' + (dy * 0.92 - 20) + 'px) scale(' + s1 + ') rotate(4deg)', opacity: 1, offset: 0.85 },
        { transform: 'translate(' + dx + 'px,' + (dy + 18) + 'px) scale(' + s1 * 0.8 + ') rotate(0deg)', opacity: 0 }
      ], { duration: 980, easing: 'cubic-bezier(.55,.05,.35,1)' });
    }).then(function () {
      ghost.remove();
      bump();
      return PF.wait(380);
    }).then(function () { target.el.classList.remove('open'); });
  };

  Machine.prototype.sparkle = function (el) {
    if (PF.reduced()) { return; }
    var r = el.getBoundingClientRect();
    for (var i = 0; i < 10; i++) {
      var p = h('i', { class: 'pf-spark', style: { left: (r.left + r.width / 2) + 'px', top: (r.top + r.height * 0.3) + 'px', background: getComputedStyle(el).getPropertyValue('--c') || '#6d5bf4' } });
      document.body.appendChild(p);
      var ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4, dist = 30 + Math.random() * 34;
      PF.animate(p, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + Math.cos(ang) * dist + 'px), calc(-50% + ' + (Math.sin(ang) * dist - 10) + 'px)) scale(0)', opacity: 0 }], { duration: 600 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.2,1)' }).then((function (q) { return function () { q.remove(); }; })(p));
    }
  };

  /* "while you were away": staggered mini cards from the tray into the drawers */
  Machine.prototype.replay = function (docs) {
    var self = this;
    var a = this.tray.getBoundingClientRect();
    return Promise.all(docs.slice(0, 14).map(function (d, i) {
      var mini = h('div', { class: 'pf-paper pf-mini', style: { position: 'fixed', left: (a.left + a.width / 2 - 46) + 'px', top: (a.top + 60) + 'px', width: '92px', height: '120px', '--c': PF.typeColor(d.type) } },
        h('span', { class: 'pf-mini-band' }), h('span', { class: 'pf-paper-name', text: d.correspondent || d.name }));
      return PF.wait(i * 160).then(function () { document.body.appendChild(mini); return self.fly(d, mini, 0); }).then(function () { mini.remove(); });
    }));
  };

  /* runs the queue: one document per request so every step can be shown */
  Machine.prototype.run = function (processOne, onDoc) {
    var self = this;
    if (this.busy) { return Promise.resolve(); }
    this.busy = true;
    this.host.classList.add('running');
    var loop = function () {
      if (!self.pending.length) { return Promise.resolve(); }
      var file = self.pending[0];
      self.resetReadout();
      self.msg(PF.t('scanner_feeding', { name: file.name }), 'busy');
      return self.feed(file).then(function () {
        self.scanning(true);
        self.msg(PF.t('scanner_reading'), 'busy');
        var started = Date.now();
        return processOne().then(function (res) {
          var wait = Math.max(0, (PF.reduced() ? 0 : 1100) - (Date.now() - started));
          return PF.wait(wait).then(function () { return res; });
        });
      }).then(function (res) {
        self.scanning(false);
        var doc = (res.docs || [])[0];
        self.pending = self.pending.filter(function (p) { return !doc || p.fileId !== doc.fileId; }).slice(doc ? 0 : 1);
        if (!doc) { return loop(); }
        self.msg(PF.t('scanner_understood'), 'ok');
        return self.reveal(doc).then(function () { return PF.wait(650); }).then(function () {
          self.msg(doc.status === 'filed' ? PF.t('scanner_filed', { type: PF.typeLabel(doc.type, true) }) : (doc.status === 'error' ? PF.t('scanner_error') : PF.t('scanner_review')), doc.status === 'filed' ? 'ok' : 'warn');
          return self.fly(doc, self.page.firstElementChild || self.page);
        }).then(function () {
          if (onDoc) { onDoc(doc); }
          self.trayCount.textContent = String(Math.max(0, self.pending.length));
          self.page.innerHTML = '';
          self.page.className = 'pf-scan-page idle';
          return loop();
        });
      });
    };
    return loop().catch(function (e) { self.scanning(false); self.msg(PF.t('err'), 'warn'); throw e; }).finally(function () {
      self.busy = false;
      self.host.classList.remove('running');
      self.page.className = 'pf-scan-page idle';
      self.page.innerHTML = '';
      self.page.appendChild(h('div', { class: 'pf-scan-idle' }, h('div', { class: 'pf-scan-lens' }), h('span', { text: PF.t('scanner_idle') })));
      self.msg(PF.t('scanner_done'), 'ok');
      self.tray.classList.toggle('empty', self.pending.length === 0);
    });
  };

  PF.Machine = Machine;
})(window);
