<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

use OCA\Paperflow\Domain\MiniPdf;

/**
 * Safe pure-PHP MIME parser for fetched mails.
 * Bounded depth, part count and sizes; base64/quoted-printable; RFC 2231/2047 filenames; charset conversion;
 * filename sanitising; magic-byte sniffing of attachments. Never trusts declared types or extensions.
 */
final class MimeParser {
	public const DOC_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/tiff', 'image/webp', 'image/heic'];
	public const INLINE_IMAGE_MIN = 30720;

	/** @return array<string,mixed> */
	public static function parse(string $raw, array $opts = []): array {
		$opts += ['maxDepth' => 20, 'maxParts' => 500, 'maxBytes' => 33554432, 'maxHeader' => 262144, 'maxText' => 300000, 'keepHtml' => false];
		if (strlen($raw) > (int)$opts['maxBytes']) {
			throw new MailException('limit', 'message too large');
		}
		$parts = 0;
		$attachments = [];
		$textPlain = '';
		$textHtml = '';
		$message = [
			'messageId' => null, 'subject' => '', 'from' => ['name' => '', 'email' => '', 'domain' => ''],
			'to' => [], 'cc' => [], 'date' => null, 'dateIso' => null, 'attachments' => [], 'text' => '', 'hasHtml' => false,
		];
		$root = self::parseEntity($raw, 0, $parts, $attachments, $textPlain, $textHtml, $opts, $message, true);
		if (is_array($root) && isset($root['headers'])) {
			self::fillMessage($message, $root['headers']);
		}
		$message['text'] = trim($textPlain) !== '' ? $textPlain : self::htmlToText($textHtml);
		$message['hasHtml'] = trim($textPlain) === '' && trim($textHtml) !== '';
		if (strlen($message['text']) > (int)$opts['maxText']) {
			$message['text'] = substr($message['text'], 0, (int)$opts['maxText']);
		}
		$message['attachments'] = $attachments;
		return $message;
	}

