<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Phase 2 of shared spaces (issue #30): learn, per sender and per document type, whether confirmed documents
 * ended up personal or in a shared space. Pure counts; Service\Processor keeps them in the owner's personal
 * memory (scopeStats) whatever scope the document was confirmed in, and asks here where the next one belongs.
 *
 * Stats shape: ['corr' => [nameKey => ['personal' => n, 'spaces' => [spaceId => n]]],
 *               'type' => [type    => same]]
 * A suggestion is confident from 3 samples with at least 80% in one scope (the sender's own numbers first,
 * the type's numbers when the sender is new).
 */
final class ScopeLearn {
	public const MIN_SAMPLES = 3;
	public const MIN_SHARE = 0.8;

	/** @return array{corr:array,type:array} */
	public static function empty(): array {
		return ['corr' => [], 'type' => []];
	}

	private static function bump(array $entry, ?int $spaceId, int $sign): array {
		if ($spaceId === null || $spaceId === 0) {
			$entry['personal'] = max(0, ($entry['personal'] ?? 0) + $sign);
		} else {
			$entry['spaces'] = $entry['spaces'] ?? [];
			$entry['spaces'][$spaceId] = max(0, ($entry['spaces'][$spaceId] ?? 0) + $sign);
			$entry['spaces'] = array_filter($entry['spaces']);
		}
		return $entry;
	}

	private static function total(array $entry): int {
		return (int)($entry['personal'] ?? 0) + array_sum($entry['spaces'] ?? []);
	}

	/**
	 * records one confirmed document (sign -1 undoes it). $spaceId null = personal.
	 * @param array{corr?:array,type?:array} $stats
	 */
	public static function record(array $stats, ?string $corr, string $type, ?int $spaceId, int $sign = 1): array {
		$stats += self::empty();
		$key = $corr !== null && trim($corr) !== '' ? Text::nameKey($corr) : '';
		if ($key !== '') {
			$e = self::bump($stats['corr'][$key] ?? ['personal' => 0, 'spaces' => []], $spaceId, $sign);
			if (self::total($e) === 0) {
				unset($stats['corr'][$key]);
			} else {
				$stats['corr'][$key] = $e;
			}
		}
		if ($type !== '') {
			$e = self::bump($stats['type'][$type] ?? ['personal' => 0, 'spaces' => []], $spaceId, $sign);
			if (self::total($e) === 0) {
				unset($stats['type'][$type]);
			} else {
				$stats['type'][$type] = $e;
			}
		}
		return $stats;
	}

	/**
	 * may a document move into a space without asking? Only on what is known about this very sender: "invoices are
	 * usually shared" must never put the letter of a new sender in front of other people.
	 */
	public static function routes(?array $suggest): bool {
		return $suggest !== null && $suggest['confident'] && $suggest['spaceId'] !== null && $suggest['from'] === 'correspondent';
	}

	/**
	 * where the next document of this sender/type most likely belongs.
	 * @return array{spaceId:?int,share:float,samples:int,confident:bool,from:string}|null null = no idea yet
	 */
	public static function suggest(array $stats, ?string $corr, string $type): ?array {
		$key = $corr !== null && trim($corr) !== '' ? Text::nameKey($corr) : '';
		$fromCorr = $key !== '' ? ($stats['corr'][$key] ?? null) : null;
		if ($fromCorr !== null && self::total($fromCorr) >= self::MIN_SAMPLES) {
			$entry = $fromCorr;
			$from = 'correspondent';
		} else {
			$entry = $stats['type'][$type] ?? $fromCorr;
			$from = $entry === $fromCorr && $fromCorr !== null ? 'correspondent' : 'type';
		}
		// fewer than two samples is not even a suggestion: the document then simply follows the usual flow
		if ($entry === null || self::total($entry) < 2) {
			return null;
		}
		$samples = self::total($entry);
		$bestSpace = null;
		$best = (int)($entry['personal'] ?? 0);
		foreach (($entry['spaces'] ?? []) as $id => $n) {
			if ((int)$n > $best) {
				$best = (int)$n;
				$bestSpace = (int)$id;
			}
		}
		$share = $samples > 0 ? $best / $samples : 0.0;
		return ['spaceId' => $bestSpace, 'share' => $share, 'samples' => $samples,
			'confident' => $samples >= self::MIN_SAMPLES && $share >= self::MIN_SHARE, 'from' => $from];
	}
}
