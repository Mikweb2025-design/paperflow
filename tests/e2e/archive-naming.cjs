/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const { chromium } = require('playwright');

const base = process.env.PF_ARCHIVE_TEST_URL;
const container = process.env.PF_ARCHIVE_TEST_CONTAINER;
const password = process.env.NEXTCLOUD_ADMIN_PASSWORD;
const user = 'archiveproof';
const inbox = 'Paperflow/Inbox';
const archive = 'Paperflow/Archive';
const fixture = name => fs.readFileSync(path.join(__dirname, '../fixtures/ocr', name));

function davUrl(file) {
  return base + '/remote.php/dav/files/' + user + '/' + file.split('/').map(encodeURIComponent).join('/');
}

async function textPdf(lines) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  lines.forEach((text, index) => page.drawText(text, { x: 40, y: 755 - 30 * index, font, size: 13 }));
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

test('Archive naming on an isolated Nextcloud', async t => {
  assert(base && container && password, 'start the disposable Nextcloud with tests/e2e/run-archive-naming.sh');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'en-US' });
  const app = base + '/apps/paperflow/';

  await page.goto(base + '/login');
  await page.locator('#user').fill(user);
  await page.locator('#password').fill(password);
  await page.locator('form button[type=submit], form input[type=submit]').first().click();
  await page.waitForURL(url => !url.pathname.endsWith('/login'));
  await page.goto(app + '#settings');
  await page.locator('.pf-settings-save button').waitFor();

  const api = (method, route, body) => page.evaluate(([m, r, b]) => PF.api(m, r, b), [method, route, body]);
  const headers = { requesttoken: await page.evaluate(() => PF.token()), 'OCS-APIRequest': 'true' };
  const setSettings = settings => api('POST', '/api/settings', settings);
  const setMode = ocr_import_mode => api('POST', '/admin/config', { ocr_import_mode });
  const saveRule = (name, field, op, value, actions) => api('POST', '/api/rules', { name, conditions: [{ field, op, value }], actions });

  async function findDocument(matches) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const { docs } = await api('GET', '/api/docs?status=filed,review,error');
      const document = docs.find(matches);
      if (document) return document;
      await delay(500);
    }
    assert.fail('upload did not reach Paperflow processing');
  }

  async function putInbox(name, buffer) {
    const response = await page.request.put(davUrl(inbox + '/' + name), {
      data: buffer, headers: { ...headers, 'Content-Type': 'application/pdf', 'If-None-Match': '*' },
    });
    assert.equal(response.status(), 201, 'WebDAV accepts the original upload');
  }

  async function processInbox() {
    await api('POST', '/api/process', { limit: 10 });
  }

  async function file(document) {
    assert(['review', 'filed'].includes(document.status), document.error || 'document is ready to file');
    const filed = document.status === 'review' ? await api('POST', `/api/doc/${document.id}/accept`, {}) : document;
    assert.equal(filed.status, 'filed');
    const downloaded = await page.request.get(davUrl(filed.path));
    assert.equal(downloaded.status(), 200, 'the archived file exists at its reported path');
    return filed;
  }

  async function reviewPreview(document) {
    assert.equal(document.status, 'review');
    await page.goto(app + '?archive-preview=' + document.id + '#review');
    return page.locator('.pf-rcard[aria-label=' + JSON.stringify(document.original) + '] .pf-dest').textContent();
  }

  async function browserUpload(file) {
    await page.goto(app + '?archive-upload=' + encodeURIComponent(file.name) + '#inbox');
    const label = await page.evaluate(() => PF.t('upload'));
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('#pf-main').getByRole('button', { name: label, exact: true }).first().click(),
    ]);
    const [accepted] = await Promise.all([
      page.waitForResponse(response => /\/api\/ocr\/imports\/[a-f0-9]{32}\/accept$/.test(response.url())
        && response.request().method() === 'POST' && response.ok(), { timeout: 90000 }),
      chooser.setFiles(file),
    ]);
    return { importId: accepted.url().split('/').at(-2), receipt: await accepted.json() };
  }

  async function serverUpload(file) {
    const staged = await page.request.post(app + 'api/ocr/imports', { headers, multipart: { flow: 'direct', file } });
    assert.equal(staged.status(), 200, 'server OCR upload stages the source');
    const session = await staged.json();
    assert.equal(session.directMode, 'server');
    const route = '/api/ocr/imports/' + session.id;
    const { latest: attempt } = await api('POST', route + '/server', { force: true });
    assert.match(session.id, /^[a-f0-9]{32}$/);
    assert.match(attempt, /^[a-f0-9]{16}$/);
    // Run the queued worker in the disposable container so the test does not depend on cron timing.
    execFileSync('docker', ['exec', '-u', 'www-data', '-e', 'PF_IMPORT=' + session.id, '-e', 'PF_ATTEMPT=' + attempt,
      container, 'php', '-r', 'require "/var/www/html/lib/base.php"; \\OC::$server->get(\\OCA\\Paperflow\\Service\\OcrImports::class)->execute("archiveproof", getenv("PF_IMPORT"), getenv("PF_ATTEMPT"));'],
    { timeout: 90000 });
    const state = await api('GET', route);
    const candidate = state.attempts[attempt];
    assert(['succeeded', 'needs_review'].includes(candidate.status), candidate.error || 'server OCR returned a candidate');
    const receipt = await api('POST', route + '/accept', { attempt, confirmed: false });
    assert.deepEqual(await api('POST', route + '/accept', { attempt, confirmed: false }), receipt, 'retry returns the same accepted file');
    await processInbox();
    return { importId: session.id, receipt };
  }

  await setSettings({ autofile: false, instant: false, inbox });
  await t.test('Settings preview shows a sample title', async () => {
    await setSettings({ namePattern: '{date}' });
    await page.reload();
    const preview = page.locator('.pf-settings .pf-dest');
    const before = await preview.textContent();
    const label = await page.evaluate(() => PF.t('set_name'));
    await page.getByText(label, { exact: true }).locator('..').locator('input').fill('{date} {title}');
    assert.notEqual(await preview.textContent(), before, 'adding the title changes the settings example');
  });

  const invoice = await textPdf(['Musterwerk GmbH', 'Rechnung Nr. RR-2026-0417', 'Rechnungsdatum: 03.11.2026',
    'Betreff: Rahmenbestellung November', 'Gesamtbetrag: 186,35 EUR', 'Referenz: fiktives Dokument zur Archivpruefung']);
  await t.test('An extracted title and the other invoice fields reach the archive', async t => {
    await setSettings({ namePattern: '{date} {correspondent} {type} {amount} {invoice} {title} {tag}', folderPattern: archive + '/{year}/{type}' });
    await saveRule('Title rule', 'title', 'contains', 'Rahmenbestellung', [{ action: 'tag', value: 'TitleRule' }]);
    await putInbox('invoice.pdf', invoice);
    await processInbox();
    const document = await findDocument(doc => doc.original === 'invoice.pdf');
    const preview = await reviewPreview(document);
    const archived = await file(document);
    await t.test('archive name contains the extracted fields and title-rule tag', () => {
      assert.equal(archived.path, '/' + archive + '/2026/Invoices/2026-11-03 Musterwerk GmbH Invoice 186.35 EUR RR-2026-0417 Rahmenbestellung November TitleRule.pdf');
    });
    await t.test('review preview agrees with the archive path', () => assert.equal(preview, archived.path));
  });

  await t.test('Review preview uses the filename and folder selected by a rule', async () => {
    await setSettings({ namePattern: '{original}', folderPattern: archive + '/{year}/{type}' });
    await saveRule('Rule override', 'filename', 'is', 'rule-override.pdf', [
      { action: 'name', value: 'Rule file {title}' }, { action: 'folder', value: archive + '/Rule folder' },
    ]);
    await putInbox('rule-override.pdf', invoice);
    await processInbox();
    const document = await findDocument(doc => doc.original === 'rule-override.pdf');
    const preview = await reviewPreview(document);
    const archived = await file(document);
    assert.equal(archived.path, '/' + archive + '/Rule folder/Rule file Rahmenbestellung November.pdf');
    assert.equal(preview, archived.path);
  });

  await t.test('Review preview uses the capture year when the document date is missing', async () => {
    await setSettings({ namePattern: '{original}', folderPattern: archive + '/{year}/{type}' });
    const buffer = await textPdf(['Eine Mitteilung', 'Dieser synthetische Beleg hat absichtlich kein Belegdatum.']);
    await putInbox('undated.pdf', buffer);
    await processInbox();
    const document = await findDocument(doc => doc.original === 'undated.pdf');
    assert.equal(document.date, null);
    const preview = await reviewPreview(document);
    const archived = await file(document);
    const year = new Date(document.created * 1000).getUTCFullYear();
    assert.match(archived.path, new RegExp('/Archive/' + year + '/'));
    assert.equal(preview, archived.path);
  });

  await setSettings({ namePattern: '{original}', folderPattern: archive + '/{original}' });
  for (const [mode, fixtureName, mimeType] of [
    ['browser', 'image.pdf', 'application/pdf'], ['browser', 'image.png', 'image/png'],
    ['server', 'image.pdf', 'application/pdf'], ['server', 'image.png', 'image/png'],
  ]) {
    const extension = path.extname(fixtureName);
    const stem = mode + '-ocr-' + extension.slice(1);
    const name = stem + extension;
    await t.test(`${mode} OCR preserves the ${extension.slice(1).toUpperCase()} upload name`, async t => {
      await setMode(mode);
      await saveRule(stem + ' exact', 'filename', 'is', name, [{ action: 'tag', value: stem + ' exact' }]);
      await saveRule(stem + ' prefix', 'filename', 'starts', stem, [{ action: 'tag', value: stem + ' prefix' }]);
      const buffer = fixture(fixtureName);
      const upload = mode === 'browser' ? browserUpload : serverUpload;
      const { importId, receipt } = await upload({ name, mimeType, buffer });
      const document = await findDocument(doc => doc.fileId === receipt.fileId);
      assert.equal(document.fields.ocrImport.source, mode);
      const archived = await file(document);
      await t.test('document metadata retains the exact uploaded name', () => assert.equal(archived.original, name));
      await t.test('archive filename is based on the upload and keeps the PDF extension', () => assert.equal(archived.name, stem + '.pdf'));
      await t.test('archive folder is based on the upload name', () => assert.equal(path.posix.dirname(archived.path), '/' + archive + '/' + stem));
      await t.test('filename rules see the upload name and its original extension', () => {
        assert(document.tags.includes(stem + ' prefix'), 'the prefix rule matches the upload');
        assert(document.tags.includes(stem + ' exact'), 'the exact rule matches the upload');
      });
      await t.test('the original remains retrievable byte for byte', async () => {
        const preserved = await page.request.get(davUrl('Paperflow Originals/' + importId + '-' + name));
        assert.equal(preserved.status(), 200);
        assert.deepEqual(await preserved.body(), buffer);
      });
    });
  }

  await t.test('A direct WebDAV upload retains its name after background OCR', async () => {
    const name = 'background.pdf';
    await saveRule('Background original filename', 'filename', 'is', name, [{ action: 'tag', value: 'Exact background filename' }]);
    await putInbox(name, fixture('image.pdf'));
    await processInbox();
    const document = await findDocument(doc => doc.original === name);
    assert.equal(document.fields.ocr, true);
    const archived = await file(document);
    assert.equal(archived.path, '/' + archive + '/background/background.pdf');
    assert(document.tags.includes('Exact background filename'));
  });

  await t.test('Instant processing can OCR and file a completed WebDAV upload', async () => {
    await setSettings({ instant: true });
    const name = 'instant.pdf';
    await putInbox(name, fixture('image.pdf'));
    const document = await findDocument(doc => doc.original === name);
    const archived = await file(document);
    assert.equal(document.fields.ocr, true);
    assert.equal(archived.path, '/' + archive + '/instant/instant.pdf');
  });
});
