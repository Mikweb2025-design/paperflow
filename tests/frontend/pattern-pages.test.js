'use strict';
/* Issues #5, #7, #9: placeholder buttons in the settings, {subject} {status} {subcategory}, page count on cards.
   The JS pattern must give the same result as lib/Domain/Pattern.php (tests/Domain/SubjectPatternTest.php). */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..', '..');
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

function load(lang) {
  const dom = new JSDOM('<main></main>', { url: 'https://cloud.example.test/apps/paperflow/', runScripts: 'outside-only' });
  for (const n of ['pf-i18n', 'pf-core']) { dom.window.eval(fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')); }
  dom.window.PF.lang = lang;
  return dom;
}

// --- same examples as SubjectPatternTest.php
{
  const D = { date: '2026-03-14', correspondent: 'Stadtwerke', type: 'invoice', title: 'Rechnung Strom', subject: 'Jahresabrechnung', original: '2017_Jahresertraegnisaufstellung.pdf', paid: true, subcategory: 'Strom' };
  const cases = [
    ['de', '{original}', D, '2017_Jahresertraegnisaufstellung.pdf'],
    ['de', '{date} {original}', { ...D, title: '' }, '2026-03-14 2017_Jahresertraegnisaufstellung.pdf'],
    ['de', '{date}_{correspondent}_{subject}_{status}', D, '2026-03-14_Stadtwerke_Jahresabrechnung_erledigt.pdf'],
    ['en', '{date}_{correspondent}_{subject}_{status}', D, '2026-03-14_Stadtwerke_Jahresabrechnung_done.pdf'],
    ['it', '{date}_{correspondent}_{subject}_{status}', D, '2026-03-14_Stadtwerke_Jahresabrechnung_fatto.pdf'],
    ['de', '{date}_{correspondent}_{subject}_{status}', { ...D, paid: false, subcategory: null, subject: '' }, '2026-03-14_Stadtwerke_Rechnung Strom.pdf'],
    ['de', '{date}_{correspondent}_{subject}_{status}_{subcategory}', { date: '2026-03-14', correspondent: 'ACME', type: 'letter' }, '2026-03-14_ACME.pdf'],
  ];
  for (const [lang, pat, doc, want] of cases) {
    const PF = load(lang).window.PF;
    assert.equal(PF.pattern(pat, { ...doc, name: 'x.pdf' }, false), want, lang + ' ' + pat);
  }
  const PF = load('en').window.PF;
  assert.equal(PF.pattern('Archive/{subcategory}/{year}', D, true), 'Archive/Strom/2026');
  assert.equal(PF.pattern('Archive/{subcategory}/{year}', { date: '2026-03-14' }, true), 'Archive/2026');
  assert.equal(PF.pattern('{subject}', { subject: 'abcdefghij'.repeat(20) }, false), 'abcdefghij'.repeat(6) + '.pdf', 'subject cut at 60 characters');
}

// --- placeholder list and notes
{
  const PF = load('en').window.PF, S = require(path.join(root, 'js/pf-i18n.js'));
  for (const p of ['subject', 'status', 'subcategory', 'original', 'title']) { assert(PF.PLACEHOLDERS.includes(p), p); }
  const php = fs.readFileSync(path.join(root, 'lib/Domain/Pattern.php'), 'utf8').match(/PLACEHOLDERS = \[([^\]]*)\]/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual([...PF.PLACEHOLDERS], php, 'the JS list equals Pattern::PLACEHOLDERS');
  for (const l of ['en', 'de', 'it']) { for (const p of PF.PLACEHOLDERS) { assert(S[l]['ph_' + p], 'description of {' + p + '} in ' + l); } }
  assert.deepEqual([...PF.patternUnknown('{date}_{thema} {title} {thema} {x}')], ['thema', 'x']);
  assert.deepEqual([...PF.patternUnknown('{date}_{subject}')], []);
  assert.deepEqual([...PF.patternEmpty('{date} {title} {subject} {status}', { date: '2026-03-14', title: '' })], ['title', 'subject', 'status']);
  assert.deepEqual([...PF.patternEmpty('{nope} {date}', { date: '2026-03-14' })], [], 'unknown ones are reported separately');
}

// --- page count (issue #7)
{
  for (const l of ['en', 'de', 'it']) {
    const dom = load(l), PF = dom.window.PF;
    assert.equal(PF.pageCount({ pages: 3 }), 3);
    for (const none of [{}, { pages: 0 }, { pages: 1 }, { pages: null }, { pages: '' }, null]) { assert.equal(PF.pageBadge(none), null); assert.equal(PF.pageOf(none), null); assert.equal(PF.pagesLabel(none), ''); }
    const b = PF.pageBadge({ pages: 3 });
    assert(b.textContent.includes('3') && b.getAttribute('title') === PF.pagesLabel({ pages: 3 }) && b.className.includes('pf-doc-pages'), 'badge ' + l);
    assert.equal(PF.pageOf({ pages: 3 }).textContent, { en: 'Page 1 of 3', de: 'Seite 1 von 3', it: 'Pagina 1 di 3' }[l]);
    assert.equal(PF.pagesLabel({ pages: 12 }), { en: '12 pages', de: '12 Seiten', it: '12 pagine' }[l]);
  }
  const css = fs.readFileSync(path.join(root, 'css/paperflow.css'), 'utf8');
  assert(/\.pf-doc-pages\s*\{[^}]*right:\s*6px;[^}]*top:/.test(css) && !/\.pf-doc-pages\s*\{[^}]*bottom:/.test(css), 'the badge sits top right, the type icon stays bottom right');
}

// --- the real settings page in the harness: chips insert at the cursor, notes, the card of a multi-page document
(async () => {
  let html = fs.readFileSync(path.join(root, 'tests/frontend/harness-app.html'), 'utf8');
  const recent = "[{ id: 31, name: 'a.pdf', original: 'a.pdf', status: 'filed', type: 'invoice', correspondent: 'Stadtwerke', date: '2026-11-03', amount: 8635, currency: 'EUR', pages: 3, tags: [], fields: {}, mime: 'application/pdf' }, { id: 32, name: 'b.pdf', original: 'b.pdf', status: 'filed', type: 'letter', correspondent: 'Alt GmbH', date: '2026-11-04', pages: 0, tags: [], fields: {}, mime: 'application/pdf' }]";
  html = html.replace('recent: []', 'recent: ' + recent).replace("onboarded: '1' }", "onboarded: '1', namePattern: '{date} {correspondent}', folderPattern: 'Archive/{year}' }");
  // the shared harness does not load the module registry the app boots with
  html = html.replace('<script src="../../js/pf-app.js"></script>', '<script src="../../js/pf-modules.js"></script>\n<script src="../../js/pf-app.js"></script>');
  const tmp = path.join(root, 'tests/frontend/.harness-pattern-pages.html');
  fs.writeFileSync(tmp, html);
  let dom;
  try {
    dom = await JSDOM.fromFile(tmp, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, url: 'file://' + root + '/tests/frontend/harness-app.html?lang=de#settings' });
    await tick(1500);
    const doc = dom.window.document;
    const field = doc.getElementById('pf-pat-namePattern');
    assert(field, 'settings page rendered');
    const chip = (p, scope) => (scope || doc).querySelector('.pf-ph-chip[data-ph="' + p + '"]');
    assert.equal(doc.querySelectorAll('#pf-pat-namePattern ~ .pf-ph .pf-ph-chip').length, dom.window.PF.PLACEHOLDERS.length, 'one button per placeholder under the name pattern');
    assert.equal(doc.querySelectorAll('.pf-ph').length, 2, 'name and folder pattern both have them');
    const c = chip('original');
    assert.equal(c.tagName, 'BUTTON'); assert(c.getAttribute('aria-label').includes('{original}') && c.getAttribute('title').length > 5, 'aria-label and tooltip');
    field.value = '{date} {correspondent}'; field.dispatchEvent(new dom.window.Event('input'));
    field.focus(); field.setSelectionRange(6, 6);
    c.click();
    assert.equal(field.value, '{date}{original} {correspondent}', 'inserted at the cursor: ' + field.value);
    assert.equal(field.selectionStart, 6 + '{original}'.length);
    const prev = doc.querySelector('.pf-dest').textContent;
    assert(prev.includes('IMG_20261103_scan'), 'the example shows the uploaded name: ' + prev);
    const note = field.parentElement.querySelector('.pf-ph-note');
    field.value = '{date}_{thema}_{status}'; field.dispatchEvent(new dom.window.Event('input'));
    assert(/\{thema\}/.test(note.textContent) && note.classList.contains('warn'), 'unknown placeholder noted: ' + note.textContent);
    field.value = '{date}'; field.dispatchEvent(new dom.window.Event('input'));
    assert.equal(note.textContent, '', 'no note when everything is fine');
    // keyboard: a button activates with Enter/Space natively; it must be focusable
    assert(chip('subject').tabIndex >= 0);
    // list card: badge only for more than one page
    dom.window.location.hash = '#inbox'; await tick(1200);
    const cards = [...doc.querySelectorAll('.pf-recent .pf-doc')];
    assert.equal(cards.length, 2, 'two recent cards');
    assert(cards[0].querySelector('.pf-doc-pages') && cards[0].getAttribute('aria-label').includes('3 Seiten') && cards[0].title === '3 Seiten', 'multi-page card');
    assert.equal(cards[1].querySelector('.pf-doc-pages'), null, 'no badge without a page count');
    console.log('OK: pattern/page tests');
  } finally { if (dom) { dom.window.close(); } fs.rmSync(tmp, { force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
