<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Highlights;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Domain\Stats;
use OCA\Paperflow\Domain\Tools;
use OCA\Paperflow\Domain\UndoPlanner;
use OCA\Paperflow\Tests\TestCase;

class FilingTest extends TestCase {
	private const DOC = ['date' => '2026-11-03', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'type' => 'invoice', 'amount' => 8635, 'currency' => 'EUR',
		'invoiceNo' => 'SW-2026-04177', 'title' => 'Rechnung Strom', 'original' => 'IMG_20261103_scan.pdf', 'tags' => ['Strom']];

	public function testDefaultFileName(): void {
		$this->assertSame('2026-11-03 Stadtwerke Nordhafen GmbH Rechnung 86,35 EUR.pdf', Pattern::fileName(Pattern::DEFAULT_NAME, self::DOC, 'de', 'pdf'));
		$this->assertSame('2026-11-03 Stadtwerke Nordhafen GmbH Invoice 86.35 EUR.pdf', Pattern::fileName('{date} {correspondent} {type} {amount}.pdf', self::DOC, 'en', 'PDF'));
		$this->assertSame('2026-11-03 Stadtwerke Nordhafen GmbH Fattura 86,35 EUR.jpg', Pattern::fileName('', self::DOC, 'it', 'jpg'), 'empty pattern -> default, own extension');
	}

	public function testEmptyPlaceholdersVanish(): void {
		$doc = ['type' => 'letter', 'correspondent' => 'ACME', 'original' => 'scan.pdf'];
		$this->assertSame('ACME Brief.pdf', Pattern::fileName('{date} {correspondent} {type} {amount}', $doc, 'de', 'pdf'));
		$this->assertSame('ACME_Letter.pdf', Pattern::fileName('{date}_{correspondent}_{type}_{amount}', $doc, 'en', 'pdf'));
		$this->assertSame('scan.pdf', Pattern::fileName('{date}{amount}', $doc, 'en', 'pdf'), 'nothing left: original name');
		$this->assertSame('2026-11 SW-2026-04177 IMG_20261103_scan Strom.pdf', Pattern::fileName('{year}-{month} {invoice} {original} {tag}', self::DOC, 'en', 'pdf'));
	}

	public function testDayCurrencyAndTitlePlaceholders(): void {
		$this->assertSame('03 EUR Rechnung Strom.pdf', Pattern::fileName('{day} {currency} {title}', self::DOC, 'de', 'pdf'));
		$this->assertSame('Archive/03/Rechnung Strom', Pattern::folder('Archive/{day}/{title}', self::DOC, 'de'));
	}

	public function testOriginalPlaceholderPreservesRepeatedSeparatorsInTheUploadedName(): void {
		$doc = ['date' => '2026-11-03', 'original' => 'Konto__2026.pdf'];
		$this->assertSame('2026-11-03 Konto__2026.pdf', Pattern::fileName('{date} {original}', $doc, 'de', 'pdf'));
	}

	public function testUnsafeCharactersAndTraversal(): void {
		$doc = ['correspondent' => 'A/B: "C" <D>|E*?', 'type' => 'other', 'date' => '2026-01-01'];
		$this->assertSame('A B C D E.pdf', Pattern::fileName('{correspondent}', $doc, 'en', 'pdf'));
		$this->assertSame('Paperflow/Archive/2026/Document', Pattern::folder(Pattern::DEFAULT_FOLDER, ['type' => 'other', 'date' => '2026-01-01'], 'en'));
		$this->assertSame('Archiv/2026/Rechnung/Stadtwerke Nordhafen GmbH', Pattern::folder('/Archiv/{year}/{type}/{correspondent}/', self::DOC, 'de'));
		$this->assertSame('x/2026', Pattern::folder('x/../{year}', self::DOC, 'de'), 'no parent directory');
		$this->assertSame('Paperflow/Archive/Document', Pattern::folder(Pattern::DEFAULT_FOLDER, ['type' => 'other'], 'en'), 'no date: year segment dropped');
		$this->assertSame('Paperflow/Archive/2025/Document', Pattern::folder(Pattern::DEFAULT_FOLDER, ['type' => 'other', 'fallbackYear' => '2025'], 'en'));
		$this->assertSame(['nope'], Pattern::unknown('{date} {nope}'));
	}

