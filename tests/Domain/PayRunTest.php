<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\PayRun;
use OCA\Paperflow\Tests\TestCase;

class PayRunTest extends TestCase {
	private const MINE = 'DE89 3704 0044 0532 0130 00';
	private const SW = 'DE02 1203 0000 0000 2020 51';
	private const OTHER = 'DE75 5121 0800 1245 1261 99';
	private const TODAY = '2026-12-12';

	private function doc(int $id, array $o = []): array {
		return $o + ['id' => $id, 'type' => 'invoice', 'status' => 'filed', 'paid' => false, 'dupOf' => null, 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'iban' => self::SW,
			'amount' => 8635, 'currency' => 'EUR', 'invoiceNo' => 'SW-2026-04177', 'date' => '2026-12-01', 'due' => '2026-12-20', 'dueKind' => 'payment'];
	}

	public function testSepaText(): void {
		$this->assertSame('Mueller + Soehne - Strasse 5', PayRun::sepaText('Müller & Söhne – Straße 5', 70));
		$this->assertSame('Cafe de la Gare', PayRun::sepaText('Café de la Gare', 70));
		$this->assertSame('Rechnung Nr.12 (Test)', PayRun::sepaText("Rechnung #12\n(Test)", 70));
		$this->assertSame('abc', PayRun::sepaText('abcdef', 3));
		$this->assertSame('', PayRun::sepaText('日本語', 70));
		$this->assertSame('1.05', PayRun::amount(105));
		$this->assertSame('0.07', PayRun::amount(7));
	}

	public function testOnlyOpenPayableBillsAreProposed(): void {
		$docs = [
			$this->doc(1),
			$this->doc(2, ['paid' => true]),
			$this->doc(3, ['type' => 'payslip']),
			$this->doc(4, ['dupOf' => 1]),
			$this->doc(5, ['iban' => null]),
			$this->doc(6, ['iban' => 'DE89370400440532013001']),
			$this->doc(7, ['currency' => 'CHF']),
			$this->doc(8, ['amount' => 0]),
			$this->doc(9, ['iban' => self::MINE]),
			$this->doc(10, ['due' => '2026-12-30', 'dueKind' => 'cancellation']),
		];
		$r = PayRun::candidates($docs, self::TODAY, [], [self::MINE]);
		$this->assertSame([1], array_column($r['items'], 'id'));
		$this->assertSame(['noIban' => 1, 'badIban' => 2, 'foreign' => 1], $r['skipped']);
		$this->assertSame(8635, $r['total']);
		$this->assertSame('DE02120300000000202051', $r['items'][0]['iban']);
	}

	public function testPreselectionAndOrder(): void {
		$docs = [
			$this->doc(1, ['due' => '2027-02-01', 'correspondent' => 'Far GmbH', 'iban' => self::OTHER]),
			$this->doc(2, ['due' => '2026-12-05', 'correspondent' => 'Late AG', 'iban' => self::OTHER]),
			$this->doc(3, ['due' => '2026-12-14', 'correspondent' => 'Soon KG', 'iban' => self::OTHER]),
			$this->doc(4, ['due' => null, 'correspondent' => 'Undated', 'iban' => self::OTHER]),
		];
		$r = PayRun::candidates($docs, self::TODAY);
		$this->assertSame([2, 3, 1, 4], array_column($r['items'], 'id'), 'overdue first, no due date last');
		$this->assertSame([true, true, false, false], array_column($r['items'], 'selected'), 'overdue and due within 14 days are ticked');
		$this->assertTrue($r['items'][0]['flags']['overdue']);
		$this->assertTrue($r['items'][1]['flags']['soon']);
		$this->assertSame(8635 * 2, $r['selectedTotal']);
	}

