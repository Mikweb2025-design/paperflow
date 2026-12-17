<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CaseDossier;
use OCA\Paperflow\Domain\CaseTimeline;
use OCA\Paperflow\Tests\TestCase;

class CaseDossierTest extends TestCase {
	private function docs(): array {
		return [
			['id' => 3, 'date' => null, 'correspondent' => 'Finanzamt', 'type' => 'tax', 'typeLabel' => 'Steuer', 'amount' => null, 'currency' => '', 'name' => 'scan.pdf', 'size' => 1000, 'missing' => false],
			['id' => 2, 'date' => '2026-12-01', 'correspondent' => 'Hausverwaltung Mertens', 'type' => 'contract', 'typeLabel' => 'Vertrag', 'amount' => 112500, 'currency' => 'EUR', 'name' => 'x.PDF', 'size' => 5000, 'missing' => false],
			['id' => 1, 'date' => '2026-11-03', 'correspondent' => '../../etc/passwd', 'type' => 'letter', 'typeLabel' => 'Brief', 'amount' => null, 'currency' => '', 'name' => 'a.jpg', 'size' => 2000, 'missing' => false],
			['id' => 4, 'date' => '2026-11-03', 'correspondent' => 'Weg', 'type' => 'other', 'typeLabel' => 'Sonstiges', 'amount' => null, 'currency' => '', 'name' => 'gone.pdf', 'size' => 0, 'missing' => true],
		];
	}

	public function testNumberingByDateUndatedLast(): void {
		$p = CaseDossier::plan($this->docs());
		$this->assertSame([1, 4, 2, 3], array_column($p['entries'], 'docId'));
		$this->assertSame([1, 2, 3, 4], array_column($p['entries'], 'n'));
		$this->assertSame(3, $p['files']);
		$this->assertSame(8000, $p['bytes']);
		$this->assertNull($p['error']);
		$this->assertTrue($p['entries'][1]['missing'], 'a missing file is listed but not counted');
	}

