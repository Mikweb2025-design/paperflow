'use strict';
/* node tests/frontend/types.test.js - your own document types and the subcategory: strings, helpers, labels/colours everywhere, the settings card, the field, the filters. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { JSDOM } = require('jsdom');
const tick = () => new Promise((r) => setImmediate(r));
const js = (n) => fs.readFileSync(path.join(__dirname, '../../js/' + n + '.js'), 'utf8');
let checks = 0;
const ok = (c, m) => { checks++; assert(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); }; /* JSON: arrays made inside the jsdom window have another prototype */

function setup(lang) {
  const dom = new JSDOM('<main></main>', { url: 'https://cloud.example.test/apps/paperflow/', runScripts: 'outside-only' }), w = dom.window;
  for (const n of ['pf-i18n', 'pf-core', 'pf-workspace', 'pf-types']) { w.eval(js(n)); }
  const PF = w.PF;
  PF.lang = lang || 'en';
  PF.toast = (m, a, f, kind) => { PF._toasts.push([m, kind || '']); };
  PF._toasts = [];
  PF.icon = (name) => { const s = w.document.createElement('i'); s.className = 'ico-' + name; return s; };
  PF.url = (p) => p;
  return { dom, w, PF };
}

(async () => {
  // ---- pure helpers
  const T = require(path.join(__dirname, '../../js/pf-types.js'));
  eq(T.parseKeywords(' Rent, LANDLord ,rent;;utility bill\nheat').list, ['rent', 'landlord', 'utility bill', 'heat'], 'keywords: lowercase, unique, any separator');
  ok(!T.parseKeywords('a').ok && !T.parseKeywords('x'.repeat(41)).ok && T.parseKeywords('ab').ok, 'keyword length 2..40');
  ok(!T.parseKeywords(Array.from({ length: 21 }, (_, i) => 'kw' + i)).ok && T.parseKeywords(Array.from({ length: 20 }, (_, i) => 'kw' + i)).ok, 'at most 20 keywords');
  ok(T.cleanLabel('  <b>Home</b>\n <script>x</script> office ') === 'Home x office', 'a name never keeps tags: ' + T.cleanLabel('  <b>Home</b>\n <script>x</script> office '));
  ok(!/[<>]/.test(T.cleanLabel('a < b > c')), 'no angle brackets');
  eq([T.validSub('Person o evento'), T.validSub('a/b'), T.validSub('a\\b'), T.validSub('<i>'), T.validSub('x'.repeat(61)), T.validSub('x'.repeat(60)), T.validSub(''), T.validSub('...'), T.validSub('line\nbreak')], [true, false, false, false, false, true, true, false, false], 'subcategory rules');
  eq(T.cleanSub('a/b\\c<d>e'), { value: 'abcde', trimmed: true }, 'forbidden characters are dropped while typing');
  ok(T.subValue('  Anno   2026 ') === 'Anno 2026' && T.subValue('x'.repeat(80)).length === 60, 'value sent');
  const map = { insurance: ['Haftpflicht', 'Kasko', 'Rechtsschutz', 'Hausrat'] };
  eq(T.suggest(map, 'insurance', ''), map.insurance, 'all suggestions for the type');
  eq(T.suggest(map, 'insurance', 'ha'), ['Haftpflicht', 'Hausrat'], 'what starts with the text first');
  eq(T.suggest(map, 'insurance', 'chutz'), ['Rechtsschutz'], 'then what contains it');
  eq(T.suggest(map, 'bank', ''), [], 'another type has none');
  eq(T.suggest({ letter: Array.from({ length: 80 }, (_, i) => 'S' + i) }, 'letter', '').length, 50, 'at most 50');
  eq(T.suggest(null, 'x', ''), [], 'no map');
  var all = T.suggestAll({ insurance: ['Haftpflicht', 'Hausrat'], bank: ['Giro', 'haftpflicht', 'Tagesgeld'] }, 'insurance');
  eq(all, ['Haftpflicht', 'Hausrat', 'Giro', 'Tagesgeld'], 'own type first, then the others, no duplicates ignoring case');
  eq(T.suggestAll({ bank: ['Giro'] }, 'letter'), ['Giro'], 'a type without history gets the global list');
  eq(T.suggestAll(null, 'x'), [], 'no map, no list');
  eq(T.suggestAll({ a: Array.from({ length: 40 }, (_, i) => 'A' + i), b: Array.from({ length: 40 }, (_, i) => 'B' + i) }, 'a').length, 50, 'at most 50');
  ok(T.matches('Nebenkostenabrechnung Wohnung', ['nebenkosten']).length === 1 && T.matches('Zählernebenkosten', ['nebenkosten']).length === 0, 'start of a word');
  ok(T.PALETTE.length === 8 && T.PALETTE.every((c, i) => /^#[0-9a-f]{6}$/.test(c) && T.colorName(c) === 'ty_col_' + i), 'palette of 8 with a name each');
  // contrast of the palette: at least 4.5:1 on white, 3:1 on a dark background
  const lum = (h) => { const f = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); const [r, g, b] = [1, 3, 5].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const c of T.PALETTE) { ok(cr(c, '#ffffff') >= 4.5, c + ' on white'); ok(cr(c, '#1c1c28') >= 3, c + ' on dark'); }
  const S = require(path.join(__dirname, '../../js/pf-i18n.js'));
  for (const l of ['en', 'de', 'it']) { for (const k of Object.keys(T.STRINGS.en)) { ok(T.STRINGS[l][k] && S[l][k] === T.STRINGS[l][k], l + ' has ' + k); } }
  eq(Object.keys(T.STRINGS.de).sort(), Object.keys(T.STRINGS.en).sort(), 'same keys in de');
  eq(Object.keys(T.STRINGS.it).sort(), Object.keys(T.STRINGS.en).sort(), 'same keys in it');

  // ---- optional folder name of an own type: same values as tests/Domain/CustomTypesTest.php (testFolderNameInPatterns)
  eq([T.cleanFolder(''), T.cleanFolder('   '), T.cleanFolder(null), T.cleanFolder(' <b>Anleitungen</b>\n neu ')], [{ value: '', ok: true }, { value: '', ok: true }, { value: '', ok: true }, { value: 'Anleitungen neu', ok: true }], 'folder name: empty is fine, cleaned like the name');
  eq(['x'.repeat(41), 'a/b', 'a\\b', '..', '.', '...', '../..', '../../etc'].map((v) => T.cleanFolder(v).ok), [false, false, false, false, false, false, false, false], 'folder name: too long, slashes, traversal, only dots are refused');
  ok(T.cleanFolder('é'.repeat(40)).ok && T.MAX_FOLDER === 40, 'folder name: 40 characters');
  const fx = setup('de'), FP = fx.PF;
  FP.setCustomTypes([{ key: 'c1', label: 'Anleitung', color: '#2563eb', keywords: [] }, { key: 'c2', label: 'Anleitung', color: '#2563eb', keywords: [], folder: 'Anleitungen' }, { key: 'c3', label: 'X', folder: '../../etc', color: '#2563eb' }, { key: 'c4', label: 'Y', folder: '   ', color: '#2563eb' }]);
  const dd = { date: '2026-03-04', correspondent: 'Youtube' };
  ok(FP.custom.c1.folder === undefined && FP.custom.c2.folder === 'Anleitungen' && FP.custom.c4.folder === undefined, 'folder kept only when set (old types without the field work)');
  ok(FP.pattern('Archiv/{year}/{type}', { ...dd, type: 'c1' }, true) === 'Archiv/2026/Anleitung', 'no folder name: the name (as before)');
  ok(FP.pattern('Archiv/{year}/{type}', { ...dd, type: 'c2' }, true) === 'Archiv/2026/Anleitungen', 'folder name in the folder pattern');
  ok(FP.pattern('{date} {correspondent} {type}', { ...dd, type: 'c2' }, false) === '2026-03-04 Youtube Anleitung.pdf', 'file names keep the singular name');
  ok(FP.pattern('Paperflow/Archive/{year}/{type}', { ...dd, type: 'c2' }, true) === 'Paperflow/Archive/2026/Anleitungen', 'default folder pattern');
  ok(FP.pattern('Archiv/{year}/{type}', { ...dd, type: 'c3' }, true) === 'Archiv/2026/etc', 'a folder name can never climb out');
  ok(FP.pattern('Archiv/{year}/{type}', { ...dd, type: 'invoice' }, true) === 'Archiv/2026/Rechnung', 'built-in types: the name the server files under (issue #36)');
  ok(FP.typeFolder('c2') === 'Anleitungen' && FP.typeFolder('c1') === 'Anleitung' && FP.typeFolder('tax') === 'Steuer', 'FP.typeFolder');
  fx.dom.window.close();

  // ---- labels and colours in the whole app
  let x = setup('de');
  let PF = x.PF;
  eq(PF.allTypes(), PF.TYPES, 'no own types: the built-in ones');
  PF.setCustomTypes([{ key: 'c1', label: 'Abitazione <b>X</b>', color: '#0f766e', keywords: ['affitto'], spending: true }, { key: 'c2', label: 'Auto', color: 'red' }, { key: '__proto__', label: 'x' }, { key: 'invoice', label: 'x' }, { key: 'c1', label: 'dup' }, { key: 'c3' }, 'junk']);
  eq(PF.customList.map((c) => c.key), ['c1', 'c2'], 'only well formed keys, no duplicates');
  eq(PF.allTypes(), PF.TYPES.concat(['c1', 'c2']), 'own types after the built-in ones');
  ok(PF.typeLabel('c1') === 'Abitazione <b>X</b>' && PF.typeLabel('c1', true) === 'Abitazione <b>X</b>', 'label as given (plural = same name)');
  ok(PF.typeColor('c1') === '#0f766e' && PF.typeColor('c2') === '#2563eb', 'colour of an own type, bad colours fall back');
  ok(PF.typeLabel('invoice') === 'Rechnung' && PF.typeLabel('c9') === PF.typeLabel('other') && PF.typeColor('c9') === PF.COLORS.other, 'unknown key behaves like other');
  ok(PF.typeLabel('__proto__') === PF.typeLabel('other') && PF.typeLabel('constructor') === PF.typeLabel('other') && !PF.isType('toString'), 'no prototype tricks');
  ok(PF.isType('c2') && PF.isType('tax') && !PF.isType('c3'), 'isType');
  PF.setCustomTypes([{ key: 'c1', label: 'Abitazione', color: '#0f766e', keywords: [], spending: false }, { key: 'c7', label: '../../etc', color: '#0f766e', keywords: [], spending: false }]);
  ok(PF.pattern('{date} {type}', { type: 'c1', date: '2026-03-04' }, false) === '2026-03-04 Abitazione.pdf', 'the preview of the file name uses the own name');
  ok(PF.pattern('{year}/{type}', { type: 'c1', date: '2026-03-04' }, true) === '2026/Abitazione', 'and the folder preview');
  ok(PF.pattern('{year}/{type}', { type: 'c7', date: '2026-03-04' }, true).split('/').indexOf('..') < 0, 'a name can never climb out of the folder');
  PF.setCustomTypes([{ key: 'c1', label: 'Abitazione <b>X</b>', color: '#0f766e', keywords: ['affitto'], spending: true }, { key: 'c2', label: 'Auto', color: 'red' }]);
  const art = PF.docArt('c2'); ok(art && art.getAttribute('class').indexOf('pf-art-other') >= 0, 'generic art for an own type');
  PF.setCustomTypes(null); eq(PF.allTypes(), PF.TYPES, 'cleared'); ok(PF.typeLabel('c1') === PF.typeLabel('other'), 'a deleted type is shown as other');

  // ---- subcategory chip: text only
  PF.setCustomTypes([{ key: 'c1', label: 'Casa', color: '#2563eb', keywords: [], spending: false }]);
  const chip = PF.subChip({ subcategory: '<img src=x onerror=alert(1)>Haus' });
  ok(chip.querySelectorAll('img').length === 0 && chip.textContent.indexOf('<img') >= 0, 'markup stays text');
  ok(PF.subChip({ subcategory: null }) === null && PF.subChip({}) === null, 'no chip without a subcategory');
  ok(/Unterkategorie|Subcategory/.test(chip.querySelector('.pf-sr').textContent), 'the chip has a text name for screen readers');
  x.dom.window.close();

  // ---- the field with suggestions
  x = setup('en'); PF = x.PF;
  const got = [];
  const f = PF.subField({ value: 'Kasko', type: 'insurance', source: () => map, onChange: (v) => got.push(v) });
  x.w.document.querySelector('main').appendChild(f.el);
  const input = f.el.querySelector('input'), opts = () => [...f.el.querySelectorAll('datalist option')].map((o) => o.value);
  ok(input.value === 'Kasko' && input.maxLength === 60 && input.getAttribute('list') === f.el.querySelector('datalist').id, 'field with value, limit and list');
  eq(opts(), map.insurance, 'suggestions of the type');
  f.setType('bank'); eq(opts(), T.suggestAll(map, 'bank'), 'another type: its own values first, then the ones used for other types');
  const chips = () => [...f.el.querySelectorAll('.pf-sub-pick')].map((b) => b.textContent);
  ok(chips().length > 0 && chips().length <= 6 && !f.el.querySelector('.pf-sub-recent').hidden, 'used-before chips are shown (at most 6)');
  f.el.querySelector('.pf-sub-pick').click();
  ok(got[got.length - 1] === input.value, 'a chip fills the field and reports the value');
  f.setType('insurance');
  input.value = 'Haus/rat\\ <x>'; input.dispatchEvent(new x.w.Event('input'));
  ok(input.value === 'Hausrat x' && got[got.length - 1] === 'Hausrat x', 'forbidden characters are removed: ' + input.value);
  ok(f.el.querySelector('small').textContent.indexOf('/') >= 0, 'the user is told why');
  input.value = '  '; input.dispatchEvent(new x.w.Event('input')); ok(got[got.length - 1] === '', 'empty clears');
  x.dom.window.close();

  // ---- the settings card
  for (const lang of ['en', 'de', 'it']) {
    x = setup(lang); PF = x.PF;
    const calls = [];
    let list = [{ key: 'c1', label: '<b>Abitazione</b>', color: '#0f766e', keywords: ['affitto', 'locatore'], spending: true }];
    PF.setCustomTypes(list);
    PF.ws.confirm = (title, text) => { calls.push(['confirm', title, text]); return Promise.resolve(true); };
    PF.api = async (method, url, body) => {
      calls.push([method, url, body]);
      if (method === 'POST' && url === '/api/types') {
        const key = body.key || 'c' + (list.length + 5);
        const e = { key, label: body.label, color: body.color, keywords: body.keywords, spending: body.spending, baseType: body.baseType };
        list = body.key ? list.map((y) => (y.key === body.key ? e : y)) : list.concat([e]);
        return { type: e, types: list };
      }
      if (method === 'GET' && /\/usage$/.test(url)) { return { key: 'c1', docs: 7, rules: 2 }; }
      if (method === 'DELETE') { list = list.filter((y) => '/api/types/' + y.key !== url); return { deleted: 'c1', docs: 7, rulesRemoved: 1, rulesChanged: 1, types: list }; }
      throw new Error(url);
    };
    const changed = [];
    const card = PF.typesCard({ onChange: (l) => changed.push(l), onDeleted: (r) => changed.push(['deleted', r.docs]) });
    x.w.document.querySelector('main').appendChild(card);
    ok(card.querySelectorAll('.pf-ty-built li').length === 11, lang + ': the 11 built-in types are listed');
    ok(card.querySelectorAll('.pf-ty-built button, .pf-ty-built input').length === 0, 'built-in types cannot be changed or deleted');
    const row = card.querySelector('.pf-ty-row');
    ok(row.querySelector('.pf-type-chip').textContent === '<b>Abitazione</b>' && row.querySelectorAll('b').length === 0, 'the name is text, not markup');
    ok(row.querySelectorAll('button').length === 2 && row.querySelector('button').getAttribute('aria-label').indexOf('Abitazione') >= 0, 'edit and delete have a text name');
    ok(row.textContent.indexOf(PF.t('ty_spending_on')) >= 0, 'counts-as-spending is written, not only coloured');
    // add
    [...card.querySelectorAll('button')].find((b) => b.textContent === PF.t('ty_add')).click();
    const form = card.querySelector('form');
    ok(form && form.querySelectorAll('[role=radio]').length === 8 && form.querySelectorAll('[role=radio][aria-checked=true]').length === 1, 'eight colours, one selected');
    ok([...form.querySelectorAll('[role=radio]')].every((b) => b.getAttribute('aria-label') && b.title), 'every colour has a name');
    const [name, folderIn, kw] = form.querySelectorAll('input[type=text]');
    ok(folderIn.maxLength === 40 && folderIn.getAttribute('aria-label') === PF.t('ty_folder') && /\{type\}/.test(form.textContent) && form.textContent.indexOf(PF.t('ty_folder_help', { n: 40 })) >= 0, lang + ': the folder name field is there with its help');
    ok(name.maxLength === 40, 'name limit in the field');
    // empty name: no request
    form.dispatchEvent(new x.w.Event('submit', { cancelable: true })); await tick();
    ok(!calls.some((c) => c[0] === 'POST'), 'an empty name is not sent'); ok(PF._toasts.pop()[1] === 'err', 'and says so');
    name.value = 'Persone  e famiglia'; name.dispatchEvent(new x.w.Event('input'));
    kw.value = 'Geburtsurkunde, passaporto'; form.querySelectorAll('[role=radio]')[3].click();
    ok(form.querySelector('.pf-ty-prev').textContent === 'Persone e famiglia', 'live preview');
    form.querySelector('select').value = 'invoice';
    form.querySelector('select').dispatchEvent(new x.w.Event('change'));
    ok(form.querySelector('input[type=checkbox]').checked, 'suggest spending for a new invoice type');
    ok(/Persone e famiglia\/$/.test(form.querySelector('.pf-ty-fprev').textContent), lang + ': folder preview shows the name when no folder name is set: ' + form.querySelector('.pf-ty-fprev').textContent);
    folderIn.value = 'Persone'; folderIn.dispatchEvent(new x.w.Event('input'));
    ok(/\d{4}\/Persone\/$/.test(form.querySelector('.pf-ty-fprev').textContent), lang + ': folder preview follows the folder name: ' + form.querySelector('.pf-ty-fprev').textContent);
    ok(!x.w.PF.custom.cpreview, 'preview leaves no trace');
    folderIn.value = 'a/b'; folderIn.dispatchEvent(new x.w.Event('input'));
    ok(form.querySelector('.pf-ty-fprev').classList.contains('pf-ty-bad'), 'bad folder name is flagged');
    form.dispatchEvent(new x.w.Event('submit', { cancelable: true })); await tick();
    ok(!calls.some((c) => c[0] === 'POST') && PF._toasts.pop()[0] === PF.t('ty_err_folder', { n: 40 }), 'a folder name with a slash is not sent');
    folderIn.value = 'Persone'; folderIn.dispatchEvent(new x.w.Event('input'));
    form.dispatchEvent(new x.w.Event('submit', { cancelable: true })); await tick(); await tick();
    const post = calls.filter((c) => c[0] === 'POST')[0];
    eq(post[2], { label: 'Persone e famiglia', color: T.PALETTE[3], keywords: ['geburtsurkunde', 'passaporto'], spending: true, folder: 'Persone', baseType: 'invoice' }, 'request body');
    ok(card.querySelectorAll('.pf-ty-row').length === 2 && !card.querySelector('form'), 'the new type is listed, the form is closed');
    ok(PF.allTypes().length === 13 && PF.typeLabel('c6') === 'Persone e famiglia', 'the app knows it at once');
    ok(changed.length === 1 && changed[0].length === 2, 'the owner of the card is told');
    // edit keeps the key
    card.querySelectorAll('.pf-ty-row')[0].querySelector('button').click();
    const f2 = card.querySelector('form'); ok(f2.querySelector('input[type=text]').value === '<b>Abitazione</b>' || f2.querySelector('input[type=text]').value.length > 0, 'edit form is filled');
    f2.querySelector('input[type=text]').value = 'Casa'; f2.dispatchEvent(new x.w.Event('submit', { cancelable: true })); await tick(); await tick();
    ok(calls.filter((c) => c[0] === 'POST')[1][2].key === 'c1', 'the edit carries the key');
    // server says no
    PF.api = async () => { const e = new Error('invalid'); e.data = { error: 'invalid', fields: ['label_taken'] }; throw e; };
    card.querySelectorAll('.pf-ty-row')[1].querySelector('button').click();
    card.querySelector('form').dispatchEvent(new x.w.Event('submit', { cancelable: true })); await tick(); await tick();
    ok(PF._toasts.pop()[0] === PF.t('ty_err_taken') && card.querySelector('form'), 'the reason is shown and the form stays open');
    card.querySelector('form').dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); ok(!card.querySelector('form'), 'Escape closes the form');
    // delete: confirmation with the numbers
    PF.api = async (method, url, body) => {
      calls.push([method, url, body]);
      if (/\/usage$/.test(url)) { return { key: 'c1', docs: 7, rules: 2 }; }
      list = list.filter((y) => '/api/types/' + y.key !== url); return { deleted: 'c1', docs: 7, rulesRemoved: 1, rulesChanged: 1, types: list };
    };
    card.querySelectorAll('.pf-ty-row')[0].querySelectorAll('button')[1].click(); await tick(); await tick(); await tick();
    const conf = calls.filter((c) => c[0] === 'confirm')[0];
    ok(conf && conf[2].indexOf('7') >= 0 && conf[2].indexOf('2') >= 0, 'the confirmation names the number of documents and rules: ' + (conf && conf[2]));
    ok(calls.some((c) => c[0] === 'DELETE' && c[1] === '/api/types/c1') && card.querySelectorAll('.pf-ty-row').length === 1, 'deleted after the confirmation');
    ok(changed.some((c) => c[0] === 'deleted' && c[1] === 7), 'the page is told to reload documents');
    // limit
    list = Array.from({ length: 20 }, (_, i) => ({ key: 'c' + (i + 1), label: 'T' + i, color: T.PALETTE[0], keywords: [], spending: false }));
    PF.setCustomTypes(list);
    const full = PF.typesCard({}); x.w.document.querySelector('main').appendChild(full);
    ok([...full.querySelectorAll('button')].find((b) => b.textContent === PF.t('ty_add')).disabled, 'no more than 20 types');
    x.dom.window.close();
  }

  // ---- archive filter and saved views know the subcategory
  x = setup('en'); PF = x.PF; const WS = PF.ws;
  const docs = [{ id: 1, type: 'insurance', subcategory: 'Kasko' }, { id: 2, type: 'insurance', subcategory: 'haftpflicht' }, { id: 3, type: 'bank' }];
  ok(docs.filter((d) => WS.match(d, { subcategory: 'KASKO' }, null)).map((d) => d.id).join() === '1', 'filter by subcategory, case-insensitive');
  ok(docs.filter((d) => WS.match(d, { type: 'insurance', subcategory: 'Haftpflicht' }, null)).map((d) => d.id).join() === '2', 'together with the type');
  eq(WS.pickFilters({ subcategory: 'Kasko', type: 'c2' }), { types: ['c2'], subcategories: ['Kasko'] }, 'saved view keeps it');
  eq(WS.toState({ subcategories: ['Kasko'], types: ['c2'] }), { type: 'c2', subcategory: 'Kasko' }, 'and restores it');
  ok(WS.hasFilters({ subcategory: 'x' }) && WS.describe({ subcategories: ['Kasko'] }).join() === 'Kasko', 'counts as a filter and is described');
  x.dom.window.close();
  console.log('types.test.js: ' + checks + ' checks ok');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
