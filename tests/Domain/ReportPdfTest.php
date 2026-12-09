<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\ExpenseReport as E;
use OCA\Paperflow\Domain\ReportPdf;
use OCA\Paperflow\Tests\TestCase;

class ReportPdfTest extends TestCase {
	private function line(int $i, string $vendor, int $amount, array $x = []): array {
		return $x + ['id' => 'l' . $i, 'kind' => 'receipt', 'docId' => $i, 'date' => sprintf('2026-11-%02d', 1 + $i % 28), 'vendor' => $vendor, 'amount' => $amount, 'currency' => 'EUR', 'category' => 'travel', 'vatBp' => 1900];
	}

	/** every xref entry points at "N 0 obj", startxref at "xref", the trailer size matches */
	private function checkStructure(string $pdf): int {
		$this->assertTrue(str_starts_with($pdf, '%PDF-1.4'));
		$this->assertTrue(str_ends_with($pdf, "%%EOF\n"));
		$this->assertSame(1, preg_match('/startxref\n(\d+)\n%%EOF\n$/', $pdf, $m));
		$xr = (int)$m[1];
		$this->assertSame('xref', substr($pdf, $xr, 4));
		$this->assertSame(1, preg_match('/^xref\n0 (\d+)\n/', substr($pdf, $xr), $h));
		$n = (int)$h[1];
		$lines = explode("\n", substr($pdf, $xr + strlen($h[0]), $n * 20));
		$this->assertSame('0000000000 65535 f ', $lines[0]);
		for ($i = 1; $i < $n; $i++) {
			$off = (int)substr($lines[$i], 0, 10);
			$this->assertSame($i . ' 0 obj', substr($pdf, $off, strlen($i . ' 0 obj')), 'xref entry ' . $i);
		}
		$this->assertTrue(str_contains($pdf, '/Size ' . $n));
		return $n;
	}

	private function pdfText(string $pdf): ?string {
		$bin = trim((string)@shell_exec('command -v pdftotext 2>/dev/null'));
		if ($bin === '') {
			return null;
		}
		$f = tempnam(sys_get_temp_dir(), 'pfpdf') . '.pdf';
		file_put_contents($f, $pdf);
		$out = (string)shell_exec(escapeshellarg($bin) . ' -layout ' . escapeshellarg($f) . ' - 2>/dev/null');
		@unlink($f);
		return $out;
	}

	private function pages(string $pdf): ?int {
		$bin = trim((string)@shell_exec('command -v pdfinfo 2>/dev/null'));
		if ($bin === '') {
			return null;
		}
		$f = tempnam(sys_get_temp_dir(), 'pfpdf') . '.pdf';
		file_put_contents($f, $pdf);
		$out = (string)shell_exec(escapeshellarg($bin) . ' ' . escapeshellarg($f) . ' 2>&1');
		@unlink($f);
		return preg_match('/^Pages:\s+(\d+)/m', $out, $m) === 1 ? (int)$m[1] : -1;
	}

	private function jpeg(int $w = 120, int $h = 160): ?array {
		if (!function_exists('imagejpeg')) {
			return null;
		}
		$im = imagecreatetruecolor($w, $h);
		imagefill($im, 0, 0, imagecolorallocate($im, 250, 245, 230));
		imagestring($im, 5, 8, 8, 'RECEIPT', imagecolorallocate($im, 10, 10, 10));
		ob_start();
		imagejpeg($im, null, 80);
		return ReportPdf::jpegInfo((string)ob_get_clean());
	}

	public function testStructureAndGermanContent(): void {
		$lines = [
			$this->line(1, 'Deutsche Bahn Fernverkehr AG', 4590, ['vatBp' => 700]),
			$this->line(2, 'Hotel Müller & Söhne – Café Ünïcode ß', 21400, ['category' => 'accommodation']),
			['id' => 'm1', 'kind' => 'mileage', 'date' => '2026-11-10', 'km' => '120,5', 'rateMil' => 300, 'description' => 'Berlin - Leipzig'],
			['id' => 'p1', 'kind' => 'perdiem', 'date' => '2026-11-10', 'qty' => 2, 'unit' => 1400, 'description' => '> 8 Std.'],
			$this->line(3, 'Hotel Boston', 20000, ['currency' => 'USD', 'vatBp' => 0, 'category' => 'accommodation']),
		];
		$c = E::compute(['currency' => 'EUR', 'lines' => $lines, 'rates' => ['USD' => ['rate' => '0,9137', 'note' => 'EZB 03.11.']]]);
		$pdf = ReportPdf::render($c, ['lang' => 'de', 'title' => 'Spesenabrechnung – Daniele Müller – November 2026', 'number' => 'ER-2026-001', 'person' => 'Daniele Müller', 'from' => '2026-11-01', 'to' => '2026-11-30',
			'status' => 'submitted', 'billableTo' => 'Acme GmbH', 'created' => '2026-12-01', 'rates' => ['USD' => ['rate' => '0,9137', 'note' => 'EZB 03.11.']]]);
		$this->checkStructure($pdf);
		$txt = $this->pdfText($pdf);
		if ($txt === null) {
			return; // no poppler here: the structure checks above are all we can do
		}
		foreach (['Spesenabrechnung', 'ER-2026-001', 'Daniele Müller', 'Acme GmbH', 'Eingereicht', 'Nach Kategorie', 'MwSt-Übersicht', 'Deutsche Bahn', 'Hotel Müller', 'Café Ünïcode ß', 'Unterkunft', 'Seite 1 von', 'Wechselkurse', 'USD', '0,9137', 'Verpflegungspauschale', 'Richtwerte', 'Unterschrift'] as $needle) {
			$this->assertStringContainsString($needle, $txt);
		}
		$sum = $c['totals']['gross'];
		$this->assertStringContainsString(number_format($sum / 100, 2, ',', '.'), $txt, 'the total is printed');
		$this->assertStringContainsString('19 %', $txt);
		$this->assertTrue(preg_match('/\b7\s?%/', $txt) === 1);
		$this->assertStringContainsString('120,5 km x 0,30/km', $txt);
		$this->assertSame(2, $this->pages($pdf));   // cover + table
	}

