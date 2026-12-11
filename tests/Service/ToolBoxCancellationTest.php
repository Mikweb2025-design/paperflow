<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;
use OCA\Paperflow\Service\ToolBox;
use OCA\Paperflow\Tests\TestCase;
class CancellationTools extends ToolBox {
	public function __construct() {}
	public function path(string $name): ?string { return PHP_BINARY; }
}
class ToolBoxCancellationTest extends TestCase {
	public function testCancellationStopsTheChildProcessTree(): void {
		if (PHP_OS_FAMILY !== 'Linux' || !function_exists('posix_kill') || !is_executable('/usr/bin/setsid')) { return; }
		$marker = sys_get_temp_dir() . '/pfocr-cancel-' . bin2hex(random_bytes(5));
		$child = 'sleep(2);file_put_contents(' . var_export($marker, true) . ',"child survived");';
		$parent = '$p=proc_open(' . var_export([PHP_BINARY, '-d', 'memory_limit=128M', '-r', $child], true) . ',[], $pipes);sleep(20);';
		$tools = new CancellationTools(); $start = microtime(true);
		$tools->setCancellation(fn () => microtime(true) - $start > 0.4);
		$r = $tools->run('php', ['-d', 'memory_limit=128M', '-r', $parent], 10);
		$this->assertSame(130, $r['code']); $this->assertFalse($r['timeout']);
		usleep(2200000); $this->assertFalse(file_exists($marker), 'child must not continue after cancellation'); @unlink($marker);
		$tools->setCancellation(null); $this->assertSame('recovered', $tools->run('php', ['-d', 'memory_limit=128M', '-r', 'echo "recovered";'])['out']);
		$r = $tools->run('php', ['-d', 'memory_limit=128M', '-r', 'sleep(3);'], 1); $this->assertTrue($r['timeout']); $this->assertSame(124, $r['code']);
	}
}
