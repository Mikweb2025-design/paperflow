<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Missing pieces": paperwork that comes in a fixed rhythm (payslips, bank statements, monthly or yearly letters) and
 * the months in which a piece of the series is not there. Pure functions; nothing is guessed before the first
 * document, and a sender only becomes a series when its own dates show a clear rhythm.
 *
 * A month is counted as "month index" y * 12 + (m - 1).
 */
final class Gaps {
	public const TYPES = ['payslip', 'bank', 'invoice', 'insurance', 'tax'];
	/** months between two pieces => days after the usual day before a piece counts as not arrived */
	public const STEPS = [1 => 10, 3 => 20, 6 => 30, 12 => 45];
	/** more outstanding pieces than this at the end: the series has stopped, nothing is reported after it */
	private const MAX_LATE = [1 => 3, 3 => 1, 6 => 1, 12 => 1];
	private const HISTORY = 72;

	public static function monthIndex(string $date): int {
		return (int)substr($date, 0, 4) * 12 + (int)substr($date, 5, 2) - 1;
	}

	public static function ym(int $mi): string {
		return sprintf('%04d-%02d', intdiv($mi, 12), $mi % 12 + 1);
	}

	/** the month a bank statement or payslip says it is for, or null when the text does not say */
	public static function period(string $base, string $text, string $today): ?string {
		if ($base === 'payslip') {
			return Dates::payPeriod($text, $today)['date'] ?? null;
		}
		if ($base !== 'bank' || $text === '') {
			return null;
		}
		$labels = 'kontoauszug[ \t]+(?:vom|f\x{FC}r|zeitraum)|zeitraum|abrechnungszeitraum|statement[ \t]+period|periodo(?:[ \t]+di[ \t]+riferimento)?|estratto[ \t]+conto[ \t]+(?:dal|al)';
		if (preg_match('/(?:' . $labels . ')[ \t]*[:\-]?[ \t]*/iu', $text, $m, PREG_OFFSET_CAPTURE) !== 1) {
			return null;
		}
		// the end of the range is the month: "01.03.2026 - 31.03.2026"
		$window = mb_strcut(substr($text, $m[0][1] + strlen($m[0][0])), 0, 60);
		$dates = array_slice(array_column(Dates::find($window), 'date'), 0, 2);
		$last = $dates === [] ? null : max($dates);
		return $last !== null && $last <= Dates::addDays($today, 31) ? $last : null;
	}

	/** the running number printed on a bank statement ("Kontoauszug Nr. 4/2026"), or null */
	public static function number(string $text): ?array {
		$re = '/(?:kontoauszug|auszug|estratto[ \t]+conto|statement)[ \t]*(?:nr\.?|nummer|no\.?|number|n\.|n\x{B0}|#)[ \t]*(\d{1,3})(?:[ \t]*\/[ \t]*(\d{4}))?(?![\d.])/iu';
		if (preg_match($re, $text, $m) !== 1 || (int)$m[1] < 1) {
			return null;
		}
		return ['nr' => (int)$m[1], 'year' => isset($m[2]) ? (int)$m[2] : null];
	}

	private static function median(array $v): int {
		sort($v);
		return (int)$v[intdiv(count($v) - 1, 2)];
	}

	/** where in the month the dates cluster: [mean day 1..31, how tight they are 0..1] */
	public static function dayCluster(array $dates): array {
		$x = 0.0;
		$y = 0.0;
		foreach ($dates as $d) {
			$a = 2 * M_PI * ((int)substr($d, 8, 2) - 1) / 30.4375;
			$x += cos($a);
			$y += sin($a);
		}
		$n = max(1, count($dates));
		$angle = atan2($y, $x);
		$day = (int)round(($angle < 0 ? $angle + 2 * M_PI : $angle) / (2 * M_PI) * 30.4375) + 1;
		return [max(1, min(31, $day)), sqrt($x * $x + $y * $y) / $n];
	}

