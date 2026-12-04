<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Money found in your paperwork": conservative savings cards computed only from the user's own archive.
 * Never invents a saving: every card names its evidence documents, a confidence and an explanation key, and has a stable
 * id (so a dismissal survives reloads). Amounts in integer cents of the main currency; yearlyCents is null when the effect
 * is one-off or cannot be stated without guessing.
 *
 * Card kinds: price_increase, overlap, early_payment_discount, overdue_fee_risk, cancellation_window, unmatched_credit, high_bill.
 */
final class Savings {
	public const KINDS = ['price_increase', 'overlap', 'early_payment_discount', 'overdue_fee_risk', 'cancellation_window', 'unmatched_credit', 'high_bill'];

	private const CONF_RANK = ['high' => 3, 'medium' => 2, 'low' => 1];
	private const BILL_TYPES = ['invoice', 'insurance', 'tax', 'medical', 'other', 'receipt'];

	/** category word => keywords found in category field, sender name or text */
	private const OVERLAP_GROUPS = [
		'streaming' => ['netflix', 'disney', 'prime video', 'amazon prime', 'spotify', 'dazn', 'wow', 'paramount', 'apple tv', 'youtube premium', 'streaming', 'sky ', 'rtl+', 'joyn', 'now tv', 'audible', 'deezer'],
		'telecom' => ['mobilfunk', 'mobile', 'handyvertrag', 'telekom', 'vodafone', 'telefónica', 'o2', 'telefonia', 'telefono', 'internet', 'dsl', 'glasfaser', 'fibra', 'broadband', 'telecom', 'wind tre', 'fastweb', 'iliad'],
	];
	private const INSURANCE_KINDS = [
		'liability' => ['haftpflicht', 'responsabilità civile', 'liability'],
		'household' => ['hausrat', 'contenuto', 'contents insurance', 'household'],
		'car' => ['kfz', 'auto', 'rca', 'car insurance', 'motor'],
		'legal' => ['rechtsschutz', 'tutela legale', 'legal expenses', 'legal protection'],
		'accident' => ['unfall', 'infortuni', 'accident'],
		'life' => ['lebensversicherung', 'risikoleben', 'vita', 'life insurance', 'term life'],
		'travel' => ['reiseversicherung', 'reiserücktritt', 'viaggio', 'travel insurance'],
		'pet' => ['tierhalter', 'hundehaft', 'pet insurance', 'animali'],
		'building' => ['gebäudeversicherung', 'wohngebäude', 'fabbricato', 'building insurance'],
	];
	private const UTILITY_WORDS = ['strom', 'gas', 'wasser', 'energie', 'energia', 'stadtwerke', 'luce', 'acqua', 'bolletta', 'electricity', 'power', 'water', 'heating', 'fernwärme', 'utility', 'utilities', 'versorger', 'abwasser', 'enel', 'edison', 'eon', 'e.on'];
	private const CREDIT_RE = '/\b(gutschrift|gutschriftsanzeige|rückerstattung|rueckerstattung|erstattungsbetrag|stornorechnung|credit note|credit memo|refund|rimborso|nota di credito|nota di accredito|storno)\b/u';

