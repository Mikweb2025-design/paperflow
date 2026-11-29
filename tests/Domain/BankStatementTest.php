<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\BankStatement;
use OCA\Paperflow\Tests\TestCase;

class BankStatementTest extends TestCase {
	private function parse(string $file): array {
		return BankStatement::parse((string)file_get_contents(__DIR__ . '/../fixtures/payments/' . $file));
	}

	/** compact view: [date, valueDate, amount, counterparty, iban, reference] */
	private function rows(array $r): array {
		return array_map(fn ($t) => [$t['date'], $t['valueDate'], $t['amount'], $t['counterparty'], $t['iban'], $t['reference']], $r['transactions']);
	}

	public function testSparkasseSignedMultiLine(): void {
		$r = $this->parse('sparkasse.txt');
		$this->assertSame(['text', 'sparkasse', 'DE46100500001234567890'], [$r['format'], $r['bank'], $r['iban']]);
		$this->assertSame([
			['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'],
			['2026-11-05', '2026-11-05', 285000, 'Muster Logistik GmbH', null, 'Gehalt November 2026'],
			['2026-11-10', '2026-11-10', -125000, 'Hausverwaltung Lindenhof', 'DE23700202700015151515', 'Miete Dezember 2026 Whg 4'],
		], $this->rows($r), 'balances and the footer are not bookings');
		$this->assertStringContainsString('Mandatsref. SWN-000417', $r['transactions'][0]['text'], 'full booking text kept');
	}

