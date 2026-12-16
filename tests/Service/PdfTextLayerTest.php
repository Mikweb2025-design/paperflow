<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Domain\Text;
use OCA\Paperflow\Service\PdfTextLayer;
use OCA\Paperflow\Tests\TestCase;

class PdfTextLayerTest extends TestCase {
	public function testMixedAndHiddenLayersDoNotProveCompleteScanCoverage(): void {
		foreach (['mixed-page.pdf', 'page-number-scan.pdf', 'hidden-ocr.pdf', 'hidden-partial.pdf'] as $name) {
			$r = PdfTextLayer::inspect(dirname(__DIR__) . '/fixtures/ocr/' . $name, 5);
			$this->assertTrue($r['pageResults'][0]['needsOcr'], $name);
			$this->assertTrue($r['pageResults'][0]['hasImage'], $name);
		}
	}
	private function fixture(string $name): string {
		return dirname(__DIR__) . '/fixtures/pdf-text/' . $name;
	}

	public function testInvisibleCidUnicodeAcrossPages(): void {
		$file = $this->fixture('cid-ocr-layer.pdf');
		$this->assertSame('', PdfText::extract((string)file_get_contents($file)), 'reproduces old reader failure');
		$result = PdfTextLayer::extractFile($file, 20);
		$pages = json_decode((string)file_get_contents($this->fixture('expected.json')), true, 512, JSON_THROW_ON_ERROR);
		$this->assertSame(Text::clean(implode("\n\n", $pages)), $result['text']);
		$this->assertSame(2, $result['pages']);
	}

	public function testPageLimitStillReportsTotalPages(): void {
		$result = PdfTextLayer::extractFile($this->fixture('cid-ocr-layer.pdf'), 1);
		$this->assertStringContainsString('PF-2026-0042', $result['text']);
		$this->assertStringNotContainsString('SEITE-ZWEI-MARKER', $result['text']);
		$this->assertSame(2, $result['pages']);
	}

	public function testSimpleStandardFontPdf(): void {
		$result = PdfTextLayer::extractFile($this->fixture('simple.pdf'), 20);
		$this->assertStringContainsString('Invoice No. SIMPLE-42', $result['text']);
		$this->assertStringContainsString('Amount due 42.00 EUR', $result['text']);
		$this->assertSame(1, $result['pages']);
	}

	public function testImagePdfDoesNotInventText(): void {
		$result = PdfTextLayer::extractFile($this->fixture('image-only.pdf'), 20);
		$this->assertSame('', $result['text']);
		$this->assertSame(2, $result['pages']);
	}

	public function testInvalidAndMalformedFilesAreRejected(): void {
		foreach (['invalid.pdf', 'malformed.pdf', 'encrypted.pdf'] as $name) {
			$rejected = false;
			try {
				PdfTextLayer::extractFile($this->fixture($name), 20);
			} catch (\Exception $e) {
				$rejected = $e->getMessage() !== '';
			}
			$this->assertTrue($rejected, 'invalid or unsupported file accepted: ' . $name);
		}
	}

	public function testFileSizeIsCheckedBeforeReading(): void {
		$file = tempnam(sys_get_temp_dir(), 'pf-test');
		try {
			$handle = fopen($file, 'wb');
			fwrite($handle, "%PDF-1.7\n");
			ftruncate($handle, PdfText::MAX_BYTES + 1);
			fclose($handle);
			try {
				PdfTextLayer::extractFile($file, 20);
				$this->fail('oversized file accepted');
			} catch (\RuntimeException $e) {
				$this->assertStringContainsString('input limit', $e->getMessage());
			}
		} finally {
			unlink($file);
		}
	}

	public function testLargeImageWithoutTypeKeepsTextAndImageWithoutDecodingPixels(): void {
		$image = gzcompress(str_repeat('A', 2480 * 3507 * 3));
		$content = "BT /F1 14 Tf 40 700 Td (Small amount 87.49 EUR) Tj ET\nq 100 0 0 100 20 20 cm /Im0 Do Q";
		$objects = [
			'<< /Type /Catalog /Pages 2 0 R >>',
			'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
			'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> /XObject << /Im0 5 0 R >> >> /Contents 6 0 R >>',
			'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
			'<< /Subtype /Image /Width 2480 /Height 3507 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ' . strlen($image) . ">>\nstream\n" . $image . "\nendstream",
			'<< /Length ' . strlen($content) . ">>\nstream\n" . $content . "\nendstream",
		];
		$pdf = "%PDF-1.4\n";
		$offsets = [0];
		foreach ($objects as $i => $object) {
			$offsets[] = strlen($pdf);
			$pdf .= ($i + 1) . " 0 obj\n" . $object . "\nendobj\n";
		}
		$xref = strlen($pdf);
		$pdf .= "xref\n0 7\n0000000000 65535 f \n";
		foreach (array_slice($offsets, 1) as $offset) { $pdf .= sprintf("%010d 00000 n \n", $offset); }
		$pdf .= "trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
		$file = tempnam(sys_get_temp_dir(), 'pf-image');
		try {
			file_put_contents($file, $pdf);
			$result = PdfTextLayer::inspect($file, 5);
			$this->assertStringContainsString('Small amount 87.49 EUR', $result['text']);
			$this->assertTrue($result['pageResults'][0]['hasImage']);
		} finally { unlink($file); }
	}

	public function testDecodedStreamLimitIsNotSilentTruncation(): void {
		try {
			PdfTextLayer::extractFile($this->fixture('decode-limit.pdf'), 20);
			$this->fail('oversized decoded stream accepted');
		} catch (\RuntimeException $e) {
			$this->assertStringContainsString('budget', $e->getMessage());
		}
	}
}
