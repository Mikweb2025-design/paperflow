<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\CaseStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Mail\MailStore;
use OCA\Paperflow\Service\Calendar;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Resets;
use OCA\Paperflow\Service\Shares;
use OCA\Paperflow\Tests\TestCase;

if (!interface_exists('OCP\\IConfig')) {
	eval('namespace OCP; interface IConfig { public function getUserKeys($userId, $appName); public function deleteUserValue($userId, $appName, $key); }');
}
if (!interface_exists('OCP\\IDBConnection')) {
	eval('namespace OCP; interface IDBConnection { public function beginTransaction(); public function commit(); public function rollBack(); }');
}

class ResetFakeStore extends Store {
	public array $wiped = [];
	public bool $fail = false;
	public function __construct(public array $refs = [], public array $ruleList = []) {}
	public function fileRefs(string $uid): array { return $this->refs; }
	/** like the real one: the log of a document is gone as soon as its file is */
	public ?ResetFakeProcessor $files = null;
	public function madeFolders(string $uid): array { return array_filter($this->files->nodes, static fn ($n) => $n->deleted) === [] ? ['/Paperflow/Archive/2026'] : []; }
	public function rules(string $uid): array { return $this->ruleList; }
	public function wipe(string $uid, array $tables): void {
		if ($this->fail) { throw new \RuntimeException('db down'); }
		$this->wiped[] = [$uid, $tables];
	}
}
class ResetFakeCases extends CaseStore {
	public function __construct(public array $items = [], public int $count = 0) {}
	public function countCases(string $uid): int { return $this->count; }
	public function allItems(string $uid): array { return $this->items; }
}
class ResetFakeMail extends MailStore {
	public function __construct(public int $accounts = 0) {}
	public function accounts(string $uid): array { return array_fill(0, $this->accounts, ['id' => 1]); }
}
class ResetFakeFile {
	public bool $deleted = false;
	public function __construct(public bool $fails = false) {}
}
class ResetFakeProcessor extends Processor {
	public array $thumbs = [];
	public array $cleared = [];
	public function clearFolders(string $uid, array $made, array $paths = []): int { $this->cleared[] = $made; return count($made); }
	public function __construct(public array $nodes = []) {}
	public function trashFile(string $uid, int $fileId): string {
		$n = $this->nodes[$fileId] ?? null;
		if ($n === null) { return 'missing'; }
		if ($n->fails) { return 'failed'; }
		$n->deleted = true;
		return 'trashed';
	}
	public function deleteThumb(int $id): void { $this->thumbs[] = $id; }
}
class ResetFakeCalendar extends Calendar {
	public array $deleted = [];
	public function __construct() {}
	public function delete(string $uid, string $uri): void { $this->deleted[] = $uri; }
}
class ResetFakeShares extends Shares {
	public array $revoked = [];
	public function __construct(public array $entries = []) {}
	public function all(string $uid): array { return $this->entries; }
	public function revoke(string $uid, string $token): bool { $this->revoked[] = $token; return true; }
}
class ResetFakeConfig implements \OCP\IConfig {
	public array $deleted = [];
	public function __construct(public array $keys = []) {}
	public function getUserKeys($userId, $appName) { return $this->keys; }
	public function deleteUserValue($userId, $appName, $key) { $this->deleted[] = $key; }
}
class ResetFakeDb implements \OCP\IDBConnection {
	public array $log = [];
	public function beginTransaction() { $this->log[] = 'begin'; }
	public function commit() { $this->log[] = 'commit'; }
	public function rollBack() { $this->log[] = 'rollback'; }
}
class ResetFakeLogger implements \Psr\Log\LoggerInterface {
	public function emergency(string|\Stringable $message, array $context = []): void {}
	public function alert(string|\Stringable $message, array $context = []): void {}
	public function critical(string|\Stringable $message, array $context = []): void {}
	public function error(string|\Stringable $message, array $context = []): void {}
	public function warning(string|\Stringable $message, array $context = []): void {}
	public function notice(string|\Stringable $message, array $context = []): void {}
	public function info(string|\Stringable $message, array $context = []): void {}
	public function debug(string|\Stringable $message, array $context = []): void {}
}

