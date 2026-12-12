<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Duplicate documents: the same invoice filed twice (scanned and e-mailed, uploaded again, a reminder with the same
 * number). Signals, strongest first:
 *  - same file content hash                                   -> same_file      (1.00)
 *  - same correspondent + same invoice number                 -> same_invoice   (0.95)
 *  - same correspondent + same amount + same date             -> same_amount_date (0.85)
 *  - near-identical text (word 3-shingles, MinHash estimate)  -> same_text      (0.80 .. 0.90)
 * A different invoice number or amount on both sides vetoes the text signal (monthly bills look alike) unless the
 * texts are practically identical; a different date on both sides vetoes it for good (payslips of two months share their template). Pairs come from blocking keys + LSH bands, so groups() scales to large archives.
 */
final class Duplicates {
	public const HASHES = 128;
	public const BANDS = 32;          // 32 bands x 4 rows: pairs with Jaccard >= ~0.5 become candidates
	public const SHINGLE = 3;
	public const TEXT_THRESHOLD = 0.85;
	public const TEXT_VETO_OVERRIDE = 0.98;
	private const PRIME = 2147483647; // 2^31 - 1

	/** @var list<array{0:int,1:int}>|null */
	private static ?array $coef = null;

	/**
	 * Candidates for $doc among $others.
	 * Document: {id, correspondent?, invoiceNo? (or invoiceNumber), amount? (cents), date? (Y-m-d), hash? (content hash), text? or signature? (from signature())}
	 * @return list<array{id:int|string,score:float,reasons:list<array{code:string,detail?:mixed}>}> best first
	 */
	public static function find(array $doc, array $others, float $minScore = 0.8): array {
		$out = [];
		$sigA = self::sigOf($doc);
		foreach ($others as $o) {
			if (($o['id'] ?? null) === ($doc['id'] ?? null)) {
				continue;
			}
			$r = self::compare($doc, $o, $sigA, self::sigOf($o));
			if ($r !== null && $r['score'] >= $minScore) {
				$out[] = ['id' => $o['id']] + $r;
			}
		}
		usort($out, fn ($a, $b) => $b['score'] <=> $a['score']);
		return $out;
	}

	/**
	 * All duplicate groups in a collection (union of every pair >= $minScore). The original is the oldest document
	 * (smallest 'created', else smallest id); the others are the copies to review.
	 * @return list<array{original:int|string,copies:list<int|string>,score:float,reasons:list<string>}>
	 */
	public static function groups(array $docs, float $minScore = 0.8): array {
		$byId = [];
		$sigs = [];
		foreach ($docs as $d) {
			$byId[$d['id']] = $d;
			$sigs[$d['id']] = self::sigOf($d);
		}
		$parent = [];
		$find = function ($x) use (&$parent, &$find) {
			while (($parent[$x] ?? $x) !== $x) {
				$x = $parent[$x];
			}
			return $x;
		};
		$edges = [];
		foreach (self::candidatePairs($docs, $sigs) as [$a, $b]) {
			$r = self::compare($byId[$a], $byId[$b], $sigs[$a], $sigs[$b]);
			if ($r === null || $r['score'] < $minScore) {
				continue;
			}
			$edges[] = [$a, $b, $r];
			$ra = $find($a);
			$rb = $find($b);
			if ($ra !== $rb) {
				$parent[$rb] = $ra;
			}
		}
		$groups = [];
		foreach ($edges as [$a, $b, $r]) {
			$root = $find($a);
			$groups[$root]['ids'][$a] = true;
			$groups[$root]['ids'][$b] = true;
			$groups[$root]['score'] = max($groups[$root]['score'] ?? 0.0, $r['score']);
			foreach ($r['reasons'] as $why) {
				$groups[$root]['reasons'][$why['code']] = true;
			}
		}
		$out = [];
		foreach ($groups as $g) {
			$ids = array_keys($g['ids']);
			usort($ids, fn ($x, $y) => [$byId[$x]['created'] ?? PHP_INT_MAX, $x] <=> [$byId[$y]['created'] ?? PHP_INT_MAX, $y]);
			$out[] = ['original' => $ids[0], 'copies' => array_slice($ids, 1), 'score' => $g['score'], 'reasons' => array_keys($g['reasons'])];
		}
		usort($out, fn ($a, $b) => $b['score'] <=> $a['score'] ?: $a['original'] <=> $b['original']);
		return $out;
	}

