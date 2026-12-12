<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Amounts;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\Deadlines;
use OCA\Paperflow\Domain\Identifiers;
use OCA\Paperflow\Tests\TestCase;

class ExtractionTest extends TestCase {
	public function testDatesGerman(): void {
		$this->assertSame('2026-12-31', Dates::find('Datum: 31.12.2026')[0]['date']);
		$this->assertSame('2026-03-05', Dates::find('am 5.3.26 erhalten')[0]['date']);
		$this->assertSame('2026-03-12', Dates::find('Hamburg, den 12. März 2026')[0]['date']);
		$this->assertSame('2026-03-12', Dates::find('12. Maerz 2026')[0]['date']);
		$this->assertSame('2027-01-01', Dates::find('ab 1. Januar 2027')[0]['date']);
		$this->assertSame('2026-12-01', Dates::find('01. Dez. 2026')[0]['date']);
	}

	public function testDatesItalianAndEnglish(): void {
		$this->assertSame('2026-12-16', Dates::find('entro il 16/12/2026')[0]['date']);
		$this->assertSame('2026-06-02', Dates::find('Roma, 2 giugno 2026')[0]['date']);
		$this->assertSame('2026-11-02', Dates::find('Invoice date: November 2, 2026')[0]['date']);
		$this->assertSame('2028-05-20', Dates::find('valid until 20 May 2028.')[0]['date']);
		$this->assertSame('2026-12-31', Dates::find('12/31/2026 (US)')[0]['date'], 'US order when the day is > 12');
		$this->assertSame('2026-12-31', Dates::find('ISO 2026-12-31')[0]['date']);
		$this->assertSame('2026-02-03', Dates::find('3rd February 2026')[0]['date']);
	}

	public function testPayPeriodIsTheMonthOfThePayslip(): void {
		$today = '2026-12-10';
		$de = "Datum: 10.12.2026\n   Entgeltabrechnung      Seite: 1/2\nIm November 2026\n  Personalnr.: 1 Geburtsdatum: 01.01.1980\n";
		$this->assertSame('2026-11-30', Dates::payPeriod($de, $today)['date']);
		$this->assertSame('Im November 2026', Dates::payPeriod($de, $today)['raw']);
		$this->assertSame('2025-12-31', Dates::payPeriod("Datum: 10.12.2026\nEntgeltabrechnung\nIm Dezember 2025\n", $today)['date']);
		$this->assertSame('2026-02-28', Dates::payPeriod("x\nIm Februar 2026\n", $today)['date'], 'last day of February');
		$this->assertSame('2024-02-29', Dates::payPeriod("x\nIm Februar 2024\n", $today)['date'], 'leap year');
		$this->assertSame('2026-10-31', Dates::payPeriod('Abrechnungsmonat: 10/2026', $today)['date']);
		$this->assertSame('2026-09-30', Dates::payPeriod('Lohnabrechnung für September 2026', $today)['date']);
		$this->assertSame('2026-11-30', Dates::payPeriod('Mese di competenza: Novembre 2026', $today)['date']);
		$this->assertSame('2026-05-31', Dates::payPeriod('Cedolino del mese di maggio 2026', $today)['date']);
		$this->assertSame('2026-03-31', Dates::payPeriod('Pay period: March 2026', $today)['date']);
		$this->assertSame('2026-07-31', Dates::payPeriod('Payslip for July 2026', $today)['date']);
		$this->assertSame('2026-04-30', Dates::payPeriod("Gehaltsabrechnung vom April 2026", $today)['date']);
		// the first period in the document wins (page 1), a month that has not begun is no pay period, a sentence is no heading
		$this->assertSame('2026-06-30', Dates::payPeriod("Im Juni 2026\n...\nIm Juli 2026\n", $today)['date']);
		$this->assertNull(Dates::payPeriod("Im Januar 2027\n", $today));
		$this->assertNull(Dates::payPeriod('Wir waren im Mai 2026 in Rom und im Juni 2026 wieder.', $today));
		$this->assertNull(Dates::payPeriod('Rechnung Nr. 5, Datum: 10.12.2026', $today));
	}

