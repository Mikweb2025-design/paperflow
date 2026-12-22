<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Subscriptions & contracts radar (insights view). Groups documents by correspondent and kind, detects the billing
 * period (weekly .. yearly) from the date gaps, the next expected bill, a bill that did not arrive, the yearly cost,
 * price changes (percentage and the first date of the new price) and the next cancellation deadline from the notice
 * period written in the contract ("Kündigungsfrist 3 Monate zum Vertragsende", "disdetta con preavviso di 30 giorni",
 * "3 months' notice") combined with start, minimum term, end and automatic renewal.
 *
 * Records: {id, type, correspondent, date, amount (cents), currency, tags?, text?, due?, dueKind?,
 * contractStart?, contractEnd?, noticeMonths?, noticeDays?, autoRenew?, renewMonths?}
 */
final class Recurrence {
	/** key => [days, per year, months (0 = not a whole number of months)] */
	public const PERIODS = [
		'weekly' => [7.0, 52, 0], 'monthly' => [30.44, 12, 1], 'bimonthly' => [60.88, 6, 2], 'quarterly' => [91.31, 4, 3],
		'halfyearly' => [182.62, 2, 6], 'yearly' => [365.25, 1, 12],
	];
	public const TOLERANCE = 0.2;
	private const BILL_TYPES = ['invoice', 'receipt', 'insurance', 'other', 'medical', 'tax'];
	private const NUMBERS = ['ein' => 1, 'einen' => 1, 'eine' => 1, 'einem' => 1, 'un' => 1, 'uno' => 1, 'una' => 1, 'one' => 1, 'a' => 1, 'zwei' => 2, 'due' => 2, 'two' => 2,
		'drei' => 3, 'tre' => 3, 'three' => 3, 'vier' => 4, 'quattro' => 4, 'four' => 4, 'sechs' => 6, 'sei' => 6, 'six' => 6, 'zwölf' => 12, 'dodici' => 12, 'twelve' => 12,
		'dreißig' => 30, 'trenta' => 30, 'thirty' => 30, 'vierundzwanzig' => 24, 'ventiquattro' => 24];
	private const START = ['vertragsbeginn', 'laufzeitbeginn', 'vertragsstart', 'beginn der laufzeit', 'versicherungsbeginn', 'decorrenza', 'data inizio', 'inizio contratto', 'data di attivazione',
		'start date', 'commencement date', 'effective date', 'contract start'];
	private const END = ['vertragsende', 'laufzeitende', 'laufzeit bis', 'endet am', 'läuft bis', 'versicherungsablauf', 'fine contratto', 'data fine', 'scadenza contratto', 'termina il', 'scade il',
		'end date', 'expires on', 'expiry date', 'term ends', 'ends on'];

	/** "monatlich 19,99" / "premio annuo" / "per year" in a text -> period key */
	public static function hint(string $text): ?string {
		return self::hints($text)[0] ?? null;
	}

	/** every period named in a text, shortest first (more than one means: the text alone does not say which one an amount belongs to) @return list<string> */
	public static function hints(string $text): array {
		$t = Text::lower($text);
		$map = [
			'weekly' => '/\b(wöchentlich\w*|pro woche|settimanal\w*|a settimana|weekly|per week)\b/u',
			'monthly' => '/\b(monatlich\w*|pro monat|je monat|mensil\w*|al mese|monthly|per month|a month)\b/u',
			'quarterly' => '/\b(vierteljährlich\w*|quartalsweise|pro quartal|trimestral\w*|quarterly|per quarter)\b/u',
			'halfyearly' => '/\b(halbjährlich\w*|semestral\w*|half-yearly|semi-annual\w*)\b/u',
			'yearly' => '/\b(jährlich\w*|jahresbeitrag|jahresprämie|pro jahr|annu[oa]l?\w*|all\'anno|yearly|per year|annual\w*|a year)\b/u',
		];
		$out = [];
		foreach ($map as $p => $re) {
			if (preg_match($re, $t) === 1) {
				$out[] = $p;
			}
		}
		return $out;
	}

	/** median gap in days -> period key, or null */
	public static function period(float $days): ?string {
		foreach (self::PERIODS as $k => [$d]) {
			if (abs($days - $d) <= max(2.0, $d * self::TOLERANCE)) {
				return $k;
			}
		}
		return null;
	}

