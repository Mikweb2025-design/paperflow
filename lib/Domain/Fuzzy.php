<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Fuzzy search and ranking, the server twin of the command palette in the browser.
 * All arithmetic is integer "points" (100 points = 1.0) so a JS port gives bit-identical results.
 * The exact scoring spec with test vectors is in docs/dev/archive-domain.md; change both together.
 */
final class Fuzzy {
	public const CHAR = 100;          // every matched query character
	public const BOUNDARY = 200;      // matched char starts a word (text start or after a non letter/digit)
	public const START = 100;         // extra when the matched char is the very first of the text
	public const CONSECUTIVE = 150;   // matched char directly follows the previous matched char
	public const LEAD_GAP = 5;        // per skipped char before the first match ...
	public const LEAD_GAP_MAX = 100;  // ... up to this
	public const GAP_BASE = 50;       // a gap of g skipped chars costs min(GAP_MAX, GAP_BASE + GAP_STEP * g)
	public const GAP_STEP = 10;
	public const GAP_MAX = 150;
	public const EXACT = 500;         // folded text equals the folded token
	public const LEN_DIV = 8;         // length penalty: min(LEN_MAX, floor(len / LEN_DIV))
	public const LEN_MAX = 50;
	public const DATE = 900;
	public const AMOUNT = 900;
	public const YEAR = 600;
	public const NUMBER = 400;        // + 20 per digit (max 10 digits)
	public const MAX_TOKENS = 8;
	public const MAX_TOKEN_LEN = 40;
	public const MAX_TEXT = 256;      // characters (code points) looked at per field

	private const MAP = [
		'à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'å' => 'a', 'ā' => 'a', 'ă' => 'a', 'ą' => 'a', 'æ' => 'ae',
		'ç' => 'c', 'ć' => 'c', 'č' => 'c', 'ď' => 'd', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ē' => 'e', 'ę' => 'e', 'ě' => 'e',
		'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i', 'ī' => 'i', 'ł' => 'l', 'ñ' => 'n', 'ń' => 'n', 'ň' => 'n',
		'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ø' => 'o', 'ő' => 'o', 'œ' => 'oe', 'ř' => 'r', 'š' => 's', 'ś' => 's', 'ß' => 'ss',
		'ť' => 't', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ū' => 'u', 'ů' => 'u', 'ű' => 'u', 'ý' => 'y', 'ÿ' => 'y', 'ž' => 'z', 'ź' => 'z', 'ż' => 'z',
	];
	/** second reading of the German umlauts, tried when the text has any ("Mueller" finds "Müller") */
	private const MAP_DE = ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue'];

	/** case and diacritic folding of a whole string (ä->a, ß->ss, é->e); length may grow (ß, æ, œ) */
	public static function fold(string $s): string {
		return implode('', self::units($s, false)[0]);
	}

