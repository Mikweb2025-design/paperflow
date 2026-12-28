<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Spaces;
use OCA\Paperflow\Tests\TestCase;
use OCP\Files\Folder;

if (!interface_exists('OCP\\Share\\IShare')) {
	eval('namespace OCP\\Share; interface IShare { public const TYPE_USER = 0; public function getTarget(); public function setTarget($t); public function getSharedWith(); public function getPermissions(); public function setPermissions($p); public function setNode($n); public function setShareType($t); public function setSharedWith($w); public function setSharedBy($b); public function setShareOwner($o); }');
}
if (!interface_exists('OCP\\Share\\IManager')) {
	eval('namespace OCP\\Share; interface IManager { public function moveShare($share, $recipient); public function updateShare($share); public function createShare($share); public function newShare(); public function getSharesBy($uid, $type, $node = null, $reshares = false, $limit = 50); public function deleteShare($share); }');
}
if (!interface_exists('OCP\\IConfig')) {
	eval('namespace OCP; interface IConfig { public function getUserValue($u, $a, $k, $d = ""); public function getSystemValueString(string $k, string $d = ""); }');
}

final class SpacePlaceShare implements \OCP\Share\IShare {
	public function __construct(public string $target) {}
	public function getTarget() { return $this->target; }
	public function setTarget($t) { $this->target = $t; return $this; }
	public function getSharedWith() { return 'bob'; }
	public function getPermissions() { return 0; }
	public function setPermissions($p) { return $this; }
	public function setNode($n) { return $this; }
	public function setShareType($t) { return $this; }
	public function setSharedWith($w) { return $this; }
	public function setSharedBy($b) { return $this; }
	public function setShareOwner($o) { return $this; }
}

final class SpacePlaceConfig implements \OCP\IConfig {
	public function getUserValue($u, $a, $k, $d = '') { return $d; }
	public function getSystemValueString(string $k, string $d = '') { return $d; }
	public function getUserKeys($userId, $appName) { return []; }
	public function deleteUserValue($userId, $appName, $key) {}
}

class SpacePlaceManager implements \OCP\Share\IManager {
	public int $moved = 0;
	public function moveShare($share, $recipient) { $this->moved++; }
	public function updateShare($share) { return $share; }
	public function createShare($share) { return $share; }
	public function newShare() { return new SpacePlaceShare(''); }
	public function getSharesBy($uid, $type, $node = null, $reshares = false, $limit = 50) { return []; }
	public function deleteShare($share) {}
}

final class SpacePlaceSpaces extends \OCA\Paperflow\Db\SpaceStore {
	public function __construct() {}
	public function all(): array {
		return [['id' => 1, 'owner' => 'alice', 'name' => 'Home', 'folder' => 'Paperflow/Spaces/Home']];
	}
	public function members(int $spaceId): array {
		return [['uid' => 'bob', 'role' => 'editor'], ['uid' => 'vic', 'role' => 'viewer']];
	}
}

final class SpacePlaceShares extends SpacePlaceManager {
	public array $shares = [];
	public function __construct(array $shares) { $this->shares = $shares; }
	public function getSharesBy($uid, $type, $node = null, $reshares = false, $limit = 50) {
		return $this->shares;
	}
}

/** issue #39: a received space folder is moved to Paperflow/Spaces, a folder the member moved is left alone */
class SpacePlaceTest extends TestCase {
	public function testOnlyTheDefaultPlaceIsChanged(): void {
		require_once __DIR__ . '/DismissTest.php';
		foreach (['/Home' => '/Paperflow/Spaces/Home (2)', '/Family/Home' => '/Family/Home', '/Paperflow/Spaces/Home' => '/Paperflow/Spaces/Home', '/Home.txt' => '/Paperflow/Spaces/Home.txt'] as $from => $want) {
			$tree = new DismissTree();
			$tree->file(1, 'Paperflow/Spaces/Home/x.pdf');
			$share = new SpacePlaceShare($from);
			$s = (new \ReflectionClass(Spaces::class))->newInstanceWithoutConstructor();
			$processor = new class($tree) extends Processor {
				public function __construct(private DismissTree $tree) {}
				public function ensureFolder(string $uid, string $rel, array &$created = []): Folder { return new DismissFolder($this->tree, $rel); }
			};
			$config = new SpacePlaceConfig();
			$manager = new SpacePlaceManager();
			foreach (['processor' => $processor, 'config' => $config, 'shares' => $manager] as $n => $v) {
				(new \ReflectionProperty(Spaces::class, $n))->setValue($s, $v);
			}
			(new \ReflectionMethod(Spaces::class, 'place'))->invoke($s, $share, 'bob');
			$this->assertSame($want, $share->target, $from);
			$this->assertSame($from === $want ? 0 : 1, $manager->moved);
		}
	}

	public function testExistingSharesAreMovedByTheRepairStepOnce(): void {
		require_once __DIR__ . '/DismissTest.php';
		$tree = new DismissTree();
		$tree->file(1, 'Paperflow/Spaces/Home/x.pdf');
		$moved = new SpacePlaceShare('/Home');
		$kept = new SpacePlaceShare('/Family/Home');
		$kept->setSharedWith('eve');
		$s = (new \ReflectionClass(Spaces::class))->newInstanceWithoutConstructor();
		$processor = new class($tree) extends Processor {
			public function __construct(private DismissTree $tree) {}
			public function userFolder(string $uid): Folder { return new DismissFolder($this->tree); }
			public function ensureFolder(string $uid, string $rel, array &$created = []): Folder { return new DismissFolder($this->tree, $rel); }
		};
		$settings = new class extends \OCA\Paperflow\Service\Settings {
			public function __construct() {}
			public function spacesEnabled(): bool { return true; }
		};
		$spaces = new SpacePlaceSpaces();
		$manager = new SpacePlaceShares([$moved, $kept]);
		foreach (['spaces' => $spaces, 'processor' => $processor, 'config' => new SpacePlaceConfig(), 'shares' => $manager, 'settings' => $settings] as $n => $v) {
			(new \ReflectionProperty(Spaces::class, $n))->setValue($s, $v);
		}
		$this->assertSame(1, $s->placeAll());
		$this->assertSame('/Paperflow/Spaces/Home (2)', $moved->target);
		$this->assertSame('/Family/Home', $kept->target);
		$this->assertSame(1, $manager->moved);
		$this->assertSame(0, $s->placeAll(), 'already placed shares are left alone');
	}
}
