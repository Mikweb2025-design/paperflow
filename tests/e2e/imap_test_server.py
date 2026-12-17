#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Small IMAP4rev1 test server in pure Python stdlib for the Paperflow Mail-in end-to-end tests.

Supports implicit TLS, STARTTLS, plaintext-only and STARTTLS-refused modes; LOGIN and AUTHENTICATE PLAIN;
CAPABILITY, LIST, SELECT/EXAMINE, UID SEARCH/FETCH/STORE/COPY/MOVE, CREATE, EXPUNGE, LOGOUT; a hostile mode
that answers a UID FETCH with broken output; and a control file to reload the mailbox or reset UIDVALIDITY.

  tests/e2e/imap_test_server.py --port 1993 --mode tls --cert cert.pem --key key.pem \
      --mailbox tests/e2e/.mail-fixture/mailbox --state /tmp/imap-state.json --control /tmp/imap-control.json

Never used outside the tests. No external dependencies.
"""
import argparse
import base64
import email
import email.policy
import email.utils
import json
import os
import re
import signal
import socket
import socketserver
import ssl
import sys
import threading
import time

HOSTILE = {
    'huge_literal', 'negative_literal', 'nonnumeric_literal', 'endless_line', 'missing_crlf',
    'tag_mismatch', 'untagged_flood', 'never_ok', 'injected', 'bye', 'hostile_greeting',
}


def quote(value):
    if value is None:
        return 'NIL'
    s = str(value).replace('\r', ' ').replace('\n', ' ').replace('\x00', '')
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


def addr_list(addresses):
    if not addresses:
        return 'NIL'
    out = []
    for a in addresses:
        name = a.display_name if a.display_name else None
        addr = a.addr_spec or ''
        if '@' in addr:
            mailbox, host = addr.rsplit('@', 1)
        else:
            mailbox, host = addr, ''
        out.append('(' + quote(name) + ' NIL ' + quote(mailbox or None) + ' ' + quote(host or None) + ')')
    return '(' + ''.join(out) + ')'


class Message:
    def __init__(self, ident, raw, flags=None):
        self.ident = ident
        self.raw = raw
        self.flags = list(flags or [])
        self.uid = 0
        self.parsed = email.message_from_bytes(raw, policy=email.policy.default)
        self.envelope = self._envelope()
        self.bodystructure = self._bodystructure(self.parsed)

    def _envelope(self):
        m = self.parsed
        try:
            date_hdr = str(m.get('Date', '') or '')
        except Exception:
            date_hdr = ''
        subject = ''
        try:
            subject = str(m.get('Subject', '') or '')
        except Exception:
            subject = ''
        def addrs(header):
            try:
                v = m.get_all(header, [])
                out = []
                for h in v:
                    out.extend(list(h.addresses))
                return out
            except Exception:
                return []
        mid = ''
        try:
            mid = str(m.get('Message-ID', '') or '')
        except Exception:
            mid = ''
        frm = addrs('From')
        to = addrs('To')
        cc = addrs('Cc')
        return '(' + ' '.join([
            quote(date_hdr), quote(subject), addr_list(frm), addr_list(frm), addr_list(frm),
            addr_list(to), addr_list(cc), 'NIL', 'NIL', quote(mid),
        ]) + ')'

    def _bodystructure(self, part):
        if part.is_multipart():
            subtype = (part.get_content_subtype() or 'mixed').upper()
            children = ' '.join(self._bodystructure(p) for p in part.get_payload())
            return '(' + children + ' ' + quote(subtype) + ')'
        ctype = (part.get_content_maintype() or 'text').upper()
        subtype = (part.get_content_subtype() or 'plain').upper()
        params = part.get_params(failobj=[])
        plist = []
        for k, v in params[1:]:
            plist.append(quote(k.upper()) + ' ' + quote(str(v)))
        param_s = '(' + ' '.join(plist) + ')' if plist else 'NIL'
        payload = part.get_payload(decode=False)
        try:
            size = len(payload) if isinstance(payload, (bytes, str)) else 0
        except Exception:
            size = 0
        enc = (part.get('Content-Transfer-Encoding', '7BIT') or '7BIT').upper()
        lines = 1
        if isinstance(payload, str):
            lines = payload.count('\n') + 1
        return '(' + ' '.join([quote(ctype), quote(subtype), param_s, 'NIL', 'NIL', quote(enc), str(size), str(lines)]) + ')'


class Store:
    def __init__(self, args):
        self.args = args
        self.lock = threading.Lock()
        self.mailbox_dir = args.mailbox
        self.uidvalidity = 111
        self.folders = {}
        self.folder_validity = {}
        self.folder_uidnext = {}
        self.last_control_seq = 0
        self.stats = {'connections': 0, 'auth_ok': 0, 'auth_fail': 0, 'fetches': 0, 'stores': 0, 'copies': 0, 'moves': 0, 'deletes': 0, 'hostile': 0, 'commands': 0}
        self._load(initial=True)

    def _load(self, initial=False):
        manifest = {}
        mf = os.path.join(self.mailbox_dir, 'mailbox.json')
        if os.path.isfile(mf):
            try:
                manifest = json.load(open(mf, encoding='utf-8'))
            except Exception:
                manifest = {}
        entries = []
        if manifest.get('messages'):
            for item in manifest['messages']:
                entries.append((item['file'], list(item.get('flags') or [])))
        else:
            for fn in sorted(os.listdir(self.mailbox_dir)):
                if fn.endswith('.eml'):
                    entries.append((fn, []))
        self.folders = {'INBOX': []}
        self.folder_validity = {'INBOX': int(manifest.get('uidvalidity', self.uidvalidity))}
        self.uidvalidity = self.folder_validity['INBOX']
        uid = 1
        for fn, flags in entries:
            path = os.path.join(self.mailbox_dir, fn)
            if not os.path.isfile(path):
                continue
            msg = Message(fn, open(path, 'rb').read(), flags)
            msg.uid = uid
            uid += 1
            self.folders['INBOX'].append(msg)
        self.folder_uidnext = {'INBOX': uid}
        self.folder_validity.setdefault('Archive', 501)
        self.folder_validity.setdefault('Paperflow', 601)
        for f in ('Archive', 'Paperflow'):
            self.folders.setdefault(f, [])
            self.folder_uidnext.setdefault(f, 1)
        if not initial:
            self._save()

    def _save(self):
        path = self.args.state
        if not path:
            return
        out = {'uidvalidity': self.uidvalidity, 'stats': self.stats, 'folders': {}}
        for name, msgs in self.folders.items():
            out['folders'][name] = [
                {'uid': m.uid, 'id': m.ident, 'flags': list(m.flags),
                 'message_id': str(m.parsed.get('Message-ID', '') or ''), 'subject': str(m.parsed.get('Subject', '') or '')}
                for m in msgs
            ]
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)

    def apply_control(self):
        path = self.args.control
        if not path or not os.path.isfile(path):
            return
        try:
            data = json.load(open(path, encoding='utf-8'))
        except Exception:
            return
        seq = int(data.get('seq', 0))
        if seq <= self.last_control_seq:
            return
        self.last_control_seq = seq
        if data.get('reload'):
            self._load(initial=True)
            self.uidvalidity = int(data.get('uidvalidity', self.uidvalidity + 1))
            self.folder_validity['INBOX'] = self.uidvalidity
            self._save()
        elif 'uidvalidity' in data:
            self.uidvalidity = int(data['uidvalidity'])
            self.folder_validity['INBOX'] = self.uidvalidity
            self._save()
        if data.get('append'):
            for item in data['append']:
                path2 = os.path.join(self.mailbox_dir, item['file'])
                if not os.path.isfile(path2):
                    continue
                msg = Message(item['file'], open(path2, 'rb').read(), item.get('flags') or [])
                msg.uid = self.folder_uidnext['INBOX']
                self.folder_uidnext['INBOX'] += 1
                self.folders['INBOX'].append(msg)
            self._save()

    def new_folder(self, name):
        if name in self.folders:
            return False
        self.folders[name] = []
        self.folder_validity[name] = 700 + len(self.folders)
        self.folder_uidnext[name] = 1
        self._save()
        return True


class Handler(socketserver.BaseRequestHandler):
    def setup(self):
        self.sock = self.request
        self.buf = b''
        self.authed = False
        self.selected = None
        self.readonly = False
        self.tls = False
        self.closed = False
        self.args = self.server.args
        self.store = self.server.store
        self.tls_ctx = self.server.tls_ctx
        self.hostile_done = False
        with self.store.lock:
            self.store.stats['connections'] += 1
            self.store._save()

    def send(self, data):
        if isinstance(data, str):
            data = data.encode('utf-8', 'surrogateescape')
        try:
            self.sock.sendall(data)
            return True
        except Exception:
            self.closed = True
            return False

    def readline(self):
        while b'\n' not in self.buf:
            try:
                chunk = self.sock.recv(65536)
            except Exception:
                return None
            if not chunk:
                return None
            self.buf += chunk
            if len(self.buf) > 2 * 1024 * 1024:
                return None
        line, self.buf = self.buf.split(b'\n', 1)
        if line.endswith(b'\r'):
            line = line[:-1]
        return line

    def handle(self):
        if self.args.mode == 'tls':
            try:
                self.sock = self.tls_ctx.wrap_socket(self.sock, server_side=True)
                self.tls = True
            except Exception:
                return
        if self.args.hostile == 'hostile_greeting':
            self._hostile_greeting()
            return
        if self.args.mode == 'tls':
            self.send(b'* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Paperflow test IMAP ready\r\n')
        elif self.args.mode in ('starttls', 'refuse-starttls'):
            self.send(b'* OK [CAPABILITY IMAP4rev1 STARTTLS AUTH=PLAIN] Paperflow test IMAP ready\r\n')
        else:
            self.send(b'* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Paperflow test IMAP ready\r\n')
        while not self.closed:
            line = self.readline()
            if line is None:
                break
            try:
                text = line.decode('utf-8', 'surrogateescape')
            except Exception:
                break
            if not text.strip():
                continue
            parts = text.split(' ', 2)
            if len(parts) < 2:
                continue
            tag, cmd = parts[0], parts[1].upper()
            rest = parts[2] if len(parts) > 2 else ''
            with self.store.lock:
                self.store.stats['commands'] += 1
                self.store.apply_control()
            if cmd == 'LOGOUT':
                self.send('* BYE Logging out\r\n')
                self.send(tag + ' OK LOGOUT completed\r\n')
                break
            if cmd == 'STARTTLS':
                self._cmd_starttls(tag)
                continue
            if cmd == 'CAPABILITY':
                caps = self._caps()
                self.send('* CAPABILITY ' + ' '.join(caps) + '\r\n' + tag + ' OK CAPABILITY completed\r\n')
                continue
            if cmd == 'NOOP':
                self.send(tag + ' OK NOOP completed\r\n')
                continue
            if cmd == 'AUTHENTICATE':
                self._cmd_authenticate(tag, rest)
                continue
            if cmd == 'LOGIN':
                self._cmd_login(tag, rest)
                continue
            if not self.authed:
                self.send(tag + ' NO not authenticated\r\n')
                continue
            if cmd == 'LIST' or cmd == 'LSUB':
                with self.store.lock:
                    names = list(self.store.folders.keys())
                out = ''
                for n in names:
                    out += '* LIST (\\HasNoChildren) "/" ' + quote(n) + '\r\n'
                self.send(out + tag + ' OK LIST completed\r\n')
                continue
            if cmd in ('SELECT', 'EXAMINE'):
                self._cmd_select(tag, rest, cmd == 'EXAMINE')
                continue
            if cmd == 'CREATE':
                self._cmd_create(tag, rest)
                continue
            if cmd == 'EXPUNGE':
                self._cmd_expunge(tag)
                continue
            if cmd == 'CLOSE':
                self.selected = None
                self.send(tag + ' OK CLOSE completed\r\n')
                continue
            if cmd == 'UID':
                self._cmd_uid(tag, rest)
                continue
            if cmd in ('SEARCH', 'FETCH', 'STORE', 'COPY'):
                self._cmd_uid(tag, cmd + ' ' + rest)
                continue
            self.send(tag + ' BAD unknown command\r\n')
        try:
            self.sock.close()
        except Exception:
            pass

    def _caps(self):
        caps = ['IMAP4rev1', 'AUTH=PLAIN']
        if self.args.mode in ('starttls', 'refuse-starttls') and not self.tls:
            caps.append('STARTTLS')
        if not self.args.no_move:
            caps.append('MOVE')
        return caps

    def _cmd_starttls(self, tag):
        if self.args.mode == 'refuse-starttls':
            self.send(tag + ' NO STARTTLS refused by test server\r\n')
            return
        if self.args.mode != 'starttls' or self.tls:
            self.send(tag + ' BAD STARTTLS not available\r\n')
            return
        self.send(tag + ' OK Begin TLS negotiation now\r\n')
        try:
            self.sock = self.tls_ctx.wrap_socket(self.sock, server_side=True)
            self.tls = True
            self.buf = b''
        except Exception:
            self.closed = True

    def _unquote(self, s):
        s = s.strip()
        if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
            out = []
            i = 1
            while i < len(s) - 1:
                if s[i] == '\\' and i + 1 < len(s) - 1:
                    out.append(s[i + 1])
                    i += 2
                else:
                    out.append(s[i])
                    i += 1
            return ''.join(out)
        return s

    def _split_args(self, rest):
        out = []
        i = 0
        n = len(rest)
        while i < n:
            while i < n and rest[i] == ' ':
                i += 1
            if i >= n:
                break
            if rest[i] == '"':
                j = i + 1
                buf = []
                while j < n:
                    if rest[j] == '\\' and j + 1 < n:
                        buf.append(rest[j + 1])
                        j += 2
                        continue
                    if rest[j] == '"':
                        j += 1
                        break
                    buf.append(rest[j])
                    j += 1
                out.append(''.join(buf))
                i = j
            else:
                j = rest.find(' ', i)
                if j < 0:
                    j = n
                out.append(rest[i:j])
                i = j
        return out

    def _check_credentials(self, user, pw):
        ok = user == self.args.user and pw == self.args.password
        with self.store.lock:
            self.store.stats['auth_ok' if ok else 'auth_fail'] += 1
            self.store._save()
        return ok

    def _cmd_login(self, tag, rest):
        args = self._split_args(rest)
        if len(args) < 2:
            self.send(tag + ' BAD LOGIN arguments\r\n')
            return
        if self._check_credentials(args[0], args[1]):
            self.authed = True
            self.send(tag + ' OK LOGIN completed\r\n')
        else:
            self.send(tag + ' NO LOGIN failed\r\n')

    def _cmd_authenticate(self, tag, rest):
        args = rest.split()
        mech = args[0].upper() if args else ''
        if mech != 'PLAIN':
            self.send(tag + ' NO unsupported mechanism\r\n')
            return
        payload = ''
        if len(args) > 1:
            payload = args[1]
        else:
            self.send('+ \r\n')
            line = self.readline()
            if line is None:
                self.closed = True
                return
            payload = line.decode('ascii', 'ignore').strip()
        try:
            raw = base64.b64decode(payload, validate=False)
            parts = raw.split(b'\x00')
            if len(parts) != 3:
                raise ValueError('bad sasl')
            user = parts[1].decode('utf-8')
            pw = parts[2].decode('utf-8')
        except Exception:
            self.send(tag + ' NO invalid AUTHENTICATE payload\r\n')
            return
        if self._check_credentials(user, pw):
            self.authed = True
            self.send(tag + ' OK AUTHENTICATE completed\r\n')
        else:
            self.send(tag + ' NO AUTHENTICATE failed\r\n')

    def _cmd_select(self, tag, rest, readonly):
        args = self._split_args(rest)
        name = args[0] if args else 'INBOX'
        with self.store.lock:
            self.store.apply_control()
            msgs = self.store.folders.get(name)
            if msgs is None:
                self.send(tag + ' NO [NONEXISTENT] no such mailbox\r\n')
                return
            exists = len(msgs)
            validity = self.store.folder_validity.get(name, 111)
            uidnext = self.store.folder_uidnext.get(name, 1)
        self.selected = name
        self.readonly = readonly
        self.send('* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)\r\n'
                  + '* ' + str(exists) + ' EXISTS\r\n'
                  + '* 0 RECENT\r\n'
                  + '* OK [UIDVALIDITY ' + str(validity) + '] UIDs valid\r\n'
                  + '* OK [UIDNEXT ' + str(uidnext) + '] Predicted next UID\r\n'
                  + '* OK [PERMANENTFLAGS (\\Seen \\Deleted \\*)] Limited\r\n'
                  + tag + ' OK [' + ('READ-ONLY' if readonly else 'READ-WRITE') + '] SELECT completed\r\n')

    def _cmd_create(self, tag, rest):
        args = self._split_args(rest)
        name = args[0] if args else ''
        with self.store.lock:
            ok = self.store.new_folder(name)
        if ok:
            self.send(tag + ' OK CREATE completed\r\n')
        else:
            self.send(tag + ' NO mailbox exists\r\n')

    def _cmd_expunge(self, tag):
        if self.selected is None:
            self.send(tag + ' NO no mailbox selected\r\n')
            return
        with self.store.lock:
            msgs = self.store.folders.get(self.selected, [])
            keep = []
            expunged = 0
            for i, m in enumerate(msgs):
                if any(f.lower() == '\\deleted' for f in m.flags):
                    expunged += 1
                    self.store.stats['deletes'] += 1
                else:
                    keep.append(m)
            self.store.folders[self.selected] = keep
            self.store._save()
        self.send(''.join('* %d EXPUNGE\r\n' % (i + 1) for i in range(expunged)) + tag + ' OK EXPUNGE completed\r\n')

    def _parse_set(self, spec, msgs):
        out = []
        for part in spec.split(','):
            if ':' in part:
                a, b = part.split(':', 1)
                try:
                    lo = int(a) if a != '*' else (max([m.uid for m in msgs]) if msgs else 0)
                    hi = int(b) if b != '*' else (max([m.uid for m in msgs]) if msgs else 0)
                except ValueError:
                    continue
                for m in msgs:
                    if lo <= m.uid <= hi:
                        out.append(m)
            else:
                try:
                    n = int(part)
                except ValueError:
                    continue
                for m in msgs:
                    if m.uid == n:
                        out.append(m)
        seen = set()
        uniq = []
        for m in out:
            if id(m) not in seen:
                seen.add(id(m))
                uniq.append(m)
        return uniq

    def _cmd_uid(self, tag, rest):
        parts = rest.split(' ', 1)
        sub = parts[0].upper()
        args = parts[1] if len(parts) > 1 else ''
        if sub == 'SEARCH':
            self._cmd_search(tag, args)
            return
        if sub == 'FETCH':
            self._cmd_fetch(tag, args)
            return
        if sub == 'STORE':
            self._cmd_store(tag, args)
            return
        if sub in ('COPY', 'MOVE'):
            self._cmd_copy_move(tag, args, sub == 'MOVE')
            return
        self.send(tag + ' BAD unknown UID command\r\n')

    def _selected_msgs(self):
        if self.selected is None:
            return None
        with self.store.lock:
            return list(self.store.folders.get(self.selected, []))

    def _cmd_search(self, tag, args):
        msgs = self._selected_msgs()
        if msgs is None:
            self.send(tag + ' NO no mailbox selected\r\n')
            return
        up = args.upper()
        out = []
        for m in msgs:
            lf = [f.lower() for f in m.flags]
            if 'UNSEEN' in up and '\\seen' in lf:
                continue
            if 'SEEN' in up and 'UNSEEN' not in up and '\\seen' not in lf:
                continue
            out.append(m.uid)
        self.send('* SEARCH' + ('' if not out else ' ' + ' '.join(str(u) for u in out)) + '\r\n' + tag + ' OK SEARCH completed\r\n')

    def _hostile_greeting(self):
        kind = self.args.hostile
        with self.store.lock:
            self.store.stats['hostile'] += 1
            self.store._save()
        try:
            if kind == 'hostile_greeting':
                self.send(b'* BYE no service\r\n')
                time.sleep(0.5)
            elif kind == 'never_ok':
                for _ in range(6000):
                    self.send(b'* OK chatter\r\n')
                time.sleep(2)
        except Exception:
            pass

    def _trigger_hostile(self):
        """Runs the configured hostile answer once; returns True when it handled the response."""
        kind = self.args.hostile
        if kind not in HOSTILE or kind == 'hostile_greeting' or self.hostile_done:
            return False
        self.hostile_done = True
        with self.store.lock:
            self.store.stats['hostile'] += 1
            self.store._save()
        try:
            if kind == 'huge_literal':
                self.send(b'* 1 FETCH (UID 1 BODY[] {999999999}\r\n')
                time.sleep(3)
            elif kind == 'negative_literal':
                self.send(b'* 1 FETCH (UID 1 BODY[] {-5}\r\n')
                time.sleep(1)
            elif kind == 'nonnumeric_literal':
                self.send(b'* 1 FETCH (UID 1 BODY[] {abc}\r\n')
                time.sleep(1)
            elif kind == 'endless_line':
                chunk = b'A' * 65536
                for _ in range(24):
                    if not self.send(chunk):
                        break
                time.sleep(1)
            elif kind == 'missing_crlf':
                self.send(b'* 1 FETCH (UID 1 FLAGS ())\n')
                time.sleep(1)
            elif kind == 'tag_mismatch':
                self.send(b'Z9 OK wrong tag\r\n')
                time.sleep(1)
            elif kind == 'untagged_flood':
                for _ in range(5100):
                    if not self.send(b'* OK chatter\r\n'):
                        break
                time.sleep(1)
            elif kind == 'never_ok':
                for _ in range(6000):
                    if not self.send(b'* OK chatter\r\n'):
                        break
                time.sleep(1)
            elif kind == 'injected':
                self.send(b'* 1 FETCH (UID 1 FLAGS ())\r\n* BAD injected line\r\n+ go ahead\r\n')
                time.sleep(1)
            elif kind == 'bye':
                self.send(b'* BYE server goes away\r\n')
                time.sleep(1)
        except Exception:
            pass
        self.closed = True
        return True

    def _cmd_fetch(self, tag, args):
        if self._trigger_hostile():
            return
        msgs = self._selected_msgs()
        if msgs is None:
            self.send(tag + ' NO no mailbox selected\r\n')
            return
        parts = args.split(' ', 1)
        spec = parts[0]
        items = parts[1] if len(parts) > 1 else ''
        up = items.upper()
        want_meta = any(k in up for k in ('ENVELOPE', 'BODYSTRUCTURE', 'FLAGS'))
        want_body = ('RFC822' in up) or ('BODY.PEEK[]' in up) or ('BODY[]' in up) or ('BODY.PEEK' in up and '[' in up and 'HEADER' not in up)
        with self.store.lock:
            targets = self._parse_set(spec, msgs)
            snapshot = [(i + 1, m.uid, list(m.flags), m.envelope, m.bodystructure, m.raw) for i, m in enumerate(msgs) if m in targets]
            self.store.stats['fetches'] += 1
            self.store._save()
        for seq, uid, flags, env, bs, raw in snapshot:
            if want_body:
                key = 'RFC822' if ('RFC822' in up and 'BODY' not in up) else 'BODY[]'
                self.send('* ' + str(seq) + ' FETCH (UID ' + str(uid) + ' ' + key + ' {' + str(len(raw)) + '}\r\n')
                self.send(raw)
                self.send(')\r\n')
            else:
                fields = ['UID ' + str(uid)]
                if 'FLAGS' in up:
                    fields.append('FLAGS (' + ' '.join(flags) + ')')
                if 'ENVELOPE' in up:
                    fields.append('ENVELOPE ' + env)
                if 'BODYSTRUCTURE' in up:
                    fields.append('BODYSTRUCTURE ' + bs)
                self.send('* ' + str(seq) + ' FETCH (' + ' '.join(fields) + ')\r\n')
        self.send(tag + ' OK FETCH completed\r\n')

    def _cmd_store(self, tag, args):
        msgs = self._selected_msgs()
        if msgs is None:
            self.send(tag + ' NO no mailbox selected\r\n')
            return
        parts = args.split(' ', 2)
        if len(parts) < 3:
            self.send(tag + ' BAD STORE arguments\r\n')
            return
        spec, action, flaglist = parts
        action_up = action.upper()
        flags = re.findall(r'\\?[A-Za-z]+', flaglist)
        silent = '.SILENT' in action_up
        mode = action_up.split('.')[0]
        with self.store.lock:
            targets = self._parse_set(spec, msgs)
            out = ''
            for m in targets:
                if mode == '+FLAGS':
                    for f in flags:
                        if not any(x.lower() == f.lower() for x in m.flags):
                            m.flags.append(f)
                elif mode == '-FLAGS':
                    m.flags = [x for x in m.flags if x.lower() not in [f.lower() for f in flags]]
                else:
                    m.flags = list(flags)
                self.store.stats['stores'] += 1
                if not silent:
                    seq = msgs.index(m) + 1
                    out += '* ' + str(seq) + ' FETCH (UID ' + str(m.uid) + ' FLAGS (' + ' '.join(m.flags) + '))\r\n'
            self.store._save()
        self.send(out + tag + ' OK STORE completed\r\n')

    def _cmd_copy_move(self, tag, args, move):
        msgs = self._selected_msgs()
        if msgs is None:
            self.send(tag + ' NO no mailbox selected\r\n')
            return
        parts = args.split(' ', 1)
        if len(parts) < 2:
            self.send(tag + ' BAD COPY arguments\r\n')
            return
        spec = parts[0]
        target = self._split_args(parts[1])[0] if self._split_args(parts[1]) else ''
        with self.store.lock:
            if target not in self.store.folders:
                self.send(tag + ' NO [TRYCREATE] no such mailbox\r\n')
                return
            targets = self._parse_set(spec, msgs)
            for m in targets:
                copy = Message(m.ident, m.raw, list(m.flags))
                copy.uid = self.store.folder_uidnext[target]
                self.store.folder_uidnext[target] += 1
                self.store.folders[target].append(copy)
                self.store.stats['copies' if not move else 'moves'] += 1
            if move:
                ids = {id(m) for m in targets}
                self.store.folders[self.selected] = [m for m in msgs if id(m) not in ids]
            self.store._save()
        self.send(tag + ' OK ' + ('MOVE' if move else 'COPY') + ' completed\r\n')


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bind', default='0.0.0.0')
    ap.add_argument('--port', type=int, required=True)
    ap.add_argument('--mode', choices=['tls', 'starttls', 'refuse-starttls', 'plain'], default='tls')
    ap.add_argument('--cert', default='')
    ap.add_argument('--key', default='')
    ap.add_argument('--user', default='mailuser')
    ap.add_argument('--password', default='mailsecret')
    ap.add_argument('--mailbox', required=True)
    ap.add_argument('--state', default='')
    ap.add_argument('--control', default='')
    ap.add_argument('--pidfile', default='')
    ap.add_argument('--hostile', choices=sorted(HOSTILE) + ['none'], default='none')
    ap.add_argument('--no-move', action='store_true')
    ap.add_argument('--log', default='')
    args = ap.parse_args()
    if args.hostile == 'none':
        args.hostile = ''
    tls_ctx = None
    if args.mode in ('tls', 'starttls', 'refuse-starttls'):
        tls_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls_ctx.load_cert_chain(args.cert, args.key)
        tls_ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    store = Store(args)
    store._save()
    srv = Server((args.bind, args.port), Handler)
    srv.args = args
    srv.store = store
    srv.tls_ctx = tls_ctx
    if args.pidfile:
        with open(args.pidfile, 'w') as f:
            f.write(str(os.getpid()))

    def stop(*_):
        threading.Thread(target=srv.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    print('imap-test-server listening on %s:%d mode=%s hostile=%s' % (args.bind, args.port, args.mode, args.hostile or 'none'), flush=True)
    try:
        srv.serve_forever(poll_interval=0.1)
    finally:
        srv.server_close()


if __name__ == '__main__':
    main()
