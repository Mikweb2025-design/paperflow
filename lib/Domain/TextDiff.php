<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Word-level comparison of two recognised texts that reads like a person compared them: line breaks, hyphenation, page
 * numbers, the date of the letter and typical OCR confusions (rn/m, l/1/I, 0/O ...) are no change. Numbers are always
 * compared exactly. Pure functions.
 */
final class TextDiff {
	/** words per side; longer texts are cut and the result says so */
	public const MAX_WORDS = 6000;
	private const MAX_CELLS = 400000;
	private const PAGE = '/^[-\s]*(?:(?:seite|blatt|page|pagina|pag\.?)\s*:?\s*\d{1,3}(?:\s*(?:von|of|di|\/|-)\s*\d{1,3})?|\d{1,2}\s*(?:von|of|di)\s*\d{1,2}|-\s*\d{1,3}\s*-)[-\s]*$/iu';
	private const PAGE_INLINE = '/(?<![\p{L}])(?:seite|blatt|page|pagina|pag\.)\s*\d{1,3}\s*(?:von|of|di|\/)\s*\d{1,3}(?!\d)/iu';

	/**
	 * The text as sentences and table rows: hyphenated words joined, wrapped lines put together, page numbers dropped.
	 * @return list<string>
	 */
	public static function segments(string $text): array {
		$t = Text::clean($text);
		// many PDF files write the hyphen of "HB-20418" as a soft hyphen
		$t = (string)preg_replace(['/\x{00AD}(?=\d)/u', '/\x{00AD}\n?/u'], ['-', ''], $t);
		$t = (string)preg_replace('/(\p{L}{2,})-\n(?!(?:und|oder|bzw|sowie|and|or|e|ed|o)\b)(\p{Ll}{2,})/u', '$1$2', $t);
		$lines = [];
		foreach (explode("\n", $t) as $l) {
			$l = trim($l);
			if ($l !== '' && preg_match(self::PAGE, $l) === 1) {
				continue;
			}
			$l = trim((string)preg_replace(self::PAGE_INLINE, '', $l));
			$n = count($lines);
			$prev = $n > 0 ? $lines[$n - 1] : '';
			// a long line without an end goes on in the next one, unless that one starts something new
			$wrapped = $l !== '' && $prev !== '' && preg_match('/[.!?:;]$/u', $prev) !== 1
				&& ((mb_strlen($prev) >= 45 && preg_match('/^[\p{Ll}(]/u', $l) === 1) || (mb_strlen($prev) >= 60 && preg_match('/^[\p{L}\d]/u', $l) === 1 && preg_match('/\d[.,]\d{2}\s*(?:€|eur|chf|%)?$/iu', $prev) !== 1));
			if ($wrapped) {
				$lines[$n - 1] = $prev . ' ' . $l;
			} else {
				$lines[] = $l;
			}
		}
		$out = [];
		foreach ($lines as $l) {
			if ($l === '') {
				continue;
			}
			// a sentence ends after a word of four letters or more, a closing bracket or a number with decimals: "Nr. 5", "z. B.", "1. Januar" go on
			foreach (preg_split('/(?:(?<=\p{L}{4}[.!?])|(?<=[)%€][.!?])|(?<=\d[.,]\d{2}[.!?]))\s+(?=[\p{Lu}"(])/u', $l) ?: [$l] as $s) {
				if (trim($s) !== '') {
					$out[] = trim($s);
				}
			}
		}
		return $out;
	}

	/** what two spellings of the same printed word have in common; numbers stay exactly as they are */
	public static function key(string $word): string {
		$w = Text::fold(str_replace("\u{00A0}", ' ', $word));
		$w = (string)preg_replace('/^[^\p{L}\p{N}%€$£+\-]+|[^\p{L}\p{N}%€$£]+$/u', '', $w);
		$w = $w === '-' || $w === '+' ? '' : $w;
		$letters = preg_match_all('/[a-z]/', $w);
		$digits = preg_match_all('/\d/', $w);
		if ($digits === 0 && $letters >= 3 || $digits === 1 && $letters >= 4) {
			$w = strtr(str_replace(['rn', 'vv', 'ii'], ['m', 'w', 'u'], $w), ['0' => 'o', '1' => 'l', 'i' => 'l', '|' => 'l', '5' => 's', '8' => 'b', '-' => '']);
		}
		return $w;
	}