class ResetsTest extends TestCase {
	private array $f = [];

	private function service(array $o = []): Resets {
		$this->f = [
			'store' => new ResetFakeStore($o['refs'] ?? [
				['id' => 1, 'fileId' => 101, 'calUri' => 'cal-1'], ['id' => 2, 'fileId' => 102, 'calUri' => null], ['id' => 3, 'fileId' => 0, 'calUri' => null],
			], $o['rules'] ?? [['id' => 1]]),
			'cases' => new ResetFakeCases($o['items'] ?? [7 => [['calUri' => 'cal-item'], ['calUri' => null]]], $o['cases'] ?? 2),
			'mail' => new ResetFakeMail($o['mail'] ?? 1),
			'processor' => new ResetFakeProcessor($o['nodes'] ?? [101 => new ResetFakeFile(), 102 => new ResetFakeFile()]),
			'calendar' => new ResetFakeCalendar(),
			'shares' => new ResetFakeShares($o['shares'] ?? [['token' => 'live'], ['token' => 'gone', 'revoked' => true], ['token' => 'old', 'expired' => true]]),
			'config' => new ResetFakeConfig($o['keys'] ?? ['lang', 'inbox', 'savings', 'shares']),
			'db' => new ResetFakeDb(),
		];
		$this->f['store']->files = $this->f['processor'];
		return new Resets($this->f['store'], $this->f['cases'], $this->f['mail'], $this->f['processor'], $this->f['calendar'], $this->f['shares'], $this->f['config'], $this->f['db'], new ResetFakeLogger());
	}

	public function testPreviewCountsWhatWouldGo(): void {
		$p = $this->service()->preview('alice');
		$this->assertSame(3, $p['docs']);
		$this->assertSame(2, $p['files'], 'a record without a file is not a file');
		$this->assertSame(2, $p['cases']);
		$this->assertSame(1, $p['rules']);
		$this->assertSame(1, $p['mailAccounts']);
		$this->assertSame(1, $p['links'], 'revoked and expired links are not open');
		$this->assertSame(2, $p['events']);
		$this->assertFalse($p['empty']);
		$this->assertSame('RESET', $p['token']);
		$this->assertSame([], $this->f['store']->wiped, 'a preview changes nothing');
	}

	public function testNothingHappensWithoutTheConfirmationWord(): void {
		foreach ([[], ['keepFiles' => false], ['confirm' => 'yes']] as $in) {
			$s = $this->service();
			try {
				$s->run('alice', $in);
				$this->assertTrue(false, 'must refuse');
			} catch (\InvalidArgumentException $e) {
				$this->assertSame('confirm', $e->getMessage());
			}
			$this->assertSame([], $this->f['store']->wiped);
			$this->assertSame([], $this->f['calendar']->deleted);
			$this->assertSame([], $this->f['shares']->revoked);
			$this->assertSame([], $this->f['config']->deleted);
			$this->assertFalse($this->f['processor']->nodes[101]->deleted);
		}
	}

	public function testDefaultKeepsTheSettingsAndTheFiles(): void {
		$s = $this->service();
		$r = $s->run('alice', ['confirm' => 'RESET']);
		$this->assertSame(3, $r['docs']);
		$this->assertSame(['trashed' => 0, 'missing' => 0, 'failed' => 0], $r['files']);
		$this->assertFalse($this->f['processor']->nodes[101]->deleted, 'files stay');
		$this->assertSame([], $this->f['processor']->cleared, 'and so do the folders');
		$this->assertFalse($this->f['processor']->nodes[102]->deleted);
		$this->assertSame([['alice', \OCA\Paperflow\Domain\Reset::tables(true)]], $this->f['store']->wiped);
		$this->assertSame(['savings', 'shares'], $this->f['config']->deleted, 'only learned values go, lang and inbox stay');
		$this->assertSame(['begin', 'commit'], $this->f['db']->log);
		$this->assertSame([1, 2, 3], $this->f['processor']->thumbs);
		$this->assertSame(['cal-1', 'cal-item'], $this->f['calendar']->deleted);
		$this->assertSame(2, $r['events']);
		$this->assertSame(['live', 'old'], $this->f['shares']->revoked, 'the open link is closed, the expired one cleaned up, the revoked one left alone');
		$this->assertSame(1, $r['links'], 'only the link that was open is counted');
	}

