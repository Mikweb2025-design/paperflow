<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\ShareGuard;
use OCA\Paperflow\Domain\SeparatorSheet;
use OCA\Paperflow\Service\Stacks;
use OCA\Paperflow\Tests\TestCase;

class SeparatorSheetTest extends TestCase {
	public function testSheetIsOnePagePdfWithTheMagicWords(): void {
		foreach (['en', 'de', 'it', 'xx'] as $l) {
			$pdf = SeparatorSheet::pdf($l);
			$this->assertTrue(str_starts_with($pdf, '%PDF-1.4') && str_ends_with(trim($pdf), '%%EOF'), 'pdf frame ' . $l);
			$this->assertTrue(str_contains($pdf, '(PAPERFLOW SEPARATOR) Tj'), 'text layer ' . $l);
			$this->assertTrue(substr_count($pdf, '/Type /Page ') === 1, 'one page');
		}
		$this->assertTrue(str_contains(SeparatorSheet::pdf('de'), 'Trennblatt'), 'german text');
	}

	public function testBandSignature(): void {
		$this->assertTrue(SeparatorSheet::looksLikeSheet(1.0, 0.2));
		$this->assertFalse(SeparatorSheet::looksLikeSheet(0.3, 0.2), 'normal page with a dark header');
		$this->assertFalse(SeparatorSheet::looksLikeSheet(1.0, 0.7), 'black page');
		$this->assertFalse(SeparatorSheet::looksLikeSheet(1.0, 0.01), 'nothing else on the page');
	}

	public function testRanges(): void {
		$this->assertTrue(Stacks::validRanges([['from' => 1, 'to' => 2], ['from' => 4, 'to' => 4]], 5));
		$this->assertFalse(Stacks::validRanges([['from' => 1, 'to' => 6]], 5), 'beyond the last page');
		$this->assertFalse(Stacks::validRanges([['from' => 3, 'to' => 4], ['from' => 2, 'to' => 2]], 5), 'out of order');
		$this->assertFalse(Stacks::validRanges([['from' => 1, 'to' => 3], ['from' => 3, 'to' => 4]], 5), 'overlap');
		$this->assertFalse(Stacks::validRanges([], 5));
		$this->assertFalse(Stacks::validRanges([['from' => 0, 'to' => 1]], 5));
	}

	public function testPgmInk(): void {
		$f = (string)tempnam(sys_get_temp_dir(), 'pgm');
		$w = 10;
		$h = 20;
		$px = str_repeat("\x00", $w * 2) . str_repeat("\xff", $w * 18); // top 10 % rows black
		file_put_contents($f, "P5\n$w $h\n255\n" . $px);
		$r = Stacks::pgm($f);
		@unlink($f);
		$this->assertSame(10, $r['w']);
		$this->assertTrue(abs($r['ink'] - 0.1) < 0.001 && abs($r['top'] - 1.0) < 0.001, 'ink and top band');
		$this->assertSame(null, Stacks::pgm('/nonexistent'));
	}

	public function testShareTargetOnlyTrustsTheBrowserItself(): void {
		foreach (['same-origin', 'same-site', 'none', ' None '] as $v) {
			$this->assertTrue(ShareGuard::trustedSite($v), $v);
		}
		foreach (['cross-site', '', 'x'] as $v) {
			$this->assertFalse(ShareGuard::trustedSite($v), 'refused: ' . $v);
		}
	}
}
