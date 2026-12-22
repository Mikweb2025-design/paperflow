<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\SpaceRules;
use OCA\Paperflow\Tests\TestCase;

class SpaceRulesTest extends TestCase {
	public function testWhoseDataARequestWorksOn(): void {
		$space = ['owner' => 'alice'];
		$shared = ['uid' => 'alice', 'spaceId' => 1];
		$personal = ['uid' => 'alice', 'spaceId' => null];
		$this->assertSame('alice', SpaceRules::actor('alice', $personal, null, null, true), 'own document');
		$this->assertSame('alice', SpaceRules::actor('bob', $shared, $space, 'editor', true), 'editor writes');
		$this->assertSame('alice', SpaceRules::actor('bob', $shared, $space, 'viewer', false), 'viewer reads');
		$this->assertNull(SpaceRules::actor('bob', $shared, $space, 'viewer', true), 'viewer never writes');
		$this->assertNull(SpaceRules::actor('carol', $shared, $space, null, false), 'not a member');
		$this->assertNull(SpaceRules::actor('bob', $personal, $space, 'editor', false), 'personal documents stay private');
		$this->assertNull(SpaceRules::actor('bob', ['uid' => 'dave', 'spaceId' => 1], $space, 'editor', false), 'the space must belong to the document owner');
		$this->assertNull(SpaceRules::actor('bob', null, null, null, false), 'no document');
		$this->assertNull(SpaceRules::actor('', $shared, $space, 'editor', false), 'no user');
	}

	public function testPathInsideASpace(): void {
		$folders = [3 => 'Paperflow/Spaces/Home', 4 => 'Paperflow/Spaces/Home 2'];
		$this->assertSame(3, SpaceRules::spaceOfPath('/Paperflow/Spaces/Home/Inbox/a.pdf', $folders));
		$this->assertSame(4, SpaceRules::spaceOfPath('Paperflow/Spaces/Home 2/Inbox/a.pdf', $folders));
		$this->assertNull(SpaceRules::spaceOfPath('/Paperflow/Inbox/a.pdf', $folders));
		$this->assertNull(SpaceRules::spaceOfPath('/Paperflow/Spaces/Homework/a.pdf', $folders), 'not a prefix match');
	}

	public function testSharedDocumentsAreFiledInsideTheSpace(): void {
		$mine = 'Paperflow/Archive/{year}/{type}';
		$s = 'Paperflow/Spaces/Home';
		$this->assertSame($s . '/Archive/{year}/{type}', SpaceRules::folderPattern($mine, $mine, $s));
		$this->assertSame($s . '/Archive/Haus/{year}', SpaceRules::folderPattern('Haus/{year}', $mine, $s), 'a rule folder');
		$this->assertSame($s . '/Archive/Car', SpaceRules::folderPattern('Paperflow/Archive/Car', $mine, $s), 'move to a folder of the archive');
		$this->assertSame($s . '/Archive/a', SpaceRules::folderPattern('../../a', $mine, $s), 'no way out');
		$this->assertSame($s . '/Archive', SpaceRules::folderPattern('Paperflow/Archive', $mine, $s));
	}
}
