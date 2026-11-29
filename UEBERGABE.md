# Passaggio di consegne — Paperflow (aggiornato 2026-11-29)

## Stato: lavori in sospeso completati

Il lavoro rimasto aperto era la **fotocamera per documenti** (`/apps/paperflow/scan`): controller, template e
script esistevano, ma le rotte non erano registrate e il template non era versionato.

Fatto:

- Rotte `scan#index` (`/scan`) e `scan#asset` (`/scan/{asset}`, solo manifest, service worker e icone) in
  `appinfo/routes.php`.
- `templates/scan.php` aggiunto al repository.
- Correzioni in `js/pf-scan.js`: la pagina "Rifai" reinserisce lo scatto nello stesso posto (`addPage`/`insertAt`),
  `-webkit-clip-path` per Safari, stringhe `scan_*` opzionali da `PFStrings`.
- Duplicati (`dupOf`): esclusi da panoramica, widget scadenze, promemoria e insights, con avviso nella scheda di
  revisione e azione "non è un duplicato" (già presente nell'API).
- Documentazione tecnica in `docs/dev/scanner.md`.

Verifiche:

- `php tests/run.php`: 107 test, 1127 controlli, 0 errori.
- `node tests/frontend/run.js`, `scan.test.js`, `qr.test.js`: tutti verdi.
- Docker (Nextcloud 35): pagina, manifest, service worker e icone rispondono; test browser con fotocamera finta:
  scatto → ritaglio → PDF → upload in `Paperflow/Inbox` riuscito; "Rifai" reinserisce la pagina al suo posto.

## Da fare

- OCR sul server live: `ocrmypdf`/`tesseract` non sono installati nel container AIO. L'app funziona con i PDF
  digitali; per le scansioni serve un'immagine AIO personalizzata o l'installazione dei pacchetti (non
  persistente dopo un aggiornamento).
- Eventuale pubblicazione della release GitHub (pack in `dist/`).
