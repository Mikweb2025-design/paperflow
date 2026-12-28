<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\Node;

/** a tiny user folder: paths -> nodes */
final class DismissTree {
	/** @var array<int,DismissFile> */
	public array $files = [];
	public array $folders = ['' => true];
	public function file(int $id, string $path): DismissFile {
		$p = '';
		foreach (array_slice(explode('/', $path), 0, -1) as $s) {
			$p = ltrim($p . '/' . $s, '/');
			$this->folders[$p] = true;
		}
		return $this->files[$id] = new DismissFile($this, $id, $path);
	}
}
final class DismissFile implements File {
	public function __construct(private DismissTree $tree, private int $id, public string $path) {}
	public function getId(): int { return $this->id; }
	public function getName(): string { return basename($this->path); }
	public function getPath(): string { return '/' . $this->path; }
	public function move(string $target): self { $this->path = ltrim($target, '/'); return $this; }
}
final class DismissFolder implements Folder {
	public function __construct(private DismissTree $tree, private string $path = '') {}
	private function child(string $n): string { return ltrim($this->path . '/' . $n, '/'); }
	public function getPath(): string { return '/' . $this->path; }
	public function getRelativePath(string $p): string { return $p; }
	public function nodeExists(string $n): bool {
		$p = $this->child($n);
		return isset($this->tree->folders[$p]) || array_filter($this->tree->files, fn ($f) => $f->path === $p) !== [];
	}
	public function get(string $n): Node {
		$p = $this->child($n);
		if (isset($this->tree->folders[$p])) { return new self($this->tree, $p); }
		foreach ($this->tree->files as $f) { if ($f->path === $p) { return $f; } }
		throw new \OCP\Files\NotFoundException($p);
	}
	public function getDirectoryListing(): array {
		$in = fn (string $p) => $p !== $this->path && $p !== '' && dirname($p) === ($this->path === '' ? '.' : $this->path);
		return array_merge(array_values(array_filter(array_keys($this->tree->folders), $in)), array_values(array_filter($this->tree->files, fn ($f) => $in($f->path))));
	}
	public function delete(): void { unset($this->tree->folders[$this->path]); }
	public function newFolder(string $n): self { $this->tree->folders[$this->child($n)] = true; return new self($this->tree, $this->child($n)); }
}
class DismissStore extends Store {
	public array $logs = [];
	public function __construct(public array $docs) {}
	public function getDoc(string $uid, int $id): ?array { return $this->docs[$id] ?? null; }
	public function updateDoc(string $uid, int $id, array $d): void { $this->docs[$id] = array_replace($this->docs[$id], $d); }
	public function docs(string $uid, array $f = [], int $limit = 1000): array {
		return array_values(array_filter($this->docs, fn ($d) => in_array($d['status'], (array)$f['status'], true)));
	}
	public function addLog(string $uid, int $docId, string $kind, array $entries, int $now, ?string $actor = null): int { $this->logs[] = [$docId, $kind, $entries]; return count($this->logs); }
}

/** issue #31: a dismissed document must not stay in the inbox */
class DismissTest extends TestCase {
	private function make(DismissTree $tree, DismissStore $store): Processor {
		$settings = new class extends Settings {
			public function __construct() {}
			public function inbox(string $uid): string { return 'Paperflow/Inbox'; }
			public function spaceFolders(string $uid): array { return [1 => 'Paperflow/Spaces/Home']; }
			public function spacesEnabled(): bool { return true; }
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

	private static function doc(int $id, string $path, string $status = 'review'): array {
		return ['id' => $id, 'fileId' => $id, 'name' => basename($path), 'path' => '/' . $path, 'status' => $status, 'fields' => []];
	}

	public function testNoDocumentMovesTheFileOutOfTheInbox(): void {
		require_once __DIR__ . '/OcrArchiveNameTest.php';
		$tree = new DismissTree();
		$tree->file(1, 'Paperflow/Inbox/photo.jpg');
		$tree->file(9, 'Paperflow/Removed/photo.jpg');
		$store = new DismissStore([1 => self::doc(1, 'Paperflow/Inbox/photo.jpg')]);
		$out = $this->make($tree, $store)->ignore('alice', 1);
		$this->assertSame('ignored', $store->docs[1]['status']);
		$this->assertSame('Paperflow/Removed/photo (2).jpg', $tree->files[1]->path, 'moved, nothing overwritten');
		$this->assertSame('/Paperflow/Inbox/photo.jpg', $store->docs[1]['fields']['retiredFrom']);
		$this->assertSame(1, $out['logId']);
		$ops = array_column($store->logs[0][2], 'op');
		$this->assertContains('move', $ops, 'undo can bring it back');
		$this->assertContains('status', $ops);
	}

	public function testFilesElsewhereStayWhereTheyAre(): void {
		require_once __DIR__ . '/OcrArchiveNameTest.php';
		$tree = new DismissTree();
		$tree->file(2, 'Scans/Family/a.pdf');
		$tree->file(3, 'Paperflow/Archive/2026/b.pdf');
		$store = new DismissStore([2 => self::doc(2, 'Scans/Family/a.pdf'), 3 => self::doc(3, 'Paperflow/Archive/2026/b.pdf', 'filed')]);
		$p = $this->make($tree, $store);
		$p->ignore('alice', 2);
		$p->ignore('alice', 3);
		$this->assertSame('Scans/Family/a.pdf', $tree->files[2]->path, 'a watched folder belongs to the user');
		$this->assertSame('Paperflow/Archive/2026/b.pdf', $tree->files[3]->path);
		$this->assertSame('ignored', $store->docs[3]['status']);
	}

	public function testLeftoversFromOlderVersionsAreSweptOnce(): void {
		require_once __DIR__ . '/OcrArchiveNameTest.php';
		$tree = new DismissTree();
		$tree->file(4, 'Paperflow/Inbox/old.pdf');
		$tree->file(5, 'Paperflow/Spaces/Home/Inbox/shared.pdf');
		$tree->file(6, 'Paperflow/Inbox/waiting.pdf');
		$store = new DismissStore([4 => self::doc(4, 'Paperflow/Inbox/old.pdf', 'ignored'), 5 => self::doc(5, 'Paperflow/Spaces/Home/Inbox/shared.pdf', 'ignored'),
			6 => self::doc(6, 'Paperflow/Inbox/waiting.pdf')]);
		$p = $this->make($tree, $store);
		$this->assertSame(2, $p->sweepDismissed('alice'));
		$this->assertSame('Paperflow/Removed/old.pdf', $tree->files[4]->path);
		$this->assertSame('Paperflow/Removed/shared.pdf', $tree->files[5]->path);
		$this->assertSame('Paperflow/Inbox/waiting.pdf', $tree->files[6]->path, 'a document in review is left alone');
		$this->assertSame(0, $p->sweepDismissed('alice'), 'only once');
		$this->assertSame('review', $store->logs[0][2][count($store->logs[0][2]) - 1]['before'], 'undo brings it back to review, so it is not swept again');
	}
}