	public function testChangedIbanIsFlaggedAndNotPreselected(): void {
		$docs = [
			$this->doc(1, ['paid' => true, 'due' => '2026-10-20']),
			$this->doc(2, ['paid' => true, 'due' => '2026-11-20']),
			$this->doc(3, ['iban' => self::OTHER]),
			$this->doc(4, ['correspondent' => 'Brand New Ltd GmbH', 'iban' => self::OTHER, 'id' => 4]),
		];
		$r = PayRun::candidates($docs, self::TODAY);
		$by = array_column($r['items'], null, 'id');
		$this->assertTrue($by[3]['flags']['ibanChanged'], 'the sender always used another IBAN');
		$this->assertSame('DE02120300000000202051', $by[3]['previousIban']);
		$this->assertFalse($by[3]['selected']);
		$this->assertFalse($by[4]['flags']['ibanChanged']);
		$this->assertTrue($by[4]['flags']['firstTime']);
		$same = PayRun::candidates([$this->doc(1, ['paid' => true]), $this->doc(2)], self::TODAY);
		$this->assertFalse($same['items'][0]['flags']['ibanChanged']);
		$this->assertTrue($same['items'][0]['selected']);
	}

	public function testAlreadyExportedAndReviewAreNotPreselected(): void {
		$r = PayRun::candidates([$this->doc(1), $this->doc(2, ['status' => 'review'])], self::TODAY, [1 => '2026-12-10']);
		$by = array_column($r['items'], null, 'id');
		$this->assertSame('2026-12-10', $by[1]['flags']['exported']);
		$this->assertFalse($by[1]['selected']);
		$this->assertTrue($by[2]['flags']['review']);
		$this->assertFalse($by[2]['selected']);
	}

	public function testPayerCheck(): void {
		$ok = PayRun::checkPayer(['name' => 'Max Müller', 'iban' => self::MINE, 'bic' => ' cobadeffxxx ']);
		$this->assertTrue($ok['ok']);
		$this->assertSame(['name' => 'Max Mueller', 'iban' => 'DE89370400440532013000', 'bic' => 'COBADEFFXXX'], $ok['fields']);
		$this->assertSame(['payer_name', 'payer_iban', 'payer_bic'], PayRun::checkPayer(['name' => '', 'iban' => 'DE00', 'bic' => 'x'])['errors']);
		$this->assertTrue(PayRun::checkPayer(['name' => 'A', 'iban' => self::MINE])['ok'], 'BIC is optional');
	}

	private function build(?array $items = null, ?array $payer = null, string $date = '2026-12-14'): array {
		$items ??= [
			['id' => 11, 'name' => 'Stadtwerke Nordhafen GmbH', 'iban' => 'DE02120300000000202051', 'amount' => 8635, 'invoiceNo' => 'SW-2026-04177', 'date' => '2026-12-01'],
			['id' => 12, 'name' => 'Müller & Söhne', 'iban' => 'DE75512108001245126199', 'amount' => 125000, 'invoiceNo' => 'RF18 5390 0754 7034', 'bic' => 'INGDDEFFXXX'],
			['id' => 13, 'name' => 'Ohne Nummer', 'iban' => 'DE89370400440532013000', 'amount' => 5, 'date' => '2026-12-03'],
		];
		return PayRun::sctXml($payer ?? ['name' => 'Max Müller', 'iban' => self::MINE, 'bic' => ''], $items, $date, '2026-12-12 10:15:30', 'Rechnung');
	}

