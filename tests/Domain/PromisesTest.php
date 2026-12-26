<?php

declare(strict_types=1);

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Promises;
use OCA\Paperflow\Tests\TestCase;

class PromisesTest extends TestCase {
	private function doc(int $id, string $date, string $text, array $more = []): array {
		return $more + ['id' => $id, 'name' => 'd' . $id . '.pdf', 'correspondent' => 'Stadtwerke Nordhafen', 'base' => 'invoice', 'type' => 'invoice', 'date' => $date, 'amount' => null,
			'currency' => 'EUR', 'invoiceNo' => null, 'shared' => false, 'text' => $text];
	}

	private function tx(string $date, int $cents, string $who = 'STADTWERKE NORDHAFEN GMBH', string $ref = ''): array {
		return ['date' => $date, 'amount' => $cents, 'currency' => 'EUR', 'counterparty' => $who, 'reference' => $ref, 'text' => '', 'statementId' => 900, 'statementName' => 'st.pdf'];
	}

	private const GUTHABEN = "Jahresabrechnung\nSie haben 720,00 € gezahlt. Ihr Guthaben beträgt 86,35 €.\nWir überweisen ihnen den Betrag innerhalb von 14 Tagen auf Ihr Konto.";

	public function testExtractGermanItalianEnglish(): void {
		$p = Promises::extract($this->doc(1, '2026-03-01', self::GUTHABEN));
		$this->assertCount(1, $p);
		$this->assertSame(8635, $p[0]['cents']);
		$this->assertSame('2026-03-15', $p[0]['deadline']);
		$this->assertSame('transfer', $p[0]['kind']);
		$it = Promises::extract($this->doc(2, '2026-03-01', 'Le sarà accreditato un rimborso di € 45,20 entro il 31/03/2026.'));
		$this->assertSame(4520, $it[0]['cents']);
		$this->assertSame('2026-03-31', $it[0]['deadline']);
		$en = Promises::extract($this->doc(3, '2026-12-28', 'We will refund £ 12.50 to your card within 10 working days.'));
		$this->assertSame(1250, $en[0]['cents']);
		$this->assertSame('GBP', $en[0]['currency']);
		$this->assertSame('2027-01-07', $en[0]['deadline'], 'across the year end');
	}

	public function testNoPromiseWithoutAClearOne(): void {
		foreach ([
			'Falls ein Guthaben von 10,00 € entsteht, erstatten wir es.',
			'Eine Erstattung ist ausgeschlossen, es wird nicht erstattet: 25,00 €.',
			'Bitte überweisen Sie 99,00 € bis zum 10.04.2026.',
			'If you cancel, we refund 20,00 €.',
			'Nessun rimborso di 30,00 € è previsto.',
			'Ihr Guthaben steht fest.',
			'Gutschein: Guthaben 25,00 €.',
		] as $text) {
			$this->assertSame([], Promises::extract($this->doc(1, '2026-03-01', $text)), $text);
		}
		$this->assertSame([], Promises::extract($this->doc(1, '2026-03-01', self::GUTHABEN, ['base' => 'bank'])));
		$this->assertSame([], Promises::extract($this->doc(1, '2026-03-01', self::GUTHABEN, ['date' => null])));
	}

	public function testCreditNoteAndOffset(): void {
		$c = Promises::extract($this->doc(1, '2026-03-01', "Gutschrift\nPosition 1 zurückgenommen", ['amount' => -1999]));
		$this->assertSame(1999, $c[0]['cents']);
		$this->assertTrue($c[0]['creditNote']);
		$o = Promises::extract($this->doc(2, '2026-03-01', 'Ihr Guthaben von 30,00 € wird mit der nächsten Rechnung verrechnet.'));
		$this->assertSame('offset', $o[0]['kind']);
		$two = Promises::extract($this->doc(4, '2026-12-18', "Sie erhalten eine Gutschrift über 15,00 €.\nDer Betrag wird mit der nächsten Rechnung verrechnet."));
		$this->assertSame('offset', $two[0]['kind'], 'said in the next sentence');
		$docs = [$this->doc(2, '2026-03-01', 'Ihr Guthaben von 30,00 € wird mit der nächsten Rechnung verrechnet.')];
		$this->assertSame('offset', Promises::build($docs, [], [], '2026-05-01')['items'][0]['status']);
		$docs[] = $this->doc(3, '2026-04-01', 'Abschlag 80,00 €, abzüglich Gutschrift 30,00 €, zu zahlen 50,00 €.');
		$r = Promises::build($docs, [], [], '2026-05-01')['items'][0];
		$this->assertSame('settled', $r['status']);
		$this->assertSame(3, $r['later']['id']);
	}

