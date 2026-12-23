<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Thread;
use OCA\Paperflow\Tests\TestCase;

class ThreadTest extends TestCase {
	private function doc(int $id, ?string $date, string $text, array $x = []): array {
		return $x + ['id' => $id, 'name' => "d$id.pdf", 'correspondent' => 'Nordstern Versicherung', 'type' => 'letter', 'base' => 'letter', 'date' => $date, 'amount' => null, 'currency' => 'EUR', 'due' => null, 'paid' => false, 'invoiceNo' => null, 'shared' => false, 'text' => $text];
	}

	private function claim(): array {
		return [
			$this->doc(1, '2026-10-02', "Schadennummer: SF-2026-44871\nWir haben Ihre Meldung erhalten."),
			$this->doc(2, '2026-10-20', "Rechnung zum Schaden SF-2026-44871\nRechnungsnummer: WK-77120\nBetrag 640,00 EUR", ['correspondent' => 'Autohaus Kranz', 'type' => 'invoice', 'base' => 'invoice', 'amount' => 64000, 'due' => '2027-01-05', 'invoiceNo' => 'WK-77120']),
			$this->doc(3, '2026-11-03', "Unser Zeichen\nSchaden-Nr. SF-2026-44871\nBitte senden Sie uns bis zum 15. Januar 2027 das Unfallprotokoll."),
		];
	}

	public function testEmptyAndSingle(): void {
		$this->assertSame([], Thread::build([], [], '2026-12-23'));
		$this->assertSame([], Thread::build([$this->claim()[0]], [], '2026-12-23'), 'one letter is no thread');
		$one = Thread::build([$this->claim()[0]], [], '2026-12-23', 'sf-2026-44871');
		$this->assertSame(1, $one[0]['count'], 'but a typed number finds it');
		$this->assertSame([], Thread::build($this->claim(), [], '2026-12-23', 'ZZ-000000'));
	}

	public function testClaimAcrossSenders(): void {
		$t = Thread::build($this->claim(), [], '2026-12-23');
		$this->assertSame(1, count($t));
		$this->assertSame(['claim', 'SF-2026-44871', 3, 'you'], [$t[0]['kind'], $t[0]['ref'], $t[0]['count'], $t[0]['status']]);
		$this->assertSame(['pay', '2027-01-05', 2], [$t[0]['action']['type'], $t[0]['action']['date'], $t[0]['action']['docId']], 'the earlier of the bill and the request');
		$this->assertSame(1, $t[0]['others']);
		$this->assertTrue(str_contains($t[0]['knots'][1]['line'], 'SF-2026-44871'), 'evidence line');
	}

	public function testAskAnsweredAndPaid(): void {
		$d = $this->claim();
		$d[1]['paid'] = true;
		$t = Thread::build($d, [], '2026-12-23')[0];
		$this->assertSame(['you', 'answer', '2027-01-15', 3], [$t['status'], $t['action']['type'], $t['action']['date'], $t['action']['docId']]);
		$this->assertTrue(str_contains($t['action']['sentence'], 'Unfallprotokoll'));
		$t = Thread::build($d, [3 => '2026-12-20'], '2026-12-23')[0];
		$this->assertSame(['them', '2026-12-20'], [$t['status'], $t['since']]);
		$t = Thread::build(array_slice($d, 0, 2), [], '2026-12-23')[0];
		$this->assertSame('done', $t['status']);
		$this->assertSame('quiet', Thread::build([$d[0], $d[2]], [], '2028-01-01')[0]['status'], 'a request from long ago no longer counts');
		$this->assertSame('done', Thread::build($d, [], '2028-01-01')[0]['status']);
	}

	public function testReminderReplacesItsBillAndBankJoins(): void {
		$d = [
			$this->doc(1, '2026-08-01', 'Rechnungsnummer: RE-2026-0815 Betrag', ['type' => 'invoice', 'base' => 'invoice', 'amount' => 4000, 'due' => '2026-08-15', 'invoiceNo' => 'RE-2026-0815']),
			$this->doc(2, '2026-09-01', 'Mahnung zur Rechnungsnummer RE-2026-0815', ['amount' => 4500, 'due' => '2026-09-10', 'invoiceNo' => 'RE-2026-0815']),
			$this->doc(3, '2026-09-09', "Kontoauszug\nUeberweisung RE-2026-0815 -45,00", ['type' => 'bank', 'base' => 'bank', 'correspondent' => 'Hausbank']),
		];
		$t = Thread::build($d, [], '2026-12-23')[0];
		$this->assertSame(['invoice', 3, 4500, 'payment', 'reminder'], [$t['kind'], $t['count'], $t['action']['amount'], $t['knots'][2]['role'], $t['knots'][1]['role']]);
		$this->assertSame('Nordstern Versicherung', $t['sender']);
	}

	public function testCustomerNumberStaysWithItsSender(): void {
		$d = [
			$this->doc(1, '2026-01-01', 'Kundennummer: 1234567', ['correspondent' => 'A GmbH']),
			$this->doc(2, '2026-02-01', 'Kundennummer: 1234567', ['correspondent' => 'B GmbH']),
		];
		$this->assertSame([], Thread::build($d, [], '2026-12-23'), 'the same customer number at two firms is a coincidence');
		$d[1]['correspondent'] = 'A';
		$this->assertSame(1, count(Thread::build($d, [], '2026-12-23')));
	}

	public function testYourOwnLetterAndNumbersThatAreNoNumbers(): void {
		$d = [
			$this->doc(1, '2026-06-01', 'Vertragsnummer: V-998877'),
			$this->doc(2, '2026-06-20', 'Hiermit kündige ich den Vertrag, Vertragsnummer V-998877, zum nächstmöglichen Termin.'),
		];
		$t = Thread::build($d, [], '2026-12-23')[0];
		$this->assertSame(['them', 'yours', 'you'], [$t['status'], $t['knots'][1]['role'], $t['knots'][1]['side']]);
		$this->assertSame([], Thread::refs("Aktenzeichen: 12.03.2026\nKundennummer 2026\nRechnungsnummer 1.234,56"), 'a date, a year and an amount are no reference');
		$this->assertSame(['SF202644871'], array_keys(Thread::refs('Claim no. SF-2026-44871, dated 3 May')));
	}

	public function testAsk(): void {
		$this->assertSame('2027-01-03', Thread::ask('Please reply within 14 days.', '2026-12-20')['date'], 'over the year end');
		$this->assertSame('2026-12-31', Thread::ask("Si prega di inviare i documenti entro il\n31/12/2026.", '2026-12-01')['date']);
		$this->assertNull(Thread::ask('Bitte überweisen Sie den Betrag bis zum 31.12.2026.', '2026-12-01'), 'paying is the due date, not an answer');
		$this->assertNull(Thread::ask('Bitte senden Sie uns die Unterlagen vom 01.02.2026.', '2026-12-01'), 'a date that is no deadline');
		$this->assertNull(Thread::ask('Please reply within 14 days.', null));
		$a = Thread::ask("Rückfrage zum Schaden\nSehr geehrte Frau Muster,\nBitte senden Sie uns das vollständig ausgefüllte\nUnfallprotokoll bis zum 30.12.2026.\nViele Grüße", '2026-12-01');
		$this->assertSame(['2026-12-30', 'Bitte senden Sie uns das vollständig ausgefüllte Unfallprotokoll bis zum 30.12.2026.'], [$a['date'], $a['sentence']], 'the sentence without heading and salutation');
	}
}