	/**
	 * @param list<array> $docs document records (id,type,correspondent,date,amount,currency,paid,due,dueKind,text,category,...)
	 * @param array $subscriptions Recurrence::analyze() result or its list of items
	 * @param array $opts today-relative thresholds: cancelWindow(30 days) cancelMinYearly(12000 cents) overdueSoonDays(3) highBillPct(130)
	 *        highBillMinHistory(3) dismissed(list<string> card ids to hide) payments(list<{date,amount}> incoming money) cancelled(list<string> subscription ids)
	 * @return array{total:array{perYearCents:int,oneOffCents:int,items:int},cards:list<array>,currency:string}
	 */
	public static function find(array $docs, array $subscriptions, string $today, array $opts = []): array {
		$items = array_values(array_filter($subscriptions['items'] ?? $subscriptions, 'is_array'));
		$items = array_values(array_filter($items, fn ($i) => isset($i['id'], $i['correspondent'])));
		$cur = Stats::mainCurrency($docs);
		$cards = array_merge(
			self::priceIncreases($items, $cur, $opts),
			self::overlaps($docs, $items, $cur),
			self::skonto($docs, $today, $cur),
			self::overdue($docs, $today, $cur, $opts),
			self::cancellationWindows($items, $today, $cur, $opts),
			self::unmatchedCredits($docs, $today, $cur, $opts),
			self::highBills($docs, $items, $today, $cur, $opts),
		);
		$dismissed = array_flip(array_map('strval', (array)($opts['dismissed'] ?? [])));
		$cards = array_values(array_filter($cards, fn ($c) => !isset($dismissed[$c['id']])));
		usort($cards, fn ($a, $b) => ($b['yearlyCents'] ?? -1) <=> ($a['yearlyCents'] ?? -1)
			?: self::CONF_RANK[$b['confidence']] <=> self::CONF_RANK[$a['confidence']] ?: strcmp($a['id'], $b['id']));
		$perYear = 0;
		$oneOff = 0;
		foreach ($cards as $c) {
			if ($c['confidence'] === 'low') {
				continue;
			}
			$perYear += (int)($c['yearlyCents'] ?? 0);
			$oneOff += (int)($c['params']['savingCents'] ?? 0);
		}
		return ['total' => ['perYearCents' => $perYear, 'oneOffCents' => $oneOff, 'items' => count($cards)], 'cards' => $cards, 'currency' => $cur];
	}

	/**
	 * Running tally of what the user did with the cards.
	 * @param list<string>|array<string,mixed> $dismissed card ids
	 * @param list<array{id:string,cents?:int,date?:string}> $saved cards the user marked as done, with the amount they say they saved
	 * @param list<array> $cards optional current cards: adds the still open ones
	 */
	public static function summarize(array $dismissed, array $saved, array $cards = []): array {
		$dis = [];
		foreach ($dismissed as $k => $v) {
			$dis[is_int($k) ? (string)$v : (string)$k] = true;
		}
		$byYear = [];
		$total = 0;
		$savedIds = [];
		foreach ($saved as $s) {
			if (!isset($s['id'])) {
				continue;
			}
			$savedIds[(string)$s['id']] = true;
			$c = max(0, (int)($s['cents'] ?? 0));
			$total += $c;
			$y = isset($s['date']) ? substr((string)$s['date'], 0, 4) : '';
			if ($y !== '') {
				$byYear[$y] = ($byYear[$y] ?? 0) + $c;
			}
		}
		ksort($byYear);
		$open = array_values(array_filter($cards, fn ($c) => !isset($dis[$c['id']]) && !isset($savedIds[$c['id']])));
		return [
			'dismissed' => count($dis), 'saved' => count($savedIds), 'savedCents' => $total, 'savedByYear' => $byYear,
			'open' => count($open), 'openPerYearCents' => array_sum(array_map(fn ($c) => $c['confidence'] === 'low' ? 0 : (int)($c['yearlyCents'] ?? 0), $open)),
		];
	}

	// ---------------------------------------------------------------- helpers

	private static function card(string $kind, string $key, array $params, array $evidence, ?int $yearly, string $conf, array $actions): array {
		return [
			'id' => substr(sha1($kind . '|' . $key), 0, 12), 'kind' => $kind, 'titleKey' => 'savings.' . $kind . '.title', 'explainKey' => 'savings.' . $kind . '.explain',
			'params' => $params, 'evidenceDocIds' => array_values(array_unique(array_filter($evidence, fn ($x) => $x !== null))), 'yearlyCents' => $yearly,
			'confidence' => $conf, 'actions' => $actions, 'dismissible' => true,
		];
	}

	private static function activeItem(array $i): bool {
		return in_array($i['status'] ?? '', ['active', 'due', 'missing', 'contract'], true);
	}

	private static function sameCur(array $x, string $cur): bool {
		return (string)($x['currency'] ?? $cur) === $cur;
	}

	private static function isPaid(array $d): bool {
		return ($d['paid'] ?? false) === true;
	}

	// ---------------------------------------------------------------- price increases

