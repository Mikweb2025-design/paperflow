<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Document types a user adds on top of the built-in ones (DocTypes), and the free "subcategory" text of a document.
 * Pure and context free: every function takes the user's list (the user setting `custom_types`) as a parameter, so DocTypes stays static
 * and one user never sees the types of another.
 *
 * A custom type: {key, label, color, keywords[], spending, baseType?, folder?}. `folder` (optional, absent = the label) is the name {type} gets in FOLDER patterns. The key is "c" + a number that is never reused (c1, c2 ...) and fits the
 * 16 characters of the `type` column. An unknown key (the type was deleted) behaves like "other" everywhere.
 */
final class CustomTypes {
	public const MAX_TYPES = 20;
	public const MAX_LABEL = 40;
	public const MAX_FOLDER = 40;
	public const MAX_KEYWORDS = 20;
	public const MAX_KEYWORD = 40;
	public const MAX_SUBCATEGORY = 60;
	public const MAX_SUGGESTIONS = 50;
	/** weight of a keyword of a custom type (same as the typical weight of the built-in keywords) */
	public const KEYWORD_WEIGHT = 3;
	public const KEY_PATTERN = '/^c[1-9]\d{0,5}$/';
	/** fixed palette (contrast: at least 4.5:1 against white and 3:1 against a dark background; always shown together with the name) */
	public const PALETTE = ['#2563eb', '#0f766e', '#9333ea', '#c2410c', '#db2777', '#4d7c0f', '#0e7490', '#a16207'];

	/** the key of a custom type has this shape (does not say the type exists) */
	public static function keyShape(string $k): bool {
		return preg_match(self::KEY_PATTERN, $k) === 1;
	}

	/** @param mixed $stored the decoded user setting @return list<array{key:string,label:string,color:string,keywords:list<string>,spending:bool,baseType?:string,folder?:string}> valid entries only */
	public static function normalize(mixed $stored): array {
		$out = [];
		$seen = [];
		foreach (is_array($stored) ? $stored : [] as $e) {
			if (!is_array($e) || !isset($e['key']) || !is_string($e['key']) || !self::keyShape($e['key']) || isset($seen[$e['key']])) {
				continue;
			}
			$label = self::cleanLabel($e['label'] ?? '');
			if ($label === '') {
				continue;
			}
			$color = in_array($e['color'] ?? null, self::PALETTE, true) ? $e['color'] : self::PALETTE[0];
			$seen[$e['key']] = true;
			[$folder, $folderOk] = self::cleanFolder($e['folder'] ?? '');
			$out[] = ['key' => $e['key'], 'label' => $label, 'color' => $color, 'keywords' => self::cleanKeywords($e['keywords'] ?? [])[0], 'spending' => ($e['spending'] ?? false) === true];
			if (is_string($e['baseType'] ?? null) && DocTypes::valid($e['baseType'])) {
				$out[count($out) - 1]['baseType'] = $e['baseType'];
			}
			if ($folderOk && $folder !== '') {
				$out[count($out) - 1]['folder'] = $folder;
			}
			if (count($out) >= self::MAX_TYPES) {
				break;
			}
		}
		return $out;
	}

	/** plain text label: no tags, no control characters, single spaces, at most MAX_LABEL characters ('' when nothing is left) */
	public static function cleanLabel(mixed $v): string {
		if (!is_string($v)) {
			return '';
		}
		$s = (string)preg_replace('/<[^>]*>?/u', ' ', $v);
		$s = str_replace(['<', '>'], ' ', $s);
		$s = (string)preg_replace('/[\x00-\x1F\x7F\x{2028}\x{2029}]+|\s+/u', ' ', $s);
		return trim($s);
	}

	/**
	 * Optional folder name of a type ({type} in folder patterns): the label rules (plain text, single spaces, MAX_FOLDER characters), and it must be one
	 * path segment: no slash or backslash, not only dots. '' = not set (the label is used).
	 * @return array{0:string,1:bool} [value, valid]
	 */
	public static function cleanFolder(mixed $v): array {
		if ($v === null) {
			return ['', true];
		}
		if (!is_string($v)) {
			return ['', false];
		}
		$s = self::cleanLabel($v);
		if ($s === '') {
			return ['', true];
		}
		if (mb_strlen($s) > self::MAX_FOLDER || preg_match('/[\/\\\\]/u', $s) === 1 || preg_match('/^[.\s]+$/u', $s) === 1) {
			return ['', false];
		}
		return [$s, true];
	}