	/** @return array{0:list<array{0:string,1:string,2:bool}>,1:bool} [text, key, last word of its line], cut? */
	private static function words(string $text, ?string $letterDate): array {
		$out = [];
		foreach (self::segments($text) as $seg) {
			// dates of several words are one word here ("12. Januar 2026"), and so is "412,80 €"
			$dates = Dates::find($seg);
			foreach (array_reverse($dates) as $d) {
				$seg = substr($seg, 0, $d['pos']) . str_replace(' ', "\u{00A0}", $d['raw']) . substr($seg, $d['pos'] + strlen($d['raw']));
			}
			$seg = (string)preg_replace('/(\d)\s?([€%])/u', "$1\u{00A0}$2", $seg);
			$start = count($out);
			foreach (preg_split('/[ \t]+/', $seg) ?: [] as $w) {
				if ($w === '') {
					continue;
				}
				$key = self::key($w);
				if ($key === '') {
					$n = count($out);
					if ($n > $start) {
						$out[$n - 1][0] .= ' ' . $w; // a lone dash or bullet belongs to the word before it
					}
					continue;
				}
				if ($letterDate !== null && preg_match('/\d{4}|\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2}/', $w) === 1 && (Dates::find(str_replace("\u{00A0}", ' ', $w))[0]['date'] ?? '') === $letterDate) {
					$key = "\x02letter-date";
				}
				$out[] = [str_replace("\u{00A0}", ' ', $w), $key, false];
				if (count($out) >= self::MAX_WORDS) {
					return [$out, true];
				}
			}
			$n = count($out);
			if ($n > $start) {
				$out[$n - 1][2] = true;
			}
		}
		return [$out, false];
	}

	/**
	 * @return array{ops:list<array{0:string,1:string,2:string}>,same:int,removed:int,added:int,likeness:float,cut:bool}
	 *         ops: ['=', '', text] unchanged (as in the new text), ['~', old, new] changed, ['-', old, ''] gone, ['+', '', new] added; lines end with "\n"
	 */
	public static function diff(string $old, string $new, ?string $oldDate = null, ?string $newDate = null): array {
		[$a, $cutA] = self::words($old, $oldDate);
		[$b, $cutB] = self::words($new, $newDate);
		$ids = [];
		$num = static function (array $w) use (&$ids): int {
			return $ids[$w[1]] ??= count($ids);
		};
		$ka = array_map($num, $a);
		$kb = array_map($num, $b);
		$match = [];
		self::align($ka, $kb, 0, count($ka), 0, count($kb), $match, 0);
		// runs of [equal?, from a, to a, from b, to b]
		$runs = [];
		$i = 0;
		$j = 0;
		ksort($match);
		$push = static function (bool $eq, int $i0, int $i1, int $j0, int $j1) use (&$runs): void {
			$n = count($runs);
			if ($i0 === $i1 && $j0 === $j1) {
				return;
			}
			if ($n > 0 && $runs[$n - 1][0] === $eq) {
				$runs[$n - 1][2] = $i1;
				$runs[$n - 1][4] = $j1;
			} else {
				$runs[] = [$eq, $i0, $i1, $j0, $j1];
			}
		};
		foreach ($match as $x => $y) {
			$push(false, $i, $x, $j, $y);
			$push(true, $x, $x + 1, $y, $y + 1);
			$i = $x + 1;
			$j = $y + 1;
		}
		$push(false, $i, count($a), $j, count($b));
		$runs = self::tidy($runs, $a, $b);

		$ops = [];
		$same = 0;
		$removed = 0;
		$added = 0;
		foreach ($runs as [$eq, $i0, $i1, $j0, $j1]) {
			if ($eq) {
				$same += $j1 - $j0;
				$ops[] = ['=', '', self::text($b, $j0, $j1)];
				continue;
			}
			$removed += $i1 - $i0;
			$added += $j1 - $j0;
			$ops[] = [$i0 === $i1 ? '+' : ($j0 === $j1 ? '-' : '~'), self::text($a, $i0, $i1), self::text($b, $j0, $j1)];
		}
		$total = count($a) + count($b);
		return ['ops' => $ops, 'same' => $same, 'removed' => $removed, 'added' => $added, 'likeness' => $total === 0 ? 0.0 : round(2 * $same / $total, 3), 'cut' => $cutA || $cutB];
	}

	private static function text(array $w, int $from, int $to): string {
		$s = '';
		for ($k = $from; $k < $to; $k++) {
			$s .= $w[$k][0] . ($w[$k][2] ? "\n" : ' ');
		}
		return $s;
	}

