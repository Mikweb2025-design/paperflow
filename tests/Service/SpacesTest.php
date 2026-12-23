<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Spaces;
use OCA\Paperflow\Tests\TestCase;

final class SpFakeSpaces extends SpaceStore {
	public array $spaces = [1 => ['id' => 1, 'owner' => 'alice', 'name' => 'Home', 'folder' => 'Paperflow/Spaces/Home']];
	public array $members = ['bob' => [1 => 'editor'], 'vic' => [1 => 'viewer']];
	public function __construct() {}
	public function get(int $id): ?array { return $this->spaces[$id] ?? null; }
	public function memberships(string $uid): array { return $this->members[$uid] ?? []; }
	public function members(int $spaceId): array {
		$out = [];
		foreach ($this->members as $uid => $spaces) {
			foreach ($spaces as $id => $role) {
				if ((int)$id === $spaceId) {
					$out[] = ['uid' => $uid, 'role' => $role];
				}
			}
		}
		return $out;
	}
}
final class SpFakeStore extends Store {
	/** 10 is shared, 11 personal */
	public array $owners = [10 => ['uid' => 'alice', 'spaceId' => 1], 11 => ['uid' => 'alice', 'spaceId' => null]];
	public array $asked = [];
	public function __construct() {}
	public function docOwner(int $id): ?array { return $this->owners[$id] ?? null; }
	public function getLog(string $uid, int $id): ?array { return $uid === 'alice' ? ['id' => $id] : null; }
	public function logDocId(int $logId): ?int { return [5 => 10, 6 => 11, 7 => 0][$logId] ?? null; }
	public function spaceDocs(string $me, array $spaceIds, array $f = [], int $limit = 1000): array {
		$this->asked[] = [$me, $spaceIds];
		return $spaceIds === [] ? [] : [['id' => 10, 'spaceId' => 1, 'date' => '2026-05-01']];
	}
}

class SpacesTest extends TestCase {
	private SpFakeStore $store;
	private SpFakeSpaces $spaces;

	private function service(bool $enabled = true): Spaces {
		$this->store = new SpFakeStore();
		$this->spaces = new SpFakeSpaces();
		$s = (new \ReflectionClass(Spaces::class))->newInstanceWithoutConstructor();
		(new \ReflectionProperty(Spaces::class, 'spaces'))->setValue($s, $this->spaces);
		(new \ReflectionProperty(Spaces::class, 'store'))->setValue($s, $this->store);
		$settings = new class ($enabled) extends \OCA\Paperflow\Service\Settings {
			public function __construct(private bool $on) {}
			public function spacesEnabled(): bool { return $this->on; }
		};
		(new \ReflectionProperty(Spaces::class, 'settings'))->setValue($s, $settings);
		return $s;
	}

	private function denied(callable $fn): bool {
		try {
			$fn();
			return false;
		} catch (\OCP\Files\NotFoundException) {
			return true;
		}
	}

	public function testAccessMatrix(): void {
		$s = $this->service();
		$this->assertSame('alice', $s->actor('alice', 11, true));
		$this->assertSame('alice', $s->actor('bob', 10, true), 'editor');
		$this->assertSame('alice', $s->actor('vic', 10, false), 'viewer reads');
		$this->assertTrue($this->denied(fn () => $s->actor('vic', 10, true)), 'viewer cannot write');
		$this->assertTrue($this->denied(fn () => $s->actor('bob', 11, false)), 'personal stays private');
		$this->assertTrue($this->denied(fn () => $s->actor('eve', 10, false)), 'not a member');
		$this->assertTrue($this->denied(fn () => $s->actor('bob', 99, false)), 'unknown id');
		unset($this->spaces->members['bob']);
		$this->assertTrue($this->denied(fn () => $s->actor('bob', 10, false)), 'removed member');
	}

	public function testUndoOfASharedDocument(): void {
		$s = $this->service();
		$this->assertSame('alice', $s->logActor('bob', 5));
		$this->assertTrue($this->denied(fn () => $s->logActor('bob', 6)), 'history of a personal document');
		$this->assertTrue($this->denied(fn () => $s->logActor('bob', 7)), 'a batch of someone else');
		$this->assertTrue($this->denied(fn () => $s->logActor('vic', 5)), 'viewer cannot undo');
	}

	public function testSharedDocumentsJoinTheOwnOnes(): void {
		$s = $this->service();
		$own = [['id' => 2, 'spaceId' => null, 'date' => '2026-06-01'], ['id' => 1, 'spaceId' => null, 'date' => '2026-01-01']];
		$all = $s->withShared('bob', $own);
		$this->assertSame([2, 10, 1], array_column($all, 'id'));
		$this->assertTrue($all[1]['shared']);
		$this->assertFalse($all[1]['readOnly']);
		$this->assertTrue($s->withShared('vic', [])[0]['readOnly']);
		$this->assertSame($own, $s->withShared('eve', $own), 'nobody else gets anything');
		$this->assertSame(['eve', []], end($this->store->asked));
	}

	public function testAdminSwitchHidesSpacesFromMembers(): void {
		$s = $this->service(false);
		$this->assertFalse($s->enabled());
		$this->assertSame([], $s->list('bob'), 'no spaces listed');
		$this->assertSame([], $s->sharedDocs('bob'), 'no shared documents');
		$this->assertTrue($this->denied(fn () => $s->actor('bob', 10, false)), 'a member loses access while spaces are off');
		$this->assertSame('alice', $s->actor('alice', 10, true), 'the owner keeps her own documents');
		$this->assertSame(['alice', 'bob', 'vic'], $s->recipients(1), 'reminders still know the circle');
		$this->assertSame([], $s->recipients(99), 'unknown space has no recipients');
	}
}
