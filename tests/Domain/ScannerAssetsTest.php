<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\ScannerAssets;
use OCA\Paperflow\Tests\TestCase;

class ScannerAssetsTest extends TestCase {
	public function testScannerChangesInvalidateTheCacheAtTheSameAppVersion(): void {
		$file = tempnam(sys_get_temp_dir(), 'pf-scan-version-');
		try {
			file_put_contents($file, 'first');
			$first = ScannerAssets::version('0.12.0', $file);
			$this->assertSame($first, ScannerAssets::version('0.12.0', $file));
			file_put_contents($file, 'second');
			$this->assertTrue($first !== ScannerAssets::version('0.12.0', $file));
			$this->assertTrue(ScannerAssets::version('0.12.0', $file) !== ScannerAssets::version('0.12.1', $file));
		} finally { unlink($file); }
	}
}
