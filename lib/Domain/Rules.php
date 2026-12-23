<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * User rules: "if correspondent is X (and/or text contains Y …) then tag Z, folder F, type T, file directly / always review".
 * Rules run in order; later scalar actions override earlier ones, tags add up.
 */
final class Rules {
	public const FIELDS = ['correspondent', 'type', 'text', 'filename', 'amount', 'iban', 'title', 'subcategory'];
	public const OPS = ['is', 'is_not', 'contains', 'not_contains', 'starts', 'gt', 'lt'];
	public const ACTIONS = ['tag', 'type', 'correspondent', 'folder', 'name', 'autofile', 'review', 'subcategory', 'case', 'task', 'space'];
	/** a rule applies to one scope: null = personal documents, a space id = that space's documents only */
	public static function forScope(array $rules, ?int $spaceId): array {
		return array_values(array_filter($rules, static fn ($r) => (($r['spaceId'] ?? null) === null ? null : (int)$r['spaceId']) === ($spaceId ?: null)));
	}

	/**
	 * cleans user input; returns null when nothing usable is left
	 * @param list<array> $customTypes the user's own types (CustomTypes), accepted next to the built-in ones in conditions and in "set type"
	 */
	public static function sanitize(array $r, array $customTypes = []): ?array {
		$conds = [];
		foreach (($r['conditions'] ?? []) as $c) {
			$f = (string)($c['field'] ?? '');
			$op = (string)($c['op'] ?? '');
			$v = trim((string)($c['value'] ?? ''));
			if (in_array($f, self::FIELDS, true) && in_array($op, self::OPS, true) && $v !== '') {
				$conds[] = ['field' => $f, 'op' => $op, 'value' => mb_substr($v, 0, 200)];
			}
		}
		$acts = [];
		foreach (($r['actions'] ?? []) as $a) {
			$k = (string)($a['action'] ?? '');
			$v = trim((string)($a['value'] ?? ''));
			if (!in_array($k, self::ACTIONS, true)) {
				continue;
			}
			if ($k === 'type' && !CustomTypes::valid($v, $customTypes)) {
				continue;
			}
			if ($k === 'subcategory') {
				[$v, $okSub] = CustomTypes::cleanSubcategory($v);
				if (!$okSub || $v === null) {
					continue;
				}
			}
			if (in_array($k, ['tag', 'correspondent', 'folder', 'name'], true) && $v === '') {
				continue;
			}
			if ($k === 'folder') {
				$v = implode('/', array_filter(array_map([Pattern::class, 'segment'], explode('/', $v)), fn ($s) => $s !== '' && $s !== '..'));
			}
			if ($k === 'case') {
				if (!ctype_digit($v) || (int)$v <= 0) {
					continue;
				}
				$v = (string)(int)$v;
			}
			if ($k === 'space') {
				// "move to shared space": the value is the space id (0 = back to personal); the service checks the user may edit that space
				if (!ctype_digit(ltrim($v, '-')) || (int)$v < 0) {
					continue;
				}
				$v = (string)(int)$v;
			}
			if ($k === 'task') {
				$parts = explode('|', $v, 2);
				$label = trim((string)($parts[0] ?? ''));
				$due = isset($parts[1]) ? self::isoDate(trim($parts[1])) : null;
				if ($label === '') {
					continue;
				}
				$v = $label . ($due !== null ? '|' . $due : '');
			}
			$acts[] = ['action' => $k, 'value' => mb_substr($v, 0, 200)];
		}
		if ($conds === [] || $acts === []) {
			return null;
		}
		return [
			'id' => isset($r['id']) ? (int)$r['id'] : null,
			'name' => mb_substr(trim((string)($r['name'] ?? '')), 0, 80),
			'enabled' => ($r['enabled'] ?? true) !== false,
			'match' => ($r['match'] ?? 'all') === 'any' ? 'any' : 'all',
			// the scope this rule applies to (issue #30 phase 2): a space id, or null for personal documents
			'spaceId' => isset($r['spaceId']) && is_numeric($r['spaceId']) && (int)$r['spaceId'] > 0 ? (int)$r['spaceId'] : null,
			'conditions' => $conds,
			'actions' => $acts,
		];
	}

