<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\StackSplit;
use OCA\Paperflow\Tests\TestCase;

class StackSplitTest extends TestCase {
	private function p(array $o = []): array {
		return $o + ['index' => 0, 'text' => 'Sehr geehrte Damen und Herren, anbei erhalten Sie die gewünschten Unterlagen.', 'inkRatio' => 0.12, 'words' => 180, 'hasSeparatorCode' => false,
			'pageXofY' => null, 'firstLines' => [], 'width' => 595, 'height' => 842];
	}

	private function blank(): array {
		return $this->p(['text' => '', 'inkRatio' => 0.002, 'words' => 0]);
	}

	/** assign indexes */
	private function stack(array $pages): array {
		foreach ($pages as $i => &$p) {
			$p['index'] = $i;
		}
		return $pages;
	}

	private function ranges(array $r): array {
		return array_map(fn ($d) => [$d['from'], $d['to']], $r['documents']);
	}

	public function testBlankSeparatedStack(): void {
		$pages = $this->stack([$this->p(), $this->p(), $this->p(), $this->blank(), $this->p(), $this->p(), $this->blank(), $this->p(), $this->p(), $this->p()]);
		$r = StackSplit::detect($pages);
		$this->assertSame([[0, 2], [4, 5], [7, 9]], $this->ranges($r));
		$this->assertSame([3, 6], $r['separators']);
		$this->assertSame([], $r['uncertain']);
		$this->assertFalse($r['duplex']);
		$this->assertContains('blank_page', $r['documents'][1]['reasons']);
		$this->assertTrue($r['documents'][1]['confidence'] >= 0.7);
		$this->assertSame([4, 5], $r['documents'][1]['pages']);
		// several blank sheets in a row are one separator
		$two = $this->stack([$this->p(), $this->blank(), $this->blank(), $this->p(), $this->p()]);
		$t = StackSplit::detect($two);
		$this->assertSame([[0, 0], [3, 4]], $this->ranges($t));
		$this->assertSame([1, 2], $t['separators']);
		$this->assertContains('multiple_blank_pages', $t['documents'][1]['reasons']);
	}

	public function testSeparatorCodeSheets(): void {
		$sheet = $this->p(['hasSeparatorCode' => true, 'text' => '', 'inkRatio' => 0.2, 'words' => 0]);
		$byText = $this->p(['text' => 'PAPERFLOW SEPARATOR', 'inkRatio' => 0.1, 'words' => 2]);
		$pages = $this->stack([$this->p(['senderGuess' => 'Nordwind GmbH']), $this->p(['senderGuess' => 'Nordwind GmbH']), $sheet, $this->p(['senderGuess' => 'Nordwind GmbH']), $byText, $this->p(['senderGuess' => 'Nordwind GmbH'])]);
		$r = StackSplit::detect($pages);
		$this->assertSame([[0, 1], [3, 3], [5, 5]], $this->ranges($r));
		$this->assertSame([2, 4], $r['separators']);
		$this->assertContains('separator_code', $r['documents'][1]['reasons']);
		$this->assertSame(1.0, $r['documents'][1]['confidence']);
		$this->assertSame(StackSplit::PAYLOAD, StackSplit::separatorPayload());
		$this->assertStringContainsString('PAPERFLOW', StackSplit::separatorPayload());
		// the payload round-trips through the detector
		$rt = StackSplit::detect($this->stack([$this->p(), $this->p(['text' => StackSplit::separatorPayload()]), $this->p()]));
		$this->assertSame([[0, 0], [2, 2]], $this->ranges($rt));
	}