	/** @return ?array{score:float,reasons:list<array>} */
	public static function compare(array $a, array $b, ?array $sigA = null, ?array $sigB = null): ?array {
		$reasons = [];
		$score = 0.0;
		if (!empty($a['hash']) && ($a['hash'] ?? null) === ($b['hash'] ?? null)) {
			return ['score' => 1.0, 'reasons' => [['code' => 'same_file']]];
		}
		$ca = self::corrKey($a);
		$cb = self::corrKey($b);
		$sameCorr = $ca !== '' && $ca === $cb;
		$na = self::numKey($a);
		$nb = self::numKey($b);
		$amA = $a['amount'] ?? null;
		$amB = $b['amount'] ?? null;
		if ($sameCorr && $na !== '' && $na === $nb) {
			$score = 0.95;
			$reasons[] = ['code' => 'same_invoice', 'detail' => (string)($a['invoiceNo'] ?? $a['invoiceNumber'] ?? '')];
		}
		if ($sameCorr && $amA !== null && (int)$amA === (int)$amB && !empty($a['date']) && $a['date'] === ($b['date'] ?? null)) {
			$score = max($score, 0.85);
			$reasons[] = ['code' => 'same_amount_date', 'detail' => ['amount' => (int)$amA, 'date' => $a['date']]];
		}
		$sigA ??= self::sigOf($a);
		$sigB ??= self::sigOf($b);
		if ($sigA !== null && $sigB !== null) {
			$sim = self::similarity($sigA, $sigB);
			$veto = ($na !== '' && $nb !== '' && $na !== $nb) || ($amA !== null && $amB !== null && (int)$amA !== (int)$amB);
			// the same text on two different dates is two documents (payslips, statements, standing letters share a template), never a copy
			$otherDate = !empty($a['date']) && !empty($b['date']) && $a['date'] !== $b['date'];
			if ($sim >= self::TEXT_THRESHOLD && !$otherDate && (!$veto || $sim >= self::TEXT_VETO_OVERRIDE)) {
				$score = max($score, 0.8 + 0.1 * ($sim - self::TEXT_THRESHOLD) / (1 - self::TEXT_THRESHOLD));
				$reasons[] = ['code' => 'same_text', 'detail' => round($sim, 3)];
			}
		}
		return $reasons === [] ? null : ['score' => round($score, 3), 'reasons' => $reasons];
	}

	// ---- text similarity ---------------------------------------------------------------------------------------

	/** hashed word k-shingles of the folded text (numbers kept: they are what tells monthly bills apart) @return list<int> */
	public static function shingles(string $text, int $k = self::SHINGLE): array {
		preg_match_all('/[\p{L}\p{N}]+/u', Text::fold($text), $m);
		$w = $m[0];
		if ($w === []) {
			return [];
		}
		if (count($w) < $k) {
			return [crc32(implode(' ', $w))];
		}
		$out = [];
		for ($i = 0; $i + $k <= count($w); $i++) {
			$out[crc32(implode(' ', array_slice($w, $i, $k)))] = true;
		}
		return array_keys($out);
	}

	/** exact Jaccard similarity of the shingle sets */
	public static function jaccard(string $a, string $b): float {
		$sa = array_flip(self::shingles($a));
		$sb = array_flip(self::shingles($b));
		if ($sa === [] || $sb === []) {
			return 0.0;
		}
		$inter = count(array_intersect_key($sa, $sb));
		return $inter / (count($sa) + count($sb) - $inter);
	}

	/** MinHash signature (128 x 31 bit) - store it with the document (see pack()) instead of the text @return ?list<int> */
	public static function minhash(string $text): ?array {
		$sh = self::shingles($text);
		if (count($sh) < 3) {
			return null; // too little text to judge
		}
		$coef = self::coef();
		$sig = array_fill(0, self::HASHES, self::PRIME);
		foreach ($sh as $x) {
			$x %= self::PRIME;
			foreach ($coef as $i => [$a, $b]) {
				$h = ($a * $x + $b) % self::PRIME;
				if ($h < $sig[$i]) {
					$sig[$i] = $h;
				}
			}
		}
		return $sig;
	}

