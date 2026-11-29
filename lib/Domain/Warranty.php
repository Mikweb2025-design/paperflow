<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Warranty wallet: for receipts and invoices with a product, when the legal guarantee (EU: 2 years from delivery,
 * configurable per type or category) and a manufacturer warranty written on the document ("3 Jahre Garantie",
 * "garanzia 3 anni", "3-year warranty", "Garantie bis 31.12.2028") end; days left, a status bucket and the share of
 * time left for countdown rings, and reminder dates.
 *
 * Records: {id, type, correspondent, date, amount?, currency?, product?, category?, text?, tags?, warrantyMonths?, deliveryDate?}
 */
final class Warranty {
	public const LEGAL_MONTHS = 24;
	public const TYPES = ['receipt', 'invoice', 'warranty'];
	/** days before the end at which to remind */
	public const REMIND = [90, 30, 7];
	/** status buckets: critical <= 30 days, soon <= 90, ok beyond, expired */
	public const CRITICAL = 30;
	public const SOON = 90;

	/**
	 * Manufacturer warranty written in the text, in months, or an explicit end date.
	 * @return array{months:?int,until:?string,raw:?string}
	 */
	public static function manufacturer(string $text): array {
		$clean = Text::clean($text);
		$until = Dates::afterLabel($clean, Deadlines::WARRANTY, 50)[0] ?? null;
		$t = Text::lower($clean);
		$y = '(jahre?n?|anni|anno|years?|monate?n?|mesi|mese|months?)';
		$res = [
			'/(\d{1,2})[\s-]*' . $y . '\s+(?:hersteller|herstellergarantie|garantie|haltbarkeitsgarantie|di\s+garanzia|garanzia|manufacturer\'?s?\s+warranty|warranty|guarantee)/u',
			'/(?:garantie|herstellergarantie|garanzia(?:\s+del\s+produttore|\s+convenzionale)?|warranty|guarantee)\s*(?:von|di|of|:|-|für|per)?\s*(\d{1,2})[\s-]*' . $y . '/u',
			'/(\d{1,2})[\s-]*' . $y . '[\s-]+(?:limited\s+)?(?:warranty|guarantee)/u',
		];
		foreach ($res as $re) {
			if (preg_match($re, $t, $m) === 1) {
				$n = (int)$m[1];
				$months = preg_match('/^(jahr|ann|year)/u', $m[2]) === 1 ? 12 * $n : $n;
				if ($months >= 1 && $months <= 360) {
					return ['months' => $months, 'until' => $until, 'raw' => $m[0]];
				}
			}
		}
		return ['months' => null, 'until' => $until, 'raw' => null];
	}

	/** legal months for a record: per category, then per type, then the default */
	public static function legalMonths(array $doc, array $opts = []): int {
		$cat = Text::lower((string)($doc['category'] ?? ''));
		if ($cat !== '' && isset($opts['categories'][$cat])) {
			return (int)$opts['categories'][$cat];
		}
		$type = (string)($doc['type'] ?? '');
		if (isset($opts['types'][$type])) {
			return (int)$opts['types'][$type];
		}
		return (int)($opts['legalMonths'] ?? self::LEGAL_MONTHS);
	}

	public static function status(int $daysLeft): string {
		return $daysLeft < 0 ? 'expired' : ($daysLeft <= self::CRITICAL ? 'critical' : ($daysLeft <= self::SOON ? 'soon' : 'ok'));
	}

