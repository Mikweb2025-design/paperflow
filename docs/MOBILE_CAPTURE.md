# Scanning settings and mobile capture

Release candidate 0.6.1, integrating upstream 0.5.1. An earlier build passed the German OCR device probe on physical iPadOS 26.6. Physical-device acceptance of 0.6.1, real-camera end-to-end quality and Android remain separate checks.

## Current interface and device check

Browser OCR now lives in Settings → Scanning beside stack splitting, the phone scanner and sharing. The redundant Extensions tab and normal demo-upload page are removed. `#settings/extensions`, `#modules/browser_ocr` and the non-embedded `/ocr` URL lead to Scanning. Synthetic examples remain test fixtures; the product offers ordinary document import and a separate device check.

The toggle retains the existing owner preference and administrator restriction. It is not proof of device support. The card reports prerequisites, unchecked/checking/passed/failed status and server PDF/image capabilities separately. A device check is specific to the selected language and current page session, expires after ten minutes, and runs before browser recognition if needed. It generates a small raster PDF, uses the real PDF renderer and Tesseract worker, creates a PDF and independently re-reads its text. Nothing is uploaded or placed in the inbox. Missing APIs, worker/model/render failures and incorrect probe output do not become success. Failed browser processing preserves the existing explicit server fallback.

Passing the small probe does not establish accuracy or memory capacity for every user document. Each imported document retains its own page checks and review rules. The model is loaded only for an explicit check or browser import, not ordinary settings navigation.

## iOS: receiving and sending are different capabilities

The installed web app cannot currently rely on Safari/iOS acting as a Web Share Target. This does not prevent scanning in the browser, selecting an existing photo/PDF there, or sending a file through a native Nextcloud client. A native iOS share extension is a different integration from `navigator.share()` (sending out of a website).

Primary references checked:

- [MDN compatibility data](https://github.com/mdn/browser-compat-data/blob/main/manifests/webapp/share_target.json): Safari has no share_target support and iOS Safari mirrors it.
- [Apple: scan documents in Notes or Files](https://support.apple.com/en-ie/108963): automatic capture, adjustable corners, multiple pages and saving.
- [Apple: third-party storage in Files](https://support.apple.com/en-us/102238): storage providers must be installed/configured and enabled in Files.
- [Nextcloud: native iOS scanning and text recognition](https://nextcloud.com/blog/take-your-home-office-anywhere-with-nextcloud-coherence-for-ios-text-recognition-for-scanned-files-and-more/): official historical feature documentation, not a verification of the currently installed app on a user's phone.

An existing scan need not be photographed again. Save or upload its PDF through native Nextcloud or the configured Nextcloud Files location into `Paperflow/Inbox`. For new paper, try the native Nextcloud scanner or Apple's Files scanner. Confirm the actual resulting PDF has an encoded searchable text layer; detecting text on screen is not proof that it was embedded in the saved file.

## Browser capture versus native capture

| Capability | Current Paperflow browser code | Native capture / remaining proof |
|---|---|---|
| Camera and document borders | Live edge detection and stable-frame capture | Test actual device/camera behavior; no parity claim with FairScan. |
| Crop and straighten | Manual corners and perspective warp | Native OS document scanning is a strong candidate for capture quality; compare actual scans. |
| Image cleanup and pages | Enhancement, rotation, page ordering and multi-page PDF | Native Nextcloud/OS scanner can supply the capture front end. |
| OCR | Integrated foreground Browser OCR in the phone scanner, with per-page text/PDF review and explicit saving; server/comparison remains in ordinary import | Tool-free hosting works with the bundled client worker. Limits: five pages / 50 MiB. Shared-file uploads do not automatically run this scanner OCR flow. |
| System share menu | Installed supporting Android browser via share_target | iOS needs a native app/share extension or the Files/Nextcloud route. |
| Reliable offline-to-online delivery | Current foreground upload/retry; not a durable native queue | A persistent local queue, secure credentials and background retry need explicit design and device tests. |
| Review, classification, reminders | Shared server processing and review | Keep this business logic on the server across all capture clients. |

## Recommended sequence (proposal, not implemented native work)

1. Test one actual scan from the current Nextcloud iOS app: page quality/crop, exported text layer, destination `Paperflow/Inbox`, full-text extraction and Review. Use the existing native client before building another one.
2. Compare the same physical page with the browser scanner on the same phone; include skew, shadows, small receipt text, multiple pages and a network interruption. Keep capture quality separate from OCR accuracy.
3. If the native client does not meet the capture/share/retry requirements, build a small native capture client: OS document scanner, on-device OCR and searchable-PDF creation, native sharing extension, secure Nextcloud authentication, persistent upload queue and duplicate protection. A web wrapper alone does not provide these native features. Reuse classification/review/calendar behavior on the Nextcloud side.
4. Add notification preferences to the reviewed workflow; verify each delivery channel independently.

Apple provides [VisionKit document capture](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller) and [native share extensions](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html). Capturing an image, recognising text and embedding that text in a PDF are separate responsibilities. An iOS app build/release also needs Apple tooling/signing and real-device acceptance; no implementation effort estimate is asserted here.

## Review and follow-up

Intended flow: capture/import → crop/quality and OCR → protected upload → document/data review → confirmed filing → optional deadline/reminder actions. Scanner OCR acceptance persists `reviewRequired=true`: the normal processor must keep that document in Review, even with automatic filing or an automatic-filing rule enabled. Ordinary imports retain their existing policy. The protected original is the scanner-generated PDF after crop/enhancement, not every raw camera frame.

`Reminders` already uses the Nextcloud notification manager; `Calendar` creates/updates a private Paperflow calendar event for a document deadline when enabled. The calendar write is part of filing. iOS can synchronise Nextcloud calendars through [CalDAV](https://docs.nextcloud.com/server/stable/user_manual/en/groupware/sync_ios.html). Their code existing is not evidence that the user's account/calendar/delivery is configured. E-mail deadline reminders are not the same as the existing e-mail option for sending document-sharing links; a dedicated reminder channel remains separate work. No reminder, e-mail or calendar entry was sent for this investigation.

## Verification

- Browser capability state tests: API prerequisites, unsupported devices, per-language state, concurrent deduplication, expiry, failure and retry.
- Real bundled WASM test includes the generated device probe and independent output-text read, plus existing mixed/hidden/rotated fixtures.
- Navigation tests ensure legacy URLs resolve to Scanning; normal module navigation no longer exposes demo-upload actions.
- Scanner image tests cover the existing pure crop/warp/detection functions. This is not a real-camera quality proof.
- `dev/ocr-lab/check-scanning.py`: ten read-only local HTTP checks of the PWA manifest, icons, worker scope and multipart share target. No Android installation is inferred from them.
- Before the desktop update, the real in-app browser showed a passed German probe, toggle-off behavior retaining server availability, and a separate unchecked English status. After the update, the layout and reset-to-unchecked state were observed. A repeated click was rejected by automatic approval review because desktop control could not isolate the embedded browser from the surrounding conversation. That last UI repeat is not claimed as passed.

## Integrated scanner OCR (0.6.0)

The scanner reuses the existing module permission, actual language-specific device probe, isolated OCR worker, staged original/result validation and idempotent acceptance API. Heavy models are loaded only after recognition starts. Each captured page produces text for review; a blank/incomplete result cannot silently become a searchable success. There is no automatic image-only save after a worker failure or cancellation. Pages remain available for retry; image-only saving is an explicit separate choice. Network failure while saving retains the stage/candidate identity, and retry resolves a durable accepted receipt.

A configured `paperflow_phone_scan_url` system setting supplies a credential-free HTTPS destination for the settings QR. Without it the current HTTPS, non-loopback origin is used. HTTP/localhost addresses are shown with setup guidance and no misleading phone QR. See the [isolated LAN HTTPS lab](../dev/phone-lab/README.md) for private-IP binding, QR setup, iOS trust and Home-screen steps.

New checks include scanner workflow failure/confirmation/retry cases, real DOM handlers, QR destination/decode checks and actual two-page JPEG PDF → WASM OCR → independent PDF text extraction. The LAN HTTP acceptance verifies the ordinary processor, selected PDF identity and invoice fields in a no-tools container. A physical phone and the full desktop browser interaction remain separate acceptance cases; jsdom and Node WASM are not Safari compatibility proofs.