	public function testWithoutKeepingFilesTheyGoToTheTrashOneByOne(): void {
		$locked = new ResetFakeFile(true);
		$s = $this->service(['nodes' => [101 => new ResetFakeFile(), 102 => $locked]]);
		$r = $s->run('alice', ['confirm' => 'reset', 'keepFiles' => false]);
		$this->assertTrue($this->f['processor']->nodes[101]->deleted);
		$this->assertFalse($locked->deleted);
		$this->assertSame(['trashed' => 1, 'missing' => 0, 'failed' => 1], $r['files'], 'a file that cannot be removed is reported, the reset goes on');
		$this->assertSame([['/Paperflow/Archive/2026']], $this->f['processor']->cleared, 'read before the files and their log go (issue #35)');
		$this->assertSame(1, $r['folders']);
		$this->assertSame(1, count($this->f['store']->wiped));
	}

	public function testAFileThatIsAlreadyGoneIsCountedAsMissing(): void {
		$s = $this->service(['nodes' => [101 => new ResetFakeFile()]]);
		$r = $s->run('alice', ['confirm' => 'RESET', 'keepFiles' => false]);
		$this->assertSame(['trashed' => 1, 'missing' => 1, 'failed' => 0], $r['files'], 'document 3 has no file and is not counted at all');
	}

	public function testWithoutKeepingSettingsEverythingGoes(): void {
		$s = $this->service();
		$r = $s->run('alice', ['confirm' => 'RESET', 'keepSettings' => false]);
		$this->assertSame([['alice', \OCA\Paperflow\Domain\Reset::tables(false)]], $this->f['store']->wiped);
		$this->assertSame(['lang', 'inbox', 'savings', 'shares'], $this->f['config']->deleted);
		$this->assertFalse($r['keepSettings']);
		$this->assertTrue($r['keepFiles']);
	}

	public function testADatabaseErrorRollsBackAndKeepsTheSettings(): void {
		$s = $this->service();
		$this->f['store']->fail = true;
		try {
			$s->run('alice', ['confirm' => 'RESET', 'keepSettings' => false]);
			$this->assertTrue(false, 'must throw');
		} catch (\RuntimeException $e) {
			$this->assertSame('db down', $e->getMessage());
		}
		$this->assertSame(['begin', 'rollback'], $this->f['db']->log);
		$this->assertSame([], $this->f['config']->deleted, 'the settings are only deleted after the records');
	}

	public function testAnEmptyAccountIsReportedAsNothingToReset(): void {
		$s = $this->service(['refs' => [], 'rules' => [], 'items' => [], 'mail' => 0, 'shares' => [], 'cases' => 0]);
		$p = $s->preview('alice');
		$this->assertTrue($p['empty']);
		$this->assertSame(0, $p['docs']);
		$this->assertSame(0, $p['events']);
		$r = $s->run('alice', ['confirm' => 'RESET']);
		$this->assertSame(0, $r['docs']);
	}

	public function testTheStoreRefusesTablesOutsideTheReset(): void {
		$store = new class extends Store {
			public function __construct() {}
		};
		foreach (['oc_users', 'pf_docs; drop table x'] as $t) {
			try {
				$store->wipe('alice', [$t]);
				$this->assertTrue(false, 'must refuse ' . $t);
			} catch (\InvalidArgumentException $e) {
				$this->assertSame('table', $e->getMessage());
			}
		}
	}
}