	/**
	 * @param mixed $v list or text separated by commas / line breaks
	 * @return array{0:list<string>,1:bool} [lowercase keywords, valid]; too long or too many keywords make it invalid
	 */
	public static function cleanKeywords(mixed $v): array {
		if (is_string($v)) {
			$v = preg_split('/[,\n\r;]+/u', $v) ?: [];
		}
		if (!is_array($v)) {
			return [[], false];
		}
		$out = [];
		$ok = true;
		foreach ($v as $k) {
			if (!is_string($k)) {
				$ok = false;
				continue;
			}
			$k = Text::lower(self::cleanLabel($k));
			if ($k === '') {
				continue;
			}
			if (mb_strlen($k) > self::MAX_KEYWORD || mb_strlen($k) < 2) {
				$ok = false;
				continue;
			}
			if (!in_array($k, $out, true)) {
				$out[] = $k;
			}
		}
		if (count($out) > self::MAX_KEYWORDS) {
			$ok = false;
			$out = array_slice($out, 0, self::MAX_KEYWORDS);
		}
		return [$out, $ok];
	}

	/**
	 * Validates the input of "add type" (no $key) or "edit type" ($key of the existing one).
	 * @param array $in {label, color?, keywords?, spending?, baseType?, folder?}
	 * @param list<array> $existing the user's list
	 * @return array{0:?array,1:list<string>} [entry or null, invalid fields: label | label_taken | folder | color | keywords | spending | baseType | key | limit]
	 */
	public static function build(array $in, array $existing, ?string $key = null, int $seq = 0): array {
		$existing = self::normalize($existing);
		$bad = [];
		$cur = $key !== null ? self::find($existing, $key) : null;
		if ($key !== null && $cur === null) {
			return [null, ['key']];
		}
		if ($key === null && count($existing) >= self::MAX_TYPES) {
			return [null, ['limit']];
		}
		$label = array_key_exists('label', $in) ? self::cleanLabel($in['label']) : ($cur['label'] ?? '');
		if ($label === '' || mb_strlen($label) > self::MAX_LABEL) {
			$bad[] = 'label';
		} elseif (self::labelTaken($label, $existing, $key)) {
			$bad[] = 'label_taken';
		}
		[$folder, $folderOk] = array_key_exists('folder', $in) ? self::cleanFolder($in['folder']) : [(string)($cur['folder'] ?? ''), true];
		if (!$folderOk) {
			$bad[] = 'folder';
		}
		$color = $in['color'] ?? ($cur['color'] ?? self::PALETTE[0]);
		if (!is_string($color) || !in_array(strtolower($color), self::PALETTE, true)) {
			$bad[] = 'color';
			$color = self::PALETTE[0];
		}
		[$kw, $kwOk] = array_key_exists('keywords', $in) ? self::cleanKeywords($in['keywords']) : [$cur['keywords'] ?? [], true];
		if (!$kwOk) {
			$bad[] = 'keywords';
		}
		$spending = $in['spending'] ?? ($cur['spending'] ?? false);
		if (!is_bool($spending)) {
			if (in_array($spending, [0, 1, '0', '1', 'true', 'false'], true)) {
				$spending = in_array($spending, [1, '1', 'true'], true);
			} else {
				$bad[] = 'spending';
				$spending = false;
			}
		}
		$base = array_key_exists('baseType', $in) ? $in['baseType'] : ($cur['baseType'] ?? null);
		if ($base === '') {
			$base = null;
		}
		if ($base !== null && (!is_string($base) || !DocTypes::valid($base))) {
			$bad[] = 'baseType';
		}
		if ($bad !== []) {
			return [null, $bad];
		}
		$extra = ($base === null ? [] : ['baseType' => $base]) + ($folder === '' ? [] : ['folder' => $folder]);
		return [['key' => $key ?? self::nextKey($existing, $seq), 'label' => $label, 'color' => strtolower((string)$color), 'keywords' => $kw, 'spending' => $spending] + $extra, []];
	}