	public function testPageXofYStack(): void {
		$x = fn (int $a, int $b) => $this->p(['pageXofY' => ['x' => $a, 'y' => $b]]);
		$pages = $this->stack([$x(1, 2), $x(2, 2), $x(1, 3), $x(2, 3), $x(3, 3), $x(1, 1)]);
		$r = StackSplit::detect($pages);
		$this->assertSame([[0, 1], [2, 4], [5, 5]], $this->ranges($r));
		$this->assertContains('page_one_restart', $r['documents'][1]['reasons']);
		$this->assertContains('page_sequence_consistent', $r['documents'][1]['reasons']);
		// only the text carries the numbering (no pageXofY from the caller): Seite / page / pagina
		$t = fn (string $s) => $this->p(['text' => 'Betreff ... ' . $s]);
		$parsed = StackSplit::detect($this->stack([$t('Seite 1 von 2'), $t('Seite 2 von 2'), $t('Page 1 of 2'), $t('Page 2 of 2'), $t('pagina 1 di 1')]));
		$this->assertSame([[0, 1], [2, 3], [4, 4]], $this->ranges($parsed));
		$this->assertSame(['x' => 2, 'y' => 5], StackSplit::pageXofY('... Pagina 2 di 5'));
		$this->assertNull(StackSplit::pageXofY('Rechnung 12 von 40 Posten'));
		// a previous document with a missing page still splits, and says so
		$inc = StackSplit::detect($this->stack([$x(1, 3), $x(1, 2), $x(2, 2)]));
		$this->assertSame([[0, 0], [1, 2]], $this->ranges($inc));
		$this->assertContains('previous_incomplete', $inc['documents'][1]['reasons']);
	}

	public function testLetterheadChangeStack(): void {
		$s = fn (string $name, string $date) => $this->p(['senderGuess' => $name, 'dateGuess' => $date, 'firstLines' => [$name, 'Musterstraße 1']]);
		$pages = $this->stack([
			$s('Stadtwerke Nordhafen GmbH', '2026-11-03'), $s('Stadtwerke Nordhafen GmbH', '2026-11-03'),
			$s('Praxis Dr. Roth', '2026-11-10'),
			$s('Elektro Wagner', '2026-11-20'), $s('Elektro Wagner', '2026-11-20'),
		]);
		$r = StackSplit::detect($pages);
		$this->assertSame([[0, 1], [2, 2], [3, 4]], $this->ranges($r));
		$this->assertContains('sender_change', $r['documents'][1]['reasons']);
		$this->assertContains('new_date_and_sender', $r['documents'][2]['reasons']);
		// legal form and case differences are the same sender
		$same = $this->stack([$this->p(['senderGuess' => 'ACME GmbH']), $this->p(['senderGuess' => 'Acme']), $this->p(['senderGuess' => 'ACME GmbH & Co. KG'])]);
		$this->assertSame([[0, 2]], $this->ranges(StackSplit::detect($same)));
		// letterhead lines only (no sender guess)
		$lh = $this->stack([$this->p(['firstLines' => ['Brauhaus Falkenberg', 'Hauptstr. 4']]), $this->p(['firstLines' => ['Zahnarztpraxis Linde', 'Gartenweg 2']]), $this->p(['firstLines' => ['Zahnarztpraxis Linde', 'Gartenweg 2']])]);
		$u = StackSplit::detect($lh);
		$this->assertSame([[0, 2]], $this->ranges($u), 'a letterhead change alone is not enough in conservative mode');
		$this->assertSame([1], $u['uncertain']);
	}

	public function testSingleMultiPageLetterIsNeverSplit(): void {
		$lines = ['Hansa Logistik AG', 'Kaiserstraße 7'];
		$pages = $this->stack([
			$this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02', 'firstLines' => $lines, 'pageXofY' => ['x' => 1, 'y' => 4]]),
			$this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02', 'firstLines' => $lines, 'pageXofY' => ['x' => 2, 'y' => 4]]),
			$this->blank(),
			$this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-12-01', 'firstLines' => ['Anlage', ''], 'pageXofY' => ['x' => 3, 'y' => 4], 'width' => 842, 'height' => 595]),
			$this->p(['senderGuess' => 'Hansa Logistik AG', 'pageXofY' => ['x' => 4, 'y' => 4], 'amountGuess' => 100]),
		]);
		foreach (['conservative', 'balanced', 'aggressive'] as $mode) {
			$r = StackSplit::detect($pages, ['aggressiveness' => $mode]);
			$this->assertSame([[0, 4]], $this->ranges($r), $mode);
			$this->assertSame([], $r['uncertain'], $mode);
		}
		// without numbering: same sender, same date, no signals
		$plain = $this->stack([$this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02']), $this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02']), $this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02'])]);
		$r = StackSplit::detect($plain, ['aggressiveness' => 'aggressive']);
		$this->assertSame([[0, 2]], $this->ranges($r));
		$this->assertSame(1.0, $r['documents'][0]['confidence']);
		$this->assertCount(1, StackSplit::detect([$this->p()])['documents']);
	}

