<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Household cash flow from the paperwork alone: what went out (bills, receipts, premiums, tax) and came in (payslips)
 * per month, the fixed share (recurring bills from the subscriptions radar), and a forecast of the next weeks:
 * open bills with their due date, the next bills each subscription will send, expected salary, and the
 * cancellation deadlines in between. Plus the money that could be saved (price increases, contracts that can be
 * cancelled soon). Amounts in cents, the main currency only.
 */
final class Cashflow {
	public const OUT_TYPES = ['invoice', 'receipt', 'insurance', 'medical', 'tax'];

	/**
	 * @param list<array> $records Insights::records() shape
	 * @param array $subs Recurrence::analyze() result
	 * @param array{days?:int,months?:int,ended?:array<string,string>} $opts ended: subscription id => end date of a sent cancellation
	 */
	public static function build(array $records, array $subs, string $today, array $opts = []): array {
		$days = max(14, min(366, (int)($opts['days'] ?? 90)));
		$end = Dates::addDays($today, $days);
		$cur = Stats::mainCurrency($records);
		$ms = Stats::months($today, (int)($opts['months'] ?? 12));
		$midx = array_flip($ms);
		$ended = $opts['ended'] ?? [];

		$recurringKeys = [];
		foreach ($subs['items'] ?? [] as $it) {
			if (in_array($it['status'], ['active', 'due', 'missing'], true)) {
				$recurringKeys[Text::nameKey((string)$it['correspondent'])] = true;
			}
		}

		// ---- history
		$out = array_fill(0, count($ms), 0);
		$fixed = array_fill(0, count($ms), 0);
		$in = array_fill(0, count($ms), 0);
		$bySender = [];
		$byType = [];
		$payslips = [];
		foreach ($records as $r) {
			if (($r['currency'] ?? $cur) !== $cur || ($r['amount'] ?? null) === null || (int)$r['amount'] <= 0 || empty($r['date'])) {
				continue;
			}
			$ym = substr((string)$r['date'], 0, 7);
			$type = DocTypes::baseType($r);
			if ($type === 'payslip' && empty($r['countsAsSpending'])) {
				$payslips[] = $r;
				if (isset($midx[$ym])) {
					$in[$midx[$ym]] += (int)$r['amount'];
				}
				continue;
			}
			if (!($r['countsAsSpending'] ?? in_array($type, self::OUT_TYPES, true)) || !isset($midx[$ym])) {
				continue;
			}
			$a = (int)$r['amount'];
			$i = $midx[$ym];
			$out[$i] += $a;
			$k = Text::nameKey((string)($r['correspondent'] ?? ''));
			if ($k !== '' && isset($recurringKeys[$k])) {
				$fixed[$i] += $a;
			}
			$name = trim((string)($r['correspondent'] ?? '')) ?: '?';
			$bySender[$name] = ($bySender[$name] ?? 0) + $a;
			$displayType = (string)($r['type'] ?? $type);
			$byType[$displayType] = ($byType[$displayType] ?? 0) + $a;
		}
		arsort($bySender);
		arsort($byType);

		// ---- forecast events
		$events = [];
		$openBy = [];
		foreach ($records as $r) {
			if (!empty($r['paid']) || empty($r['due']) || ($r['dueKind'] ?? 'payment') !== 'payment' || (int)($r['amount'] ?? 0) <= 0 || ($r['currency'] ?? $cur) !== $cur) {
				continue;
			}
			if (!in_array(DocTypes::baseType($r), array_merge(self::OUT_TYPES, ['other', 'letter']), true)) {
				continue;
			}
			$due = (string)$r['due'];
			if ($due < Dates::addDays($today, -60) || $due > $end) {
				continue;
			}
			$ev = ['kind' => $due < $today ? 'overdue' : 'bill', 'date' => $due, 'amount' => (int)$r['amount'], 'correspondent' => (string)($r['correspondent'] ?? ''),
				'docId' => $r['id'] ?? null, 'type' => $r['type'] ?? 'invoice', 'certain' => true];
			$events[] = $ev;
			$openBy[Text::nameKey((string)($r['correspondent'] ?? ''))][] = $due;
		}
		foreach ($subs['items'] ?? [] as $it) {
			if (!in_array($it['status'], ['active', 'due'], true) || empty($it['period']) || empty($it['next']) || $it['currency'] !== $cur || DocTypes::baseType($it) === 'contract') {
				continue;
			}
			$k = Text::nameKey((string)$it['correspondent']);
			$stop = $ended[$it['id']] ?? null;
			$d = (string)$it['next'];
			$guard = 0;
			while ($d < $today && $guard++ < 60) {
				$d = Recurrence::addPeriod($d, (string)$it['period']);
			}
			while ($d <= $end && $guard++ < 400) {
				if ($stop !== null && $d > $stop) {
					break;
				}
				$covered = false;
				foreach ($openBy[$k] ?? [] as $od) {
					if (abs(Dates::diffDays($od, $d)) <= max(5, (int)round(((float)$it['periodDays']) / 2))) {
						$covered = true;
						break;
					}
				}
				if (!$covered) {
					$events[] = ['kind' => 'expected', 'date' => $d, 'amount' => (int)$it['amount'], 'correspondent' => (string)$it['correspondent'], 'itemId' => $it['id'],
						'period' => $it['period'], 'variable' => (bool)$it['variable'], 'type' => $it['type'], 'certain' => false, 'confidence' => $it['confidence']];
				}
				$d = Recurrence::addPeriod($d, (string)$it['period']);
			}
			$c = $it['contract'] ?? null;
			if ($c !== null && !empty($c['cancelBy']) && $c['cancelBy'] >= $today && $c['cancelBy'] <= $end && $stop === null) {
				$events[] = ['kind' => 'cancel_by', 'date' => $c['cancelBy'], 'amount' => 0, 'correspondent' => (string)$it['correspondent'], 'itemId' => $it['id'], 'yearly' => (int)$it['yearly'], 'certain' => true];
			}
		}
		// salary: monthly from the last payslip of each employer seen in the last two months
		$employers = [];
		foreach ($payslips as $p) {
			$k = Text::nameKey((string)($p['correspondent'] ?? '')) ?: '?';
			if (!isset($employers[$k]) || strcmp((string)$p['date'], (string)$employers[$k]['date']) > 0) {
				$employers[$k] = $p;
			}
		}
		foreach ($employers as $p) {
			if (Dates::diffDays((string)$p['date'], $today) > 62) {
				continue;
			}
			$d = Dates::addMonths((string)$p['date'], 1);
			$guard = 0;
			while ($d < $today && $guard++ < 6) {
				$d = Dates::addMonths($d, 1);
			}
			while ($d <= $end && $guard++ < 30) {
				$events[] = ['kind' => 'income', 'date' => $d, 'amount' => (int)$p['amount'], 'correspondent' => (string)($p['correspondent'] ?? ''), 'docId' => $p['id'] ?? null, 'certain' => false];
				$d = Dates::addMonths($d, 1);
			}
		}
		usort($events, fn ($a, $b) => strcmp($a['date'], $b['date']) ?: $b['amount'] <=> $a['amount']);

		// ---- weeks and running balance (relative: 0 today)
		$weeks = [];
		$n = (int)ceil(($days + 1) / 7);
		for ($w = 0; $w < $n; $w++) {
			$weeks[] = ['start' => Dates::addDays($today, 7 * $w), 'out' => 0, 'in' => 0, 'count' => 0, 'net' => 0];
		}
		$sum = fn (array $kinds, int $within) => array_sum(array_map(fn ($e) => $e['amount'], array_filter($events,
			fn ($e) => in_array($e['kind'], $kinds, true) && Dates::diffDays($today, $e['date']) <= $within && ($e['kind'] === 'overdue' || $e['date'] >= $today))));
		$overdue = 0;
		foreach ($events as $e) {
			if ($e['kind'] === 'overdue') {
				$overdue += $e['amount'];
				$w = 0;
			} else {
				$w = intdiv(Dates::diffDays($today, $e['date']), 7);
			}
			if (!isset($weeks[$w]) || $e['kind'] === 'cancel_by') {
				continue;
			}
			if ($e['kind'] === 'income') {
				$weeks[$w]['in'] += $e['amount'];
			} else {
				$weeks[$w]['out'] += $e['amount'];
			}
			$weeks[$w]['count']++;
		}
		$run = 0;
		foreach ($weeks as &$wk) {
			$run += $wk['in'] - $wk['out'];
			$wk['net'] = $run;
		}
		unset($wk);

		// ---- averages: the complete months before this one that have any document
		$full = array_slice(array_keys($ms), 0, -1);
		$withData = array_values(array_filter($full, fn ($i) => $out[$i] > 0 || $in[$i] > 0));
		$recent = array_slice($withData, -6);
		$avgOut = $recent === [] ? 0 : (int)round(array_sum(array_map(fn ($i) => $out[$i], $recent)) / count($recent));
		$avgIn = $recent === [] ? 0 : (int)round(array_sum(array_map(fn ($i) => $in[$i], $recent)) / count($recent));
		$fixedMonthly = (int)($subs['totals']['monthly'] ?? 0);

		// ---- savings: price increases and contracts that can still be cancelled
		$savings = [];
		foreach ($subs['items'] ?? [] as $it) {
			if ($it['currency'] !== $cur || isset($ended[$it['id']])) {
				continue;
			}
			if ($it['priceUp'] && $it['lastChange'] !== null) {
				$savings[] = ['kind' => 'price_up', 'itemId' => $it['id'], 'correspondent' => $it['correspondent'], 'pct' => $it['lastChange']['pct'],
					'yearly' => (int)$it['lastChange']['delta'] * (int)$it['perYear'], 'total' => (int)$it['yearly'], 'date' => $it['lastChange']['date']];
			}
			$c = $it['contract'] ?? null;
			if ($c !== null && !empty($c['cancelBy']) && $c['cancelBy'] >= $today && Dates::diffDays($today, $c['cancelBy']) <= 90 && (int)$it['yearly'] > 0) {
				$savings[] = ['kind' => 'cancel', 'itemId' => $it['id'], 'correspondent' => $it['correspondent'], 'date' => $c['cancelBy'], 'yearly' => (int)$it['yearly'], 'total' => (int)$it['yearly']];
			}
		}
		usort($savings, fn ($a, $b) => $b['yearly'] <=> $a['yearly']);

		$upcoming = array_values(array_filter($events, fn ($e) => $e['kind'] !== 'income' && $e['kind'] !== 'cancel_by' && $e['date'] >= $today));
		usort($upcoming, fn ($a, $b) => $b['amount'] <=> $a['amount']);
		$thisMonth = $ms[count($ms) - 1];
		$lastMonthIdx = count($ms) - 2;
		return [
			'today' => $today, 'until' => $end, 'days' => $days, 'currency' => $cur,
			'history' => ['months' => $ms, 'out' => $out, 'in' => $in, 'fixed' => $fixed, 'variable' => array_map(fn ($o, $f) => $o - $f, $out, $fixed)],
			'events' => $events, 'weeks' => $weeks,
			'totals' => [
				'out30' => $sum(['bill', 'expected', 'overdue'], 30), 'out90' => $sum(['bill', 'expected', 'overdue'], $days), 'in30' => $sum(['income'], 30), 'in90' => $sum(['income'], $days),
				'overdue' => $overdue, 'avgOut' => $avgOut, 'avgIn' => $avgIn, 'fixedMonthly' => $fixedMonthly,
				'fixedShare' => $avgOut > 0 ? round(min(1.0, $fixedMonthly / $avgOut), 3) : null,
				'thisMonth' => $out[count($ms) - 1], 'lastMonth' => $lastMonthIdx >= 0 ? $out[$lastMonthIdx] : 0, 'month' => $thisMonth,
				'savings' => array_sum(array_column($savings, 'yearly')),
			],
			'biggest' => $upcoming[0] ?? null,
			'topSenders' => array_map(fn ($k, $v) => ['name' => (string)$k, 'total' => $v], array_slice(array_keys($bySender), 0, 6), array_slice(array_values($bySender), 0, 6)),
			'byType' => array_map(fn ($k, $v) => ['type' => (string)$k, 'total' => $v], array_keys($byType), array_values($byType)),
			'savings' => $savings,
		];
	}
}
