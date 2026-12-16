<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Your year in paperwork": a deterministic story (slides of translation keys + params + optional chart data) built from the
 * archive. Everything is computed from the records; the only estimates are the clearly labelled ones (hours saved, fun facts).
 *
 * Hours saved = minutes / 60 with
 *   minutes = docs * minutesFiling + docs * findRate * findMinutes + docsWithDeadline * minutesDeadline
 * Defaults (override in $extra['opts']): minutesFiling 1.5 (open, decide, name, file), findRate 0.25 (share of documents you
 * look for again) at findMinutes 4.0, minutesDeadline 2.0 (note and track a due date). That is 3.0 minutes per document plus 2 per deadline.
 *
 * Fun facts (playful estimates): one printed sheet = sheetMm 0.1 mm thick, gramsPerSheet 5 g (A4, 80 g/m2), sheetsPerTree 8333.
 */
final class YearStory {
	public const DEFAULTS = ['minutesFiling' => 1.5, 'findRate' => 0.25, 'findMinutes' => 4.0, 'minutesDeadline' => 2.0, 'lowData' => 5,
		'sheetMm' => 0.1, 'gramsPerSheet' => 5.0, 'sheetsPerTree' => 8333.0, 'topCategories' => 5];

	private const MONTHS = [
		'en' => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
		'de' => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
		'it' => ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
	];

	public static function daysInYear(int $year): int {
		return ($year % 4 === 0 && $year % 100 !== 0) || $year % 400 === 0 ? 366 : 365;
	}

