# Mega UI: Savings Finder, Paperwork Year story, Stack Splitter

Three self-contained widgets, no dependencies, no build step. Files: `js/pf-savings.js` (`window.PFSavings`), `js/pf-story.js` (`window.PFStory`), `js/pf-split.js` (`window.PFSplit`), styles `css/pf-mega.css` (everything scoped `.pf-mega*`).
Each file is also a CommonJS module (`require`) exposing `mount` plus the pure helpers that the node tests cover.

```js
var w = PFSavings.mount(hostEl, opts);   // same shape for PFStory and PFSplit
w.set(data);                              // render / re-render (diffed, animated)
w.destroy();                              // removes DOM, timers, listeners, returns focus (story)
```

Common options: `t(key, params)` (the app translator; when it returns the key unchanged the widget falls back to its own en/de/it catalogue `X.STRINGS`), `lang` (`en|de|it`, default `en`), `locale` (BCP 47, default from lang), `currency` (default `EUR`), `theme` (`light|dark`, normally omitted: the Nextcloud theme variables decide).
The page must load `css/pf-mega.css`. The widgets do not need `pf-core.js`.

## 1. PFSavings

`PFSavings.mount(el, {onOpenDoc(id), onAction(cardId, kind), toast(msg, undoLabel, undoFn)?, docTitle(id)?, data?})`

`set(data)`:
```js
{ total: {perYearCents, items},                       // informational, the hero sums the visible cards itself
  saved: {cents, count},                              // "saved so far" ticker
  currency: 'EUR',                                    // optional
  cards: [{ id, kind, titleKey, params, evidenceDocIds: [int], yearlyCents, confidence: 'high'|'medium'|'low',
            actions: ['cancel','switch','review','dismiss','snooze',...], dismissible: bool }] }
```
Events: `onOpenDoc(docId)` (evidence chip), `onAction(cardId, kind)` with `kind` = any primary action from `actions` (`cancel` opens the cancellation assistant; unknown kinds get a button labelled `sv_act_<kind>` or the humanised kind), `dismiss`, `snooze`, and `undo` (sent when the user presses Undo in the toast).
Dismiss and snooze are optimistic: the card leaves with a FLIP animation, the hero total, donut and legend update, a toast with Undo appears (or your `opts.toast` hook is called instead). When `set()` arrives without the card the local hidden state is dropped.
Behaviour: rolling-digit (odometer) count-up, soft glow pulse, donut and legend with hover/focus tooltips, click on an arc or legend row filters the cards (click again or the chip to clear), sort buttons (impact, confidence), empty state with illustration when nothing is left. `kind` labels come from `sv_kind_<kind>` (unknown kinds are humanised); `titleKey` is translated with `params` (fallback `params.title`/`params.name`/kind label).
Pure helpers: `ease, countValue, numParts, money, sortCards, filterCards, visibleTotal, groupByKind, donut, polar, kindColors, normActions, mkL`.

## 2. PFStory

`PFStory.mount(el, {onClose(), onShare(blob), onSlide(i, slide), autoOpen:true, autoplay:true, slideMs:6200, share:true, inline:false, year, data?})`; also `open(i)`, `close()`, `renderShareImage(subset?, ticks)`.

`set(data)` (opens the story unless `autoOpen:false`):
```js
{ totals: {year, docs, hoursSaved, savedCents, onTimePct, currency},
  slides: [{ kind, key, params, chart?, ms? }] }
```
`key`/`params` are translated through `t`; if the key is unknown the built-in text `st_<kind>` is used with params derived from `chart`. `chart` per kind:

| kind | chart |
|---|---|
| intro, outro | none |
| volume | `{count}` |
| hoursSaved | `{hours}` |
| money | `{inCents, outCents, currency}` |
| biggest | `{cents, currency, who, date}` (shown in app only, never in the share picture) |
| topSender | `{senders:[{name,count}]}` first = top |
| busiestMonth | `{months:[12 counts], peak:0..11}` |
| onTime | `{pct}` |
| savings | `{cents, currency}` |
| subscriptions | `{removed, added, netCents, currency}` |
| funFact | none (use `params`) |