	/** estimated Jaccard similarity of two signatures */
	public static function similarity(array $a, array $b): float {
		$n = min(count($a), count($b));
		if ($n === 0) {
			return 0.0;
		}
		$eq = 0;
		for ($i = 0; $i < $n; $i++) {
			$eq += $a[$i] === $b[$i] ? 1 : 0;
		}
		return $eq / $n;
	}

	/** signature -> 684-char base64 string for a DB column, and back */
	public static function pack(array $sig): string {
		return base64_encode(pack('N*', ...$sig));
	}

	/** @return ?list<int> */
	public static function unpack(string $s): ?array {
		$bin = base64_decode($s, true);
		if ($bin === false || strlen($bin) !== self::HASHES * 4) {
			return null;
		}
		return array_values(unpack('N*', $bin) ?: []);
	}

	/** convenience: text -> packed signature, '' when the text is too short */
	public static function signature(string $text): string {
		$s = self::minhash($text);
		return $s === null ? '' : self::pack($s);
	}

	// ---- helpers -----------------------------------------------------------------------------------------------

	/** @return list<array{0:int,1:int}> deterministic hash coefficients */
	private static function coef(): array {
		if (self::$coef === null) {
			self::$coef = [];
			for ($i = 0; $i < self::HASHES; $i++) {
				self::$coef[] = [1 + crc32('pf-a-' . $i) % (self::PRIME - 1), crc32('pf-b-' . $i) % self::PRIME];
			}
		}
		return self::$coef;
	}

	private static function sigOf(array $d): ?array {
		if (isset($d['signature']) && is_array($d['signature'])) {
			return $d['signature'];
		}
		if (isset($d['signature']) && is_string($d['signature']) && $d['signature'] !== '') {
			return self::unpack($d['signature']);
		}
		return isset($d['text']) && is_string($d['text']) ? self::minhash($d['text']) : null;
	}

	private static function corrKey(array $d): string {
		return PaymentMatcher::normalizeName((string)($d['correspondent'] ?? ''));
	}

	private static function numKey(array $d): string {
		return strtolower((string)preg_replace('/[^a-z0-9]/i', '', (string)($d['invoiceNo'] ?? $d['invoiceNumber'] ?? '')));
	}

	/** pairs worth comparing: same blocking key or same LSH band @return list<array{0:int|string,1:int|string}> */
	private static function candidatePairs(array $docs, array $sigs): array {
		$buckets = [];
		$rows = intdiv(self::HASHES, self::BANDS);
		foreach ($docs as $d) {
			$id = $d['id'];
			$c = self::corrKey($d);
			$keys = [];
			if (!empty($d['hash'])) {
				$keys[] = 'h|' . $d['hash'];
			}
			if ($c !== '' && self::numKey($d) !== '') {
				$keys[] = 'n|' . $c . '|' . self::numKey($d);
			}
			if ($c !== '' && ($d['amount'] ?? null) !== null && !empty($d['date'])) {
				$keys[] = 'a|' . $c . '|' . (int)$d['amount'] . '|' . $d['date'];
			}
			if ($sigs[$id] !== null) {
				for ($b = 0; $b < self::BANDS; $b++) {
					$keys[] = 'b' . $b . '|' . implode(',', array_slice($sigs[$id], $b * $rows, $rows));
				}
			}
			foreach ($keys as $k) {
				$buckets[$k][] = $id;
			}
		}
		$pairs = [];
		foreach ($buckets as $ids) {
			$n = count($ids);
			for ($i = 0; $i < $n; $i++) {
				for ($j = $i + 1; $j < $n; $j++) {
					$k = $ids[$i] . "\0" . $ids[$j];
					$pairs[$k] = [$ids[$i], $ids[$j]];
				}
			}
		}
		return array_values($pairs);
	}
}