	public function testArrivedNeedsSenderOrNumber(): void {
		$docs = [$this->doc(1, '2026-03-01', self::GUTHABEN . "\nKundennummer: 4471-90213")];
		$a = Promises::build($docs, [$this->tx('2026-03-09', 8635)], [], '2026-05-01');
		$this->assertSame('arrived', $a['items'][0]['status']);
		$this->assertSame(8, $a['items'][0]['days']);
		$b = Promises::build($docs, [$this->tx('2026-03-09', 8635, 'PAYCO', 'Kd 447190213')], [], '2026-05-01');
		$this->assertSame('arrived', $b['items'][0]['status'], 'the number of the letter in the booking');
		$c = Promises::build($docs, [$this->tx('2026-03-09', 8635, 'Erika Muster')], [], '2026-05-01');
		$this->assertSame('maybe', $c['items'][0]['status']);
		$d = Promises::build($docs, [$this->tx('2026-03-09', 8635, 'Erika Muster')], ['1:8635' => 'no'], '2026-05-01');
		$this->assertSame('unchecked', $d['items'][0]['status'], 'rejected booking, statements end before the date');
		$e = Promises::build($docs, [$this->tx('2026-03-09', 8636), $this->tx('2026-02-01', 8635)], [], '2026-05-01');
		$this->assertSame(null, $e['items'][0]['booking'], 'other amount or long before the letter');
	}

	public function testOverdueOnlyWhenStatementsReachFarEnough(): void {
		$docs = [$this->doc(1, '2026-03-01', self::GUTHABEN)];
		$this->assertSame('waiting', Promises::build($docs, [], [], '2026-03-18')['items'][0]['status'], 'three days of grace');
		$this->assertSame('unchecked', Promises::build($docs, [], [], '2026-03-19')['items'][0]['status'], 'no statement at all');
		$this->assertSame('unchecked', Promises::build($docs, [$this->tx('2026-03-10', 100)], [], '2026-04-01')['items'][0]['status']);
		$r = Promises::build($docs, [$this->tx('2026-03-30', 100)], [], '2026-04-01');
		$this->assertSame('overdue', $r['items'][0]['status']);
		$this->assertSame('2026-03-30', $r['covered']);
		$this->assertSame(8635, $r['totals'][0]['overdue']);
		$debit = Promises::build($docs, [$this->tx('2026-03-30', -8635)], [], '2026-04-01');
		$this->assertSame('overdue', $debit['items'][0]['status'], 'a debit shows the reach of the statements, it is never the refund');
		$plain = Promises::build([$this->doc(1, '2026-03-01', 'Wir erstatten ihnen 10,00 €.')], [], [], '2026-03-10')['items'][0];
		$this->assertTrue($plain['assumed']);
		$this->assertSame('2026-04-12', $plain['deadline']);
	}

	public function testOneBookingPaysOnePromiseAndTwinsMerge(): void {
		$docs = [$this->doc(1, '2026-01-05', 'Wir erstatten ihnen 10,00 €.'), $this->doc(2, '2026-06-05', 'Wir erstatten ihnen 10,00 €.')];
		$r = Promises::build($docs, [$this->tx('2026-01-20', 1000)], [], '2026-09-01');
		$this->assertCount(2, $r['items']);
		$by = array_column($r['items'], 'status', 'docId');
		$this->assertSame('arrived', $by[1]);
		$this->assertSame('unchecked', $by[2]);
		$twin = Promises::build([$docs[0], $this->doc(3, '2026-01-12', 'Ihr Guthaben: 10,00 €.')], [], [], '2026-02-01');
		$this->assertCount(1, $twin['items']);
		$this->assertSame(3, $twin['items'][0]['also'][0]['id']);
		$named = Promises::build([$this->doc(1, '2026-01-05', 'Wir erstatten ihnen 10,00 €.', ['correspondent' => 'Other AG']), $this->doc(2, '2026-01-06', 'Wir erstatten ihnen 10,00 €.')],
			[$this->tx('2026-01-20', 1000)], [], '2026-02-01');
		$this->assertSame('arrived', array_column($named['items'], 'status', 'docId')[2], 'the named sender wins the booking');
	}

	public function testMarksEmptyAndOrder(): void {
		$empty = Promises::build([], [], [], '2026-12-26');
		$this->assertSame([], $empty['items']);
		$this->assertSame([], $empty['totals']);
		$docs = [$this->doc(1, '2026-03-01', self::GUTHABEN)];
		$got = Promises::build($docs, [], ['1:8635' => 'got'], '2026-09-01');
		$this->assertSame('got', $got['items'][0]['status']);
		$this->assertSame(0, $got['totals'][0]['open']);
		$drop = Promises::build($docs, [], ['1:8635' => 'drop'], '2026-09-01');
		$this->assertSame([], $drop['items']);
		$this->assertCount(1, $drop['dropped']);
		$this->assertSame([], Promises::build([$this->doc(1, '2020-01-01', self::GUTHABEN)], [], [], '2026-12-26')['items'], 'too old');
	}
}
