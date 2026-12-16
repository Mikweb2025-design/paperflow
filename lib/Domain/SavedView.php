<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Saved archive views: a named filter + sort the user can pin to the sidebar. Schema, normalisation, stable JSON and the mapping
 * to the archive query parameters. Hard problems (bad name, wrong shape) are errors; everything fixable is fixed and reported as a warning.
 */
final class SavedView {
	public const MAX_VIEWS = 30;
	public const MAX_NAME = 40;
	public const ICONS = ['filter', 'inbox', 'folder', 'star', 'clock', 'calendar', 'euro', 'receipt', 'file', 'tag', 'alert', 'check', 'shield', 'home', 'briefcase', 'heart', 'car', 'bank', 'bell', 'cart'];
	public const COLORS = ['gray', 'red', 'orange', 'amber', 'green', 'teal', 'blue', 'indigo', 'purple', 'pink'];
	public const STATUS = ['inbox', 'processing', 'review', 'filed', 'ignored', 'error'];
	public const SORT_BY = ['date', 'amount', 'name', 'correspondent', 'due', 'created', 'type'];
	public const DEFAULT_ICON = 'filter';
	public const DEFAULT_COLOR = 'blue';
	public const MAX_LIST = 20;
	public const MAX_CENTS = 1000000000000;

