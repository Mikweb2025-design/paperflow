<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\Expiry;
use OCA\Paperflow\Tests\TestCase;

class ExpiryTest extends TestCase {
	private const TODAY = '2026-12-20';

	private function doc(array $extra, string $text): array {
		return $extra + ['id' => 1, 'type' => 'letter', 'correspondent' => 'Comune di Example', 'date' => '2020-05-12', 'amount' => null, 'currency' => 'EUR', 'text' => $text, 'tags' => []];
	}

	public function testItalianIdentityCard(): void {
		$it = Expiry::item($this->doc([], "CARTA DI IDENTITÀ valida per l'espatrio. Data di rilascio 12.05.2020. SCADENZA 12.05.2030"), self::TODAY);
		$this->assertTrue($it !== null, 'the card is recognised');
		$this->assertSame('identity', $it['category']);
		$this->assertSame('2030-05-12', $it['end']);
		$this->assertSame('ok', $it['status']);
		$this->assertSame(Dates::diffDays(self::TODAY, '2030-05-12'), $it['daysLeft']);
		$this->assertTrue($it['remaining'] > 0.3 && $it['remaining'] < 0.5, 'about a third of ten years left');
	}

	public function testPassportAndLicenceInDeEn(): void {
		$de = Expiry::item($this->doc(['type' => 'other', 'correspondent' => 'Bundesdruckerei', 'date' => '2017-11-03'], 'Reisepass. Gültig bis 03.11.2027'), self::TODAY);
		$this->assertSame('identity', $de['category']);
		$this->assertSame('2027-11-03', $de['end']);

		$en = Expiry::item($this->doc(['type' => 'other', 'correspondent' => 'DVLA', 'date' => '2018-01-01'], 'Driving licence. Name J DOE. Expires 01/01/2028'), self::TODAY);
		$this->assertSame('identity', $en['category']);
		$this->assertSame('2028-01-01', $en['end']);
	}

	public function testVehicleInsuranceAndOther(): void {
		$car = Expiry::item($this->doc(['type' => 'tax', 'correspondent' => 'ACI', 'date' => '2026-01-31'], 'Bollo auto. Scadenza 31.01.2027'), self::TODAY);
		$this->assertSame('vehicle', $car['category']);
		$this->assertSame('2027-01-31', $car['end']);
		$this->assertSame('soon', $car['status'], '42 days is within 90');

		$pol = Expiry::item($this->doc(['type' => 'insurance', 'correspondent' => 'AssiExample', 'date' => '2026-06-30', 'amount' => 450.0], 'Polizza n. 98765. Scadenza 30.06.2027'), self::TODAY);
		$this->assertSame('insurance', $pol['category']);
		$this->assertSame('2027-06-30', $pol['end']);
		$this->assertSame(450.0, $pol['amount']);

		$letter = Expiry::item($this->doc(['type' => 'letter', 'date' => '2026-03-15'], 'Si rilascia la seguente certificazione, valida fino al 15.03.2027.'), self::TODAY);
		$this->assertSame('other', $letter['category']);
		$this->assertSame('2027-03-15', $letter['end']);
	}

	public function testInvoicePaymentDeadlineIsNotAnExpiry(): void {
		$inv = $this->doc(['type' => 'invoice', 'correspondent' => 'Fornitore S.r.l.', 'date' => '2026-12-01'], 'Fattura n. 12. Scadenza pagamento 31.12.2026. Totale 100,00');
		$this->assertNull(Expiry::item($inv, self::TODAY), 'a payment due date must not enter the wallet');

		$plain = $this->doc([], 'Lettera circolare del comune. Riunione il 10.01.2027.');
		$this->assertNull(Expiry::item($plain, self::TODAY), 'no expiry label, no entry - nothing is guessed');
	}

	public function testExpiredAndImplausibleDates(): void {
		$old = Expiry::item($this->doc(['date' => '2016-01-01'], 'Passaporto. Scadenza 01.01.2026'), self::TODAY);
		$this->assertSame('expired', $old['status']);
		$this->assertSame(-353, $old['daysLeft']);
		$this->assertSame(0.0, $old['remaining']);

		$before = $this->doc(['date' => '2026-01-01'], 'Carta di identità. Rilasciata il 01.01.2026. Scadenza 01.01.2020');
		$this->assertNull(Expiry::item($before, self::TODAY), 'an expiry before the issue date is not plausible');
	}

	public function testStatusBuckets(): void {
		$this->assertSame('expired', Expiry::status(-1));
		$this->assertSame('critical', Expiry::status(0));
		$this->assertSame('critical', Expiry::status(30));
		$this->assertSame('soon', Expiry::status(31));
		$this->assertSame('soon', Expiry::status(90));
		$this->assertSame('ok', Expiry::status(91));
	}

	public function testSupersededOlderDocumentAndNext(): void {
		$docs = [
			$this->doc(['id' => 1, 'date' => '2018-05-12'], 'Carta di identità. Scadenza 12.05.2028'),
			$this->doc(['id' => 2, 'date' => '2023-05-12'], 'Carta di identità. Scadenza 12.05.2033'),
			$this->doc(['id' => 3, 'type' => 'insurance', 'correspondent' => 'AssiExample', 'date' => '2026-06-30'], 'Polizza. Scadenza 30.06.2027'),
			$this->doc(['id' => 4, 'type' => 'invoice', 'correspondent' => 'Fornitore', 'date' => '2026-12-01'], 'Fattura. Scadenza pagamento 31.12.2026'),
		];
		$r = Expiry::analyze($docs, self::TODAY);
		$this->assertSame(2, $r['tracked'], 'identity current + policy');
		$this->assertSame(1, $r['superseded'], 'the 2028 card is superseded by the 2033 one');
		$this->assertSame(2, $r['counts']['ok']);
		$this->assertSame(3, $r['next']['id'], 'the policy expires first');
		$last = $r['items'][count($r['items']) - 1];
		$this->assertTrue($last['superseded'], 'superseded items go last');
		$this->assertSame('2028-05-12', $last['end']);
	}

	public function testEarliestFutureLabelWins(): void {
		$it = Expiry::item($this->doc(['date' => '2026-01-01'], 'Passaporto. Valido fino al 01.01.2030. Scadenza 01.01.2027 in caso di visto'), self::TODAY);
		$this->assertSame('2027-01-01', $it['end'], 'the next date ahead counts');
	}
}