	public function testPayslipIsDatedByItsMonthNotByThePrintDate(): void {
		// the layout of a German payroll export: "Datum:" is the day of the PDF export (= upload day), the month is on its own line
		$text = "                                       Datum: 10.12.2026\n"
			. "                         Entgeltabrechnung                         Seite:         1/2\n"
			. "Im November 2026\n"
			. "                     Personalnr.:          10001141 Geburtsdatum:       01.01.1980\n"
			. "                     Kostenstelle:            33670 Eintritt:           01.01.2008\n"
			. "Bruttolohn 1.000,00  Lohnsteuer 100,00  Sozialversicherung 200,00  Nettolohn 700,00\n"
			. "Auszahlungsbetrag\nÜberweisung 700,00 EUR\n";
		$a = \OCA\Paperflow\Domain\Analyzer::analyze($text, 'document.pdf', ['today' => '2026-12-10']);
		$this->assertSame('payslip', $a['type']);
		$this->assertSame('2026-11-30', $a['date']);
		$this->assertSame('Im November 2026', $a['highlights']['date'] ?? null, 'the document view highlights the month');
		// the same layout in a document that is no payslip keeps the old behaviour (first plausible date)
		$other = \OCA\Paperflow\Domain\Analyzer::analyze("Brief\nDatum: 10.12.2026\nIm November 2026\nsehr geehrte Damen und Herren", 'a.pdf', ['today' => '2026-12-10']);
		$this->assertSame('2026-12-10', $other['date']);
	}

	public function testDatesRejectNonsense(): void {
		$this->assertCount(0, Dates::find('31.02.2026'), 'no 31 February');
		$this->assertCount(0, Dates::find('Tel. 0821.12.3456'));
		$this->assertCount(0, Dates::find('Artikel 12.13.2026'));
		$this->assertCount(0, Dates::find('Version 1.2.3'));
	}

	public function testDocumentDateSkipsBirthAndDueDates(): void {
		$t = "Geburtsdatum: 01.04.1980\nZahlbar bis 15.12.2026\nRechnungsdatum: 01.12.2026";
		$this->assertSame('2026-12-01', Dates::documentDate($t, '2026-12-05'));
		$t2 = "ACME GmbH\nfällig am 20.01.2027\nBerlin, 03.01.2027\n";
		$this->assertSame('2027-01-03', Dates::documentDate($t2, '2027-01-05'));
		$this->assertNull(Dates::documentDate('kein Datum hier'));
		$this->assertSame('2026-11-30', Dates::documentDate("Data: 30/11/2026\n"));
	}

	public function testAmountParsing(): void {
		$this->assertSame(123456, Amounts::parseNumber('1.234,56'));
		$this->assertSame(123456, Amounts::parseNumber('1,234.56'));
		$this->assertSame(123400, Amounts::parseNumber('1.234'));
		$this->assertSame(123400, Amounts::parseNumber('1,234'));
		$this->assertSame(1250, Amounts::parseNumber('12,5'));
		$this->assertSame(1200, Amounts::parseNumber('12,-'));
		$this->assertSame(123456789, Amounts::parseNumber("1'234'567.89"));
		$this->assertSame(-5890, Amounts::parseNumber('-58,90'));
		$this->assertNull(Amounts::parseNumber('14.12.2026'));
		$this->assertNull(Amounts::parseNumber('abc'));
	}

	public function testAmountsWithCurrency(): void {
		$a = Amounts::find('Preis 1.234,56 € und $ 24.00 sowie EUR 99,90 und 5 CHF');
		$this->assertSame([123456, 2400, 9990, 500], array_column($a, 'cents'));
		$this->assertSame(['EUR', 'USD', 'EUR', 'CHF'], array_column($a, 'currency'));
	}

