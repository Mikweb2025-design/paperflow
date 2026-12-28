<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;
use OCP\Files\Folder;
use OCP\Files\Node;

require_once __DIR__ . '/DismissTest.php';
require_once __DIR__ . '/OcrArchiveNameTest.php';

final class RelocateStore extends DismissStore {
	public function getLog(string $uid, int $id): ?array {
		[$docId, $kind, $entries] = $this->logs[$id - 1];
		return ['id' => $id, 'docId' => $docId, 'kind' => $kind, 'entries' => $entries, 'undone' => null];
	}
	public function markUndone(string $uid, int $id, int $now): void {}
}

/** issue #37: a changed folder pattern is applied to what is already filed */
class RelocateTest extends TestCase {
	private function make(DismissTree $tree, RelocateStore $store): Processor {
		$settings = new class extends Settings {
			public function __construct() {}
			public function lang(string $uid): string { return 'en'; }
			public function folderPattern(string $uid): string { return 'Paperflow/Archive/{correspondent}/{year}'; }
			public function customTypes(string $uid): array { return []; }
			public function inbox(string $uid): string { return 'Paperflow/Inbox'; }
			public function inboxes(string $uid): array { return ['Paperflow/Inbox']; }
			public function spaceFolders(string $uid): array { return []; }
		};
		return new class($tree, $store, $settings) extends Processor {
			public function __construct(private DismissTree $tree, Store $store, Settings $settings) {
				foreach (['store' => $store, 'settings' => $settings, 'time' => new ArchiveNameClock(), 'logger' => new ArchiveNameLogger()] as $n => $v) {
					(new \ReflectionProperty(Processor::class, $n))->setValue($this, $v);
				}
			}
			public function userFolder(string $uid): Folder { return new DismissFolder($this->tree); }
			public function nodeById(string $uid, int $fileId): ?Node { return $this->tree->files[$fileId] ?? null; }
			public function present(?array $doc): ?array { return $doc; }
		};
	}

	private static function doc(int $id, string $path, string $status = 'filed', array $fields = []): array {
		return ['id' => $id, 'fileId' => $id, 'name' => basename($path), 'path' => '/' . $path, 'status' => $status, 'fields' => $fields,
			'type' => 'invoice', 'correspondent' => 'Acme', 'date' => '2025-03-04', 'subcategory' => null, 'spaceId' => null, 'created' => 1700000000, 'tags' => []];
	}

	private function setUp3(): array {
		$tree = new DismissTree();
		$tree->file(1, 'Paperflow/Archive/2025/Acme/a.pdf');
		$tree->file(2, 'Paperflow/Archive/Acme/2025/b.pdf');
		$tree->file(3, 'Paperflow/Inbox/c.pdf');
		$tree->file(4, 'Paperflow/Archive/Taxes/d.pdf');
		$tree->file(5, 'Paperflow/Archive/Acme/2025/a.pdf');
		$store = new RelocateStore([1 => self::doc(1, 'Paperflow/Archive/2025/Acme/a.pdf'), 2 => self::doc(2, 'Paperflow/Archive/Acme/2025/b.pdf'),
			3 => self::doc(3, 'Paperflow/Inbox/c.pdf', 'review'), 4 => self::doc(4, 'Paperflow/Archive/Taxes/d.pdf', 'filed', ['ruleFolder' => 'Paperflow/Archive/Taxes'])]);
		return [$tree, $store, $this->make($tree, $store)];
	}

	public function testOnlyMisplacedFiledDocumentsAreListedAndNothingMovesInThePreview(): void {
		[$tree, , $p] = $this->setUp3();
		$r = $p->relocatePreview('alice');
		$this->assertSame(1, $r['count'], 'in place, in review and a rule folder are left alone');
		$this->assertSame('/Paperflow/Archive/Acme/2025/a.pdf', $r['sample'][0]['to']);
		$this->assertSame('Paperflow/Archive/2025/Acme/a.pdf', $tree->files[1]->path);
	}

	public function testMovesNeverOverwriteRemovesEmptyFoldersAndCanBeUndone(): void {
		[$tree, $store, $p] = $this->setUp3();
		$r = $p->relocate('alice');
		$this->assertSame(1, $r['moved']);
		$this->assertSame(0, $r['left']);
		$this->assertSame('Paperflow/Archive/Acme/2025/a (2).pdf', $tree->files[1]->path);
		$this->assertSame('/Paperflow/Archive/Acme/2025/a (2).pdf', $store->docs[1]['path']);
		$this->assertTrue(!isset($tree->folders['Paperflow/Archive/2025/Acme']) && !isset($tree->folders['Paperflow/Archive/2025']), 'the old folders are gone');
		$this->assertTrue(isset($tree->folders['Paperflow/Archive']), 'the archive stays');
		$this->assertSame(0, $p->relocatePreview('alice')['count']);
		$p->undo('alice', $r['logId']);
		$this->assertSame('Paperflow/Archive/2025/Acme/a.pdf', $tree->files[1]->path);
	}
}
