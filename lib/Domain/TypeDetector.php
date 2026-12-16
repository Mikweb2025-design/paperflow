<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Multilingual keyword scoring. Keywords in the first lines (the title area) count double,
 * each keyword counts at most three times so long statements do not drown everything else.
 */
final class TypeDetector {
	/**
	 * @param array<string,array<string,int>> $custom keywords of the user's own types (CustomTypes::keywordMap): key => [keyword => weight]
	 * @return array<string,float> type => raw score (all types, "other" = 0)
	 */
	public static function scores(string $text, string $filename = '', array $custom = []): array {
		$lower = Text::lower(Text::clean($text));
		$lines = Text::lines($lower);
		$head = implode("\n", array_slice($lines, 0, 8));
		$fname = Text::lower((string)preg_replace('/[_\-.]+/', ' ', $filename));
		$scores = [];
		foreach (DocTypes::KEYWORDS + $custom as $type => $words) {
			$s = 0.0;
			foreach ($words as $kw => $w) {
				$re = '/(?<![\p{L}\p{N}])' . preg_quote($kw, '/') . '/u';
				$n = preg_match_all($re, $lower);
				if ($n > 0) {
					$s += $w * min(3, $n);
					if (preg_match($re, $head) === 1) {
						$s += $w;
					}
				}
				if ($fname !== '' && preg_match($re, $fname) === 1) {
					$s += $w * 1.5;
				}
			}
			$scores[$type] = $s;
		}
		// a bank statement mentions "überweisung" and "saldo" a lot, an invoice with an IBAN should not become one: needs its title
		if ($scores['bank'] > 0 && preg_match('/kontoauszug|estratto conto|statement/u', $lower) !== 1) {
			$scores['bank'] *= 0.4;
		}
		// payslips contain "steuer" words, insurance letters mention "vertrag": the specific title wins
		return $scores;
	}

	/**
	 * Normalised distribution over types (sums to 1) with a small prior on "other".
	 * @return array<string,float>
	 */
	public static function distribution(array $scores): array {
		$scores['other'] = max($scores['other'] ?? 0.0, 1.5);
		$sum = array_sum($scores);
		$out = [];
		foreach (array_unique(array_merge(DocTypes::ALL, array_keys($scores))) as $t) {
			$out[$t] = ($scores[$t] ?? 0.0) / $sum;
		}
		return $out;
	}

	/** @return array{type:string,confidence:float,scores:array<string,float>} */
	public static function detect(string $text, string $filename = ''): array {
		$scores = self::scores($text, $filename);
		return self::pick(self::distribution($scores), $scores);
	}

	/** best type of a distribution and a calibrated confidence 0..1 (margin to the runner-up and absolute evidence) */
	public static function pick(array $dist, array $raw = []): array {
		arsort($dist);
		$types = array_keys($dist);
		$best = $types[0];
		$p1 = $dist[$best];
		$p2 = $dist[$types[1]] ?? 0.0;
		$evidence = $raw === [] ? 1.0 : min(1.0, ($raw[$best] ?? 0.0) / 10.0);
		if ($best === 'other') {
			$conf = 0.25;
		} else {
			$conf = 0.35 * $p1 + 0.35 * max(0.0, $p1 - $p2) / max($p1, 1e-9) + 0.3 * $evidence;
		}
		return ['type' => $best, 'confidence' => round(min(0.99, $conf), 3), 'scores' => $dist];
	}
}