	public function testUniqueNames(): void {
		$taken = ['a.pdf' => 1, 'a (2).pdf' => 1];
		$this->assertSame('a (3).pdf', Pattern::unique('a.pdf', fn ($n) => isset($taken[$n])));
		$this->assertSame('b.pdf', Pattern::unique('b.pdf', fn ($n) => isset($taken[$n])));
	}

	public function testRules(): void {
		$rules = [
			Rules::sanitize(['name' => 'Power', 'conditions' => [['field' => 'correspondent', 'op' => 'is', 'value' => 'stadtwerke nordhafen']], 'actions' => [['action' => 'tag', 'value' => 'Strom'], ['action' => 'folder', 'value' => 'Haus/../Strom/{year}'], ['action' => 'autofile']]]),
			Rules::sanitize(['conditions' => [['field' => 'amount', 'op' => 'gt', 'value' => '50,00'], ['field' => 'type', 'op' => 'is', 'value' => 'invoice']], 'actions' => [['action' => 'tag', 'value' => 'Teuer']]]),
			Rules::sanitize(['match' => 'any', 'conditions' => [['field' => 'text', 'op' => 'contains', 'value' => 'Photovoltaik'], ['field' => 'filename', 'op' => 'starts', 'value' => 'solar']],
				'actions' => [['action' => 'type', 'value' => 'bank'], ['action' => 'review']]]),
		];
		$this->assertNull(Rules::sanitize(['conditions' => [], 'actions' => [['action' => 'tag', 'value' => 'x']]]), 'needs a condition');
		$this->assertNull(Rules::sanitize(['conditions' => [['field' => 'type', 'op' => 'is', 'value' => 'x']], 'actions' => [['action' => 'type', 'value' => 'nonsense']]]), 'invalid type');
		$this->assertSame('Haus/Strom/{year}', $rules[0]['actions'][1]['value'], 'no traversal in rule folders');
		$doc = self::DOC + ['text' => 'Strom'];
		$r = Rules::apply($rules, $doc);
		$this->assertSame(['Strom', 'Teuer'], $r['tags']);
		$this->assertTrue($r['autofile']);
		$this->assertSame('Haus/Strom/{year}', $r['folder']);
		$this->assertSame([0, 1], $r['matched']);
		$r = Rules::apply($rules, ['original' => 'Solar_2026.pdf', 'type' => 'invoice', 'amount' => 1000]);
		$this->assertSame('bank', $r['type']);
		$this->assertFalse($r['autofile']);
		$this->assertSame([2], $r['matched']);
		$rules[0]['enabled'] = false;
		$this->assertSame(['Teuer'], Rules::apply($rules, $doc)['tags'], 'disabled rule');
		$this->assertTrue(Rules::test(['field' => 'iban', 'op' => 'is', 'value' => 'DE89 3704 0044 0532 0130 00'], ['iban' => 'DE89370400440532013000']));
		$this->assertTrue(Rules::test(['field' => 'correspondent', 'op' => 'is', 'value' => 'ACME'], ['correspondent' => 'ACME GmbH']), 'legal form ignored');
		$this->assertTrue(Rules::test(['field' => 'text', 'op' => 'not_contains', 'value' => 'mahnung'], ['text' => 'Rechnung']));
	}

	public function testChainedRules(): void {
		$rules = [
			Rules::sanitize(['conditions' => [['field' => 'text', 'op' => 'contains', 'value' => 'kd-nr 4711']], 'actions' => [['action' => 'correspondent', 'value' => 'Gym Fit']]]),
			Rules::sanitize(['conditions' => [['field' => 'correspondent', 'op' => 'is', 'value' => 'Gym Fit']], 'actions' => [['action' => 'tag', 'value' => 'Sport']]]),
		];
		$r = Rules::apply($rules, ['text' => 'Beitrag KD-Nr 4711']);
		$this->assertSame('Gym Fit', $r['correspondent']);
		$this->assertSame(['Sport'], $r['tags']);
	}

