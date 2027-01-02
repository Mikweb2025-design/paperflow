'use strict';
/* Frontend checks without a browser: string parity, every used key exists, script syntax, pure helpers. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', '..');
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const S = require(path.join(root, 'js/pf-i18n.js'));
require(path.join(root, 'js/pf-i18n-050.js')); // merges the expense strings into S
require(path.join(root, 'js/pf-split.js')); // merges the stack splitter strings into S
require(path.join(root, 'js/pf-payrun.js')); // merges the pay run strings into S
require(path.join(root, 'js/pf-autopilot.js')); // merges the autopilot strings into S
require(path.join(root, 'js/pf-guide.js')); // merges the guide strings into S
require(path.join(root, 'js/pf-reset.js')); // merges the factory reset strings into S
require(path.join(root, 'js/pf-spaces.js')); // merges the shared-space strings into S
require(path.join(root, 'js/pf-binder.js')); // merges the emergency binder strings into S
require(path.join(root, 'js/pf-expiry.js')); // merges the expiry wallet strings into S
require(path.join(root, 'js/pf-trail.js')); // merges the life trail strings into S
require(path.join(root, 'js/pf-tempo.js')); // merges the tempo strings into S
require(path.join(root, 'js/pf-changes.js')); // merges the what changed strings into S
require(path.join(root, 'js/pf-thread.js')); // merges the red thread strings into S
require(path.join(root, 'js/pf-pieces.js')); // merges the missing pieces strings into S
require(path.join(root, 'js/pf-promises.js')); // merges the promised money strings into S
require(path.join(root, 'js/pf-paid.js')); // merges the strings of "Paid?" into S
require(path.join(root, 'js/pf-listen.js')); // merges the listen strings into S
require(path.join(root, 'js/pf-safecopy.js')); // merges the safe copy strings into S
require(path.join(root, 'js/pf-sign.js')); // merges the sign strings into S
require(path.join(root, 'js/pf-reply.js')); // merges the reply strings into S
require(path.join(root, 'js/pf-flow.js')); // merges the money flow strings into S
require(path.join(root, 'js/pf-income.js')); // merges the income strings into S
require(path.join(root, 'js/pf-radar.js')); // merges the deadline radar strings into S
require(path.join(root, 'js/pf-asn.js')); // merges the archive number strings into S
require(path.join(root, 'js/pf-cases.js')); // merges the cases strings into S
require(path.join(root, 'js/pf-types.js')); // merges the document type and subcategory strings into S
require(path.join(root, 'js/pf-mail.js')); // merges the mail-in strings into S
require(path.join(root, 'js/pf-motion.js')); // merges the motion strings into S
const keys = Object.keys(S.en);
for (const l of ['de', 'it']) {
  ok(keys.every((k) => k in S[l]), l + ' misses keys: ' + keys.filter((k) => !(k in S[l])).join(','));
  ok(Object.keys(S[l]).every((k) => k in S.en), l + ' has extra keys: ' + Object.keys(S[l]).filter((k) => !(k in S.en)).join(','));
  for (const k of keys) { const a = (S.en[k].match(/\{\w+\}/g) || []).sort().join(), b = ((S[l][k] || '').match(/\{\w+\}/g) || []).sort().join(); ok(a === b, 'placeholders differ for ' + k + ' in ' + l); }
}
const js = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js'));
const used = new Set();
for (const f of js) {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  try { new vm.Script(src, { filename: f }); } catch (e) { ok(false, 'syntax ' + f + ': ' + e.message); }
  if (f !== 'pf-admin.js') { for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_]+)'/g)) { used.add(m[1]); } }
}
for (const k of used) { if (!k.endsWith('_')) { ok(k in S.en, 'missing string ' + k); } }
// dynamic keys
const PF = require(path.join(root, 'js/pf-core.js'));
for (const ty of PF.TYPES) { ok(('type_' + ty) in S.en && ('types_' + ty) in S.en, 'type label ' + ty); }
for (const k of ['payment', 'cancellation', 'end', 'warranty']) { ok(('kind_' + k) in S.en, 'kind ' + k); }
for (const k of ['type', 'correspondent', 'date', 'amount', 'iban', 'due', 'invoiceNo', 'tags', 'subcategory']) { ok(('f_' + k) in S.en, 'field ' + k); }
for (const k of ['is', 'is_not', 'contains', 'not_contains', 'starts', 'gt', 'lt']) { ok(('op_' + k) in S.en, 'op ' + k); }
for (const k of ['tag', 'type', 'correspondent', 'folder', 'name', 'autofile', 'review', 'subcategory']) { ok(('ra_' + k) in S.en, 'action ' + k); }
for (const k of ['correspondent', 'type', 'text', 'filename', 'amount', 'iban', 'title', 'subcategory']) { ok(('rf_' + k) in S.en, 'rule field ' + k); }
for (const k of ['bill', 'overdue', 'expected', 'income', 'cancel_by']) { ok(('cf_k_' + k) in S.en, 'cash flow kind ' + k); }
for (const k of ['sent', 'confirmed', 'ended', 'no_reply', 'billed_after']) { ok(('cx_st_' + k) in S.en, 'cancellation status ' + k); }
for (const k of ['customer', 'contract', 'policy', 'phone', 'meter']) { ok(('cx_ref_' + k) in S.en, 'cancellation reference ' + k); }
for (const l of ['de', 'it', 'en']) { for (const k of ['cx_subject_', 'cx_body_', 'cx_body_asap_']) { ok((k + l) in S.en && S.en[k + l] === S.de[k + l] && S.de[k + l] === S.it[k + l], 'letter text ' + k + l + ' is the same in every UI language'); } }
for (const k of ['cx_no_reply', 'cx_billed_after']) { ok(('alert_' + k) in S.en, 'alert ' + k); }
for (const v of ['cashflow']) { ok(('nav_' + v) in S.en, 'nav ' + v); }

// expense report builder: dynamic keys
for (const k of ['draft', 'submitted', 'reimbursed']) { for (const p of ['ex_st_', 'ex_st_toast_', 'ex_h_']) { if (p !== 'ex_h_') { ok((p + k) in S.en, 'expense ' + p + k); } } }
for (const k of ['pdf', 'csv', 'zip']) { for (const p of ['ex_dl_', 'ex_x_', 'ex_x_']) { ok((p + k) in S.en, 'expense ' + p + k); } ok(('ex_x_' + k + '_d') in S.en, 'expense ex_x_' + k + '_d'); }
for (const k of ['period', 'receipts', 'details', 'review', 'export']) { ok(('ex_step_' + k) in S.en, 'expense step ' + k); }
for (const k of ['month', 'quarter', 'custom']) { ok(('ex_k_' + k) in S.en, 'expense kind ' + k); }
for (const k of ['receipt', 'manual', 'mileage', 'perdiem']) { ok(('ex_kind_' + k) in S.en, 'expense line kind ' + k); }
for (const k of ['travel', 'meals', 'accommodation', 'fuel', 'parking', 'office', 'telecom', 'mileage', 'perdiem', 'other']) { ok(('ex_cat_' + k) in S.en, 'expense category ' + k); }
for (const k of ['private', 'company']) { ok(('ex_pay_' + k) in S.en, 'expense payment ' + k); }
for (const k of ['date', 'currency', 'amount', 'km', 'rate', 'qty', 'unit', 'vat', 'empty', 'fx']) { ok(('ex_e_' + k) in S.en, 'expense error ' + k); }
for (const k of ['created', 'submitted', 'unreimbursed', 'reimbursed', 'reopened', 'restored', 'exported', 'shared']) { ok(('ex_h_' + k) in S.en, 'expense history ' + k); }
for (const k of ['ex_next', 'ex_find', 'ex_to_details', 'ex_to_review', 'ex_to_export']) { ok(k in S.en, 'expense button ' + k); }
// regression: the year page wrapper once shared its class with the 120px wide year <select> of the archive filters and the whole page shrank
const cssAll = fs.readdirSync(path.join(root, 'css')).map((f) => fs.readFileSync(path.join(root, 'css', f), 'utf8')).join('\n');
ok(!/(^|[\s,}])\.pf-year\s*[{,]/m.test(cssAll), 'no css rule may target the page wrapper class .pf-year');
ok(/\.pf-yearsel\s*\{[^}]*max-width/.test(cssAll), 'the year select keeps its width rule under its own class');
ok(fs.readFileSync(path.join(root, 'js/pf-app.js'), 'utf8').includes('pf-yearsel'), 'archive year select uses pf-yearsel');
for (const k of ['sub_expenses', 'nvd_expenses', 'ex_pal_new', 'ex_pal_new_d', 'sub_payrun', 'nvd_payrun']) { ok(k in S.en, 'expense nav ' + k); }
for (const k of ['payer_name', 'payer_iban', 'payer_bic']) { ok(('pr_e_' + k) in S.en, 'pay run error ' + k); }
for (const k of [1, 2, 3]) { ok(('pr_step_' + k) in S.en, 'pay run step ' + k); }
// mail-in: dynamic keys used by the wizard and status chips
for (const k of ['gmail', 'outlook', 'icloud', 'gmx', 'webde', 'ionos', 'strato', 'fastmail', 'posteo', 'mailboxorg', 'libero', 'aruba', 'proton', 'custom']) { ok(('ml_notes_' + k) in S.en, 'mail provider note ' + k); }
for (const k of ['server', 'tls', 'login', 'folder', 'pending', 'running', 'ok', 'fail', 'server_ok', 'tls_ok', 'tls_issuer', 'tls_valid', 'tls_pinned', 'folder_ok', 'folder_missing']) { ok(('ml_step_' + k) in S.en, 'mail step ' + k); }
for (const k of ['new', 'ok', 'error', 'auth', 'cert', 'blocked', 'off']) { ok(('ml_status_' + k) in S.en, 'mail status ' + k); }
for (const k of ['title', 'help', 'senders', 'tag', 'any']) { ok(('ml_rule_' + k) in S.en, 'mail rule ' + k); }
for (const k of [7, 30, 90, 'help']) { ok(('ml_since_' + k) in S.en, 'mail since ' + k); }
for (const k of ['label', 'provider', 'host', 'port', 'security', 'username', 'password', 'pin', 'folder', 'ruleMode', 'tagAddress', 'sinceDate', 'maxPerRun', 'moveFolder', 'allowedSenders', 'unreadOnly', 'markRead', 'deleteAfter', 'textPdf', 'enabled']) { ok(('ml_field_' + k) in S.en, 'mail field ' + k); }
for (const k of ['sender', 'tag', 'old', 'read', 'duplicate', 'no_document', 'too_big', 'too_small', 'unsupported', 'invite', 'error', 'text', 'unknown']) { ok(('ml_r_' + k) in S.en, 'mail reason ' + k); }
for (const k of ['auth', 'blocked', 'budget', 'cert', 'host', 'limit', 'mime', 'net', 'protocol', 'starttls', 'timeout', 'tls', 'folder', 'invalid', 'disabled', 'not_found', 'rate_limited', 'server', 'forbidden']) { ok(('ml_ek_' + k) in S.en, 'mail error ' + k); }

// viewer detection
ok(PF.frameVerdict({ loaded: true, accessible: true, href: '/apps/paperflow/api/doc/1/file', empty: false, waited: 300, limit: 5000 }) === 'ok', 'frame ok');
ok(PF.frameVerdict({ loaded: true, accessible: false, href: null, empty: true, waited: 300, limit: 5000 }) === 'blocked', 'frame blocked: the error page cannot be read');
ok(PF.frameVerdict({ loaded: true, accessible: true, href: 'about:blank', empty: true, waited: 900, limit: 5000 }) === 'empty', 'frame empty (no PDF viewer)');
ok(PF.frameVerdict({ loaded: false, accessible: false, waited: 1000, limit: 5000 }) === 'pending' && PF.frameVerdict({ loaded: false, accessible: false, waited: 5000, limit: 5000 }) === 'slow', 'frame pending, then slow');
ok(JSON.stringify(PF.frameHints('SAMEORIGIN', "default-src 'self'; frame-ancestors 'self'")) === '[]', 'headers that allow framing');
ok(JSON.stringify(PF.frameHints('DENY', '')) === JSON.stringify([{ code: 'xfo', value: 'DENY' }]) && JSON.stringify(PF.frameHints(null, "frame-ancestors 'none'")) === JSON.stringify([{ code: 'csp', value: "'none'" }]), 'DENY and frame-ancestors none are named');
ok(PF.frameHints('', "frame-ancestors https://example.org").length === 1 && PF.frameHints('', 'frame-ancestors *').length === 0 && PF.frameHints('', "script-src 'self'").length === 0, 'frame-ancestors without self');
/* issue #27: the exact headers of the Firefox report (SAMEORIGIN + frame-ancestors 'self') allow framing, so an unreadable PDF frame is the browser's own viewer */
ok(PF.frameAllowed(200, 'application/pdf', 'SAMEORIGIN', "default-src 'none';frame-ancestors 'self' ;worker-src 'self' blob:") === true, 'Nextcloud headers of issue 27 allow framing');
ok(PF.frameAllowed(200, 'application/pdf', 'DENY', '') === false && PF.frameAllowed(403, 'application/pdf', '', '') === false && PF.frameAllowed(200, 'text/html', '', '') === false, 'DENY, errors and non-documents are not allowed');
// helpers
ok(PF.parseAmount('1.234,56') === 123456 && PF.parseAmount('1,234.56') === 123456 && PF.parseAmount('12') === 1200 && PF.parseAmount('12,5') === 1250 && PF.parseAmount('') === null && PF.parseAmount('-3,10') === -310, 'parseAmount');
ok(PF.amountInput(123456, 'de') === '1234,56' && PF.amountInput(5, 'en') === '0.05', 'amountInput');
ok(PF.days('2026-11-29', '2026-12-02') === 3 && PF.addDays('2026-12-31', 1) === '2027-01-01', 'date math');
ok(PF.urgency('2026-11-28', '2026-11-29') === 'overdue' && PF.urgency('2026-12-01', '2026-11-29') === 'urgent' && PF.urgency('2026-12-10', '2026-11-29') === 'soon' && PF.urgency('2027-02-01', '2026-11-29') === 'later', 'urgency');
ok(PF.date('2027-03-14', 'long', 'de') === '14. März 2027' && PF.date('2027-03-14', 'long', 'it') === '14 marzo 2027', 'long date: ' + PF.date('2027-03-14', 'long', 'de'));
ok(PF.ibanFormat('DE89370400440532013000') === 'DE89 3704 0044 0532 0130 00', 'iban format');
ok(PF.t('n_docs', { n: 4 }) === '4 documents', 't() params');
PF.lang = 'de';
const doc = { date: '2026-11-03', correspondent: 'Stadtwerke Nordhafen GmbH', type: 'invoice', amount: 8635, currency: 'EUR', original: 'IMG_20261103_scan.pdf', tags: ['Strom'] };
// same result as lib/Domain/Pattern.php (tests/Domain/FilingTest)
ok(PF.pattern('{date} {correspondent} {type} {amount}', doc, false) === '2026-11-03 Stadtwerke Nordhafen GmbH Rechnung 86,35 EUR.pdf', 'pattern name: ' + PF.pattern('{date} {correspondent} {type} {amount}', doc, false));
ok(PF.pattern('Paperflow/Archive/{year}/{type}', doc, true) === 'Paperflow/Archive/2026/Rechnung', 'pattern folder');
ok(PF.pattern('{date} {amount}', { type: 'letter', correspondent: 'ACME', original: 'scan.pdf' }, false) === 'scan.pdf', 'empty pattern -> original');
ok(PF.pattern('{day} {currency} {title}', { ...doc, title: 'Rechnung Strom' }, false) === '03 EUR Rechnung Strom.pdf', 'day, currency, and document title in the filename pattern');
const repeatedSeparators = PF.pattern('{date} {original}', { date: '2026-11-03', original: 'Konto__2026.pdf' }, false);
ok(repeatedSeparators === '2026-11-03 Konto__2026.pdf', 'original name keeps its separators in the preview: ' + repeatedSeparators);
ok(PF.pattern('{original}', { name: 'Aufnahme-ocr.pdf', original: 'Aufnahme.png' }, false) === 'Aufnahme.pdf', 'the preview uses the processed file extension');
{ // the preview names every built-in type like the server files it (issue #36)
  const php = fs.readFileSync(path.join(root, 'lib/Domain/DocTypes.php'), 'utf8').split('LABELS = [')[1], was = PF.lang;
  for (const l of ['en', 'de', 'it']) {
    const part = php.split("'" + l + "' => [")[1]; PF.lang = l;
    for (const ty of PF.TYPES) {
      const want = new RegExp("'" + ty + "' => \\['([^']+)'").exec(part)[1];
      ok(PF.typeFolder(ty) === want && PF.typeFile(ty) === want, 'preview = server for ' + ty + ' in ' + l);
    }
  }
  PF.lang = was;
}
ok(PF.pattern('Archive/{year}/{type}', { type: 'other', fallbackYear: '2025' }, true) === 'Archive/2025/Dokument', 'undated folder preview uses the server filing year');
ok(PF.esc('<a href="x">') === '&lt;a href=&quot;x&quot;&gt;', 'escape');
PF.lang = 'en';

const A = require(path.join(root, 'js/pf-admin.js'));
for (const l of ['de', 'it']) { ok(Object.keys(A.en).every((k) => k in A[l]) && Object.keys(A[l]).every((k) => k in A.en), 'admin strings ' + l); }

// issue #3: the embedded original must never be hidden by the block detection (it can be wrong in privacy-hardened browsers)
{
  const appSrc = fs.readFileSync(path.join(root, 'js/pf-app.js'), 'utf8'), cssSrc = fs.readFileSync(path.join(root, 'css/pf-expenses.css'), 'utf8');
  ok(!/is-blocked/.test(appSrc) && !/is-blocked/.test(cssSrc), 'the viewer frame is never hidden by the block detection');
  ok(!/\.pf-viewer[^{]*\.pf-viewer-frame\s*\{[^}]*display:\s*none/.test(cssSrc), 'no CSS hides the viewer frame');
  ok(S.en.vw_soft && S.de.vw_soft && S.it.vw_soft, 'the quiet viewer hint exists in all languages');
}
if (fs.existsSync(path.join(__dirname, 'extra.js'))) { require('./extra.js')(ok, root, PF, S); }
console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