	/**
	 * @param list<array<string,mixed>> $attachments
	 * @param array<string,mixed> $opts
	 * @param array<string,mixed> $message
	 * @return array{headers:array<string,string>,body:string}|null
	 */
	private static function parseEntity(string $raw, int $depth, int &$parts, array &$attachments, string &$textPlain, string &$textHtml, array $opts, array &$message, bool $root = false): ?array {
		if ($depth > (int)$opts['maxDepth']) {
			throw new MailException('mime', 'nesting too deep');
		}
		if (++$parts > (int)$opts['maxParts']) {
			throw new MailException('mime', 'too many parts');
		}
		[$head, $body] = self::splitHeaderBody($raw);
		if (strlen($head) > (int)$opts['maxHeader']) {
			throw new MailException('mime', 'headers too large');
		}
		$headers = self::parseHeaders($head);
		if ($root) {
			self::fillMessage($message, $headers);
		}
		$ctype = $headers['content-type'] ?? 'text/plain';
		[$type, $params] = self::parseHeaderParams($ctype, 'text/plain');
		$type = strtolower($type);
		$disposition = $headers['content-disposition'] ?? '';
		[$disp, $dparams] = self::parseHeaderParams($disposition, '');
		$disp = strtolower($disp);
		$encoding = strtolower(trim($headers['content-transfer-encoding'] ?? ''));
		$charset = strtoupper((string)($params['charset'] ?? 'UTF-8'));

		if (str_starts_with($type, 'multipart/')) {
			$boundary = (string)($params['boundary'] ?? '');
			if ($boundary === '' || strlen($boundary) > 200) {
				return null;
			}
			$chunks = self::splitMultipart($body, $boundary, (int)$opts['maxParts']);
			foreach ($chunks as $chunk) {
				self::parseEntity($chunk, $depth + 1, $parts, $attachments, $textPlain, $textHtml, $opts, $message, false);
			}
			return ['headers' => $headers, 'body' => ''];
		}

		$filename = self::filenameFrom($params, $dparams);
		$isCalendar = in_array($type, ['text/calendar', 'application/ics'], true) || preg_match('/^method=/i', $headers['content-type'] ?? '') === 1;
		$isAttachment = $disp === 'attachment' || $filename !== '' || ($disp === '' && !in_array($type, ['text/plain', 'text/html', 'text/calendar'], true) && !str_starts_with($type, 'multipart/'));
		$isInline = $disp === 'inline' || isset($headers['content-id']) || isset($headers['content-location']);

		if ($type === 'text/plain' && $disp !== 'attachment' && $filename === '' && $textPlain === '') {
			$textPlain = self::toUtf8(self::decodeTransfer($body, $encoding), $charset);
			return ['headers' => $headers, 'body' => ''];
		}
		if ($type === 'text/html' && $disp !== 'attachment' && $filename === '' && $textHtml === '') {
			$textHtml = self::toUtf8(self::decodeTransfer($body, $encoding), $charset);
			return ['headers' => $headers, 'body' => ''];
		}
		if ($type === 'text/calendar' || $isCalendar) {
			$attachments[] = self::makeAttachment($filename !== '' ? $filename : 'invite.ics', $type, '', true, 'invite');
			return ['headers' => $headers, 'body' => ''];
		}
		if (!$isAttachment) {
			return ['headers' => $headers, 'body' => ''];
		}
		$data = self::decodeTransfer($body, $encoding);
		$name = self::sanitizeFilename($filename);
		$lower = strtolower($name);
		if ($lower === 'winmail.dat' || $type === 'application/ms-tnef' || $type === 'application/vnd.ms-tnef') {
			$attachments[] = self::makeAttachment($name, $type, $data, $isInline, 'unsupported');
			return ['headers' => $headers, 'body' => ''];
		}
		$magic = self::sniffMime($data);
		$skip = null;
		if ($magic === null) {
			if ($isInline && str_starts_with($type, 'image/')) {
				$skip = strlen($data) < self::INLINE_IMAGE_MIN ? 'too_small' : 'unsupported';
			} else {
				$skip = 'no_document';
			}
		} elseif ($isInline && strlen($data) < self::INLINE_IMAGE_MIN) {
			$skip = 'too_small';
		}
		$attachments[] = self::makeAttachment($name, $type, $data, $isInline, $skip, $magic);
		return ['headers' => $headers, 'body' => ''];
	}

	/** @return array{0:string,1:string} */
	private static function splitHeaderBody(string $raw): array {
		$pos = strpos($raw, "\r\n\r\n");
		$sep = 4;
		$alt = strpos($raw, "\n\n");
		if ($alt !== false && ($pos === false || $alt < $pos)) {
			$pos = $alt;
			$sep = 2;
		}
		if ($pos === false) {
			return [$raw, ''];
		}
		return [substr($raw, 0, $pos), substr($raw, $pos + $sep)];
	}

	/** @return array<string,string> */
	public static function parseHeaders(string $head): array {
		$lines = preg_split('/\r?\n/', $head) ?: [];
		$out = [];
		$last = null;
		$count = 0;
		foreach ($lines as $line) {
			if (++$count > 2000) {
				throw new MailException('mime', 'too many header lines');
			}
			if ($line === '') {
				continue;
			}
			if (($line[0] === ' ' || $line[0] === "\t") && $last !== null) {
				$out[$last] .= ' ' . trim($line);
				continue;
			}
			$p = strpos($line, ':');
			if ($p === false) {
				continue;
			}
			$name = strtolower(trim(substr($line, 0, $p)));
			if (preg_match('/^[a-z0-9\-]+$/', $name) !== 1) {
				continue;
			}
			$value = ltrim(substr($line, $p + 1));
			if (isset($out[$name])) {
				$out[$name] .= ', ' . $value;
			} else {
				$out[$name] = $value;
			}
			$last = $name;
		}
		return $out;
	}