	public static function addPeriod(string $date, string $period, int $times = 1): string {
		[$days, , $months] = self::PERIODS[$period];
		return $months > 0 ? Dates::addMonths($date, $months * $times) : Dates::addDays($date, (int)round($days) * $times);
	}

	private static function median(array $v): float {
		sort($v);
		$n = count($v);
		return $n === 0 ? 0.0 : ($n % 2 ? (float)$v[intdiv($n, 2)] : ($v[$n / 2 - 1] + $v[$n / 2]) / 2);
	}

	/** "drei Monate" -> "3 monate", "one month" -> "1 month" */
	private static function digits(string $lower): string {
		$re = '/(?<![\p{L}])(' . implode('|', array_map(fn ($w) => preg_quote($w, '/'), array_keys(self::NUMBERS))) . ')(?=[\s-]+(?:\(\d+\)\s*)?(?:monat|mes|month|jahr|ann|year|woche|settiman|week|tag|giorn|day))/u';
		return (string)preg_replace_callback($re, fn ($m) => (string)self::NUMBERS[$m[1]], $lower);
	}

	private static function unit(string $u): string {
		return match (true) {
			str_starts_with($u, 'jahr'), str_starts_with($u, 'ann'), str_starts_with($u, 'year') => 'y',
			str_starts_with($u, 'woche'), str_starts_with($u, 'settiman'), str_starts_with($u, 'week') => 'w',
			str_starts_with($u, 'tag'), str_starts_with($u, 'giorn'), str_starts_with($u, 'day') => 'd',
			default => 'm',
		};
	}

	/**
	 * Notice period, minimum term, start/end and renewal written in a contract.
	 * @return array{start:?string,end:?string,termMonths:?int,notice:?array{n:int,unit:string},autoRenew:bool,renewMonths:?int}
	 */
	public static function contractTerms(string $text): array {
		$clean = Text::clean($text);
		$t = self::digits(Text::lower($clean));
		$u = '(monat|woche|tag|mes|giorn|settiman|month|week|day)';
		$notice = null;
		foreach ([
			'/kündigungsfrist\s*(?:von|beträgt|:)?[^\n\d]{0,25}(\d{1,3})\s*' . $u . '/u',
			'/frist\s+von\s+(\d{1,3})\s*' . $u . '/u',
			'/(\d{1,3})\s*' . $u . '\w*\s+(?:vor|zum)\s+(?:ablauf|ende|vertragsende|laufzeitende)/u',
			'/preavviso\s*(?:di|minimo di|:)?[^\n\d]{0,25}(\d{1,3})\s*' . $u . '/u',
			'/(\d{1,3})\s*' . $u . '\w*\s+(?:di\s+)?preavviso/u',
			'/(\d{1,3})\s*' . $u . '\w*\s+prima\s+della\s+scadenza/u',
			'/notice\s+period\s*(?:of|is|:)?[^\n\d]{0,25}(\d{1,3})\s*' . $u . '/u',
			'/(\d{1,3})[\s-]*' . $u . '(?:\'s|s\'|s)?\s+(?:written\s+|prior\s+|advance\s+)?notice/u',
			'/(\d{1,3})\s*' . $u . 's?\s+before\s+the\s+end/u',
		] as $re) {
			if (preg_match($re, $t, $m) === 1 && (int)$m[1] > 0) {
				$notice = ['n' => (int)$m[1], 'unit' => self::unit($m[2])];
				break;
			}
		}
		$term = null;
		foreach ([
			'/(?:mindestlaufzeit|vertragslaufzeit|mindestvertragslaufzeit|laufzeit)\s*(?:von|beträgt|:)?[^\n\d]{0,15}(\d{1,3})\s*(monat|jahr)/u',
			'/(?:durata(?:\s+minima)?|vincolo)\s*(?:di|del contratto|:)?[^\n\d]{0,15}(\d{1,3})\s*(mes|ann)/u',
			'/(?:minimum\s+term|term|contract\s+period)\s*(?:of|is|:)?[^\n\d]{0,15}(\d{1,3})[\s-]*(month|year)/u',
			'/(\d{1,3})[\s-]*(month|year)s?\s+(?:minimum\s+)?(?:term|contract)/u',
		] as $re) {
			if (preg_match($re, $t, $m) === 1 && (int)$m[1] > 0) {
				$term = self::unit($m[2]) === 'y' ? 12 * (int)$m[1] : (int)$m[1];
				break;
			}
		}
		$auto = preg_match('/(verlängert\s+sich|automatische\s+verlängerung|stillschweigend|rinnovo\s+tacito|tacito\s+rinnovo|si\s+rinnova|rinnovo\s+automatico|rinnova\w*\s+automaticamente|renews?\s+automatically|automatic(?:ally)?\s+renew|auto-?renew)/u', $t) === 1;
		$renew = null;
		foreach (['/verlängert\s+sich[^\n.]{0,40}?um\s+(?:weitere\s+|jeweils\s+)*(\d{1,2})\s*(monat|jahr)/u', '/rinnov\w*[^\n.]{0,40}?(?:di|per)\s+(?:altri\s+|ulteriori\s+)?(\d{1,2})\s*(mes|ann)/u',
			'/renew\w*[^\n.]{0,40}?(?:for|by)\s+(?:a\s+further\s+|another\s+|further\s+|successive\s+)?(\d{1,2})[\s-]*(month|year)/u'] as $re) {
			if (preg_match($re, $t, $m) === 1 && (int)$m[1] > 0) {
				$renew = self::unit($m[2]) === 'y' ? 12 * (int)$m[1] : (int)$m[1];
				$auto = true;
				break;
			}
		}
		$start = Dates::afterLabel($clean, self::START, 40)[0] ?? null;
		$end = Dates::afterLabel($clean, self::END, 40)[0] ?? null;
		return ['start' => $start, 'end' => $end, 'termMonths' => $term, 'notice' => $notice, 'autoRenew' => $auto, 'renewMonths' => $renew];
	}

