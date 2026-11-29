<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\BankStatement;
use OCA\Paperflow\Domain\PaymentMatcher;
use OCA\Paperflow\Tests\TestCase;

class PaymentMatcherTest extends TestCase {
	private const INVOICES = [
		['id' => 11, 'amount' => 8635, 'currency' => 'EUR', 'invoiceNumber' => 'SW-2026-04177', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'iban' => 'DE89 3704 0044 0532 0130 00', 'dueDate' => '2026-11-05', 'date' => '2026-10-28'],
		['id' => 12, 'amount' => 125000, 'currency' => 'EUR', 'invoiceNumber' => null, 'correspondent' => 'Hausverwaltung Lindenhof', 'iban' => 'DE23700202700015151515', 'dueDate' => '2026-12-01'],
		['id' => 13, 'amount' => 31240, 'currency' => 'EUR', 'invoiceNumber' => 'POL-AT-998877', 'correspondent' => 'Alpen Versicherung AG', 'iban' => null, 'dueDate' => '2026-12-31'],
		['id' => 14, 'amount' => 54000, 'currency' => 'EUR', 'invoiceNumber' => '2026/117', 'correspondent' => 'Ditta Rossi S.r.l.', 'iban' => 'IT12A0542811101000000654321', 'dueDate' => '2026-11-30'],
		['id' => 15, 'amount' => 9900, 'currency' => 'CHF', 'invoiceNumber' => 'CH-1', 'correspondent' => 'Bergbahn AG'],
	];

	private function statement(string $f): array {
		return BankStatement::parse((string)file_get_contents(__DIR__ . '/../fixtures/payments/' . $f))['transactions'];
	}

	public function testSparkasseStatementAgainstOpenInvoices(): void {
		$r = PaymentMatcher::match($this->statement('sparkasse.txt'), self::INVOICES);
		$by = array_column($r['matches'], null, 'invoiceId');
		$this->assertSame([11, 12], array_keys($by));
		$this->assertSame(0, $by[11]['tx']);
		$this->assertSame('high', $by[11]['confidence']);
		$this->assertSame(['amount', 'invoice_number', 'iban', 'name', 'date'], array_column($by[11]['reasons'], 'code'));
		$this->assertSame(1.0, $by[11]['score']);
		$this->assertSame(2, $by[12]['tx'], 'rent: amount + IBAN + name, no invoice number');
		$this->assertSame('high', $by[12]['confidence']);
		$this->assertSame([1], $r['unmatchedTransactions'], 'the salary credit is not a payment');
		$this->assertSame([13, 14, 15], $r['unmatchedInvoices']);
	}

	public function testItalianStatementNameAndNumber(): void {
		$r = PaymentMatcher::match($this->statement('intesa.txt'), self::INVOICES);
		$this->assertCount(1, $r['matches']);
		$m = $r['matches'][0];
		$this->assertSame([14, 2], [$m['invoiceId'], $m['tx']]);
		$this->assertContains('invoice_number', array_column($m['reasons'], 'code'));
		$this->assertContains('name', array_column($m['reasons'], 'code'));
	}

	public function testCamtBatchAndOneToOne(): void {
		$tx = $this->statement('camt053.xml');
		$r = PaymentMatcher::match($tx, self::INVOICES);
		$pairs = array_column($r['matches'], 'tx', 'invoiceId');
		ksort($pairs);
		$this->assertSame([11 => 0, 12 => 2, 13 => 3], $pairs, 'RF reference has no invoice number, but amount + name + IBAN');
		// same invoice cannot be paid twice: a second identical booking stays unmatched
		$dup = array_merge($tx, [$tx[0]]);
		$r2 = PaymentMatcher::match($dup, self::INVOICES);
		$this->assertCount(3, $r2['matches']);
		$this->assertContains(4, $r2['unmatchedTransactions']);
	}

