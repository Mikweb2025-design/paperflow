<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Domain;

/** An administrator-configured phone link must never encode credentials or an insecure scanner origin. */
final class ScanAccess {
	public static function url(string $value): ?string {
		if ($value === '' || strlen($value) > 512 || preg_match('/[\x00-\x20]/', $value)) { return null; }
		$p = parse_url($value);
		if (!is_array($p) || ($p['scheme'] ?? '') !== 'https' || empty($p['host']) || isset($p['user']) || isset($p['pass']) || isset($p['query']) || isset($p['fragment'])) { return null; }
		if (!str_ends_with($p['path'] ?? '', '/apps/paperflow/scan') || in_array(strtolower($p['host']), ['localhost', '127.0.0.1', '[::1]'], true)) { return null; }
		return $value;
	}
}