	public function testXmlIsValidAgainstTheOfficialSchema(): void {
		$r = $this->build();
		$dom = new \DOMDocument();
		$this->assertTrue($dom->loadXML($r['xml']));
		libxml_use_internal_errors(true);
		$valid = $dom->schemaValidate(__DIR__ . '/../fixtures/pain.001.001.03.xsd');
		$errs = implode('; ', array_map(fn ($e) => trim($e->message), libxml_get_errors()));
		libxml_clear_errors();
		$this->assertTrue($valid, 'pain.001.001.03 schema: ' . $errs);
		$this->assertSame(3, $r['count']);
		$this->assertSame(8635 + 125000 + 5, $r['totalCents']);
		$this->assertStringContainsString('<CtrlSum>1336.40</CtrlSum>', $r['xml']);
		$this->assertStringContainsString('<NbOfTxs>3</NbOfTxs>', $r['xml']);
		$this->assertStringContainsString('<ReqdExctnDt>2026-12-14</ReqdExctnDt>', $r['xml']);
		$this->assertStringContainsString('<InstdAmt Ccy="EUR">0.05</InstdAmt>', $r['xml']);
		$this->assertStringContainsString('<Nm>Mueller + Soehne</Nm>', $r['xml']);
	}

	public function testRemittanceAndAgents(): void {
		$x = $this->build()['xml'];
		$this->assertStringContainsString('<Ustrd>Rechnung SW-2026-04177</Ustrd>', $x);
		$this->assertStringContainsString('<Ref>RF18539007547034</Ref>', $x, 'RF creditor reference is sent structured');
		$this->assertStringContainsString('<Ustrd>Rechnung 2026-12-03</Ustrd>', $x, 'no number: the document date');
		$this->assertStringContainsString('<CdtrAgt><FinInstnId><BIC>INGDDEFFXXX</BIC>', $x);
		$this->assertStringContainsString('<DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id>', $x);
		$withBic = $this->build(null, ['name' => 'Max', 'iban' => self::MINE, 'bic' => 'COBADEFFXXX'])['xml'];
		$this->assertStringContainsString('<DbtrAgt><FinInstnId><BIC>COBADEFFXXX</BIC>', $withBic);
		$this->assertStringContainsString('<EndToEndId>PF-11</EndToEndId>', $x);
		$this->assertStringContainsString('<MsgId>PF-20261212101530</MsgId>', $x);
	}

	public function testPastExecutionDateBecomesToday(): void {
		$this->assertSame('2026-12-12', $this->build(null, null, '2026-11-01')['execDate']);
		$this->assertSame('2026-12-12', $this->build(null, null, 'garbage')['execDate']);
		$this->assertSame('2027-01-02', $this->build(null, null, '2027-01-02')['execDate']);
	}

	public function testRefusesBadInput(): void {
		foreach ([
			fn () => PayRun::sctXml(['name' => '', 'iban' => self::MINE], [['id' => 1, 'name' => 'A', 'iban' => 'DE02120300000000202051', 'amount' => 100]], '2026-12-14', '2026-12-12 10:00:00'),
			fn () => PayRun::sctXml(['name' => 'A', 'iban' => 'DE00'], [['id' => 1, 'name' => 'A', 'iban' => 'DE02120300000000202051', 'amount' => 100]], '2026-12-14', '2026-12-12 10:00:00'),
			fn () => PayRun::sctXml(['name' => 'A', 'iban' => self::MINE], [], '2026-12-14', '2026-12-12 10:00:00'),
			fn () => PayRun::sctXml(['name' => 'A', 'iban' => self::MINE], [['id' => 1, 'name' => 'A', 'iban' => 'DE02120300000000202052', 'amount' => 100]], '2026-12-14', '2026-12-12 10:00:00'),
			fn () => PayRun::sctXml(['name' => 'A', 'iban' => self::MINE], [['id' => 1, 'name' => 'A', 'iban' => 'DE02120300000000202051', 'amount' => 0]], '2026-12-14', '2026-12-12 10:00:00'),
			fn () => PayRun::sctXml(['name' => 'A', 'iban' => self::MINE], [['id' => 1, 'name' => '日本', 'iban' => 'DE02120300000000202051', 'amount' => 5]], '2026-12-14', '2026-12-12 10:00:00'),
		] as $i => $fn) {
			$thrown = false;
			try {
				$fn();
			} catch (\InvalidArgumentException) {
				$thrown = true;
			}
			$this->assertTrue($thrown, 'case ' . $i);
		}
	}
}
