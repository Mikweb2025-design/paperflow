'use strict';
/* node tests/frontend/mail.test.js - Mail-in: pure helpers, settings section, wizard, inbox chip, provenance, animation and CSS safety. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { JSDOM } = require('jsdom');
const tick = () => new Promise((r) => setImmediate(r));
const js = (n) => fs.readFileSync(path.join(__dirname, '../../js/' + n + '.js'), 'utf8');
let checks = 0;
const ok = (c, m) => { checks++; assert(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };

const M = require(path.join(__dirname, '../../js/pf-mail.js'));
const S = require(path.join(__dirname, '../../js/pf-i18n.js'));

function setup(lang) {
  const dom = new JSDOM('<main></main>', { url: 'https://cloud.example.test/apps/paperflow/', runScripts: 'outside-only' }), w = dom.window;
  for (const n of ['pf-i18n', 'pf-core', 'pf-workspace', 'pf-mail']) { w.eval(js(n)); }
  const PF = w.PF;
  PF.lang = lang || 'en';
  PF.icon = (name) => { const s = w.document.createElement('i'); s.className = 'ico-' + name; return s; };
  PF.url = (p) => p;
  PF.toast = (m, a, f, kind) => { PF._toasts.push([m, kind || '']); };
  PF._toasts = [];
  PF.reduced = () => false;
  PF.wait = () => Promise.resolve();
  PF.animate = () => Promise.resolve();
  PF.ago = () => '4 min ago';
  PF.date = (iso) => 'D(' + iso + ')';
  return { dom, w, PF, doc: w.document };
}

const providers = [
  { key: 'gmail', label: 'Gmail', host: 'imap.gmail.com', port: 993, security: 'tls', monogram: 'G', color: '#c5221f', appPassword: true, local: false, note: 'gmail' },
  { key: 'proton', label: 'Proton Bridge', host: '127.0.0.1', port: 1143, security: 'starttls', monogram: 'P', color: '#6d4aff', appPassword: true, local: true, note: 'proton' },
  { key: 'custom', label: 'Custom', host: '', port: 993, security: 'tls', monogram: '', color: '#5a6577', appPassword: false, local: false, note: 'custom' }
];
const account = { id: 4, label: 'Privat', provider: 'gmail', host: 'imap.gmail.com', port: 993, security: 'tls', username: 'lena@example.org', hasPin: false, pin: '', hasPassword: true, folder: 'INBOX', ruleMode: 'senders', allowedSenders: ['stadtwerke.example'], tagAddress: '', sinceDate: '2026-11-01', unreadOnly: false, maxPerRun: 50, markRead: true, moveFolder: '', deleteAfter: false, textPdf: false, enabled: true, status: 'ok', statusDetail: '', failCount: 0, nextCheck: 0, lastCheck: 1796000000, lastSummary: '2 mails, 3 documents', created: 1795000000, updated: 1796000000 };
const status = { enabled: true, accounts: [account], activeAccounts: 1, lastCheck: 1796000000, nextCheck: 0, recentRuns: [{ id: 9, accountId: 4, label: 'Privat', ok: true, mails: 2, docs: 3, skipped: 1, summary: '2 mails, 3 documents, 1 skipped: too small', created: 1796000000 }], lastSummary: '2 mails, 3 documents', limits: { maxAccounts: 3 }, providers };

(async () => {
  // ---- strings in all three languages
  for (const l of ['de', 'it']) { ok(Object.keys(M.STRINGS.en).every((k) => k in M.STRINGS[l]), 'mail strings ' + l); }
  ok(Object.keys(S.en).filter((k) => k.startsWith('ml_')).length > 100, 'mail strings merged into PFStrings');

  // ---- pure helpers
  eq(M.parseSenders(' @Stadtwerke.example , rechnung@stadtwerke.example ; STADTWERKE.EXAMPLE '), ['stadtwerke.example', 'rechnung@stadtwerke.example'], 'senders: trimmed, lowercase, unique, @ stripped');
  eq(M.parseSenders(['a.example', 'A.example', 'b.example']), ['a.example', 'b.example'], 'senders from an array');
  eq(M.parseSenders('x'.repeat(191) + ', ok.example'), ['ok.example'], 'overlong sender dropped');
  eq(M.formatSenders(['a.example', 'b.example']), 'a.example, b.example', 'format senders');
  ok(M.dateOnly('2026-12-10T12:00:00Z') === '2026-12-10' && M.dateOnly('bad') === '' && M.dateOnly(null) === '', 'dateOnly');
  ok(M.sinceDays('2026-12-17', 7) === '2026-12-10' && M.sinceDays('2026-03-01', 30) === '2026-01-30' && M.sinceDays('2026-12-17', 90) === '2026-09-18' && M.sinceDays('nope', 7) === '', 'sinceDays');
  ok(M.pinNormalize(' AB:cd 12-EF ') === 'abcd12ef', 'pinNormalize');
  ok(M.providerMonogram(providers[0]) === 'G' && M.providerMonogram(providers[2]) === 'C' && M.providerMonogram(null) === '?', 'provider monogram');
  ok(M.providerById(providers, 'proton').local === true && M.providerById(providers, 'nope') === null, 'providerById');

  const f0 = M.emptyForm(providers, '2026-12-17');
  ok(f0.port === 993 && f0.security === 'tls' && f0.ruleMode === 'senders' && f0.allowedSenders.length === 0 && f0.markRead === true && f0.deleteAfter === false && f0.sinceDate === '2026-12-17', 'empty form defaults: sender list starts empty, delete off');
  const f1 = M.accountToForm(account);
  ok(f1.id === 4 && f1.password === '' && f1.hasPassword === true && f1.allowedSenders[0] === 'stadtwerke.example', 'account to form: password never comes back');
  const p1 = M.formToPayload(f1);
  ok(!('password' in p1) && p1.id === 4 && p1.maxPerRun === 50, 'edit payload leaves password out when empty');
  const p2 = M.formToPayload(Object.assign({}, f1, { password: 'secret' }));
  ok(p2.password === 'secret' && p2.id === 4, 'new password is sent when typed');
  const pt = M.formToPayload(Object.assign({}, f0, { host: 'imap.example.org', username: 'u', password: 'p', label: 'X' }), { forTest: true });
  ok(!('label' in pt) && !('maxPerRun' in pt) && !('id' in pt) && pt.host === 'imap.example.org', 'test payload strips label/maxPerRun and has no id for a new account');
  const pte = M.formToPayload(f1, { forTest: true });
  ok(pte.accountId === 4 && !('id' in pte), 'test payload of an existing account uses accountId');
  ok(M.statusKey(account) === 'ml_status_ok' && M.statusKey({ enabled: true, status: 'auth' }) === 'ml_status_auth' && M.statusKey({ enabled: false, status: 'ok' }) === 'ml_status_off' && M.statusKey({ enabled: true, status: 'weird' }) === 'ml_status_new', 'status keys');
  ok(M.reasonKey('sender') === 'ml_r_sender' && M.reasonKey('nope') === 'ml_r_unknown' && M.errorKey('auth') === 'ml_ek_auth' && M.errorKey('nope') === 'ml_ek_server' && M.fieldKey('host') === 'ml_field_host' && M.fieldKey('nope') === '', 'reason/error/field keys');
  const doc = { id: 1, mailSender: 'Stadtwerke', mailDomain: 'stadtwerke.example', mailDate: '2026-11-03', mailSubject: 'Rechnung' };
  eq(M.provParts(doc), { sender: 'Stadtwerke', date: '2026-11-03', subject: 'Rechnung', domain: 'stadtwerke.example' }, 'provenance parts');
  ok(M.provParts({ id: 2 }) === null, 'no provenance without mail fields');
  eq(M.recentMailDocs([doc, { id: 2 }, { id: 3, mailSender: 'A' }]).map((x) => x.id), [1, 3], 'recent mail docs');

  // ---- CSS safety
  const css = fs.readFileSync(path.join(__dirname, '../../css/pf-mail.css'), 'utf8');
  const cssRules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const bad of ['preserve-3d', 'backdrop-filter', 'mix-blend-mode', 'clip-path', 'will-change']) { ok(!cssRules.includes(bad), 'css free of ' + bad); }
  ok(!/(^|[^-])filter\s*:/.test(cssRules), 'css free of filter');
  ok(/prefers-reduced-motion:\s*reduce/.test(css), 'reduced motion honoured');
  ok(/\.pf-mail-chip:focus-visible/.test(css) && /\.pf-mail-pick:focus-visible/.test(css), 'focus rings on custom buttons');
  ok(/\.pf-mail-pick\.on:hover:not\(:disabled\)/.test(css), 'selected provider keeps its look on hover');
  ok(!/preserve-3d/.test(fs.readFileSync(path.join(__dirname, '../../js/pf-mail.js'), 'utf8')), 'js does not use preserve-3d');

  // ---- inbox chip and provenance chip
  {
    const { w, PF, doc } = setup('en');
    PF.api = () => Promise.resolve(JSON.parse(JSON.stringify(status)));
    PF.mail.status = status; PF.mail.checking = false;
    const chip = PF.mail.inboxChip();
    doc.body.appendChild(chip);
    ok(chip.classList.contains('pf-mail-chip') && /Mail-in · last check 4 min ago · 3 new/.test(chip.textContent), 'chip text: ' + chip.textContent);
    ok(chip.classList.contains('ok'), 'chip ok state');
    PF.mail.checking = true;
    doc.dispatchEvent(new w.CustomEvent('pf-mail-change'));
    ok(chip.classList.contains('checking') && /checking/.test(chip.textContent), 'chip pulses while checking');
    PF.mail.checking = false;
    doc.dispatchEvent(new w.CustomEvent('pf-mail-change'));
    const prov = PF.mail.provChip(doc.body ? { mailSender: 'Stadtwerke Nordhafen', mailDate: '2026-11-03', mailSubject: 'Rechnung' } : null);
    ok(prov && /From mail: Stadtwerke Nordhafen · D\(2026-11-03\)/.test(prov.textContent), 'provenance chip text: ' + (prov && prov.textContent));
    ok(PF.mail.provChip({ id: 1 }) === null, 'no provenance chip without mail');
    PF.mail.emit = () => {};
  }

  // ---- animation helper respects reduced motion
  {
    const { w, PF, doc } = setup('en');
    const host = doc.createElement('div'); doc.body.appendChild(host);
    PF.reduced = () => true; PF.mail.animateImport(host, 2);
    ok(!host.querySelector('.pf-mail-anim'), 'no animation with reduced motion');
    PF.reduced = () => false; PF.mail.animateImport(host, 2);
    ok(!!host.querySelector('.pf-mail-anim') && host.querySelectorAll('.pf-mail-env').length === 2, 'envelopes are created');
  }

  // ---- settings section: cards, check now, wizard end to end
  {
    const { w, PF, doc } = setup('en');
    const calls = [];
    PF.api = (method, path, body) => {
      calls.push([method, path, body || null]);
      if (method === 'GET' && path === '/api/mail/status') { return Promise.resolve(JSON.parse(JSON.stringify(status))); }
      if (method === 'POST' && path === '/api/mail/check') { return Promise.resolve({ ok: true, results: [{ id: 4, label: 'Privat', ok: true, mails: 2, docs: 3, skipped: 1, summary: '2 mails, 3 documents' }], status: JSON.parse(JSON.stringify(status)) }); }
      if (method === 'POST' && path === '/api/mail/test') { return Promise.resolve({ ok: true, steps: [{ key: 'server', ok: true, resolvedIp: '142.250.185.109' }, { key: 'tls', ok: true, version: 'TLSv1.3', cipher: 'TLS_AES_256_GCM_SHA384', issuer: 'Test CA', validTo: '2027-01-01', fingerprint: 'ab'.repeat(32), pinned: false }, { key: 'login', ok: true }, { key: 'folder', ok: true, name: 'INBOX', count: 42 }], error: null }); }
      if (method === 'POST' && path === '/api/mail/preview') { return Promise.resolve({ ok: true, folder: 'INBOX', mails: [{ uid: 1, from: 'Shop', email: 'news@shop.example', domain: 'shop.example', subject: 'Angebot', date: '2026-12-10', verdict: 'skip', reason: 'sender', docs: 0, skipped: 1, attachments: [{ name: 'logo.png', size: 2000, reason: 'too_small' }], allowSender: 'shop.example' }, { uid: 2, from: 'Stadtwerke', email: 'r@stadtwerke.example', domain: 'stadtwerke.example', subject: 'Rechnung', date: '2026-12-09', verdict: 'import', reason: '', docs: 1, skipped: 0, attachments: [{ name: 'r.pdf', size: 9000, reason: null }], allowSender: 'stadtwerke.example' }] }); }
      if (method === 'POST' && path === '/api/mail/accounts') { return Promise.resolve(Object.assign({ id: 5 }, body)); }
      return Promise.resolve({ ok: true });
    };
    PF.ws.confirm = () => Promise.resolve(true);
    const host = doc.createElement('div'); doc.body.appendChild(host);
    PF.mail.settings(host, { section: (a, b, actions) => { const d = doc.createElement('div'); d.className = 'pf-mail-head sec'; d.textContent = a; (actions || []).forEach((x) => d.appendChild(x)); return d; }, load: () => Promise.resolve(), today: () => '2026-12-17' });
    await tick(); await tick();
    ok(host.querySelectorAll('.pf-mail-acc').length === 1 && /Privat/.test(host.textContent), 'account card drawn');
    ok(/2 mails, 3 documents/.test(host.textContent), 'last summary shown');
    host.querySelector('.pf-mail-acc-actions .pf-btn').click();
    await tick(); await tick(); await tick();
    ok(calls.some((c) => c[0] === 'POST' && c[1] === '/api/mail/check' && c[2].accountId === 4), 'check now posts accountId');

    // wizard: add -> provider -> connection -> test -> preview -> allow sender -> rules -> save
    host.querySelector('.pf-mail-head .pf-btn-primary').click();
    await tick();
    const modal = doc.querySelector('.pf-mail-modal');
    ok(modal && modal.querySelectorAll('.pf-mail-pick').length === 3, 'wizard shows provider presets');
    modal.querySelectorAll('.pf-mail-pick')[0].click();
    await tick();
    modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary').click();
    await tick();
    ok(modal.querySelector('#pf-mail-host').value === 'imap.gmail.com' && modal.querySelector('#pf-mail-port').value === '993', 'preset fills host and port');
    const setVal = (sel, val) => { const el = modal.querySelector(sel); el.value = val; el.dispatchEvent(new w.Event('input')); };
    setVal('#pf-mail-user', 'lena@example.org');
    setVal('#pf-mail-pass', 'app-password');
    setVal('#pf-mail-label', 'Neu');
    modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary').click();
    await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
    const checksList = modal.querySelectorAll('.pf-mail-check');
    ok(checksList.length === 4, 'four live test steps');
    ok(modal.querySelector('.pf-mail-stepbtn.on') && /Test|Connect|Connection/i.test(modal.textContent), 'test step shown');
    ok(calls.some((c) => c[1] === '/api/mail/test' && c[2].host === 'imap.gmail.com' && c[2].password === 'app-password' && !('label' in c[2])), 'test payload sent');
    await tick(); await tick();
    ok(modal.querySelectorAll('.pf-mail-check.s-ok').length === 4, 'all four checks tick');
    ok(/142\.250\.185\.109/.test(modal.textContent) && /TLSv1\.3/.test(modal.textContent), 'resolved IP and TLS version shown');
    // next -> preview
    let next = modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary');
    ok(!next.disabled, 'next enabled after successful test');
    next.click();
    await tick(); await tick();
    ok(modal.querySelectorAll('.pf-mail-pm').length === 2, 'preview lists two mails');
    ok(/will be imported/.test(modal.textContent) && /sender not allowed/.test(modal.textContent) && /too small/.test(modal.textContent), 'preview verdicts and reasons');
    modal.querySelector('.pf-mail-allow').click();
    await tick(); await tick(); await tick();
    const pvCall = calls.filter((c) => c[1] === '/api/mail/preview').pop();
    ok(pvCall && pvCall[2].allowedSenders.includes('shop.example') && pvCall[2].ruleMode === 'senders', 'allow this sender adds the domain to the rules');
    // next -> rules
    next = modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary');
    ok(!next.disabled, 'next enabled after preview');
    next.click();
    await tick();
    ok(modal.querySelector('#pf-mail-senders').value.includes('shop.example'), 'allowed senders prefilled');
    ok(modal.querySelector('#pf-mail-delete').checked === false && modal.querySelector('.pf-mail-delete-warn').hidden === true, 'delete after import is off by default with hidden warning');
    modal.querySelector('#pf-mail-delete').click();
    ok(modal.querySelector('.pf-mail-delete-warn').hidden === false, 'explicit warning appears when delete is switched on');
    modal.querySelector('#pf-mail-delete').click();
    modal.querySelectorAll('.pf-mail-since-row .pf-mail-quick .pf-btn')[1].click();
    ok(modal.querySelector('#pf-mail-since').value === '2026-11-17', '30-day quick button sets the date');
    // save + import confirmation
    const importBtn = modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary');
    ok(!!importBtn, 'import button present');
    importBtn.click();
    await tick(); await tick(); await tick();
    const saveCall = calls.filter((c) => c[1] === '/api/mail/accounts').pop();
    ok(saveCall && saveCall[2].host === 'imap.gmail.com' && saveCall[2].username === 'lena@example.org' && saveCall[2].password === 'app-password' && saveCall[2].allowedSenders.includes('shop.example') && saveCall[2].markRead === true && saveCall[2].deleteAfter === false, 'save payload complete');
    ok(!doc.querySelector('.pf-mail-modal'), 'modal closed after save');
  }

  // ---- unsaved allow sender in preview only edits the local rule list
  {
    const { w, PF, doc } = setup('en');
    const calls = [];
    PF.api = (method, path, body) => {
      calls.push([method, path, body || null]);
      if (method === 'GET' && path === '/api/mail/status') { return Promise.resolve({ enabled: true, accounts: [], activeAccounts: 0, recentRuns: [], limits: { maxAccounts: 3 }, providers }); }
      if (method === 'POST' && path === '/api/mail/test') { return Promise.resolve({ ok: false, error: 'cert', steps: [{ key: 'server', ok: true, resolvedIp: '127.0.0.1' }, { key: 'tls', ok: false, fingerprint: 'cd'.repeat(32) }, { key: 'login', ok: false }, { key: 'folder', ok: false }] }); }
      if (method === 'POST' && path === '/api/mail/preview') { return Promise.resolve({ ok: true, folder: 'INBOX', mails: [{ uid: 1, from: 'Shop', email: 'news@shop.example', subject: 'x', date: '2026-12-10', verdict: 'skip', reason: 'sender', allowSender: 'shop.example', attachments: [] }] }); }
      return Promise.resolve({ ok: true });
    };
    const host = doc.createElement('div'); doc.body.appendChild(host);
    PF.mail.settings(host, { section: (a, b, actions) => { const d = doc.createElement('div'); d.className = 'pf-mail-head sec'; (actions || []).forEach((x) => d.appendChild(x)); return d; }, load: () => Promise.resolve(), today: () => '2026-12-17' });
    await tick(); await tick();
    ok(/Set up|Add/.test(host.textContent), 'empty state offers setup');
    host.querySelector('.pf-mail-empty .pf-btn-primary').click();
    await tick();
    const modal = doc.querySelector('.pf-mail-modal');
    modal.querySelectorAll('.pf-mail-pick')[1].click(); // proton local
    await tick();
    modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary').click();
    await tick();
    ok(modal.querySelector('#pf-mail-security').value === 'starttls' && modal.querySelector('#pf-mail-port').value === '1143', 'local preset uses STARTTLS and 1143');
    ok(/local|network|Bridge/i.test(modal.textContent), 'honest note for local bridge');
    const setVal = (sel, val) => { const el = modal.querySelector(sel); el.value = val; el.dispatchEvent(new w.Event('input')); };
    setVal('#pf-mail-user', 'u'); setVal('#pf-mail-pass', 'p');
    modal.querySelector('.pf-mail-wiz-foot .pf-btn-primary').click();
    await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
    await tick();
    ok(!!modal.querySelector('.pf-mail-pin') && modal.querySelector('.pf-mail-pin-code').textContent === 'cd'.repeat(32), 'certificate error offers the fingerprint pin prompt');
    // retest with pin
    modal.querySelector('.pf-mail-pin .pf-btn-primary').click();
    await tick(); await tick();
    ok(calls.filter((c) => c[1] === '/api/mail/test').pop()[2].pin === 'cd'.repeat(32), 'pin is sent on retry');
    PF.mail.status = { enabled: true, accounts: [], activeAccounts: 0, recentRuns: [], limits: { maxAccounts: 3 }, providers };
  }

  console.log('OK: ' + checks + ' checks in mail.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
