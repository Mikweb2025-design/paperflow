<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Expiry wallet: the documents that run out one day - identity card, passport, driving licence, health card,
 * vehicle registration and inspection, car tax, insurance policies - with the countdown to their expiry date.
 * Only dates written on the document after an expiry label count ("scadenza", "gültig bis", "expires",
 * "valid until", ...); nothing is guessed from the issue date. When the archive holds an older and a newer
 * document of the same kind and sender, the older one is marked superseded and stays out of the counts.
 *
 * Records: {id, type, baseType?, correspondent, title?, name?, date, amount?, currency?, text?}
 */
final class Expiry {
	/** status buckets: critical <= 30 days, soon <= 90, ok beyond, expired */
	public const CRITICAL = 30;
	public const SOON = 90;

	/** words after which the next date is the expiry date (lowercase, as Dates::afterLabel searches) */
	public const LABELS = [
		'data di scadenza', 'scadenza', 'scade il', 'scade', 'valido fino al', 'valida fino al', 'valido fino', 'valida fino',
		'validità', 'validita', 'gültig bis', 'gültigkeit', 'ablaufdatum', 'läuft ab', 'laeuft ab',
		'date of expiry', 'expires', 'expiry', 'valid until', 'valid thru', 'exp:', 'exp.',
	];

	/** labels strong enough on their own, without a known kind of document (a payment "scadenza" on an invoice is none) */
	public const STRONG = ['gültig bis', 'gültigkeit', 'ablaufdatum', 'valid until', 'valido fino al', 'valida fino al', 'date of expiry', 'valid thru'];

	/** document types whose own dates are payment dates, never expiry dates of their own */
	public const NOT_OTHER = ['invoice', 'receipt', 'bank'];

	/** category => words that name the document (lowercase) */
	public const WORDS = [
		'identity' => [
			"carta d'identità", "carta d'identita", 'carta di identità', 'carta di identita', 'passaporto', 'patente',
			'tessera sanitaria', 'permesso di soggiorno',
			'personalausweis', 'reisepass', 'führerschein', 'fuehrerschein', 'krankenversicherungskarte', 'gesundheitskarte',
			'aufenthaltserlaubnis',
			'identity card', 'passport', 'driving licence', 'driving license', 'health insurance card', 'residence permit',
		],
		'vehicle' => [
			'libretto di circolazione', 'carta di circolazione', 'bollo auto',
			'zulassungsbescheinigung', 'hauptuntersuchung', 'kfz-steuer', 'kfz steuer',
			'vehicle registration', 'car tax',
		],
		'insurance' => [
			'polizza', 'versicherungsschein', 'versicherungsnummer', 'insurance policy', 'insurance certificate', 'policy no',
		],
	];

	/** template of the wallet items, in the order the view groups them */
	public const CATEGORIES = ['identity', 'vehicle', 'insurance', 'other'];

	public static function status(int $daysLeft): string {
		return $daysLeft < 0 ? 'expired' : ($daysLeft <= self::CRITICAL ? 'critical' : ($daysLeft <= self::SOON ? 'soon' : 'ok'));
	}

	/** the category of a document from its words, or null when nothing is named (an expiry label alone makes it "other") */
	public static function category(string $text, string $type = '', ?string $title = null): ?string {
		$t = Text::lower(Text::clean($text . ' ' . ($title ?? '')));
		foreach (self::WORDS as $cat => $words) {
			foreach ($words as $w) {
				if (str_contains($t, $w)) {
					return $cat;
				}
			}
		}
		if ($type === 'insurance') {
			return 'insurance';
		}
		foreach (['revisione', 'fahrzeuginspektion'] as $w) {
			if (str_contains($t, $w)) {
				return 'vehicle';
			}
		}
		return null;
	}

	/**
	 * The expiry date written on the document: a plausible date after an expiry label. When several labels
	 * carry dates, the next one that is still ahead counts; if all are past, the latest one.
	 */
	public static function expiryDate(string $text, ?string $docDate, string $today, array $labels = self::LABELS): ?string {
		$clean = Text::clean($text);
		$limit = date('Y-m-d', strtotime($today . ' +40 years'));
		$cands = [];
		foreach (Dates::afterLabel($clean, $labels, 50) as $d) {
			if ($d < '1995-01-01' || $d > $limit) {
				continue;
			}
			if ($docDate !== null && $docDate !== '' && $d <= $docDate) {
				continue; // an expiry is after the issue date
			}
			$cands[] = $d;
		}
		if ($cands === []) {
			return null;
		}
		sort($cands);
		foreach ($cands as $d) {
			if ($d >= $today) {
				return $d;
			}
		}
		return $cands[count($cands) - 1];
	}

