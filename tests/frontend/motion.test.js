'use strict';
/* node tests/frontend/motion.test.js - motion and flow layer: pure helpers, "what next?" card, chords, entrances, confetti, CSS safety. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { JSDOM } = require('jsdom');
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const js = (n) => fs.readFileSync(path.join(__dirname, '../../js/' + n + '.js'), 'utf8');
let checks = 0;
const ok = (c, m) => { checks++; assert(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };

const M = require(path.join(__dirname, '../../js/pf-motion.js'));
const S = require(path.join(__dirname, '../../js/pf-i18n.js'));

/* ---- pure helpers ---- */
eq(M.nextStep({ errors: [1], review: [1, 2], pending: [1] }), { id: 'errors', n: 1 }, 'errors come first');
eq(M.nextStep({ errors: [], review: [1, 2], pending: [1] }), { id: 'review', n: 2 }, 'then documents to look at');
eq(M.nextStep({ review: [], pending: [1, 2, 3] }), { id: 'sort', n: 3 }, 'then mail to sort');
eq(M.nextStep({ review: [], pending: [], errors: [] }), { id: 'clear', n: 0 }, 'nothing to do');
eq(M.nextStep(null), { id: 'clear', n: 0 }, 'no data is a clear state');
eq(M.nextStep({ review: 'x', pending: 4 }), { id: 'clear', n: 0 }, 'non-array values are ignored');

let st = { at: 0 }, r = M.chord(st, 'g', 1000);
ok(r.armed && r.consume && r.state.at === 1000, 'g arms the chord');
r = M.chord(r.state, 'r', 1500); eq([r.go, r.consume, r.state.at], ['review', true, 0], 'g then r goes to the review');
r = M.chord({ at: 1000 }, 'A', 1200); eq(r.go, 'archive', 'upper case works');
r = M.chord({ at: 1000 }, 'n', 1100); eq(r.go, 'insights', 'g n goes to insights');
r = M.chord({ at: 1000 }, 's', 1100); eq(r.go, 'settings', 'g s goes to settings');
r = M.chord({ at: 1000 }, 'i', 1100); eq(r.go, 'inbox', 'g i goes to the inbox');
r = M.chord({ at: 1000 }, 'r', 1000 + M.CHORD_MS + 1); ok(!r.go && !r.consume, 'a late second key is an ordinary key');
r = M.chord({ at: 1000 }, 'z', 1100); ok(!r.go && !r.consume && r.state.at === 0, 'an unknown second key cancels the chord and is not eaten');
r = M.chord({ at: 1000 }, 'Escape', 1100); ok(r.consume && r.state.at === 0, 'Escape cancels and is consumed');
r = M.chord({ at: 0 }, 'a', 5000); ok(!r.go && !r.consume, 'without g, a is a normal key (review accept)');
r = M.chord(undefined, 'x', 1); ok(!r.go, 'no state is fine');
r = M.chord({ at: 0 }, undefined, 1); ok(!r.go && !r.consume, 'no key is fine');

eq([M.stepIndex(-1, 1, 5), M.stepIndex(-1, -1, 5), M.stepIndex(2, 1, 5), M.stepIndex(2, -1, 5), M.stepIndex(4, 1, 5), M.stepIndex(0, -1, 5), M.stepIndex(9, 1, 5), M.stepIndex(0, 1, 0)], [0, 4, 3, 1, 4, 0, 0, -1], 'j/k index stays inside the list');
eq([M.stagger(0), M.stagger(3), M.stagger(50), M.stagger(-4), M.stagger(2, 10, 5)], [0, 102, 408, 0, 20], 'stagger is capped');
ok(M.cleared(3, 0) && !M.cleared(0, 0) && !M.cleared(3, 2) && !M.cleared(null, 0), 'cleared fires only when the queue empties');
const pieces = Array.from({ length: 30 }, (_, i) => M.piece(i, 30));
ok(pieces.every((p) => p.size >= 6 && p.size <= 11 && Math.abs(p.dx) < 260 && p.delay <= 70), 'confetti pieces stay in range');
eq(M.piece(7, 30), M.piece(7, 30), 'confetti is deterministic');
ok(new Set(pieces.map((p) => p.hue)).size === 5, 'five colours');

