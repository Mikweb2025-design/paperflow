<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\EInvoice;
use OCA\Paperflow\Domain\MiniPdf;
use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Tests\TestCase;

class EInvoiceTest extends TestCase {
	private function fx(string $name): string {
		return (string)file_get_contents(__DIR__ . '/../fixtures/einvoice/' . $name);
	}

	/** a PDF with the XML as embedded file (like Factur-X / ZUGFeRD: /Type /EmbeddedFile, Flate, /Params << >>) */
	public static function pdfWith(string $xml, string $name = 'factur-x.xml'): string {
		$base = MiniPdf::render('Rechnung', [['', 'Nordlicht Hosting GmbH'], ['', 'Rechnung NLH-2026-11873']]);
		$z = (string)gzcompress($xml);
		$obj = "90 0 obj\n<< /Type /EmbeddedFile /Subtype /text#2Fxml /Params << /ModDate (D:20261102120000+01'00') /Size " . strlen($xml) . " >> /Filter /FlateDecode /Length " . strlen($z) . " >>\nstream\n" . $z . "\nendstream\nendobj\n"
			. "91 0 obj\n<< /Type /Filespec /F (" . $name . ") /UF (" . $name . ") /AFRelationship /Data /EF << /F 90 0 R >> >>\nendobj\n";
		return str_replace("xref\n", $obj . "xref\n", $base);
	}

	public function testSyntaxDetection(): void {
		$this->assertSame('cii', EInvoice::syntax($this->fx('zugferd-cii.xml')));
		$this->assertSame('ubl', EInvoice::syntax($this->fx('xrechnung-ubl.xml')));
		$this->assertNull(EInvoice::syntax('<?xml version="1.0"?><Invoice><ID>1</ID></Invoice>'), 'Invoice without the UBL namespace is not UBL');
		$this->assertNull(EInvoice::syntax('%PDF-1.4 nothing'));
		$this->assertNull(EInvoice::parse('<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="x"><broken'), 'broken XML');
	}

	public function testCiiFacturX(): void {
		$r = EInvoice::parse($this->fx('zugferd-cii.xml'));
		$this->assertTrue($r !== null);
		$this->assertSame('ZUGFeRD / Factur-X', $r['standard']);
		$this->assertSame('invoice', $r['kind']);
		$this->assertSame('NLH-2026-11873', $r['number']);
		$this->assertSame('2026-11-02', $r['date']);
		$this->assertSame('2026-11-16', $r['due']);
		$this->assertSame('EUR', $r['currency']);
		$this->assertSame('Nordlicht Hosting GmbH', $r['seller']['name']);
		$this->assertSame('DE123456789', $r['seller']['vatId'], 'VA registration wins over the tax number');
		$this->assertSame('Kaiserkai 12', $r['seller']['street']);
		$this->assertSame('20457', $r['seller']['zip']);
		$this->assertSame('Lena Fischer', $r['buyer']['name']);
		$this->assertSame('DE89370400440532013000', $r['iban'], 'IBAN without spaces, checksum valid');
		$this->assertSame(1740, $r['net']);
		$this->assertSame(331, $r['tax']);
		$this->assertSame(2071, $r['total']);
		$this->assertSame(2071, $r['payable']);
		$this->assertCount(2, $r['lines']);
		$this->assertSame('Domain lena-fischer.example', $r['lines'][1]['name']);
		$this->assertSame(2.0, $r['lines'][1]['qty']);
		$this->assertSame(125, $r['lines'][1]['price']);
		$this->assertSame(250, $r['lines'][1]['total']);
		$this->assertSame(19.0, $r['taxes'][0]['rate']);
		$this->assertSame(['from' => '2026-11-01', 'to' => '2026-11-30'], $r['period']);
		$this->assertSame('K-204417', $r['buyerRef']);
	}

	public function testUblXRechnung(): void {
		$r = EInvoice::parse($this->fx('xrechnung-ubl.xml'));
		$this->assertSame('XRechnung', $r['standard']);
		$this->assertSame('2026-4471', $r['number']);
		$this->assertSame('2026-11-20', $r['date']);
		$this->assertSame('2026-12-04', $r['due']);
		$this->assertSame('Wärmewerk Brandt', $r['seller']['name'], 'trading name before the registration name');
		$this->assertSame('DE298765431', $r['seller']['vatId']);
		$this->assertSame('DE02120300000000202051', $r['iban']);
		$this->assertSame('BYLADEM1001', $r['bic']);
		$this->assertSame('RE 2026-4471', $r['paymentRef']);
		$this->assertSame(22015, $r['payable']);
		$this->assertSame(3515, $r['tax']);
		$this->assertSame(1.5, $r['lines'][0]['qty']);
		$this->assertSame('HUR', $r['lines'][0]['unit']);
		$this->assertSame(7000, $r['lines'][0]['price']);
	}