	/** share of the time until expiry that is still left (for the countdown ring) */
	public static function remaining(?string $docDate, string $end, string $today): float {
		$daysLeft = Dates::diffDays($today, $end);
		if ($daysLeft <= 0) {
			return 0.0;
		}
		$total = ($docDate !== null && $docDate !== '' && $docDate < $end) ? Dates::diffDays($docDate, $end) : 3652;
		return max(0.0, min(1.0, $daysLeft / max(1, $total)));
	}

	/** one wallet entry, or null when the record names no expiring document or carries no expiry date */
	public static function item(array $doc, string $today): ?array {
		$text = (string)($doc['text'] ?? '');
		$title = trim((string)($doc['title'] ?? '') . ' ' . (string)($doc['correspondent'] ?? ''));
		$type = DocTypes::baseType($doc);
		$cat = self::category($text, $type, $title);
		$docDate = (string)($doc['date'] ?? '');
		if ($cat === null && in_array($type, self::NOT_OTHER, true)) {
			return null; // an invoice's payment deadline is not an expiry date
		}
		$end = self::expiryDate($text, $docDate !== '' ? $docDate : null, $today, $cat === null ? self::STRONG : self::LABELS);
		if ($end === null) {
			return null;
		}
		$cat ??= 'other';
		$daysLeft = Dates::diffDays($today, $end);
		$name = trim((string)($doc['correspondent'] ?? '')) !== '' ? (string)$doc['correspondent'] : (trim((string)($doc['title'] ?? '')) !== '' ? (string)$doc['title'] : (string)($doc['name'] ?? ''));
		return [
			'id' => $doc['id'] ?? null,
			'category' => $cat,
			'title' => $name,
			'correspondent' => $doc['correspondent'] ?? null,
			'type' => $type,
			'date' => $docDate !== '' ? $docDate : null,
			'end' => $end,
			'daysLeft' => $daysLeft,
			'status' => self::status($daysLeft),
			'remaining' => round(self::remaining($docDate !== '' ? $docDate : null, $end, $today), 4),
			'amount' => isset($doc['amount']) && is_numeric($doc['amount']) ? (float)$doc['amount'] : null,
			'currency' => $doc['currency'] ?? null,
			'superseded' => false,
		];
	}

	/**
	 * @return array{items:list<array>,counts:array<string,int>,next:?array,tracked:int,superseded:int}
	 */
	public static function analyze(array $docs, string $today, array $opts = []): array {
		$items = [];
		foreach ($docs as $d) {
			$it = self::item($d, $today);
			if ($it !== null && ($it['status'] !== 'expired' || ($opts['includeExpired'] ?? true))) {
				$items[] = $it;
			}
		}
		// same kind and sender twice (an old ID next to the new one): only the furthest expiry is current
		$groups = [];
		foreach ($items as $i => $it) {
			$groups[$it['category'] . '|' . Text::lower(trim((string)($it['correspondent'] ?? $it['title'])))][] = $i;
		}
		$superseded = 0;
		foreach ($groups as $idxs) {
			if (count($idxs) < 2) {
				continue;
			}
			usort($idxs, fn ($a, $b) => strcmp($items[$a]['end'], $items[$b]['end']));
			for ($k = 0; $k < count($idxs) - 1; $k++) {
				$items[$idxs[$k]]['superseded'] = true;
				$superseded++;
			}
		}
		$live = array_values(array_filter($items, fn ($it) => !$it['superseded']));
		usort($live, fn ($a, $b) => ($a['status'] === 'expired') <=> ($b['status'] === 'expired') ?: ($a['status'] === 'expired' ? $b['daysLeft'] <=> $a['daysLeft'] : $a['daysLeft'] <=> $b['daysLeft']));
		$counts = ['ok' => 0, 'soon' => 0, 'critical' => 0, 'expired' => 0];
		foreach ($live as $it) {
			$counts[$it['status']]++;
		}
		$next = null;
		foreach ($live as $it) {
			if ($it['status'] !== 'expired') {
				$next = $it;
				break;
			}
		}
		$old = array_values(array_filter($items, fn ($it) => $it['superseded']));
		return ['items' => array_merge($live, $old), 'counts' => $counts, 'next' => $next, 'tracked' => count($live), 'superseded' => $superseded];
	}
}