/* ---- strings: en/de/it have the same keys and placeholders ---- */
const keys = Object.keys(M.STRINGS.en);
for (const l of ['de', 'it']) {
  eq(Object.keys(M.STRINGS[l]).sort(), keys.slice().sort(), l + ' has every key');
  for (const k of keys) { eq((M.STRINGS.en[k].match(/\{\w+\}/g) || []).sort(), (M.STRINGS[l][k].match(/\{\w+\}/g) || []).sort(), l + ' placeholders ' + k); }
}
ok(S.en.mo_next_review_t && S.it.mo_go_archive && S.de.mo_k_list, 'strings merged into PFStrings');
for (const id of ['review', 'sort', 'errors', 'clear']) { for (const sfx of ['', '_t', '_s', '_b']) { ok(('mo_next_' + id + sfx) in S.en, 'next-step key ' + id + sfx); } }
eq(M.steps(3, 3), { total: 3, done: 0, now: 0 }, 'steps: nothing filed yet');
eq(M.steps(3, 1), { total: 3, done: 2, now: 2 }, 'steps: two filed');
eq(M.steps(3, 0), { total: 3, done: 3, now: -1 }, 'steps: all filed has no current segment');
eq(M.steps(2, 9), { total: 2, done: 0, now: 0 }, 'steps: remaining is clamped');
eq(M.steps(-1, 1), { total: 0, done: 0, now: -1 }, 'steps: bad input');
const sheet = M.shortcuts((k) => S.en[k]);
ok(sheet.length === 6 && sheet.every((x) => x.group && x.keys.length && x.label), 'shortcut sheet entries');