	/**
	 * @param list<array> $docs records (id,type,correspondent,date,amount,currency,paid,paidAt,due,dueKind,pages,category,direction)
	 * @param array $subscriptions Recurrence::analyze() result or its items
	 * @param array $extra {name?, today?, savings?:{foundCents,savedCents}, opts?:array} see DEFAULTS
	 * @return array{year:int,lang:string,slides:list<array>,totals:array}
	 */
	public static function build(array $docs, array $subscriptions, array $extra, int $year, string $lang = 'en'): array {
		$customTypes = CustomTypes::normalize($extra['customTypes'] ?? []);
		$spendingTypes = CustomTypes::spendingTypes($customTypes);
		$lang = isset(self::MONTHS[$lang]) ? $lang : 'en';
		$o = (array)($extra['opts'] ?? []) + self::DEFAULTS;
		$ys = (string)$year;
		$yd = array_values(array_filter($docs, fn ($d) => isset($d['date']) && is_string($d['date']) && str_starts_with($d['date'], $ys . '-')));
		$cur = Stats::mainCurrency($yd);
		$days = self::daysInYear($year);
		$n = count($yd);
		$pages = 0;
		$perMonth = array_fill(1, 12, 0);
		$spent = 0;
		$received = 0;
		$byCat = [];
		$bySender = [];
		$biggest = null;
		$withDue = 0;
		foreach ($yd as $d) {
			$pages += max(1, (int)($d['pages'] ?? 1));
			$m = (int)substr((string)$d['date'], 5, 2);
			if ($m >= 1 && $m <= 12) {
				$perMonth[$m]++;
			}
			$type = (string)($d['type'] ?? 'other');
			$amt = ($d['amount'] ?? null) !== null && (string)($d['currency'] ?? $cur) === $cur ? (int)$d['amount'] : 0;
			$name = trim((string)($d['correspondent'] ?? ''));
			if ($name !== '') {
				$k = Text::nameKey($name) ?: Text::lower($name);
				$bySender[$k] ??= ['name' => $name, 'count' => 0, 'cents' => 0];
				$bySender[$k]['count']++;
			}
			if ($amt > 0 && in_array($type, $spendingTypes, true)) {
				$spent += $amt;
				$cat = trim((string)($d['category'] ?? ''));
				$ck = $cat !== '' ? $cat : $type;
				$byCat[$ck] ??= ['key' => $ck, 'label' => $cat !== '' ? $cat : CustomTypes::label($type, $customTypes, $lang, true), 'cents' => 0];
				$byCat[$ck]['cents'] += $amt;
				if ($name !== '') {
					$bySender[Text::nameKey($name) ?: Text::lower($name)]['cents'] += $amt;
				}
				if ($biggest === null || $amt > $biggest['amt']) {
					$biggest = ['amt' => $amt, 'doc' => $d];
				}
			} elseif ($amt > 0 && ($type === 'payslip' || ($d['direction'] ?? '') === 'in')) {
				$received += $amt;
			}
			if (!empty($d['due']) && in_array($d['dueKind'] ?? 'payment', ['payment', null], true)) {
				$withDue++;
			}
		}
		$minutes = $n * (float)$o['minutesFiling'] + $n * (float)$o['findRate'] * (float)$o['findMinutes'] + $withDue * (float)$o['minutesDeadline'];
		$hours = round($minutes / 60, 1);
		$stackCm = round($pages * (float)$o['sheetMm'] / 10, 1);
		$paperKg = round($pages * (float)$o['gramsPerSheet'] / 1000, 2);
		$trees = round($pages / (float)$o['sheetsPerTree'], 3);
		$fmt = fn (int $c) => Amounts::format($c, $lang);

		// on time
		$today = (string)($extra['today'] ?? ($ys . '-12-31'));
		$cut = min($today, $ys . '-12-31');
		$onTime = 0;
		$late = 0;
		foreach ($yd as $d) {
			if (empty($d['due']) || !str_starts_with((string)$d['due'], $ys . '-') || !in_array($d['dueKind'] ?? 'payment', ['payment', null], true) || ($d['type'] ?? '') === 'receipt') {
				continue;
			}
			if (($d['paid'] ?? false) === true) {
				$paidAt = (string)($d['paidAt'] ?? '');
				($paidAt === '' || $paidAt <= (string)$d['due']) ? $onTime++ : $late++;
			} elseif ((string)$d['due'] < $cut) {
				$late++;
			}
		}
		$onRate = $onTime + $late > 0 ? round($onTime / ($onTime + $late), 2) : null;

		// subscriptions
		$items = array_values(array_filter($subscriptions['items'] ?? $subscriptions, fn ($i) => is_array($i) && isset($i['first'])));
		$started = 0;
		$ended = 0;
		$startedYearly = 0;
		foreach ($items as $i) {
			if (str_starts_with((string)$i['first'], $ys . '-') && (int)($i['count'] ?? 1) >= 2) {
				$started++;
				$startedYearly += (string)($i['currency'] ?? $cur) === $cur ? (int)($i['yearly'] ?? 0) : 0;
			}
			if (($i['status'] ?? '') === 'ended' && str_starts_with((string)($i['last'] ?? ''), $ys . '-')) {
				$ended++;
			}
		}

		$sav = (array)($extra['savings'] ?? []);
		$found = max(0, (int)($sav['foundCents'] ?? 0));
		$saved = max(0, (int)($sav['savedCents'] ?? 0));
		$totals = [
			'documents' => $n, 'pages' => $pages, 'minutesSaved' => (int)round($minutes), 'hoursSaved' => $hours, 'spentCents' => $spent, 'receivedCents' => $received, 'currency' => $cur,
			'onTimeRate' => $onRate, 'onTime' => $onTime, 'late' => $late, 'savingsFoundCents' => $found, 'savingsSavedCents' => $saved, 'subscriptionsStarted' => $started,
			'subscriptionsEnded' => $ended, 'stackCm' => $stackCm, 'paperKg' => $paperKg, 'trees' => $trees, 'daysInYear' => $days,
			'perDay' => $n > 0 ? round($n / $days, 2) : 0.0, 'lowData' => $n < (int)$o['lowData'], 'docsWithDeadline' => $withDue,
		];

		$slides = [['kind' => 'intro', 'key' => 'year.intro', 'params' => ['year' => $year, 'name' => (string)($extra['name'] ?? '')]]];
		if ($n === 0) {
			$slides[] = ['kind' => 'empty', 'key' => 'year.empty', 'params' => ['year' => $year]];
			$slides[] = ['kind' => 'outro', 'key' => 'year.outro', 'params' => ['year' => $year, 'documents' => 0]];
			return ['year' => $year, 'lang' => $lang, 'slides' => $slides, 'totals' => $totals];
		}
		$slides[] = ['kind' => 'volume', 'key' => 'year.volume', 'params' => ['documents' => $n, 'pages' => $pages, 'perWeek' => round($n / ($days / 7), 1), 'daysInYear' => $days]];
		$slides[] = ['kind' => 'hoursSaved', 'key' => 'year.hoursSaved', 'params' => ['hours' => $hours, 'minutes' => (int)round($minutes), 'minutesPerDocument' => round((float)$o['minutesFiling'] + (float)$o['findRate'] * (float)$o['findMinutes'], 2),
			'estimate' => true]];
		if ($spent > 0 || $received > 0) {
			uasort($byCat, fn ($a, $b) => $b['cents'] <=> $a['cents'] ?: strcmp($a['key'], $b['key']));
			$top = array_slice(array_values($byCat), 0, (int)$o['topCategories']);
			$items2 = array_map(fn ($c) => ['key' => $c['key'], 'label' => $c['label'], 'value' => $c['cents'], 'share' => $spent > 0 ? round(100 * $c['cents'] / $spent) : 0], $top);
			$slides[] = ['kind' => 'money', 'key' => 'year.money', 'params' => ['spentCents' => $spent, 'receivedCents' => $received, 'spentLabel' => $fmt($spent), 'receivedLabel' => $fmt($received), 'currency' => $cur,
				'categories' => $items2], 'chart' => ['type' => 'bars', 'items' => $items2]];
		}
		if ($biggest !== null && $n >= 2) {
			$bd = $biggest['doc'];
			$slides[] = ['kind' => 'biggest', 'key' => 'year.biggest', 'params' => ['amountCents' => $biggest['amt'], 'amountLabel' => $fmt($biggest['amt']), 'currency' => $cur, 'name' => (string)($bd['correspondent'] ?? ''),
				'date' => (string)$bd['date'], 'docId' => $bd['id'] ?? null, 'typeLabel' => CustomTypes::label((string)($bd['type'] ?? 'other'), $customTypes, $lang)]];
		}
		if ($bySender !== []) {
			uasort($bySender, fn ($a, $b) => $b['count'] <=> $a['count'] ?: $b['cents'] <=> $a['cents'] ?: strcmp($a['name'], $b['name']));
			$t = reset($bySender);
			if ($t['count'] >= 2) {
				$slides[] = ['kind' => 'topSender', 'key' => 'year.topSender', 'params' => ['name' => $t['name'], 'count' => $t['count'], 'share' => (int)round(100 * $t['count'] / $n), 'spentCents' => $t['cents'],
					'spentLabel' => $fmt($t['cents']), 'currency' => $cur]];
			}
		}
		$maxM = max($perMonth);
		$bm = (int)array_search($maxM, $perMonth, true);
		if ($bm >= 1 && $n >= 3) {
			$slides[] = ['kind' => 'busiestMonth', 'key' => 'year.busiestMonth', 'params' => ['month' => $bm, 'monthName' => self::MONTHS[$lang][$bm - 1], 'count' => $maxM],
				'chart' => ['type' => 'bars', 'labels' => array_map(fn ($m) => mb_substr($m, 0, 3), self::MONTHS[$lang]), 'values' => array_values($perMonth)]];
		}
		if ($onRate !== null) {
			$slides[] = ['kind' => 'onTime', 'key' => 'year.onTime', 'params' => ['rate' => (int)round($onRate * 100), 'onTime' => $onTime, 'late' => $late]];
		}
		if ($found > 0 || $saved > 0) {
			$slides[] = ['kind' => 'savings', 'key' => 'year.savings', 'params' => ['foundCents' => $found, 'savedCents' => $saved, 'foundLabel' => $fmt($found), 'savedLabel' => $fmt($saved), 'currency' => $cur]];
		}
		if ($started > 0 || $ended > 0) {
			$slides[] = ['kind' => 'subscriptions', 'key' => 'year.subscriptions', 'params' => ['started' => $started, 'ended' => $ended, 'net' => $started - $ended, 'startedYearlyCents' => $startedYearly]];
		}
		$variant = $pages >= 4000 ? 'trees' : ($pages >= 500 ? 'stack' : 'paper');
		$slides[] = ['kind' => 'funFact', 'key' => 'year.funFact.' . $variant, 'params' => ['variant' => $variant, 'pages' => $pages, 'stackCm' => $stackCm, 'paperKg' => $paperKg, 'trees' => $trees, 'playful' => true]];
		$slides[] = ['kind' => 'outro', 'key' => 'year.outro', 'params' => ['year' => $year, 'documents' => $n]];
		return ['year' => $year, 'lang' => $lang, 'slides' => $slides, 'totals' => $totals];
	}