	public function testFileNamesAreSafe(): void {
		$p = CaseDossier::plan($this->docs());
		foreach ($p['entries'] as $e) {
			$this->assertTrue(preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*$/', $e['file']) === 1, 'safe: ' . $e['file']);
			$this->assertFalse(str_contains($e['file'], '..') || str_contains($e['file'], '/') || str_contains($e['file'], '\\'));
			$this->assertTrue(strlen($e['file']) <= 120);
		}
		$this->assertSame('01_2026-11-03_etc_passwd_Brief.jpg', $p['entries'][0]['file']);
		$this->assertSame('03_2026-12-01_Hausverwaltung_Mertens_Vertrag.pdf', $p['entries'][2]['file']);
		$this->assertTrue(str_starts_with($p['entries'][3]['file'], '04_undated_'));
		$this->assertSame('bin', CaseDossier::safeExt('x.p/../df'));
		$this->assertSame('pdf', CaseDossier::safeExt('Scan.PDF'));
		$this->assertSame('bin', CaseDossier::safeExt('noext'));
		$this->assertSame('bin', CaseDossier::safeExt('a.verylongextension'));
	}

	public function testEntryNameDefence(): void {
		foreach (['../../etc/passwd', '..\\..\\win.ini', '/abs/path.pdf', "nul\0byte.pdf", '.hidden', '....', '', 'a/../b.pdf', "line\nbreak.pdf", 'ünï.pdf', str_repeat('x', 400) . '.pdf'] as $bad) {
			$n = CaseDossier::entryName($bad);
			$this->assertTrue($n !== '' && preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*$/', $n) === 1, 'unsafe: ' . json_encode($bad) . ' -> ' . $n);
			$this->assertFalse(str_contains($n, '..'));
			$this->assertTrue(strlen($n) <= 120);
		}
		$this->assertSame('file', CaseDossier::entryName('...'));
		$this->assertTrue(str_ends_with(CaseDossier::entryName(str_repeat('x', 400) . '.pdf'), '.pdf'));
		$this->assertSame('Umzug_Berlin_2027', CaseDossier::folderName('Umzug Berlin', '2027'));
		$this->assertSame('doc', CaseDossier::folderName('../..'));
	}

	public function testLimits(): void {
		$many = [];
		for ($i = 1; $i <= 5; $i++) {
			$many[] = ['id' => $i, 'date' => '2026-01-0' . $i, 'correspondent' => 'A', 'type' => 'other', 'typeLabel' => 'T', 'name' => 'a.pdf', 'size' => 100, 'missing' => false];
		}
		$p = CaseDossier::plan($many, 4, 10000, 1000);
		$this->assertSame('count', $p['error']);
		$this->assertSame(4, $p['limit']);
		$p = CaseDossier::plan($many, 10, 450, 1000);
		$this->assertSame('size', $p['error']);
		$this->assertSame(450, $p['limit']);
		$many[2]['size'] = 5000;
		$p = CaseDossier::plan($many, 10, 100000, 1000);
		$this->assertSame('file', $p['error']);
		$this->assertNull(CaseDossier::plan($many, 10, 100000, 6000)['error']);
		// missing files never count against the limits
		$gone = [['id' => 1, 'date' => null, 'correspondent' => '', 'type' => 'other', 'typeLabel' => 'T', 'name' => 'a.pdf', 'size' => 999999999, 'missing' => true]];
		$this->assertNull(CaseDossier::plan($gone)['error']);
		$this->assertSame(250 * 1024 * 1024, CaseDossier::MAX_BYTES);
	}

	public function testMergeableOnlyPdfsInOrder(): void {
		$p = CaseDossier::plan($this->docs());
		$m = CaseDossier::mergeable($p['entries']);
		$this->assertSame([2, 3], array_column($m, 'docId'), 'the jpg and the missing file stay out of the merged pdf');
	}

	public function testIndexPdfIsAValidPdfWithAllSections(): void {
		$p = CaseDossier::plan($this->docs());
		$items = [['label' => 'Mietvertrag (neu)', 'kind' => 'document', 'due' => null, 'done' => true, 'docNo' => 3], ['label' => 'Anmeldung (äöü €)', 'kind' => 'task', 'due' => '2027-03-15', 'done' => false, 'docNo' => null]];
		$tl = CaseTimeline::build([['id' => 1, 'date' => '2026-11-03', 'correspondent' => 'Weg', 'name' => 'a', 'typeLabel' => 'Brief']], [], [['id' => 1, 'kind' => 'note', 'text' => str_repeat('Lange Notiz ', 30), 'date' => '2026-12-02', 'created' => 1]]);
		foreach (['en', 'de', 'it'] as $lang) {
			$pdf = CaseDossier::indexPdf(['title' => 'Umzug (Test) \\ <b>x</b>', 'note' => "Zeile eins\nZeile zwei", 'status' => 'open', 'start' => '2027-03-01', 'created' => 1798000000, 'closed' => null], $p['entries'], $items, $tl, $lang, '2026-12-17', true);
			$this->assertTrue(str_starts_with($pdf, '%PDF-1.4') && str_ends_with(trim($pdf), '%%EOF'), $lang . ' pdf frame');
			$this->assertTrue(str_contains($pdf, '/Type /Page '), 'has a page');
			$this->assertTrue(str_contains($pdf, 'xref'));
		}
		$pdf = CaseDossier::indexPdf(['title' => 'Umzug', 'note' => '', 'status' => 'done', 'start' => null, 'created' => 1798000000, 'closed' => 1798100000], $p['entries'], $items, $tl, 'de', '2026-12-17');
		$this->assertTrue(str_contains($pdf, 'Inhaltsverzeichnis') && str_contains($pdf, 'Checkliste') && str_contains($pdf, 'Verlauf'));
		$this->assertTrue(str_contains($pdf, '01_2026-11-03_etc_passwd_Brief.jpg'));
		$this->assertTrue(str_contains($pdf, 'Datei fehlt'));
		$this->assertTrue(str_contains($pdf, '1 von 2 Punkten') || str_contains($pdf, 'Punkten erledigt'));
		// no raw parentheses or backslashes of the title break the content stream
		$esc = CaseDossier::indexPdf(['title' => 'A (b) \\ c', 'note' => '', 'status' => 'open', 'start' => null, 'created' => 1, 'closed' => null], [], [], [], 'en', '2026-12-17');
		$this->assertTrue(str_contains($esc, 'A \\(b\\) \\\\ c'));
	}

	public function testIndexPdfPaginatesLargeDossiers(): void {
		$docs = [];
		for ($i = 1; $i <= 120; $i++) {
			$docs[] = ['id' => $i, 'date' => '2026-01-01', 'correspondent' => 'Sender ' . $i, 'type' => 'other', 'typeLabel' => 'Sonstiges', 'amount' => $i * 100, 'currency' => 'EUR', 'name' => 'a.pdf', 'size' => 10, 'missing' => false];
		}
		$p = CaseDossier::plan($docs);
		$pdf = CaseDossier::indexPdf(['title' => 'Big', 'note' => '', 'status' => 'open', 'start' => null, 'created' => 1, 'closed' => null], $p['entries'], [], [], 'en', '2026-12-17');
		preg_match('/\/Count (\d+)/', $pdf, $m);
		$this->assertTrue((int)$m[1] >= 4, 'pages: ' . $m[1]);
		$this->assertTrue(str_contains($pdf, 'Page 1 of ' . $m[1]));
	}

	public function testTimelineOrderingAndKinds(): void {
		$tl = CaseTimeline::build(
			[['id' => 1, 'date' => '2026-11-03', 'correspondent' => 'Weg', 'name' => 'a', 'typeLabel' => 'Brief'], ['id' => 2, 'date' => null, 'correspondent' => '', 'name' => 'b.pdf', 'typeLabel' => 'X', 'addedAt' => 1798000000]],
			[['id' => 5, 'label' => 'Pay', 'due' => '2026-11-03', 'done' => false, 'kind' => 'task', 'docId' => null], ['id' => 6, 'label' => 'No date', 'due' => null, 'done' => false, 'kind' => 'task', 'docId' => null]],
			[['id' => 1, 'kind' => 'system', 'text' => 'created', 'date' => '2026-11-01', 'created' => 1], ['id' => 2, 'kind' => 'note', 'text' => 'hello', 'date' => null, 'created' => 1798000000]]
		);
		$this->assertSame(['system', 'doc', 'deadline', 'doc', 'note'], array_column($tl, 'kind'));
		$this->assertSame('b.pdf', $tl[3]['text'], 'a document without a date uses its name and the day it was added');
		$this->assertSame(5, count($tl));
	}
}