	/** the next key: "c" + a number above every number used so far (also above $seq, the counter the caller keeps, so keys of deleted types are not reused) */
	public static function nextKey(array $existing, int $seq = 0): string {
		$max = max(0, $seq);
		foreach ($existing as $e) {
			$max = max($max, (int)substr((string)($e['key'] ?? 'c0'), 1));
		}
		return 'c' . ($max + 1);
	}

	/** the number of the last key handed out, for the counter */
	public static function seqOf(string $key): int {
		return self::keyShape($key) ? (int)substr($key, 1) : 0;
	}

	/** is the label the same as another custom type (case insensitive) or as a built-in label in any language? */
	public static function labelTaken(string $label, array $existing, ?string $exceptKey = null): bool {
		$k = Text::fold($label);
		foreach ($existing as $e) {
			if (($e['key'] ?? '') !== $exceptKey && Text::fold((string)$e['label']) === $k) {
				return true;
			}
		}
		foreach (['en', 'de', 'it'] as $lang) {
			foreach (DocTypes::ALL as $t) {
				foreach ([false, true] as $pl) {
					if (Text::fold(DocTypes::label($t, $lang, $pl)) === $k) {
						return true;
					}
				}
			}
		}
		return false;
	}

	public static function find(array $list, string $key): ?array {
		foreach ($list as $e) {
			if (($e['key'] ?? null) === $key) {
				return $e;
			}
		}
		return null;
	}

	public static function replace(array $list, array $entry): array {
		$done = false;
		foreach ($list as $i => $e) {
			if ($e['key'] === $entry['key']) {
				$list[$i] = $entry;
				$done = true;
			}
		}
		if (!$done) {
			$list[] = $entry;
		}
		return array_values($list);
	}

	public static function remove(array $list, string $key): array {
		return array_values(array_filter($list, static fn ($e) => ($e['key'] ?? '') !== $key));
	}

	/** @return list<string> the keys of the user's types */
	public static function keys(array $list): array {
		return array_column($list, 'key');
	}

	/** @return list<string> built-in types followed by the user's */
	public static function all(array $list): array {
		return array_merge(DocTypes::ALL, self::keys($list));
	}

	/** valid type of this user: built-in or one of the user's */
	public static function valid(string $type, array $list): bool {
		return DocTypes::valid($type) || self::find($list, $type) !== null;
	}

	/** a type of this user that still exists; anything unknown (deleted type, foreign key) becomes "other" */
	public static function resolve(string $type, array $list): string {
		return self::valid($type, $list) ? $type : 'other';
	}

	public static function label(string $type, array $list, string $lang = 'en', bool $plural = false): string {
		$c = self::find($list, $type);
		return $c !== null ? $c['label'] : DocTypes::label($type, $lang, $plural);
	}

	/** the name {type} gets in a FOLDER pattern: the optional folder name of the user's type, else its label ('' for a built-in type: Pattern uses the built-in plural) */
	public static function folderName(string $type, array $list): string {
		$c = self::find($list, $type);
		if ($c === null) {
			return '';
		}
		return (string)($c['folder'] ?? '') !== '' ? (string)$c['folder'] : (string)$c['label'];
	}

	public static function color(string $type, array $list): string {
		$c = self::find($list, $type);
		return $c !== null ? $c['color'] : (DocTypes::COLORS[$type] ?? DocTypes::COLORS['other']);
	}

	/** @return list<string> the types whose documents count as money you paid */
	public static function spendingTypes(array $list): array {
		$out = DocTypes::SPENDING;
		foreach ($list as $e) {
			if (($e['spending'] ?? false) === true) {
				$out[] = $e['key'];
			}
		}
		return $out;
	}

	/** Attach user-owned processing semantics while retaining the type key for display and filing. */
	public static function annotate(array $doc, array $list): array {
		$type = (string)($doc['type'] ?? 'other');
		$custom = self::find($list, $type);
		$doc['baseType'] = $custom['baseType'] ?? $type;
		if ($custom !== null) {
			$doc['countsAsSpending'] = $custom['spending'];
		}
		return $doc;
	}

