<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Reads the JSON an AI model returns for a document and keeps only values that look valid. */
final class AiReply {
	public static function parse(string $raw): array {
		if (preg_match('/\{.*\}/s', $raw, $m) !== 1) {
			return [];
		}
		$j = json_decode($m[0], true);
		if (!is_array($j)) {
			return [];
		}
		$r = [];
		if (isset($j['type']) && is_string($j['type']) && DocTypes::valid($j['type'])) {
			$r['type'] = $j['type'];
		}
		if (!empty($j['correspondent']) && is_string($j['correspondent']) && mb_strlen(trim($j['correspondent'])) < 120) {
			$r['correspondent'] = trim($j['correspondent']);
		}
		foreach (['date', 'due'] as $k) {
			if (!empty($j[$k]) && is_string($j[$k]) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $j[$k]) === 1) {
				$r[$k] = $j[$k];
			}
		}
		if (isset($j['amount']) && is_numeric($j['amount'])) {
			$r['amount'] = (int)round((float)$j['amount'] * 100);
		}
		if (!empty($j['currency']) && is_string($j['currency']) && preg_match('/^[A-Z]{3}$/', $j['currency']) === 1) {
			$r['currency'] = $j['currency'];
		}
		if (!empty($j['title']) && is_string($j['title']) && mb_strlen(trim($j['title'])) < 120) {
			$r['title'] = trim($j['title']);
		}
		return $r;
	}
}
