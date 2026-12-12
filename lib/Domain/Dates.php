<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Finds dates in DE/IT/EN writing: 31.12.2026, 31/12/2026, 31-12-26, 2026-12-31, 31. Dezember 2026, 31 dicembre 2026,
 * December 31, 2026, 31 Dec 2026, Dez. 2026 (month only: day 1). Ambiguous d/m vs m/d: European order unless the
 * first number is > 12 is impossible as a month in the other order.
 */
final class Dates {
	public const MONTHS = [
		'januar' => 1, 'jänner' => 1, 'jan' => 1, 'january' => 1, 'gennaio' => 1, 'gen' => 1,
		'februar' => 2, 'feb' => 2, 'february' => 2, 'febbraio' => 2,
		'märz' => 3, 'maerz' => 3, 'mär' => 3, 'march' => 3, 'mar' => 3, 'marzo' => 3,
		'april' => 4, 'apr' => 4, 'aprile' => 4,
		'mai' => 5, 'may' => 5, 'maggio' => 5, 'mag' => 5,
		'juni' => 6, 'jun' => 6, 'june' => 6, 'giugno' => 6, 'giu' => 6,
		'juli' => 7, 'jul' => 7, 'july' => 7, 'luglio' => 7, 'lug' => 7,
		'august' => 8, 'aug' => 8, 'agosto' => 8, 'ago' => 8,
		'september' => 9, 'sep' => 9, 'sept' => 9, 'settembre' => 9, 'set' => 9,
		'oktober' => 10, 'okt' => 10, 'october' => 10, 'oct' => 10, 'ottobre' => 10, 'ott' => 10,
		'november' => 11, 'nov' => 11, 'novembre' => 11,
		'dezember' => 12, 'dez' => 12, 'december' => 12, 'dec' => 12, 'dicembre' => 12, 'dic' => 12,
	];

	private static function monthRe(): string {
		$names = array_keys(self::MONTHS);
		usort($names, fn ($a, $b) => strlen($b) <=> strlen($a));
		return implode('|', array_map(fn ($n) => preg_quote($n, '/'), $names));
	}

	public static function make(int $y, int $m, int $d): ?string {
		if ($y < 100) {
			$y += $y >= 70 ? 1900 : 2000;
		}
		if ($y < 1950 || $y > 2100 || !checkdate($m, $d, $y)) {
			return null;
		}
		return sprintf('%04d-%02d-%02d', $y, $m, $d);
	}