	/**
	 * @return array{ok:bool,view:?array,errors:list<array{path:string,code:string}>,warnings:list<array{path:string,code:string}>}
	 */
	public static function normalize(mixed $in): array {
		$err = [];
		$warn = [];
		if (!is_array($in)) {
			return ['ok' => false, 'view' => null, 'errors' => [['path' => '', 'code' => 'not_an_object']], 'warnings' => []];
		}
		$view = [];
		if (isset($in['id'])) {
			if (is_string($in['id']) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $in['id']) === 1) {
				$view['id'] = $in['id'];
			} else {
				$warn[] = ['path' => 'id', 'code' => 'dropped'];
			}
		}
		$name = self::name($in['name'] ?? null);
		if (isset($name['error'])) {
			$err[] = ['path' => 'name', 'code' => $name['error']];
		}
		$view['name'] = $name['name'] ?? '';
		$icon = $in['icon'] ?? self::DEFAULT_ICON;
		if (!is_string($icon) || !in_array($icon, self::ICONS, true)) {
			$warn[] = ['path' => 'icon', 'code' => 'unknown_icon'];
			$icon = self::DEFAULT_ICON;
		}
		$view['icon'] = $icon;
		$color = self::color($in['color'] ?? self::DEFAULT_COLOR);
		if ($color === null) {
			$warn[] = ['path' => 'color', 'code' => 'invalid_color'];
			$color = self::DEFAULT_COLOR;
		}
		$view['color'] = $color;
		$f = $in['filters'] ?? [];
		if (!is_array($f)) {
			$err[] = ['path' => 'filters', 'code' => 'not_an_object'];
			$f = [];
		}
		$view['filters'] = self::filters($f, $warn);
		$s = $in['sort'] ?? [];
		$by = is_array($s) ? ($s['by'] ?? 'date') : 'date';
		$dir = is_array($s) ? ($s['dir'] ?? 'desc') : 'desc';
		if (!is_string($by) || !in_array($by, self::SORT_BY, true)) {
			$warn[] = ['path' => 'sort.by', 'code' => 'unknown_sort'];
			$by = 'date';
		}
		if ($dir !== 'asc' && $dir !== 'desc') {
			$warn[] = ['path' => 'sort.dir', 'code' => 'unknown_direction'];
			$dir = 'desc';
		}
		$view['sort'] = ['by' => $by, 'dir' => $dir];
		foreach (array_diff(array_keys($in), ['id', 'name', 'icon', 'color', 'filters', 'sort']) as $k) {
			$warn[] = ['path' => (string)$k, 'code' => 'unknown_key_dropped'];
		}
		return ['ok' => $err === [], 'view' => $err === [] ? self::ordered($view) : null, 'errors' => $err, 'warnings' => $warn];
	}

	/** @return list<array{path:string,code:string}> hard errors only */
	public static function validate(mixed $in): array {
		return self::normalize($in)['errors'];
	}

	/**
	 * A whole list (what is stored per user): every view normalised, names unique (case-insensitive), at most 30.
	 * @return array{views:list<array>,errors:list<array{index:int,path:string,code:string}>}
	 */
	public static function normalizeList(mixed $list): array {
		$views = [];
		$errors = [];
		$names = [];
		foreach (is_array($list) ? array_values($list) : [] as $i => $v) {
			if (count($views) >= self::MAX_VIEWS) {
				$errors[] = ['index' => $i, 'path' => '', 'code' => 'too_many_views'];
				continue;
			}
			$r = self::normalize($v);
			if (!$r['ok']) {
				foreach ($r['errors'] as $e) {
					$errors[] = ['index' => $i] + $e;
				}
				continue;
			}
			$k = Text::fold($r['view']['name']);
			if (isset($names[$k])) {
				$errors[] = ['index' => $i, 'path' => 'name', 'code' => 'duplicate_name'];
				continue;
			}
			$names[$k] = true;
			$views[] = $r['view'];
		}
		return ['views' => $views, 'errors' => $errors];
	}

	/** stable JSON: fixed key order, sorted lists, no empty filters */
	public static function toJson(array $view): string {
		$v = self::normalize($view)['view'] ?? $view;
		if (($v['filters'] ?? []) === []) {
			$v['filters'] = new \stdClass();
		}
		return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
	}

	/** same filters and sort, whatever the name, icon or order they were written in */
	public static function signature(array $view): string {
		$n = self::normalize($view)['view'] ?? $view;
		return sha1(json_encode([$n['filters'] ?? [], $n['sort'] ?? []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	}

	/**
	 * Query parameters for the archive. A single type/correspondent/tag uses the names the API already knows (type, correspondent, tag);
	 * several use types[], correspondents[], tags[] (arrays, http_build_query writes them as name[]=...).
	 * @return array<string,string|list<string>>
	 */
	public static function toQuery(array $view): array {
		$v = self::normalize($view)['view'] ?? $view;
		$f = $v['filters'] ?? [];
		$q = [];
		if (isset($f['q'])) {
			$q['q'] = $f['q'];
		}
		foreach (['types' => ['type', 'types'], 'subcategories' => ['subcategory', 'subcategories'], 'correspondents' => ['correspondent', 'correspondents'], 'tags' => ['tag', 'tags']] as $k => [$one, $many]) {
			if (count($f[$k] ?? []) === 1) {
				$q[$one] = $f[$k][0];
			} elseif (count($f[$k] ?? []) > 1) {
				$q[$many] = $f[$k];
			}
		}
		foreach (['year', 'from', 'to', 'min', 'max'] as $k) {
			if (isset($f[$k])) {
				$q[$k] = (string)$f[$k];
			}
		}
		if (!empty($f['status'])) {
			$q['status'] = implode(',', $f['status']);
		}
		if (isset($f['paid'])) {
			$q['paid'] = $f['paid'] ? '1' : '0';
		}
		if (isset($f['hasDeadline'])) {
			$q['deadline'] = $f['hasDeadline'] ? '1' : '0';
		}
		$q['sort'] = $v['sort']['by'] ?? 'date';
		$q['dir'] = $v['sort']['dir'] ?? 'desc';
		return $q;
	}

	/** the query as a string (stable order) */
	public static function toQueryString(array $view): string {
		return http_build_query(self::toQuery($view), '', '&', PHP_QUERY_RFC3986);
	}

	/**
	 * Parts of the view the CURRENT ApiController::docs() cannot express (it knows q, one type/correspondent/tag, year, min, max, status).
	 * @return list<string>
	 */
	public static function unsupportedByApi(array $view): array {
		$q = self::toQuery($view);
		$out = [];
		foreach (['types', 'subcategories', 'correspondents', 'tags', 'from', 'to', 'paid', 'deadline'] as $k) {
			if (isset($q[$k])) {
				$out[] = $k;
			}
		}
		if (($q['sort'] ?? 'date') !== 'date' || ($q['dir'] ?? 'desc') !== 'desc') {
			$out[] = 'sort';
		}
		return $out;
	}

	/** @return array{name:string}|array{error:string} */
	private static function name(mixed $raw): array {
		if (!is_string($raw)) {
			return ['error' => 'name_required'];
		}
		if (preg_match('/[\x00-\x1f\x7f\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}]/u', $raw) === 1) {
			return ['error' => 'name_invalid_characters'];
		}
		$n = trim((string)preg_replace('/\s+/u', ' ', $raw));
		if ($n === '') {
			return ['error' => 'name_required'];
		}
		if (mb_strlen($n) > self::MAX_NAME) {
			return ['error' => 'name_too_long'];
		}
		if (preg_match('/[<>`]|&#|&[a-z]+;|javascript:|vbscript:|data:|\bon[a-z]+\s*=|\{\{|\$\{|\\\\/iu', $n) === 1) {
			return ['error' => 'name_unsafe'];
		}
		return ['name' => $n];
	}

	private static function color(mixed $c): ?string {
		if (!is_string($c)) {
			return null;
		}
		$c = strtolower(trim($c));
		if (in_array($c, self::COLORS, true)) {
			return $c;
		}
		if (preg_match('/^#([0-9a-f]{3})$/', $c, $m) === 1) {
			return '#' . $m[1][0] . $m[1][0] . $m[1][1] . $m[1][1] . $m[1][2] . $m[1][2];
		}
		return preg_match('/^#[0-9a-f]{6}$/', $c) === 1 ? $c : null;
	}

	/** @return array<string,mixed> */
	private static function filters(array $f, array &$warn): array {
		$out = [];
		if (isset($f['q'])) {
			$q = is_string($f['q']) ? trim((string)preg_replace('/[\x00-\x1f\x7f]+|\s+/u', ' ', $f['q'])) : '';
			if ($q !== '') {
				$out['q'] = mb_substr($q, 0, 200);
			} elseif ($f['q'] !== '') {
				$warn[] = ['path' => 'filters.q', 'code' => 'dropped'];
			}
		}
		$types = self::list($f['types'] ?? null, 'filters.types', $warn, static fn ($x) => is_string($x) && (DocTypes::valid($x) || CustomTypes::keyShape($x)) ? $x : null, false); // c1, c2 ... = the user's own types
		if ($types !== []) {
			$out['types'] = $types;
		}
		$subs = self::list($f['subcategories'] ?? null, 'filters.subcategories', $warn, static fn ($x) => CustomTypes::cleanSubcategory($x)[1] ? CustomTypes::cleanSubcategory($x)[0] : null, true);
		if ($subs !== []) {
			$out['subcategories'] = $subs;
		}
		$corr = self::list($f['correspondents'] ?? null, 'filters.correspondents', $warn, static fn ($x) => is_string($x) && ($t = trim((string)preg_replace('/[\x00-\x1f\x7f]+|\s+/u', ' ', $x))) !== '' ? mb_substr($t, 0, 190) : null, true);
		if ($corr !== []) {
			$out['correspondents'] = $corr;
		}
		$tags = self::list($f['tags'] ?? null, 'filters.tags', $warn, static fn ($x) => is_string($x) && ($t = trim((string)preg_replace('/[\x00-\x1f\x7f]+|\s+/u', ' ', $x))) !== '' && preg_match('/[<>,"]/', $t) !== 1 ? mb_substr($t, 0, 64) : null, true);
		if ($tags !== []) {
			$out['tags'] = $tags;
		}
		$status = self::list($f['status'] ?? null, 'filters.status', $warn, static fn ($x) => is_string($x) && in_array($x, self::STATUS, true) ? $x : null, false);
		if ($status !== []) {
			$out['status'] = $status;
		}
		if (isset($f['year'])) {
			$y = is_int($f['year']) || (is_string($f['year']) && ctype_digit($f['year'])) ? (int)$f['year'] : 0;
			if ($y >= 1900 && $y <= 2100) {
				$out['year'] = $y;
			} else {
				$warn[] = ['path' => 'filters.year', 'code' => 'dropped'];
			}
		}
		foreach (['from', 'to'] as $k) {
			if (isset($f[$k]) && $f[$k] !== '') {
				if (is_string($f[$k]) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $f[$k], $m) === 1 && checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
					$out[$k] = $f[$k];
				} else {
					$warn[] = ['path' => 'filters.' . $k, 'code' => 'dropped'];
				}
			}
		}
		if (isset($out['from'], $out['to']) && $out['from'] > $out['to']) {
			[$out['from'], $out['to']] = [$out['to'], $out['from']];
			$warn[] = ['path' => 'filters.from', 'code' => 'swapped'];
		}
		foreach (['min', 'max'] as $k) {
			if (isset($f[$k]) && $f[$k] !== '') {
				$v = is_int($f[$k]) ? $f[$k] : (is_string($f[$k]) && preg_match('/^\d{1,13}$/', $f[$k]) === 1 ? (int)$f[$k] : null);
				if ($v !== null && $v >= 0) {
					$out[$k] = min($v, self::MAX_CENTS);
				} else {
					$warn[] = ['path' => 'filters.' . $k, 'code' => 'dropped'];
				}
			}
		}
		if (isset($out['min'], $out['max']) && $out['min'] > $out['max']) {
			[$out['min'], $out['max']] = [$out['max'], $out['min']];
			$warn[] = ['path' => 'filters.min', 'code' => 'swapped'];
		}
		foreach (['paid', 'hasDeadline'] as $k) {
			if (array_key_exists($k, $f) && $f[$k] !== null && $f[$k] !== '') {
				$b = filter_var($f[$k], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
				if ($b === null) {
					$warn[] = ['path' => 'filters.' . $k, 'code' => 'dropped'];
				} else {
					$out[$k] = $b;
				}
			}
		}
		foreach (array_diff(array_keys($f), ['q', 'types', 'subcategories', 'correspondents', 'tags', 'status', 'year', 'from', 'to', 'min', 'max', 'paid', 'hasDeadline']) as $k) {
			$warn[] = ['path' => 'filters.' . $k, 'code' => 'unknown_key_dropped'];
		}
		return $out;
	}

	/**
	 * @param callable(mixed):?string $clean
	 * @return list<string> cleaned, deduplicated (case-insensitive when $ci), sorted, at most MAX_LIST
	 */
	private static function list(mixed $v, string $path, array &$warn, callable $clean, bool $ci): array {
		if ($v === null || $v === []) {
			return [];
		}
		if (!is_array($v)) {
			$v = [$v];
		}
		$seen = [];
		foreach ($v as $x) {
			$c = $clean($x);
			if ($c === null) {
				$warn[] = ['path' => $path, 'code' => 'item_dropped'];
				continue;
			}
			$k = $ci ? Text::lower($c) : $c;
			$seen[$k] ??= $c;
		}
		$list = array_values($seen);
		usort($list, static fn ($a, $b) => strcmp(Text::fold($a), Text::fold($b)) ?: strcmp($a, $b));
		if (count($list) > self::MAX_LIST) {
			$warn[] = ['path' => $path, 'code' => 'truncated'];
			$list = array_slice($list, 0, self::MAX_LIST);
		}
		return $list;
	}

	/** fixed key order for stable JSON */
	private static function ordered(array $v): array {
		$f = $v['filters'];
		$o = [];
		foreach (['q', 'types', 'subcategories', 'correspondents', 'tags', 'year', 'from', 'to', 'min', 'max', 'status', 'paid', 'hasDeadline'] as $k) {
			if (array_key_exists($k, $f)) {
				$o[$k] = $f[$k];
			}
		}
		$out = [];
		if (isset($v['id'])) {
			$out['id'] = $v['id'];
		}
		return $out + ['name' => $v['name'], 'icon' => $v['icon'], 'color' => $v['color'], 'filters' => $o, 'sort' => $v['sort']];
	}
}
