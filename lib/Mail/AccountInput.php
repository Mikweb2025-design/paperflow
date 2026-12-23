<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/** Pure validation of account form input; returns cleaned data, optional new password and invalid fields. */
final class AccountInput {
	/**
	 * @param array<string,mixed> $in
	 * @param array<string,mixed>|null $existing DB row of the account being edited
	 * @param array{allowPrivate:bool,allowedHosts:list<string>,allowedPorts:list<int>,maxAccounts:int,maxAttachment:int,maxMails:int,maxBytes:int,seconds:int} $limits
	 * @return array{data:array<string,mixed>,password:?string,bad:list<string>}
	 */
	public static function validate(array $in, ?array $existing, array $limits, bool $create): array {
		$bad = [];
		$data = [];
		$base = $existing ?? [];

		$label = trim((string)($in['label'] ?? ($base['label'] ?? '')));
		if ($label === '' || mb_strlen($label) > 120 || preg_match('/[\x00-\x1F\x7F]/u', $label) === 1) {
			$bad[] = 'label';
		} else {
			$data['label'] = $label;
		}

		$provider = isset($in['provider']) ? trim((string)$in['provider']) : (string)($base['provider'] ?? '');
		if ($provider !== '' && Providers::find($provider) === null) {
			$bad[] = 'provider';
		} else {
			$data['provider'] = $provider === '' ? null : $provider;
		}

		$hostRaw = trim((string)($in['host'] ?? ($base['host'] ?? '')));
		$portRaw = $in['port'] ?? ($base['port'] ?? 993);
		$port = is_numeric($portRaw) ? (int)$portRaw : 0;
		$security = strtolower(trim((string)($in['security'] ?? ($base['security'] ?? 'tls'))));
		if ($security === 'ssl' || $security === 'imaps') {
			$security = 'tls';
		}
		$host = '';
		try {
			$host = HostGuard::normalizeHost($hostRaw);
		} catch (MailException) {
			$bad[] = 'host';
		}
		if (!in_array($security, ['tls', 'starttls'], true)) {
			$bad[] = 'security';
		}
		if ($port < 1 || $port > 65535 || !in_array($port, $limits['allowedPorts'], true)) {
			$bad[] = 'port';
		}
		if ($host !== '' && in_array($security, ['tls', 'starttls'], true) && in_array($port, $limits['allowedPorts'], true)) {
			try {
				HostGuard::validate($host, $port, $security, (bool)$limits['allowPrivate'], $limits['allowedHosts'], $limits['allowedPorts']);
			} catch (MailException) {
				$bad[] = 'host';
			}
		}
		if ($host !== '') {
			$data['host'] = $host;
		}
		$data['port'] = $port;
		$data['security'] = $security;

		$username = trim((string)($in['username'] ?? ($base['username'] ?? '')));
		if ($username === '' || mb_strlen($username) > 255 || preg_match('/[\r\n\x00]/', $username) === 1) {
			$bad[] = 'username';
		} else {
			$data['username'] = $username;
		}

		$password = array_key_exists('password', $in) ? (string)$in['password'] : '';
		if (strlen($password) > 1024 || preg_match('/[\r\n\x00]/', $password) === 1) {
			$bad[] = 'password';
			$password = '';
		}
		if ($create && $password === '') {
			$bad[] = 'password';
		}
		// changing host or username requires re-entering the password
		if (!$create && $existing !== null && $password === '' && (($data['host'] ?? '') !== (string)$existing['host'] || ($data['username'] ?? '') !== (string)$existing['username'])) {
			$bad[] = 'password';
		}
		$newPassword = $password === '' ? null : $password;

		$pin = strtolower(str_replace([':', ' ', '-'], '', trim((string)($in['pin'] ?? ($base['pin'] ?? '')))));
		if ($pin !== '' && preg_match('/^[0-9a-f]{64}$/', $pin) !== 1) {
			$bad[] = 'pin';
			$pin = '';
		}
		$data['pin'] = $pin === '' ? null : $pin;

		$folder = trim((string)($in['folder'] ?? ($base['folder'] ?? 'INBOX')));
		$folder = $folder === '' ? 'INBOX' : $folder;
		if (mb_strlen($folder) > 255 || preg_match('/[\r\n\x00]/', $folder) === 1) {
			$bad[] = 'folder';
		} else {
			$data['folder'] = $folder;
		}

		$mode = (string)($in['ruleMode'] ?? ($base['rule_mode'] ?? Rules::MODE_SENDERS));
		if (!in_array($mode, Rules::MODES, true)) {
			$bad[] = 'ruleMode';
		} else {
			$data['ruleMode'] = $mode;
		}

		$subject = trim((string)($in['subjectFilter'] ?? ($base['subject_filter'] ?? '')));
		if (mb_strlen($subject) > 500 || preg_match('/[\x00]/', $subject) === 1) {
			$bad[] = 'subjectFilter';
		} else {
			$data['subjectFilter'] = $subject === '' ? null : $subject;
		}

		$sendersRaw = $in['allowedSenders'] ?? ($base['allowed_senders'] ?? '[]');
		if (is_string($sendersRaw)) {
			$decoded = json_decode($sendersRaw, true);
			$sendersRaw = is_array($decoded) ? $decoded : $sendersRaw;
		}
		$data['allowedSenders'] = Rules::cleanSenders($sendersRaw);

		$tag = trim((string)($in['tagAddress'] ?? ($base['tag_address'] ?? '')));
		if (mb_strlen($tag) > 190 || preg_match('/[\r\n\x00]/', $tag) === 1 || ($tag !== '' && preg_match('/^[A-Za-z0-9._%+\-]+(@[A-Za-z0-9.\-]+\.[A-Za-z]{2,})?$/', $tag) !== 1)) {
			$bad[] = 'tagAddress';
		} else {
			$data['tagAddress'] = $tag;
		}

		$since = trim((string)($in['sinceDate'] ?? ($base['since_date'] ?? '')));
		if ($since === '' && $create) {
			$since = date('Y-m-d');
		}
		if ($since !== '' && (preg_match('/^\d{4}-\d{2}-\d{2}$/', $since) !== 1 || strtotime($since . ' 12:00 UTC') === false)) {
			$bad[] = 'sinceDate';
		} else {
			$data['sinceDate'] = $since === '' ? null : $since;
		}

		$bool = fn (string $k, string $col, bool $def) => array_key_exists($k, $in) ? (bool)$in[$k] : (bool)($base[$col] ?? $def);
		$data['unreadOnly'] = $bool('unreadOnly', 'unread_only', false);
		$data['markRead'] = $bool('markRead', 'mark_read', true);
		$data['deleteAfter'] = $bool('deleteAfter', 'delete_after', false);
		$data['textPdf'] = $bool('textPdf', 'text_pdf', false);
		$data['skipImages'] = $bool('skipImages', 'skip_images', false);
		$data['enabled'] = $bool('enabled', 'enabled', true);

		$max = $in['maxPerRun'] ?? ($base['max_per_run'] ?? 50);
		$max = is_numeric($max) ? (int)$max : 0;
		if ($max < 1 || $max > min(500, (int)$limits['maxMails'])) {
			$bad[] = 'maxPerRun';
		} else {
			$data['maxPerRun'] = $max;
		}

		$move = trim((string)($in['moveFolder'] ?? ($base['move_folder'] ?? '')));
		if ($move !== '' && (mb_strlen($move) > 255 || preg_match('/[\r\n\x00]/', $move) === 1)) {
			$bad[] = 'moveFolder';
		} else {
			$data['moveFolder'] = $move;
		}

		return ['data' => $data, 'password' => $newPassword, 'bad' => array_values(array_unique($bad))];
	}
}