	/**
	 * every date in the text in reading order
	 * @return list<array{date:string,raw:string,pos:int}>
	 */
	public static function find(string $text): array {
		$t = Text::lower($text);
		$found = [];
		$mr = self::monthRe();
		$patterns = [
			// 2026-12-31
			['/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/u', fn ($m) => self::make((int)$m[1], (int)$m[2], (int)$m[3])],
			// 31.12.2026 31/12/2026 31-12-2026 31.12.26
			['/(?<![\d.\/])(\d{1,2})\s?([.\/\-])\s?(\d{1,2})\2\s?(\d{4}|\d{2})(?![\d])/u', function ($m) {
				$a = (int)$m[1];
				$b = (int)$m[3];
				$y = (int)$m[4];
				if ($m[2] === '/' && $b > 12 && $a <= 12) {
					return self::make($y, $a, $b); // US 12/31/2026
				}
				return self::make($y, $b, $a);
			}],
			// 31. Dezember 2026, 31 dicembre 2026, 31 Dec. 2026, 1st March 2026
			['/(?<!\d)(\d{1,2})(?:\.|st|nd|rd|th)?\s*(?:de\s+)?(' . $mr . ')\.?,?\s+(\d{4})(?!\d)/u', fn ($m) => self::make((int)$m[3], self::MONTHS[$m[2]], (int)$m[1])],
			// December 31, 2026
			['/(?<![\p{L}])(' . $mr . ')\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/u', fn ($m) => self::make((int)$m[3], self::MONTHS[$m[1]], (int)$m[2])],
		];
		foreach ($patterns as [$re, $fn]) {
			if (preg_match_all($re, $t, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
				foreach ($mm as $m) {
					$vals = array_map(fn ($x) => $x[0], $m);
					$d = $fn($vals);
					if ($d === null) {
						continue;
					}
					$pos = $m[0][1];
					foreach ($found as $f) {
						if ($pos >= $f['pos'] && $pos < $f['pos'] + strlen($f['raw'])) {
							continue 2;
						}
					}
					$found[] = ['date' => $d, 'raw' => substr($text, $pos, strlen($m[0][0])), 'pos' => $pos];
				}
			}
		}
		usort($found, fn ($a, $b) => $a['pos'] <=> $b['pos']);
		return $found;
	}

	/** dates on the same line after one of the labels (or on the next line) @return list<string> */
	public static function afterLabel(string $text, array $labels, int $window = 60): array {
		$t = Text::lower($text);
		$out = [];
		foreach ($labels as $lab) {
			$off = 0;
			while (($p = mb_strpos($t, $lab, $off)) !== false) {
				$byte = strlen(mb_substr($t, 0, $p));
				$seg = substr($text, $byte, strlen($lab) + $window);
				foreach (self::find(substr($seg, strlen($lab))) as $d) {
					$out[] = $d['date'];
					break;
				}
				$off = $p + 1;
			}
		}
		return array_values(array_unique($out));
	}

	public const DOC_LABELS = ['rechnungsdatum', 'belegdatum', 'datum', 'ausstellungsdatum', 'data fattura', 'data documento', 'data emissione', 'data:', 'data ', 'invoice date', 'date of issue', 'date:', 'dated', 'issued', 'vom'];
	public const NOT_DOC = ['geburt', 'nascita', 'birth', 'fällig', 'zahlbar', 'scadenza', 'entro', 'due', 'payable', 'bis zum', 'gültig bis', 'valid until', 'kündig', 'disdett', 'leistungszeitraum', 'periodo', 'period', 'lieferdatum'];

	/** the document date: a labelled date first, else the first plausible date in the head of the document not labelled as something else */
	public static function documentDate(string $text, ?string $today = null): ?string {
		$today ??= gmdate('Y-m-d');
		$limit = date('Y-m-d', strtotime($today . ' +30 days'));
		foreach (self::afterLabel($text, self::DOC_LABELS, 40) as $d) {
			if ($d <= $limit) {
				return $d;
			}
		}
		$t = Text::lower($text);
		foreach (self::find($text) as $f) {
			if ($f['date'] > $limit) {
				continue;
			}
			$before = substr($t, max(0, $f['pos'] - 40), min(40, $f['pos']));
			$lineStart = strrpos($before, "\n");
			$ctx = $lineStart === false ? $before : substr($before, $lineStart);
			foreach (self::NOT_DOC as $bad) {
				if (str_contains($ctx, $bad)) {
					continue 2;
				}
			}
			return $f['date'];
		}
		return null;
	}

	/**
	 * The pay period of a payslip as a date: the last day of the month it is for.
	 *
	 * A payslip is for a month ("Im November 2026", "Abrechnungsmonat: 11/2026", "Mese di competenza: Novembre 2026",
	 * "Pay period: November 2026"). The "Datum:" in its header is the day the PDF was printed or exported from the payroll
	 * portal, which is the day it is uploaded, so that is not the document date.
	 *
	 * @return array{date:string,raw:string}|null
	 */
	public static function payPeriod(string $text, ?string $today = null): ?array {
		$today ??= gmdate('Y-m-d');
		$mr = self::monthRe();
		$my = '(?:(?<mn>' . $mr . ')\.?[ \t]*,?[ \t]*(?<y1>\d{4})|(?<m2>\d{1,2})[ \t]*[.\/][ \t]*(?<y2>\d{4}))';
		$labels = 'abrechnungs(?:monat|zeitraum)|lohn(?:abrechnung)?monat|(?:gehalts|entgelt|lohn)abrechnung[ \t]+(?:f\x{FC}r|fuer|vom|zum)|abrechnung[ \t]+(?:f\x{FC}r|fuer)'
			. '|mese[ \t]+(?:di[ \t]+)?(?:retribuzione|competenza|paga)|periodo[ \t]+di[ \t]+(?:retribuzione|paga|competenza)'
			. '|(?:cedolino|busta[ \t]+paga|retribuzione)[ \t]+(?:relativ[oa][ \t]+al[ \t]+mese[ \t]+di|del[ \t]+mese[ \t]+di|di|del)'
			. '|pay[ \t]*period|(?:payslip|pay[ \t]+slip|salary[ \t]+slip|salary)[ \t]+(?:for|of)';
		$patterns = [
			// "Im November 2026" on a line of its own (German payroll systems)
			'/(?:^|\n)[ \t]*im[ \t]+(?<mn>' . $mr . ')[ \t]+(?<y1>\d{4})[ \t]*(?=\r?\n|$)/iu',
			'/(?:' . $labels . ')[ \t]*[:\-\x{2013}]?[ \t]*(?:monat[ \t]*)?' . $my . '/iu',
		];
		$best = null;
		foreach ($patterns as $re) {
			if (preg_match_all($re, $text, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) < 1) {
				continue;
			}
			foreach ($mm as $m) {
				if (($m['mn'][0] ?? '') !== '') {
					$month = self::MONTHS[mb_strtolower($m['mn'][0])] ?? 0;
					$year = (int)$m['y1'][0];
				} else {
					$month = (int)($m['m2'][0] ?? 0);
					$year = (int)($m['y2'][0] ?? 0);
				}
				if ($month < 1 || $month > 12 || $year < 2000 || $year > 2100) {
					continue;
				}
				$first = sprintf('%04d-%02d-01', $year, $month);
				if ($first > $today) {
					continue; // a month that has not begun is no pay period
				}
				$pos = $m[0][1];
				if ($best === null || $pos < $best['pos']) {
					$best = ['pos' => $pos, 'date' => gmdate('Y-m-t', strtotime($first . ' 12:00:00 UTC')), 'raw' => trim($m[0][0])];
				}
			}
		}
		return $best === null ? null : ['date' => $best['date'], 'raw' => $best['raw']];
	}

	public static function addDays(string $date, int $days): string {
		return gmdate('Y-m-d', strtotime($date . ' 12:00:00 UTC') + $days * 86400);
	}

	public static function addMonths(string $date, int $months): string {
		$dt = new \DateTimeImmutable($date . ' 12:00:00', new \DateTimeZone('UTC'));
		$d = (int)$dt->format('d');
		$first = $dt->modify('first day of this month')->modify(($months >= 0 ? '+' : '') . $months . ' months');
		$last = (int)$first->format('t');
		return $first->format('Y-m-') . sprintf('%02d', min($d, $last));
	}

	public static function diffDays(string $from, string $to): int {
		return (int)round((strtotime($to . ' 12:00:00 UTC') - strtotime($from . ' 12:00:00 UTC')) / 86400);
	}
}
