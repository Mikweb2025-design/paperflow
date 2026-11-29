<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Epc;
use OCA\Paperflow\Tests\TestCase;

class EpcTest extends TestCase {
	private const IBAN = 'DE89 3704 0044 0532 0130 00';

	public function testPayloadLayout(): void {
		$r = Epc::build(['name' => 'Stadtwerke Nordhafen GmbH', 'iban' => self::IBAN, 'amount' => 8635, 'currency' => 'EUR', 'bic' => 'cobadeffxxx', 'reference' => 'Rechnung SW-2026-04177']);
		$this->assertTrue($r['ok']);
		$this->assertSame("BCD\n002\n1\nSCT\nCOBADEFFXXX\nStadtwerke Nordhafen GmbH\nDE89370400440532013000\nEUR86.35\n\n\nRechnung SW-2026-04177", $r['payload']);
		$this->assertSame([], $r['warnings']);
	}

	public function testAmountFormatAndRange(): void {
		$p = fn ($c) => Epc::build(['name' => 'A', 'iban' => self::IBAN, 'amount' => $c]);
		$this->assertStringContainsString("\nEUR0.01", (string)$p(1)['payload']);
		$this->assertStringContainsString("\nEUR1.00", (string)$p(100)['payload']);
		$this->assertStringContainsString("\nEUR999999999.99", (string)$p(99999999999)['payload']);
		$this->assertSame(['amount_too_small'], $p(0)['errors']);
		$this->assertSame(['amount_too_small'], $p(-500)['errors']);
		$this->assertSame(['amount_too_large'], $p(100000000000)['errors']);
		$noAmount = Epc::build(['name' => 'A', 'iban' => self::IBAN]);
		$this->assertTrue($noAmount['ok'], 'amount is optional (payer types it)');
		$this->assertSame("BCD\n002\n1\nSCT\n\nA\nDE89370400440532013000", $noAmount['payload'], 'trailing empty lines trimmed');
	}

	public function testValidationCodes(): void {
		$r = Epc::build(['name' => '', 'iban' => 'DE89370400440532013001', 'currency' => 'CHF', 'bic' => 'NOPE', 'purpose' => 'toolong']);
		$this->assertFalse($r['ok']);
		$this->assertNull($r['payload']);
		$this->assertSame(['iban_invalid', 'name_missing', 'currency_not_eur', 'bic_invalid', 'purpose_invalid'], $r['errors']);
		$this->assertSame(['iban_missing', 'name_missing'], Epc::build([])['errors']);
		$this->assertTrue(Epc::build(['name' => 'Mario Rossi', 'iban' => 'IT60 X054 2811 1010 0000 0123 456', 'currency' => 'eur', 'purpose' => 'GDDS'])['ok']);
	}

	public function testStructuredReferenceVsText(): void {
		$this->assertTrue(Epc::rfValid('RF18 5390 0754 7034'));
		$this->assertTrue(Epc::rfValid('RF18000000000539007547034'));
		$this->assertFalse(Epc::rfValid('RF19 5390 0754 7034'));
		$this->assertFalse(Epc::rfValid('Rechnung 123'));
		$r = Epc::build(['name' => 'A', 'iban' => self::IBAN, 'amount' => 100, 'reference' => 'RF18 5390 0754 7034', 'text' => 'ignored']);
		$this->assertSame('RF18539007547034', $r['fields']['reference']);
		$this->assertSame('', $r['fields']['text']);
		$this->assertSame(['reference_and_text'], $r['warnings']);
		$this->assertStringContainsString("EUR1.00\n\nRF18539007547034", (string)$r['payload']);
		$t = Epc::build(['name' => 'A', 'iban' => self::IBAN, 'reference' => 'INV-7', 'text' => 'Kunde 42']);
		$this->assertSame('INV-7 Kunde 42', $t['fields']['text'], 'non-RF reference goes into the remittance text');
	}

	public function testTruncationAndCleaning(): void {
		$r = Epc::build(['name' => str_repeat('Z', 80), 'iban' => self::IBAN, 'text' => "Zeile 1\nZeile\t2 " . str_repeat('x', 150), 'info' => str_repeat('i', 71)]);
		$this->assertTrue($r['ok']);
		$this->assertSame(70, mb_strlen($r['fields']['name']));
		$this->assertSame(140, mb_strlen($r['fields']['text']));
		$this->assertStringContainsString('Zeile 1 Zeile 2 x', $r['fields']['text']);
		$this->assertSame(['name_truncated', 'text_truncated', 'info_truncated'], $r['warnings']);
		$this->assertSame(12, count(explode("\n", (string)$r['payload'])));
		$this->assertTrue(strlen((string)$r['payload']) <= Epc::MAX_BYTES);
	}

	public function testPayloadTooLong(): void {
		// 70 x 4-byte chars = 280 bytes name + 140 chars text: over 331 bytes
		$r = Epc::build(['name' => str_repeat('😀', 70), 'iban' => self::IBAN, 'text' => str_repeat('€', 140)]);
		$this->assertSame(['payload_too_long'], $r['errors']);
	}

	public function testFromDocumentAndRoundTrip(): void {
		$doc = ['correspondent' => 'Ditta Rossi S.r.l.', 'iban' => 'IT60X0542811101000000123456', 'amount' => 123450, 'currency' => 'EUR', 'invoiceNo' => '2026/117'];
		$r = Epc::fromDocument($doc, "Bonifico su IBAN IT60X0542811101000000123456\nBIC: BPMOIT22XXX", 'Fattura');
		$this->assertTrue($r['ok']);
		$back = Epc::parse((string)$r['payload']);
		$this->assertSame('BPMOIT22XXX', $back['bic']);
		$this->assertSame('Ditta Rossi S.r.l.', $back['name']);
		$this->assertSame(123450, $back['amount']);
		$this->assertSame('Fattura 2026/117', $back['text']);
		$this->assertNull(Epc::parse("hello\nworld"));
		$qr = Epc::qr($r);
		$this->assertTrue($qr !== null && $qr['version'] <= 13);
		$this->assertStringContainsString('<svg', $qr['svg']);
		$this->assertNull(Epc::qr(Epc::fromDocument(['correspondent' => 'X', 'iban' => 'nope'])));
	}

	public function testLegacyPayloadWrapper(): void {
		$this->assertSame("BCD\n002\n1\nSCT\n\nACME\nDE89370400440532013000\nEUR12.30\n\n\nRE 1", Epc::payload('ACME', self::IBAN, 1230, 'EUR', 'RE 1', 'bad bic'));
		$this->assertNull(Epc::payload('ACME', self::IBAN, 1230, 'USD'));
		$this->assertNull(Epc::payload('ACME', 'DE00', 1230, 'EUR'));
		$this->assertSame('COBADEFFXXX', Epc::bic('IBAN DE89 ... BIC/SWIFT: COBADEFFXXX'));
	}
}
