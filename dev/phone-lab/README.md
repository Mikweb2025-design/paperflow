# Local phone scanner lab

This is a separate **tool-free** Nextcloud for testing phone capture → browser OCR → text review → searchable PDF → Paperflow document review. It does not expose the data volumes of the older localhost OCR labs, and it does not modify Hetzner. The Nextcloud and Caddy image digests are pinned in `compose.yaml`. Both the normal app and this scanner use the same mounted app checkout.

## Start from the repository root

Prerequisites: Docker Engine/Compose with authorized socket access, Python 3, Node 22+, installed locked Composer dependencies and local browser assets. Prepare assets with `npm ci --ignore-scripts && node bin/build-browser-ocr-assets.mjs` as described in the existing OCR lab. No system OCR tools or host trust-store changes are needed.

```sh
python3 dev/phone-lab/start.py
# Or explicitly choose this computer's private LAN IPv4:
python3 dev/phone-lab/start.py --ip "$PAPERFLOW_LAB_IP"
```

The command generates random credentials in ignored, mode-0600 `.env` and `.local/phone-login.txt`. Sign in with the normal scanner test account `phonescan`. Use `phoneadmin` for lab administration. Keep those files private. No password, session token or signed login link is encoded in the QR code. Existing credentials and Docker volumes are preserved on restart. The script starts the processor/cleanup cron after the app has been enabled/upgraded. It requires the Docker context named `default`.

The scanner is at `https://<private-IP>:18443/apps/paperflow/scan`. Nextcloud itself also listens on **loopback only** at `http://127.0.0.1:18090`. A public-certificate setup page listens on the chosen **private IPv4 only** at `http://<private-IP>:18091/`; it contains no credentials. Open `.local/public/certificate-setup-qr.svg` on the computer and scan it with the phone. The regular scanner QR is `.local/public/scanner-qr.svg` and is rendered in Settings → Scanning → Phone scanner.

The phone must be on the same LAN; guest Wi-Fi/client isolation and host firewall policy may block access. No router port forwarding, public tunnel or wildcard host binding is used. Do not disable your firewall. If the private address changes, rerun with the new IP and refresh the settings/QR. A DHCP reservation can keep the address stable. Stop before changing networks if LAN exposure is no longer wanted.

## iPhone: trust this local lab, then add a Home-screen shortcut

1. Open the public setup page from the QR code in Safari and download its **public** CA certificate. Compare its SHA-256 fingerprint with `.local/phone-login.txt` on this computer before trusting it.
2. In Settings → General → VPN & Device Management, install the downloaded certificate profile.
3. In Settings → General → About → Certificate Trust Settings, explicitly enable trust for this local Caddy root. Installation alone does not enable TLS trust; see [Apple's instructions](https://support.apple.com/en-us/102390).
4. Open the setup page's HTTPS scanner link. Sign in as `phonescan` using the private login file, then allow camera access. Do not bypass an HTTPS certificate warning. Caddy renews its leaf certificates automatically; the CA remains in a dedicated Docker volume.
5. In Safari use Share → Add to Home Screen, enabling “Open as Web App” when offered. Start the scanner from that icon. See [Apple's Home-screen instructions](https://support.apple.com/de-de/guide/iphone/iphea86e5236/ios).
6. Photograph or choose photos, adjust corners/rotation/page order, leave browser OCR enabled, select German or English, and choose **Recognise text and review**. Inspect each page and its PDF. Only **Save searchable PDF for review** uploads the captured original and chosen result. Incomplete results require a separate acknowledgement. Open Paperflow to review document fields before filing.

Remove this test root profile after testing. No CA private key is exported and the setup command never installs trust on the computer or phone. The public bootstrap page is HTTP solely to deliver setup instructions and a public certificate; authentication and documents use HTTPS. For a permanent HTTPS Nextcloud with an already trusted certificate, this lab certificate setup is unnecessary.

The iOS Home-screen installation, camera behavior, crop quality, model memory limits and suspend/resume must still be checked on the actual phone. This is a foreground web app with network access for assets and upload, not a native app or a durable offline delivery queue. iOS receiving files from another app's Share menu is not supplied by this shortcut.

## Verify and stop

```sh
node tests/frontend/scan-ocr.test.js
node tests/frontend/scan-ui.test.js
node tests/frontend/scanning-link.test.js
node tests/frontend/phone-qr.test.js
PF_OCR_EVIDENCE_DIR=dev/phone-lab/.local/evidence node tests/frontend/ocr-real.test.js
python3 dev/phone-lab/check-http.py

docker --context default compose -f dev/phone-lab/compose.yaml stop
```

The HTTP check uses **CA verification**, a fresh synthetic test account, both actual OCR-produced pages and the real staged-acceptance/processor APIs. It verifies tool absence as the app's `www-data`, immutable original bytes, one accepted document, selected output bytes, full text and invoice fields. It deliberately enables automatic filing at a zero confidence threshold and checks that scanner provenance still enforces document review without duplicate/stack interference. The generated synthetic account remains for inspection; it is not the phone's login account.

A stopped lab retains data and its CA. Avoid `down -v` unless you intentionally want to erase this lab's data and CA; doing so also invalidates the previously installed phone certificate. The older 18087/18088 labs have independent volumes and remain loopback-only.

For the design and trust boundaries, see [Caddy HTTPS](https://caddyserver.com/docs/automatic-https), [default SNI for IP clients](https://caddyserver.com/docs/caddyfile/options#default-sni) and [Nextcloud reverse-proxy settings](https://docs.nextcloud.com/server/stable/admin_manual/configuration_server/reverse_proxy_configuration.html).

Optional source-range coverage for the new scanner orchestrator (keep raw output local):

```sh
NODE_V8_COVERAGE=dev/phone-lab/.local/coverage-js node tests/frontend/scan-ocr.test.js
python3 dev/phone-lab/coverage.py
```

This reports V8 executable ranges including the UMD export wrapper, records the source hash and lists uncovered offsets. It is not a branch percentage and does not establish OCR accuracy. Remove old raw coverage before measuring changed source, since this small report merges all files in that folder.