	/**
	 * Only anonymised aggregates for a share image. Ticks (all default off): amounts (money totals), biggest (largest bill amount), senders (top sender name).
	 * @return array<string,mixed>
	 */
	public static function shareable(array $story, array $ticks = []): array {
		$t = (array)($story['totals'] ?? []);
		$by = [];
		foreach ($story['slides'] ?? [] as $s) {
			$by[$s['kind']] = $s;
		}
		$out = ['year' => (int)($story['year'] ?? 0), 'documents' => (int)($t['documents'] ?? 0), 'pages' => (int)($t['pages'] ?? 0), 'hoursSaved' => (float)($t['hoursSaved'] ?? 0)];
		if (isset($by['busiestMonth'])) {
			$out['busiestMonth'] = (int)$by['busiestMonth']['params']['month'];
		}
		if (($t['onTimeRate'] ?? null) !== null) {
			$out['onTimeRate'] = (float)$t['onTimeRate'];
		}
		if ((int)($t['subscriptionsStarted'] ?? 0) + (int)($t['subscriptionsEnded'] ?? 0) > 0) {
			$out['subscriptionsNet'] = (int)$t['subscriptionsStarted'] - (int)$t['subscriptionsEnded'];
		}
		if (isset($by['funFact'])) {
			$out['funFact'] = ['variant' => (string)$by['funFact']['params']['variant'], 'stackCm' => (float)$t['stackCm'], 'paperKg' => (float)$t['paperKg'], 'trees' => (float)$t['trees']];
		}
		if (isset($by['topSender'])) {
			$out['topSenderShare'] = (int)$by['topSender']['params']['share'];
			if (!empty($ticks['senders'])) {
				$out['topSender'] = (string)$by['topSender']['params']['name'];
			}
		}
		if (!empty($ticks['amounts'])) {
			$out['currency'] = (string)($t['currency'] ?? 'EUR');
			$out['spentCents'] = (int)($t['spentCents'] ?? 0);
			$out['receivedCents'] = (int)($t['receivedCents'] ?? 0);
			$out['savingsFoundCents'] = (int)($t['savingsFoundCents'] ?? 0);
			$out['savingsSavedCents'] = (int)($t['savingsSavedCents'] ?? 0);
		}
		if (!empty($ticks['biggest']) && isset($by['biggest'])) {
			$out['biggestCents'] = (int)$by['biggest']['params']['amountCents'];
			$out['currency'] = (string)($t['currency'] ?? 'EUR');
		}
		return $out;
	}
}
