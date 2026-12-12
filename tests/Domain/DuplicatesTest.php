<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Duplicates;
use OCA\Paperflow\Tests\TestCase;

class DuplicatesTest extends TestCase {
	/** the sample archive as documents (id = index) */
	private function docs(): array {
		$out = [];
		foreach ($this->samples() as $i => $s) {
			$e = $s['expect'];
			$out[] = ['id' => $i + 1, 'created' => 1000 + $i, 'correspondent' => $e['correspondent'] ?? null, 'invoiceNo' => $e['invoiceNo'] ?? null,
				'amount' => $e['amount'] ?? null, 'date' => $e['date'] ?? null, 'text' => $s['text']];
		}
		return $out;
	}

	/** an OCR'd re-scan: a few characters changed, line breaks moved */
	private function ocrNoise(string $t): string {
		$t = str_replace(['ß', 'Rechnungsdatum', "\n"], ['ss', 'Rechnungsdaturn', ' '], $t);
		return (string)preg_replace('/ {2,}/', ' ', $t);
	}

	public function testNoFalsePositivesInTheSampleArchive(): void {
		// monthly bills of the same supplier share most of their text but are different invoices
		$this->assertSame([], Duplicates::groups($this->docs()));
	}

	public function testSameTemplateOnDifferentDatesIsNoCopy(): void {
		// payslips of two months: same template, same net amount (a salary does not change), a different month
		$tpl = implode(' ', array_map(fn ($i) => 'wort' . $i, range(1, 150)));
		$mk = fn (int $id, string $date, string $month) => ['id' => $id, 'created' => 1000 + $id, 'correspondent' => 'STRATO GmbH', 'invoiceNo' => null, 'amount' => 252086,
			'date' => $date, 'text' => $tpl . ' Im ' . $month . ' 2026 Ueberweisung'];
		$may = $mk(1, '2026-05-31', 'Mai');
		$june = $mk(2, '2026-06-30', 'Juni');
		$this->assertTrue(Duplicates::jaccard($may['text'], $june['text']) > 0.9, 'the texts really are near-identical');
		$this->assertSame([], Duplicates::find($june, [$may]), 'another month is another document');
		$this->assertSame([], Duplicates::groups([$may, $june]));
		// the same month twice is a real copy
		$again = $mk(3, '2026-06-30', 'Juni');
		$this->assertSame(1, count(Duplicates::find($again, [$june])));
		// no date on one side: the text decides as before
		$undated = ['date' => null] + $mk(4, '', 'Juni');
		$this->assertSame(1, count(Duplicates::find($undated, [$june])));
	}

	public function testRescanIsFoundByText(): void {
		$docs = $this->docs();
		$orig = $docs[5];
		$copy = ['id' => 99, 'created' => 5000, 'correspondent' => null, 'invoiceNo' => null, 'amount' => null, 'date' => null, 'text' => $this->ocrNoise($orig['text'])];
		$this->assertTrue(Duplicates::jaccard($orig['text'], $copy['text']) > 0.9);
		$hits = Duplicates::find($copy, $docs);
		$this->assertCount(1, $hits);
		$this->assertSame(6, $hits[0]['id']);
		$this->assertSame('same_text', $hits[0]['reasons'][0]['code']);
		$g = Duplicates::groups(array_merge($docs, [$copy]));
		$this->assertCount(1, $g);
		$this->assertSame(['original' => 6, 'copies' => [99]], ['original' => $g[0]['original'], 'copies' => $g[0]['copies']]);
	}

	public function testSameInvoiceNumberAndSameAmountDate(): void {
		$a = ['id' => 1, 'correspondent' => 'Ditta Rossi S.r.l.', 'invoiceNo' => '2026/117', 'amount' => 54000, 'date' => '2026-11-02'];
		$b = ['id' => 2, 'correspondent' => 'DITTA ROSSI SRL', 'invoiceNo' => '2026-117', 'amount' => 54000, 'date' => '2026-11-02'];
		$r = Duplicates::compare($a, $b);
		$this->assertSame(0.95, $r['score']);
		$this->assertSame(['same_invoice', 'same_amount_date'], array_column($r['reasons'], 'code'), 'legal form and separators ignored');
		$this->assertNull(Duplicates::compare($a, ['correspondent' => 'Studio Bianchi'] + $b), 'same number at another supplier is fine');
		$c = ['id' => 3, 'correspondent' => 'Ditta Rossi', 'amount' => 54000, 'date' => '2026-11-02'];
		$this->assertSame(['same_amount_date'], array_column(Duplicates::compare($a, $c)['reasons'], 'code'));
		$this->assertNull(Duplicates::compare($a, ['date' => '2026-11-03'] + $c));
		$this->assertSame(['same_file'], array_column(Duplicates::compare(['hash' => 'abc'], ['hash' => 'abc'])['reasons'], 'code'));
	}

	public function testVetoOnDifferentNumberOrAmount(): void {
		$t = $this->samples()[5]['text'];
		$a = ['id' => 1, 'invoiceNo' => 'SW-2026-04177', 'text' => $t];
		$b = ['id' => 2, 'invoiceNo' => 'SW-2026-04178', 'text' => str_replace('SW-2026-04177', 'SW-2026-04178', $t)];
		$this->assertTrue(Duplicates::similarity(Duplicates::minhash($a['text']), Duplicates::minhash($b['text'])) < 0.98);
		$this->assertNull(Duplicates::compare($a, $b), 'a different invoice number vetoes similar text');
		$this->assertSame('same_text', Duplicates::compare($a, ['invoiceNo' => 'SW-2026-04177'] + $b)['reasons'][0]['code'] ?? null);
	}

	public function testSignaturesPackAndCompare(): void {
		$t = $this->samples()[6]['text'];
		$sig = Duplicates::minhash($t);
		$this->assertCount(Duplicates::HASHES, $sig);
		$packed = Duplicates::signature($t);
		$this->assertSame(684, strlen($packed));
		$this->assertSame($sig, Duplicates::unpack($packed));
		$this->assertNull(Duplicates::unpack('garbage'));
		$this->assertSame('', Duplicates::signature('too short'));
		// stored signatures work without the text
		$hits = Duplicates::find(['id' => 1, 'signature' => $packed], [['id' => 2, 'signature' => Duplicates::signature($this->ocrNoise($t))], ['id' => 3, 'signature' => Duplicates::signature($this->samples()[7]['text'])]]);
		$this->assertSame([2], array_column($hits, 'id'));
		$this->assertNear(1.0, Duplicates::jaccard($t, $t));
	}

	public function testGroupsScaleWithBlocking(): void {
		$docs = [];
		for ($i = 1; $i <= 1500; $i++) {
			$docs[] = ['id' => $i, 'correspondent' => 'Supplier ' . ($i % 97), 'invoiceNo' => 'INV-' . $i, 'amount' => 1000 + $i, 'date' => '2026-01-01'];
		}
		$docs[] = ['id' => 2000, 'correspondent' => 'Supplier ' . (700 % 97), 'invoiceNo' => 'inv 700', 'amount' => 5, 'date' => '2026-02-01'];
		$t = microtime(true);
		$g = Duplicates::groups($docs);
		$this->assertTrue(microtime(true) - $t < 2.0, 'blocking keys, not n^2 comparisons');
		$this->assertSame([['original' => 700, 'copies' => [2000]]], array_map(fn ($x) => ['original' => $x['original'], 'copies' => $x['copies']], $g));
	}
}