	/** keywords of the custom types for TypeDetector: key => [keyword => weight] */
	public static function keywordMap(array $list): array {
		$out = [];
		foreach ($list as $e) {
			$m = [];
			foreach ($e['keywords'] ?? [] as $k) {
				$m[(string)$k] = self::KEYWORD_WEIGHT;
			}
			$out[$e['key']] = $m;
		}
		return $out;
	}

	/**
	 * Which of the user's rules are affected by deleting a type.
	 * A rule that has the type in a condition is deleted (it could never match again); a rule that only sets the type loses that action
	 * (and is deleted when no action is left).
	 * @param list<array> $rules rules as stored (with id)
	 * @return array{delete:list<int>,update:list<array>}
	 */
	public static function purgeRules(array $rules, string $key): array {
		$delete = [];
		$update = [];
		foreach ($rules as $r) {
			$inCond = false;
			foreach ($r['conditions'] ?? [] as $c) {
				$inCond = $inCond || (($c['field'] ?? '') === 'type' && ($c['value'] ?? '') === $key);
			}
			$acts = array_values(array_filter($r['actions'] ?? [], static fn ($a) => !(($a['action'] ?? '') === 'type' && ($a['value'] ?? '') === $key)));
			$hadAct = count($acts) !== count($r['actions'] ?? []);
			if ($inCond || ($hadAct && $acts === [])) {
				$delete[] = (int)$r['id'];
			} elseif ($hadAct) {
				$update[] = ['actions' => $acts] + $r;
			}
		}
		return ['delete' => $delete, 'update' => $update];
	}

	// ---- subcategory ----------------------------------------------------------------------------------------------------

	/**
	 * A subcategory is free plain text of at most 60 characters: no control characters, no slash or backslash (it may become a folder name),
	 * no angle brackets, not only dots. Empty clears it.
	 * @return array{0:?string,1:bool} [value or null, valid]
	 */
	public static function cleanSubcategory(mixed $v): array {
		if ($v === null) {
			return [null, true];
		}
		if (!is_string($v) && !is_int($v)) {
			return [null, false];
		}
		$raw = (string)$v;
		if (preg_match('/[\x00-\x1F\x7F\x{2028}\x{2029}\/\\\\<>]/u', $raw) === 1) {
			return [null, trim($raw) === '' && preg_match('/^[\s]*$/u', $raw) === 1];
		}
		$s = trim((string)preg_replace('/\s+/u', ' ', $raw));
		if ($s === '') {
			return [null, true];
		}
		if (mb_strlen($s) > self::MAX_SUBCATEGORY || preg_match('/^[.\s]+$/u', $s) === 1) {
			return [null, false];
		}
		return [$s, true];
	}

	/**
	 * Suggestions for the subcategory field: the values already used, per type, most used first (case-insensitive merge, the most common spelling wins).
	 * @param list<array> $docs documents with 'type' and 'subcategory'
	 * @return array<string,list<string>> type => at most MAX_SUGGESTIONS values
	 */
	public static function suggestions(array $docs): array {
		$count = [];
		$spell = [];
		foreach ($docs as $d) {
			$s = (string)($d['subcategory'] ?? ($d['fields']['subcategory'] ?? ''));
			if ($s === '') {
				continue;
			}
			$t = (string)($d['type'] ?? 'other');
			$k = Text::lower($s);
			$count[$t][$k] = ($count[$t][$k] ?? 0) + 1;
			$spell[$t][$k][$s] = ($spell[$t][$k][$s] ?? 0) + 1;
		}
		$out = [];
		foreach ($count as $t => $m) {
			uksort($m, static fn ($a, $b) => [$m[$b], $a] <=> [$m[$a], $b]);
			$list = [];
			foreach (array_slice(array_keys($m), 0, self::MAX_SUGGESTIONS) as $k) {
				$sp = $spell[$t][$k];
				arsort($sp);
				$list[] = (string)array_key_first($sp);
			}
			$out[(string)$t] = $list;
		}
		return $out;
	}
}
