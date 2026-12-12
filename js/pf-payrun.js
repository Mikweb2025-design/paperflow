/* Paperflow - Pay run (Insights > Pay run): all open bills in one SEPA file for the online banking. The file and the checks are made on the server
 * (lib/Domain/PayRun.php); this view lists the bills, lets you tick them, warns about changed IBANs and hands you the file.
 * Browser: PF.views.payrun. Node: require() gives the strings and the pure helpers (tests/frontend/payrun.test.js). */
(function (root) {
  'use strict';
  var PR = {};

  PR.STRINGS = {
    en: {
      sub_payrun: 'Pay run', nvd_payrun: 'Pay all open bills with one file for your online banking',
      pr_title: 'Pay run', pr_sub: 'Tick the open bills, get one file, import it in your online banking and approve it with your TAN. Paperflow never touches your money.',
      pr_account: 'Your account', pr_account_text: 'The file needs your name and IBAN once. They stay in your Nextcloud.', pr_name: 'Account holder', pr_iban: 'Your IBAN', pr_bic: 'BIC (optional)',
      pr_save: 'Save account', pr_change: 'Change', pr_saved: 'Account saved', pr_e_payer_name: 'Enter the account holder', pr_e_payer_iban: 'This IBAN is not valid', pr_e_payer_bic: 'This BIC is not valid',
      pr_total_pre: 'To pay', pr_bill_1: '1 bill', pr_bills_n: '{n} bills', pr_none_selected: 'Nothing ticked yet', pr_date: 'Execute on', pr_create: 'Create bank file', pr_creating: 'Creating…',
      pr_select_all: 'Tick all', pr_select_none: 'Tick none', pr_pay: 'Pay {name}',
      pr_due: 'due {d}', pr_no_due: 'no due date', pr_overdue: 'overdue', pr_week: 'this week', pr_new_iban: 'New IBAN', pr_first: 'First payment', pr_in_file: 'In the file of {d}', pr_in_review: 'Still in Review',
      pr_new_iban_t: 'Until now this sender used {old}. This bill names {now}. Ask the sender before you pay.',
      pr_skipped: 'Not listed: {a} without IBAN, {b} with an invalid IBAN, {c} not in euro.',
      pr_empty: 'No open bills to pay', pr_empty_text: 'Invoices with an amount and an IBAN that are not marked as paid appear here as soon as Paperflow has read them.',
      pr_confirm_title: 'Check these IBANs first', pr_confirm_text: 'These bills name another IBAN than the sender used before. Invoice fraud often starts exactly like this.', pr_confirm_go: 'Include them anyway', pr_confirm_skip: 'Leave them out',
      pr_done_title: 'File ready: {n} payments, {v}', pr_step_1: 'In your online banking choose bulk transfer (SEPA file) and import the file.', pr_step_2: 'Check the list and approve it with your TAN.', pr_step_3: 'Come back and mark the bills as paid.',
      pr_mark: 'Mark as paid', pr_marked: '{n} bills marked as paid', pr_download_again: 'Download again', pr_runs: 'Earlier files', pr_run_row: '{n} payments, {v}', pr_run_paid: 'paid', pr_run_open: 'waiting for you',
      pr_note: 'Paperflow only prepares the file. Your bank asks for your confirmation, so nothing is paid by accident.', pr_file_error: 'The file could not be created',
      pr_cta: 'Pay your open bills in one go', pr_cta_d: 'One bank file for everything that is due', pr_cta_go: 'Open the pay run'
    },
    de: {
      sub_payrun: 'Zahlungslauf', nvd_payrun: 'Alle offenen Rechnungen mit einer Datei im Online-Banking bezahlen',
      pr_title: 'Zahlungslauf', pr_sub: 'Offene Rechnungen anhaken, eine Datei erhalten, im Online-Banking importieren und mit der TAN freigeben. Paperflow fasst dein Geld nie an.',
      pr_account: 'Dein Konto', pr_account_text: 'Die Datei braucht einmal deinen Namen und deine IBAN. Beides bleibt in deiner Nextcloud.', pr_name: 'Kontoinhaber', pr_iban: 'Deine IBAN', pr_bic: 'BIC (optional)',
      pr_save: 'Konto speichern', pr_change: 'Ändern', pr_saved: 'Konto gespeichert', pr_e_payer_name: 'Kontoinhaber eintragen', pr_e_payer_iban: 'Diese IBAN ist nicht gültig', pr_e_payer_bic: 'Diese BIC ist nicht gültig',
      pr_total_pre: 'Zu zahlen', pr_bill_1: '1 Rechnung', pr_bills_n: '{n} Rechnungen', pr_none_selected: 'Noch nichts angehakt', pr_date: 'Ausführen am', pr_create: 'Bankdatei erstellen', pr_creating: 'Wird erstellt…',
      pr_select_all: 'Alle anhaken', pr_select_none: 'Keine anhaken', pr_pay: '{name} bezahlen',
      pr_due: 'fällig {d}', pr_no_due: 'ohne Fälligkeit', pr_overdue: 'überfällig', pr_week: 'diese Woche', pr_new_iban: 'Neue IBAN', pr_first: 'Erste Zahlung', pr_in_file: 'In der Datei vom {d}', pr_in_review: 'Noch in der Prüfung',
      pr_new_iban_t: 'Dieser Absender hat bisher {old} genutzt. Diese Rechnung nennt {now}. Frag beim Absender nach, bevor du zahlst.',
      pr_skipped: 'Nicht aufgelistet: {a} ohne IBAN, {b} mit ungültiger IBAN, {c} nicht in Euro.',
      pr_empty: 'Keine offenen Rechnungen', pr_empty_text: 'Rechnungen mit Betrag und IBAN, die nicht als bezahlt markiert sind, erscheinen hier, sobald Paperflow sie gelesen hat.',
      pr_confirm_title: 'Diese IBANs zuerst prüfen', pr_confirm_text: 'Diese Rechnungen nennen eine andere IBAN als der Absender bisher. Rechnungsbetrug beginnt oft genau so.', pr_confirm_go: 'Trotzdem aufnehmen', pr_confirm_skip: 'Weglassen',
      pr_done_title: 'Datei fertig: {n} Zahlungen, {v}', pr_step_1: 'Im Online-Banking Sammelüberweisung (SEPA-Datei) wählen und die Datei importieren.', pr_step_2: 'Liste prüfen und mit der TAN freigeben.', pr_step_3: 'Zurückkommen und die Rechnungen als bezahlt markieren.',
      pr_mark: 'Als bezahlt markieren', pr_marked: '{n} Rechnungen als bezahlt markiert', pr_download_again: 'Nochmal laden', pr_runs: 'Frühere Dateien', pr_run_row: '{n} Zahlungen, {v}', pr_run_paid: 'bezahlt', pr_run_open: 'wartet auf dich',
      pr_note: 'Paperflow bereitet nur die Datei vor. Deine Bank fragt nach deiner Freigabe, damit nichts aus Versehen bezahlt wird.', pr_file_error: 'Die Datei konnte nicht erstellt werden',
      pr_cta: 'Offene Rechnungen in einem Rutsch bezahlen', pr_cta_d: 'Eine Bankdatei für alles, was fällig ist', pr_cta_go: 'Zahlungslauf öffnen'
    },
    it: {
      sub_payrun: 'Pagamenti', nvd_payrun: 'Paga tutte le fatture aperte con un solo file per la tua banca online',
      pr_title: 'Pagamenti in blocco', pr_sub: 'Seleziona le fatture aperte, ottieni un file, importalo nella tua banca online e autorizzalo. Paperflow non tocca mai i tuoi soldi.',
      pr_account: 'Il tuo conto', pr_account_text: 'Il file richiede una volta il tuo nome e il tuo IBAN. Restano nella tua Nextcloud.', pr_name: 'Intestatario', pr_iban: 'Il tuo IBAN', pr_bic: 'BIC (facoltativo)',
      pr_save: 'Salva il conto', pr_change: 'Modifica', pr_saved: 'Conto salvato', pr_e_payer_name: 'Inserisci l’intestatario', pr_e_payer_iban: 'Questo IBAN non è valido', pr_e_payer_bic: 'Questo BIC non è valido',
      pr_total_pre: 'Da pagare', pr_bill_1: '1 fattura', pr_bills_n: '{n} fatture', pr_none_selected: 'Nessuna selezionata', pr_date: 'Esegui il', pr_create: 'Crea il file per la banca', pr_creating: 'Creazione…',
      pr_select_all: 'Seleziona tutte', pr_select_none: 'Deseleziona', pr_pay: 'Paga {name}',
      pr_due: 'scade il {d}', pr_no_due: 'senza scadenza', pr_overdue: 'scaduta', pr_week: 'questa settimana', pr_new_iban: 'IBAN nuovo', pr_first: 'Primo pagamento', pr_in_file: 'Nel file del {d}', pr_in_review: 'Ancora in revisione',
      pr_new_iban_t: 'Finora questo mittente usava {old}. Questa fattura indica {now}. Chiedi al mittente prima di pagare.',
      pr_skipped: 'Non elencate: {a} senza IBAN, {b} con IBAN non valido, {c} non in euro.',
      pr_empty: 'Nessuna fattura aperta', pr_empty_text: 'Le fatture con importo e IBAN non segnate come pagate compaiono qui appena Paperflow le ha lette.',
      pr_confirm_title: 'Controlla prima questi IBAN', pr_confirm_text: 'Queste fatture indicano un IBAN diverso da quello usato finora dal mittente. Le truffe sulle fatture iniziano spesso così.', pr_confirm_go: 'Includi comunque', pr_confirm_skip: 'Escludi',
      pr_done_title: 'File pronto: {n} pagamenti, {v}', pr_step_1: 'Nella banca online scegli il bonifico multiplo (file SEPA) e importa il file.', pr_step_2: 'Controlla l’elenco e autorizzalo con il codice della banca.', pr_step_3: 'Torna qui e segna le fatture come pagate.',
      pr_mark: 'Segna come pagate', pr_marked: '{n} fatture segnate come pagate', pr_download_again: 'Scarica di nuovo', pr_runs: 'File precedenti', pr_run_row: '{n} pagamenti, {v}', pr_run_paid: 'pagato', pr_run_open: 'in attesa di te',
      pr_note: 'Paperflow prepara solo il file. La banca chiede la tua conferma, quindi nulla viene pagato per errore.', pr_file_error: 'Impossibile creare il file',
      pr_cta: 'Paga le fatture aperte in un colpo solo', pr_cta_d: 'Un file per la banca con tutto ciò che scade', pr_cta_go: 'Apri i pagamenti'
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  /* "DE02 1203 0000 0000 2020 51" -> "DE02 … 2051" */
  PR.maskIban = function (iban) { var i = String(iban || '').replace(/\s+/g, '').toUpperCase(); return i.length > 8 ? i.slice(0, 4) + ' … ' + i.slice(-4) : i; };
  PR.groupIban = function (iban) { return String(iban || '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim(); };
  /* items + a Set/array/object of ticked ids -> {n, cents, risky:[items that need a look]} */
  PR.totals = function (items, ticked) {
    var on = function (id) { return ticked && (ticked.has ? ticked.has(id) : (Array.isArray(ticked) ? ticked.indexOf(id) >= 0 : !!ticked[id])); };
    var n = 0, cents = 0, risky = [];
    (items || []).forEach(function (it) { if (!on(it.id)) { return; } n++; cents += it.amount; if (it.flags && it.flags.ibanChanged) { risky.push(it); } });
    return { n: n, cents: cents, risky: risky };
  };
  PR.defaultTicks = function (items) { return (items || []).filter(function (i) { return i.selected; }).map(function (i) { return i.id; }); };
  PR.payerErrors = function (fields) { var e = []; if (!String(fields.name || '').trim()) { e.push('payer_name'); } var iban = String(fields.iban || '').replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) { e.push('payer_iban'); } return e; };

  /* merged into the app's string table like the other catalogues */
  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(PR.STRINGS).forEach(function (l) { Object.assign(S[l], PR.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ the view */
  var PF = root.PF;
  if (!PF || !PF.views) { if (typeof module !== 'undefined' && module.exports) { module.exports = PR; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); };
  var api = function (m, p, b) { return PF.api(m, '/api/payrun' + p, b); };

  function download(name, text) {
    var blob = new Blob([text], { type: 'application/xml' }), a = h('a', { href: URL.createObjectURL(blob), download: name, style: { display: 'none' } });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  var billsLabel = function (n) { return n === 1 ? t('pr_bill_1') : t('pr_bills_n', { n: n }); };

  PF.views.payrun = function (host, c) {
    host.innerHTML = '';
    var box = h('div', { class: 'pf-pr' });
    host.appendChild(box);
    box.appendChild(c.section(t('pr_title'), t('pr_sub')));
    var body = h('div', { class: 'pf-pr-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    box.appendChild(body);
    api('GET', '').then(function (d) { draw(body, c, d, host); }).catch(c.fail);
  };

  function draw(body, c, d, host) {
    body.innerHTML = '';
    var again = function () { if (host.isConnected) { PF.views.payrun(host, c); } };
    var ticked = new Set(PR.defaultTicks(d.items));
    var cur = d.currency || 'EUR';

    /* ---- the user's own account (once) */
    var editing = !d.payerOk;
    var acct = h('section', { class: 'pf-card pf-pr-acct' });
    body.appendChild(acct);
    function drawAcct() {
      acct.innerHTML = '';
      if (!editing) {
        acct.appendChild(h('div', { class: 'pf-pr-acct-row' }, PF.icon('bank', 18), h('span', null, h('b', { text: d.payer.name }), h('small', { class: 'pf-muted', text: ' · ' + PR.maskIban(d.payer.iban) })),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { editing = true; drawAcct(); } }, t('pr_change'))));
        return;
      }
      var f = { name: h('input', { type: 'text', class: 'pf-input', value: d.payer.name, autocomplete: 'name', 'aria-label': t('pr_name'), placeholder: t('pr_name') }),
        iban: h('input', { type: 'text', class: 'pf-input', value: PR.groupIban(d.payer.iban), autocomplete: 'off', spellcheck: 'false', 'aria-label': t('pr_iban'), placeholder: t('pr_iban') }),
        bic: h('input', { type: 'text', class: 'pf-input', value: d.payer.bic, autocomplete: 'off', spellcheck: 'false', 'aria-label': t('pr_bic'), placeholder: t('pr_bic') }) };
      var err = h('p', { class: 'pf-pr-err', role: 'alert', hidden: 'hidden' });
      var save = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
        var local = PR.payerErrors({ name: f.name.value, iban: f.iban.value });
        var fail = function (codes) { err.hidden = false; err.textContent = codes.map(function (k) { return t('pr_e_' + k); }).join(' · '); };
        if (local.length) { fail(local); return; }
        save.disabled = true;
        api('POST', '/payer', { name: f.name.value, iban: f.iban.value, bic: f.bic.value }).then(function (r) { d.payer = r; d.payerOk = true; editing = false; drawAcct(); drawBar(); PF.toast(t('pr_saved')); })
          .catch(function (e) { save.disabled = false; fail((e.data && e.data.fields) || ['payer_iban']); });
      } }, t('pr_save'));
      acct.appendChild(h('div', { class: 'pf-pr-acct-edit' }, h('div', null, h('h3', { text: t('pr_account') }), h('p', { class: 'pf-muted', text: t('pr_account_text') })),
        h('div', { class: 'pf-pr-fields' }, f.name, f.iban, f.bic), err, h('div', null, save)));
    }

    /* ---- sum + date + button */
    var bar = h('section', { class: 'pf-card pf-pr-bar' });
    body.appendChild(bar);
    var date = h('input', { type: 'date', class: 'pf-input', value: d.today, min: d.today, 'aria-label': t('pr_date') });
    var sumEl = h('b', { class: 'pf-pr-sum' }), nEl = h('span', { class: 'pf-muted' });
    var go = h('button', { type: 'button', class: 'pf-btn pf-btn-hero', onclick: function () { start(false); } }, PF.icon('download', 18), h('span', { text: t('pr_create') }));
    bar.appendChild(h('div', { class: 'pf-pr-sumbox' }, h('span', { class: 'pf-muted', text: t('pr_total_pre') }), sumEl, nEl));
    bar.appendChild(h('label', { class: 'pf-pr-date' }, h('span', { class: 'pf-muted', text: t('pr_date') }), date));
    bar.appendChild(go);
    var confirmBox = h('div', { class: 'pf-pr-confirm', hidden: 'hidden' });
    body.appendChild(confirmBox);
    var done = h('div', { class: 'pf-pr-done' });
    body.appendChild(done);

    function drawBar() {
      var tt = PR.totals(d.items, ticked);
      sumEl.textContent = tt.n ? PF.money(tt.cents, cur) : '—';
      nEl.textContent = tt.n ? billsLabel(tt.n) : t('pr_none_selected');
      go.disabled = !tt.n || !d.payerOk;
      bar.classList.toggle('pf-pr-off', !d.payerOk);
    }

    function start(force) {
      var tt = PR.totals(d.items, ticked);
      if (!tt.n) { return; }
      if (tt.risky.length && !force) { drawConfirm(tt.risky); return; }
      confirmBox.hidden = true;
      go.disabled = true;
      go.querySelector('span').textContent = t('pr_creating');
      api('POST', '/file', { ids: Array.from(ticked), date: date.value }).then(function (r) {
        download(r.filename, r.xml);
        go.querySelector('span').textContent = t('pr_create');
        drawDone(r);
        PF.api('GET', '/api/payrun').then(function (n) { d.items = n.items; d.runs = n.runs; ticked = new Set(PR.defaultTicks(n.items)); drawList(); drawRuns(); drawBar(); }).catch(function () {});
      }).catch(function () { go.querySelector('span').textContent = t('pr_create'); drawBar(); PF.toast(t('pr_file_error'), null, null, 'error'); });
    }

    function drawConfirm(risky) {
      confirmBox.hidden = false; confirmBox.innerHTML = '';
      confirmBox.appendChild(h('div', { class: 'pf-note warn pf-pr-warnbox' }, PF.icon('alert', 20), h('div', { class: 'pf-pr-warntext' }, h('b', { text: t('pr_confirm_title') }), h('p', { text: t('pr_confirm_text') }),
        h('ul', null, risky.map(function (i) { return h('li', null, h('b', { text: i.name }), h('span', { text: ' ' + PR.groupIban(i.previousIban) + ' → ' + PR.groupIban(i.iban) })); }))),
        h('div', { class: 'pf-pr-warnbtns' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { risky.forEach(function (i) { ticked.delete(i.id); }); confirmBox.hidden = true; drawList(); drawBar(); } }, t('pr_confirm_skip')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { start(true); } }, t('pr_confirm_go')))));
      confirmBox.scrollIntoView({ behavior: PF.reduced && PF.reduced() ? 'auto' : 'smooth', block: 'center' });
    }

    function drawDone(r) {
      done.innerHTML = '';
      done.appendChild(h('section', { class: 'pf-card pf-pr-donecard' }, h('div', { class: 'pf-pr-donehead' }, PF.icon('check', 22), h('h3', { text: t('pr_done_title', { n: r.count, v: PF.money(r.totalCents, cur) }) })),
        h('ol', { class: 'pf-pr-steps' }, [1, 2, 3].map(function (n) { return h('li', { text: t('pr_step_' + n) }); })),
        h('div', { class: 'pf-pr-donebtns' },
          h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () { api('POST', '/paid', { runId: r.runId }).then(function (m) { PF.toast(t('pr_marked', { n: m.marked })); done.innerHTML = ''; again(); }).catch(c.fail); } }, PF.icon('check', 16), t('pr_mark')),
          h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { download(r.filename, r.xml); } }, t('pr_download_again'))),
        h('p', { class: 'pf-muted pf-pr-note', text: t('pr_note') })));
      done.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    /* ---- the list */
    var listHost = h('div', { class: 'pf-pr-listhost' });
    body.appendChild(listHost);
    function drawList() {
      listHost.innerHTML = '';
      if (!d.items.length) {
        listHost.appendChild(h('div', { class: 'pf-empty slim' }, c.emptyArt('hello'), h('h3', { text: t('pr_empty') }), h('p', { class: 'pf-sub', text: t('pr_empty_text') })));
        return;
      }
      listHost.appendChild(h('div', { class: 'pf-pr-tools' },
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { d.items.forEach(function (i) { ticked.add(i.id); }); drawList(); drawBar(); } }, t('pr_select_all')),
        h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { ticked.clear(); drawList(); drawBar(); } }, t('pr_select_none'))));
      var rows = h('ul', { class: 'pf-pr-rows' });
      d.items.forEach(function (i, idx) {
        var f = i.flags || {}, on = ticked.has(i.id);
        var cb = h('input', { type: 'checkbox', class: 'pf-pr-cb', checked: on ? 'checked' : null, 'aria-label': t('pr_pay', { name: i.name }), onchange: function () { if (cb.checked) { ticked.add(i.id); } else { ticked.delete(i.id); } row.classList.toggle('on', cb.checked); drawBar(); } });
        var tags = [];
        if (f.overdue) { tags.push(h('span', { class: 'pf-pr-tag bad', text: t('pr_overdue') })); } else if (f.soon) { tags.push(h('span', { class: 'pf-pr-tag warn', text: t('pr_week') })); }
        if (f.ibanChanged) { tags.push(h('span', { class: 'pf-pr-tag bad', title: t('pr_new_iban_t', { old: PR.groupIban(i.previousIban), now: PR.groupIban(i.iban) }) }, PF.icon('alert', 12), t('pr_new_iban'))); }
        else if (f.firstTime) { tags.push(h('span', { class: 'pf-pr-tag', text: t('pr_first') })); }
        if (f.exported) { tags.push(h('span', { class: 'pf-pr-tag', text: t('pr_in_file', { d: PF.date(f.exported, 'short') }) })); }
        if (f.review) { tags.push(h('span', { class: 'pf-pr-tag', text: t('pr_in_review') })); }
        var row = h('li', { class: 'pf-pr-row' + (on ? ' on' : '') + (f.ibanChanged ? ' risk' : ''), style: { '--i': Math.min(idx, 12) } },
          h('label', { class: 'pf-pr-pick' }, cb,
            h('span', { class: 'pf-pr-who' }, h('b', { text: i.name }), h('small', { class: 'pf-muted', text: [i.invoiceNo, PR.maskIban(i.iban)].filter(Boolean).join(' · ') })),
            h('span', { class: 'pf-pr-due' + (f.overdue ? ' bad' : ''), text: i.due ? t('pr_due', { d: PF.date(i.due, 'short') }) : t('pr_no_due') }),
            h('b', { class: 'pf-pr-amt', text: PF.money(i.amount, cur) })),
          tags.length ? h('div', { class: 'pf-pr-tags' }, tags) : null,
          f.ibanChanged ? h('p', { class: 'pf-pr-risktext', text: t('pr_new_iban_t', { old: PR.groupIban(i.previousIban), now: PR.groupIban(i.iban) }) }) : null,
          h('a', { class: 'pf-pr-open', href: '#doc/' + i.id, 'aria-label': i.name }, PF.icon('open', 14)));
        rows.appendChild(row);
      });
      listHost.appendChild(rows);
      var sk = d.skipped || {};
      if (sk.noIban || sk.badIban || sk.foreign) { listHost.appendChild(h('p', { class: 'pf-muted pf-pr-skipped', text: t('pr_skipped', { a: sk.noIban, b: sk.badIban, c: sk.foreign }) })); }
    }

    /* ---- earlier files */
    var runsHost = h('div');
    body.appendChild(runsHost);
    function drawRuns() {
      runsHost.innerHTML = '';
      if (!d.runs || !d.runs.length) { return; }
      runsHost.appendChild(h('section', { class: 'pf-card pf-pr-runs' }, h('h3', { text: t('pr_runs') }), h('ul', { class: 'pf-pr-runlist' }, d.runs.map(function (r) {
        return h('li', null, h('span', null, h('b', { text: PF.date(r.date, 'long') }), h('small', { class: 'pf-muted', text: ' · ' + t('pr_run_row', { n: r.count, v: PF.money(r.totalCents, cur) }) })),
          r.paid ? h('span', { class: 'pf-pr-tag ok', text: t('pr_run_paid') }) : h('button', { type: 'button', class: 'pf-btn pf-btn-ghost', onclick: function () { api('POST', '/paid', { runId: r.id }).then(function (m) { PF.toast(t('pr_marked', { n: m.marked })); again(); }).catch(c.fail); } }, t('pr_mark')));
      }))));
    }

    drawAcct(); drawList(); drawRuns(); drawBar();
    body.appendChild(h('p', { class: 'pf-muted pf-pr-note', text: t('pr_note') }));
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = PR; }
})(typeof window !== 'undefined' ? window : globalThis);