	private static function minusNotice(string $date, array $notice): string {
		return match ($notice['unit']) {
			'y' => Dates::addMonths($date, -12 * $notice['n']),
			'm' => Dates::addMonths($date, -$notice['n']),
			'w' => Dates::addDays($date, -7 * $notice['n']),
			default => Dates::addDays($date, -$notice['n']),
		};
	}

	/** one term later: 2026-02-28 (end) + 12 months -> 2027-02-28 */
	private static function nextEnd(string $end, int $months): string {
		return Dates::addDays(Dates::addMonths(Dates::addDays($end, 1), $months), -1);
	}

	/**
	 * Current term end and the last day to cancel (rolled forward over automatic renewals).
	 * @return array{start:?string,end:?string,cancelBy:?string,notice:?array,autoRenew:bool,renewMonths:?int,termMonths:?int,renewals:int,status:string,daysLeft:?int,urgency:?string}
	 */
	public static function contractDeadline(array $terms, string $today): array {
		$end = $terms['end'] ?? null;
		$months = $terms['termMonths'] ?? null;
		if ($end === null && !empty($terms['start']) && $months !== null) {
			$end = self::nextEnd(Dates::addDays((string)$terms['start'], -1), $months);
		}
		$auto = (bool)($terms['autoRenew'] ?? false);
		$renew = $terms['renewMonths'] ?? null;
		$step = $renew ?? ($months !== null && $months <= 12 ? $months : 12);
		$notice = $terms['notice'] ?? null;
		$renewals = 0;
		$cancelBy = null;
		if ($end !== null) {
			while ($auto && $renewals < 50 && ($end < $today || ($notice !== null && self::minusNotice($end, $notice) < $today))) {
				$end = self::nextEnd($end, $step);
				$renewals++;
			}
			$cancelBy = $notice !== null ? self::minusNotice($end, $notice) : null;
		}
		$status = match (true) {
			$end === null => 'unknown',
			$end < $today => 'ended',
			$cancelBy !== null && $cancelBy < $today => 'locked', // too late to cancel this term, no automatic renewal
			default => 'running',
		};
		$key = $cancelBy !== null && $cancelBy >= $today ? $cancelBy : $end;
		return ['start' => $terms['start'] ?? null, 'end' => $end, 'cancelBy' => $cancelBy, 'notice' => $notice, 'autoRenew' => $auto, 'renewMonths' => $auto ? $step : null,
			'termMonths' => $months, 'renewals' => $renewals, 'status' => $status,
			'daysLeft' => $key !== null && $key >= $today ? Dates::diffDays($today, $key) : null,
			'urgency' => $key !== null && $status !== 'ended' ? Deadlines::urgency($key, $today) : null];
	}

