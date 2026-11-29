<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The per-user memory: correspondent directory (identifiers and aliases), per-correspondent statistics
 * (types, tags) and the two classifiers. Pure array transformations; the service persists the result.
 */
final class Learner {
	public const MAX_CORR = 500;

	public static function empty(): array {
		return ['directory' => [], 'corrStats' => [], 'typeModel' => null, 'corrModel' => null];
	}

	private static function find(array $dir, string $name): ?int {
		$k = Text::nameKey($name);
		foreach ($dir as $i => $c) {
			if ($c['name'] === $name || ($k !== '' && Text::nameKey($c['name']) === $k)) {
				return $i;
			}
		}
		return null;
	}

	private static function addUnique(array $list, array $add, int $cap): array {
		foreach ($add as $a) {
			if ($a !== '' && $a !== null && !in_array($a, $list, true)) {
				$list[] = $a;
			}
		}
		return array_slice($list, -$cap);
	}

	/** identifiers of a document: valid IBANs (not the user's), VAT ids, company domains */
	public static function identifiers(string $text, array $ownIbans = []): array {
		return [
			'ibans' => array_values(array_diff(array_column(Identifiers::ibans($text), 'iban'), $ownIbans)),
			'vats' => Identifiers::vatIds($text),
			'domains' => Identifiers::domains($text),
		];
	}

	/** remembers that a document with these identifiers came from $name; $alias = the name the detector had guessed */
	public static function rememberCorrespondent(array $dir, string $name, array $ids, ?string $alias = null): array {
		$name = trim($name);
		if ($name === '') {
			return $dir;
		}
		$i = self::find($dir, $name);
		if ($i === null) {
			$dir[] = ['name' => $name, 'ibans' => [], 'vats' => [], 'domains' => [], 'keys' => [], 'docs' => 0];
			$i = count($dir) - 1;
		}
		$c = $dir[$i];
		$c['ibans'] = self::addUnique($c['ibans'] ?? [], $ids['ibans'] ?? [], 6);
		$c['vats'] = self::addUnique($c['vats'] ?? [], $ids['vats'] ?? [], 4);
		$c['domains'] = self::addUnique($c['domains'] ?? [], $ids['domains'] ?? [], 4);
		if ($alias !== null && Text::nameKey($alias) !== '' && Text::nameKey($alias) !== Text::nameKey($name)) {
			$c['keys'] = self::addUnique($c['keys'] ?? [], [Text::nameKey($alias)], 10);
		}
		$c['docs'] = ($c['docs'] ?? 0) + 1;
		$dir[$i] = $c;
		// an identifier now confirmed for $name was wrongly attributed elsewhere: remove it there
		foreach ($dir as $j => $o) {
			if ($j === $i) {
				continue;
			}
			foreach (['ibans', 'vats', 'domains'] as $k) {
				$dir[$j][$k] = array_values(array_diff($o[$k] ?? [], $ids[$k] ?? []));
			}
			if ($alias !== null) {
				$dir[$j]['keys'] = array_values(array_diff($o['keys'] ?? [], [Text::nameKey($alias)]));
			}
		}
		if (count($dir) > self::MAX_CORR) {
			usort($dir, fn ($a, $b) => ($b['docs'] ?? 0) <=> ($a['docs'] ?? 0));
			$dir = array_slice($dir, 0, self::MAX_CORR);
		}
		return array_values($dir);
	}

	public static function stats(array $stats, ?string $corr, string $type, array $tags, int $sign = 1): array {
		if ($corr === null || trim($corr) === '') {
			return $stats;
		}
		$s = $stats[$corr] ?? ['docs' => 0, 'types' => [], 'tags' => []];
		$s['docs'] = max(0, $s['docs'] + $sign);
		$s['types'][$type] = max(0, ($s['types'][$type] ?? 0) + $sign);
		foreach ($tags as $t) {
			$s['tags'][$t] = max(0, ($s['tags'][$t] ?? 0) + $sign);
		}
		$s['types'] = array_filter($s['types']);
		$s['tags'] = array_filter($s['tags']);
		if ($s['docs'] === 0) {
			unset($stats[$corr]);
		} else {
			$stats[$corr] = $s;
		}
		return $stats;
	}

	/**
	 * learn from a confirmed document. $before = what the model knew about this document earlier (null if never learned),
	 * $after = the confirmed fields. Previously learned labels are removed first so a correction does not count twice.
	 */
	public static function learn(array $mem, string $text, ?array $before, array $after, array $ownIbans = [], bool $train = true): array {
		$tokens = Text::tokens($text);
		$type = Classifier::fromArray($mem['typeModel'] ?? null);
		$corr = Classifier::fromArray($mem['corrModel'] ?? null);
		if ($before !== null) {
			if (($before['trained'] ?? true) === true) {
				$type->untrain($tokens, (string)($before['type'] ?? ''));
				if (!empty($before['correspondent'])) {
					$corr->untrain($tokens, (string)$before['correspondent']);
				}
			}
			$mem['corrStats'] = self::stats($mem['corrStats'] ?? [], $before['correspondent'] ?? null, (string)($before['type'] ?? 'other'), $before['tags'] ?? [], -1);
		}
		// the classifiers learn only from what a person confirmed or corrected (no self-training on automatic filing)
		if ($train) {
			$type->train($tokens, (string)($after['type'] ?? 'other'));
		}
		if (!empty($after['correspondent'])) {
			if ($train) {
				$corr->train($tokens, (string)$after['correspondent']);
			}
			$mem['directory'] = self::rememberCorrespondent($mem['directory'] ?? [], (string)$after['correspondent'], self::identifiers($text, $ownIbans), $after['detectedCorrespondent'] ?? null);
		}
		$mem['corrStats'] = self::stats($mem['corrStats'] ?? [], $after['correspondent'] ?? null, (string)($after['type'] ?? 'other'), $after['tags'] ?? [], 1);
		$mem['typeModel'] = $type->toArray();
		$mem['corrModel'] = $corr->toArray();
		return $mem;
	}

	/** removes what learn() added for a document (undo of a filing, document deleted) */
	public static function forget(array $mem, string $text, array $snapshot): array {
		$tokens = Text::tokens($text);
		$type = Classifier::fromArray($mem['typeModel'] ?? null);
		$corr = Classifier::fromArray($mem['corrModel'] ?? null);
		if (($snapshot['trained'] ?? true) === true) {
			$type->untrain($tokens, (string)($snapshot['type'] ?? ''));
			if (!empty($snapshot['correspondent'])) {
				$corr->untrain($tokens, (string)$snapshot['correspondent']);
			}
		}
		$mem['corrStats'] = self::stats($mem['corrStats'] ?? [], $snapshot['correspondent'] ?? null, (string)($snapshot['type'] ?? 'other'), $snapshot['tags'] ?? [], -1);
		$mem['typeModel'] = $type->toArray();
		$mem['corrModel'] = $corr->toArray();
		return $mem;
	}
}
