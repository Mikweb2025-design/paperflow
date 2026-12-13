<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

/** extra folders that are watched like the inbox: clean, unique, never the inbox itself, never the whole account */
class WatchFoldersTest extends TestCase {
	public function testListFromTextOrArray(): void {
		$this->assertSame(['Scans/Family', 'Mail'], Settings::cleanFolders("Scans/Family\r\n\n /Mail/ \n", 'Paperflow/Inbox'));
		$this->assertSame(['A', 'B/C'], Settings::cleanFolders(['A', 'B//C', 'A'], ''));
	}

	public function testNeverInboxRootOrParentTricks(): void {
		$this->assertSame(['x', 'Other'], Settings::cleanFolders(['Paperflow/Inbox', '/', '', '../x/..', 'Other', '.'], 'Paperflow/Inbox'));
		$this->assertSame(['x'], Settings::cleanFolders(['../x'], ''), 'no way out of the folder tree');
	}

	public function testAtMostTwenty(): void {
		$many = array_map(fn ($i) => 'F' . $i, range(1, 40));
		$this->assertSame(20, count(Settings::cleanFolders($many, '')));
	}

	public function testNonListIsEmpty(): void {
		$this->assertSame([], Settings::cleanFolders(null, ''));
		$this->assertSame([], Settings::cleanFolders(42, ''));
	}
}
