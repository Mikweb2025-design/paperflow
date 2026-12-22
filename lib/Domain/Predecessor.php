<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Finds the previous version of a letter in the documents of the same sender: same contract, policy, meter or customer
 * number and alike text, the most recent one before it. Conservative: a different contract number, two contracts that fit
 * equally well, shop receipts or a text that has too little in common give no predecessor at all.
 *
 * Document: {id, type, date, signature (Duplicates), refs (Cancellation::references), amount?, invoiceNo?}
 */
final class Predecessor {
	/** the closest letter counts, not the most similar one: everything this close to the best likeness is "alike" */
	private const BAND = 0.12;
	/** without one of these numbers a purchase next to another purchase is not a new version */
	private const SINGLE = ['receipt', 'warranty', 'medical'];
	private const STRONG = ['contract', 'policy', 'meter'];

	/** @param array<string,string> $refs @return array<string,string> kind => comparable number (OCR-safe, without the phone number) */
	public static function refs(array $refs): array {
		$out = [];
		foreach (['contract', 'policy', 'meter', 'customer'] as $k) {
			$v = strtr(strtoupper((string)preg_replace('/[^a-z0-9]/i', '', (string)($refs[$k] ?? ''))), ['O' => '0', 'I' => '1', 'L' => '1', 'S' => '5', 'B' => '8']);
			if (strlen($v) >= 4) {
				$out[$k] = $v;
			}
		}
		return $out;
	}

	/** @return ?array{tier:int,sim:float,shared:list<string>} null: not versions of the same letter */
	public static function compare(array $doc, array $old): ?array {
		if (($doc['id'] ?? null) === ($old['id'] ?? null) || empty($doc['date']) || empty($old['date'])) {
			return null;
		}
		$gap = Dates::diffDays((string)$old['date'], (string)$doc['date']);
		if ($gap < 6) {
			return null; // the same letter again, an annex, a reminder of the day after
		}
		$ra = self::refs((array)($doc['refs'] ?? []));
		$rb = self::refs((array)($old['refs'] ?? []));
		$shared = array_keys(array_intersect_assoc($ra, $rb));
		$differ = array_keys(array_diff_key(array_intersect_key($ra, $rb), array_flip($shared)));
		$strong = array_intersect($shared, self::STRONG) !== [];
		if ($differ !== [] && !$strong) {
			return null; // another contract or another customer
		}
		$na = strtolower(trim((string)($doc['invoiceNo'] ?? '')));
		if ($na !== '' && $na === strtolower(trim((string)($old['invoiceNo'] ?? ''))) && ($doc['amount'] ?? null) !== null && ($doc['amount'] ?? null) === ($old['amount'] ?? null) && $gap < 120
			&& !in_array(self::refs(['contract' => $na])['contract'] ?? '', $ra, true)) {
			return null; // a reminder for the same bill
		}
		$sa = is_string($doc['signature'] ?? null) ? Duplicates::unpack($doc['signature']) : null;
		$sb = is_string($old['signature'] ?? null) ? Duplicates::unpack($old['signature']) : null;
		if ($sa === null || $sb === null) {
			return null;
		}
		$sim = Duplicates::similarity($sa, $sb);
		$tier = $strong ? 2 : (in_array('customer', $shared, true) ? 1 : 0);
		$ta = DocTypes::baseType($doc);
		$sameType = (string)($doc['type'] ?? '') === (string)($old['type'] ?? '');
		$min = match ($tier) {
			2 => $sameType ? 0.1 : 0.3,
			1 => $ta === 'invoice' ? 0.35 : 0.2,
			default => in_array($ta, ['invoice', 'letter', 'other'], true) ? 0.55 : 0.45,
		};
		if ($sim < $min || (!$sameType && $tier < 2) || ($tier < 2 && in_array($ta, self::SINGLE, true)) || $gap > ($tier === 2 ? 2200 : 800)) {
			return null;
		}
		return ['tier' => $tier, 'sim' => round($sim, 3), 'shared' => $shared];
	}

	/**
	 * @param list<array> $others documents of the same sender (any order)
	 * @return array{id:int|string|null,why:string,sim:float,shared:list<string>,sameType:bool} why: match | none | ambiguous
	 */
	public static function find(array $doc, array $others): array {
		$hits = [];
		foreach ($others as $o) {
			$r = self::compare($doc, $o);
			if ($r !== null) {
				$hits[] = $r + ['doc' => $o];
			}
		}
		$none = ['id' => null, 'why' => 'none', 'sim' => 0.0, 'shared' => [], 'sameType' => false];
		if ($hits === []) {
			return $none;
		}
		$tier = max(array_column($hits, 'tier'));
		$hits = array_values(array_filter($hits, static fn ($h) => $h['tier'] === $tier));
		$best = max(array_column($hits, 'sim'));
		$hits = array_values(array_filter($hits, static fn ($h) => $h['sim'] >= $best - self::BAND));
		usort($hits, static fn ($a, $b) => strcmp((string)$b['doc']['date'], (string)$a['doc']['date']) ?: $b['sim'] <=> $a['sim'] ?: $b['doc']['id'] <=> $a['doc']['id']);
		if ($tier < 2) {
			// the letter does not name its contract, but the ones before it belong to different contracts, or two different ones came the same day
			$seen = [];
			foreach ($hits as $h) {
				foreach (array_intersect_key(self::refs((array)($h['doc']['refs'] ?? [])), array_flip(self::STRONG)) as $k => $v) {
					$seen[$k][$v] = true;
				}
			}
			$twin = isset($hits[1]) && $hits[1]['doc']['date'] === $hits[0]['doc']['date'] && ($hits[1]['doc']['amount'] ?? null) !== ($hits[0]['doc']['amount'] ?? null);
			if ($twin || array_filter($seen, static fn ($v) => count($v) > 1) !== []) {
				return ['why' => 'ambiguous'] + $none;
			}
		}
		$h = $hits[0];
		return ['id' => $h['doc']['id'], 'why' => 'match', 'sim' => $h['sim'], 'shared' => $h['shared'], 'sameType' => (string)($h['doc']['type'] ?? '') === (string)($doc['type'] ?? '')];
	}
}
