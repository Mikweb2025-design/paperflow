<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */

namespace OCA\Paperflow\Domain;

final class ScannerAssets {
	/** The scanner shell must change when its source changes, even in a local preview. */
	public static function version(string $appVersion, string $scannerPath): string {
		$hash = hash_file('sha256', $scannerPath);
		if ($hash === false) { throw new \RuntimeException('scanner_asset'); }
		return $appVersion . '-' . substr($hash, 0, 12);
	}
}
