<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Asn;
use OCA\Paperflow\Tests\TestCase;

class AsnTest extends TestCase {
	private const APP = 'https://cloud.example.org/index.php/apps/paperflow/';

	public function testParse(): void {
		$this->assertSame(42, Asn::parse('42'));
		$this->assertSame(42, Asn::parse(42));
		$this->assertSame(42, Asn::parse(' ASN 000042 '));
		$this->assertSame(7, Asn::parse('#7'));
		$this->assertNull(Asn::parse(null));
		$this->assertNull(Asn::parse(''));
		foreach (['0', '-3', '4.5', 'abc', '12abc', '2000000001', '99999999999'] as $bad) {
			$thrown = false;
			try {
				Asn::parse($bad);
			} catch (\InvalidArgumentException) {
				$thrown = true;
			}
			$this->assertTrue($thrown, 'rejects ' . $bad);
		}
		$this->assertSame('000042', Asn::format(42));
		$this->assertSame('1234567', Asn::format(1234567));
	}

	public function testUrlOpensTheDocument(): void {
		$this->assertSame('https://cloud.example.org/index.php/apps/paperflow/#asn/42', Asn::url(self::APP, 42));
		$this->assertSame('https://cloud.example.org/index.php/apps/paperflow/#asn/42', Asn::url('https://cloud.example.org/index.php/apps/paperflow/#', 42));
	}

	private function pages(string $pdf): int {
		return preg_match('/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/', $pdf, $m) === 1 ? (int)$m[1] : -1;
	}

	public function testSheetsAndSkip(): void {
		$one = Asn::labelsPdf(self::APP, 1, 24);
		$this->assertTrue(str_starts_with($one, '%PDF-1.4'));
		$this->assertSame(1, $this->pages($one), '24 labels fill one sheet');
		$this->assertSame(2, $this->pages(Asn::labelsPdf(self::APP, 1, 25)), 'the 25th label starts the next sheet');
		$this->assertSame(2, $this->pages(Asn::labelsPdf(self::APP, 1, 24, 5)), 'five used labels push the last five to a second sheet');
		$this->assertSame(1, $this->pages(Asn::labelsPdf(self::APP, 1, 19, 5)));
		$this->assertSame(1, $this->pages(Asn::labelsPdf(self::APP, 1, 65, 0, 'l65')));
		$this->assertSame(2, $this->pages(Asn::labelsPdf(self::APP, 1, 66, 0, 'l65')));
		$this->assertSame(1, $this->pages(Asn::labelsPdf(self::APP, 1, 1, 9999)), 'skip is capped to the sheet');
	}

	public function testNumbersAreOnTheLabels(): void {
		$pdf = Asn::labelsPdf(self::APP, 120, 3);
		foreach (['(000120)', '(000121)', '(000122)'] as $s) {
			$this->assertStringContainsString($s, $pdf);
		}
		$this->assertTrue(!str_contains($pdf, '(000123)'));
		$this->assertTrue(!str_contains(Asn::labelsPdf(self::APP, 1, 1), ' RG '), 'no guide lines unless asked');
		$this->assertStringContainsString(' RG ', Asn::labelsPdf(self::APP, 1, 1, 0, 'l24', true));
	}

	public function testPdfStructureIsConsistent(): void {
		$pdf = Asn::labelsPdf(self::APP, 1, 50);
		// every xref offset points at "N 0 obj"
		preg_match('/xref\n0 (\d+)\n(.*?)trailer/s', $pdf, $m);
		$lines = array_values(array_filter(explode("\n", $m[2])));
		$this->assertSame((int)$m[1], count($lines));
		foreach ($lines as $i => $ln) {
			if ($i === 0) {
				continue;
			}
			$off = (int)substr($ln, 0, 10);
			$this->assertTrue(str_starts_with(substr($pdf, $off), $i . ' 0 obj'), 'xref entry ' . $i);
		}
		preg_match('/startxref\n(\d+)/', $pdf, $s);
		$this->assertTrue(str_starts_with(substr($pdf, (int)$s[1]), 'xref'));
	}

	public function testRangeIsChecked(): void {
		foreach ([[0, 5], [1, 0], [1, 481], [1999999999, 5]] as [$from, $count]) {
			$thrown = false;
			try {
				Asn::labelsPdf(self::APP, $from, $count);
			} catch (\InvalidArgumentException) {
				$thrown = true;
			}
			$this->assertTrue($thrown, "range $from/$count");
		}
	}
}