/* ---- DOM ---- */
function setup(opts) {
  opts = opts || {};
  const dom = new JSDOM('<div id="pf-root" class="pf-root"><main id="pf-main"></main></div>', { url: 'https://cloud.example.test/apps/paperflow/', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
  w.eval(js('pf-i18n')); w.eval(js('pf-core'));
  const PF = w.PF; PF.lang = 'en';
  PF.icon = (name) => { const s = w.document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico-' + name); return s; };
  PF.reduced = () => !!opts.reduced;
  PF.url = (p) => p;
  const calls = [];
  const state = { view: 'inbox', data: { pending: [], review: [], errors: [] } };
  PF.app = { state, go: (v) => { calls.push(['go', v]); state.view = v; }, runMachine: () => calls.push(['sort']), render: () => {} };
  w.eval(js('pf-motion'));
  return { w, PF, calls, state, main: w.document.getElementById('pf-main') };
}
const frame = () => tick(60);
function sec(w, main) { const s = w.document.createElement('div'); s.className = 'pf-sec-head'; main.appendChild(s); return s; }

(async () => {
  /* next-step card per state */
  let c = setup(); sec(c.w, c.main); await frame();
  let card = c.main.querySelector('.pf-mo-next');
  ok(card && card.classList.contains('s-clear'), 'inbox clear state shows the card');
  ok(card.previousElementSibling.classList.contains('pf-sec-head'), 'card sits right after the heading');
  ok(card.textContent.includes('Everything is filed'), 'clear text');
  card.querySelector('button').click(); eq(c.calls.pop(), ['go', 'archive'], 'clear button opens the archive');

  c = setup(); c.state.data.review = [{ id: 1 }, { id: 2 }, { id: 3 }]; sec(c.w, c.main); await frame();
  card = c.main.querySelector('.pf-mo-next');
  ok(card.classList.contains('s-review') && card.textContent.includes('3 documents need a quick look'), 'review state with count');
  card.querySelector('button').click(); eq(c.calls.pop(), ['go', 'review'], 'review button goes to the review');
  ok(card.querySelector('.pf-btn-primary'), 'primary action is highlighted');

  c = setup(); c.state.data.review = [{ id: 1 }]; sec(c.w, c.main); await frame();
  ok(c.main.querySelector('.pf-mo-next').textContent.includes('One document needs a quick look'), 'singular text');

  c = setup(); c.state.data.pending = [{ id: 1 }, { id: 2 }]; sec(c.w, c.main); await frame();
  card = c.main.querySelector('.pf-mo-next'); ok(card.classList.contains('s-sort'), 'sort state');
  card.querySelector('button').click(); eq(c.calls.pop(), ['sort'], 'sort button runs the machine');

  c = setup(); c.state.data.errors = [{ id: 9 }]; sec(c.w, c.main); await frame();
  ok(c.main.querySelector('.pf-mo-next').classList.contains('s-errors'), 'error state');

  /* the card follows the data and leaves other pages */
  c = setup(); sec(c.w, c.main); await frame();
  c.state.data.review = [{ id: 1 }]; c.main.appendChild(c.w.document.createElement('p')); await frame();
  ok(c.main.querySelector('.pf-mo-next').classList.contains('s-review'), 'card updates when the counts change');
  eq(c.main.querySelectorAll('.pf-mo-next').length, 1, 'never two cards');
  c.state.view = 'archive'; c.main.appendChild(c.w.document.createElement('p')); await frame();
  ok(!c.main.querySelector('.pf-mo-next'), 'no card outside the inbox');

  /* entrances: marked once, shown at once when there is no IntersectionObserver */
  c = setup(); const s1 = sec(c.w, c.main); await frame();
  ok(s1.dataset.mo === '1' && s1.classList.contains('pf-mo-in'), 'a new section is revealed');
  c.main.innerHTML = ''; const k = c.w.document.createElement('div'); k.className = 'pf-kpis'; for (let i = 0; i < 20; i++) { const x = c.w.document.createElement('div'); k.appendChild(x); }
  c.main.appendChild(k); await frame();
  const delays = [...k.children].map((x) => parseInt(x.style.getPropertyValue('--mo-d'), 10));
  ok(delays[0] === 0 && delays[1] === 34 && Math.max(...delays) === M.stagger(99), 'children are staggered and capped');
  const before = k.children[0].className; c.main.appendChild(c.w.document.createElement('span')); await frame();
  ok(k.children[0].className === before, 'nothing is animated twice');

  /* reduced motion: no marks, no waiting */
  c = setup({ reduced: true }); sec(c.w, c.main); await frame();
  ok(!c.main.querySelector('[data-mo]'), 'reduced motion leaves the page alone');
  ok(c.main.querySelector('.pf-mo-next'), 'but the next-step card still shows');
  c.w.document.body.dispatchEvent(new c.w.MouseEvent('pointerdown', { bubbles: true }));
  c.PF.motion.celebrate(null); ok(!c.w.document.querySelector('.pf-mo-confetti'), 'no confetti with reduced motion');

  /* review progress: one segment per document of the sitting, filed ones fill up */
  c = setup(); c.state.view = 'review'; c.state.data.review = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const stack = c.w.document.createElement('div'); stack.className = 'pf-stack'; c.main.appendChild(stack); await frame();
  let steps = c.main.querySelector('.pf-mo-steps');
  ok(steps && steps.nextElementSibling === stack, 'step bar sits right above the stack');
  eq([...steps.querySelectorAll('i')].map((x) => x.className), ['now', '', ''], 'first segment is current');
  ok(steps.textContent.includes('1') && steps.textContent.includes('3'), 'step label shows position and total');
  c.state.data.review = [{ id: 2 }, { id: 3 }]; c.main.appendChild(c.w.document.createElement('p')); await frame();
  steps = c.main.querySelector('.pf-mo-steps');
  eq([...steps.querySelectorAll('i')].map((x) => x.className), ['done', 'now', ''], 'a filed document fills its segment');
  eq(c.main.querySelectorAll('.pf-mo-steps').length, 1, 'one step bar only');
  c.state.data.review = []; c.main.appendChild(c.w.document.createElement('p')); await frame();
  ok(!c.main.querySelector('.pf-mo-steps'), 'no step bar when the queue is empty');
  c.state.data.review = [{ id: 7 }]; c.state.view = 'inbox'; c.main.appendChild(c.w.document.createElement('p')); await frame();
  ok(!c.main.querySelector('.pf-mo-steps'), 'no step bar outside the review');

  /* scroll hairline */
  c = setup(); sec(c.w, c.main); await frame();
  const bar = c.w.document.querySelector('#pf-root > .pf-mo-prog');
  ok(bar && bar.firstChild.tagName === 'I' && bar.getAttribute('aria-hidden') === 'true', 'scroll hairline exists and is hidden from assistive tech');

  /* chords through real key events */
  c = setup(); sec(c.w, c.main); await frame();
  const key = (k, target) => (target || c.w.document.body).dispatchEvent(new c.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  key('g'); ok(c.w.document.querySelector('.pf-mo-chord.on'), 'hint appears after g');
  key('r'); eq(c.calls.pop(), ['go', 'review'], 'g r navigates');
  ok(!c.w.document.querySelector('.pf-mo-chord.on'), 'hint closes after the chord');
  key('a'); ok(!c.calls.length, 'plain a does nothing here (the review owns it)');
  const input = c.w.document.createElement('input'); c.w.document.body.appendChild(input);
  key('g', input); key('r', input); ok(!c.calls.length, 'typing in a field never triggers chords');
  const ev = new c.w.KeyboardEvent('keydown', { key: 'g', bubbles: true, cancelable: true, ctrlKey: true }); c.w.document.body.dispatchEvent(ev); key('r'); ok(!c.calls.length, 'ctrl+g is left alone');
  const modal = c.w.document.createElement('div'); modal.className = 'pf-modal-wrap'; c.w.document.body.appendChild(modal);
  key('g'); key('i'); ok(!c.calls.length, 'no chords while a dialog is open');
  modal.remove();
  const pal = c.w.document.createElement('div'); pal.className = 'pf-pal-root'; pal.hidden = true; c.w.document.body.appendChild(pal);
  key('g'); key('i'); eq(c.calls.pop(), ['go', 'inbox'], 'a closed palette does not block chords');
  pal.hidden = false; key('g'); key('i'); ok(!c.calls.length, 'an open palette does');

  /* j / k through documents */
  c = setup(); c.state.view = 'archive';
  const grid = c.w.document.createElement('div'); grid.className = 'pf-grid'; c.main.appendChild(grid);
  for (let i = 0; i < 3; i++) { const b = c.w.document.createElement('button'); b.className = 'pf-doc'; b.scrollIntoView = () => {}; grid.appendChild(b); }
  await frame();
  key('j'); ok(c.w.document.activeElement === grid.children[0], 'j focuses the first document');
  key('j'); key('j'); key('j'); ok(c.w.document.activeElement === grid.children[2], 'j stops at the last one');
  key('k'); ok(c.w.document.activeElement === grid.children[1], 'k goes back');
  c.state.view = 'review'; key('k'); ok(c.w.document.activeElement === grid.children[1], 'j/k leave the review alone');

  /* confetti */
  c = setup(); const o = c.w.document.createElement('div'); c.main.appendChild(o);
  c.w.document.body.animate = c.w.document.body.animate || (() => {}); c.w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  c.PF.motion.celebrate(o); const layer = c.w.document.querySelector('.pf-mo-confetti');
  ok(layer && layer.children.length === 30 && layer.getAttribute('aria-hidden') === 'true', '30 confetti pieces, hidden from assistive tech');

  /* a queue that empties celebrates */
  c = setup(); c.w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  c.state.view = 'review'; c.state.data.review = [{ id: 1 }]; sec(c.w, c.main); await frame();
  c.state.data.review = []; c.main.appendChild(c.w.document.createElement('p')); await tick(400);
  ok(c.w.document.querySelector('.pf-mo-confetti'), 'clearing the review queue celebrates');

  /* CSS safety: nothing that breaks Firefox rendering, only cheap properties animate */
  const css = fs.readFileSync(path.join(__dirname, '../../css/pf-motion.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const bad of ['backdrop-filter', 'mix-blend-mode', 'clip-path', 'will-change', 'preserve-3d', 'filter:']) { ok(!css.includes(bad), 'css has no ' + bad); }
  ok(/prefers-reduced-motion: reduce/.test(css), 'css honours reduced motion');
  const kf = [...css.matchAll(/@keyframes[^{]+\{([\s\S]*?\})\s*\}/g)].map((m) => m[1]).join(' ');
  ok(!/\b(top|left|width|height|margin|padding)\s*:/.test(kf), 'keyframes only move transform, translate and opacity');
  ok(/\.pf-mo-spot[^}]*background-color/.test(css), 'spotlight has a flat colour fallback');
  const mod = fs.readFileSync(path.join(__dirname, '../../css/pf-modern.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const bad of ['backdrop-filter', 'clip-path', 'will-change', 'preserve-3d']) { ok(!mod.includes(bad), 'modern css has no ' + bad); }
  ok(!/mix-blend-mode:\s*(?!normal)\S/.test(mod), 'modern css only switches blend modes off');
  ok(!/(^|[^-])filter:\s*(?!none)\S/.test(mod), 'modern css only switches filters off');
  ok(/prefers-reduced-motion: reduce/.test(mod), 'modern css honours reduced motion');
  const kf2 = [...mod.matchAll(/@keyframes[^{]+\{([\s\S]*?\})\s*\}/g)].map((m) => m[1]).join(' ');
  ok(!/\b(top|left|width|height|margin|padding|background-position)\s*:/.test(kf2), 'modern keyframes only move transform, translate, rotate and opacity');
  for (const sel of ['.pf-machine::after', '.pf-scan-lens::before', '.pf-belt i', '.pf-ro-row.found', '.pf-cabinet .pf-drawer']) {
    const rm = mod.slice(mod.lastIndexOf('prefers-reduced-motion'));
    ok(rm.includes(sel), 'reduced motion stops ' + sel);
  }
  ok(/\.pf-root \.pf-machine \{[^}]*background-color:/.test(mod), 'machine has a flat colour under its gradient');
  ok(/\.pf-root \.pf-scanner \{[^}]*background-color:/.test(mod), 'scanner has a flat colour under its gradient');
  ok(!/\.pf-scanner \{[^}]*#1b1d33/.test(mod), 'scanner is no longer the dark box');
  const src = js('pf-motion');
  ok(!/innerHTML\s*=/.test(src) || !/innerHTML\s*=\s*[^'"]/.test(src), 'no dynamic innerHTML');

  console.log('OK: ' + checks + ' checks, 0 failed');
})().catch((e) => { console.error('FAILED after ' + checks + ' checks'); console.error(e); process.exit(1); });
