<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Validation and cleaning of everything a user can type into a case: plain text only (no control characters, no markup is ever
 * interpreted: every output escapes), enums, real dates, limits. Errors are collected as field names (InvalidArgumentException).
 */
final class CaseRules {
	public const MAX_TITLE = 120;
	public const MAX_NOTE = 4000;
	public const MAX_LABEL = 160;
	public const MAX_KEYWORDS = 200;
	public const MAX_EVENT = 2000;
	public const MAX_ITEMS = 60;
	public const MAX_EVENTS = 400;
	public const MAX_CASES = 300;
	public const MAX_DOCS = 300;
	public const STATUS = ['open', 'done'];
	public const KINDS = ['document', 'task'];

	/** plain text: normalised line breaks, no control characters, trimmed, cut to $max characters (not bytes) */
	public static function text(mixed $v, int $max, bool $multiline = false): string {
		if (!is_scalar($v)) {
			return '';
		}
		$s = (string)$v;
		if (!mb_check_encoding($s, 'UTF-8')) {
			$s = (string)mb_convert_encoding($s, 'UTF-8', 'UTF-8');
		}
		$s = str_replace(["\r\n", "\r"], "\n", $s);
		$s = (string)preg_replace($multiline ? '/[^\P{C}\n]+/u' : '/\p{C}+/u', $multiline ? '' : ' ', $s);
		if ($multiline) {
			$s = (string)preg_replace("/\n{3,}/", "\n\n", $s);
		} else {
			$s = (string)preg_replace('/\s+/u', ' ', $s);
		}
		return mb_substr(trim($s), 0, $max);
	}