	public function testSeparatorSheetBeatsSequenceOnlyWhenExplicit(): void {
		$x = fn (int $a, int $b) => $this->p(['pageXofY' => ['x' => $a, 'y' => $b]]);
		// a plain blank sheet inside a consistent sequence is a blank back, never a split
		$r = StackSplit::detect($this->stack([$x(1, 3), $this->blank(), $x(2, 3), $x(3, 3)]));
		$this->assertSame([[0, 3]], $this->ranges($r));
		$this->assertSame([], $r['separators']);
		// the deliberate separator code is obeyed and says so
		$sheet = $this->p(['hasSeparatorCode' => true, 'text' => '', 'words' => 0]);
		$c = StackSplit::detect($this->stack([$x(1, 3), $x(2, 3), $sheet, $x(3, 3)]));
		$this->assertCount(2, $c['documents']);
		$this->assertContains('overrides_page_sequence', $c['documents'][1]['reasons']);
	}

	public function testDoubleSidedScansWithBlankBacks(): void {
		$a = fn () => $this->p(['senderGuess' => 'Hansa Logistik AG', 'dateGuess' => '2026-11-02']);
		$b = fn () => $this->p(['senderGuess' => 'Praxis Dr. Roth', 'dateGuess' => '2026-11-09']);
		$pages = $this->stack([$a(), $this->blank(), $a(), $this->blank(), $b(), $this->blank(), $b(), $this->blank()]);
		$r = StackSplit::detect($pages);
		$this->assertTrue($r['duplex']);
		$this->assertSame([[0, 3], [4, 7]], $this->ranges($r), 'blank backs are not separators');
		$this->assertSame([], $r['separators']);
		$this->assertSame([], $r['dropped']);
		$this->assertContains('duplex_blank_backs', $r['documents'][0]['reasons']);
		$d = StackSplit::detect($pages, ['dropBlankBacks' => true]);
		$this->assertSame([1, 3, 5, 7], $d['dropped']);
		$this->assertSame([0, 2], $d['documents'][0]['pages']);
		$this->assertSame([4, 6], $d['documents'][1]['pages']);
		$this->assertSame([], $d['separators']);
		// a blank page inside a document of an ordinary stack: uncertain (could be a separator), not split by default
		$one = $this->stack([$a(), $a(), $this->blank(), $a()]);
		$u = StackSplit::detect($one);
		$this->assertSame([[0, 3]], $this->ranges($u));
		$this->assertSame([3], $u['uncertain']);
		$this->assertTrue($u['documents'][0]['confidence'] < 0.7);
		// the user knows their scanner: drop the blank, one clean document
		$dd = StackSplit::detect($one, ['dropBlankBacks' => true]);
		$this->assertSame([[0, 3]], $this->ranges($dd));
		$this->assertSame([2], $dd['dropped']);
		$this->assertSame([], $dd['uncertain']);
		$this->assertSame([0, 1, 3], $dd['documents'][0]['pages']);
		// ... and the aggressive mode splits at it
		$ag = StackSplit::detect($one, ['aggressiveness' => 'aggressive']);
		$this->assertSame([[0, 1], [3, 3]], $this->ranges($ag));
		// dropBlankBacks still honours real boundaries behind the blank
		$mix = $this->stack([$a(), $this->blank(), $b(), $b()]);
		$m = StackSplit::detect($mix, ['dropBlankBacks' => true]);
		$this->assertSame([[0, 1], [2, 3]], $this->ranges($m));
		$this->assertSame([1], $m['dropped']);
	}

