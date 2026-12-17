/* Paperflow - tests for the built-in guide (js/pf-guide.js). Run: node tests/frontend/guide.test.js */
'use strict';
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..', '..');
/* load every module that owns strings, like the app does, so the guide can refer to them */
const S = require(path.join(root, 'js/pf-i18n.js'));
fs.readdirSync(path.join(root, 'js')).filter(f => /^pf-.*\.js$/.test(f) && f !== 'pf-app.js').forEach(f => { try { require(path.join(root, 'js', f)); } catch (e) { /* browser-only modules */ } });
const NAV = require(path.join(root, 'js/pf-nav.js'));
const G = require(path.join(root, 'js/pf-guide.js'));
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' -> ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));

/* every key the guide uses exists in every language, and is not empty */
['en', 'de', 'it'].forEach(l => {
  G.keys().forEach(k => ok(typeof S[l][k] === 'string' && S[l][k].trim() !== '', 'string exists: ' + l + '.' + k));
});
/* the guide's own strings: same keys and placeholders in all languages */
const own = Object.keys(G.STRINGS.en);
['de', 'it'].forEach(l => {
  eq(Object.keys(G.STRINGS[l]).sort(), own.slice().sort(), 'same own keys in ' + l);
  const ph = s => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(',');
  own.forEach(k => ok(ph(G.STRINGS[l][k]) === ph(G.STRINGS.en[k]), 'same placeholders: ' + l + '.' + k));
});

/* entries: unique ids, a title, a known place */
const ids = [];
G.SECTIONS.forEach(s => s.items.forEach(i => { ids.push(i.id); ok(i.t, 'title key: ' + i.id); }));
ok(new Set(ids).size === ids.length, 'entry ids are unique');
G.SECTIONS.forEach(s => s.items.forEach(i => { if (/^#/.test(i.where)) { const r = NAV.resolveHash(i.where); ok(!r.redirect || i.where === '#cases', 'place resolves without redirect: ' + i.id + ' ' + i.where); } }));

/* every page of Insights and every settings page is in the guide (a new page must be documented) */
const inGuide = new Set(ids);
NAV.INSIGHTS.filter(s => s !== 'overview' && s !== 'subscriptions' ? true : true).filter(s => s !== 'overview').forEach(s => ok(inGuide.has('in_' + s), 'Insights page documented: ' + s));
['rules', 'scanning', 'mailin'].forEach(s => ok(G.SECTIONS.some(sec => sec.items.some(i => i.where === '#settings/' + s)), 'Settings page documented: ' + s));
ok(NAV.SETTINGS.indexOf('guide') >= 0, 'the guide is a Settings page');

/* every setting that has a switch or a field in General is documented */
['set_inbox', 'set_watch', 'set_instant', 'set_name', 'set_folder', 'set_autofile', 'set_autopilot', 'set_threshold', 'set_typetag', 'set_notify_review', 'set_notify_year', 'set_days', 'set_calendar', 'sc_capture_default', 'sc_auto', 'sc_mode', 'ocr_choice_title']
  .forEach(k => ok(G.SECTIONS.some(sec => sec.items.some(i => i.t === k)), 'setting documented: ' + k));

/* resolve + filter */
const tr = k => S.en[k];
const all = G.resolve(tr);
ok(all.length === G.SECTIONS.length, 'sections resolved');
ok(G.count(all) === ids.length, 'count');
eq(G.filter(all, '').length, all.length, 'empty search keeps all');
eq(G.filter(all, '   ').length, all.length, 'blank search keeps all');
const hit = G.filter(all, 'autopilot');
ok(hit.length >= 1 && G.count(hit) >= 2, 'autopilot is found in functions and settings');
ok(G.filter(all, 'AUTOPILOT').length === hit.length, 'case does not matter');
eq(G.filter(all, 'zzzznotthere'), [], 'no match -> empty');
ok(G.count(G.filter(all, 'reset')) >= 1 && G.count(G.filter(all, 'factory reset')) >= 1, 'reset and factory reset are found');
ok(G.count(G.filter(all, 'settings reset')) <= G.count(G.filter(all, 'reset')), 'more words narrow the result');
const placed = G.filter(all, '#insights/binder'); ok(G.count(placed) === 2 && placed.every(s => s.items.every(i => i.where === '#insights/binder')), 'a place can be searched (page and function)');
const de = G.resolve(k => S.de[k]); ok(G.count(G.filter(de, 'Steuer')) >= 1, 'German search works');
const it = G.resolve(k => S.it[k]); ok(G.count(G.filter(it, 'scadenz')) >= 1, 'Italian search works');

console.log((bad ? 'FAILED' : 'OK') + ': ' + n + ' checks, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