	public function testCreditNoteAndAmounts(): void {
		$x = str_replace(['ubl:Invoice', 'Invoice-2', 'InvoiceLine', 'InvoicedQuantity'], ['ubl:CreditNote', 'CreditNote-2', 'CreditNoteLine', 'CreditedQuantity'], $this->fx('xrechnung-ubl.xml'));
		$r = EInvoice::parse($x);
		$this->assertSame('credit', $r['kind']);
		$this->assertCount(2, $r['lines']);
		$this->assertSame(123456, EInvoice::cents('1234.56'));
		$this->assertSame(1235, EInvoice::cents('12.345'), 'rounded to cents');
		$this->assertSame(-500, EInvoice::cents('-5'));
		$this->assertNull(EInvoice::cents('12,50'), 'XML decimals use a point');
		$this->assertSame('2026-02-28', EInvoice::date('20260228'));
		$this->assertNull(EInvoice::date('20260231'));
	}

	public function testNoEntitiesNoDtd(): void {
		$evil = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"><x>&e;</x></rsm:CrossIndustryInvoice>';
		$this->assertNull(EInvoice::parse($evil));
	}

	public function testEmbeddedInPdf(): void {
		$pdf = self::pdfWith($this->fx('zugferd-cii.xml'));
		$this->assertTrue(PdfText::isPdf($pdf));
		$e = EInvoice::fromPdf($pdf);
		$this->assertTrue($e !== null, 'embedded XML found');
		$this->assertSame('factur-x.xml', $e['name']);
		$this->assertSame('NLH-2026-11873', EInvoice::parse($e['xml'])['number']);
		$this->assertNull(EInvoice::fromPdf(MiniPdf::render('x', [['', 'plain']])), 'ordinary PDF');
		$this->assertNull(EInvoice::fromPdf(self::pdfWith('<?xml version="1.0"?><note>not an invoice</note>', 'notes.xml')), 'other attachment');
		$this->assertStringContainsString('Nordlicht Hosting GmbH', PdfText::extract($pdf), 'the visible text still reads');
	}

	public function testTextAndOverlay(): void {
		$r = EInvoice::parse($this->fx('zugferd-cii.xml'));
		$t = EInvoice::text($r, 'de');
		$this->assertStringContainsString('Rechnungsnummer: NLH-2026-11873', $t);
		$this->assertStringContainsString('Gesamtbetrag: 20,71 EUR', $t);
		$this->assertStringContainsString('Fällig am 16.11.2026', $t);
		$this->assertStringContainsString('2 x Domain lena-fischer.example', $t);
		$this->assertStringContainsString('Invoice number: NLH-2026-11873', EInvoice::text($r, 'en'));
		// what the keyword analyzer gets out of the text alone already fits
		$a = Analyzer::analyze($t, 'factur-x.xml', ['today' => '2026-11-20']);
		$this->assertSame('invoice', $a['type']);
		$o = EInvoice::overlay($a, $r, '2026-11-20');
		$this->assertSame('Nordlicht Hosting GmbH', $o['correspondent']);
		$this->assertSame(2071, $o['amount']);
		$this->assertSame('2026-11-02', $o['date']);
		$this->assertSame('2026-11-16', $o['due']);
		$this->assertSame('payment', $o['dueKind']);
		$this->assertSame('DE89370400440532013000', $o['iban']);
		$this->assertSame(1.0, $o['confidence']);
		$this->assertContains('e-invoice', $o['tags']);
		$credit = $r;
		$credit['kind'] = 'credit';
		$this->assertNull(EInvoice::overlay($a, $credit, '2026-11-20')['due'], 'a credit note is nothing to pay');
		$s = EInvoice::summary($r, 'factur-x.xml');
		$this->assertSame(2, $s['lineCount']);
		$this->assertSame('factur-x.xml', $s['file']);
		$this->assertTrue(strlen((string)json_encode($s)) < 4000, 'small enough for the fields column');
	}
}
