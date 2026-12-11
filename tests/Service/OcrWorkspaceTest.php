<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;
use OCA\Paperflow\Service\OcrWorkspace;
use OCA\Paperflow\Tests\TestCase;
class OcrWorkspaceTest extends TestCase {
	public function testExternalCleanupIsRetriedBeforeDeletingItsRecoveryMetadata(): void {
		$root = sys_get_temp_dir() . '/pfocrtest-' . bin2hex(random_bytes(6)); $calls = 0;
		$w = new OcrWorkspace($root, function (array $data) use (&$calls): void { if (++$calls === 1) { throw new \RuntimeException('file service temporarily unavailable'); } $this->assertSame('alice', $data['owner']); });
		$a = $w->create('alice', []); $dir = $w->path('alice', $a['id']);
		$w->cleanup(time() + OcrWorkspace::TTL + 1); $this->assertTrue(is_dir($dir));
		$w->cleanup(time() + OcrWorkspace::TTL + 1); $this->assertFalse(is_dir($dir)); $this->assertSame(2, $calls);
		@rmdir(dirname($dir)); @rmdir($root);
	}
	public function testOwnerIsolationAtomicUpdatesAndExpiry(): void {
		$root = sys_get_temp_dir() . '/pfocrtest-' . bin2hex(random_bytes(6));
		$w = new OcrWorkspace($root);
		try {
			$a = $w->create('alice', ['name' => 'example.pdf']); $id = $a['id'];
			$this->assertSame('open', $w->get('alice', $id)['status']);
			try { $w->get('bob', $id); $this->fail('owner isolation'); } catch (\OutOfBoundsException) {}
			try { $w->get('alice', '../evil'); $this->fail('path traversal'); } catch (\InvalidArgumentException) {}
			$w->update('alice', $id, function (&$d): void { $d['attempts']['a'] = ['status' => 'running']; });
			$this->assertSame('running', $w->get('alice', $id)['attempts']['a']['status']);
			try { $w->update('alice', $id, function (&$d): void { $d['status'] = 'corrupt'; throw new \RuntimeException('rollback'); }); } catch (\RuntimeException) {}
			$this->assertSame('open', $w->get('alice', $id)['status']);
			file_put_contents($w->path('alice', $id) . '/original', 'private');
			$lock = fopen($w->path('alice', $id) . '/worker.lock', 'c'); flock($lock, LOCK_EX);
			$w->cleanup(time() + OcrWorkspace::TTL + 1);
			$this->assertTrue(is_file($w->path('alice', $id) . '/original'), 'active job is not deleted');
			flock($lock, LOCK_UN); fclose($lock);
			$this->assertSame('locked', $w->withUserLock('alice', fn () => 'locked'));
			$w->removeBlobs('alice', $id); $this->assertFalse(is_file($w->path('alice', $id) . '/original'));
			$this->assertSame('open', $w->get('alice', $id)['status']);
			$w->cleanup(time() + OcrWorkspace::TTL + 1);
			$this->assertFalse(is_dir($w->path('alice', $id)));
		} finally { foreach (glob($root . '/*') ?: [] as $dir) { @unlink($dir . '/accept.lock'); @rmdir($dir); } @rmdir($root); }
	}
}
