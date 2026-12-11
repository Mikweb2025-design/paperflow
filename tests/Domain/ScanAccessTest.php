<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Domain;
use OCA\Paperflow\Domain\ScanAccess;
use OCA\Paperflow\Tests\TestCase;
class ScanAccessTest extends TestCase {
	public function testOnlySafePhoneDestinationsAreEncoded(): void {
		foreach (['https://192.0.2.2:18443/apps/paperflow/scan', 'https://cloud.example.test/nextcloud/index.php/apps/paperflow/scan'] as $url) {
			$this->assertSame($url, ScanAccess::url($url));
		}
		foreach (['', 'http://192.0.2.2/apps/paperflow/scan', 'https://localhost/apps/paperflow/scan', 'https://127.0.0.1/apps/paperflow/scan', 'https://[::1]/apps/paperflow/scan', 'https://user:secret@example.test/apps/paperflow/scan', 'https://example.test/apps/paperflow/scan?token=secret', 'https://example.test/apps/paperflow/scan#secret', "https://example.test/apps/paperflow/scan\n", 'https://example.test/apps/paperflow/', str_repeat('x', 513), 'https://example.test:999999/apps/paperflow/scan'] as $url) {
			$this->assertNull(ScanAccess::url($url));
		}
	}
}