	private static function priceIncreases(array $items, string $cur, array $opts): array {
		$out = [];
		$cancelled = array_flip((array)($opts['cancelled'] ?? []));
		foreach ($items as $it) {
			$ch = $it['lastChange'] ?? null;
			if (!self::activeItem($it) || empty($it['priceUp']) || $ch === null || ($ch['delta'] ?? 0) <= 0 || !self::sameCur($it, $cur) || isset($cancelled[$it['id']])) {
				continue;
			}
			$perYear = (int)($it['perYear'] ?? 0);
			if ($perYear <= 0) {
				continue;
			}
			$yearly = (int)$ch['delta'] * $perYear;
			$conf = (int)($it['count'] ?? 0) >= 4 && empty($it['variable']) && (float)($it['regularity'] ?? 0) >= 0.8 ? 'high' : 'medium';
			$hist = $it['history'] ?? [];
			$ev = [$ch['docId'] ?? null];
			if (count($hist) >= 2) {
				$ev[] = $hist[count($hist) - 2]['id'] ?? null;
			}
			$out[] = self::card('price_increase', $it['id'] . '|' . $ch['date'] . '|' . $ch['to'], [
				'name' => (string)$it['correspondent'], 'fromCents' => (int)$ch['from'], 'toCents' => (int)$ch['to'], 'pct' => (float)$ch['pct'], 'period' => $it['period'] ?? null,
				'since' => (string)$ch['date'], 'currency' => $cur, 'periodsPerYear' => $perYear, 'itemId' => $it['id'],
			], $ev, $yearly, $conf, [
				['kind' => 'open_subscription', 'params' => ['itemId' => $it['id']]],
				['kind' => 'cancel_letter', 'params' => ['itemId' => $it['id']]],
				['kind' => 'compare_offers', 'params' => ['name' => (string)$it['correspondent']]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- overlap

	private static function overlapCategory(array $item, array $docById): ?array {
		$hay = Text::lower((string)$item['correspondent']);
		$cats = [];
		foreach ($item['docIds'] ?? [] as $id) {
			if (isset($docById[$id])) {
				$cats[] = Text::lower((string)($docById[$id]['category'] ?? ''));
				$hay .= ' ' . Text::lower(mb_substr((string)($docById[$id]['text'] ?? ''), 0, 600));
			}
		}
		$cat = implode(' ', $cats);
		if (($item['type'] ?? '') === 'insurance') {
			foreach (self::INSURANCE_KINDS as $kind => $words) {
				foreach ($words as $w) {
					if (str_contains($cat, $w) || str_contains($hay, $w)) {
						return ['insurance:' . $kind, 'medium'];
					}
				}
			}
			return null;
		}
		foreach (self::OVERLAP_GROUPS as $g => $words) {
			if (str_contains($cat, $g)) {
				return [$g, 'low'];
			}
			foreach ($words as $w) {
				if (str_contains(' ' . Text::lower((string)$item['correspondent']) . ' ', ' ' . trim($w) . ' ') || str_contains(Text::lower((string)$item['correspondent']), trim($w))) {
					return [$g, 'low'];
				}
			}
		}
		return null;
	}

	private static function overlaps(array $docs, array $items, string $cur): array {
		$byId = [];
		foreach ($docs as $d) {
			if (isset($d['id'])) {
				$byId[$d['id']] = $d;
			}
		}
		$groups = [];
		foreach ($items as $it) {
			if (!in_array($it['status'] ?? '', ['active', 'due'], true) || !self::sameCur($it, $cur) || (int)($it['yearly'] ?? 0) <= 0) {
				continue;
			}
			$c = self::overlapCategory($it, $byId);
			if ($c !== null) {
				$groups[$c[0]][] = [$it, $c[1]];
			}
		}
		$out = [];
		foreach ($groups as $cat => $list) {
			$senders = [];
			foreach ($list as [$it]) {
				$senders[Text::nameKey((string)$it['correspondent'])] = $it;
			}
			if (count($senders) < 2) {
				continue;
			}
			ksort($senders);
			$members = array_values($senders);
			usort($members, fn ($a, $b) => (int)$a['yearly'] <=> (int)$b['yearly']);
			$conf = $list[0][1];
			$yearly = $conf === 'medium' ? (int)$members[0]['yearly'] : null; // dropping the cheapest duplicate; never guessed for streaming/telecom
			$ev = [];
			foreach ($members as $m) {
				$ev = array_merge($ev, array_slice((array)($m['docIds'] ?? []), -2));
			}
			$out[] = self::card('overlap', $cat . '|' . implode(',', array_keys($senders)), [
				'category' => $cat, 'names' => array_map(fn ($m) => (string)$m['correspondent'], $members), 'count' => count($members),
				'yearlyEachCents' => array_map(fn ($m) => (int)$m['yearly'], $members), 'currency' => $cur,
			], $ev, $yearly, $conf, [
				['kind' => 'open_subscriptions', 'params' => ['itemIds' => array_map(fn ($m) => $m['id'], $members)]],
				['kind' => 'review_coverage', 'params' => ['category' => $cat]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- early payment discount

	/** @return array{pct:float,date:?string}|null */
	public static function skontoTerms(string $text, ?string $docDate): ?array {
		$t = Text::lower($text);
		$res = [
			'/(\d{1,2}(?:[.,]\d{1,2})?)\s?%\s*(?:skonto|sconto|cash\s+discount|early[\s-]payment\s+discount|prompt[\s-]payment\s+discount)/u',
			'/(?:skonto|sconto|cash\s+discount)\s*(?:von|del|di|of|:)?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s?%/u',
		];
		foreach ($res as $re) {
			if (preg_match($re, $t, $m, PREG_OFFSET_CAPTURE) !== 1) {
				continue;
			}
			$pct = (float)str_replace(',', '.', $m[1][0]);
			if ($pct <= 0 || $pct > 10) {
				continue;
			}
			$tail = substr($t, $m[0][1], 160);
			$tail = (string)(preg_split('/\n\s*\n/u', $tail)[0] ?? $tail);
			if (preg_match('/(?:innerhalb\s+(?:von\s+)?|binnen\s+|within\s+|entro\s+)(\d{1,3})\s*(?:tag|day|giorn|gg)/u', $tail, $dm) === 1 && $docDate !== null) {
				return ['pct' => $pct, 'date' => Dates::addDays($docDate, (int)$dm[1])];
			}
			$dates = Dates::find($tail);
			if ($dates !== []) {
				return ['pct' => $pct, 'date' => $dates[0]['date']];
			}
		}
		return null;
	}

	private static function skonto(array $docs, string $today, string $cur): array {
		$out = [];
		foreach ($docs as $d) {
			if (self::isPaid($d) || !in_array($d['type'] ?? '', ['invoice', 'other'], true) || ($d['amount'] ?? null) === null || (int)$d['amount'] <= 0 || !self::sameCur($d, $cur)) {
				continue;
			}
			$terms = self::skontoTerms((string)($d['text'] ?? ''), !empty($d['date']) ? (string)$d['date'] : null);
			if ($terms === null || $terms['date'] === null || $terms['date'] < $today) {
				continue;
			}
			$days = Dates::diffDays($today, $terms['date']);
			$save = (int)round((int)$d['amount'] * $terms['pct'] / 100);
			if ($save <= 0) {
				continue;
			}
			$out[] = self::card('early_payment_discount', (string)($d['id'] ?? '') . '|' . $terms['pct'] . '|' . $terms['date'], [
				'name' => (string)($d['correspondent'] ?? ''), 'pct' => $terms['pct'], 'deadline' => $terms['date'], 'daysLeft' => $days, 'amountCents' => (int)$d['amount'],
				'savingCents' => $save, 'payCents' => (int)$d['amount'] - $save, 'currency' => $cur,
			], [$d['id'] ?? null], null, 'high', [
				['kind' => 'open_document', 'params' => ['docId' => $d['id'] ?? null]],
				['kind' => 'pay_now', 'params' => ['docId' => $d['id'] ?? null, 'amountCents' => (int)$d['amount'] - $save]],
				['kind' => 'add_reminder', 'params' => ['date' => $terms['date']]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- overdue / fee risk

	private static function overdue(array $docs, string $today, string $cur, array $opts): array {
		$soon = (int)($opts['overdueSoonDays'] ?? 3);
		$out = [];
		foreach ($docs as $d) {
			if (self::isPaid($d) || empty($d['due']) || !in_array($d['type'] ?? '', self::BILL_TYPES, true) || ($d['type'] ?? '') === 'receipt'
				|| !in_array($d['dueKind'] ?? 'payment', ['payment', null], true) || ($d['amount'] ?? null) === null || (int)$d['amount'] <= 0) {
				continue;
			}
			$left = Dates::diffDays($today, (string)$d['due']);
			if ($left > $soon) {
				continue;
			}
			$late = -$left;
			$conf = $late > 90 ? 'low' : ($late > 30 ? 'medium' : 'high');
			$out[] = self::card('overdue_fee_risk', (string)($d['id'] ?? '') . '|' . $d['due'], [
				'name' => (string)($d['correspondent'] ?? ''), 'due' => (string)$d['due'], 'daysOverdue' => max(0, $late), 'daysLeft' => max(0, $left),
				'overdue' => $left < 0, 'amountCents' => (int)$d['amount'], 'currency' => (string)($d['currency'] ?? $cur),
			], [$d['id'] ?? null], null, $conf, [
				['kind' => 'open_document', 'params' => ['docId' => $d['id'] ?? null]],
				['kind' => 'mark_paid', 'params' => ['docId' => $d['id'] ?? null]],
				['kind' => 'pay_now', 'params' => ['docId' => $d['id'] ?? null]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- cancellation window

	private static function cancellationWindows(array $items, string $today, string $cur, array $opts): array {
		$window = (int)($opts['cancelWindow'] ?? 30);
		$min = (int)($opts['cancelMinYearly'] ?? 12000);
		$cancelled = array_flip((array)($opts['cancelled'] ?? []));
		$out = [];
		foreach ($items as $it) {
			$c = $it['contract'] ?? null;
			if ($c === null || empty($c['cancelBy']) || $c['cancelBy'] < $today || ($c['status'] ?? '') === 'ended' || isset($cancelled[$it['id']]) || !self::sameCur($it, $cur)) {
				continue;
			}
			$days = Dates::diffDays($today, (string)$c['cancelBy']);
			if ($days > $window) {
				continue;
			}
			$yearlyCost = (int)($it['yearly'] ?? 0);
			$hike = !empty($it['priceUp']);
			if ($yearlyCost < $min && !$hike) {
				continue;
			}
			$ch = $it['lastChange'] ?? null;
			$delta = $hike && $ch !== null && ($ch['delta'] ?? 0) > 0 && (int)($it['perYear'] ?? 0) > 0 ? (int)$ch['delta'] * (int)$it['perYear'] : null;
			$out[] = self::card('cancellation_window', $it['id'] . '|' . $c['cancelBy'], [
				'name' => (string)$it['correspondent'], 'cancelBy' => (string)$c['cancelBy'], 'daysLeft' => $days, 'end' => $c['end'] ?? null, 'yearlyCostCents' => $yearlyCost,
				'priceIncrease' => $hike, 'increaseYearlyCents' => $delta, 'autoRenew' => (bool)($c['autoRenew'] ?? false), 'currency' => $cur, 'itemId' => $it['id'],
			], array_slice((array)($it['docIds'] ?? []), -2), $delta, !empty($c['autoRenew']) ? 'high' : 'medium', [
				['kind' => 'cancel_letter', 'params' => ['itemId' => $it['id']]],
				['kind' => 'add_reminder', 'params' => ['date' => (string)$c['cancelBy']]],
				['kind' => 'compare_offers', 'params' => ['name' => (string)$it['correspondent']]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- unmatched credits

	private static function unmatchedCredits(array $docs, string $today, string $cur, array $opts): array {
		$payments = (array)($opts['payments'] ?? []);
		$out = [];
		foreach ($docs as $d) {
			if (empty($d['date']) || ($d['type'] ?? '') === 'tax' || ($d['type'] ?? '') === 'payslip' || ($d['type'] ?? '') === 'bank' || !self::sameCur($d, $cur)) {
				continue;
			}
			$amount = $d['amount'] ?? null;
			$head = Text::lower(mb_substr((string)($d['text'] ?? ''), 0, 700) . ' ' . (string)($d['title'] ?? ''));
			$credit = ($amount !== null && (int)$amount < 0) || preg_match(self::CREDIT_RE, $head) === 1;
			if (!$credit || preg_match('/\bkeine\s+(?:gutschrift|erstattung)|no\s+refund|nessun\s+rimborso/u', $head) === 1) {
				continue;
			}
			if (($d['matched'] ?? false) === true || self::isPaid($d) || !empty($d['matchedPayment'])) {
				continue;
			}
			$age = Dates::diffDays((string)$d['date'], $today);
			if ($age < 14 || $age > 180) {
				continue;
			}
			$cents = $amount !== null ? abs((int)$amount) : null;
			if ($cents !== null) {
				foreach ($payments as $p) {
					$pd = (string)($p['date'] ?? '');
					if ($pd !== '' && $pd >= (string)$d['date'] && Dates::diffDays((string)$d['date'], $pd) <= 60 && abs((int)($p['amount'] ?? 0)) === $cents) {
						continue 2;
					}
				}
			}
			$out[] = self::card('unmatched_credit', (string)($d['id'] ?? '') . '|credit', [
				'name' => (string)($d['correspondent'] ?? ''), 'date' => (string)$d['date'], 'daysAgo' => $age, 'amountCents' => $cents, 'currency' => $cur,
			], [$d['id'] ?? null], null, $cents !== null && $cents > 0 ? 'medium' : 'low', [
				['kind' => 'open_document', 'params' => ['docId' => $d['id'] ?? null]],
				['kind' => 'match_payment', 'params' => ['docId' => $d['id'] ?? null]],
				['kind' => 'mark_matched', 'params' => ['docId' => $d['id'] ?? null]],
			]);
		}
		return $out;
	}

	// ---------------------------------------------------------------- high bills

	private static function isUtility(array $d): bool {
		$cat = Text::lower((string)($d['category'] ?? ''));
		$hay = ' ' . $cat . ' ' . Text::lower((string)($d['correspondent'] ?? '')) . ' ';
		foreach (self::UTILITY_WORDS as $w) {
			if (str_contains($hay, $w)) {
				return true;
			}
		}
		return false;
	}

	private static function highBills(array $docs, array $items, string $today, string $cur, array $opts): array {
		$pct = (float)($opts['highBillPct'] ?? 130);
		$minHist = max(2, (int)($opts['highBillMinHistory'] ?? 3));
		$hiked = [];
		foreach ($items as $it) {
			if (!empty($it['priceUp'])) {
				$hiked[Text::nameKey((string)$it['correspondent'])] = true;
			}
		}
		$by = [];
		foreach ($docs as $d) {
			if (($d['type'] ?? '') !== 'invoice' || empty($d['date']) || ($d['amount'] ?? null) === null || (int)$d['amount'] <= 0 || !self::sameCur($d, $cur) || !self::isUtility($d)) {
				continue;
			}
			$k = Text::nameKey((string)($d['correspondent'] ?? ''));
			if ($k !== '') {
				$by[$k][] = $d;
			}
		}
		$out = [];
		foreach ($by as $k => $bills) {
			usort($bills, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
			$last = $bills[count($bills) - 1];
			if (Dates::diffDays((string)$last['date'], $today) > 90 || isset($hiked[$k])) {
				continue;
			}
			$prior = [];
			foreach (array_slice(array_slice($bills, 0, -1), -12) as $b) {
				if (Dates::diffDays((string)$b['date'], (string)$last['date']) >= 20) { // same-period copies are not history
					$prior[] = $b;
				}
			}
			if (count($prior) < $minHist) {
				continue;
			}
			$avg = array_sum(array_map(fn ($b) => (int)$b['amount'], $prior)) / count($prior);
			$a = (int)$last['amount'];
			if ($a * 100 <= $avg * $pct) {
				continue;
			}
			// seasonal: same time last year was just as high -> normal for this household
			$seasonal = false;
			foreach ($prior as $b) {
				$gap = Dates::diffDays((string)$b['date'], (string)$last['date']);
				if ($gap >= 320 && $gap <= 410 && $a <= (int)$b['amount'] * 1.15) {
					$seasonal = true;
				}
			}
			if ($seasonal) {
				continue;
			}
			$out[] = self::card('high_bill', (string)($last['id'] ?? $k) . '|' . $last['date'], [
				'name' => (string)$last['correspondent'], 'date' => (string)$last['date'], 'amountCents' => $a, 'averageCents' => (int)round($avg),
				'pct' => (int)round(100 * $a / $avg), 'excessCents' => (int)round($a - $avg), 'basedOn' => count($prior), 'currency' => $cur,
			], array_merge([$last['id'] ?? null], array_slice(array_column($prior, 'id'), -3)), null, count($prior) >= 6 ? 'medium' : 'low', [
				['kind' => 'open_document', 'params' => ['docId' => $last['id'] ?? null]],
				['kind' => 'check_meter_reading', 'params' => ['name' => (string)$last['correspondent']]],
				['kind' => 'compare_offers', 'params' => ['name' => (string)$last['correspondent']]],
			]);
		}
		return $out;
	}
}
