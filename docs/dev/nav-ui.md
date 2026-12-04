# Navigation UI and command palette

Two self-contained modules, plain JS (no build step), styles in `css/pf-nav.css`.

| File | Global | Node |
|---|---|---|
| `js/pf-nav.js` | `window.PFNav` | `require()` returns pure helpers + `STRINGS` |
| `js/pf-palette.js` | `window.PFPalette` | same |
| `css/pf-nav.css` | | |
| `tests/frontend/harness-nav.html` | standalone demo with fake data | |

Load order in the page: `css/pf-nav.css`, then `pf-nav.js`, `pf-palette.js` (the palette borrows icons from PFNav when both are present; pass `opts.icon` otherwise).
Style note: popovers, the bottom bar and the palette live in a layer appended to `document.body`, so they are not clipped by the app container.

## PFNav.mount(host, opts)

`host` is an empty element (it gets `class="pf-nav-root"`, `display: contents`, so the sticky header sticks against the host's parent). Returns
`{setActive(id), setBadges(obj), setNotifications(list), setTheme(v), destroy()}` plus extras `setDensity(v)`, `setItems(items, groups)`, `focusSearch()`, `closeMenus()`, `element`.

| Option | Shape |
|---|---|
| `t(key, params)` | translator. Missing keys fall back to `PFNav.STRINGS.en` |
| `items` | `[{id, icon, labelKey \| label, descKey \| desc, group?, badge?:bool, tone?:'warn'\|'bad', href?, pinned?:bool}]`. No `group` = top-level link. `pinned` (inside a group, e.g. saved views) renders as chips. Default: `PFNav.DEFAULT_ITEMS` (Inbox, Review; Insights: Overview, Money, Subscriptions, Warranties, Tax; Library: Archive, Rules, Settings). Labels default to `t('nav_'+id)` |
| `groups` | `[{id, icon, labelKey, descKey}]`, default `PFNav.DEFAULT_GROUPS` |
| `mobile` | ids shown in the phone tab bar, default `['inbox','review','overview','archive']`; everything else goes to the More sheet |
| `active` | id |
| `badges` | `{id: n \| {n, tone}}`; 0 hides, above 99 shows `99+`; changes animate (roll, ping on increase) and are announced in a live region |
| `notifications` | `[{id, section:'due'\|'review'\|'failed', urgency:'overdue'\|'urgent'\|'soon'\|'later'\|'info', title, meta?, unread?:bool, icon?, action?:{id, label \| labelKey}}]` |
| `search(query, {kind})` | returns a Promise of `{documents:[], correspondents:[], tags:[]}` or `[{kind, items}]`; item `{id, title \| name, meta?, count?, icon?}`. Debounced 160 ms, stale answers dropped, max 5 per kind |
| `theme` | `'auto'\|'light'\|'dark'` ; `density`: `'comfortable'\|'compact'` |
| `addItems` | override of the quick-add menu `[{id, icon, labelKey\|label, descKey\|desc}]` (default upload, scan, new-rule, ask) |
| `brand`, `home` | wordmark text (default Paperflow), id opened by the logo |
| `onNavigate(id, item)` | link clicked (modified clicks open normally via `href`). The active state is set optimistically |
| `onAction(id, payload)` | see below |

### Events: `onAction(id, payload)`

`upload`, `scan`, `new-rule`, `ask` (quick add, header or phone sheet; `payload.source`), `theme` / `density` (`{value}`), `palette` (the Ctrl K chip was clicked),
`notification-open` (`{id, notification}`), `notification-action` (`{id, action, notification}`), `notifications-read`,
`search-select` (`{kind, item, query}`), `search-submit` (`{query, kind}`; Enter without a selection or the "see all" row).

Theme handling: `data-pf-theme` and `data-scheme` (`light|dark`, resolved from the explicit choice, then the page's `--color-main-background`, then the OS) are set on the host and the layer. The app is responsible for applying the choice to the rest of the page.

### Phone (max-width 720 px)
Top header (logo, search, +, bell), auto-hides when scrolling down and returns when scrolling up (not while a menu or the search is open). Bottom tab bar with a gliding pill, More sheet (quick actions, everything else, pinned views, appearance), swipe down to close. Sets on `<html>`: class `pf-nav-phone` and `--pf-nav-tabbar-space`: give the main content `padding-bottom: var(--pf-nav-tabbar-space, 0)` so the bar never covers the last row.

## PFPalette.mount(opts)

Returns `{open(), close(), toggle(), destroy(), isOpen()}`. Ctrl/Cmd+K toggles (capture phase). `/` is left to the owner (`PFNav.focusSearch()`).

| Option | Shape |
|---|---|
| `t` | translator |
| `getItems()` | local items, read on every open: `[{id, group:'navigation'\|'actions'\|'saved'\|'correspondents'\|'documents', title, subtitle?, icon?, keywords?, shortcut?:'G I' \| ['Mod','K'], hint?}]` |
| `search(q)` | Promise of an item array, or `{group:[items]}`; called for 2+ characters, debounced 140 ms, merged and de-duplicated by `group:id` and `group:title` |
| `onRun(item)` | called after the palette closed and focus was restored |
| `storage` | `{get(): array\|Promise, set(list)}` for recent items; default is kept in memory only (no persistence) |
| `shortcuts` | cheat-sheet rows `[{group, keys, label \| labelKey}]`; `keys` as `'Mod+K'`, `'G I'` or an array (`Mod` renders as the Command key or Ctrl) |
| `icon(name, size)` | optional icon factory |

Pure helpers (exported, tested): `score(q, text)` (0 = no match), `match(q, text)` -> `{score, positions}`, `highlight(text, positions)`, `rank`, `mergeAsync`, `navKey`, `formatShortcut`, `fold`.
Scoring: subsequence DP with bonuses for text start (12), word start (8), camelCase hump (7), letter/digit switch (3), consecutive matches (+6), prefix and exact match, affine gap penalty; case and diacritics folded; several words must all match in any order.

## PFNav pure helpers (exported)
`buildModel`, `formatBadge`, `barKey` (top bar state machine), `menuKey` + `typeahead` (menu state machine), `overflowPlan` (which entries collapse into "More" on narrow desktops; the active one never does), `scrollStep` (header hide logic), `groupNotifications`, `normalizeResults`, `highlightParts`, `resolveScheme`.

## Keyboard map

| Where | Keys |
|---|---|
| Top bar (roving tabindex) | Left / Right, Home / End move; Down / Up open a menu (first / last item); Enter / Space open a menu or follow a link; Esc closes |
| Open menu | Up / Down, Home / End; Left / Right jump to the neighbouring menu; type a letter to jump (type-ahead); Enter follows; Esc closes and returns focus to the trigger; Tab closes |
| Quick add, appearance | same as a menu |
| Bell | dialog: Tab cycles inside, Esc closes |
| Search | Down / Up select a suggestion (`aria-activedescendant`), Enter opens it or submits, Esc clears the selection, then the text, then closes |
| Palette | Ctrl/Cmd+K, Up / Down or Ctrl+N / Ctrl+P, PageUp / PageDown, Tab / Shift+Tab next / previous group, Enter, Esc (cheat sheet first), `?` on an empty query shows shortcuts |
| More sheet | Esc closes, Tab trapped, swipe down |

## Accessibility
Bar `role=menubar`, entries `menuitem` (`aria-haspopup`, `aria-expanded`, `aria-current="page"`), panels `role=menu`, bell `role=dialog`, search `role=combobox` + listbox, palette `role=dialog aria-modal` with combobox/listbox and grouped options, sheet `role=dialog aria-modal`. Live regions announce badge changes, suggestion and result counts. Focus returns to the opener on close. All touch targets are at least 48 px on phones. `prefers-reduced-motion` removes animations and transitions; `forced-colors` gets outlines; focus rings are always visible.

## CSS classes
Header `.pf-nav-header .pf-nav-inner .pf-nav-brand .pf-nav-logo .pf-nav-bar .pf-nav-entry .pf-nav-ind .pf-nav-badge .pf-nav-search .pf-nav-q .pf-nav-add .pf-nav-iconb`;
popovers `.pf-nav-pop .pf-nav-mega .pf-nav-menu .pf-nav-item .pf-nav-pin .pf-nav-bellp .pf-nav-n .pf-nav-sugg .pf-nav-opt .pf-nav-seg`;
phone `.pf-nav-tabbar .pf-nav-tab .pf-nav-tab-ind .pf-nav-sheet`; palette `.pf-pal-root .pf-pal .pf-pal-o .pf-pal-gh .pf-pal-keys`.
Tokens (`--pn-*`) fall back from `--pf-*`, then the Nextcloud variables, then constants. States: `.is-open .is-active .is-scrolled .is-hidden .is-phone`.

## Translation keys (English; DE and IT are in `PFNav.STRINGS` / `PFPalette.STRINGS`, to merge into `js/pf-i18n.js`)
Reused existing keys: `nav_inbox nav_review nav_overview nav_cashflow nav_subscriptions nav_warranties nav_tax nav_archive nav_rules nav_settings search_ph`.
Item descriptions: `nv_inbox_d` New scans and uploads waiting to be sorted; `nv_review_d` Documents Paperflow is not sure about; `nv_overview_d` Charts and key numbers at a glance; `nv_cashflow_d` Bills, income and the weeks ahead; `nv_subscriptions_d` Recurring costs and contracts you can cancel; `nv_warranties_d` Guarantees and when they run out; `nv_tax_d` Deductible documents ready for your return; `nv_archive_d` Every filed document, searchable; `nv_rules_d` Teach Paperflow how to file; `nv_settings_d` Folders, language and connections.
Navigation: `nv_aria_main` Main navigation; `nv_home` Paperflow home; `nv_more` More; `nv_close` Close; `nv_insights` Insights; `nv_insights_d` See where your paperwork and money are heading; `nv_library` Library; `nv_library_d` Everything you filed, and the rules that file it; `nv_pinned` Pinned views; `nv_badge_sr` {n} waiting; `nv_badge_live` {name}: {n} waiting.
Search: `nv_search_label` Search documents, correspondents and tags; `nv_search_hint` Type to search. Enter opens all results.; `nv_search_none` No suggestions for "{q}"; `nv_search_error` Search is not available right now; `nv_search_loading` Searching...; `nv_search_all` See all results for "{q}"; `nv_search_count` {n} suggestions; `nv_search_filter` Filter suggestions; `nv_k_all` All; `nv_k_documents` Documents; `nv_k_correspondents` Correspondents; `nv_k_tags` Tags; `nv_palette` Command palette.
Quick add: `nv_add` Quick add; `nv_add_upload` Upload files; `nv_add_upload_d` From this device; `nv_add_scan` Scan with phone; `nv_add_scan_d` Pages become one clean PDF; `nv_add_rule` New rule; `nv_add_rule_d` File similar documents automatically; `nv_add_ask` Ask your documents; `nv_add_ask_d` Questions in plain words; `nv_quick` Quick actions.
Notifications: `nv_bell` Notifications; `nv_bell_n` Notifications, {n} unread; `nv_n_due` Due soon; `nv_n_review` Waiting for review; `nv_n_failed` Failed or stale; `nv_n_empty` You are all caught up; `nv_n_empty_d` Deadlines and documents that need you show up here.; `nv_n_read_all` Mark all as read; `nv_n_unread` Unread.
Appearance: `nv_theme_btn` Appearance and density; `nv_theme` Appearance; `nv_theme_light` Light; `nv_theme_dark` Dark; `nv_theme_auto` Auto; `nv_density` Density; `nv_density_comfortable` Comfortable; `nv_density_compact` Compact.
Palette: `pl_title` Command palette; `pl_ph` Type a command or search...; `pl_close` Close; `pl_g_navigation` Navigation; `pl_g_actions` Actions; `pl_g_documents` Documents; `pl_g_correspondents` Correspondents; `pl_g_saved` Saved views; `pl_g_recent` Recent; `pl_empty` No matches for "{q}"; `pl_empty_d` Try fewer letters or another word.; `pl_searching` Searching documents...; `pl_search_error` Document search failed; `pl_n_results` {n} results; `pl_no_results` No results; `pl_hint_move` move; `pl_hint_open` open; `pl_hint_close` close; `pl_hint_group` group; `pl_hint_keys` shortcuts; `pl_shortcuts` Keyboard shortcuts; `pl_back` Back to commands; `pl_keys_btn` Show keyboard shortcuts; `pl_k_*` default cheat-sheet rows (`pl_k_palette pl_k_move pl_k_run pl_k_close pl_k_group pl_k_keys pl_k_global pl_k_palette_g`).
The runner `tests/frontend/run.js` only checks `t('...')` calls; these modules call the translator as `L('...')`, so their keys are verified by `nav-palette.test.js` instead.

## Tests and verification
```sh
node tests/frontend/run.js                  # existing suite (not touched)
node tests/frontend/nav-palette.test.js     # 125 checks: scorer, keyboard machines, badges, model, overflow, scroll, notifications, strings
```
The runner does not discover this file automatically; to include it add `require('./nav-palette.test.js')(ok)` to `tests/frontend/extra.js`.
Browser checks: `python3 -m http.server 8791` in the repo root, then `python3 docs/dev/shots/e2e.py` (46 checks: keyboard, hover intent, emitted events, phone bar and sheet, header auto-hide, reduced motion, medium width) and `python3 docs/dev/shots/shoot.py` (screenshots; adjust the URL and port at the top). Harness query: `?lang=de|it`, `?scheme=dark`, `?theme=`, `?density=compact`, `?empty=1`.
