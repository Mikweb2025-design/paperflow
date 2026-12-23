'use strict';
/* node tests/frontend/spaces.test.js - pure helpers and strings of js/pf-spaces.js (the view is checked in the browser harness). */
const path = require('path');
const root = path.join(__dirname, '..', '..');
const SP = require(path.join(root, 'js/pf-spaces.js'));
const S = require(path.join(root, 'js/pf-i18n.js'));
let failed = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.error('FAIL', m); } };

const spaces = [
  { id: 1, name: 'Home', mine: true, role: 'editor', inbox: 'Paperflow/Spaces/Home/Inbox' },
  { id: 2, name: 'Office', mine: false, role: 'editor', inbox: 'Paperflow/Spaces/Office/Inbox' },
  { id: 3, name: 'Read', mine: false, role: 'viewer', inbox: 'Paperflow/Spaces/Read/Inbox' },
  { id: 4, name: 'NoFolder', mine: true, role: 'editor', inbox: null }
];

ok(SP.byId(spaces, 2).name === 'Office' && SP.byId(spaces, 9) === null && SP.byId(null, 1) === null, 'byId finds a space or returns null');
ok(JSON.stringify(SP.targets(spaces).map((s) => s.id)) === '[1,2]', 'targets: only visible spaces with an inbox and editor rights');
ok(SP.targets(null).length === 0 && SP.targets([]).length === 0, 'targets of nothing is empty');

const personal = 'Paperflow/Inbox';
const dOwn = SP.destination(spaces, 1, personal);
ok(dOwn.space && dOwn.space.name === 'Home' && dOwn.inbox === spaces[0].inbox, 'destination is the chosen own space');
ok(SP.destination(spaces, 2, personal).space.name === 'Office', 'destination may be a space shared with editor rights');
const dViewer = SP.destination(spaces, 3, personal);
ok(dViewer.space === null && dViewer.inbox === personal, 'a viewer space is not an upload destination');
ok(SP.destination(spaces, 4, personal).space === null, 'a space without a mounted folder falls back to personal');
ok(SP.destination(spaces, 0, personal).space === null && SP.destination(spaces, 99, personal).inbox === personal, 'no or unknown choice means personal');
ok(SP.destination(null, 1, personal).space === null, 'destination without spaces is personal');

ok(SP.inScope({ spaceId: 5 }, '') === true && SP.inScope({}, '') === true, 'empty scope shows everything');
ok(SP.inScope({ spaceId: 5 }, 'shared') === true && SP.inScope({}, 'shared') === false, 'shared scope shows only space documents');
ok(SP.inScope({ spaceId: 5 }, 'personal') === false && SP.inScope({ spaceId: null }, 'personal') === true, 'personal scope hides space documents');

const moves = SP.moveTargets(spaces);
ok(moves[0].id === 0 && JSON.stringify(moves.map((s) => s.id)) === '[0,1,4]', 'move targets: personal plus the spaces this user owns');
ok(SP.moveTargets([]).length === 1 && SP.moveTargets(null).length === 1, 'without own spaces only personal remains');

ok(SP.errorKey('user') === 'sp_e_user' && SP.errorKey('too_many_spaces') === 'sp_e_too_many_spaces', 'known error codes map to their string');
ok(SP.errorKey('role') === 'sp_e_role' && SP.errorKey('not_found') === 'sp_e_server' && SP.errorKey('') === 'sp_e_server', 'unknown error codes fall back to the server string');

for (const l of ['de', 'it']) {
  ok(Object.keys(SP.STRINGS.en).filter((k) => k.startsWith('sp_') || k === 'sub_spaces' || k === 'nvd_spaces')
    .every((k) => k in SP.STRINGS[l] && SP.STRINGS[l][k].trim()), l + ' has every space string');
  ok(Object.keys(SP.STRINGS.en).every((k) => {
    const a = (SP.STRINGS.en[k].match(/\{\w+\}/g) || []).sort().join();
    const b = (SP.STRINGS[l][k].match(/\{\w+\}/g) || []).sort().join();
    return a === b;
  }), l + ' space strings keep the same placeholders');
}
ok(S.en.sub_spaces === 'Spaces' && S.de.sub_spaces === 'Bereiche' && S.it.sp_title === 'Spazi condivisi', 'strings are merged into the translator');
ok(S.en.not_doc_moved && S.de.not_doc_moved && S.it.not_doc_moved, 'the "No document" moved note exists in every language');

ok(SP.suggestion({ spaceId: null, fields: { scopeSuggestion: { spaceId: 2 } } }, spaces).name === 'Office', 'suggestion resolves to its space');
ok(SP.suggestion({ spaceId: 1, fields: { scopeSuggestion: { spaceId: 2 } } }, spaces) === null, 'no suggestion when the document is already shared');
ok(SP.suggestion({ spaceId: null, fields: {} }, spaces) === null, 'no suggestion without one from the server');
ok(SP.suggestion(null, spaces) === null && SP.suggestion({ fields: { scopeSuggestion: { spaceId: 9 } } }, spaces) === null, 'unknown or missing suggestion space is null');
ok(SP.errorKey('disabled') === 'sp_e_disabled', 'the admin switch has its own error text');

console.log((failed ? 'FAILED' : 'OK') + ': ' + checks + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