	/** contract terms of a group: explicit record fields beat what the text says, newest document first */
	private static function groupTerms(array $docs): ?array {
		$found = null;
		foreach (array_reverse($docs) as $d) {
			$t = self::contractTerms((string)($d['text'] ?? ''));
			$t['start'] = $d['contractStart'] ?? $t['start'];
			$t['end'] = $d['contractEnd'] ?? $t['end'];
			if (isset($d['noticeMonths'])) {
				$t['notice'] = ['n' => (int)$d['noticeMonths'], 'unit' => 'm'];
			} elseif (isset($d['noticeDays'])) {
				$t['notice'] = ['n' => (int)$d['noticeDays'], 'unit' => 'd'];
			}
			if (isset($d['autoRenew'])) {
				$t['autoRenew'] = (bool)$d['autoRenew'];
			}
			$t['renewMonths'] = isset($d['renewMonths']) ? (int)$d['renewMonths'] : $t['renewMonths'];
			if ($t['end'] === null && ($d['dueKind'] ?? '') === 'end' && !empty($d['due'])) {
				$t['end'] = (string)$d['due'];
			}
			$useful = $t['notice'] !== null || $t['end'] !== null || ($t['start'] !== null && $t['termMonths'] !== null);
			if ($useful) {
				if ($found === null) {
					$found = $t;
				} else {
					foreach ($t as $k => $v) {
						if (($found[$k] ?? null) === null || $found[$k] === false) {
							$found[$k] = $v;
						}
					}
				}
			}
		}
		return $found;
	}

	/** price changes between consecutive bills (>= 1 %), or null when the amounts vary all the time (metered bills) */
	public static function priceChanges(array $bills): ?array {
		$out = [];
		for ($i = 1; $i < count($bills); $i++) {
			$a = (int)$bills[$i - 1]['amount'];
			$b = (int)$bills[$i]['amount'];
			if ($a > 0 && abs($b - $a) * 100 >= $a) {
				$out[] = ['date' => (string)$bills[$i]['date'], 'from' => $a, 'to' => $b, 'delta' => $b - $a, 'pct' => round(100 * ($b - $a) / $a, 1), 'docId' => $bills[$i]['id'] ?? null];
			}
		}
		$transitions = count($bills) - 1;
		return $transitions >= 3 && count($out) > $transitions / 2 ? null : $out;
	}

	private static function groupKey(array $d): string {
		$k = Text::nameKey((string)$d['correspondent']) ?: Text::lower((string)$d['correspondent']);
		return $k . '|' . (DocTypes::baseType($d) === 'insurance' ? 'insurance' : 'bill');
	}