	public function testTotalPrefersLabel(): void {
		$t = "Pos 1 Strom 1.200,00 €\nNettobetrag 1.000,00 €\nMwSt. 19 % 190,00 €\nGesamtbetrag 1.190,00 €\n";
		$this->assertSame(119000, Amounts::total($t)['cents']);
		$this->assertSame('EUR', Amounts::total($t)['currency']);
		$it = "Imponibile 100,00\nIVA 22% 22,00\nTotale da pagare 122,00 €";
		$this->assertSame(12200, Amounts::total($it)['cents']);
		$en = "Subtotal £ 30.00\nVAT 20% 6.00\nAmount due 36.00 GBP";
		$this->assertSame(3600, Amounts::total($en)['cents']);
		$this->assertSame('GBP', Amounts::total($en)['currency']);
		$this->assertSame(4850, Amounts::total("TOTALE COMPLESSIVO 48,50\ndi cui IVA 4,41")['cents']);
		$this->assertSame(1285, Amounts::total("Summe EUR 12,85\nGegeben Bar 20,00\nRückgeld 7,15")['cents']);
		$this->assertNull(Amounts::total('Kein Geld erwähnt'));
		$this->assertNull(Amounts::total('Colesterolo totale 182 mg/dl'), 'units are no money');
		$this->assertSame(9900, Amounts::total('Zwei Sachen für 12,00 € und 99,00 €')['cents'], 'largest amount without label');
	}

	public function testAmountFormat(): void {
		$this->assertSame('1.234,56', Amounts::format(123456, 'de'));
		$this->assertSame('1,234.56', Amounts::format(123456, 'en'));
		$this->assertSame('1234,56', Amounts::format(123456, 'it', false));
		$this->assertSame('-0,05', Amounts::format(-5, 'de'));
	}

	public function testIbanChecksum(): void {
		$this->assertTrue(Identifiers::ibanValid('DE89 3704 0044 0532 0130 00'));
		$this->assertTrue(Identifiers::ibanValid('IT60X0542811101000000123456'));
		$this->assertTrue(Identifiers::ibanValid('GB82WEST12345698765432'));
		$this->assertTrue(Identifiers::ibanValid('CH9300762011623852957'));
		$this->assertFalse(Identifiers::ibanValid('DE89 3704 0044 0532 0130 01'), 'wrong check');
		$this->assertFalse(Identifiers::ibanValid('DE8937040044053201300'), 'wrong length');
		$this->assertFalse(Identifiers::ibanValid('XX00'));
		$this->assertSame('DE89 3704 0044 0532 0130 00', Identifiers::ibanFormat('de89370400440532013000'));
	}

	public function testIbansInText(): void {
		$t = "Bitte überweisen auf IBAN DE89 3704 0044 0532 0130 00 BIC COBADEFFXXX\nfalsch: DE12 3456 7890 1234 5678 90";
		$i = Identifiers::ibans($t);
		$this->assertCount(1, $i);
		$this->assertSame('DE89370400440532013000', $i[0]['iban']);
		$this->assertSame('DE89 3704 0044 0532 0130 00', $i[0]['raw']);
		$this->assertSame('IT60X0542811101000000123456', Identifiers::ibans('IBAN: IT60 X054 2811 1010 0000 0123 456.')[0]['iban']);
		$i = Identifiers::ibans('IBAN DE89370400440532013000 BIC COBADEFFXXX');
		$this->assertSame('DE89370400440532013000', $i[0]['iban'] ?? null, 'unspaced IBAN followed by a word');
		$this->assertSame('DE89370400440532013000', $i[0]['raw']);
	}

	public function testVatIds(): void {
		$this->assertSame(['DE298765431'], Identifiers::vatIds('USt-IdNr. DE 298765431'));
		$this->assertTrue(Identifiers::pivaValid('01234567897'));
		$this->assertFalse(Identifiers::pivaValid('01234567890'));
		$this->assertSame(['IT01234567897'], Identifiers::vatIds('P.IVA 01234567897'));
		$this->assertSame([], Identifiers::vatIds('P.IVA 01234567890'), 'bad check digit');
		$this->assertSame(['ATU12345678'], Identifiers::vatIds('UID ATU12345678'));
	}

	public function testInvoiceNumbers(): void {
		$this->assertSame('SW-2026-04177', Identifiers::invoiceNumber("Rechnungsnummer: SW-2026-04177\nDatum 01.01.2026")['value']);
		$this->assertSame('FT/8943/2026', Identifiers::invoiceNumber('Numero fattura: FT/8943/2026')['value']);
		$this->assertSame('123/2026', Identifiers::invoiceNumber('Fattura n. 123/2026 del 3 marzo')['value']);
		$this->assertSame('INV-0042', Identifiers::invoiceNumber('Invoice No. INV-0042')['value']);
		$this->assertSame('2026-0042', Identifiers::invoiceNumber('Rechnung Nr. 2026-0042')['value']);
		$this->assertNull(Identifiers::invoiceNumber('Rechnungsdatum 01.01.2026'));
	}