	public function testUndoPlan(): void {
		$entries = [
			['op' => 'mkdir', 'path' => '/Paperflow/Archive/2026/Rechnungen'],
			['op' => 'move', 'from' => '/Paperflow/Inbox/scan.pdf', 'to' => '/Paperflow/Archive/2026/Rechnungen/2026-11-03 Stadtwerke.pdf', 'fileId' => 42],
			['op' => 'tag', 'tag' => 'Strom', 'tagId' => '7'],
			['op' => 'fields', 'before' => ['type' => 'other'], 'after' => ['type' => 'invoice']],
			['op' => 'status', 'before' => 'inbox', 'after' => 'filed'],
			['op' => 'ocr'],
		];
		$files = ['/Paperflow/Archive/2026/Rechnungen/2026-11-03 Stadtwerke.pdf' => true];
		$p = UndoPlanner::plan($entries, fn ($x) => isset($files[$x]));
		$this->assertSame(['status', 'fields', 'untag', 'move', 'rmdir'], array_column($p['steps'], 'op'), 'reverse order, inverse operations');
		$this->assertSame('/Paperflow/Inbox/scan.pdf', $p['steps'][3]['to']);
		$this->assertSame(['type' => 'other'], $p['steps'][1]['set']);
		$this->assertSame([], $p['problems']);
		// the original name is taken by now: restored next to it
		$files['/Paperflow/Inbox/scan.pdf'] = true;
		$this->assertSame('/Paperflow/Inbox/scan (2).pdf', UndoPlanner::plan($entries, fn ($x) => isset($files[$x]))['steps'][3]['to']);
		// the user moved the file away since: reported, nothing moved
		$p = UndoPlanner::plan($entries, fn ($x) => false);
		$this->assertSame('missing', $p['problems'][0]['reason']);
		$this->assertNotContains('move', array_column($p['steps'], 'op'));
		$this->assertSame(['move' => 1, 'tag' => 1, 'fields' => 1], UndoPlanner::summary($entries));
	}

	public function testOverviewStats(): void {
		$docs = [
			['id' => 1, 'type' => 'invoice', 'correspondent' => 'Stadtwerke', 'amount' => 8000, 'currency' => 'EUR', 'date' => '2026-11-03', 'due' => '2026-12-01', 'dueKind' => 'payment', 'status' => 'filed'],
			['id' => 2, 'type' => 'invoice', 'correspondent' => 'Stadtwerke', 'amount' => 7000, 'currency' => 'EUR', 'date' => '2026-10-03', 'status' => 'filed'],
			['id' => 3, 'type' => 'receipt', 'correspondent' => 'Bäcker', 'amount' => 1285, 'currency' => 'EUR', 'date' => '2026-11-21', 'status' => 'review'],
			['id' => 4, 'type' => 'contract', 'correspondent' => 'FunkNetz', 'date' => '2025-03-10', 'due' => '2027-02-14', 'dueKind' => 'cancellation', 'status' => 'filed'],
			['id' => 5, 'type' => 'invoice', 'correspondent' => 'Cloud', 'amount' => 2400, 'currency' => 'USD', 'date' => '2026-11-02', 'due' => '2026-11-20', 'status' => 'filed'],
			['id' => 6, 'type' => 'payslip', 'correspondent' => 'Arbeit', 'amount' => 311240, 'currency' => 'EUR', 'date' => '2026-10-30', 'status' => 'filed'],
		];
		$s = Stats::overview($docs, '2026-11-29');
		$this->assertSame('EUR', $s['currency']);
		$this->assertCount(12, $s['months']);
		$this->assertSame('2026-11', $s['months'][11]);
		$this->assertSame('Stadtwerke', $s['spending'][0]['name']);
		$this->assertSame(8000, $s['spending'][0]['values'][11]);
		$this->assertSame(7000, $s['spending'][0]['values'][10]);
		$this->assertSame(['Stadtwerke', 'Bäcker'], array_column($s['spending'], 'name'), 'payslips are income, USD is another currency');
		$this->assertSame('invoice', $s['types'][0]['type']);
		$this->assertSame(3, $s['types'][0]['count']);
		$this->assertSame([5, 1, 4], array_column($s['deadlines'], 'id'));
		$this->assertSame(['overdue', 'urgent', 'later'], array_column($s['deadlines'], 'urgency'));
		$this->assertSame(1, $s['totals']['overdue']);
		$this->assertSame(1, $s['totals']['dueSoon']);
		$this->assertSame(1, $s['totals']['review']);
		$this->assertSame(16285, $s['totals']['spentYear']);
		$this->assertSame('Stadtwerke', $s['top'][0]['name']);
		$this->assertSame(['2025-03' => 1, '2026-10' => 2, '2026-11' => 3], $s['timeline']);
	}