Unknown kinds render the funFact scene. A Share step is appended after the last slide.
Controls: tap left 30% = previous, rest = next; press and hold = pause; swipe left/right; swipe down or Esc = close; Arrow keys / PageUp/Down / Home / End; `p` pauses. Esc and the close button call `onClose`. Focus moves into the dialog, Tab is trapped, focus returns to the opener on close/destroy. A visually hidden `aria-live` region announces "i of n: text" per slide.
`prefers-reduced-motion`: no autoplay, no motion, numbers and charts show their final state immediately; navigation is manual.
Share: `PFStory.renderShareImage(slides, ticks, {t, lang, locale, totals, year, currency, canvas?}) -> Promise<Blob>` draws 1080x1350 PNG (brand gradient, one card per ticked fact, "Paperflow" footer). Facts (ids) are anonymised totals only: `docs, hours, saved, onTime, busiest, subs`; default ticks `docs,hours,saved,onTime`. No names, no single amounts, no document titles can reach the canvas. The Share button calls `onShare(blob)` (without the option the blob is downloaded as `paperflow-year.png`).
Pure helpers: `initState, reduce, tapZone, swipe, keyAction, durations, shareFacts, normTicks, shareLayout, stackSheets, heat, initials, hue, flowRatio, fmtNum, fmtMoney, monthName`. State machine actions: `next, prev, go, tick, pause, resume, close, reset`.

## 3. PFSplit

`PFSplit.mount(el, {onConfirm(parts), onCancel(), onChange(parts)?, pageThumb(index)->url?, threshold:0.75, data?})`; `getParts()`.

`set(data)` (output of `StackSplit::detect` plus the page list):
```js
{ pages: [{index}], separators: [index], uncertain: n,
  documents: [{from, to, confidence: 0..1 (or 0..100), reasons: ['letterhead','barcode',...]}] }
```
Page `index` values are the ones returned in `parts` (`[{from, to}]`, inclusive, blank separator pages trimmed away). `confidence` and `reasons` of a document describe the cut that starts it. Separators become their own dimmed group with a "dropped" badge. Without `pages` they are derived from the documents.
Interaction: click between two pages adds a cut; click a cut removes (merge); drag a cut to move it (it stops at its neighbours); hover/focus a cut shows confidence and reason chips; solid line = confident, dashed amber = below `threshold`, cyan = added by you. Document cards below show a fan of pages, range, confidence and reasons; hovering a card highlights its pages. Undo (also Ctrl/Cmd+Z), "Back to detected", Cancel, Confirm.
Keyboard: the strip has roving focus. On a gap: Left/Right move to the next gap, Home/End first/last, Enter or Space adds a cut. On a cut (`role="slider"`): Left/Right move it, Delete/Backspace removes it, Enter shows details. Changes are announced in an `aria-live` region.
Pure model: `build, groups, docs, parts, dropped, summary, addCut, removeCut, moveCut, canAdd, canMove, moveRange, clampMove, nearestGap` (immutable, invalid edits return `null`).

Real page images: `mount(el, {pdf: PFSplit.pdfSource({url, assets, fonts})})` renders the pages of the PDF in the browser with the bundled pdf.js (`assets/browser-ocr/pdfjs`), small and lazily (IntersectionObserver + `SP.queue(2)`); without a source the grey placeholders stay. Clicking a page (or Enter) opens an enlarged view (dialog, arrows, Esc). `data.codes` lists the separator-sheet pages so a left-out page can say why (`SP.pageNote`: blank page or separator sheet); the user can keep such a page (`SP.toggleKeep`, it becomes a document of its own) or drop it again. `undoHint:false` hides the line that says where to undo a split.

## CSS classes (all in `css/pf-mega.css`)

Roots: `.pf-mega.pf-mega-sav`, `.pf-mega-story` (fixed overlay, `.is-inline` for in-flow), `.pf-mega.pf-mega-split`.
Savings: `.pf-mega-hero`, `-glow`, `-hero-num`, `-dg`/`-strip` (digits), `-saved`, `-breakdown`, `-donut*`, `-arc`, `-legend`, `-leg`, `-tip`, `-toolbar`, `-grid`, `-scard` (`.is-in`, `.is-out`), `-kchip`, `-conf-{high,medium,low}`, `-evchip`, `-empty`, `-toast`.
Story: `-st-frame` (`data-kind` sets the gradient), `-st-segs`, `-st-seg`, `-st-btn`, `-slide`, `-sl-t`, `-v-<kind>` visuals, `-share-*`, `-fact`, `-st-cta`.
Split: `-sp-strip`, `-pg` (`.is-first`, `.is-blank`, `.is-dropped`, `.is-hl`), `-gap` (`.is-cut`, `.is-unsure`, `.is-manual`, `.show-pop`), `-pop`, `-sp-card`, `-fan`, `-rchip`, `-sp-bar`.
Theming: tokens `--m-*` fall back from `--pf-*` to the Nextcloud variables (`--color-main-background`, `--color-main-text`, `--color-text-maxcontrast`) to plain colours; dark mode follows the Nextcloud theme (`body[data-themes*=dark]`, `html[data-pf-ui-theme=dark]`) or `theme:'dark'`.

## Accessibility

