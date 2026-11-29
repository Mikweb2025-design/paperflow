<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Money amounts in EU and US writing (1.234,56 € / € 1.234,56 / EUR 1,234.56 / 1'234.50 CHF / 12,- €).
 * Values are integer cents. The total is the amount next to a total label, else the largest amount with a currency.
 */
final class Amounts {
	private const CUR = ['€' => 'EUR', 'eur' => 'EUR', 'euro' => 'EUR', 'chf' => 'CHF', 'fr.' => 'CHF', '$' => 'USD', 'usd' => 'USD', '£' => 'GBP', 'gbp' => 'GBP'];

	public const TOTAL_LABELS = ['gesamtbetrag', 'rechnungsbetrag', 'endbetrag', 'zu zahlen', 'zahlbetrag', 'gesamtsumme', 'summe', 'bruttobetrag', 'gesamt', 'betrag',
		'totale documento', 'totale fattura', 'importo totale', 'totale da pagare', 'netto a pagare', 'importo', 'totale', 'netto in busta', 'auszahlungsbetrag',
		'amount due', 'total due', 'balance due', 'grand total', 'total amount', 'net pay', 'total', 'premium', 'jahresbeitrag', 'premio annuo', 'nachzahlung', 'erstattung'];

	/** "1.234,56" / "1,234.56" / "1234" / "12,-" -> cents, null when not a number */
	public static function parseNumber(string $s): ?int {
		$s = trim(str_replace([' ', "'", '’'], ['', '', ''], $s));
		$s = (string)preg_replace('/[,.]-+$/', '', $s);
		if ($s === '' || preg_match('/^-?\d[\d.,]*$/', $s) !== 1) {
			return null;
		}
		$neg = str_starts_with($s, '-');
		$s = ltrim($s, '-');
		$lastComma = strrpos($s, ',');
		$lastDot = strrpos($s, '.');
		$dec = null;
		if ($lastComma !== false && $lastDot !== false) {
			$dec = $lastComma > $lastDot ? ',' : '.';
		} elseif ($lastComma !== false) {
			$dec = strlen($s) - $lastComma - 1 === 3 && substr_count($s, ',') >= 1 && strlen($s) > 4 && preg_match('/^\d{1,3}(,\d{3})+$/', $s) === 1 ? null : ',';
		} elseif ($lastDot !== false) {
			$dec = preg_match('/^\d{1,3}(\.\d{3})+$/', $s) === 1 ? null : '.';
		}
		if ($dec === null) {
			$int = str_replace([',', '.'], '', $s);
			$frac = '00';
		} else {
			$p = strrpos($s, $dec);
			$int = str_replace([',', '.'], '', substr($s, 0, $p));
			$frac = substr($s, $p + 1);
			if (strlen($frac) > 2 || preg_match('/^\d*$/', $frac) !== 1) {
				return null;
			}
			$frac = str_pad($frac, 2, '0');
		}
		if ($int === '' || strlen($int) > 12) {
			$int = $int === '' ? '0' : $int;
			if (strlen($int) > 12) {
				return null;
			}
		}
		$v = (int)$int * 100 + (int)$frac;
		return $neg ? -$v : $v;
	}

	/** @return list<array{cents:int,currency:?string,raw:string,pos:int}> */
	public static function find(string $text): array {
		$t = Text::lower($text);
		$num = '(-?\d{1,3}(?:[.\' ]\d{3})+(?:,\d{1,2}|,-)?|-?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|-?\d+(?:[.,]\d{1,2}|,-)?)';
		$cur = '(€|eur|euro|chf|usd|\$|£|gbp)';
		$out = [];
		$res = [
			'/' . $cur . '\s?' . $num . '(?![\d])/u' => [2, 1],
			'/(?<![\d.,])' . $num . '\s?' . $cur . '(?![a-z])/u' => [1, 2],
		];
		foreach ($res as $re => [$ni, $ci]) {
			if (preg_match_all($re, $t, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
				foreach ($mm as $m) {
					$c = self::parseNumber($m[$ni][0]);
					if ($c === null) {
						continue;
					}
					$pos = $m[0][1];
					foreach ($out as $o) {
						if (abs($o['pos'] - $pos) < 3) {
							continue 2;
						}
					}
					$out[] = ['cents' => $c, 'currency' => self::CUR[$m[$ci][0]] ?? null, 'raw' => substr($text, $pos, strlen($m[0][0])), 'pos' => $pos];
				}
			}
		}
		usort($out, fn ($a, $b) => $a['pos'] <=> $b['pos']);
		return $out;
	}

	/** amounts without currency right after a total label ("Summe 1.234,56") @return list<array{cents:int,currency:?string,raw:string,pos:int,label:string}> */
	public static function labelled(string $text): array {
		$t = Text::lower($text);
		$out = [];
		foreach (self::TOTAL_LABELS as $rank => $lab) {
			$re = '/(?<![\p{L}])' . preg_quote($lab, '/') . '(?![\p{L}])[^\n\d€$£\-]{0,40}((?:€|eur|chf|usd|\$|£)\s?)?(-?\d[\d.,\' ]*\d|\d)(?!\d)(,-)?\s?(€|eur|euro|chf|usd|\$|£)?(?!\s?(?:mg|ml|kg|g\b|l\b|%|km|kwh|m3|m²|mm|cm|stk|pcs|pz|giorni|tage|days|monate|mesi|months))/u';
			if (preg_match_all($re, $t, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
				foreach ($mm as $m) {
					$c = self::parseNumber(trim($m[2][0]) . (($m[3][0] ?? '') !== '' ? ',-' : ''));
					if ($c === null) {
						continue;
					}
					$curRaw = trim(($m[1][0] ?? '') !== '' ? $m[1][0] : ($m[4][0] ?? ''));
					$out[] = ['cents' => $c, 'currency' => $curRaw === '' ? null : (self::CUR[$curRaw] ?? null), 'raw' => substr($text, $m[2][1], strlen($m[2][0])), 'pos' => $m[0][1], 'label' => $lab, 'rank' => $rank];
				}
			}
		}
		return $out;
	}

	/** @return array{cents:int,currency:string,raw:string,confidence:float}|null */
	public static function total(string $text, string $defaultCurrency = 'EUR'): ?array {
		$all = self::find($text);
		$cur = null;
		foreach ($all as $a) {
			if ($a['currency'] !== null) {
				$cur = $a['currency'];
				break;
			}
		}
		$lab = array_values(array_filter(self::labelled($text), fn ($a) => $a['cents'] > 0));
		if ($lab !== []) {
			// strongest label first; for the same label the last one (totals come after subtotals)
			usort($lab, fn ($a, $b) => $a['rank'] <=> $b['rank'] ?: $b['pos'] <=> $a['pos']);
			$best = $lab[0];
			// a "Summe" of 12 next to a "Gesamtbetrag" of 1.234 is a sub sum: prefer the larger of the two strongest labels when close in rank
			foreach ($lab as $l) {
				if ($l['rank'] - $best['rank'] <= 2 && $l['cents'] > $best['cents'] && $l['label'] === $best['label']) {
					$best = $l;
				}
			}
			return ['cents' => $best['cents'], 'currency' => $best['currency'] ?? $cur ?? $defaultCurrency, 'raw' => $best['raw'], 'confidence' => $best['rank'] < 14 ? 0.9 : 0.75];
		}
		$withCur = array_values(array_filter($all, fn ($a) => $a['currency'] !== null && $a['cents'] > 0));
		if ($withCur === []) {
			return null;
		}
		usort($withCur, fn ($a, $b) => $b['cents'] <=> $a['cents']);
		return ['cents' => $withCur[0]['cents'], 'currency' => $withCur[0]['currency'] ?? $defaultCurrency, 'raw' => $withCur[0]['raw'], 'confidence' => 0.55];
	}

	/** 123456 -> "1.234,56" (de/it) or "1,234.56" (en) */
	public static function format(int $cents, string $lang = 'en', bool $thousands = true): string {
		$neg = $cents < 0;
		$cents = abs($cents);
		$sep = $lang === 'en' ? ['.', ','] : [',', '.'];
		$s = number_format(intdiv($cents, 100) + ($cents % 100) / 100, 2, $sep[0], $thousands ? $sep[1] : '');
		return ($neg ? '-' : '') . $s;
	}
}
