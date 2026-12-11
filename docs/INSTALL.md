# Installing Paperflow

Paperflow is a Nextcloud app (Nextcloud 31 to 35, PHP 8.1+). It works without any extra software, but it reads
scans and photos only when OCR tools are installed on the server.
PDFs which already have an OCR text layer can be read without those tools by
the packaged PHP parser, including supported Unicode/CID fonts and ToUnicode maps.
See [PDF text-layer proof](PDF_TEXT_PROOF.md) for the local test and its limits.

## 1. Install the app

* From the Nextcloud App Store: *Apps → Files / Office & text → Paperflow → Download and enable*, or
* from a release: unpack `paperflow-<version>.tar.gz` into `custom_apps/` (or `apps/`) and run
  `sudo -u www-data php occ app:enable paperflow`.

Background jobs should run with **Cron** (Administration settings → Basic settings). Paperflow checks the
inboxes every 5 minutes and picks up new files right after they arrive (a queued job per upload).

## 2. Install the text recognition tools (recommended)

| Level | What is read | Needs |
|---|---|---|
| basic | supported PDF text layers, including Unicode/CID fonts; image-only files by file name | packaged PHP dependencies |
| text | every digital PDF, preview images, highlight boxes | `poppler-utils` |
| full | also scanned PDFs (made searchable), JPG/PNG/HEIC photos | `poppler-utils`, `ocrmypdf`, `tesseract-ocr` (+ `deu`, `ita`, `eng`) |

The admin page (*Administration settings → Paperflow*) shows what was found and the install commands.

Source checkouts require `composer install --no-dev --prefer-dist --no-scripts
--optimize-autoloader` before running or packing the app. A built app archive
must contain `vendor/` and its license notices; the Nextcloud server does not
need Composer. Runtime extensions: iconv, mbstring and zlib.

### Debian / Ubuntu

```sh
sudo apt-get install -y poppler-utils ocrmypdf tesseract-ocr tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng libheif-examples
```

### Official Docker image (`nextcloud:*`)

The image is Debian based. Install into the running container (repeat after an image update, or build your own image):

```sh
docker exec -u 0 <nextcloud-container> sh -c "apt-get update && apt-get install -y --no-install-recommends \
  poppler-utils ocrmypdf tesseract-ocr tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng libheif-examples"
```

A permanent `Dockerfile`:

```dockerfile
FROM nextcloud:35
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ocrmypdf \
    tesseract-ocr tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng libheif-examples && rm -rf /var/lib/apt/lists/*
```

### Alpine (e.g. `nextcloud:*-fpm-alpine`)

```sh
apk add poppler-utils tesseract-ocr tesseract-ocr-data-deu tesseract-ocr-data-ita ocrmypdf
```

PHP needs `proc_open` (not in `disable_functions`). Tools in unusual places can be set on the admin page.

## 3. Optional: Nextcloud AI

If a TaskProcessing provider is installed (e.g. *Nextcloud Assistant* with a local or external model), the admin can
enable OCR through it, the refinement of uncertain fields and the phrasing of answers. All three are **off by default**.
Only the extracted text (or, for OCR, the image) is sent, and only to the provider configured in this Nextcloud.

## 4. Phone

* Point the Nextcloud mobile app's **auto upload** of a scan folder at `/Paperflow/Inbox`, or
* open `https://<your-cloud>/apps/paperflow/scan` on the phone and add it to the home screen: the built-in document
  camera finds the page edges, straightens the page, builds a PDF and drops it into the inbox.

## occ commands

```sh
sudo -u www-data php occ paperflow:status [user]       # tools found, documents of a user
sudo -u www-data php occ paperflow:process [user] [--remind]   # process the inbox now, send due reminders
```