Hero number `role="img"` with the full sentence, digits `aria-hidden`; filter and sort are `aria-pressed` buttons; confidence is text plus bars (not colour only); dismiss and snooze icon buttons have labels; toast has a real Undo button. Story is `role="dialog"` `aria-modal`, focus trap, return focus, per-slide live text, all controls are buttons, share facts are real checkboxes. Splitter cuts are `role="slider"` with `aria-valuemin/max/now/text`, gaps `role="button"` with labels; cut style differs by pattern (solid/dashed) as well as colour. Everything honours `prefers-reduced-motion`; only transform and opacity animate (plus stroke-dasharray on the small donut and ring).

## Translation keys

All visible text comes from `t(key, params)`; the catalogues below (en, de, it in the JS files as `PFSavings.STRINGS`, `PFStory.STRINGS`, `PFSplit.STRINGS`) are ready to be merged into `pf-i18n.js`. Card titles (`titleKey`) and story slide keys (`slide.key`) come from the backend and are the app's to translate.

### PFSavings (sv_*)

| key | English |
|---|---|
| `sv_title` | Savings Finder |
| `sv_hero_pre` | You could save |
| `sv_hero_per` | / year |
| `sv_hero_aria` | You could save {v} per year |
| `sv_hero_none` | Nothing to optimise |
| `sv_hero_ideas` | {n} ideas |
| `sv_hero_idea1` | 1 idea |
| `sv_monthly` | about {v} a month |
| `sv_saved_so_far` | Saved so far |
| `sv_saved_detail` | {n} actions taken |
| `sv_saved_detail1` | 1 action taken |
| `sv_saved_zero` | Nothing saved yet. Start with the biggest idea below. |
| `sv_breakdown` | Where the savings come from |
| `sv_per_year` | per year |
| `sv_share` | {p}% of the total |
| `sv_ideas_n` | {n} ideas |
| `sv_idea_1` | 1 idea |
| `sv_filter_on` | Showing {kind} |
| `sv_filter_clear` | Show all |
| `sv_sort` | Sort |
| `sv_sort_impact` | Biggest first |
| `sv_sort_conf` | Most certain first |
| `sv_yearly` | {v} / year |
| `sv_monthly_short` | {v} / month |
| `sv_evidence` | Based on |
| `sv_doc` | Document {id} |
| `sv_more_docs` | +{n} more |
| `sv_conf` | Confidence |
| `sv_conf_high` | High |
| `sv_conf_medium` | Medium |
| `sv_conf_low` | Low |
| `sv_conf_aria` | {c} confidence |
| `sv_act_cancel` | Cancel with assistant |
| `sv_act_dismiss` | Dismiss |
| `sv_act_snooze` | Snooze |
| `sv_act_switch` | Compare offers |
| `sv_act_review` | Review |
| `sv_act_open` | Open |
| `sv_dismissed` | Dismissed: {title} |
| `sv_snoozed` | Snoozed: {title} |
| `sv_undo` | Undo |
| `sv_empty_title` | Nothing to optimise. Nice! |
| `sv_empty_sub` | Paperflow found no way to cut your costs right now. It keeps looking whenever new documents arrive. |
| `sv_live_count` | {n} ideas, {v} per year |
| `sv_live_none` | No savings ideas |
| `sv_kind_subscription` | Subscriptions |
| `sv_kind_duplicate` | Duplicates |
| `sv_kind_price_increase` | Price increases |
| `sv_kind_insurance` | Insurance |
| `sv_kind_fees` | Fees |
| `sv_kind_energy` | Energy and utilities |
| `sv_kind_unused` | Unused |
| `sv_kind_other` | Other |

### PFStory (st_*)