	public function testItalianAndEnglishLabels(): void {
		$c = E::compute(['currency' => 'EUR', 'lines' => [$this->line(1, 'Trattoria da Mario', 3200, ['category' => 'meals', 'vatBp' => 1000])]]);
		$it = $this->pdfText(ReportPdf::render($c, ['lang' => 'it', 'title' => 'Nota spese', 'number' => 'ER-2026-002', 'status' => 'draft']));
		$en = $this->pdfText(ReportPdf::render($c, ['lang' => 'en', 'title' => 'Expense report', 'number' => 'ER-2026-002', 'status' => 'reimbursed']));
		if ($it === null) {
			return;
		}
		$this->assertStringContainsString('Da rimborsare', $it);
		$this->assertStringContainsString('Pasti', $it);
		$this->assertStringContainsString('Bozza', $it);
		$this->assertStringContainsString('Pagina 1 di', $it);
		$this->assertStringContainsString('To reimburse', (string)$en);
		$this->assertStringContainsString('Reimbursed', (string)$en);
		$this->assertStringContainsString('Meals', (string)$en);
		$this->assertStringContainsString('32.00', (string)$en);
	}

	public function testManyLinesPaginateWithRepeatingHeaderAndLongNames(): void {
		$lines = [];
		for ($i = 1; $i <= 70; $i++) {
			$lines[] = $this->line($i, $i % 5 === 0 ? str_repeat('Sehr langer Lieferantenname Überlauf ', 6) : 'Lieferant ' . $i, 1000 + $i * 37, ['description' => $i % 3 === 0 ? 'Beschreibung zu Position ' . $i : '']);
		}
		$c = E::compute(['currency' => 'EUR', 'lines' => $lines]);
		$pdf = ReportPdf::render($c, ['lang' => 'de', 'title' => str_repeat('Sehr langer Titel ', 12), 'number' => 'ER-2026-003', 'created' => '2026-12-01']);
		$this->checkStructure($pdf);
		$pages = $this->pages($pdf);
		if ($pages === null) {
			return;
		}
		$this->assertTrue($pages >= 4, 'pages: ' . $pages);
		$txt = (string)$this->pdfText($pdf);
		$this->assertTrue(substr_count($txt, 'Lieferant') >= 70);
		// the header row repeats on every table page
		$this->assertTrue(substr_count($txt, 'Brutto EUR') >= 2);
		$this->assertStringContainsString('Seite ' . $pages . ' von ' . $pages, $txt);
		$this->assertStringContainsString('…', $txt, 'long names are cut with an ellipsis');
		// nothing runs over the right edge: no line of the layout text is absurdly long
		foreach (explode("\n", $txt) as $ln) {
			$this->assertTrue(mb_strlen($ln) < 260);
		}
	}

	public function testEmptyReportRenders(): void {
		$pdf = ReportPdf::render(E::compute(['currency' => 'EUR', 'lines' => []]), ['lang' => 'en', 'title' => 'Empty', 'number' => 'ER-2026-009']);
		$this->checkStructure($pdf);
		$txt = $this->pdfText($pdf);
		if ($txt !== null) {
			$this->assertStringContainsString('No items', $txt);
			$this->assertStringContainsString('0.00', $txt);
		}
	}

	public function testReceiptImagesGetTheNumberOnEveryPage(): void {
		$im = $this->jpeg();
		if ($im === null) {
			return; // no GD in this PHP
		}
		$lines = [$this->line(1, 'Bahn', 4590), $this->line(2, 'Hotel', 21400), $this->line(3, 'Ohne Bild', 100)];
		$c = E::compute(['currency' => 'EUR', 'lines' => $lines]);
		$pdf = ReportPdf::render($c, ['lang' => 'de', 'title' => 'T', 'number' => 'ER-2026-004', 'files' => ['l3' => '03_2026-11-04_Ohne_Bild_1.00EUR.pdf']], ['l1' => [$im], 'l2' => [$im, $im, $im]]);
		$this->checkStructure($pdf);
		$this->assertTrue(substr_count($pdf, '/Subtype /Image') === 4);
		$this->assertTrue(substr_count($pdf, '/DCTDecode') === 4);
		$pages = $this->pages($pdf);
		if ($pages !== null) {
			$this->assertSame(2 + 4, $pages);
			$txt = (string)$this->pdfText($pdf);
			$this->assertSame(1, substr_count($txt, '#01'));
			$this->assertSame(3, substr_count($txt, '#02'));    // one stamp on each of the three pages
			$this->assertStringContainsString('Seite 2 von 3', $txt);
			$this->assertStringContainsString('03_2026-11-04_Ohne_Bild_1.00EUR.pdf', $txt, 'receipts without an image are listed');
			$this->assertStringContainsString('BELEG', $txt);
		}
	}

	public function testJpegInfo(): void {
		$this->assertNull(ReportPdf::jpegInfo('not a jpeg at all, just text'));
		$this->assertNull(ReportPdf::jpegInfo("\x89PNG\r\n\x1a\n" . str_repeat('x', 100)));
		$im = $this->jpeg(33, 44);
		if ($im !== null) {
			$this->assertSame([33, 44, 3], [$im['w'], $im['h'], $im['comps']]);
		}
	}
}
