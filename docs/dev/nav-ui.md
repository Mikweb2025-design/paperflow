# Navigation (0.4.0) and command palette

`js/pf-nav.js` (`window.PFNav`, plain JS, no build step) and `js/pf-palette.js` (`window.PFPalette`), styles in `css/pf-nav.css`. Node: `require()` gives the pure helpers (`node tests/frontend/nav-palette.test.js`).

## The bar
One slim sticky bar: logo, five tabs **Inbox, Review, Archive, Insights, Settings** (count badges on Inbox and Review only), on the right a search icon (opens the palette) and a "+" button (menu: Upload files, Scan with phone). No dropdowns, bell or toggles. Phones (max-width 720 px): a slim top bar (logo, search, gear = Settings) and a bottom bar with Inbox, Review, "+", Archive, Insights.

`PFNav.mount(host, {t, active, badges, theme, density, onNavigate(id), onAction(name)})` returns `{setActive, setBadges, setTheme, setDensity, closeMenus, focusSearch, destroy}`. `onAction` receives `palette`, `upload`, `scan`. `t` is the app translator (keys `nav_*`, `nv_*`).

## Routes (`PFNav.resolveHash`)
`#inbox #review #archive #insights[/sub] #settings[/sub]`, plus `#doc/<id>`, `#c/<sender>`, `#v/<viewId>`.
Insights pills: overview, money, subscriptions, warranties, tax, savings, year, retention. Settings pills: general, rules, scanning.
Hashes of 0.3.0 redirect: `#overview -> #insights`, `#cashflow -> #insights/money`, `#subscriptions|warranties|tax -> #insights/...`, `#rules -> #settings/rules`.

## Keyboard
Tab/Shift+Tab through tabs (plain links, Enter follows); the "+" menu opens with Enter/Space, Arrow keys/Home/End move, Esc closes and returns focus. Ctrl/Cmd+K and `/` open the palette, `?` inside shows the shortcut sheet. Reduced motion, forced colours, 44 px touch targets on phones.

## Palette
`PFPalette.mount({t, getItems, search, onRun, storage, shortcuts, icon})`: fuzzy scoring (subsequence DP, word starts, camelCase), groups navigation / actions / saved views / senders / documents, recent items, cheat sheet. Pure helpers: `score, match, highlight, rank, mergeAsync, navKey, formatShortcut`.