	/**
	 * @return array{0:list<string>,1:list<int>} folded characters and the index (code point) of the original character each came from
	 */
	private static function units(string $s, bool $de): array {
		$chars = [];
		$orig = [];
		$i = 0;
		foreach (preg_split('//u', $s, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $c) {
			$l = mb_strtolower($c, 'UTF-8');
			$f = ($de && isset(self::MAP_DE[$l])) ? self::MAP_DE[$l] : (self::MAP[$l] ?? $l);
			foreach (preg_split('//u', $f, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $fc) {
				$chars[] = $fc;
				$orig[] = $i;
			}
			$i++;
		}
		return [$chars, $orig];
	}

	/**
	 * Splits a query into tokens (max 8, each cut to 40 chars) and classifies them.
	 * kind: date (value = ISO date), amount (value = cents), year (value = int), number (value = digit string), text (value = folded).
	 * @return list<array{raw:string,kind:string,value:mixed}>
	 */
	public static function tokens(string $query): array {
		$out = [];
		foreach (preg_split('/\s+/u', trim($query), -1, PREG_SPLIT_NO_EMPTY) ?: [] as $raw) {
			$raw = mb_substr($raw, 0, self::MAX_TOKEN_LEN);
			if (($iso = self::isoDate($raw)) !== null && preg_match('/^\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}$|^\d{4}-\d{2}-\d{2}$/', $raw) === 1) {
				$out[] = ['raw' => $raw, 'kind' => 'date', 'value' => $iso];
			} elseif (preg_match('/^(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2})$/', $raw) === 1 && ($c = Amounts::parseNumber($raw)) !== null) {
				$out[] = ['raw' => $raw, 'kind' => 'amount', 'value' => $c];
			} elseif (preg_match('/^\d{1,10}$/', $raw) === 1) {
				$n = (int)$raw;
				$out[] = ['raw' => $raw, 'kind' => strlen($raw) === 4 && $n >= 1900 && $n <= 2100 ? 'year' : 'number', 'value' => strlen($raw) === 4 && $n >= 1900 && $n <= 2100 ? $n : $raw];
			} else {
				$out[] = ['raw' => $raw, 'kind' => 'text', 'value' => self::fold($raw)];
			}
			if (count($out) >= self::MAX_TOKENS) {
				break;
			}
		}
		return $out;
	}

	/** "10.12.2024", "10/12/24", "2024-12-10" -> "2024-12-10"; day first (DE/IT) */
	private static function isoDate(string $s): ?string {
		if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m) === 1) {
			[$y, $mo, $d] = [(int)$m[1], (int)$m[2], (int)$m[3]];
		} elseif (preg_match('/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}|\d{2})$/', $s, $m) === 1) {
			[$d, $mo, $y] = [(int)$m[1], (int)$m[2], (int)$m[3]];
			if ($y < 100) {
				$y += 2000;
			}
		} else {
			return null;
		}
		return checkdate($mo, $d, $y) ? sprintf('%04d-%02d-%02d', $y, $mo, $d) : null;
	}

	/** score of a whole query against one text; null when a token does not match. 0.0 for an empty query. */
	public static function score(string $query, string $text): ?float {
		$m = self::match($query, [$text]);
		return $m === null ? null : $m['score'];
	}

	/**
	 * Every token must match in at least one field. Field f counts with max(60, 100-10f) percent, so list the important field first.
	 * ranges: field key => merged [start,end) code point ranges in the ORIGINAL text of that field.
	 * @param string|array<int|string,string> $fields
	 * @return array{score:float,ranges:array<int|string,list<array{int,int}>>}|null
	 */
	public static function match(string $query, string|array $fields): ?array {
		$fields = is_string($fields) ? [$fields] : $fields;
		$toks = self::tokens($query);
		if ($toks === []) {
			return ['score' => 0.0, 'ranges' => []];
		}
		$prep = [];
		foreach ($fields as $key => $text) {
			$text = (string)$text;
			$cps = preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
			if (count($cps) > self::MAX_TEXT) {
				$cps = array_slice($cps, 0, self::MAX_TEXT);
				$text = implode('', $cps);
			}
			$prep[$key] = ['text' => $text, 'units' => [null, null], 'cps' => $cps];
		}
		$total = 0;
		$ranges = [];
		foreach ($toks as $t) {
			$best = null;
			$fi = 0;
			foreach ($prep as $key => &$P) {
				$r = self::tokenInField($t, $P);
				if ($r !== null) {
					$w = intdiv($r[0] * max(60, 100 - 10 * $fi), 100);
					if ($best === null || $w > $best[0]) {
						$best = [$w, $key, $r[1]];
					}
				}
				$fi++;
			}
			unset($P);
			if ($best === null) {
				return null;
			}
			$total += $best[0];
			foreach ($best[2] as $rg) {
				$ranges[$best[1]][] = $rg;
			}
		}
		foreach ($ranges as $k => $list) {
			$ranges[$k] = self::merge($list);
		}
		return ['score' => $total / 100, 'ranges' => $ranges];
	}

	/**
	 * @param string|callable $textOf key of an array candidate, or callable(candidate,index): string|list|assoc of strings (fields, important first)
	 * @return list<array{item:mixed,index:int,score:float,ranges:array}> best first, ties by original order; $limit <= 0 = all
	 */
	public static function rank(string $query, array $candidates, callable|string $textOf = '', int $limit = 0): array {
		$out = [];
		$i = 0;
		foreach ($candidates as $c) {
			if (is_callable($textOf)) {
				$f = $textOf($c, $i);
			} elseif ($textOf !== '' && is_array($c)) {
				$f = $c[$textOf] ?? '';
			} else {
				$f = is_scalar($c) ? (string)$c : '';
			}
			$m = self::match($query, is_array($f) ? $f : (string)$f);
			if ($m !== null) {
				$out[] = ['item' => $c, 'index' => $i, 'score' => $m['score'], 'ranges' => $m['ranges']];
			}
			$i++;
		}
		usort($out, static fn ($a, $b) => $b['score'] <=> $a['score'] ?: $a['index'] <=> $b['index']);
		return $limit > 0 ? array_slice($out, 0, $limit) : $out;
	}