	private static function value(array $doc, string $field): string {
		return match ($field) {
			'amount' => isset($doc['amount']) && $doc['amount'] !== null ? (string)((int)$doc['amount'] / 100) : '',
			'filename' => (string)($doc['original'] ?? ''),
			'text' => (string)($doc['text'] ?? ''),
			default => (string)($doc[$field] ?? ''),
		};
	}

	public static function test(array $cond, array $doc): bool {
		$raw = self::value($doc, $cond['field']);
		$a = Text::fold($raw);
		$b = Text::fold((string)$cond['value']);
		if ($cond['field'] === 'iban') {
			$a = str_replace(' ', '', $a);
			$b = str_replace(' ', '', $b);
		}
		return match ($cond['op']) {
			'is' => $a === $b || ($cond['field'] === 'correspondent' && $a !== '' && Text::nameKey($raw) === Text::nameKey((string)$cond['value'])),
			'is_not' => $a !== $b,
			'contains' => $b !== '' && str_contains($a, $b),
			'not_contains' => !str_contains($a, $b),
			'starts' => $b !== '' && str_starts_with($a, $b),
			'gt' => $raw !== '' && is_numeric(str_replace(',', '.', (string)$cond['value'])) && (float)$raw > (float)str_replace(',', '.', (string)$cond['value']),
			'lt' => $raw !== '' && is_numeric(str_replace(',', '.', (string)$cond['value'])) && (float)$raw < (float)str_replace(',', '.', (string)$cond['value']),
			default => false,
		};
	}

	public static function matches(array $rule, array $doc): bool {
		if (($rule['enabled'] ?? true) === false || ($rule['conditions'] ?? []) === []) {
			return false;
		}
		$any = ($rule['match'] ?? 'all') === 'any';
		foreach ($rule['conditions'] as $c) {
			$ok = self::test($c, $doc);
			if ($any && $ok) {
				return true;
			}
			if (!$any && !$ok) {
				return false;
			}
		}
		return !$any;
	}

	/** a calendar date in YYYY-MM-DD or null */
	private static function isoDate(string $s): ?string {
		return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) === 1 && checkdate((int)substr($s, 5, 2), (int)substr($s, 8, 2), (int)substr($s, 0, 4)) ? $s : null;
	}

	/**
	 * @return array{tags:list<string>,type:?string,correspondent:?string,folder:?string,name:?string,subcategory:?string,autofile:?bool,caseId:?int,task:?array{label:string,due:?string},space:?int,matched:list<int|string>}
	 */
	public static function apply(array $rules, array $doc): array {
		$out = ['tags' => [], 'type' => null, 'correspondent' => null, 'folder' => null, 'name' => null, 'subcategory' => null, 'autofile' => null, 'caseId' => null, 'task' => null, 'space' => null, 'matched' => []];
		foreach ($rules as $i => $r) {
			// a rule that sets the correspondent can make a later rule on that correspondent match
			$view = $doc;
			if ($out['correspondent'] !== null) {
				$view['correspondent'] = $out['correspondent'];
			}
			if ($out['type'] !== null) {
				$view['type'] = $out['type'];
			}
			if ($out['subcategory'] !== null) {
				$view['subcategory'] = $out['subcategory'];
			}
			if (!self::matches($r, $view)) {
				continue;
			}
			$out['matched'][] = $r['id'] ?? $i;
			foreach ($r['actions'] as $a) {
				switch ($a['action']) {
					case 'tag':
						if (!in_array($a['value'], $out['tags'], true)) {
							$out['tags'][] = $a['value'];
						}
						break;
					case 'autofile':
						$out['autofile'] = true;
						break;
					case 'review':
						$out['autofile'] = false;
						break;
					case 'case':
						$out['caseId'] = (int)$a['value'];
						break;
					case 'task':
						[$label, $due] = $a['value'] === '' ? ['', null] : explode('|', $a['value'], 2);
						$out['task'] = ['label' => (string)$label, 'due' => $due === '' ? null : (string)$due];
						break;
					case 'space':
						$out['space'] = (int)$a['value'];
						break;
					default:
						$out[$a['action']] = $a['value'];
				}
			}
		}
		return $out;
	}
}