	public function testDomains(): void {
		$this->assertSame(['stadtwerke-nord.de', 'acme.it'], Identifiers::domains('rechnung@stadtwerke-nord.de, www.acme.it, max@gmail.com'));
		$this->assertSame('Stadtwerke Nord', Identifiers::nameFromDomain('stadtwerke-nord.de'));
		$this->assertSame(['kestrel-electronics.co.uk', 'brightwave.co.uk'], Identifiers::domains('www.kestrel-electronics.co.uk billing@brightwave.co.uk'), 'co.uk is not a company');
	}

	public function testPaymentDeadlines(): void {
		$d = Deadlines::find('Bitte zahlbar bis 15.01.2027 ohne Abzug', '2026-12-20', 'invoice');
		$this->assertSame([['kind' => 'payment', 'date' => '2027-01-15', 'source' => 'label']], $d);
		$d = Deadlines::find('Zahlbar innerhalb von 14 Tagen ohne Abzug.', '2026-12-20', 'invoice');
		$this->assertSame('2027-01-03', $d[0]['date']);
		$this->assertSame('relative', $d[0]['source']);
		$this->assertSame('2026-12-16', Deadlines::find('Da pagare entro il 16/12/2026 con F24', '2026-11-16', 'tax')[0]['date']);
		$this->assertSame('2026-12-02', Deadlines::find('Due date: 02/12/2026', '2026-11-20', 'invoice')[0]['date']);
		$this->assertSame('2027-01-14', Deadlines::find('Payment terms: net 30', '2026-12-15', 'invoice')[0]['date']);
		$this->assertSame([], Deadlines::find('Rechnung ohne Frist', '2026-12-20', 'invoice'));
	}

	public function testCancellationFromNoticePeriod(): void {
		$d = Deadlines::find("Vertragsende: 14.03.2027. Kündigungsfrist: 1 Monat zum Ende der Laufzeit.", '2025-03-10', 'contract');
		$this->assertSame('cancellation', $d[0]['kind']);
		$this->assertSame('2027-02-14', $d[0]['date']);
		$d = Deadlines::find("Vertragsende: 31.01.2028. Kündigungsfrist: 3 Monate zum Ablauf", '2026-01-15', 'insurance');
		$this->assertSame('2027-10-31', $d[0]['date']);
		$d = Deadlines::find('La polizza scade il 15/03/2027. Disdetta entro il 15/02/2027 tramite PEC.', '2026-03-02', 'insurance');
		$this->assertSame(['cancellation'], array_column($d, 'kind'), 'no extra payment deadline from "entro il"');
		$this->assertSame('2027-02-15', $d[0]['date']);
		$d = Deadlines::find('This agreement ends on 30 June 2027. Notice period of 2 months.', '2026-01-01', 'contract');
		$this->assertSame('2027-04-30', $d[0]['date']);
	}

	public function testWarranty(): void {
		$this->assertSame('2028-05-20', Deadlines::find('Garanzia valida fino al 20/05/2028', '2026-05-20', 'warranty')[0]['date']);
		$d = Deadlines::find('2 Jahre Garantie ab Kaufdatum', '2026-02-28', 'warranty');
		$this->assertSame('2028-02-28', $d[0]['date']);
		$this->assertSame('warranty', Deadlines::primary($d)['kind']);
	}

	public function testUrgency(): void {
		$this->assertSame('overdue', Deadlines::urgency('2026-11-28', '2026-11-29'));
		$this->assertSame('urgent', Deadlines::urgency('2026-12-02', '2026-11-29'));
		$this->assertSame('soon', Deadlines::urgency('2026-12-10', '2026-11-29'));
		$this->assertSame('later', Deadlines::urgency('2027-01-10', '2026-11-29'));
		$this->assertSame('2027-02-28', Dates::addMonths('2027-03-31', -1), 'month arithmetic clamps the day');
	}
}
