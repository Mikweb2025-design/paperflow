<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * File name and folder patterns: {date} {year} {month} {day} {correspondent} {type} {amount} {currency} {invoice} {title} {original} {tag} {subject} {status} {subcategory}.
 * Empty placeholders vanish together with the separator next to them; the file keeps its own extension.
 */
final class Pattern {
	public const DEFAULT_NAME = '{date} {correspondent} {type} {amount}';
	public const DEFAULT_FOLDER = 'Paperflow/Archive/{year}/{type}';
	public const PLACEHOLDERS = ['date', 'year', 'month', 'day', 'correspondent', 'type', 'amount', 'currency', 'invoice', 'title', 'original', 'tag', 'subject', 'status', 'subcategory'];

	/** {status}: only for documents marked as paid/done when they are filed; the name is not renamed later */
	public const STATUS_DONE = ['de' => 'erledigt', 'it' => 'fatto', 'en' => 'done'];

	public static function values(array $doc, string $lang, bool $folder): array {
		$date = (string)($doc['date'] ?? '');
		$valid = preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1;
		$amount = $doc['amount'] ?? null;
		$cur = (string)($doc['currency'] ?? '');
		$type = (string)($doc['type'] ?? 'other');
		return [
			'date' => $valid ? $date : '',
			'year' => $valid ? substr($date, 0, 4) : ($folder ? (string)($doc['fallbackYear'] ?? '') : ''),
			'month' => $valid ? substr($date, 5, 2) : '',
			'day' => $valid ? substr($date, 8, 2) : '',
			'correspondent' => (string)($doc['correspondent'] ?? ''),
			'type' => self::typeName($doc, $type, $lang, $folder),
			'amount' => $amount === null ? '' : Amounts::format((int)$amount, $lang, false) . ($cur !== '' ? ' ' . $cur : ''),
			'currency' => $cur,
			'invoice' => (string)($doc['invoiceNo'] ?? ''),
			'title' => (string)($doc['title'] ?? ''),
			'original' => (string)preg_replace('/\.[A-Za-z0-9]{1,5}$/', '', (string)($doc['original'] ?? '')),
			'tag' => (string)(($doc['tags'] ?? [])[0] ?? ''),
			'subject' => mb_substr(trim((string)($doc['subject'] ?? '')) !== '' ? trim((string)$doc['subject']) : trim((string)($doc['title'] ?? '')), 0, 60),
			'status' => !empty($doc['paid']) ? (self::STATUS_DONE[$lang] ?? self::STATUS_DONE['en']) : '',
			'subcategory' => trim((string)($doc['subcategory'] ?? '')),
		];
	}

	/** {type}: a user's own type gives its name (typeLabel) and, in folder patterns, its optional folder name (typeFolder); a built-in type its localized name. The preview in js/pf-core.js (PF.typeFolder) must say the same (issue #36) */
	private static function typeName(array $doc, string $type, string $lang, bool $folder): string {
		if ($folder && (string)($doc['typeFolder'] ?? '') !== '') {
			return (string)$doc['typeFolder'];
		}
		return (string)($doc['typeLabel'] ?? '') !== '' ? (string)$doc['typeLabel'] : DocTypes::label($type, $lang);
	}

	/** one path segment: no slashes, no control or reserved characters, no leading dots, max 120 chars */
	public static function segment(string $s): string {
		$s = (string)preg_replace('/[\x00-\x1F\x7F\/\\\\:*?"<>|]+/u', ' ', $s);
		$s = trim((string)preg_replace('/\s+/u', ' ', $s), " .\t-_");
		return mb_substr($s, 0, 120);
	}

	private static function fill(string $pattern, array $v): string {
		$original = self::segment($v['original']);
		// Clean up pattern separators without merging separators inside the uploaded name.
		$parts = $original === '' ? [$pattern] : explode('{original}', $pattern);
		foreach ($parts as &$part) {
			$part = (string)preg_replace_callback('/\{(\w+)\}/', fn ($m) => array_key_exists($m[1], $v) ? self::segment($v[$m[1]]) : $m[0], $part);
			$part = (string)preg_replace('/([ _\-])[ _\-]+/u', '$1', $part);
		}
		return implode($original, $parts);
	}

	/** file name with the original extension */
	public static function fileName(string $pattern, array $doc, string $lang, string $ext): string {
		$pattern = trim($pattern) === '' ? self::DEFAULT_NAME : $pattern;
		$pattern = (string)preg_replace('/\.[A-Za-z0-9]{2,4}$/', '', $pattern);
		$name = self::segment(self::fill(str_replace('/', ' ', $pattern), self::values($doc, $lang, false)));
		if ($name === '') {
			$name = self::segment(self::values($doc, $lang, false)['original']) ?: 'document';
		}
		$ext = strtolower(ltrim($ext, '.'));
		return mb_substr($name, 0, 150) . ($ext !== '' ? '.' . $ext : '');
	}

	/** folder below the user's root, no leading/trailing slash, never ".." */
	public static function folder(string $pattern, array $doc, string $lang): string {
		$pattern = trim($pattern) === '' ? self::DEFAULT_FOLDER : $pattern;
		$v = self::values($doc, $lang, true);
		$parts = [];
		foreach (explode('/', $pattern) as $seg) {
			$s = self::segment(self::fill($seg, $v));
			if ($s !== '' && $s !== '.' && $s !== '..') {
				$parts[] = $s;
			}
		}
		return implode('/', $parts);
	}

	/** "Rechnung.pdf" taken -> "Rechnung (2).pdf" @param callable(string):bool $exists */
	public static function unique(string $name, callable $exists): string {
		if (!$exists($name)) {
			return $name;
		}
		$dot = strrpos($name, '.');
		$base = $dot === false ? $name : substr($name, 0, $dot);
		$ext = $dot === false ? '' : substr($name, $dot);
		for ($i = 2; $i < 1000; $i++) {
			$cand = $base . ' (' . $i . ')' . $ext;
			if (!$exists($cand)) {
				return $cand;
			}
		}
		return $base . ' ' . bin2hex(random_bytes(3)) . $ext;
	}

	/** placeholders the pattern uses that do not exist @return list<string> */
	public static function unknown(string $pattern): array {
		preg_match_all('/\{(\w+)\}/', $pattern, $m);
		return array_values(array_diff(array_unique($m[1]), self::PLACEHOLDERS));
	}
}