	public function testUncertainAndAggressiveness(): void {
		$a = $this->p(['senderGuess' => 'Hansa Logistik AG']);
		$b = $this->p(['senderGuess' => 'Praxis Dr. Roth']);
		$pages = $this->stack([$a, $a, $b, $b]);
		$c = StackSplit::detect($pages);
		$this->assertSame([[0, 3]], $this->ranges($c), 'sender change alone is not enough by default');
		$this->assertSame([2], $c['uncertain']);
		$this->assertTrue($c['documents'][0]['confidence'] < 0.5);
		$bal = StackSplit::detect($pages, ['aggressiveness' => 'balanced']);
		$this->assertSame([[0, 1], [2, 3]], $this->ranges($bal));
		$this->assertSame([], $bal['uncertain']);
		// page size change alone: uncertain (and ignored when the sender is demonstrably the same); with a sender change: split
		$same = StackSplit::detect($this->stack([$a, $a, $this->p(['width' => 226, 'height' => 800, 'senderGuess' => 'Hansa Logistik AG'])]));
		$this->assertSame([[0, 2]], $this->ranges($same));
		$this->assertSame([], $same['uncertain']);
		$receipt = $this->p(['width' => 226, 'height' => 800]);
		$s = StackSplit::detect($this->stack([$this->p(), $this->p(), $receipt]));
		$this->assertSame([[0, 2]], $this->ranges($s));
		$this->assertSame([2], $s['uncertain']);
		$s2 = StackSplit::detect($this->stack([$a, $a, $this->p(['width' => 226, 'height' => 800, 'senderGuess' => 'Baumarkt Kranich'])]));
		$this->assertSame([[0, 1], [2, 2]], $this->ranges($s2));
		$this->assertContains('page_size_change', $s2['documents'][1]['reasons']);
		// new date + amount from the same sender (two invoices) is uncertain, not a split
		$inv = StackSplit::detect($this->stack([$this->p(['senderGuess' => 'Hansa', 'dateGuess' => '2026-10-01', 'amountGuess' => 100]), $this->p(['senderGuess' => 'Hansa', 'dateGuess' => '2026-11-01', 'amountGuess' => 200])]));
		$this->assertCount(1, $inv['documents']);
		$this->assertSame([], $inv['uncertain'], 'too weak to even mention');
	}

	public function testEdgesAndPlan(): void {
		$this->assertSame([], StackSplit::detect([])['documents']);
		$onlyBlank = StackSplit::detect($this->stack([$this->blank(), $this->blank()]));
		$this->assertSame([], $onlyBlank['documents']);
		// leading and trailing blank sheets belong to no document
		$e = StackSplit::detect($this->stack([$this->blank(), $this->p(), $this->p(), $this->blank()]));
		$this->assertSame([[1, 2]], $this->ranges($e));
		$this->assertSame([0, 3], $e['separators']);
		// custom page indexes are reported, not array positions
		$pg = $this->stack([$this->p(), $this->blank(), $this->p()]);
		foreach ($pg as $i => &$q) {
			$q['index'] = $i + 10;
		}
		unset($q);
		$this->assertSame([[10, 10], [12, 12]], $this->ranges(StackSplit::detect($pg)));

		$docs = [['from' => 0, 'to' => 2], ['from' => 4, 'to' => 5], ['from' => 7, 'to' => 9]];
		$plan = StackSplit::plan($docs, 'scan 2026-12-04.pdf');
		$this->assertSame('scan 2026-12-04 – part 1', $plan['parts'][0]['name']);
		$this->assertSame('scan 2026-12-04 – part 3', $plan['parts'][2]['name']);
		$this->assertSame(['from' => 4, 'to' => 5, 'name' => 'scan 2026-12-04 – part 2'], $plan['parts'][1]);
		$this->assertSame('.pdf', $plan['ext']);
		$this->assertSame('Stapel – part 1', StackSplit::plan(['documents' => $docs], 'Stapel')['parts'][0]['name']);
		$this->assertSame('Stapel', StackSplit::plan([['from' => 0, 'to' => 3]], 'Stapel.pdf')['parts'][0]['name'], 'one document keeps the base name');
		$this->assertSame([], StackSplit::plan([], 'x.pdf')['parts']);
	}
}