	/** months between two pieces (1, 3, 6, 12) when the month indices show one clear rhythm, else null */
	public static function rhythm(array $months, int $docs): ?int {
		$n = count($months);
		if ($n < 3 || $docs > $n * 1.35) {
			return null;
		}
		$deltas = [];
		for ($i = 1; $i < $n; $i++) {
			$deltas[] = $months[$i] - $months[$i - 1];
		}
		$count = [];
		foreach (array_keys(self::STEPS) as $s) {
			$count[$s] = count(array_filter($deltas, static fn ($d) => $d === $s));
		}
		$step = array_keys($count, max($count))[0];
		if ($count[$step] < 2 || $count[$step] < 0.6 * count($deltas) || ($step === 1 && $n < 4)) {
			return null;
		}
		if (count(array_filter($deltas, static fn ($d) => $d % $step === 0)) < 0.85 * count($deltas)) {
			return null;
		}
		$expected = intdiv($months[$n - 1] - $months[0], $step) + 1;
		return $n >= 0.6 * $expected ? $step : null;
	}

	private static function seriesKey(array $d): string {
		$who = Text::nameKey((string)$d['correspondent']) ?: Text::lower((string)$d['correspondent']);
		// two accounts at one bank are two series
		$account = $d['base'] === 'bank' ? (string)($d['iban'] ?? '') : '';
		return substr(sha1($who . '|' . $d['base'] . '|' . $account . (empty($d['spaceId']) ? '' : '|s' . $d['spaceId'])), 0, 12);
	}

	/**
	 * @param list<array{id:int,name:string,correspondent:?string,base:string,type:string,date:?string,amount:?int,currency:?string,iban?:?string,spaceId?:?int,text:string,shared?:bool}> $docs
	 * @param array<string,bool> $skip marks of the user: "<series>" (not watched) or "<series>:<YYYY-MM>" (not needed)
	 * @return list<array> series, the ones with holes first
	 */
	public static function build(array $docs, array $skip, string $today): array {
		$groups = [];
		foreach ($docs as $d) {
			if (empty($d['date']) || $d['date'] > Dates::addDays($today, 31) || trim((string)($d['correspondent'] ?? '')) === '' || !in_array($d['base'], self::TYPES, true)) {
				continue;
			}
			$groups[self::seriesKey($d)][] = $d;
		}
		$out = [];
		foreach ($groups as $key => $list) {
			if (count($list) >= 3) {
				$s = self::series((string)$key, $list, $skip, $today);
				if ($s !== null) {
					$out[] = $s;
				}
			}
		}
		usort($out, static fn ($a, $b) => [$a['muted'], $b['missing'] + $b['late'], $b['count'], $a['sender']] <=> [$b['muted'], $a['missing'] + $a['late'], $a['count'], $b['sender']]);
		return $out;
	}