	public function testVolksbankSollHabenAndShortDates(): void {
		$r = $this->parse('volksbank.txt');
		$this->assertSame('volksbank', $r['bank']);
		$this->assertSame([
			['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'Strom 11/2026 Rechnung SW-2026-04177'],
			['2026-11-14', '2026-11-14', 42000, 'Ditta Rossi S.r.l.', null, 'Rimborso fattura 2026/117'],
		], $this->rows($r), 'S/H suffix, "dd.mm." dates completed with the statement year, SVWZ tag');
	}

	public function testIngValueDateOnSecondLine(): void {
		$r = $this->parse('ing.txt');
		$this->assertSame(['ing', 'DE51500105175400001111'], [$r['bank'], $r['iban']]);
		$this->assertSame([
			['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', null, 'SW-2026-04177 Strom 11/2026'],
			['2026-11-12', '2026-11-12', 285000, 'Muster Logistik GmbH', null, 'Gehalt November 2026'],
			['2026-11-20', '2026-11-20', -31240, 'Alpen Versicherung AG', 'AT051100000123456789', 'POL-AT-998877 Jahresbeitrag 2027'],
		], $this->rows($r));
	}

	public function testDkbDebitCreditColumns(): void {
		$r = $this->parse('dkb.txt');
		$this->assertSame('dkb', $r['bank']);
		$this->assertSame([-8635, 15000, -2390], array_column($r['transactions'], 'amount'), 'unsigned amounts: sign from the column under "Belastung"/"Gutschrift"');
		$this->assertSame(['Stadtwerke Nordhafen GmbH', 'Erika Musterfrau', 'Buchhandlung am Markt'], array_column($r['transactions'], 'counterparty'));
	}

	public function testCommerzbankTrailingMinusAndValutaColumn(): void {
		$r = $this->parse('commerzbank.txt');
		$this->assertSame([
			['2026-11-04', '2026-11-04', -8635, 'Stadtwerke Nordhafen GmbH', null, 'SW-2026-04177 Strom 11/2026'],
			['2026-11-18', '2026-11-19', 1999, 'Energia Verde S.p.A.', null, 'Rimborso conguaglio'],
		], $this->rows($r), 'trailing minus; unsigned "Gutschrift" is a credit; value date from the Valuta column');
	}

	public function testN26(): void {
		$r = $this->parse('n26.txt');
		$this->assertSame(['n26', 'DE42100110012620000001'], [$r['bank'], $r['iban']]);
		$this->assertSame([
			['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'],
			['2026-11-15', '2026-11-15', 4500, 'Erika Musterfrau', null, 'Konzertkarten'],
		], $this->rows($r));
	}

	public function testItalianBanks(): void {
		$i = $this->parse('intesa.txt');
		$this->assertSame(['intesa', 'IT61X0306909606100000012345'], [$i['bank'], $i['iban']]);
		$this->assertSame([
			['2026-11-04', '2026-11-04', -8635, 'Energia Verde S.p.A.', null, 'Fattura EV-2026-778812'],
			['2026-11-12', '2026-11-12', 190000, 'Studio Bianchi', null, 'Stipendio novembre 2026'],
			['2026-11-19', '2026-11-20', -54000, 'Ditta Rossi S.r.l.', 'IT12A0542811101000000654321', 'Saldo fattura 2026/117'],
		], $this->rows($i), 'Addebiti/Accrediti columns, text after the amount, "Saldo fattura" is not a balance line');
		$u = $this->parse('unicredit.txt');
		$this->assertSame('unicredit', $u['bank']);
		$this->assertSame([-4218, -8635, 190000], array_column($u['transactions'], 'amount'));
		$this->assertSame(['SUPERMERCATO CENTRALE', 'ENERGIA VERDE S.P.A.', 'STUDIO BIANCHI'], array_column($u['transactions'], 'counterparty'));
		$f = $this->parse('fineco.txt');
		$this->assertSame('fineco', $f['bank']);
		$this->assertSame([
			['2026-11-04', '2026-11-04', -31240, 'Alpen Versicherung AG', null, 'Polizza POL-AT-998877 premio 2027'],
			['2026-11-09', '2026-11-09', 120000, 'Erika Musterfrau', null, 'Rimborso viaggio'],
		], $this->rows($f));
	}

	public function testCsvExports(): void {
		$s = $this->parse('sparkasse.csv');
		$this->assertSame(['csv', 'DE46100500001234567890'], [$s['format'], $s['iban']], 'Auftragskonto is the own account');
		$this->assertSame(['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'], $this->rows($s)[0]);
		$this->assertCount(3, $s['transactions']);
		$i = $this->parse('ing.csv');
		$this->assertSame(['csv', 'ing', 'DE51500105175400001111'], [$i['format'], $i['bank'], $i['iban']], 'preamble lines skipped, IBAN read from them');
		$this->assertSame([-31240, 285000, -8635], array_column($i['transactions'], 'amount'), 'Betrag, not Saldo');
		$l = $this->parse('intesa-latin1.csv');
		$this->assertSame([-8635, 190000, -54000], array_column($l['transactions'], 'amount'), 'Addebiti/Accrediti columns');
		$this->assertSame('Fattura EV-2026-778812 è addebitata', $l['transactions'][0]['reference'], 'Windows-1252 converted');
		$this->assertSame('Energia Verde S.p.A.', $l['transactions'][0]['counterparty'], 'Descrizione next to Causale is the counterparty');
		$this->assertSame('IT12A0542811101000000654321', $l['transactions'][2]['iban']);
		$this->assertNull($l['iban']);
	}

	public function testCamt053(): void {
		$r = $this->parse('camt053.xml');
		$this->assertSame(['camt', 'DE46100500001234567890'], [$r['format'], $r['iban']]);
		$this->assertSame([
			['2026-11-03', '2026-11-03', -8635, 'Stadtwerke Nordhafen GmbH', 'DE89370400440532013000', 'SW-2026-04177 Strom 11/2026'],
			['2026-11-05', '2026-11-05', 285000, 'Muster Logistik GmbH', 'DE89370400440532013000', 'Gehalt November 2026'],
			['2026-11-20', '2026-11-20', -125000, 'Hausverwaltung Lindenhof', 'DE23700202700015151515', 'Miete Dezember 2026 Whg 4'],
			['2026-11-20', '2026-11-20', -31240, 'Alpen Versicherung AG', 'AT051100000123456789', 'RF18539007547034'],
		], $this->rows($r), 'batch entry split per TxDtls, structured reference');
		$this->assertSame([], BankStatement::parseCamt('<not xml')['transactions']);
	}

	public function testPlainOcrTextAndYearRollover(): void {
		$text = "Kontoauszug Januar 2027\n28.12. Kartenzahlung Bäckerei Korn 4,20-\n02.01. Lastschrift Stadtwerke Nordhafen GmbH SW-2027-00012 86,35-\n05.01. Gutschrift Erika Musterfrau Miete 300,00\n";
		$r = BankStatement::parseText($text, '2027-01-31');
		$this->assertSame(['2026-12-28', '2027-01-02', '2027-01-05'], array_column($r['transactions'], 'date'), 'December booking on a January statement');
		$this->assertSame([-420, -8635, 30000], array_column($r['transactions'], 'amount'));
		$this->assertSame('Stadtwerke Nordhafen GmbH SW-2027-00012', $r['transactions'][1]['counterparty'], 'single-spaced OCR: no column gaps to split on');
	}

	public function testIbanFinder(): void {
		$this->assertSame(['DE89370400440532013000', 'AT051100000123456789'], BankStatement::ibans("IBAN: DE89370400440532013000 BIC: COBADEFFXXX\nIBAN AT05 1100 0001 2345 6789"));
		$this->assertSame([], BankStatement::ibans('DE89370400440532013001'));
	}

	public function testDetectFormat(): void {
		$this->assertSame('camt', BankStatement::detectFormat('<?xml version="1.0"?><Document><BkToCstmrStmt/></Document>'));
		$this->assertSame('csv', BankStatement::detectFormat("a;b;c;d\n1;2;3;4\n5;6;7;8\n"));
		$this->assertSame('text', BankStatement::detectFormat("03.11.2026 Lastschrift -86,35\n"));
	}
}