	/** "Vertrags nummer" is "Vertragsnummer"; and one small word left standing between two changes reads better as part of the change */
	private static function tidy(array $runs, array $a, array $b): array {
		$join = static function (array $w, int $from, int $to): string {
			return implode('', array_map(static fn ($x) => $x[1], array_slice($w, $from, $to - $from)));
		};
		foreach ($runs as &$r) {
			if (!$r[0] && $r[1] !== $r[2] && $r[3] !== $r[4] && $r[2] - $r[1] <= 6 && $r[4] - $r[3] <= 6) {
				$x = $join($a, $r[1], $r[2]);
				// digits that only moved together ("12 34" / "1 234") would be a different number: words only
				if ($x === $join($b, $r[3], $r[4]) && preg_match('/\d/', $x) !== 1) {
					$r[0] = true;
				}
			}
		}
		unset($r);
		$out = [];
		$n = count($runs);
		for ($k = 0; $k < $n; $k++) {
			$r = $runs[$k];
			$m = count($out);
			if ($m > 0 && $out[$m - 1][0] === $r[0]) {
				$out[$m - 1][2] = $r[2];
				$out[$m - 1][4] = $r[4];
				continue;
			}
			$len = $r[4] - $r[3];
			if ($r[0] && $m > 0 && $k + 1 < $n && $len <= 2 && !$b[$r[4] - 1][2] && mb_strlen($join($b, $r[3], $r[4])) <= 7) {
				$l = $out[$m - 1];
				$q = $runs[$k + 1];
				if (min($l[2] - $l[1] + $q[2] - $q[1], $l[4] - $l[3] + $q[4] - $q[3]) >= 3 * $len) {
					$out[$m - 1][2] = $r[2];
					$out[$m - 1][4] = $r[4];
					continue;
				}
			}
			$out[] = $r;
		}
		return $out;
	}

	/** longest common subsequence of a[al..ah) and b[bl..bh): anchors on word triples that occur once on both sides, then exact on what is left */
	private static function align(array $a, array $b, int $al, int $ah, int $bl, int $bh, array &$match, int $depth): void {
		while ($al < $ah && $bl < $bh && $a[$al] === $b[$bl]) {
			$match[$al++] = $bl++;
		}
		while ($al < $ah && $bl < $bh && $a[$ah - 1] === $b[$bh - 1]) {
			$match[--$ah] = --$bh;
		}
		$n = $ah - $al;
		$m = $bh - $bl;
		if ($n === 0 || $m === 0) {
			return;
		}
		if ($n * $m > 4000 && $depth < 12) {
			$anchors = self::anchors($a, $b, $al, $ah, $bl, $bh);
			if ($anchors !== []) {
				$i = $al;
				$j = $bl;
				foreach ($anchors as [$x, $y]) {
					self::align($a, $b, $i, $x, $j, $y, $match, $depth + 1);
					$match[$x] = $y;
					$i = $x + 1;
					$j = $y + 1;
				}
				self::align($a, $b, $i, $ah, $j, $bh, $match, $depth + 1);
				return;
			}
		}
		if ($n * $m > self::MAX_CELLS) {
			return; // nothing in common worth the time: shown as one replaced passage
		}
		$len = [array_fill(0, $m + 1, 0)];
		for ($i = 1; $i <= $n; $i++) {
			$prev = $len[$i - 1];
			$row = [0];
			$x = $a[$ah - $i];
			for ($j = 1; $j <= $m; $j++) {
				$row[$j] = $x === $b[$bh - $j] ? $prev[$j - 1] + 1 : ($prev[$j] >= $row[$j - 1] ? $prev[$j] : $row[$j - 1]);
			}
			$len[$i] = $row;
		}
		$i = $n;
		$j = $m;
		while ($i > 0 && $j > 0) {
			if ($a[$ah - $i] === $b[$bh - $j]) {
				$match[$ah - $i] = $bh - $j;
				$i--;
				$j--;
			} elseif ($len[$i - 1][$j] >= $len[$i][$j - 1]) {
				$i--;
			} else {
				$j--;
			}
		}
	}

	/** @return list<array{0:int,1:int}> increasing on both sides */
	private static function anchors(array $a, array $b, int $al, int $ah, int $bl, int $bh): array {
		$pos = static function (array $w, int $from, int $to): array {
			$out = [];
			for ($k = $from; $k + 2 < $to; $k++) {
				$key = $w[$k] . ' ' . $w[$k + 1] . ' ' . $w[$k + 2];
				$out[$key] = isset($out[$key]) ? -1 : $k;
			}
			return $out;
		};
		$pb = $pos($b, $bl, $bh);
		$pairs = [];
		foreach ($pos($a, $al, $ah) as $key => $x) {
			if ($x >= 0 && ($pb[$key] ?? -1) >= 0) {
				$pairs[] = [$x, $pb[$key]];
			}
		}
		// longest increasing run of the positions in b (patience)
		$tails = [];
		$back = [];
		foreach ($pairs as $k => [, $y]) {
			$lo = 0;
			$hi = count($tails);
			while ($lo < $hi) {
				$mid = intdiv($lo + $hi, 2);
				if ($pairs[$tails[$mid]][1] < $y) {
					$lo = $mid + 1;
				} else {
					$hi = $mid;
				}
			}
			$back[$k] = $lo > 0 ? $tails[$lo - 1] : -1;
			$tails[$lo] = $k;
		}
		$out = [];
		for ($k = $tails === [] ? -1 : $tails[count($tails) - 1]; $k >= 0; $k = $back[$k]) {
			$out[] = $pairs[$k];
		}
		return array_reverse($out);
	}
}