	/** a real calendar date Y-m-d between 1990 and 2100, or null */
	public static function date(mixed $v): ?string {
		if (!is_string($v) || preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $v, $m) !== 1) {
			return null;
		}
		return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && (int)$m[1] >= 1990 && (int)$m[1] <= 2100 ? $v : null;
	}

	/** true when the field was sent but is not a valid date (an empty value clears it) */
	private static function badDate(array $in, string $key): bool {
		return array_key_exists($key, $in) && $in[$key] !== null && $in[$key] !== '' && self::date($in[$key]) === null;
	}

	/**
	 * @param array $in raw request body
	 * @return array{title?:string,note?:string,color?:string,icon?:string,start_date?:?string}
	 */
	public static function caseInput(array $in, bool $create): array {
		$bad = [];
		$out = [];
		if ($create || array_key_exists('title', $in)) {
			$title = self::text($in['title'] ?? '', self::MAX_TITLE);
			if ($title === '') {
				$bad[] = 'title';
			}
			$out['title'] = $title;
		}
		if (array_key_exists('note', $in)) {
			$out['note'] = self::text($in['note'], self::MAX_NOTE, true);
		}
		foreach (['color' => self::colors(), 'icon' => self::icons()] as $k => $allowed) {
			if (array_key_exists($k, $in)) {
				if (!is_string($in[$k]) || !in_array($in[$k], $allowed, true)) {
					$bad[] = $k;
				} else {
					$out[$k] = $in[$k];
				}
			}
		}
		if (self::badDate($in, 'start')) {
			$bad[] = 'start';
		} elseif (array_key_exists('start', $in)) {
			$out['start_date'] = self::date($in['start']);
		}
		if ($bad !== []) {
			throw new \InvalidArgumentException(implode(',', $bad));
		}
		return $out;
	}

	/** @return list<string> */
	public static function colors(): array {
		return CaseTemplates::COLORS;
	}

	/** @return list<string> */
	public static function icons(): array {
		return CaseTemplates::ICONS;
	}

	/**
	 * a checklist item as typed by the user
	 * @param array<string,string> $types valid document type keys (built in and custom)
	 * @return array{kind?:string,label?:string,type_key?:?string,keywords?:?string,amount?:?int,due_date?:?string,done?:int}
	 */
	public static function itemInput(array $in, bool $create, array $types): array {
		$bad = [];
		$out = [];
		if ($create || array_key_exists('label', $in)) {
			$label = self::text($in['label'] ?? '', self::MAX_LABEL);
			if ($label === '') {
				$bad[] = 'label';
			}
			$out['label'] = $label;
		}
		if ($create || array_key_exists('kind', $in)) {
			$kind = $in['kind'] ?? 'document';
			if (!is_string($kind) || !in_array($kind, self::KINDS, true)) {
				$bad[] = 'kind';
			} else {
				$out['kind'] = $kind;
			}
		}
		if (array_key_exists('type', $in)) {
			$ty = $in['type'];
			if ($ty === null || $ty === '') {
				$out['type_key'] = null;
			} elseif (!is_string($ty) || !in_array($ty, $types, true)) {
				$bad[] = 'type';
			} else {
				$out['type_key'] = $ty;
			}
		}
		if (array_key_exists('keywords', $in)) {
			$out['keywords'] = self::keywords($in['keywords']);
		}
		if (array_key_exists('amount', $in)) {
			$a = $in['amount'];
			if ($a === null || $a === '') {
				$out['amount'] = null;
			} elseif (is_int($a) && $a >= 0 && $a <= 99999999999) {
				$out['amount'] = $a;
			} else {
				$bad[] = 'amount';
			}
		}
		if (self::badDate($in, 'due')) {
			$bad[] = 'due';
		} elseif (array_key_exists('due', $in)) {
			$out['due_date'] = self::date($in['due']);
		}
		if (array_key_exists('done', $in)) {
			$out['done'] = !empty($in['done']) ? 1 : 0;
		}
		if ($bad !== []) {
			throw new \InvalidArgumentException(implode(',', $bad));
		}
		return $out;
	}

	/** "Mietvertrag, lease ,, lease" -> "mietvertrag,lease" (lower case, unique, short words, no commas inside) */
	public static function keywords(mixed $v): string {
		$list = [];
		foreach (explode(',', self::text($v, 600)) as $w) {
			$w = Text::lower(self::text($w, 40));
			if (mb_strlen($w) >= 2 && !in_array($w, $list, true)) {
				$list[] = $w;
			}
		}
		$s = implode(',', $list);
		while (mb_strlen($s) > self::MAX_KEYWORDS && $list !== []) {
			array_pop($list);
			$s = implode(',', $list);
		}
		return $s;
	}

	/** @return array{body:string,event_date:?string} */
	public static function eventInput(array $in): array {
		$body = self::text($in['text'] ?? '', self::MAX_EVENT, true);
		$bad = [];
		if ($body === '') {
			$bad[] = 'text';
		}
		if (self::badDate($in, 'date')) {
			$bad[] = 'date';
		}
		if ($bad !== []) {
			throw new \InvalidArgumentException(implode(',', $bad));
		}
		return ['body' => $body, 'event_date' => self::date($in['date'] ?? null)];
	}

	/** document ids of a request: positive integers only, unique, at most $max */
	public static function ids(mixed $v, int $max = self::MAX_DOCS): array {
		if (!is_array($v)) {
			return [];
		}
		$out = [];
		foreach ($v as $x) {
			if ((is_int($x) || (is_string($x) && ctype_digit($x) && strlen($x) < 15)) && (int)$x > 0) {
				$out[(int)$x] = (int)$x;
			}
		}
		return array_slice(array_values($out), 0, $max);
	}

	/** progress of a checklist: [done, total]; an item counts as done when it is ticked (task, or "not needed") or a slot has a document */
	public static function progress(array $items): array {
		$done = 0;
		foreach ($items as $i) {
			if (!empty($i['done']) || (($i['kind'] ?? 'document') === 'document' && !empty($i['docId']))) {
				$done++;
			}
		}
		return [$done, count($items)];
	}

	/** open items with a due date, as deadlines for the radar, the calendar and the reminders */
	public static function deadlines(array $case, array $items): array {
		if (($case['status'] ?? 'open') !== 'open') {
			return [];
		}
		$out = [];
		foreach ($items as $i) {
			if (empty($i['due'])) {
				continue;
			}
			$open = ($i['kind'] ?? 'document') === 'document' ? empty($i['docId']) && empty($i['done']) : empty($i['done']);
			if ($open) {
				$out[] = ['itemId' => $i['id'], 'caseId' => $case['id'], 'date' => $i['due'], 'label' => $i['label'], 'caseTitle' => $case['title'], 'kind' => $i['kind']];
			}
		}
		usort($out, fn ($a, $b) => strcmp($a['date'], $b['date']) ?: $a['itemId'] <=> $b['itemId']);
		return $out;
	}
}
