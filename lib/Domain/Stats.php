<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Aggregates for the overview: spending per month by correspondent, documents per type, deadlines, top correspondents. */
final class Stats {
	public const TOP = 5;

	/** @return list<string> YYYY-MM, oldest first */
	public static function months(string $today, int $n = 12): array {
		$out = [];
		$first = substr($today, 0, 7) . '-01';
		for ($i = $n - 1; $i >= 0; $i--) {
			$out[] = substr(Dates::addMonths($first, -$i), 0, 7);
		}
		return $out;
	}

	public static function mainCurrency(array $docs): string {
		$c = [];
		foreach ($docs as $d) {
			if (!empty($d['currency']) && ($d['amount'] ?? null) !== null) {
				$c[$d['currency']] = ($c[$d['currency']] ?? 0) + 1;
			}
		}
		arsort($c);
		return (string)(array_key_first($c) ?? 'EUR');
	}

	/** @param list<string> $spending the types that count as money paid (DocTypes::SPENDING plus the user's own types marked as spending) */
	public static function overview(array $docs, string $today, int $months = 12, array $spending = DocTypes::SPENDING): array {
		$ms = self::months($today, $months);
		$idx = array_flip($ms);
		$cur = self::mainCurrency($docs);
		$byCorr = [];
		$byType = [];
		$top = [];
		$timeline = [];
		$totals = ['docs' => 0, 'filed' => 0, 'review' => 0, 'inbox' => 0, 'error' => 0, 'spentYear' => 0, 'dueSoon' => 0, 'overdue' => 0];
		$year = substr($today, 0, 4);
		$deadlines = [];
		foreach ($docs as $d) {
			$totals['docs']++;
			$st = (string)($d['status'] ?? 'filed');
			if (isset($totals[$st])) {
				$totals[$st]++;
			}
			$type = (string)($d['type'] ?? 'other');
			$byType[$type] ??= ['type' => $type, 'count' => 0, 'amount' => 0];
			$byType[$type]['count']++;
			$date = (string)($d['date'] ?? '');
			$corr = trim((string)($d['correspondent'] ?? '')) ?: '?';
			$amt = ($d['amount'] ?? null) !== null && ($d['currency'] ?? $cur) === $cur ? (int)$d['amount'] : null;
			if ($amt !== null && $amt > 0) {
				$byType[$type]['amount'] += $amt;
			}
			if ($date !== '') {
				$ym = substr($date, 0, 7);
				$timeline[$ym] = ($timeline[$ym] ?? 0) + 1;
			}
			$top[$corr] ??= ['name' => $corr, 'count' => 0, 'amount' => 0, 'last' => '', 'types' => []];
			$top[$corr]['count']++;
			$top[$corr]['types'][$type] = ($top[$corr]['types'][$type] ?? 0) + 1;
			if ($date > $top[$corr]['last']) {
				$top[$corr]['last'] = $date;
			}
			if ($amt !== null && $amt > 0 && in_array($type, $spending, true)) {
				$top[$corr]['amount'] += $amt;
				if ($date !== '' && isset($idx[substr($date, 0, 7)])) {
					$byCorr[$corr] ??= array_fill(0, count($ms), 0);
					$byCorr[$corr][$idx[substr($date, 0, 7)]] += $amt;
				}
				if (str_starts_with($date, $year)) {
					$totals['spentYear'] += $amt;
				}
			}
			if (!empty($d['due']) && ($d['paid'] ?? false) !== true) {
				$u = Deadlines::urgency((string)$d['due'], $today);
				$age = Dates::diffDays((string)$d['due'], $today);
				if ($u !== 'overdue' || $age <= 60) {
					$deadlines[] = ['id' => $d['id'] ?? null, 'date' => $d['due'], 'kind' => $d['dueKind'] ?? 'payment', 'correspondent' => $corr, 'type' => $type,
						'amount' => $d['amount'] ?? null, 'currency' => $d['currency'] ?? null, 'urgency' => $u, 'days' => Dates::diffDays($today, (string)$d['due'])];
					if ($u === 'overdue') {
						$totals['overdue']++;
					} elseif ($u !== 'later') {
						$totals['dueSoon']++;
					}
				}
			}
		}
		// stacked series: the biggest spenders of the period, the rest as "other"
		$sums = array_map('array_sum', $byCorr);
		arsort($sums);
		$series = [];
		$other = array_fill(0, count($ms), 0);
		$i = 0;
		foreach ($sums as $name => $sum) {
			if ($i++ < self::TOP) {
				$series[] = ['name' => (string)$name, 'values' => $byCorr[$name], 'total' => $sum];
			} else {
				foreach ($byCorr[$name] as $k => $v) {
					$other[$k] += $v;
				}
			}
		}
		if (array_sum($other) > 0) {
			$series[] = ['name' => '', 'other' => true, 'values' => $other, 'total' => array_sum($other)];
		}
		usort($deadlines, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
		$types = array_values($byType);
		usort($types, fn ($a, $b) => $b['count'] <=> $a['count']);
		$topList = array_values($top);
		usort($topList, fn ($a, $b) => $b['count'] <=> $a['count'] ?: $b['amount'] <=> $a['amount']);
		ksort($timeline);
		return [
			'currency' => $cur, 'months' => $ms, 'spending' => $series, 'types' => $types, 'deadlines' => array_slice($deadlines, 0, 60),
			'top' => array_slice(array_values(array_filter($topList, fn ($t) => $t['name'] !== '?')), 0, 8), 'timeline' => $timeline, 'totals' => $totals,
		];
	}
}