	/** parses "type/sub; a=b; c*0*=utf-8''x" into [type, params map with raw keys] @return array{0:string,1:array<string,string>} */
	public static function parseHeaderParams(string $value, string $default): array {
		$parts = self::splitParams($value);
		$type = strtolower(trim(array_shift($parts) ?? ''));
		if ($type === '') {
			$type = $default;
		}
		$params = [];
		foreach ($parts as $p) {
			$eq = strpos($p, '=');
			if ($eq === false) {
				continue;
			}
			$k = strtolower(trim(substr($p, 0, $eq)));
			$v = trim(substr($p, $eq + 1));
			if (strlen($v) >= 2 && $v[0] === '"' && str_ends_with($v, '"')) {
				$v = stripcslashes(substr($v, 1, -1));
			}
			$params[$k] = $v;
		}
		return [$type, $params];
	}

	/** splits on semicolons outside quoted strings */
	private static function splitParams(string $s): array {
		$out = [];
		$cur = '';
		$inQuote = false;
		$len = strlen($s);
		for ($i = 0; $i < $len; $i++) {
			$c = $s[$i];
			if ($c === '\\' && $inQuote && $i + 1 < $len) {
				$cur .= $c . $s[++$i];
				continue;
			}
			if ($c === '"') {
				$inQuote = !$inQuote;
			}
			if ($c === ';' && !$inQuote) {
				$out[] = trim($cur);
				$cur = '';
				continue;
			}
			$cur .= $c;
		}
		if (trim($cur) !== '') {
			$out[] = trim($cur);
		}
		return $out;
	}

	/** RFC 2231 extended/continued parameter values, falling back to plain name/filename */
	private static function filenameFrom(array $params, array $dparams): string {
		foreach ([$dparams, $params] as $p) {
			$v = self::extendedParam($p, 'filename');
			if ($v === '') {
				$v = self::extendedParam($p, 'name');
			}
			if ($v !== '') {
				return $v;
			}
		}
		return '';
	}

	private static function extendedParam(array $p, string $base): string {
		// continuations filename*0*=..., filename*1*=..., filename*0=...
		$pieces = [];
		$hasCont = false;
		for ($i = 0; $i < 20; $i++) {
			foreach ([$base . '*' . $i . '*', $base . '*' . $i] as $key) {
				if (isset($p[$key])) {
					$pieces[$i] = [$p[$key], str_ends_with($key, '*')];
					$hasCont = true;
					break;
				}
			}
		}
		if ($hasCont) {
			ksort($pieces);
			$raw = '';
			$encoded = false;
			$charset = 'UTF-8';
			$first = true;
			foreach ($pieces as [$val, $isEnc]) {
				if ($first && $isEnc && preg_match("/^([^']*)'[^']*'(.*)$/s", $val, $m) === 1) {
					$charset = $m[1] !== '' ? $m[1] : 'UTF-8';
					$val = $m[2];
				}
				$first = false;
				$encoded = $encoded || $isEnc;
				$raw .= $isEnc ? rawurldecode($val) : $val;
			}
			return $encoded ? self::toUtf8($raw, strtoupper($charset)) : $raw;
		}
		if (isset($p[$base . '*'])) {
			$val = $p[$base . '*'];
			$charset = 'UTF-8';
			if (preg_match("/^([^']*)'[^']*'(.*)$/s", $val, $m) === 1) {
				$charset = $m[1] !== '' ? $m[1] : 'UTF-8';
				$val = $m[2];
			}
			return self::toUtf8(rawurldecode($val), strtoupper($charset));
		}
		if (isset($p[$base])) {
			return self::decodeHeader($p[$base]);
		}
		return '';
	}

