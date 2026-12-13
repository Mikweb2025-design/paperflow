<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;
use OCA\Paperflow\Service\ServerOcr;
use OCA\Paperflow\Tests\TestCase;
require_once __DIR__ . '/OcrFakes.php';
class ServerOcrFaultTest extends TestCase {
	public function testTimeoutToolFailureCorruptMissingAndUnreadableOutputCannotSucceed(): void {
		foreach (['timeout' => 'server_timeout', 'tool' => 'server_pdftoppm_failed', 'image' => 'invalid_image', 'missing' => 'server_output', 'corrupt' => 'Invalid PDF', 'text' => 'server_text_read_failed'] as $fault => $expected) {
			$dir = sys_get_temp_dir() . '/pfocrfault-' . bin2hex(random_bytes(5)); mkdir($dir);
			try {
				$server = new ServerOcr(new FaultOcrTools($fault), new CapabilitySettings());
				try { $server->process(dirname(__DIR__) . '/fixtures/ocr/image.pdf', 'application/pdf', 'eng', false, $dir); $this->fail('fault accepted: ' . $fault); }
				catch (\RuntimeException $e) { $this->assertStringContainsString($expected, $e->getMessage()); }
			} finally { foreach (glob($dir . '/*') as $f) { unlink($f); } rmdir($dir); }
		}
	}
	public function testEmptyPartialAndCancelledResultsAreExplicit(): void {
		$dir = sys_get_temp_dir() . '/pfocrfault-' . bin2hex(random_bytes(5)); mkdir($dir);
		try {
			foreach (['' => 'empty_page_1', 'IMAGEPARTMARKER 67890' => 'text_changed_1'] as $text => $warning) {
				$r = (new ServerOcr(new FaultOcrTools('', $text), new CapabilitySettings()))->process(dirname(__DIR__) . '/fixtures/ocr/mixed-page.pdf', 'application/pdf', 'eng', false, $dir);
				$this->assertFalse($r['autoAccept']); $this->assertSame('needs_review', $r['status']); $this->assertContains($warning, $r['warnings']);
			}
			$tools = new FaultOcrTools(); $server = new ServerOcr($tools, new CapabilitySettings());
			try { $server->process(dirname(__DIR__) . '/fixtures/ocr/image.pdf', 'application/pdf', 'eng', false, $dir, fn () => true); $this->fail('cancelled'); }
			catch (\RuntimeException $e) { $this->assertSame('cancelled', $e->getMessage()); }
			$this->assertCount(1, $tools->calls); // Capability probe only; no OCR after cancellation.
			try { $server->process('unused', 'application/pdf', '../eng', false, $dir); $this->fail('language'); }
			catch (\InvalidArgumentException $e) { $this->assertSame('language', $e->getMessage()); }
		} finally { foreach (glob($dir . '/*') as $f) { unlink($f); } rmdir($dir); }
	}
}
