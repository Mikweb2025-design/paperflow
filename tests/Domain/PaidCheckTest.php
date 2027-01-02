<?php

declare(strict_types=1);

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\PaidCheck;
use OCA\Paperflow\Tests\TestCase;

class PaidCheckTest extends TestCase {
	private function doc(array $more = []): array {
		return $more + ['id' => 7, 'name' => 'a.pdf', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'type' => 'invoice', 'base' => 'invoice', 'date' => '2026-10-01', 'due' => '2026-10-15', 'dueKind' => 'payment',
			'amount' => 8635, 'currency' => null, 'invoiceNo' => 'SW-2026-04177', 'iban' => 'DE89 3704 0044 0532 0130 00', 'paid' => false, 'paidAt' => null, 'paidTx' => null];
	}

	private function pay(string $date, int $amount, string $kind = 'pay'): array {
		return ['date' => $date, 'amount' => $amount, 'kind' => $kind];
	}

	public function testBillOffersWhatIsNeededAndNoText(): void {
		$b = PaidCheck::bill($this->doc(), "Rechnung\nKundennummer: KN-447109\nZahlbar innerhalb von 10 Tagen mit 2 % Skonto, sonst 30 Tage netto.");
		$this->assertSame(['bill', 'EUR', 'DE89370400440532013000', false], [$b['kind'], $b['currency'], $b['iban'], $b['elsewhere']]);
		$this->assertSame([['permille' => 20, 'days' => 10]], $b['discounts']);
		$this->assertContains(['kind' => 'customer', 'key' => 'KN447109'], $b['refs']);
		$this->assertFalse(array_key_exists('text', $b));
	}

	public function testKinds(): void {
		$kind = fn (array $d, string $t = '') => PaidCheck::bill($this->doc($d), $t)['kind'] ?? null;
		$this->assertSame('credit', $kind([], 'Gutschrift Nr. 5'));
		$this->assertSame('receipt', $kind(['base' => 'receipt']));
		$this->assertSame('paper', $kind(['base' => 'insurance', 'due' => null]), 'no due date: never called open');
		$this->assertSame('paper', $kind(['base' => 'insurance', 'dueKind' => 'cancellation']), 'a notice date is no due date');
		$this->assertNull($kind(['amount' => null]));
		$this->assertNull($kind(['amount' => -5]));
		$this->assertNull($kind(['base' => 'contract']));
		$this->assertNull($kind(['base' => 'bank']));
	}

	public function testSaysItWasPaidAnotherWay(): void {
		foreach (['Betrag dankend erhalten', 'Zahlungsart: PayPal', 'Bereits bezahlt am 3.10.', 'Già pagato', 'Pagata con carta', 'Payment method: credit card', 'Paid in full'] as $t) {
			$this->assertTrue(PaidCheck::bill($this->doc(), $t)['elsewhere'], $t);
		}
		foreach (['Bitte zahlen Sie bis 15.10.', 'Der Betrag wird abgebucht', 'Da pagare entro il 15.10.', 'To be paid until'] as $t) {
			$this->assertFalse(PaidCheck::bill($this->doc(), $t)['elsewhere'], $t);
		}
	}

	public function testDiscounts(): void {
		$this->assertSame([['permille' => 30, 'days' => 14]], PaidCheck::discounts('Binnen 14 Tagen 3% Skonto'));
		$this->assertSame([['permille' => 25, 'days' => 8]], PaidCheck::discounts('Sconto 2,5 % entro 8 giorni'));
		$this->assertSame([['permille' => 20, 'days' => null]], PaidCheck::discounts('abzüglich 2 % Skonto'));
		$this->assertSame([], PaidCheck::discounts('inkl. 19 % MwSt., 20 % Rabatt auf alles'));
		$this->assertSame([], PaidCheck::discounts('50 % Skonto'));
		$this->assertSame([], PaidCheck::discounts(''));
	}

	public function testReminderFoldsIntoItsBill(): void {
		$bill = PaidCheck::bill($this->doc(), 'Rechnung');
		$rem = PaidCheck::bill($this->doc(['id' => 8, 'date' => '2026-11-01']), 'Mahnung zu Rechnungsnummer SW-2026-04177');
		$other = PaidCheck::bill($this->doc(['id' => 9, 'correspondent' => 'Praxis Lang', 'invoiceNo' => 'PL-20261']), 'Mahnung');
		$r = PaidCheck::foldReminders([$rem, $bill, $other]);
		$this->assertSame([7, 9], array_column($r, 'id'));
		$this->assertSame([8], $r[0]['reminders']);
		$this->assertSame('bill', $r[1]['kind'], 'a reminder without its bill counts as the bill');
	}