	/**
	 * @param list<array> $docs
	 * @return array{items:list<array>,totals:array,alerts:list<array>,months:list<string>,currency:string}
	 */
	public static function analyze(array $docs, string $today, array $opts = []): array {
		$minBills = (int)($opts['minBills'] ?? 2);
		$ms = Stats::months($today, (int)($opts['months'] ?? 12));
		$midx = array_flip($ms);
		$groups = [];
		$contracts = [];
		foreach ($docs as $d) {
			if (trim((string)($d['correspondent'] ?? '')) === '' || empty($d['date'])) {
				continue;
			}
			if (DocTypes::baseType($d) === 'contract') {
				$contracts[Text::nameKey((string)$d['correspondent']) ?: Text::lower((string)$d['correspondent'])][] = $d;
				continue;
			}
			if (!in_array(DocTypes::baseType($d), self::BILL_TYPES, true) || ($d['amount'] ?? null) === null || (int)$d['amount'] <= 0) {
				continue;
			}
			$groups[self::groupKey($d)][] = $d;
		}
		$items = [];
		$usedContracts = [];
		foreach ($groups as $key => $list) {
			usort($list, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
			// the same bill twice (copy, reminder) is not a period: keep the last of bills closer than 4 days
			$bills = [];
			foreach ($list as $d) {
				$n = count($bills);
				if ($n > 0 && Dates::diffDays((string)$bills[$n - 1]['date'], (string)$d['date']) < 4) {
					$bills[$n - 1] = $d;
				} else {
					$bills[] = $d;
				}
			}
			if (count($bills) < max(2, $minBills)) {
				continue;
			}
			$gaps = [];
			for ($i = 1; $i < count($bills); $i++) {
				$gaps[] = Dates::diffDays((string)$bills[$i - 1]['date'], (string)$bills[$i]['date']);
			}
			$period = self::period(self::median($gaps));
			if ($period === null) {
				continue;
			}
			[$days, $perYear] = self::PERIODS[$period];
			// a skipped bill (gap of two periods) still counts as regular
			$ok = count(array_filter($gaps, function ($g) use ($days) {
				$k = max(1, (int)round($g / $days));
				return $k <= 2 && abs($g - $k * $days) <= max(2.0, $days * self::TOLERANCE) * $k;
			}));
			$exact = count(array_filter($gaps, fn ($g) => abs($g - $days) <= max(2.0, $days * self::TOLERANCE)));
			$regularity = $ok / count($gaps);
			// mostly on time, at most a skipped bill now and then; short histories must be fully regular
			if ($regularity < (count($gaps) < 3 ? 1.0 : 0.6) || $exact * 2 < count($gaps)) {
				continue;
			}
			$last = $bills[count($bills) - 1];
			$cur = (string)($last['currency'] ?? 'EUR');
			$changes = self::priceChanges($bills);
			$variable = $changes === null;
			$recent = array_slice($bills, -max(1, min($perYear, 12)));
			$amount = $variable ? (int)round(array_sum(array_column($recent, 'amount')) / count($recent)) : (int)$last['amount'];
			$next = self::addPeriod((string)$last['date'], $period);
			$grace = max(3, (int)round($days * 0.25));
			$late = Dates::diffDays($next, $today);
			$status = match (true) {
				$late > $days * 2 + $grace => 'ended',
				$late > $grace => 'missing',
				$late >= -7 => 'due',
				default => 'active',
			};
			$lastChange = $changes === null || $changes === [] ? null : $changes[count($changes) - 1];
			$priceUp = $lastChange !== null && $lastChange['pct'] > 0 && Dates::diffDays($lastChange['date'], $today) <= 365;
			$values = array_fill(0, count($ms), 0);
			foreach ($bills as $b) {
				$ym = substr((string)$b['date'], 0, 7);
				if (isset($midx[$ym])) {
					$values[$midx[$ym]] += (int)$b['amount'];
				}
			}
			$ck = explode('|', $key)[0];
			$contract = null;
			$terms = self::groupTerms(array_merge($contracts[$ck] ?? [], $list));
			if ($terms !== null) {
				$contract = self::contractDeadline($terms, $today);
				$usedContracts[$ck] = true;
			}
			$conf = round(min(1.0, 0.35 + 0.13 * count($bills)) * $regularity, 2);
			$items[] = [
				'id' => substr(sha1($key), 0, 12), 'correspondent' => (string)$last['correspondent'], 'type' => (string)$last['type'], 'baseType' => DocTypes::baseType($last), 'period' => $period,
				'periodDays' => $days, 'perYear' => $perYear, 'amount' => $amount, 'lastAmount' => (int)$last['amount'], 'currency' => $cur,
				'yearly' => $amount * $perYear, 'monthly' => (int)round($amount * $perYear / 12), 'count' => count($bills), 'first' => (string)$bills[0]['date'],
				'last' => (string)$last['date'], 'next' => $next, 'status' => $status, 'daysLate' => $status === 'missing' || $status === 'ended' ? $late : 0,
				'regularity' => round($regularity, 2), 'confidence' => $conf, 'variable' => $variable, 'priceChanges' => $changes ?? [], 'lastChange' => $lastChange,
				'priceUp' => $priceUp, 'contract' => $contract,
				'trend' => ['months' => $ms, 'values' => $values],
				'history' => array_map(fn ($b) => ['date' => (string)$b['date'], 'amount' => (int)$b['amount'], 'id' => $b['id'] ?? null], array_slice($bills, -24)),
				'docIds' => array_values(array_filter(array_map(fn ($d) => $d['id'] ?? null, array_merge($contracts[$ck] ?? [], $list)), fn ($x) => $x !== null)),
			];
		}
		// a contract without bills in the archive still has a cancellation deadline
		foreach ($contracts as $ck => $list) {
			if (isset($usedContracts[$ck])) {
				continue;
			}
			usort($list, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
			$terms = self::groupTerms($list);
			if ($terms === null) {
				continue;
			}
			$last = $list[count($list) - 1];
			$period = self::hint((string)($last['text'] ?? ''));
			$amount = (int)($last['amount'] ?? 0);
			$perYear = $period !== null && isset(self::PERIODS[$period]) ? self::PERIODS[$period][1] : 0;
			$items[] = [
				'id' => substr(sha1($ck . '|contract'), 0, 12), 'correspondent' => (string)$last['correspondent'], 'type' => 'contract', 'period' => $perYear > 0 ? $period : null,
				'periodDays' => $perYear > 0 ? self::PERIODS[$period][0] : null, 'perYear' => $perYear, 'amount' => $amount, 'lastAmount' => $amount,
				'currency' => (string)($last['currency'] ?? 'EUR'), 'yearly' => $amount * $perYear, 'monthly' => (int)round($amount * $perYear / 12), 'count' => 0,
				'first' => (string)$list[0]['date'], 'last' => (string)$last['date'], 'next' => null, 'status' => 'contract', 'daysLate' => 0, 'regularity' => 0.0,
				'confidence' => 0.5, 'variable' => false, 'priceChanges' => [], 'lastChange' => null, 'priceUp' => false,
				'contract' => self::contractDeadline($terms, $today), 'trend' => ['months' => $ms, 'values' => array_fill(0, count($ms), 0)], 'history' => [],
				'docIds' => array_values(array_filter(array_column($list, 'id'), fn ($x) => $x !== null)),
			];
		}
		usort($items, fn ($a, $b) => $b['yearly'] <=> $a['yearly'] ?: strcmp($a['correspondent'], $b['correspondent']));
		$main = Stats::mainCurrency($docs);
		$alerts = [];
		foreach ($items as $it) {
			if ($it['status'] === 'missing') {
				$alerts[] = ['kind' => 'missing', 'itemId' => $it['id'], 'correspondent' => $it['correspondent'], 'date' => $it['next'], 'days' => $it['daysLate']];
			}
			if ($it['priceUp']) {
				$alerts[] = ['kind' => 'price_up', 'itemId' => $it['id'], 'correspondent' => $it['correspondent'], 'date' => $it['lastChange']['date'], 'pct' => $it['lastChange']['pct']];
			}
			$c = $it['contract'];
			if ($c !== null && $c['cancelBy'] !== null && $c['cancelBy'] >= $today && Dates::diffDays($today, $c['cancelBy']) <= (int)($opts['cancelWindow'] ?? 60)) {
				$alerts[] = ['kind' => 'cancel_soon', 'itemId' => $it['id'], 'correspondent' => $it['correspondent'], 'date' => $c['cancelBy'], 'days' => $c['daysLeft']];
			}
		}
		usort($alerts, fn ($a, $b) => strcmp($a['date'], $b['date']));
		$active = array_filter($items, fn ($i) => in_array($i['status'], ['active', 'due', 'missing', 'contract'], true) && $i['currency'] === $main);
		$yearly = array_sum(array_column($active, 'yearly'));
		return [
			'items' => $items, 'alerts' => $alerts, 'months' => $ms, 'currency' => $main,
			'totals' => ['count' => count($active), 'yearly' => $yearly, 'monthly' => (int)round($yearly / 12),
				'increases' => count(array_filter($items, fn ($i) => $i['priceUp'])), 'missing' => count(array_filter($items, fn ($i) => $i['status'] === 'missing')),
				'cancelSoon' => count(array_filter($alerts, fn ($a) => $a['kind'] === 'cancel_soon'))],
		];
	}
}