| key | English |
|---|---|
| `st_aria` | Your paperwork year |
| `st_close` | Close |
| `st_prev` | Previous slide |
| `st_next` | Next slide |
| `st_pause` | Pause |
| `st_play` | Play |
| `st_progress` | Slide {i} of {n} |
| `st_k_intro` | Your Paperwork Year |
| `st_k_volume` | Volume |
| `st_k_hoursSaved` | Time saved |
| `st_k_money` | Money |
| `st_k_biggest` | The big one |
| `st_k_topSender` | Top sender |
| `st_k_busiestMonth` | Busiest month |
| `st_k_onTime` | On time |
| `st_k_savings` | Savings |
| `st_k_subscriptions` | Subscriptions |
| `st_k_funFact` | Fun fact |
| `st_k_outro` | That is a wrap |
| `st_k_share` | Share |
| `st_intro` | Your Paperwork Year {year} |
| `st_volume` | You filed {n} documents |
| `st_hoursSaved` | Paperflow saved you about {h} hours |
| `st_money` | You paid {out} and received {in} |
| `st_biggest` | Your biggest document: {amount} |
| `st_topSender` | {name} wrote to you most: {count} times |
| `st_busiestMonth` | {month} was your busiest month |
| `st_onTime` | You paid {pct}% of your bills on time |
| `st_savings` | You found {amount} in savings |
| `st_subscriptions` | Your subscriptions changed by {delta} a year |
| `st_funFact` | Stacked up, your paperwork would be as tall as {height} |
| `st_outro` | Here is to a lighter year |
| `st_hours_unit` | hours |
| `st_docs_unit` | documents |
| `st_in` | In |
| `st_out` | Out |
| `st_ended` | ended |
| `st_added` | new |
| `st_net` | net per year |
| `st_of_total` | {n} documents |
| `st_peak` | {n} documents |
| `st_share_title` | Share your year |
| `st_share_note` | Only anonymised totals go on the picture. No names, no single amounts, no document titles. |
| `st_share_pick` | Choose what to show |
| `st_share_btn` | Share picture |
| `st_share_back` | Back |
| `st_share_img_alt` | Preview of the picture to share |
| `st_share_none` | Pick at least one fact to share |
| `st_f_docs` | documents filed |
| `st_f_hours` | hours saved |
| `st_f_saved` | found in savings |
| `st_f_onTime` | bills paid on time |
| `st_f_busiest` | busiest month |
| `st_f_subs` | subscriptions ended |
| `st_img_title` | My Paperwork Year |
| `st_img_brand` | Made with Paperflow |
| `st_live_slide` | {i} of {n}: {text} |

### PFSplit (sp_*)

| key | English |
|---|---|
| `sp_title` | Split this stack |
| `sp_hint` | Click between two pages to cut. Drag a cut to move it, click it to remove it. |
| `sp_hint_kb` | Keyboard: arrows move between gaps or move a selected cut, Enter adds a cut, Delete removes it. |
| `sp_strip` | Pages of the scanned stack |
| `sp_page` | Page {n} |
| `sp_page_n` | {n} pages |
| `sp_page_1` | 1 page |
| `sp_pages_range` | Pages {a} to {b} |
| `sp_pages_one` | Page {a} |
| `sp_summary` | {docs} documents · {unsure} uncertain |
| `sp_summary_ok` | {docs} documents |
| `sp_summary_1` | 1 document |
| `sp_summary_1u` | 1 document · 1 uncertain |
| `sp_summary_u` | {docs} documents · 1 uncertain |
| `sp_dropped_n` | {n} blank pages dropped |
| `sp_dropped_1` | 1 blank page dropped |
| `sp_doc` | Document {n} |
| `sp_dropped` | dropped |
| `sp_blank_sep` | Blank separator page |
| `sp_conf_high` | Confident |
| `sp_conf_low` | Uncertain |
| `sp_conf_pct` | {p}% |
| `sp_cut_add` | Add a cut between page {a} and page {b} |
| `sp_cut_value` | Cut between page {a} and page {b}, {conf}. {reasons} Arrow keys move it, Delete removes it. |
| `sp_cut_hint` | Drag to move · click to remove |
| `sp_starts_because` | Starts here because |
| `sp_manual_cut` | You added this cut |
| `sp_reason_letterhead` | new letterhead |
| `sp_reason_blank_page` | blank separator |
| `sp_reason_blank` | blank separator |
| `sp_reason_barcode` | separator code |
| `sp_reason_date_change` | different date |
| `sp_reason_sender_change` | different sender |
| `sp_reason_page_one` | page 1 of a document |
| `sp_reason_invoice_no` | new invoice number |
| `sp_reason_layout` | layout change |
| `sp_reason_manual` | added by you |
| `sp_reason_size` | page size change |
| `sp_added` | Cut added between page {a} and page {b}. {docs} documents. |
| `sp_removed` | Cut removed. {docs} documents. |
| `sp_moved` | Cut moved between page {a} and page {b}. |
| `sp_blocked` | The cut cannot go further. |
| `sp_undo` | Undo |
| `sp_reset` | Back to detected |
| `sp_cancel` | Cancel |
| `sp_confirm` | Split into {n} documents |
| `sp_confirm_1` | Keep as 1 document |
| `sp_confirm_none` | Nothing to split |
| `sp_legend_sure` | Confident cut |
| `sp_legend_unsure` | Uncertain cut |

## Tests and harness

* `node tests/frontend/mega-widgets.test.js` (pure helpers, string parity, used-key check; `run.js` only auto-loads `extra.js`, call `require('./mega-widgets.test.js')(ok)` from there to include it).
* `tests/frontend/harness-mega.html`: open from disk or serve the repo root. Query `?w=savings|story|split &state=full|empty|few|clean|messy &lang= &scheme=dark &thumbs=1 &slide=N &rm=1 &open=0`. `window.H` has the widget, an event log and the fake data.
* Headless check used for the screenshots in `docs/dev/shots/` (not shipped): python3 playwright, Chromium, `file://` URL.