	/** @return array{0:int,1:list<array{int,int}>}|null points and ranges of one token in one prepared field */
	private static function tokenInField(array $t, array &$P): ?array {
		$text = $P['text'];
		switch ($t['kind']) {
			case 'date':
				$best = null;
				foreach (self::datesIn($text) as [$iso, $s, $e]) {
					if ($iso === $t['value']) {
						$best = [self::DATE, [[$s, $e]]];
						break;
					}
				}
				return $best;
			case 'amount':
				foreach (self::amountsIn($text) as [$cents, $s, $e]) {
					if ($cents === $t['value']) {
						return [self::AMOUNT, [[$s, $e]]];
					}
				}
				return self::textMatch($t['raw'], $P, true);
			case 'year':
				if (preg_match('/(?<!\d)' . $t['value'] . '(?!\d)/', $text, $m, PREG_OFFSET_CAPTURE) === 1) {
					$s = mb_strlen(substr($text, 0, $m[0][1]));
					return [self::YEAR, [[$s, $s + 4]]];
				}
				return null;
			case 'number':
				if (preg_match('/(?<!\d)' . $t['value'] . '/', $text, $m, PREG_OFFSET_CAPTURE) === 1) {
					$s = mb_strlen(substr($text, 0, $m[0][1]));
					return [self::NUMBER + 20 * min(10, strlen($t['value'])), [[$s, $s + strlen($t['value'])]]];
				}
				return null;
		}
		return self::textMatch($t['value'], $P, false);
	}

	/** @return list<array{string,int,int}> ISO date, start, end (code points) of every date written in the text */
	private static function datesIn(string $text): array {
		$out = [];
		preg_match_all('/(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[.\/-]\d{1,2}[.\/-](?:\d{4}|\d{2}))(?!\d)/', $text, $m, PREG_OFFSET_CAPTURE);
		foreach ($m[0] as [$str, $off]) {
			$iso = self::isoDate($str);
			if ($iso !== null) {
				$s = mb_strlen(substr($text, 0, $off));
				$out[] = [$iso, $s, $s + mb_strlen($str)];
			}
		}
		return $out;
	}

	/** @return list<array{int,int,int}> cents, start, end of every amount ("1.099,00", "12,50") outside of dates */
	private static function amountsIn(string $text): array {
		$blank = $text;
		foreach (self::datesIn($text) as [, $s, $e]) {
			$blank = mb_substr($blank, 0, $s) . str_repeat(' ', $e - $s) . mb_substr($blank, $e);
		}
		$out = [];
		preg_match_all('/(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2})(?![\d])/', $blank, $m, PREG_OFFSET_CAPTURE);
		foreach ($m[0] as [$str, $off]) {
			$c = Amounts::parseNumber($str);
			if ($c !== null) {
				$s = mb_strlen(substr($blank, 0, $off));
				$out[] = [$c, $s, $s + mb_strlen($str)];
			}
		}
		return $out;
	}

	/** @return array{0:int,1:list<array{int,int}>}|null */
	private static function textMatch(string $token, array &$P, bool $strict): ?array {
		$q = self::units($token, false)[0];
		if ($q === []) {
			return null;
		}
		$variants = [0];
		if (!$strict && preg_match('/[äöüÄÖÜ]/u', $P['text']) === 1) {
			$variants[] = 1;
		}
		$best = null;
		foreach ($variants as $v) {
			if ($P['units'][$v] === null) {
				$P['units'][$v] = self::units($P['text'], $v === 1);
			}
			[$tc, $to] = $P['units'][$v];
			$r = self::dp($q, $tc, $strict);
			if ($r === null) {
				continue;
			}
			[$pts, $pos] = $r;
			if (implode('', $tc) === implode('', $q)) {
				$pts += self::EXACT;
			}
			$pts -= min(self::LEN_MAX, intdiv(count($tc), self::LEN_DIV));
			$pts = max(1, $pts);
			if ($best === null || $pts > $best[0]) {
				$rg = [];
				foreach ($pos as $p) {
					$rg[] = [$to[$p], $to[$p] + 1];
				}
				$best = [$pts, self::merge($rg)];
			}
		}
		return $best;
	}

