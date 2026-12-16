# Phone document camera (`/apps/paperflow/scan`)

A standalone full-screen page, not part of the main app shell: it has its own `<head>` so iOS reads the web
manifest, icon and title for **Add to Home Screen**. The browser builds the PDF and uploads it over WebDAV into
the user's inbox; no Nextcloud API route is involved in the upload.

| File | Purpose |
|---|---|
| `appinfo/routes.php` | `scan#index` → `/scan`, `scan#asset` → `/scan/{asset}` (manifest, service worker, icons) |
| `lib/Controller/ScanController.php` | page params and CSP, PWA manifest, service worker, palette PNG icons |
| `templates/scan.php` | blank document (`RENDER_AS_BLANK`), `#pf-scan` data attributes, versioned CSS/JS |
| `js/pf-scan.js` | camera, edge detection, perspective correction, enhancement, review, PDF, WebDAV upload |
| `js/pf-pdfbuild.js` | dependency-free PDF writer used by the scanner (JPEG pages → one PDF) |
| `css/pf-scan.css` | scanner-only layout, dark camera UI, safe-area insets |
| `tests/frontend/scan.test.js` | pure image functions in node (no DOM): warp, detection, enhancement, PDF pieces |

## Page and assets

`GET /apps/paperflow/scan` requires a logged-in user that is allowed to use Paperflow; otherwise it redirects to
the app. `ScanController::index()` passes only public page data:

```
lang, title, uid, inbox, dav, app, scan, manifest, sw, icon, apple, css[], js[], bg
```

`data-requesttoken` is the user's CSRF token (from `TemplateResponse`); every WebDAV request sends it as the
`requesttoken` header, together with the session cookie. The inbox defaults to `Paperflow/Inbox` and is created
with `MKCOL` before the first `PUT`.

Assets are served by the same controller so the PWA works without extra files:

| URL | Content |
|---|---|
| `/scan/manifest.webmanifest` | name/description per language, `start_url`/`scope` = `/scan`, standalone, portrait, icons 192/512 |
| `/scan/sw.js` | network-first page, cache-first versioned `pf-scan.css`, `pf-pdfbuild.js`, `pf-scan.js`; `Service-Worker-Allowed: /apps/paperflow/scan` |
| `/scan/icon-180.png`, `icon-192.png`, `icon-512.png` | base64 palette PNGs generated in `ScanController::ICONS` |

The route requirement on `asset` limits the parameter to those five names; anything else is a 404. Add new
assets to both `ScanController::ASSETS` and the requirement.

CSP (`ScanController::csp()`) merges with the Nextcloud default: own files, `blob:` images (page thumbnails),
`mediastream:`/`blob:` media, worker from `'self'`/`blob:`, same-origin connect for WebDAV. Camera is allowed
with `Feature-Policy` and the modern `Permissions-Policy` header.

## Scanner flow

1. **Camera** (`getUserMedia`, environment facing when available): live edge detection in a worker-free loop,
   manual shutter by default, optional auto-capture when the quad is stable, torch where supported. Both
   shutter modes check detail inside the captured page locally. If the photo may be blurry or there is too
   little detail to judge, the scanner shows the captured frame and offers **Retake** or **Use anyway**.
2. **Adjust**: four draggable corners on the frozen frame, magnifier, rotate, re-detect. *Retake* removes the page
   and remembers its slot (`insertAt`), so the new shot goes back in the same position instead of at the end.
3. **Review**: thumbnails, drag to reorder, per-page rotate/delete/edit, look (colour / greyscale / black & white),
   auto-rotate, file name.
4. **Save**: pages are re-warped with a 5 % inset (`warp(..., inset)`), encoded as JPEG, written into one PDF by
   `PFPdf.build`, then `PUT` to `<dav>/<inbox>/<name>.pdf` with `If-None-Match: *` (never overwrites).

The screen state machine is `camera → editor → camera/review`, with `prevScreen` so closing an editor opened from
the review returns to the review. `V.App` and `V.boot` are exported; the UI boots only when `#pf-scan` exists.

## Strings

The scanner page loads **only** `pf-scan.js` and `pf-pdfbuild.js`, so its English/German/Italian strings live in
the `STR` table inside `pf-scan.js`. `V.L(key, params)` also checks `window.PFStrings[lang]['scan_' + key]` when
that object exists (embedding/tests); otherwise the built-in table wins. There is no runtime merge with
`pf-i18n.js` — the main app and the scanner are separate documents.

## Tests and manual check

```sh
node tests/frontend/scan.test.js       # pure image/PDF functions
php tests/run.php                      # domain tests, including PDF building pieces
```

Manual, in a container (`bin/deploy-local.sh nc-paperflow35`):

```sh
curl -u user:pass -o /dev/null -w '%{http_code}\n' https://<host>/apps/paperflow/scan
curl -u user:pass https://<host>/apps/paperflow/scan/manifest.webmanifest
```

Then open the page on a phone (or Chrome with a fake camera), take a page, keep it, save, and check that the PDF
appears in `Paperflow/Inbox` (Files app or WebDAV `PROPFIND`). The scanner needs HTTPS (or localhost) for
`getUserMedia`.
