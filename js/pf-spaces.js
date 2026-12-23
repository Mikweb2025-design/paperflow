/* Paperflow - Shared spaces (issue #30): Settings > Spaces, the destination of uploads, the "where" block of a document and
 * the small badge. The server does the work (lib/Service/Spaces.php).
 * Browser: PF.spaces. Node: require() gives the strings and the pure helpers (tests/frontend/spaces.test.js). */
(function (root) {
  'use strict';
  var SP = {};

  SP.STRINGS = {
    en: {
      sub_spaces: 'Spaces', nvd_spaces: 'Shared archive with other users',
      sp_title: 'Shared spaces', sp_sub: 'An archive you keep together with others. What is scanned or uploaded into a space shows for all of its members, with the same categories, details and search. Your personal documents stay private.',
      sp_new: 'New space', sp_name: 'Name', sp_name_ph: 'e.g. Home', sp_create: 'Create space',
      sp_empty: 'No spaces yet', sp_empty_text: 'Create one, for example “Home”, and invite your partner.',
      sp_owner: 'Owner: {name}', sp_you_own: 'Yours', sp_folder: 'Files: {path}', sp_not_mounted: 'The shared folder is not visible to you yet. Accept the share in Nextcloud Files.',
      sp_members: 'Members', sp_nobody: 'Only you so far', sp_invite: 'Invite', sp_user: 'User name', sp_role: 'Rights',
      sp_editor: 'Can add and edit', sp_viewer: 'Can only look', sp_remove: 'Remove', sp_leave: 'Leave space', sp_delete: 'Delete space',
      sp_delete_q: 'Delete the space “{name}”? Its documents become your personal documents again; no file is deleted.', sp_leave_q: 'Leave “{name}”? You no longer see its documents.',
      sp_saved: 'Saved', sp_deleted: 'Space deleted', sp_scan: 'Scan into this space',
      sp_e_user: 'There is no such user, or it is you. Enter the exact user name.', sp_e_role: 'Please choose who can add and edit, and who can only look.', sp_e_name: 'Please enter a name.', sp_e_name_taken: 'You already have a space with this name.',
      sp_e_too_many: 'A space can have up to 5 members.', sp_e_too_many_spaces: 'You can have up to 5 spaces.', sp_e_share_failed: 'Nextcloud did not allow sharing the folder with this user. Ask your administrator about the sharing settings.', sp_e_server: 'That did not work. See the Nextcloud log.',
      sp_personal: 'Personal', sp_all: 'All', sp_shared: 'Shared', sp_scope: 'Which documents', sp_upload_into: 'Upload into',
      sp_where: 'Where', sp_move_to: 'Move to', sp_moved: 'Moved to {name}', sp_in: 'Shared in “{name}” by {owner}', sp_read_only: 'You can look at this document but not change it.',
      sp_uploaded: 'Uploaded into {name}: {n}', sp_dest: 'Destination', sp_suggest: 'Paperflow suggests this belongs in “{name}” — documents from this sender usually end up there. Move it with the selector below.',
      sp_e_disabled: 'Shared spaces are switched off by the administrator.',
    },
    de: {
      sub_spaces: 'Bereiche', nvd_spaces: 'Gemeinsames Archiv mit anderen',
      sp_title: 'Gemeinsame Bereiche', sp_sub: 'Ein Archiv, das du mit anderen führst. Was in einen Bereich gescannt oder hochgeladen wird, sehen alle Mitglieder – mit denselben Kategorien, Angaben und derselben Suche. Deine persönlichen Dokumente bleiben privat.',
      sp_new: 'Neuer Bereich', sp_name: 'Name', sp_name_ph: 'z. B. Zuhause', sp_create: 'Bereich anlegen',
      sp_empty: 'Noch keine Bereiche', sp_empty_text: 'Lege einen an, zum Beispiel „Zuhause“, und lade deine Partnerin oder deinen Partner ein.',
      sp_owner: 'Inhaber: {name}', sp_you_own: 'Deiner', sp_folder: 'Dateien: {path}', sp_not_mounted: 'Der geteilte Ordner ist für dich noch nicht sichtbar. Nimm die Freigabe in Nextcloud Dateien an.',
      sp_members: 'Mitglieder', sp_nobody: 'Bisher nur du', sp_invite: 'Einladen', sp_user: 'Benutzername', sp_role: 'Rechte',
      sp_editor: 'Darf hinzufügen und ändern', sp_viewer: 'Darf nur ansehen', sp_remove: 'Entfernen', sp_leave: 'Bereich verlassen', sp_delete: 'Bereich löschen',
      sp_delete_q: 'Bereich „{name}“ löschen? Seine Dokumente werden wieder deine persönlichen; keine Datei wird gelöscht.', sp_leave_q: '„{name}“ verlassen? Du siehst seine Dokumente dann nicht mehr.',
      sp_saved: 'Gespeichert', sp_deleted: 'Bereich gelöscht', sp_scan: 'In diesen Bereich scannen',
      sp_e_user: 'Diesen Benutzer gibt es nicht, oder das bist du. Gib den genauen Benutzernamen ein.', sp_e_role: 'Bitte wählen: wer darf hinzufügen und ändern, wer darf nur ansehen.', sp_e_name: 'Bitte gib einen Namen ein.', sp_e_name_taken: 'Du hast schon einen Bereich mit diesem Namen.',
      sp_e_too_many: 'Ein Bereich kann bis zu 5 Mitglieder haben.', sp_e_too_many_spaces: 'Du kannst bis zu 5 Bereiche haben.', sp_e_share_failed: 'Nextcloud hat das Teilen des Ordners mit diesem Benutzer nicht erlaubt. Frag deine Administration nach den Freigabe-Einstellungen.', sp_e_server: 'Das hat nicht funktioniert. Siehe Nextcloud-Log.',
      sp_personal: 'Persönlich', sp_all: 'Alle', sp_shared: 'Gemeinsam', sp_scope: 'Welche Dokumente', sp_upload_into: 'Hochladen nach',
      sp_where: 'Wo', sp_move_to: 'Verschieben nach', sp_moved: 'Nach {name} verschoben', sp_in: 'Geteilt in „{name}“ von {owner}', sp_read_only: 'Du darfst dieses Dokument ansehen, aber nicht ändern.',
      sp_uploaded: 'In {name} hochgeladen: {n}', sp_dest: 'Ziel', sp_suggest: 'Paperflow schlägt vor: Dieses Dokument gehört in „{name}“ — Dokumente dieses Absenders landen meist dort. Verschiebe es mit der Auswahl unten.',
      sp_e_disabled: 'Gemeinsame Bereiche sind von der Administration abgeschaltet.',
    },
    it: {
      sub_spaces: 'Spazi', nvd_spaces: 'Archivio condiviso con altri utenti',
      sp_title: 'Spazi condivisi', sp_sub: 'Un archivio da tenere insieme ad altri. Ciò che scansioni o carichi in uno spazio lo vedono tutti i membri, con le stesse categorie, gli stessi dettagli e la stessa ricerca. I tuoi documenti personali restano privati.',
      sp_new: 'Nuovo spazio', sp_name: 'Nome', sp_name_ph: 'es. Casa', sp_create: 'Crea spazio',
      sp_empty: 'Ancora nessuno spazio', sp_empty_text: 'Creane uno, per esempio “Casa”, e invita chi vive con te.',
      sp_owner: 'Proprietario: {name}', sp_you_own: 'Tuo', sp_folder: 'File: {path}', sp_not_mounted: 'La cartella condivisa non è ancora visibile. Accetta la condivisione in File di Nextcloud.',
      sp_members: 'Membri', sp_nobody: 'Per ora solo tu', sp_invite: 'Invita', sp_user: 'Nome utente', sp_role: 'Permessi',
      sp_editor: 'Può aggiungere e modificare', sp_viewer: 'Può solo guardare', sp_remove: 'Rimuovi', sp_leave: 'Esci dallo spazio', sp_delete: 'Elimina spazio',
      sp_delete_q: 'Eliminare lo spazio “{name}”? I suoi documenti tornano tuoi personali; nessun file viene cancellato.', sp_leave_q: 'Uscire da “{name}”? Non vedrai più i suoi documenti.',
      sp_saved: 'Salvato', sp_deleted: 'Spazio eliminato', sp_scan: 'Scansiona in questo spazio',
      sp_e_user: 'Questo utente non esiste, oppure sei tu. Scrivi il nome utente esatto.', sp_e_role: 'Scegli chi può aggiungere e modificare e chi può solo guardare.', sp_e_name: 'Scrivi un nome.', sp_e_name_taken: 'Hai già uno spazio con questo nome.',
      sp_e_too_many: 'Uno spazio può avere fino a 5 membri.', sp_e_too_many_spaces: 'Puoi avere fino a 5 spazi.', sp_e_share_failed: 'Nextcloud non ha permesso di condividere la cartella con questo utente. Chiedi all’amministratore le impostazioni di condivisione.', sp_e_server: 'Non ha funzionato. Vedi il log di Nextcloud.',
      sp_personal: 'Personali', sp_all: 'Tutti', sp_shared: 'Condivisi', sp_scope: 'Quali documenti', sp_upload_into: 'Carica in',
      sp_where: 'Dove si trova', sp_move_to: 'Sposta in', sp_moved: 'Spostato in {name}', sp_in: 'Condiviso in “{name}” da {owner}', sp_read_only: 'Puoi guardare questo documento ma non modificarlo.',
      sp_uploaded: 'Caricati in {name}: {n}', sp_dest: 'Destinazione', sp_suggest: 'Paperflow suggerisce: questo documento va in «{name}» — i documenti di questo mittente finiscono di solito lì. Spostalo con la selezione qui sotto.',
      sp_e_disabled: 'Gli spazi condivisi sono disattivati dall’amministratore.',
    }
  };

  /* ------------------------------------------------------------------ pure helpers */
  SP.byId = function (spaces, id) { return (spaces || []).filter(function (s) { return s.id === id; })[0] || null; };
  /* the spaces an upload may go to: visible and editable */
  SP.targets = function (spaces) { return (spaces || []).filter(function (s) { return s.inbox && s.role === 'editor'; }); };
  /* the folder an upload goes to and the name of the space (null = personal); a space that is gone falls back to personal */
  SP.destination = function (spaces, chosen, personalInbox) {
    var s = SP.byId(SP.targets(spaces), +chosen);
    return s ? { inbox: s.inbox, space: s } : { inbox: personalInbox, space: null };
  };
  /* "show all, personal or shared documents" */
  SP.inScope = function (doc, scope) { return !scope || (scope === 'shared' ? !!doc.spaceId : !doc.spaceId); };
  /* where the owner may move an own document: personal (0) and every own space */
  SP.moveTargets = function (spaces) { return [{ id: 0 }].concat((spaces || []).filter(function (s) { return s.mine; })); };
  SP.errorKey = function (code) { return SP.STRINGS.en['sp_e_' + code] ? 'sp_e_' + code : 'sp_e_server'; };
  /* the space Paperflow learned for this document (phase 2), when it is not already there */
  SP.suggestion = function (doc, spaces) {
    if (!doc || doc.spaceId || !doc.fields || !doc.fields.scopeSuggestion) { return null; }
    return SP.byId(spaces, +doc.fields.scopeSuggestion.spaceId);
  };

  var S = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(SP.STRINGS).forEach(function (l) { Object.assign(S[l], SP.STRINGS[l]); }); }

  /* ------------------------------------------------------------------ browser glue */
  var PF = root.PF;
  if (!PF || !PF.h) { if (typeof module !== 'undefined' && module.exports) { module.exports = SP; } return; }
  var h = PF.h, t = PF.t;
  var KEY = 'pf-destination';
  SP.chosen = function () { try { return +root.localStorage.getItem(KEY) || 0; } catch (e) { return 0; } };
  SP.choose = function (id) { try { root.localStorage.setItem(KEY, String(id || 0)); } catch (e) { /* private mode */ } };

  var chip = function (label, on, click) { return h('button', { type: 'button', class: 'pf-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: click }, label); };

  /* "Upload into: Personal | Home" above the inbox; null when there is nowhere else to go */
  SP.picker = function (spaces) {
    var list = SP.targets(spaces);
    if (!list.length) { return null; }
    var row = h('div', { class: 'pf-chips pf-sp-dest', role: 'group', 'aria-label': t('sp_upload_into') });
    var paint = function () {
      var cur = SP.destination(spaces, SP.chosen(), '').space;
      row.textContent = '';
      row.appendChild(h('span', { class: 'pf-sp-dest-label', text: t('sp_upload_into') }));
      row.appendChild(chip(t('sp_personal'), !cur, function () { SP.choose(0); paint(); }));
      list.forEach(function (s) { row.appendChild(chip(s.name, !!cur && cur.id === s.id, function () { SP.choose(s.id); paint(); })); });
    };
    paint();
    return row;
  };

  SP.badge = function (doc, spaces) {
    if (!doc.spaceId) { return null; }
    var s = SP.byId(spaces, doc.spaceId);
    return h('span', { class: 'pf-sp-badge' }, PF.icon('users', 12), h('span', { text: s ? s.name : t('sp_shared') }));
  };

  /* in the document view: where it is, and (for the owner) the choice to move it */
  SP.docBlock = function (doc, spaces, moved) {
    if (!spaces || !spaces.length) { return null; }
    var s = SP.byId(spaces, doc.spaceId);
    if (doc.shared) {
      return h('div', { class: 'pf-note' }, PF.icon('users', 16), h('span', { text: t('sp_in', { name: s ? s.name : '', owner: s ? s.ownerName : '' }) + (doc.readOnly ? ' ' + t('sp_read_only') : '') }));
    }
    var targets = SP.moveTargets(spaces);
    if (targets.length < 2) { return null; }
    var sel = h('select', { class: 'pf-input', 'aria-label': t('sp_move_to') }, targets.map(function (x) { return h('option', { value: String(x.id), selected: x.id === (doc.spaceId || 0), text: x.id ? x.name : t('sp_personal') }); }));
    sel.addEventListener('change', function () {
      sel.disabled = true;
      var name = sel.options[sel.selectedIndex].text;
      PF.api('POST', '/api/doc/' + doc.id + '/space', { space: +sel.value || null }).then(function () { PF.toast(t('sp_moved', { name: name })); moved(+sel.value || null); })
        .catch(function () { sel.disabled = false; sel.value = String(doc.spaceId || 0); PF.toast(t('sp_e_server'), null, null, 'err'); });
    });
    var row = h('label', { class: 'pf-sp-where' }, h('b', { text: t('sp_where') }), sel);
    var sug = SP.suggestion(doc, spaces);
    if (!sug) { return row; }
    return h('div', null, h('p', { class: 'pf-note' }, PF.icon('users', 16), h('span', { text: t('sp_suggest', { name: sug.name }) })), row);
  };

  /* ------------------------------------------------------------------ Settings > Spaces */
  SP.view = function (host, c) {
    if (c.S.data && c.S.data.spacesEnabled === false) {
      host.appendChild(c.section(t('sp_title'), t('sp_e_disabled'), null));
      return;
    }
    var wrap = h('div', { class: 'pf-settings pf-sp' });
    host.appendChild(c.section(t('sp_title'), t('sp_sub'), null));
    host.appendChild(wrap);
    var fail = function (e) { PF.toast(t(SP.errorKey(e && e.data && e.data.error)), null, null, 'err'); };
    var call = function (method, url, body, done) {
      return PF.api(method, url, body).then(function (r) { c.S.data.spaces = r.spaces; draw(r.spaces); PF.toast(t(done || 'sp_saved')); }).catch(fail);
    };
    var field = function (label, input) { return h('label', { class: 'pf-sp-field' }, h('span', { text: label }), input); };

    function card(s) {
      var members = h('ul', { class: 'pf-sp-members' }, s.members.length ? s.members.map(function (m) {
        return h('li', null, h('span', { class: 'pf-sp-who' }, h('b', { text: m.name }), h('small', { class: 'pf-muted', text: m.uid + ' · ' + t('sp_' + m.role) })),
          s.mine ? h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s', 'aria-label': t('sp_remove') + ': ' + m.name, onclick: function () { call('DELETE', '/api/spaces/' + s.id + '/members/' + encodeURIComponent(m.uid)); } }, PF.icon('close', 14), h('span', { text: t('sp_remove') })) : null);
      }) : [h('li', { class: 'pf-muted', text: t('sp_nobody') })]);
      var invite = null;
      if (s.mine) {
        var user = h('input', { type: 'text', class: 'pf-input', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
        var role = h('select', { class: 'pf-input' }, h('option', { value: 'editor', text: t('sp_editor') }), h('option', { value: 'viewer', text: t('sp_viewer') }));
        invite = h('form', { class: 'pf-sp-row', onsubmit: function (e) { e.preventDefault(); if (user.value.trim()) { call('POST', '/api/spaces/' + s.id + '/members', { user: user.value.trim(), role: role.value }); } } },
          field(t('sp_user'), user), field(t('sp_role'), role), h('button', { type: 'submit', class: 'pf-btn' }, PF.icon('plus', 15), h('span', { text: t('sp_invite') })));
      }
      var end = s.mine
        ? h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s pf-sp-danger', onclick: function () { if (root.confirm(t('sp_delete_q', { name: s.name }))) { call('DELETE', '/api/spaces/' + s.id, null, 'sp_deleted'); } } }, PF.icon('trash', 14), h('span', { text: t('sp_delete') }))
        : h('button', { type: 'button', class: 'pf-btn pf-btn-ghost pf-btn-s pf-sp-danger', onclick: function () { if (root.confirm(t('sp_leave_q', { name: s.name }))) { call('DELETE', '/api/spaces/' + s.id + '/members/' + encodeURIComponent(c.S.data.uid)); } } }, h('span', { text: t('sp_leave') }));
      return h('section', { class: 'pf-card pf-sp-card', dataset: { space: s.id } },
        h('h3', null, PF.icon('users', 18), ' ', s.name),
        h('p', { class: 'pf-muted', text: (s.mine ? t('sp_you_own') : t('sp_owner', { name: s.ownerName })) }),
        s.folder ? h('p', { class: 'pf-muted', text: t('sp_folder', { path: s.folder }) }) : h('p', { class: 'pf-note warn' }, PF.icon('alert', 16), h('span', { text: t('sp_not_mounted') })),
        h('h4', { text: t('sp_members') }), members, invite,
        h('div', { class: 'pf-sp-actions' }, s.inbox && s.role === 'editor' ? h('a', { class: 'pf-btn pf-btn-s', href: PF.url('/scan?space=' + s.id), target: '_blank', rel: 'noopener' }, PF.icon('camera', 14), h('span', { text: t('sp_scan') })) : null, end));
    }

    function draw(spaces) {
      wrap.textContent = '';
      var name = h('input', { type: 'text', class: 'pf-input', maxlength: '64', placeholder: t('sp_name_ph') });
      wrap.appendChild(h('form', { class: 'pf-card pf-sp-new', onsubmit: function (e) { e.preventDefault(); if (name.value.trim()) { call('POST', '/api/spaces', { name: name.value.trim() }); } } },
        h('h3', { text: t('sp_new') }), h('div', { class: 'pf-sp-row' }, field(t('sp_name'), name), h('button', { type: 'submit', class: 'pf-btn pf-btn-primary' }, PF.icon('plus', 15), h('span', { text: t('sp_create') })))));
      if (!spaces.length) { wrap.appendChild(h('div', { class: 'pf-empty' }, h('h3', { text: t('sp_empty') }), h('p', { class: 'pf-sub', text: t('sp_empty_text') }))); }
      spaces.forEach(function (s) { wrap.appendChild(card(s)); });
    }
    PF.api('GET', '/api/spaces').then(function (r) { c.S.data.spaces = r.spaces; draw(r.spaces); }).catch(fail);
  };

  PF.spaces = SP;
  if (typeof module !== 'undefined' && module.exports) { module.exports = SP; }
}(typeof window !== 'undefined' ? window : globalThis));
