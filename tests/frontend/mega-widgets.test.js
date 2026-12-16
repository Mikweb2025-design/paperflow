'use strict';
/* node tests/frontend/mega-widgets.test.js - pure helpers of js/pf-savings.js, js/pf-story.js, js/pf-split.js.
 * From the frontend runner: require('./mega-widgets.test.js')(ok) (same signature as nav-palette.test.js; run.js only auto-loads extra.js). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const SV = require(path.join(root, 'js/pf-savings.js'));
const ST = require(path.join(root, 'js/pf-story.js'));
const SP = require(path.join(root, 'js/pf-split.js'));
const fs = require('fs');

function run(ok) {
  /* ---------- savings ---------- */
  ok(SV.ease(0) === 0 && SV.ease(1) === 1 && SV.ease(0.5) > 0.9 && SV.ease(-3) === 0 && SV.ease(9) === 1, 'ease clamps and is fast at first');
  let prev = -1, mono = true; for (let i = 0; i <= 20; i++) { const v = SV.ease(i / 20); if (v < prev) { mono = false; } prev = v; }
  ok(mono, 'ease monotonic');
  ok(SV.countValue(100, 200, 0) === 100 && SV.countValue(100, 200, 1) === 200 && SV.countValue(200, 100, 0.5) < 200, 'countValue from/to');
  const txt = (parts) => parts.map((p) => p.v).join('');
  ok(txt(SV.numParts(123456, 'en-GB', 'EUR')) === '€1,235', 'en parts: ' + txt(SV.numParts(123456, 'en-GB', 'EUR')));
  ok(txt(SV.numParts(123456, 'de-DE', 'EUR')).replace(/\s/g, '') === '1.235€', 'de parts: ' + txt(SV.numParts(123456, 'de-DE', 'EUR')));
  ok(txt(SV.numParts(123456, 'it-IT', 'EUR')).replace(/\s/g, '').replace('.', '') === '1235€', 'it parts');
  ok(SV.numParts(123456, 'en-GB', 'EUR').filter((p) => p.t === 'digit').length === 4 && SV.numParts(0, 'en-GB', 'EUR').filter((p) => p.t === 'digit').length === 1, 'digit parts count');
  ok(SV.numParts(-5000, 'en-GB', 'EUR').some((p) => p.t === 'sign'), 'negative sign part');
  const cards = [
    { id: 'a', kind: 'subscription', yearlyCents: 1000, confidence: 'low' }, { id: 'b', kind: 'fees', yearlyCents: 5000, confidence: 'medium' },
    { id: 'c', kind: 'subscription', yearlyCents: 5000, confidence: 'high' }, { id: 'd', kind: 'insurance', yearlyCents: 3000, confidence: 'high' }
  ];
  ok(SV.sortCards(cards, 'impact').map((c) => c.id).join('') === 'cbda', 'sort by impact then confidence');
  ok(SV.sortCards(cards, 'confidence').map((c) => c.id).join('') === 'cdba', 'sort by confidence then impact');
  ok(cards.map((c) => c.id).join('') === 'abcd', 'sort does not mutate');
  ok(SV.filterCards(cards, { kind: 'subscription' }).length === 2 && SV.filterCards(cards, { hidden: { a: 'dismiss', d: 'snooze' } }).map((c) => c.id).join('') === 'bc', 'filter by kind and hidden');
  ok(SV.visibleTotal(cards, { b: 1 }) === 9000, 'visible total ignores hidden');
  const groups = SV.groupByKind(cards);
  ok(groups.map((g) => g.kind + g.cents).join() === 'subscription6000,fees5000,insurance3000' && groups[0].count === 2, 'group by kind sorted by amount');
  const d = SV.donut(groups, 70, 3);
  const sumLen = d.arcs.reduce((a, x) => a + x.len, 0);
  ok(Math.abs(sumLen + 3 * 3 - d.circ) < 1e-6, 'donut arcs + gaps fill the circle');
  ok(Math.abs(d.arcs.reduce((a, x) => a + x.share, 0) - 1) < 1e-9 && d.arcs[0].offset === 0 && Math.abs(d.arcs[1].offset - d.circ * 6 / 14) < 1e-6, 'donut shares and offsets');
  ok(Math.abs(d.arcs[2].endDeg - 360) < 1e-6 && d.arcs[0].midDeg > d.arcs[0].startDeg && d.arcs[0].midDeg < d.arcs[0].endDeg, 'donut angles');
  ok(SV.donut([{ kind: 'x', cents: 100 }], 70, 3).arcs[0].len === SV.donut([{ kind: 'x', cents: 100 }], 70, 3).circ, 'single arc has no gap');
  ok(SV.donut([{ kind: 'x', cents: 0 }], 70).arcs.length === 0 && SV.donut([], 70).total === 0, 'empty donut');
  ok(SV.donut([{ kind: 'a', cents: 1 }, { kind: 'b', cents: 100000 }], 70, 3).arcs[0].len >= 1.5, 'tiny share keeps a visible arc');
  const p0 = SV.polar(100, 100, 70, 0), p90 = SV.polar(100, 100, 70, 90);
  ok(Math.abs(p0.x - 100) < 1e-9 && Math.abs(p0.y - 30) < 1e-9 && Math.abs(p90.x - 170) < 1e-9, 'polar: 0 deg is top, 90 deg is right');
  const kc = SV.kindColors(cards); ok(Object.keys(kc).length === 3 && new Set(Object.values(kc)).size === 3, 'distinct colour per kind');
  const na = SV.normActions({ actions: ['cancel', 'dismiss', 'snooze'], dismissible: true });
  ok(na.primary.join() === 'cancel' && na.dismiss && na.snooze && !SV.normActions({ actions: ['cancel'], dismissible: false }).dismiss && SV.normActions({ actions: [{ kind: 'switch' }] }).primary[0] === 'switch', 'action normalisation');
  const L = SV.mkL(null, 'de'); ok(L('sv_undo') === 'Rückgängig' && SV.mkL((k) => k, 'en')('sv_dismissed', { title: 'X' }) === 'Dismissed: X' && SV.mkL((k) => 'T-' + k, 'en')('sv_undo') === 'T-sv_undo', 'translator fallback');
  for (const l of ['de', 'it']) { ok(Object.keys(SV.STRINGS.en).every((k) => k in SV.STRINGS[l]) && Object.keys(SV.STRINGS[l]).every((k) => k in SV.STRINGS.en), 'savings strings parity ' + l); }

  /* ---------- story: navigation state machine ---------- */
  let s = ST.initState(4, [1000, 1000, 1000, 0]);
  ok(s.i === 0 && s.p === 0 && !s.paused, 'initial state');
  s = ST.reduce(s, { type: 'tick', dt: 500 }); ok(Math.abs(s.p - 0.5) < 1e-9, 'tick advances progress');
  s = ST.reduce(s, { type: 'tick', dt: 600 }); ok(s.i === 1 && s.p === 0, 'progress >= 1 moves on');
  s = ST.reduce(s, { type: 'pause' }); const s2 = ST.reduce(s, { type: 'tick', dt: 5000 }); ok(s2.i === 1 && s2.p === 0, 'paused ignores ticks');
  s = ST.reduce(s, { type: 'resume' }); s = ST.reduce(s, { type: 'prev' }); ok(s.i === 0 && s.p === 0, 'prev');
  s = ST.reduce(s, { type: 'prev' }); ok(s.i === 0, 'prev at first stays');
  s = ST.reduce(s, { type: 'go', i: 99 }); ok(s.i === 3, 'go clamps to the last step');
  const e = ST.reduce(s, { type: 'tick', dt: 99999 }); ok(e.i === 3 && e.p === s.p, 'last step has no autoplay (share step)');
  s = ST.reduce(s, { type: 'next' }); ok(s.i === 3 && s.ended, 'next at the end does not wrap');
  s = ST.reduce(s, { type: 'go', i: -4 }); ok(s.i === 0 && !s.ended, 'go clamps low and clears ended');
  const last2 = ST.reduce(ST.initState(2, [100, 100]), { type: 'go', i: 1 }); const fin = ST.reduce(last2, { type: 'tick', dt: 500 }); ok(fin.i === 1 && fin.p === 1 && fin.ended, 'autoplay finishes on the last slide');
  s = ST.reduce(s, { type: 'close' }); ok(s.closed && ST.reduce(s, { type: 'next' }) === s, 'closed state is final');
  ok(ST.reduce(s, { type: 'reset', n: 3 }).closed === false, 'reset reopens');
  ok(ST.tapZone(10, 400) === 'prev' && ST.tapZone(121, 400) === 'next' && ST.tapZone(399, 400) === 'next', 'tap zones');
  ok(ST.swipe(-80, 5, 200) === 'next' && ST.swipe(80, 5, 200) === 'prev' && ST.swipe(5, 140, 300) === 'close' && ST.swipe(20, 10, 100) === null && ST.swipe(-80, 5, 2000) === null && ST.swipe(-60, -70, 200) === null, 'swipe classification');
  ok(ST.keyAction('ArrowRight') === 'next' && ST.keyAction('Escape') === 'close' && ST.keyAction('ArrowLeft') === 'prev' && ST.keyAction('x') === null, 'key map');
  ok(ST.durations([{ kind: 'a' }, { kind: 'outro' }, { kind: 'b', ms: 100 }], 1000, true).join() === '1000,1200,100,0', 'durations incl. share step');

  /* ---------- story: share facts + image layout ---------- */
  const slides = [{ kind: 'volume', chart: { count: 412 } }, { kind: 'hoursSaved', chart: { hours: 18.5 } }, { kind: 'savings', chart: { cents: 126480 } }, { kind: 'onTime', chart: { pct: 96 } }, { kind: 'busiestMonth', chart: { peak: 8 } }, { kind: 'subscriptions', chart: { removed: 4 } },
    { kind: 'topSender', chart: { senders: [{ name: 'SECRET GmbH', count: 5 }] } }, { kind: 'biggest', chart: { cents: 99999, who: 'SECRET' } }, { kind: 'money', chart: { inCents: 1, outCents: 2 } }];
  const facts = ST.shareFacts(slides, {}, 'en-GB', 'EUR');
  ok(facts.map((f) => f.id).join() === 'docs,hours,saved,onTime,busiest,subs', 'facts: ' + facts.map((f) => f.id).join());
  ok(facts.find((f) => f.id === 'saved').value === '€1,265' && facts.find((f) => f.id === 'busiest').value === 'September' && facts.find((f) => f.id === 'hours').value === '18.5', 'fact values');
  ok(!JSON.stringify(facts).match(/SECRET|99999/) , 'anonymised: no names, no single amounts, no sender/biggest/money facts');
  ok(ST.shareFacts([], { docs: 10, onTimePct: 0 }).map((f) => f.id).join() === 'docs,onTime', 'facts from totals only');
  ok(ST.normTicks(null, facts).join() === 'docs,hours,saved,onTime' && ST.normTicks(['hours', 'nope'], facts).join() === 'hours' && ST.normTicks({ subs: true, docs: false }, facts).join() === 'subs', 'tick normalisation');
  for (let n = 0; n <= 6; n++) {
    const lay = ST.shareLayout(n, 1080, 1350); let inside = true, overlap = false;
    lay.items.forEach((a, i) => {
      if (a.x < 0 || a.y < 0 || a.x + a.w > 1080 || a.y + a.h > 1350) { inside = false; }
      if (a.y < lay.title.y + 100 || a.y + a.h > lay.footer.y - 20) { inside = false; }
      lay.items.forEach((b, j) => { if (i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) { overlap = true; } });
    });
    ok(lay.items.length === n && inside && !overlap, 'share layout ' + n + ' cards inside, no overlap');
  }
  ok(ST.shareLayout(1).items[0].w > ST.shareLayout(2).items[0].w, 'one card is wider than two');
  ok(ST.shareLayout(3).items[2].x > ST.shareLayout(3).items[0].x && ST.shareLayout(3).items[0].w === ST.shareLayout(3).items[1].w, 'odd last card is centred');
  ok(ST.stackSheets(0) === 0 && ST.stackSheets(5) >= 3 && ST.stackSheets(1e9) === 26 && ST.stackSheets(400) < ST.stackSheets(4000), 'paper stack grows with the count, capped');
  ok(ST.heat([1, 2, 4]).join() === '0.25,0.5,1' && ST.heat([]).length === 0 && ST.heat([0, 0]).join() === '0,0', 'heat strip intensities');
  ok(ST.initials('Stadtwerke Nordhafen GmbH') === 'SN' && ST.hue('a') === 97 && ST.flowRatio(100, 50)[0] === 1 && ST.flowRatio(0, 0)[0] === 0.06, 'initials, hue, flow ratio');
  ok(ST.fmtNum(1234.5, 'de-DE') === '1.235' || ST.fmtNum(1234.5, 'de-DE') === '1.234', 'fmtNum de');
  for (const l of ['de', 'it']) { ok(Object.keys(ST.STRINGS.en).every((k) => k in ST.STRINGS[l]) && Object.keys(ST.STRINGS[l]).every((k) => k in ST.STRINGS.en), 'story strings parity ' + l); }

  /* ---------- split: cut-line editing ---------- */
  const pages = []; for (let i = 0; i < 10; i++) { pages.push({ index: i }); }
  const data = { pages, separators: [4], documents: [{ from: 0, to: 2, confidence: 1, reasons: [] }, { from: 3, to: 3, confidence: 0.5, reasons: ['letterhead'] }, { from: 5, to: 9, confidence: 0.9, reasons: ['barcode'] }] };
  let m = SP.build(data);
  ok(m.n === 10 && m.cuts.join() === '3,4,5', 'build: cuts from documents and around the separator: ' + m.cuts.join());
  ok(SP.parts(m).map((p) => p.from + '-' + p.to).join() === '0-2,3-3,5-9', 'blank separator dropped from the parts');
  ok(SP.dropped(m)[4] === true && Object.keys(SP.dropped(m)).length === 1, 'dropped pages');
  let sm = SP.summary(m); ok(sm.documents === 3 && sm.uncertain === 1 && sm.dropped === 1, 'summary ' + JSON.stringify(sm));
  ok(SP.groups(m).map((g) => g.from + '-' + g.to + (g.blank ? 'b' : '')).join() === '0-2,3-3,4-4b,5-9', 'groups mark the blank island');
  ok(m.meta[3].reasons[0] === 'letterhead' && m.meta[4].reasons[0] === 'blank', 'reasons kept per cut');
  ok(SP.canAdd(m, 7) && !SP.canAdd(m, 0) && !SP.canAdd(m, 10) && !SP.canAdd(m, 3), 'add validity');
  let a = SP.addCut(m, 7); ok(a.cuts.join() === '3,4,5,7' && SP.parts(a).length === 4 && a.meta[7].manual && m.cuts.length === 3, 'add is immutable and manual');
  ok(SP.addCut(m, 3) === null && SP.addCut(m, 99) === null, 'invalid add returns null');
  ok(SP.summary(a).uncertain === 1, 'manual cuts are never uncertain');
  let r = SP.removeCut(m, 5); ok(r.cuts.join() === '3,4', 'remove (merge)');
  ok(SP.parts(r).map((p) => p.from + '-' + p.to).join() === '0-2,3-3,5-9', 'merge: blank page joins the last document and is trimmed at the edge: ' + JSON.stringify(SP.parts(r)));
  ok(SP.removeCut(m, 8) === null, 'remove missing cut');
  ok(JSON.stringify(SP.moveRange(m, 3)) === '{"min":1,"max":3}' && JSON.stringify(SP.moveRange(a, 5)) === '{"min":5,"max":6}' && SP.moveRange(m, 9) === null, 'move range between neighbours');
  ok(SP.canMove(a, 5, 6) && !SP.canMove(a, 5, 7) && !SP.canMove(a, 5, 4) && !SP.canMove(a, 5, 5) && !SP.canMove(a, 3, 0), 'move validity: cannot cross, reach neighbours or leave the stack');
  ok(SP.clampMove(a, 5, 9) === 6 && SP.clampMove(a, 5, 0) === 5 && SP.clampMove(a, 7, 9) === 9 && SP.clampMove(a, 7, 2) === 6, 'clamp to neighbours');
  let mv = SP.moveCut(a, 7, 9); ok(mv.cuts.join() === '3,4,5,9' && mv.meta[9].manual && !mv.meta[7] && SP.moveCut(a, 7, 5) === null, 'move updates meta and rejects crossing');
  ok(SP.parts(SP.removeCut(SP.removeCut(SP.removeCut(m, 3), 4), 5)).map((p) => p.from + '-' + p.to).join() === '0-3,5-9' || SP.parts(SP.removeCut(SP.removeCut(SP.removeCut(m, 3), 4), 5)).length === 1, 'all cuts removed gives one document');
  const only = SP.build({ pages: [{ index: 0 }, { index: 1 }], documents: [{ from: 0, to: 1, confidence: 1, reasons: [] }], separators: [] }); ok(only.cuts.length === 0 && SP.summary(only).documents === 1, 'single document, no cuts');
  const allBlank = SP.build({ pages: [{ index: 0 }], documents: [], separators: [0] }); ok(SP.summary(allBlank).documents === 0 && SP.parts(allBlank).length === 0, 'only blank pages gives no documents');
  const shifted = SP.build({ pages: [{ index: 5 }, { index: 6 }, { index: 7 }], documents: [{ from: 5, to: 5, confidence: 1 }, { from: 6, to: 7, confidence: 0.4, reasons: [] }], separators: [] });
  ok(shifted.cuts.join() === '1' && SP.parts(shifted).map((p) => p.from + '-' + p.to).join() === '5-5,6-7', 'page indexes are kept in the output');
  const noPages = SP.build({ documents: [{ from: 1, to: 2, confidence: 100 }, { from: 3, to: 3, confidence: 80 }], separators: [] }); ok(noPages.n === 3 && noPages.meta[2].confidence === 0.8, 'pages derived from documents, percent confidence normalised');
  ok(SP.nearestGap([{ pos: 1, x: 0, y: 0 }, { pos: 2, x: 100, y: 0 }, { pos: 3, x: 0, y: 160 }], 90, 20) === 2 && SP.nearestGap([{ pos: 1, x: 0, y: 0 }, { pos: 3, x: 0, y: 160 }], 10, 120) === 3 && SP.nearestGap([], 0, 0) === null, 'nearest gap in two dimensions');
  /* ---------- split review: why a page is left out, keep / drop toggle, lazy previews, enlarged view ---------- */
  {
    const pg = (n) => Array.from({ length: n }, (_, i) => ({ index: i + 1 }));
    // pages 1-3 doc A, page 4 blank, pages 5-6 doc B, page 7 separator sheet with code, page 8 doc C
    const d = { pages: pg(8), separators: [4, 7], codes: [7], documents: [{ from: 1, to: 3, confidence: 1, reasons: [] }, { from: 5, to: 6, confidence: 0.9, reasons: ['blank_page'] }, { from: 8, to: 8, confidence: 1, reasons: ['separator_code'] }] };
    const m = SP.build(d);
    ok(SP.dropReason(m, 3) === 'blank' && SP.dropReason(m, 6) === 'code' && SP.dropReason(m, 0) === null, 'drop reason: blank page vs separator sheet vs normal page');
    ok(SP.dropReason(SP.build({ pages: pg(3), separators: [2], documents: [] }), 1) === 'blank', 'no codes list means blank');
    const n3 = SP.pageNote(m, 3), n6 = SP.pageNote(m, 6);
    ok(n3.state === 'left' && n3.why === 'sp_why_blank' && n3.short === 'sp_short_blank' && n6.why === 'sp_why_code' && n6.short === 'sp_short_code' && SP.pageNote(m, 1) === null, 'page notes name the reason keys');
    for (const k of ['sp_why_blank', 'sp_why_code', 'sp_why_kept', 'sp_short_blank', 'sp_short_code', 'sp_kept', 'sp_keep_page', 'sp_drop_page', 'sp_notes_title', 'sp_undo_where', 'sp_done_banner', 'sp_log_split', 'sp_undo_title']) { for (const l of ['en', 'de', 'it']) { ok(SP.STRINGS[l][k] && SP.STRINGS[l][k].length > 2, 'string ' + l + '.' + k); } }
    ok(SP.STRINGS.en.sp_undo_where.includes('Activity') && SP.STRINGS.en.sp_undo_where.includes('Paperflow/Originals') && /Aktivit/.test(SP.STRINGS.de.sp_undo_where) && /Attivit/.test(SP.STRINGS.it.sp_undo_where), 'the undo hint says where to undo, in all languages');
    ok(SP.noted(m).join() === '3,6' && SP.canKeep(m, 3) && !SP.canKeep(m, 2) && SP.isKept(m, 3) === false, 'noted pages');
    ok(SP.parts(m).map((x) => x.from + '-' + x.to).join() === '1-3,5-6,8-8' && Object.keys(SP.dropped(m)).join() === '3,6', 'default: both pages left out');
    const k = SP.toggleKeep(m, 3);
    ok(SP.isKept(k, 3) && !SP.dropped(k)[3] && SP.dropped(k)[6] && SP.pageNote(k, 3).state === 'kept' && SP.pageNote(k, 3).why === 'sp_why_kept', 'toggle keeps the page');
    ok(SP.parts(k).map((x) => x.from + '-' + x.to).join() === '1-3,4-4,5-6,8-8' && SP.summary(k).documents === 4 && SP.summary(k).dropped === 1, 'a kept page is its own document in the parts sent to the server: ' + JSON.stringify(SP.parts(k)));
    ok(m.blank[3] === true && SP.isKept(m, 3) === false && SP.parts(m).length === 3, 'toggle never mutates the model');
    const back = SP.toggleKeep(k, 3);
    ok(SP.parts(back).map((x) => x.from + '-' + x.to).join() === '1-3,5-6,8-8' && SP.dropped(back)[3], 'drop it again restores the detected result');
    ok(SP.toggleKeep(m, 0) === null && SP.toggleKeep(m, 99) === null, 'a normal page cannot be toggled');
    const kc = SP.toggleKeep(m, 6);
    ok(SP.parts(kc).map((x) => x.from + '-' + x.to).join() === '1-3,5-6,7-7,8-8', 'a kept separator sheet is kept too: ' + JSON.stringify(SP.parts(kc)));
    const k2 = SP.addCut(k, 2); ok(k2 && SP.isKept(k2, 3) && SP.parts(k2).length === 5, 'cut edits keep the kept state');
    ok(SP.lbStep(8, 0, -1) === null && SP.lbStep(8, 0, 1) === 1 && SP.lbStep(8, 7, 1) === null && SP.lbStep(8, 7, -1) === 6, 'enlarged view steps stay inside the stack');
    // lazy loader decisions
    const q = SP.queue(2);
    ok(q.want(1) && q.want(2) && q.want(3) && !q.want(2), 'queue ignores a page that is already waiting');
    ok(q.next() === 1 && q.next() === 2 && q.next() === null, 'at most two renders run at the same time');
    ok(q.drop(3) && q.next() === null && q.state().waiting.length === 0, 'a page that left the view before its turn is forgotten');
    q.finish(1, true); ok(q.want(4) && q.next() === 4 && !q.want(1), 'a finished slot starts the next page, a rendered page is never queued again');
    q.finish(2, false); ok(!q.want(2) && q.state().failed.join() === '2', 'a failed page is not retried in a loop');
    ok(!q.want(4), 'a running page is not queued twice');
    const q1 = SP.queue(0); q1.want(5); ok(q1.next() === 5 && q1.next() === null, 'limit 0 becomes 1');
    ok(SP.pdfSource(null) === null && SP.pdfSource({ url: '/x.pdf' }) === null, 'no source without the pdf.js asset folder');
    const appSrc = fs.readFileSync(path.join(root, 'js/pf-app.js'), 'utf8'), megaSrc = fs.readFileSync(path.join(root, 'js/pf-mega.js'), 'utf8');
    ok(/codes: st\.codePages/.test(appSrc) && /pdf: pdf/.test(appSrc) && /PFSplit\.pdfSource/.test(appSrc), 'the review passes the separator pages and the page source to the splitter');
    ok(/sp_undo_where/.test(megaSrc), 'the Scanning settings say where to undo a split');
    ok(/function splitDone/.test(appSrc) && /setTimeout\(close, 60000\)/.test(appSrc), 'the post-split message stays long enough to read');
  }
  for (const l of ['de', 'it']) { ok(Object.keys(SP.STRINGS.en).every((k) => k in SP.STRINGS[l]) && Object.keys(SP.STRINGS[l]).every((k) => k in SP.STRINGS.en), 'split strings parity ' + l); }
  for (const l of ['de', 'it']) { for (const [name, mod] of [['sv', SV], ['st', ST], ['sp', SP]]) { for (const k of Object.keys(mod.STRINGS.en)) { const x = (mod.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join(), y = (mod.STRINGS[l][k].match(/\{\w+\}/g) || []).sort().join(); ok(x === y, 'placeholders ' + name + ' ' + k + ' ' + l); } } }
  for (const f of ['pf-savings.js', 'pf-story.js', 'pf-split.js']) {
    const src = fs.readFileSync(path.join(root, 'js', f), 'utf8'), mod = f.indexOf('savings') > 0 ? SV : (f.indexOf('story') > 0 ? ST : SP);
    for (const x of src.matchAll(/\bL\('([a-z0-9_]+)'/g)) { if (!x[1].endsWith('_')) { ok(x[1] in mod.STRINGS.en, f + ' uses unknown string ' + x[1]); } }
  }
}

module.exports = run;
if (require.main === module) {
  let failed = 0, checks = 0;
  run((c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } });
  console.log((failed ? 'FAILED' : 'OK') + ': mega widgets ' + checks + ' checks, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
