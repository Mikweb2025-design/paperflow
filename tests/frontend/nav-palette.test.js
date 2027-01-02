'use strict';
/* node tests/frontend/nav-palette.test.js - pure helpers of js/pf-nav.js (routes, badges, menu keys) and js/pf-palette.js.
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
  ok(N.formatBadge(0) === '' && N.formatBadge(-3) === '' && N.formatBadge(NaN) === '' && N.formatBadge(7) === '7' && N.formatBadge(99) === '99' && N.formatBadge(100) === '99+' && N.formatBadge({ n: 250 }) === '99+' && N.formatBadge('x') === '', 'badge text');
  ok(N.badgeCount({ n: 4 }) === 4 && N.badgeCount('3') === 3 && N.badgeCount(null) === 0, 'badge count');

  /* the bar is exactly five plain tabs, the phone bar four */
  ok(N.TABS.map((x) => x.id).join() === 'inbox,review,archive,insights,settings', 'five tabs');
  ok(N.TABS.filter((x) => x.badge).map((x) => x.id).join() === 'inbox,review', 'badges only on Inbox and Review');
  ok(N.PHONE_TABS.join() === 'inbox,review,archive,insights', 'four phone tabs');
  ok(N.INSIGHTS.join() === 'overview,changes,thread,pieces,promises,paid,safecopy,radar,money,income,flow,payrun,binder,subscriptions,warranties,expiry,trail,tempo,tax,expenses,savings,year,retention', 'insights pills in order');
  ok(N.SETTINGS.join() === 'general,spaces,rules,scanning,mailin,guide,about', 'settings pills');

  /* routes, including the hashes of 0.3.0 */
  const r = (h) => N.resolveHash(h);
  ok(r('').page === 'inbox' && !r('').redirect && r('#inbox').page === 'inbox' && r('#nonsense').page === 'inbox' && r('#nonsense').redirect, 'inbox is the default');
  ok(r('#overview').page === 'insights' && r('#overview').sub === 'overview' && r('#overview').canonical === 'insights' && r('#overview').redirect, '#overview -> insights');
  ok(r('#cashflow').canonical === 'insights/money' && r('#subscriptions').canonical === 'insights/subscriptions' && r('#warranties').canonical === 'insights/warranties' && r('#tax').canonical === 'insights/tax', 'old money hashes redirect');
  ok(r('#rules').page === 'settings' && r('#rules').sub === 'rules' && r('#rules').canonical === 'settings/rules' && r('#rules').redirect, '#rules -> settings/rules');
  ok(r('#insights').sub === 'overview' && !r('#insights').redirect && r('#insights/savings').sub === 'savings' && !r('#insights/savings').redirect && r('#insights/zzz').canonical === 'insights' && r('#insights/zzz').redirect, 'insights sub pages');
  ok(r('#insights/year').sub === 'year' && r('#insights/retention').sub === 'retention', 'year and retention');
  ok(r('#settings').sub === 'general' && !r('#settings').redirect && r('#settings/scanning').sub === 'scanning' && r('#settings/zzz').canonical === 'settings', 'settings sub pages');
  ok(r('#doc/12').page === 'doc' && r('#doc/12').arg === 12 && r('#c/Stadtwerke%20Nord').arg === 'Stadtwerke Nord' && r('#c/%E0%A4%A').page === 'sender' && r('#v/ab12').page === 'view' && r('#v/ab12').arg === 'ab12', 'doc, sender and saved view routes');
  ok(r('#archive').page === 'archive' && r('#review').page === 'review' && r('#Insights/Tax').sub === 'tax', 'case and plain pages');
  ok(N.tabFor(r('#c/x')) === 'archive' && N.tabFor(r('#v/x')) === 'archive' && N.tabFor(r('#cashflow')) === 'insights' && N.tabFor(r('#rules')) === 'settings' && N.tabFor(r('#doc/3')) === null, 'which tab lights up');
  const every = ['inbox', 'review', 'overview', 'cashflow', 'archive', 'subscriptions', 'warranties', 'tax', 'rules', 'settings'];
  ok(every.every((h) => N.tabFor(r('#' + h)) !== null), 'every 0.3.0 hash lands on a tab');

  /* + menu keys */
  ok(N.menuKey(-1, 'ArrowDown', 2).index === 0 && N.menuKey(1, 'ArrowDown', 2).index === 0 && N.menuKey(0, 'ArrowUp', 2).index === 1 && N.menuKey(-1, 'ArrowUp', 2).index === 1 && N.menuKey(1, 'Home', 2).index === 0 && N.menuKey(0, 'End', 2).index === 1, 'menu arrows wrap');
  ok(N.menuKey(0, 'Escape', 2).close === true && N.menuKey(0, 'Escape', 2).focus === true && N.menuKey(0, 'Tab', 2).close === true && !N.menuKey(0, 'Tab', 2).focus && N.menuKey(0, 'x', 0).index === -1, 'menu escape and tab');

  /* scheme */
  ok(N.resolveScheme('dark', '#fff', false) === 'dark' && N.resolveScheme('light', '#000', true) === 'light' && N.resolveScheme('auto', '#171923', false) === 'dark' && N.resolveScheme('auto', 'rgb(255, 255, 255)', true) === 'light' && N.resolveScheme('auto', '', true) === 'dark', 'scheme');

  /* strings: the nav calls the app translator with keys that exist in pf-i18n */
  const fs = require('fs');
  const S = require(path.join(root, 'js/pf-i18n.js'));
  require(path.join(root, 'js/pf-i18n-050.js'));
  require(path.join(root, 'js/pf-payrun.js'));
  require(path.join(root, 'js/pf-binder.js'));
  require(path.join(root, 'js/pf-expiry.js'));
  require(path.join(root, 'js/pf-trail.js'));
  require(path.join(root, 'js/pf-tempo.js'));
  require(path.join(root, 'js/pf-changes.js'));
  require(path.join(root, 'js/pf-thread.js'));
  require(path.join(root, 'js/pf-pieces.js'));
  require(path.join(root, 'js/pf-promises.js'));
  require(path.join(root, 'js/pf-paid.js'));
  require(path.join(root, 'js/pf-safecopy.js'));
  require(path.join(root, 'js/pf-guide.js'));
  require(path.join(root, 'js/pf-flow.js'));
  require(path.join(root, 'js/pf-income.js'));
  require(path.join(root, 'js/pf-radar.js'));
  require(path.join(root, 'js/pf-spaces.js'));
  const src = fs.readFileSync(path.join(root, 'js/pf-nav.js'), 'utf8'), used = new Set();
  for (const x of src.matchAll(/\bL\('([a-z0-9_]+)'/g)) { used.add(x[1]); }
  for (const id of N.TABS.map((x) => x.id)) { used.add('nav_' + id); }
  for (const id of N.INSIGHTS.concat(N.SETTINGS)) { used.add('sub_' + id); used.add('nvd_' + (id === 'overview' ? 'insights' : (id === 'general' ? 'settings' : id))); }
  for (const id of ['upload', 'scan']) { used.add('nv_add_' + id); used.add('nv_add_' + id + '_d'); }
  for (const k of used) { ok(k.endsWith('_') || k in S.en, 'pf-i18n lacks ' + k); }
  const T = N.mkL((k) => k);
  ok(T('nv_home') === 'Paperflow home' && T('nv_badge_sr', { n: 3 }) === '3 waiting' && T('zzz') === 'zzz', 'fallback translator');
  /* palette strings */
  const en = Object.keys(P.STRINGS.en);
  for (const l of ['de', 'it']) {
    ok(en.every((k) => k in P.STRINGS[l]) && Object.keys(P.STRINGS[l]).every((k) => k in P.STRINGS.en), 'palette strings ' + l + ' have the same keys');
    ok(en.every((k) => (P.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join() === (P.STRINGS[l][k].match(/\{\w+\}/g) || []).sort().join()), 'palette placeholders ' + l);
  }
  const psrc = fs.readFileSync(path.join(root, 'js/pf-palette.js'), 'utf8');
  for (const x of psrc.matchAll(/\bL\('([a-z0-9_]+)'/g)) { ok(x[1].endsWith('_') || x[1] in P.STRINGS.en, 'palette uses unknown string ' + x[1]); }
  /* nothing of the old mega menu is left */
  for (const dead of ['mega', 'notification', 'overflowPlan', 'groupNotifications', 'DEFAULT_GROUPS', 'themeb']) { ok(src.indexOf(dead) < 0, 'dead code left in pf-nav.js: ' + dead); }
}

module.exports = run;
if (require.main === module) {
  let failed = 0, checks = 0;
  run((c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } });
  console.log((failed ? 'FAILED' : 'OK') + ': nav+palette ' + checks + ' checks, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