	/**
	 * Best subsequence alignment of $q in $t. Ties: earliest predecessor, earliest end.
	 * @param list<string> $q
	 * @param list<string> $t
	 * @return array{0:int,1:list<int>}|null points and matched positions in $t
	 */
	private static function dp(array $q, array $t, bool $strict): ?array {
		$nq = count($q);
		$n = count($t);
		if ($nq > $n) {
			return null;
		}
		// cheap prefilter: greedy subsequence (contiguous for strict)
		if ($strict) {
			if (!str_contains(implode('', $t), implode('', $q))) {
				return null;
			}
		} else {
			$j = 0;
			for ($i = 0; $i < $n && $j < $nq; $i++) {
				if ($t[$i] === $q[$j]) {
					$j++;
				}
			}
			if ($j < $nq) {
				return null;
			}
		}
		$NEG = PHP_INT_MIN >> 1;
		$cs = [];
		for ($j = 0; $j < $n; $j++) {
			$b = $j === 0 || preg_match('/^[\p{L}\p{N}]$/u', $t[$j - 1]) !== 1;
			$cs[$j] = self::CHAR + ($b ? self::BOUNDARY : 0) + ($j === 0 ? self::START : 0);
		}
		$prev = array_fill(0, $n, $NEG);
		$par = [];
		for ($j = 0; $j < $n; $j++) {
			if ($t[$j] === $q[0]) {
				$prev[$j] = $cs[$j] - min(self::LEAD_GAP_MAX, self::LEAD_GAP * $j);
			}
		}
		for ($i = 1; $i < $nq; $i++) {
			$cur = array_fill(0, $n, $NEG);
			$par[$i] = [];
			$far = $NEG;
			$farK = -1;
			for ($j = 0; $j < $n; $j++) {
				$k = $j - 11;
				if ($k >= 0 && $prev[$k] > $far) {
					$far = $prev[$k];
					$farK = $k;
				}
				if ($t[$j] !== $q[$i]) {
					continue;
				}
				$bv = $NEG;
				$bk = -1;
				if (!$strict) {
					if ($far > $NEG) {
						$bv = $far - self::GAP_MAX;
						$bk = $farK;
					}
					for ($k = max(0, $j - 10); $k <= $j - 2; $k++) {
						if ($prev[$k] > $NEG) {
							$v = $prev[$k] - min(self::GAP_MAX, self::GAP_BASE + self::GAP_STEP * ($j - $k - 1));
							if ($v > $bv) {
								$bv = $v;
								$bk = $k;
							}
						}
					}
				}
				if ($j >= 1 && $prev[$j - 1] > $NEG) {
					$v = $prev[$j - 1] + self::CONSECUTIVE;
					if ($v > $bv) {
						$bv = $v;
						$bk = $j - 1;
					}
				}
				if ($bk >= 0) {
					$cur[$j] = $bv + $cs[$j];
					$par[$i][$j] = $bk;
				}
			}
			$prev = $cur;
		}
		$bestV = $NEG;
		$bestJ = -1;
		for ($j = 0; $j < $n; $j++) {
			if ($prev[$j] > $bestV) {
				$bestV = $prev[$j];
				$bestJ = $j;
			}
		}
		if ($bestJ < 0) {
			return null;
		}
		$pos = [$bestJ];
		for ($i = $nq - 1; $i >= 1; $i--) {
			$bestJ = $par[$i][$bestJ];
			array_unshift($pos, $bestJ);
		}
		return [$bestV, $pos];
	}

	/** @param list<array{int,int}> $r @return list<array{int,int}> sorted, overlapping and touching ranges joined */
	private static function merge(array $r): array {
		usort($r, static fn ($a, $b) => $a[0] <=> $b[0] ?: $a[1] <=> $b[1]);
		$out = [];
		foreach ($r as [$s, $e]) {
			$n = count($out);
			if ($n > 0 && $s <= $out[$n - 1][1]) {
				$out[$n - 1][1] = max($out[$n - 1][1], $e);
			} else {
				$out[] = [$s, $e];
			}
		}
		return $out;
	}
}
