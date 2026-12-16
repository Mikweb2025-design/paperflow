/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { PDFDocument, StandardFonts } = require('pdf-lib');

test('Custom type colours, base type and financial capabilities on real Nextcloud', async t => {
 const base = process.env.PF_TYPES_TEST_URL;
 assert(base && process.env.PF_TYPES_TEST_USER && process.env.PF_TYPES_TEST_PASSWORD, 'use a disposable Nextcloud');
 const browser = await chromium.launch(); t.after(() => browser.close());
 const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(20000);
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 await page.goto(base + '/login');
 await page.locator('#user').fill(process.env.PF_TYPES_TEST_USER);
 await page.locator('#password').fill(process.env.PF_TYPES_TEST_PASSWORD);
 await page.locator('form button[type=submit]').click(); await page.waitForURL(u => !u.pathname.endsWith('/login'));
 const app = base + '/apps/paperflow/';
 await page.goto(app + '#settings'); await page.locator('.pf-settings-save button').waitFor();
 const api = (method, route, body) => page.evaluate(([m, r, b]) => PF.api(m, r, b), [method, route, body]);
 const text = key => page.evaluate(key => PF.t(key), key);
 await page.getByRole('button', { name: await text('ty_add'), exact: true }).click();
 async function checkColours() {
  const colours = await page.locator('.pf-ty-sw').evaluateAll(nodes => nodes.map(n => ({ actual: getComputedStyle(n).backgroundColor, expected: n.style.getPropertyValue('--c') })));
  assert.equal(colours.length, 8);
  for (const c of colours) {
   const rgb = 'rgb(' + [1, 3, 5].map(i => parseInt(c.expected.slice(i, i + 2), 16)).join(', ') + ')';
   assert.equal(c.actual, rgb, 'Nextcloud theme must not hide a colour swatch');
  }
 }
 await checkColours();
 const form = page.locator('.pf-ty-form');
 const label = 'Wartungsrechnung';
 await form.getByRole('textbox', { name: await text('ty_name'), exact: true }).fill(label);
 await form.getByRole('combobox', { name: await text('ty_base'), exact: true }).selectOption('invoice');
 await form.locator('input[type=checkbox]').check();
 await form.locator('button[type=submit]').click(); await form.waitFor({ state: 'hidden' });
 const type = (await api('GET', '/api/types')).types.find(type => type.label === label);
 assert.equal(type.baseType, 'invoice');
 await page.getByRole('button', { name: await page.evaluate(label => PF.t('ty_edit_x', { name: label }), label), exact: true }).click();
 await checkColours();
 await page.locator('.pf-ty-sw').nth(2).click();
 await page.locator('.pf-ty-form button[type=submit]').click(); await page.locator('.pf-ty-form').waitFor({ state: 'hidden' });
 assert.equal((await api('GET', '/api/types')).types.find(t => t.key === type.key).color, '#9333ea');
 assert.deepEqual((await api('GET', '/api/docs')).docs, [], 'use an empty disposable test account');
 await api('POST', '/api/settings', { autofile: false, instant: false, onboarded: true });
 const { today } = await api('GET', '/api/inbox');
 const now = new Date(today + 'T12:00:00Z');
 const dates = [-2, -1, 0].map(offset => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 10));
 const yearTotal = dates.filter(date => date.startsWith(today.slice(0, 4))).length * 10000;
 const user = encodeURIComponent(process.env.PF_TYPES_TEST_USER);
 const headers = { requesttoken: await page.evaluate(() => PF.token()), 'OCS-APIRequest': 'true', 'Content-Type': 'application/pdf' };
 for (const [index, date] of dates.entries()) {
  const pdf = await PDFDocument.create();
  const sheet = pdf.addPage();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  ['Example Services GmbH', 'Rechnung', 'Rechnungsnummer INV-' + index, 'Rechnungsdatum ' + date, 'Gesamtbetrag 100,00 EUR', 'IBAN DE89370400440532013000'].forEach((line, i) => {
   sheet.drawText(line, { x: 40, y: 755 - i * 28, font, size: 14 });
  });
  const response = await page.request.put(base + '/remote.php/dav/files/' + user + '/Paperflow/Inbox/Invoice-' + index + '.pdf', { data: Buffer.from(await pdf.save()), headers });
  assert.equal(response.status(), 201);
 }
 await api('POST', '/api/process', { limit: 10 });
 const { docs } = await api('GET', '/api/docs');
 assert.equal(docs.length, 3);
 for (const invoice of docs) {
  const index = Number(invoice.original.match(/Invoice-(\d)\.pdf$/)[1]);
  const filed = await api('POST', '/api/doc/' + invoice.id + '/accept', { type: type.key, correspondent: 'Example Services',
   amount: 10000, currency: 'EUR', iban: 'DE89370400440532013000', date: dates[index], due: today, dueKind: 'payment' });
  assert.equal(filed.status, 'filed');
  assert.equal(filed.type, type.key);
 }
 const doc = docs[0];
 const payrun = await api('GET', '/api/payrun');
 assert(payrun.items.some(item => item.id === doc.id), 'the custom invoice is payable');
 assert.equal(payrun.items.length, docs.length, 'all custom invoices remain payable');
 assert.equal((await api('GET', '/api/subscriptions')).items.length, 1, 'monthly bills remain a subscription');
 const cashflow = await api('GET', '/api/cashflow');
 const overview = await api('GET', '/api/overview');
 assert.equal(cashflow.history.out.reduce((a, b) => a + b, 0), 30000);
 assert.equal(overview.totals.spentYear, yearTotal);
 assert((await api('GET', '/api/doc/' + doc.id)).epc, 'payment QR is available');
 await api('POST', '/api/types', { key: type.key, spending: false });
 assert.equal((await api('GET', '/api/cashflow')).history.out.reduce((a, b) => a + b, 0), 0, 'spending can be turned off independently');
 assert.equal((await api('GET', '/api/overview')).totals.spentYear, 0);
 assert.equal((await api('GET', '/api/payrun')).items.length, docs.length, 'base type keeps payment capabilities');
 await api('POST', '/api/types', { key: type.key, spending: true });
 assert.deepEqual(errors, []);
});