	private static function series(string $key, array $list, array $skip, string $today): ?array {
		usort($list, static fn ($a, $b) => [$a['date'], $a['id']] <=> [$b['date'], $b['id']]);
		$base = $list[0]['base'];
		$periods = [];
		foreach ($list as $i => $d) {
			$p = self::period($base, (string)$d['text'], $today);
			if ($p !== null) {
				$periods[$i] = $p;
			}
		}
		[$day, $tight] = self::dayCluster(array_column($list, 'date'));
		// letters without a stated period must arrive around the same day of the month, or purchases would look like a series
		if ($periods === [] && !in_array($base, ['payslip', 'bank'], true) && $tight < 0.6) {
			return null;
		}
		// shift so that the usual day sits in the middle of its month: 31 January and 2 March stay two months apart
		$offsets = [];
		foreach ($periods as $i => $p) {
			$offsets[] = self::monthIndex($p) - self::monthIndex($list[$i]['date']);
		}
		$offset = $offsets === [] ? null : self::median($offsets);
		$slots = [];
		foreach ($list as $i => $d) {
			if (isset($periods[$i])) {
				$mi = self::monthIndex($periods[$i]);
			} elseif ($offset !== null) {
				$mi = self::monthIndex($d['date']) + $offset;
			} else {
				$mi = self::monthIndex(Dates::addDays($d['date'], 15 - $day));
			}
			$slots[$mi][] = $d;
		}
		ksort($slots);
		$months = array_keys($slots);
		$step = self::rhythm($months, count($list));
		if ($step === null) {
			return null;
		}
		$first = $months[0];
		// put every piece on the nearest beat of the rhythm
		$beats = [];
		foreach ($slots as $mi => $ds) {
			$b = $first + $step * (int)round(($mi - $first) / $step);
			$beats[$b] = array_merge($beats[$b] ?? [], $ds);
		}
		ksort($beats);
		$last = array_key_last($beats);
		// how long after the start of its month a piece usually arrives
		$lags = [];
		foreach ($beats as $b => $ds) {
			$lags[] = Dates::diffDays(self::ym($b) . '-01', $ds[0]['date']);
		}
		$lag = max(-31, min(75, self::median($lags)));
		$expected = static fn (int $mi): string => Dates::addDays(self::ym($mi) . '-01', $lag);
		$overdue = [];
		for ($mi = $last + $step; Dates::addDays($expected($mi), self::STEPS[$step]) < $today && count($overdue) <= self::MAX_LATE[$step]; $mi += $step) {
			$overdue[] = $mi;
		}
		$ended = count($overdue) > self::MAX_LATE[$step];
		$cells = [];
		$numbers = [];
		if ($base === 'bank') {
			foreach ($beats as $b => $ds) {
				$n = self::number((string)$ds[0]['text']);
				if ($n !== null) {
					$numbers[$b] = ['nr' => $n['nr'], 'year' => $n['year'] ?? intdiv($b, 12)];
				}
			}
		}
		for ($mi = $first; $mi <= $last; $mi += $step) {
			$ds = $beats[$mi] ?? [];
			$cells[] = ['ym' => self::ym($mi), 'state' => $ds === [] ? (isset($skip[$key . ':' . self::ym($mi)]) ? 'skipped' : 'missing') : 'have',
				'docs' => array_map(static fn ($d) => ['id' => (int)$d['id'], 'name' => (string)$d['name'], 'date' => $d['date']], array_slice($ds, 0, 4))];
		}
		if (!$ended) {
			foreach ($overdue as $mi) {
				$cells[] = ['ym' => self::ym($mi), 'state' => isset($skip[$key . ':' . self::ym($mi)]) ? 'skipped' : 'late', 'docs' => [], 'expected' => $expected($mi)];
			}
			$next = $last + $step * (count($overdue) + 1);
			$cells[] = ['ym' => self::ym($next), 'state' => 'next', 'docs' => [], 'expected' => $expected($next)];
		}
		$muted = isset($skip[$key]);
		$prev = null;
		foreach ($cells as $i => $c) {
			if ($c['docs'] !== []) {
				$prev = $c;
				continue;
			}
			if ($c['state'] === 'next') {
				continue;
			}
			$after = null;
			for ($j = $i + 1; $j < count($cells); $j++) {
				if ($cells[$j]['docs'] !== []) {
					$after = $cells[$j];
					break;
				}
			}
			$cells[$i]['before'] = $prev === null ? null : $prev['docs'][count($prev['docs']) - 1];
			$cells[$i]['after'] = $after === null ? null : $after['docs'][0];
			// the running numbers around the hole, when they prove that statements are missing
			if ($prev !== null && $after !== null) {
				$a = $numbers[self::monthIndex($prev['ym'] . '-01')] ?? null;
				$b = $numbers[self::monthIndex($after['ym'] . '-01')] ?? null;
				if ($a !== null && $b !== null && $a['year'] === $b['year'] && $b['nr'] - $a['nr'] > 1 && $b['nr'] - $a['nr'] <= 13) {
					$cells[$i]['numbers'] = ['from' => $a['nr'] + 1, 'to' => $b['nr'] - 1, 'year' => $a['year']];
				}
			}
		}
		$cells = array_slice($cells, -self::HISTORY);
		$amounts = [];
		foreach (array_slice($list, -6) as $d) {
			if (($d['amount'] ?? null) !== null && (int)$d['amount'] > 0) {
				$amounts[] = (int)$d['amount'];
			}
		}
		// named only when the recent amounts agree; a metered bill has no usual amount
		$usual = count($amounts) >= 3 && max($amounts) - min($amounts) <= 0.03 * max($amounts) ? self::median($amounts) : null;
		$latest = $list[count($list) - 1];
		$state = static fn (string $s): int => count(array_filter($cells, static fn ($c) => $c['state'] === $s));
		return ['id' => $key, 'sender' => (string)$latest['correspondent'], 'type' => (string)$latest['type'], 'base' => $base, 'step' => $step, 'muted' => $muted,
			'ended' => $ended, 'count' => count($list), 'first' => self::ym($first), 'last' => self::ym($last),
			'missing' => $muted ? 0 : $state('missing'), 'late' => $muted ? 0 : $state('late'), 'amount' => $usual, 'currency' => (string)($latest['currency'] ?? 'EUR'),
			'shared' => !empty($latest['shared']), 'cells' => $cells];
	}
}