	public function testStackedSeriesGroupOthers(): void {
		$docs = [];
		foreach (range(1, 8) as $i) {
			$docs[] = ['type' => 'invoice', 'correspondent' => 'C' . $i, 'amount' => $i * 100, 'currency' => 'EUR', 'date' => '2026-11-0' . $i];
		}
		$s = Stats::overview($docs, '2026-11-29');
		$this->assertCount(6, $s['spending']);
		$this->assertTrue($s['spending'][5]['other']);
		$this->assertSame(600, $s['spending'][5]['total'], 'C1+C2+C3');
	}

	/** a hand-written PDF with a compressed content stream, kerning arrays, escapes and WinAnsi umlauts */
	public function testPurePhpPdfText(): void {
		$content = "BT /F1 12 Tf 72 720 Td (Rechnung Nr. 4711) Tj 0 -14 Td [(Gesamt) -250 (betrag:) -300 (12,00 EUR)] TJ T* (Gr\\374\\337e \\(Test\\)) Tj ET";
		$z = gzcompress($content);
		$pdf = "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
			. "3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n4 0 obj << /Length " . strlen($z) . " /Filter /FlateDecode >>\nstream\n" . $z . "\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF";
		$t = PdfText::extract($pdf);
		$this->assertSame("Rechnung Nr. 4711\nGesamt betrag: 12,00 EUR\nGrüße (Test)", $t);
		$this->assertSame(1, PdfText::pages($pdf));
		$this->assertSame('', PdfText::extract('not a pdf'));
		$demo = dirname(__DIR__, 2) . '/demo-docs/Bescheid_ESt_2025.pdf';
		if (is_file($demo)) {
			$this->assertStringContainsString('Nachzahlung 412,00 EUR', PdfText::extract((string)file_get_contents($demo)));
		}
	}

	public function testHighlightBoxes(): void {
		$html = '<doc><page width="600" height="800"><word xMin="60" yMin="80" xMax="120" yMax="92">Gesamtbetrag</word><word xMin="130" yMin="80" xMax="180" yMax="92">1.234,56</word>'
			. '<word xMin="185" yMin="80" xMax="195" yMax="92">€</word><word xMin="60" yMin="100" xMax="90" yMax="112">IBAN</word><word xMin="95" yMin="100" xMax="120" yMax="112">DE89</word>'
			. '<word xMin="122" yMin="100" xMax="150" yMax="112">3704</word><word xMin="152" yMin="100" xMax="180" yMax="112">0044</word><word xMin="182" yMin="100" xMax="210" yMax="112">0532</word>'
			. '<word xMin="212" yMin="100" xMax="240" yMax="112">0130</word><word xMin="242" yMin="100" xMax="260" yMax="112">00</word></page></doc>';
		$w = Highlights::parseBbox($html);
		$this->assertCount(10, $w);
		$b = Highlights::locate($w, ['amount' => '1.234,56', 'iban' => 'DE89 3704 0044 0532 0130 00', 'none' => 'xyz']);
		$this->assertSame(['x' => 0.2167, 'y' => 0.1, 'w' => 0.0833, 'h' => 0.015], $b['amount']);
		$this->assertNear(0.1583, $b['iban']['x'], 0.0001);
		$this->assertNear(0.275, $b['iban']['w'], 0.0001);
		$this->assertTrue(!isset($b['none']));
		$tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n1\t1\t0\t0\t0\t0\t0\t0\t1000\t2000\t-1\t\n5\t1\t1\t1\t1\t1\t100\t200\t300\t40\t96\tTOTALE\n5\t1\t1\t1\t1\t2\t500\t200\t100\t40\t95\t48,50";
		$tw = Highlights::parseTsv($tsv);
		$this->assertSame(['x' => 0.5, 'y' => 0.1, 'w' => 0.1, 'h' => 0.02], Highlights::locate($tw, ['amount' => '48,50'])['amount']);
	}

	public function testToolParsing(): void {
		$this->assertSame(['deu', 'eng', 'ita', 'osd'], Tools::langs("List of available languages in \"/usr/share/tesseract-ocr/5/tessdata/\" (4):\neng\nita\nosd\ndeu\n"));
		$this->assertSame('deu+eng', Tools::langArg(['deu', 'eng', 'osd']));
		$this->assertSame('eng', Tools::langArg([]));
		$this->assertSame('5.3.0', Tools::version('tesseract 5.3.0\n leptonica-1.82.0'));
		$this->assertSame('24.02.0', Tools::version('pdftotext version 24.02.0'));
	}
}