	public function testAmbiguousAmountOnly(): void {
		$inv = [['id' => 1, 'amount' => 5000, 'correspondent' => 'Alpha GmbH', 'dueDate' => '2026-11-10'], ['id' => 2, 'amount' => 5000, 'correspondent' => 'Beta GmbH', 'dueDate' => '2026-11-10']];
		$tx = [['date' => '2026-11-10', 'amount' => -5000, 'counterparty' => null, 'text' => 'Kartenzahlung']];
		$r = PaymentMatcher::match($tx, $inv);
		$this->assertSame([], $r['matches']);
		$this->assertSame([1, 2], $r['ambiguous'][0]['candidates']);
		// with the payee's name it is clear
		$tx[0]['counterparty'] = 'BETA GMBH';
		$r = PaymentMatcher::match($tx, $inv);
		$this->assertSame(2, $r['matches'][0]['invoiceId']);
	}

	public function testGuards(): void {
		$inv = self::INVOICES[0];
		$this->assertNull(PaymentMatcher::score(['date' => '2026-11-03', 'amount' => 8635], $inv), 'a credit does not pay a payable');
		$this->assertTrue(PaymentMatcher::score(['date' => '2026-11-03', 'amount' => 8635], ['direction' => 'receivable'] + $inv) !== null);
		$this->assertNull(PaymentMatcher::score(['date' => '2026-11-03', 'amount' => -9900, 'currency' => 'EUR'], self::INVOICES[4]), 'currency differs');
		$this->assertNull(PaymentMatcher::score(['date' => '2026-11-03', 'amount' => -1000, 'counterparty' => 'Stadtwerke Nordhafen', 'iban' => 'DE89370400440532013000'], $inv), 'name + IBAN without amount or number: a different bill');
		$this->assertNull(PaymentMatcher::score(['date' => '2026-09-01', 'amount' => -8635], $inv), 'paid before it was issued');
		$close = PaymentMatcher::score(['date' => '2026-11-04', 'amount' => -8376, 'reference' => 'SW-2026-04177 abzgl. 3% Skonto'], $inv);
		$this->assertSame(['amount_close', 'invoice_number', 'date'], array_column($close['reasons'], 'code'), 'Skonto: almost the amount + number');
		$part = PaymentMatcher::score(['date' => '2026-11-04', 'amount' => -8635, 'reference' => 'Rechnung 04177'], $inv);
		$this->assertContains('invoice_number_partial', array_column($part['reasons'], 'code'));
	}

	public function testNameHelpers(): void {
		$this->assertSame('rossi', PaymentMatcher::normalizeName('Ditta Rossi S.r.l.'));
		$this->assertSame('energia verde', PaymentMatcher::normalizeName('ENERGIA VERDE S.P.A.'));
		$this->assertSame(1.0, PaymentMatcher::nameSimilarity('Ditta Rossi S.r.l.', 'DITTA ROSSI SRL'));
		$this->assertTrue(PaymentMatcher::nameSimilarity('Stadtwerke Nordhafen GmbH', 'STADTWERKE NORDHAFN') > 0.9, 'OCR typo');
		$this->assertTrue(PaymentMatcher::nameSimilarity('Alpen Versicherung AG', 'Muster Logistik GmbH') < 0.6);
		$this->assertTrue(PaymentMatcher::nameSimilarity('Erika Musterfrau', '', 'Gutschrift von ERIKA MUSTERFRAU Miete') >= 0.9, 'name found in the booking text');
		$this->assertNear(0.961, PaymentMatcher::jaroWinkler('martha', 'marhta'), 0.001);
		$this->assertSame('full', PaymentMatcher::numberMatch('SW-2026-04177', 'Ref SW 2026 04177'));
		$this->assertNull(PaymentMatcher::numberMatch('117', 'Rechnung 2026117'), 'short numbers must stand alone');
		$this->assertNull(PaymentMatcher::numberMatch('2026', 'Miete 2026'), 'a year is not an invoice number');
	}
}