	public static function decodeHeader(string $s): string {
		$s = trim($s);
		if ($s === '') {
			return '';
		}
		if (str_contains($s, '=?')) {
			if (function_exists('iconv_mime_decode')) {
				$d = @iconv_mime_decode($s, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8');
				if ($d !== false) {
					return self::cleanUtf8($d);
				}
			}
			// manual fallback: =?charset?B|Q?text?=
			$s = preg_replace_callback('/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/', static function (array $m): string {
				$charset = strtoupper(preg_replace('/\*.*$/', '', $m[1]) ?? $m[1]);
				$data = strtoupper($m[2]) === 'B' ? (string)base64_decode($m[3], false) : quoted_printable_decode(str_replace('_', ' ', $m[3]));
				return self::toUtf8($data, $charset);
			}, $s) ?? $s;
		}
		return self::cleanUtf8($s);
	}

	private static function cleanUtf8(string $s): string {
		if (preg_match('//u', $s) === 1) {
			return $s;
		}
		if (function_exists('mb_convert_encoding')) {
			$d = @mb_convert_encoding($s, 'UTF-8', 'UTF-8');
			if (is_string($d)) {
				return $d;
			}
		}
		return (string)preg_replace('/[\x80-\xFF]/', '?', $s);
	}

	private static function toUtf8(string $s, string $charset): string {
		$charset = strtoupper(trim($charset));
		if ($charset === '' || $charset === 'UTF-8' || $charset === 'UTF8' || $charset === 'US-ASCII') {
			return self::cleanUtf8($s);
		}
		$map = ['LATIN1' => 'ISO-8859-1', 'CP1252' => 'WINDOWS-1252', 'ISO8859-1' => 'ISO-8859-1', 'UTF-16' => 'UTF-16'];
		$cs = $map[$charset] ?? $charset;
		if (function_exists('mb_convert_encoding')) {
			try {
				$d = @mb_convert_encoding($s, 'UTF-8', $cs);
				if (is_string($d)) {
					return $d;
				}
			} catch (\Throwable) {
			}
		}
		if (function_exists('iconv')) {
			$d = @iconv($cs, 'UTF-8//IGNORE', $s);
			if ($d !== false) {
				return $d;
			}
		}
		return self::cleanUtf8($s);
	}

	public static function decodeTransfer(string $body, string $encoding): string {
		$encoding = strtolower(trim($encoding));
		if ($encoding === 'base64') {
			$clean = preg_replace('/[^A-Za-z0-9+\/=]/', '', $body) ?? '';
			$d = base64_decode($clean, true);
			if ($d === false) {
				// truncated or malformed padding: decode what is valid
				$d = base64_decode(rtrim($clean, '='), false);
			}
			return is_string($d) ? $d : '';
		}
		if ($encoding === 'quoted-printable') {
			return quoted_printable_decode($body);
		}
		return $body;
	}

	/** @return list<string> raw part chunks (headers + body) */
	private static function splitMultipart(string $body, string $boundary, int $maxParts): array {
		$delim = '--' . $boundary;
		$lines = preg_split('/\r?\n/', $body) ?: [];
		$parts = [];
		$cur = null;
		$count = 0;
		foreach ($lines as $line) {
			if ($line === $delim || $line === $delim . '--' || rtrim($line, " \t") === $delim || rtrim($line, " \t") === $delim . '--') {
				if ($cur !== null) {
					$parts[] = implode("\r\n", $cur);
					if (++$count > $maxParts) {
						throw new MailException('mime', 'too many parts');
					}
				}
				if ($line === $delim . '--' || rtrim($line, " \t") === $delim . '--') {
					$cur = null;
					break;
				}
				$cur = [];
				continue;
			}
			if ($cur !== null) {
				$cur[] = $line;
			}
		}
		if ($cur !== null && $cur !== []) {
			$parts[] = implode("\r\n", $cur);
		}
		return $parts;
	}

	/** @return array<string,mixed> */
	private static function makeAttachment(string $filename, string $declaredMime, string $data, bool $inline, ?string $skip, ?string $magic = null): array {
		$size = strlen($data);
		$mime = $magic;
		if ($mime !== null && $skip === null) {
			// make the file extension match the real content (a PDF renamed .jpg becomes .pdf again)
			$ext = ['application/pdf' => 'pdf', 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/tiff' => 'tif', 'image/webp' => 'webp', 'image/heic' => 'heic'][$mime] ?? '';
			if ($ext !== '') {
				$filename = (string)preg_replace('/\.[A-Za-z0-9]{1,5}$/', '', $filename);
				$filename = self::sanitizeFilename($filename . '.' . $ext);
			}
		}
		return [
			'filename' => $filename, 'declaredMime' => $declaredMime, 'mime' => $mime, 'size' => $size, 'data' => $data,
			'inline' => $inline, 'skip' => $skip, 'sha256' => $size > 0 ? hash('sha256', $data) : '',
		];
	}

	/** removes path parts, control and bidi characters, caps the length; never empty */
	public static function sanitizeFilename(string $name): string {
		$name = str_replace(["\r", "\n"], '', $name);
		$name = (string)preg_replace('/^.*[\/\\\\]/s', '', $name);
		$name = (string)preg_replace('/[\x00-\x1F\x7F]/u', '', $name);
		$name = (string)preg_replace('/[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{200B}-\x{200D}\x{FEFF}]/u', '', $name);
		$name = trim($name, " \t.\"'");
		$name = (string)preg_replace('/\s+/u', ' ', $name);
		if ($name === '' || $name === '.' || $name === '..') {
			$name = 'document';
		}
		if (mb_strlen($name) > 150) {
			$ext = '';
			if (preg_match('/\.([A-Za-z0-9]{1,6})$/', $name, $m) === 1) {
				$ext = '.' . strtolower($m[1]);
			}
			$name = mb_substr($name, 0, 150 - mb_strlen($ext)) . $ext;
		}
		return $name;
	}

	/** decides a document type by magic bytes only; null for anything that is not an importable document */
	public static function sniffMime(string $bytes): ?string {
		if (strlen($bytes) < 4) {
			return null;
		}
		if (str_starts_with($bytes, '%PDF-')) {
			return 'application/pdf';
		}
		if (str_starts_with($bytes, "\xFF\xD8\xFF")) {
			return 'image/jpeg';
		}
		if (str_starts_with($bytes, "\x89PNG\r\n\x1A\n")) {
			return 'image/png';
		}
		if (str_starts_with($bytes, "II*\x00") || str_starts_with($bytes, "MM\x00*")) {
			return 'image/tiff';
		}
		if (strlen($bytes) >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP') {
			return 'image/webp';
		}
		if (strlen($bytes) >= 12 && substr($bytes, 4, 4) === 'ftyp') {
			$brand = strtolower(substr($bytes, 8, 4));
			if (in_array($brand, ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'], true)) {
				return 'image/heic';
			}
		}
		return null;
	}

	/** true for executables and archives (never imported, even if renamed) */
	public static function looksExecutableOrArchive(string $bytes): bool {
		if (strlen($bytes) < 2) {
			return false;
		}
		$sig = [
			"MZ", "\x7FELF", "PK\x03\x04", "PK\x05\x06", "PK\x07\x08", "Rar!\x1A\x07", "7z\xBC\xAF\x27\x1C",
			"\x1F\x8B", "BZh", "\xFD7zXZ\x00", "\xD0\xCF\x11\xE0", "\xCA\xFE\xBA\xBE", "\xFE\xED\xFA\xCE", "\xFE\xED\xFA\xCF", "\xCE\xFA\xED\xFE", "\xCF\xFA\xED\xFE",
		];
		foreach ($sig as $s) {
			if (str_starts_with($bytes, $s)) {
				return true;
			}
		}
		return false;
	}

	public static function htmlToText(string $html): string {
		$s = (string)preg_replace('#<(script|style|head)[^>]*>.*?</\1>#is', ' ', $html);
		$s = (string)preg_replace('#<br\s*/?>#i', "\n", $s);
		$s = (string)preg_replace('#</(p|div|tr|li|h[1-6])>#i', "\n", $s);
		$s = strip_tags($s);
		$s = html_entity_decode($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$s = (string)preg_replace('/[ \t]+/u', ' ', $s);
		$s = (string)preg_replace('/\n\s*\n+/', "\n\n", $s);
		return trim($s);
	}

	/** @param array<string,mixed> $message @param array<string,string> $headers */
	private static function fillMessage(array &$message, array $headers): void {
		$message['subject'] = mb_substr(self::decodeHeader($headers['subject'] ?? ''), 0, 200);
		$from = self::parseAddresses($headers['from'] ?? '');
		if ($from !== []) {
			$email = strtolower(trim($from[0]['email']));
			$domain = str_contains($email, '@') ? substr($email, strrpos($email, '@') + 1) : '';
			$message['from'] = ['name' => self::decodeHeader($from[0]['name']), 'email' => $email, 'domain' => $domain];
		}
		$message['to'] = array_map(fn ($a) => ['name' => self::decodeHeader($a['name']), 'email' => strtolower(trim($a['email']))], self::parseAddresses($headers['to'] ?? ''));
		$message['cc'] = array_map(fn ($a) => ['name' => self::decodeHeader($a['name']), 'email' => strtolower(trim($a['email']))], self::parseAddresses($headers['cc'] ?? ''));
		$mid = trim((string)($headers['message-id'] ?? ''));
		$message['messageId'] = $mid !== '' ? mb_substr($mid, 0, 250) : null;
		$ts = isset($headers['date']) ? strtotime($headers['date']) : false;
		$message['date'] = is_int($ts) ? $ts : null;
		$message['dateIso'] = is_int($ts) ? gmdate('Y-m-d', $ts) : null;
	}

	/** @return list<array{name:string,email:string}> */
	public static function parseAddresses(string $header): array {
		$out = [];
		foreach (self::splitAddressList($header) as $entry) {
			$entry = trim($entry);
			if ($entry === '') {
				continue;
			}
			$name = '';
			$email = '';
			if (preg_match('/^(.*)<([^<>]+)>$/s', $entry, $m) === 1) {
				$name = trim($m[1], " \t\"'");
				$email = trim($m[2]);
			} elseif (preg_match('/[^\s@]+@[^\s@]+/', $entry, $m) === 1) {
				$email = $m[0];
			} else {
				$name = $entry;
			}
			$email = trim($email, " \t<>\"'");
			if ($email !== '' && !str_contains($email, '@')) {
				$email = '';
			}
			if ($name !== '' || $email !== '') {
				$out[] = ['name' => $name, 'email' => $email];
			}
		}
		return $out;
	}

	/** @return list<string> */
	private static function splitAddressList(string $s): array {
		$out = [];
		$cur = '';
		$inQuote = false;
		$angle = 0;
		$len = strlen($s);
		for ($i = 0; $i < $len; $i++) {
			$c = $s[$i];
			if ($c === '"' && ($i === 0 || $s[$i - 1] !== '\\')) {
				$inQuote = !$inQuote;
			}
			if (!$inQuote) {
				if ($c === '<') {
					$angle++;
				} elseif ($c === '>' && $angle > 0) {
					$angle--;
				} elseif ($c === ',' && $angle === 0) {
					$out[] = $cur;
					$cur = '';
					continue;
				}
			}
			$cur .= $c;
		}
		if (trim($cur) !== '') {
			$out[] = $cur;
		}
		return $out;
	}

	/** plain-text rendering of a mail without attachment, clearly labelled as text version */
	public static function textPdf(array $message, string $lang = 'en'): string {
		$label = ['en' => 'Text version (mail without attachment)', 'de' => 'Textversion (E-Mail ohne Anhang)', 'it' => 'Versione testo (email senza allegato)'][$lang] ?? 'Text version (mail without attachment)';
		$lines = [['b', $label]];
		$from = trim((string)($message['from']['name'] ?? '') . ' <' . (string)($message['from']['email'] ?? '') . '>');
		if ($from !== ' <') {
			$lines[] = ['', 'From: ' . $from];
		}
		if (!empty($message['dateIso'])) {
			$lines[] = ['', 'Date: ' . $message['dateIso']];
		}
		if (!empty($message['subject'])) {
			$lines[] = ['', 'Subject: ' . $message['subject']];
		}
		$lines[] = ['', ''];
		foreach (preg_split('/\r?\n/', (string)($message['text'] ?? '')) ?: [] as $para) {
			$para = trim($para);
			if ($para === '') {
				$lines[] = ['', ''];
				continue;
			}
			foreach (MiniPdf::wrap($para, 9.5, 470) as $w) {
				$lines[] = ['', $w];
			}
		}
		$title = 'Paperflow · ' . ($message['subject'] ?: $label);
		return MiniPdf::render($title, array_slice($lines, 0, 2000));
	}
}
