<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Pure rule evaluation for mail import: which mails are considered, which attachments count,
 * and the deterministic verdicts shown in the preview and during the run.
 */
final class Rules {
	public const MODE_SENDERS = 'senders';
	public const MODE_TAG = 'tag';
	public const MODE_ANY = 'any';
	public const MODES = [self::MODE_SENDERS, self::MODE_TAG, self::MODE_ANY];
	public const DEFAULT_TAG = 'paperflow';

	/** words of the subject filter: separated by commas, semicolons or new lines; a phrase stays one entry
	 * @return list<string> */
	public static function subjectWords(string $filter): array {
		$out = [];
		foreach (preg_split('/[,;\r\n]+/', $filter) ?: [] as $w) {
			$w = mb_strtolower(trim($w));
			if ($w !== '' && !in_array($w, $out, true)) {
				$out[] = $w;
			}
		}
		return array_slice($out, 0, 50);
	}

	/** one of the words occurs in the subject, ignoring case */
	public static function subjectMatches(string $subject, array $words): bool {
		$subject = mb_strtolower($subject);
		foreach ($words as $w) {
			if (str_contains($subject, $w)) {
				return true;
			}
		}
		return false;
	}

	public static function isImage(array $a): bool {
		return str_starts_with(strtolower((string)($a['mime'] ?? '')), 'image/');
	}

	/** @return list<string> cleaned, lower-case sender entries (email or domain without @) */
	public static function cleanSenders(mixed $list): array {
		if (is_string($list)) {
			$list = preg_split('/[\s,;]+/', $list) ?: [];
		}
		$out = [];
		foreach (is_array($list) ? $list : [] as $s) {
			$s = strtolower(trim((string)$s));
			$s = ltrim($s, '@');
			if ($s === '' || mb_strlen($s) > 190) {
				continue;
			}
			if (preg_match('/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/', $s) !== 1 && preg_match('/^[a-z0-9\-]+(\.[a-z0-9\-]+)+$/', $s) !== 1) {
				continue;
			}
			if (!in_array($s, $out, true)) {
				$out[] = $s;
			}
		}
		return array_slice($out, 0, 200);
	}

	public static function senderAllowed(string $email, string $domain, array $allowed): bool {
		$email = strtolower(trim($email));
		$domain = strtolower(trim($domain));
		if ($email === '' && $domain === '') {
			return false;
		}
		if ($domain === '' && str_contains($email, '@')) {
			$domain = substr($email, strrpos($email, '@') + 1);
		}
		foreach ($allowed as $a) {
			$a = strtolower(ltrim(trim((string)$a), '@'));
			if ($a === '') {
				continue;
			}
			if (str_contains($a, '@')) {
				if ($email !== '' && hash_equals($a, $email)) {
					return true;
				}
			} elseif ($domain !== '' && ($domain === $a || str_ends_with($domain, '.' . $a))) {
				return true;
			}
		}
		return false;
	}

	/** the tag address is "anything+tag@domain": tag matched in the local part of any recipient */
	public static function tagMatches(array $to, array $cc, string $tagAddress = ''): bool {
		$tag = self::DEFAULT_TAG;
		$domain = '';
		$tagAddress = strtolower(trim($tagAddress));
		if ($tagAddress !== '') {
			if (str_contains($tagAddress, '@')) {
				[$local, $domain] = explode('@', $tagAddress, 2);
				$tag = strtolower(trim($local)) ?: self::DEFAULT_TAG;
			} else {
				$tag = $tagAddress;
			}
		}
		foreach (array_merge($to, $cc) as $addr) {
			$email = strtolower(trim((string)(is_array($addr) ? ($addr['email'] ?? '') : $addr)));
			if (!str_contains($email, '@')) {
				continue;
			}
			[$local, $dom] = explode('@', $email, 2);
			if ($domain !== '' && $dom !== $domain) {
				continue;
			}
			if (preg_match('/^(.*)\+' . preg_quote($tag, '/') . '$/', $local) === 1) {
				return true;
			}
		}
		return false;
	}

	public static function messageIdKey(?string $messageId): ?string {
		$id = trim((string)$messageId);
		$id = trim($id, '<>');
		if ($id === '' || strlen($id) > 998) {
			return null;
		}
		return hash('sha256', strtolower($id));
	}

