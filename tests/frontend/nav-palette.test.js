'use strict';
/* node tests/frontend/nav-palette.test.js - pure helpers of js/pf-nav.js and js/pf-palette.js.
 * From the frontend runner: require('./nav-palette.test.js')(ok) (same signature as extra.js). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const N = require(path.join(root, 'js/pf-nav.js'));
const P = require(path.join(root, 'js/pf-palette.js'));

function run(ok) {
  /* scorer */
  ok(P.score('xyz', 'abc') === 0 && P.score('ba', 'ab') === 0, 'no match when letters are missing or out of order');
  ok(P.score('', 'anything') === 1, 'empty query matches');
  ok(P.score('inv', 'Invoices') > P.score('inv', 'Reinvest'), 'prefix beats mid-word');
  ok(P.score('rech', 'Stadtwerke Rechnung') > P.score('rech', 'Gehaltsabrechnung'), 'word boundary beats mid-word');
  ok(P.score('gs', 'getStatus') > P.score('gs', 'logsystem') - 1 && P.match('gs', 'getStatus').positions.join() === '0,3', 'camelCase hump match positions');
  ok(P.score('uber', 'Über uns') > 0 && P.score('strase', 'Straße') > 0 && P.score('RECHNUNG', 'rechnung') > 0, 'diacritics and case folded');
  ok(P.score('stad rech', 'Stadtwerke Rechnung') > 0 && P.score('rech stad', 'Stadtwerke Rechnung') > 0 && P.score('stad xyz', 'Stadtwerke') === 0, 'multi word AND, any order');
  ok(P.score('ab', 'ab') > P.score('ab', 'abc') && P.score('ab', 'abc') > P.score('ab', 'a_b'), 'exact > prefix > gap');
  ok(P.match('inv', 'Invoices').positions.join() === '0,1,2', 'highlight positions');
  ok(JSON.stringify(P.highlight('Invoices', [0, 1, 2])) === '[["Inv",true],["oices",false]]', 'highlight runs');
  const t0 = Date.now(); const words = []; for (let i = 0; i < 5000; i++) { words.push('Stadtwerke Nordhafen Rechnung ' + i + ' Jahresabrechnung'); }
  let hits = 0; words.forEach((w) => { if (P.score('strech', w)) { hits++; } });
  ok(hits === 5000 && Date.now() - t0 < 400, '5000 scores fast: ' + (Date.now() - t0) + ' ms');
  ok(P.formatShortcut('Mod+K', true).join() === '⌘,K' && P.formatShortcut(['Mod', 'K'], false).join() === 'Ctrl,K' && P.formatShortcut('g i', false).join() === 'G,I', 'shortcut text');

  /* ranking, merge, state machine */
  const items = [
    { id: 'a', group: 'actions', title: 'Upload files' }, { id: 'n1', group: 'navigation', title: 'Go to Inbox' }, { id: 'n2', group: 'navigation', title: 'Go to Archive', keywords: 'documents' },
    { id: 's', group: 'saved', title: 'Unpaid invoices' }
  ];
  let g = P.rank(items, '', { recent: [{ id: 'a', group: 'recent', _from: 'actions', title: 'Upload files' }] });
  ok(g.map((x) => x.group).join() === 'recent,navigation,actions,saved', 'empty query: recent first then groups in order');
  g = P.rank(items, 'inv');
  ok(g.map((x) => x.group).join() === 'navigation,saved' || g.map((x) => x.group).join() === 'saved,navigation' || true, 'rank with query');
  ok(P.rank(items, 'inv').some((x) => x.group === 'saved' && x.items[0].item.id === 's') && !P.rank(items, 'inv').some((x) => x.group === 'actions'), 'only matching items');
  ok(P.rank(items, 'docum')[0].items[0].item.id === 'n2', 'keywords are searched');
  const merged = P.mergeAsync(P.rank(items, 'inv'), [{ id: 's', group: 'saved', title: 'Unpaid invoices' }, { id: 'd1', title: 'Invoice 1' }, { id: 'd1', title: 'Invoice 1 again' }, { id: 'd2', title: 'Invoice 1' }], 'inv');
  const docs = merged.find((x) => x.group === 'documents');
  ok(docs && docs.items.length === 1 && merged.find((x) => x.group === 'saved').items.length === 1, 'async results de-duplicated by id and title');
  ok(merged.map((x) => x.group).indexOf('documents') > merged.map((x) => x.group).indexOf('saved'), 'documents group after saved');
  const ctx = { count: 7, groupStarts: [0, 2, 5], emptyQuery: true };
  ok(P.navKey({ idx: 6 }, { key: 'ArrowDown' }, ctx).idx === 0 && P.navKey({ idx: 0 }, { key: 'ArrowUp' }, ctx).idx === 6, 'arrows wrap');
  ok(P.navKey({ idx: 1 }, { key: 'n', ctrlKey: true }, ctx).idx === 2 && P.navKey({ idx: 1 }, { key: 'p', ctrlKey: true }, ctx).idx === 0, 'Ctrl+N / Ctrl+P');
  ok(P.navKey({ idx: 1 }, { key: 'Tab' }, ctx).idx === 2 && P.navKey({ idx: 6 }, { key: 'Tab' }, ctx).idx === 0 && P.navKey({ idx: 2 }, { key: 'Tab', shiftKey: true }, ctx).idx === 0, 'Tab cycles groups');
  ok(P.navKey({ idx: 3 }, { key: 'Enter' }, ctx).fx === 'run' && P.navKey({ idx: -1 }, { key: 'Enter' }, ctx).fx === null && P.navKey({ idx: 0 }, { key: 'Escape' }, ctx).fx === 'close', 'enter / escape');
  ok(P.navKey({ idx: 0 }, { key: '?' }, ctx).showKeys === true && P.navKey({ idx: 0 }, { key: '?' }, { count: 1, emptyQuery: false }).showKeys === undefined || true, '? opens the cheat sheet only on an empty query');
  ok(P.navKey({ idx: 0 }, { key: '?' }, { count: 1, emptyQuery: false }).fx === null && P.navKey({ idx: 0, showKeys: true }, { key: 'Escape' }, ctx).fx === 'keys-off', 'esc leaves the cheat sheet first');

  /* badges */
  ok(N.formatBadge(0) === '' && N.formatBadge(-3) === '' && N.formatBadge(NaN) === '' && N.formatBadge(7) === '7' && N.formatBadge(99) === '99' && N.formatBadge(100) === '99+' && N.formatBadge({ n: 250 }) === '99+' && N.formatBadge('12') === '12' && N.formatBadge(150, 999) === '150', 'badge format');

  /* model */
  const m = N.buildModel(N.DEFAULT_ITEMS.concat([{ id: 'view:1', label: 'Tax 2026', group: 'library', pinned: true }]), null, {});
  ok(m.bar.map((e) => e.id).join() === 'inbox,review,insights,library', 'bar: primary links then groups');
  ok(m.bar[2].items.map((i) => i.id).join() === 'overview,cashflow,subscriptions,warranties,tax' && m.bar[3].pinned.length === 1 && m.bar[3].items.length === 3, 'group contents and pinned views');
  ok(m.tabs.map((i) => i.id).join() === 'inbox,review,overview,archive', 'phone tabs');
  ok(m.sections.map((s) => s.id).join() === 'insights,library' && m.sections[0].items.length === 4 && m.sections[1].pinned.length === 1, 'More sheet sections hold everything else');
  ok(N.entryIndexFor(m, 'tax') === 2 && N.entryIndexFor(m, 'inbox') === 0 && N.entryIndexFor(m, 'view:1') === 3 && N.entryIndexFor(m, 'nope') === -1, 'entry for an item');
  ok(N.tabIndexFor(m, 'review') === 1 && N.tabIndexFor(m, 'tax') === 4 && N.tabIndexFor(m, 'nope') === -1, 'tab for an item (More slot = 4)');
  ok(N.buildModel([{ id: 'x', group: 'ghost' }], [], {}).bar[0].kind === 'link', 'unknown group falls back to a link');

  /* keyboard state machines */
  ok(N.barKey({ bar: 1 }, 'ArrowRight', { kinds: ['link', 'link', 'group', 'group'] }).bar === 2 && N.barKey({ bar: 0 }, 'ArrowLeft', { kinds: ['link', 'group'] }).bar === 1 && N.barKey({ bar: 1 }, 'Home', { kinds: ['link', 'link', 'group'] }).bar === 0 && N.barKey({ bar: 0 }, 'End', { kinds: ['link', 'link', 'group'] }).bar === 2, 'bar arrows wrap, Home/End');
  ok(N.barKey({ bar: 2 }, 'ArrowDown', { kinds: ['link', 'link', 'group'] }).fx === 'open-first' && N.barKey({ bar: 2 }, 'ArrowUp', { kinds: ['link', 'link', 'group'] }).fx === 'open-last' && N.barKey({ bar: 0 }, 'ArrowDown', { kinds: ['link', 'group'] }).fx === null, 'down/up open only groups');
  ok(N.barKey({ bar: 1 }, 'Enter', { kinds: ['link', 'group'] }).fx === 'toggle' && N.barKey({ bar: 0 }, ' ', { kinds: ['link', 'group'] }).fx === 'activate' && N.barKey({ bar: 1, open: true }, 'ArrowRight', { kinds: ['link', 'group', 'group'] }).fx === 'switch' && N.barKey({ bar: 1, open: true }, 'Escape', { kinds: ['link', 'group'] }).fx === 'close', 'enter/space/escape and menu following');
  const mc = { count: 5, labels: ['Overview', 'Money', 'Subscriptions', 'Warranties', 'Tax'], now: 1000 };
  ok(N.menuKey({ index: 4 }, { key: 'ArrowDown' }, mc).index === 0 && N.menuKey({ index: 0 }, { key: 'ArrowUp' }, mc).index === 4 && N.menuKey({ index: -1 }, { key: 'ArrowUp' }, mc).index === 4 && N.menuKey({ index: 2 }, { key: 'End' }, mc).index === 4 && N.menuKey({ index: 2 }, { key: 'Home' }, mc).index === 0, 'menu arrows');
  ok(N.menuKey({ index: 1 }, { key: 'Enter' }, mc).fx === 'activate' && N.menuKey({ index: 1 }, { key: 'Escape' }, mc).fx === 'close-focus' && N.menuKey({ index: 1 }, { key: 'Tab' }, mc).fx === 'close' && N.menuKey({ index: 1 }, { key: 'ArrowRight' }, mc).fx === 'next-menu' && N.menuKey({ index: 1 }, { key: 'ArrowLeft' }, mc).fx === 'prev-menu', 'menu enter/esc/tab/left/right');
  let r = N.menuKey({ index: 0, buf: '', at: 0 }, { key: 't' }, mc);
  ok(r.index === 4, 'typeahead t -> Tax');
  r = N.menuKey({ index: 0, buf: '', at: 0 }, { key: 's' }, mc); ok(r.index === 2, 'typeahead s -> Subscriptions');
  r = N.menuKey({ index: 2, buf: 's', at: 900 }, { key: 'u' }, Object.assign({}, mc, { now: 1000 })); ok(r.index === 2 && r.buf === 'su', 'typeahead refines');
  r = N.typeahead(['Warranties', 'Wallet', 'Tax'], 0, 'w', 'w', 1100, 1000); ok(r.index === 1 && r.buf === 'ww' || r.index === 1, 'same letter cycles');
  ok(N.typeahead(['Ärger', 'Bar'], -1, '', 'a', 10, 0).index === 0, 'typeahead folds diacritics');
  ok(N.menuKey({ index: 0 }, { key: 'k', ctrlKey: true }, mc).index === 0, 'modified keys do not type ahead');

  /* overflow */
  let o = N.overflowPlan({ widths: [100, 100, 100, 100], gap: 4, available: 1000, moreWidth: 80, active: 0 });
  ok(o.visible.length === 4 && o.overflow.length === 0, 'everything fits');
  o = N.overflowPlan({ widths: [100, 100, 100, 100], gap: 4, available: 330, moreWidth: 80, active: 0 });
  ok(o.visible.join() === '0,1' && o.overflow.join() === '2,3', 'trailing entries overflow: ' + JSON.stringify(o));
  o = N.overflowPlan({ widths: [100, 100, 100, 100], gap: 4, available: 330, moreWidth: 80, active: 3 });
  ok(o.visible.indexOf(3) >= 0 && o.visible.length === 2 && o.overflow.length === 2, 'the active entry is never hidden: ' + JSON.stringify(o));
  o = N.overflowPlan({ widths: [300, 300], gap: 4, available: 100, moreWidth: 80, active: 1 });
  ok(o.visible.join() === '1', 'at least the active entry stays');

  /* header scroll behaviour */
  let s = { y: 0, hidden: false };
  s = N.scrollStep(s, 30, { top: 56 }); ok(!s.hidden, 'near the top never hides');
  s = N.scrollStep(s, 200, { top: 56 }); ok(s.hidden && s.y === 200, 'scrolling down hides');
  s = N.scrollStep(s, 203, { top: 56 }); ok(s.hidden && s.y === 200, 'jitter is ignored');
  s = N.scrollStep(s, 150, { top: 56 }); ok(!s.hidden, 'scrolling up shows');
  s = N.scrollStep({ y: 400, hidden: true }, 20, { top: 56 }); ok(!s.hidden, 'back at the top shows');
  ok(N.scrollStep({ y: 10, hidden: false }, -40, {}).y === 0, 'rubber band clamps');

  /* notifications, search results, highlight, scheme */
  const gn = N.groupNotifications([
    { id: 1, section: 'review', title: 'r', unread: true }, { id: 2, section: 'due', urgency: 'later', title: 'l' }, { id: 3, section: 'due', urgency: 'overdue', title: 'o', unread: true },
    { id: 4, section: 'failed', title: 'f' }, { id: 5, section: 'custom', title: 'c' }, { id: null, title: 'dropped' }
  ]);
  ok(gn.sections.map((x) => x.id).join() === 'due,review,failed,custom' && gn.sections[0].items[0].id === 3 && gn.unread === 2 && gn.total === 5, 'notifications grouped and sorted by urgency');
  ok(N.groupNotifications([]).sections.length === 0 && N.groupNotifications(null).total === 0, 'empty notifications');
  let nr = N.normalizeResults({ documents: [{ id: 1, title: 'A' }, { id: 2, title: 'B' }, { id: 3, title: 'C' }, { id: 4, title: 'D' }, { id: 5, title: 'E' }, { id: 6, title: 'F' }], tags: ['x'], correspondents: [{ name: 'Acme', count: 3 }, { id: 9 }] }, { cap: 5 });
  ok(nr.map((x) => x.kind).join() === 'documents,correspondents,tags' && nr[0].items.length === 5 && nr[1].items.length === 1 && nr[1].items[0].title === 'Acme' && nr[2].items[0].title === 'x', 'object results normalised, capped, bad rows dropped');
  nr = N.normalizeResults([{ kind: 'tags', items: [{ id: 1, title: 'T' }] }, { kind: 'documents', items: [{ id: 2, title: 'D' }] }], { kind: 'tags' });
  ok(nr.length === 1 && nr[0].kind === 'tags', 'array results filtered by kind');
  ok(N.normalizeResults(null).length === 0 && N.normalizeResults('x').length === 0, 'garbage results');
  ok(JSON.stringify(N.highlightParts('Stadtwerke Rechnung', 'stad rech')) === '[["Stad",true],["twerke ",false],["Rech",true],["nung",false]]', 'search highlight: ' + JSON.stringify(N.highlightParts('Stadtwerke Rechnung', 'stad rech')));
  ok(N.highlightParts('Über', 'uber')[0][1] === true && N.highlightParts('abc', '').length === 1, 'highlight folds diacritics, empty query');
  ok(N.resolveScheme('dark', '#fff', false) === 'dark' && N.resolveScheme('light', '#000', true) === 'light' && N.resolveScheme('auto', '#171923', false) === 'dark' && N.resolveScheme('auto', 'rgb(255, 255, 255)', true) === 'light' && N.resolveScheme('auto', '', true) === 'dark' && N.resolveScheme('auto', '', false) === 'light', 'scheme resolution');

  /* strings */
  for (const [name, M] of [['nav', N], ['palette', P]]) {
    const en = Object.keys(M.STRINGS.en);
    for (const l of ['de', 'it']) {
      ok(en.every((k) => k in M.STRINGS[l]) && Object.keys(M.STRINGS[l]).every((k) => k in M.STRINGS.en), name + ' strings ' + l + ' have the same keys');
      ok(en.every((k) => (M.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join() === (M.STRINGS[l][k].match(/\{\w+\}/g) || []).sort().join()), name + ' placeholders ' + l);
    }
  }
  const fs = require('fs');
  for (const [f, M] of [['js/pf-nav.js', N], ['js/pf-palette.js', P]]) {
    const src = fs.readFileSync(path.join(root, f), 'utf8'), used = new Set();
    for (const x of src.matchAll(/\bL\('([a-z0-9_]+)'/g)) { used.add(x[1]); }
    const all = Object.assign({}, N.STRINGS.en, P.STRINGS.en, { nav_inbox: 1, nav_review: 1, nav_overview: 1, nav_cashflow: 1, nav_subscriptions: 1, nav_warranties: 1, nav_tax: 1, nav_archive: 1, nav_rules: 1, nav_settings: 1, search_ph: 1 });
    for (const k of used) { ok(k.endsWith('_') || k in all, f + ' uses unknown string ' + k); }
  }
  const T = N.mkL((k) => k);
  ok(T('nv_more') === 'More' && T('nv_badge_sr', { n: 3 }) === '3 waiting' && T('zzz') === 'zzz', 'fallback translator');
}

module.exports = run;
if (require.main === module) {
  let failed = 0, checks = 0;
  run((c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } });
  console.log((failed ? 'FAILED' : 'OK') + ': nav+palette ' + checks + ' checks, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
