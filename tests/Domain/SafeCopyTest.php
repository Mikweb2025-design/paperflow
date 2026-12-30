<?php

declare(strict_types=1);

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\SafeCopy;
use OCA\Paperflow\Tests\TestCase;

class SafeCopyTest extends TestCase {
	private const IMAGE_PDF = "%PDF-1.4\n5 0 obj\n<< /Type /XObject /Subtype /Image >>\nendobj";

	private function input(array $more = []): array {
		return $more + ['code' => 'SC-7KQ4-M2XD', 'recipient' => 'Hausverwaltung Roth', 'purpose' => 'rental', 'pages' => 2, 'hidden' => ['iban' => 2, 'birth' => 1]];
	}

	public function testOnlyPictureOnlyPdfsAreAccepted(): void {
		$this->assertTrue(SafeCopy::imageOnlyPdf(self::IMAGE_PDF));
		$this->assertFalse(SafeCopy::imageOnlyPdf(self::IMAGE_PDF . "\n<< /Font << /F1 3 0 R >> >>"));
		$this->assertFalse(SafeCopy::imageOnlyPdf(self::IMAGE_PDF . "\n<< /Type /ObjStm >>"));
		$this->assertFalse(SafeCopy::imageOnlyPdf('PK zip /Subtype /Image'));
		$this->assertFalse(SafeCopy::imageOnlyPdf("%PDF-1.4\n"));
		$this->assertFalse(SafeCopy::imageOnlyPdf(''));
	}

	public function testInputIsCheckedAndCleaned(): void {
		$e = SafeCopy::input($this->input(['recipient' => "  Roth\n<b> ", 'purpose' => 'whatever', 'hidden' => ['iban' => '3', 'evil' => 9, 'card' => -1, 'manual' => 100000]]));
		$this->assertSame('Roth <b>', $e['recipient']);
		$this->assertSame('other', $e['purpose']);
		$this->assertSame(['iban' => 3, 'manual' => 999], $e['hidden']);
		$this->assertSame([], SafeCopy::input($this->input(['hidden' => 'junk']))['hidden']);
		foreach ([['code' => 'SC-0000-1111'], ['code' => ''], ['recipient' => '   '], ['recipient' => ['x']], ['pages' => 0], ['pages' => 21]] as $bad) {
			try {
				SafeCopy::input($this->input($bad));
				$this->fail('accepted ' . json_encode($bad));
			} catch (\InvalidArgumentException) {
				$this->assertTrue(true);
			}
		}
	}

	public function testRegisterNewestFirstNoDoubleCodeAndCapped(): void {
		$a = ['code' => 'SC-AAAA-AAAA', 'recipient' => 'A'];
		$b = ['code' => 'SC-BBBB-BBBB', 'recipient' => 'B'];
		$list = SafeCopy::add(SafeCopy::add([], $a), $b);
		$this->assertSame(['SC-BBBB-BBBB', 'SC-AAAA-AAAA'], array_column($list, 'code'));
		$this->assertSame(['SC-BBBB-BBBB'], array_column(SafeCopy::without($list, 'SC-AAAA-AAAA'), 'code'));
		$this->assertSame(2, count(SafeCopy::without($list, 'nope')));
		try {
			SafeCopy::add($list, $a);
			$this->fail('double code');
		} catch (\InvalidArgumentException) {
			$this->assertTrue(true);
		}
		$many = array_fill(0, SafeCopy::MAX, $a);
		$this->assertCount(SafeCopy::MAX, SafeCopy::add($many, $b));
		$this->assertSame([], SafeCopy::clean(['x', 5, ['code' => 1], ['code' => 'SC-AAAA-AAAA']]));
		$this->assertCount(2, SafeCopy::clean($list));
	}
}