	/**
	 * @param array{from?:array{email?:string,domain?:string},to?:list<mixed>,cc?:list<mixed>,date?:?string,dateIso?:?string,seen?:bool,messageId?:?string} $mail
	 * @param array{mode:string,allowedSenders?:list<string>,tagAddress?:string,sinceDate?:?string,unreadOnly?:bool,maxAttachment?:int} $rules
	 * @param array{messageSeen?:bool,attachments?:list<array{mime?:string,size?:int,skip?:?string,inline?:bool}>} $context
	 * @return array{verdict:string,reason:?string,docs:int,skipped:int}
	 */
	public static function verdict(array $mail, array $rules, array $context = []): array {
		$mode = in_array($rules['mode'] ?? '', self::MODES, true) ? $rules['mode'] : self::MODE_SENDERS;
		$from = $mail['from'] ?? [];
		$email = strtolower(trim((string)($from['email'] ?? '')));
		$domain = strtolower(trim((string)($from['domain'] ?? '')));
		if ($domain === '' && str_contains($email, '@')) {
			$domain = substr($email, strrpos($email, '@') + 1);
		}
		if ($mode === self::MODE_SENDERS && !self::senderAllowed($email, $domain, $rules['allowedSenders'] ?? [])) {
			return ['verdict' => 'skip', 'reason' => 'sender', 'docs' => 0, 'skipped' => 0];
		}
		if ($mode === self::MODE_TAG && !self::tagMatches((array)($mail['to'] ?? []), (array)($mail['cc'] ?? []), (string)($rules['tagAddress'] ?? ''))) {
			return ['verdict' => 'skip', 'reason' => 'tag', 'docs' => 0, 'skipped' => 0];
		}
		$date = (string)($mail['dateIso'] ?? $mail['date'] ?? '');
		$day = substr($date, 0, 10);
		$since = trim((string)($rules['sinceDate'] ?? ''));
		if ($since !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $since) === 1 && $day !== '' && $day < $since) {
			return ['verdict' => 'skip', 'reason' => 'old', 'docs' => 0, 'skipped' => 0];
		}
		if (!empty($rules['unreadOnly']) && !empty($mail['seen'])) {
			return ['verdict' => 'skip', 'reason' => 'read', 'docs' => 0, 'skipped' => 0];
		}
		if (!empty($context['messageSeen'])) {
			return ['verdict' => 'skip', 'reason' => 'duplicate', 'docs' => 0, 'skipped' => 0];
		}
		$words = self::subjectWords((string)($rules['subjectFilter'] ?? ''));
		if ($words !== [] && array_key_exists('subject', $mail) && !self::subjectMatches((string)$mail['subject'], $words)) {
			return ['verdict' => 'skip', 'reason' => 'subject', 'docs' => 0, 'skipped' => 0];
		}
		$atts = $context['attachments'] ?? [];
		if ($atts === []) {
			// optional text version: only for mails that really have no attachment part at all
			if (!empty($rules['textPdf'])) {
				return ['verdict' => 'import', 'reason' => 'text', 'docs' => 1, 'skipped' => 0];
			}
			return ['verdict' => 'skip', 'reason' => 'no_document', 'docs' => 0, 'skipped' => 0];
		}
		$docs = 0;
		$skipped = 0;
		$max = (int)($rules['maxAttachment'] ?? 26214400);
		$flags = [];
		foreach ($atts as $a) {
			$skip = $a['skip'] ?? null;
			if ($skip === 'too_small') {
				$skipped++;
				$flags['too_small'] = true;
				continue;
			}
			if ($skip !== null) {
				$skipped++;
				$flags[$skip === 'invite' ? 'no_document' : $skip] = true;
				continue;
			}
			if ((int)($a['size'] ?? 0) > $max) {
				$skipped++;
				$flags['too_big'] = true;
				continue;
			}
			if (!empty($rules['skipImages']) && self::isImage($a)) {
				$skipped++;
				$flags['image'] = true;
				continue;
			}
			if (in_array((string)($a['mime'] ?? ''), MimeParser::DOC_MIMES, true)) {
				$docs++;
			} else {
				$skipped++;
				$flags['no_document'] = true;
			}
		}
		if ($docs === 0) {
			$reason = isset($flags['too_big']) ? 'too_big' : (isset($flags['duplicate']) ? 'duplicate' : (isset($flags['too_small']) ? 'too_small' : (isset($flags['image']) ? 'image' : 'no_document')));
			return ['verdict' => 'skip', 'reason' => $reason, 'docs' => 0, 'skipped' => $skipped];
		}
		return ['verdict' => 'import', 'reason' => null, 'docs' => $docs, 'skipped' => $skipped];
	}

	/** attachment skip reason exposed to the UI: too_small / too_big / unsupported / invite / duplicate */
	public static function attachmentReason(array $a, int $max, array $seenHashes = []): ?string {
		$skip = $a['skip'] ?? null;
		if ($skip === 'too_small') {
			return 'too_small';
		}
		if ($skip !== null) {
			return $skip === 'invite' ? 'invite' : ($skip === 'no_document' ? 'no_document' : 'unsupported');
		}
		if ((int)($a['size'] ?? 0) > $max) {
			return 'too_big';
		}
		if (!in_array((string)($a['mime'] ?? ''), MimeParser::DOC_MIMES, true)) {
			return 'unsupported';
		}
		if (isset($a['sha256']) && isset($seenHashes[$a['sha256']])) {
			return 'duplicate';
		}
		return null;
	}
}