	public function testPaymentsAreChecked(): void {
		$this->assertSame([$this->pay('2026-10-01', 5), $this->pay('2026-10-02', 7)], PaidCheck::payments([$this->pay('2026-10-02', 7) + ['name' => 'secret'], ['date' => '2026-10-01', 'amount' => 5]]), 'sorted, nothing else kept');
		foreach ([null, 'x', [], [1], [['date' => '2026-02-30', 'amount' => 5]], [['date' => "2026-10-01\n", 'amount' => 5]], [['date' => '2026-10-01', 'amount' => 0]], [['date' => '2026-10-01', 'amount' => -5]], [['date' => '2026-10-01', 'amount' => '5']],
			[['date' => '2026-10-01', 'amount' => PHP_INT_MAX]], [$this->pay('2026-10-01', 5, 'evil')], [$this->pay('2026-10-01', 5) + ['of' => 'x']], array_fill(0, 37, $this->pay('2026-10-01', 5))] as $bad) {
			try {
				PaidCheck::payments($bad);
				$this->fail('accepted ' . json_encode($bad));
			} catch (\InvalidArgumentException) {
				$this->assertTrue(true);
			}
		}
	}

	public function testMergeCountsABookingOnce(): void {
		$a = $this->pay('2026-10-01', 5);
		$this->assertSame([$a], PaidCheck::merge([$a], [$a]));
		$this->assertSame([$a, $a], PaidCheck::merge([$a], [$a, $a]), 'two equal bookings of one day stay two');
		$this->assertSame([$a, $this->pay('2026-10-01', 5, 'back')], PaidCheck::merge([$a], [$this->pay('2026-10-01', 5, 'back')]));
	}

	public function testStoredReadsBothForms(): void {
		$this->assertSame([], PaidCheck::stored(null));
		$this->assertSame([$this->pay('2026-10-01', 5)], PaidCheck::stored(['date' => '2026-10-01', 'amount' => -5, 'statementId' => 3]), 'from a filed statement');
		$this->assertSame([$this->pay('2026-10-01', 5)], PaidCheck::stored(['payments' => [$this->pay('2026-10-01', 5)], 'state' => 'paid']));
		$this->assertSame([], PaidCheck::stored(['payments' => ['junk']]));
	}

	public function testSettle(): void {
		$s = fn (array $p, bool $ok = false) => PaidCheck::settle(1000, $p, $ok, '2026-10-15');
		$r = $s([$this->pay('2026-10-14', 1000)]);
		$this->assertSame(['paid', true, '2026-10-14', 0, 0], [$r['state'], $r['paid'], $r['paidAt'], $r['diff'], $r['late']]);
		$r = $s([$this->pay('2026-10-01', 400), $this->pay('2026-10-20', 600)]);
		$this->assertSame(['paid', '2026-10-20', 5], [$r['state'], $r['paidAt'], $r['late']], 'paid when the last part arrived');
		$r = $s([$this->pay('2026-10-01', 980)]);
		$this->assertSame(['short', false, null, -20], [$r['state'], $r['paid'], $r['paidAt'], $r['diff']]);
		$r = $s([$this->pay('2026-10-01', 980)], true);
		$this->assertSame(['accepted', true, '2026-10-01'], [$r['state'], $r['paid'], $r['paidAt']]);
		$this->assertSame('over', $s([$this->pay('2026-10-01', 1100)])['state']);
		$r = $s([$this->pay('2026-10-01', 1000), $this->pay('2026-10-09', 1000)]);
		$this->assertSame(['twice', true, '2026-10-01', 1000], [$r['state'], $r['paid'], $r['paidAt'], $r['diff']]);
		$this->assertSame('paid', $s([$this->pay('2026-10-01', 1000), $this->pay('2026-10-09', 1000), $this->pay('2026-10-10', 1000, 'back')])['state']);
		$r = $s([$this->pay('2026-10-01', 1000), $this->pay('2026-10-03', 1000, 'back')]);
		$this->assertSame(['returned', false], [$r['state'], $r['paid']]);
		$r = $s([$this->pay('2026-10-01', 1000), $this->pay('2026-10-03', 1000, 'back'), $this->pay('2026-10-20', 1000)]);
		$this->assertSame(['paid', '2026-10-20'], [$r['state'], $r['paidAt']], 'came back, paid again');
	}

	public function testLateKnowsWeekendsAndYearEnds(): void {
		$this->assertSame(0, PaidCheck::late('2026-10-19', '2026-10-17'), 'due on Saturday, paid on Monday');
		$this->assertSame(3, PaidCheck::late('2026-10-20', '2026-10-17'));
		$this->assertSame(3, PaidCheck::late('2027-01-02', '2026-12-30'));
		$this->assertSame(0, PaidCheck::late('2026-10-20', null));
		$this->assertSame(0, PaidCheck::late(null, '2026-10-20'));
	}
}