	/** one wallet entry, or null when the record is not a purchase with a product */
	public static function item(array $doc, string $today, array $opts = []): ?array {
		$type = (string)($doc['type'] ?? '');
		$product = trim((string)($doc['product'] ?? ''));
		$start = (string)($doc['deliveryDate'] ?? $doc['date'] ?? '');
		if ($start === '' || !in_array($type, self::TYPES, true) || ($product === '' && $type !== 'warranty')) {
			return null;
		}
		$legalMonths = self::legalMonths($doc, $opts);
		$legalEnd = $legalMonths > 0 ? Dates::addMonths($start, $legalMonths) : null;
		$m = self::manufacturer((string)($doc['text'] ?? ''));
		if (isset($doc['warrantyMonths'])) {
			$m['months'] = (int)$doc['warrantyMonths'];
		}
		$mEnd = $m['until'] ?? ($m['months'] !== null ? Dates::addMonths($start, $m['months']) : null);
		$end = $legalEnd;
		$kind = 'legal';
		if ($mEnd !== null && ($end === null || $mEnd > $end)) {
			$end = $mEnd;
			$kind = 'manufacturer';
		}
		if ($end === null) {
			return null;
		}
		$total = max(1, Dates::diffDays($start, $end));
		$left = Dates::diffDays($today, $end);
		$reminders = [];
		foreach ($opts['remind'] ?? self::REMIND as $d) {
			$r = Dates::addDays($end, -(int)$d);
			if ($r >= $today && $r >= $start) {
				$reminders[] = ['date' => $r, 'daysBefore' => (int)$d];
			}
		}
		return [
			'id' => $doc['id'] ?? null, 'product' => $product !== '' ? $product : (string)($doc['correspondent'] ?? ''), 'seller' => (string)($doc['correspondent'] ?? ''),
			'category' => $doc['category'] ?? null, 'purchased' => $start, 'amount' => isset($doc['amount']) ? (int)$doc['amount'] : null, 'currency' => $doc['currency'] ?? null,
			'legalMonths' => $legalMonths, 'legalEnd' => $legalEnd, 'manufacturerMonths' => $m['months'], 'manufacturerEnd' => $mEnd, 'manufacturerSource' => $m['raw'] ?? ($m['until'] !== null ? 'until' : null),
			'end' => $end, 'kind' => $kind, 'daysLeft' => $left, 'totalDays' => $total,
			'remaining' => round(max(0.0, min(1.0, $left / $total)), 3), // ring fill: 1 = brand new, 0 = expired
			'status' => self::status($left), 'reminders' => $reminders,
			// the legal guarantee ends before the manufacturer warranty: the user may want to act before
			'legalEndsFirst' => $kind === 'manufacturer' && $legalEnd !== null && $legalEnd >= $today,
		];
	}

	/**
	 * @return array{items:list<array>,counts:array<string,int>,covered:int,currency:string,next:?array,reminders:list<array>}
	 */
	public static function analyze(array $docs, string $today, array $opts = []): array {
		$items = [];
		foreach ($docs as $d) {
			$it = self::item($d, $today, $opts);
			if ($it !== null && ($it['status'] !== 'expired' || ($opts['includeExpired'] ?? true))) {
				$items[] = $it;
			}
		}
		// active first by days left, expired last (most recently expired first)
		usort($items, fn ($a, $b) => ($a['status'] === 'expired') <=> ($b['status'] === 'expired') ?: ($a['status'] === 'expired' ? $b['daysLeft'] <=> $a['daysLeft'] : $a['daysLeft'] <=> $b['daysLeft']));
		$counts = ['ok' => 0, 'soon' => 0, 'critical' => 0, 'expired' => 0];
		$cur = Stats::mainCurrency($docs);
		$covered = 0;
		$reminders = [];
		foreach ($items as $it) {
			$counts[$it['status']]++;
			if ($it['status'] !== 'expired' && $it['amount'] !== null && ($it['currency'] ?? $cur) === $cur) {
				$covered += $it['amount'];
			}
			foreach ($it['reminders'] as $r) {
				$reminders[] = $r + ['itemId' => $it['id'], 'product' => $it['product'], 'end' => $it['end']];
			}
		}
		usort($reminders, fn ($a, $b) => strcmp($a['date'], $b['date']));
		$next = null;
		foreach ($items as $it) {
			if ($it['status'] !== 'expired') {
				$next = $it;
				break;
			}
		}
		return ['items' => $items, 'counts' => $counts, 'covered' => $covered, 'currency' => $cur, 'next' => $next, 'reminders' => $reminders];
	}
}
