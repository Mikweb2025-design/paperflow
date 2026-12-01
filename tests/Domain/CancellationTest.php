<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Cancellation;
use OCA\Paperflow\Domain\MiniPdf;
use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Tests\TestCase;

class CancellationTest extends TestCase {
	private const CONTRACT = "Funkwelle Mobil GmbH\nHafenstraße 21\n28217 Bremen\n\nFrau Lena Fischer\nLindenweg 4\n50667 Köln\n\nIhr Mobilfunkvertrag\nKundennummer: 7781-2290\nVertragsnummer: MV-2026-118 Datum 01.03.2026\nRufnummer: 0171 5550199\n"
		. "Mindestlaufzeit 24 Monate, Kündigungsfrist 3 Monate zum Laufzeitende.";

	public function testReferences(): void {
		$r = Cancellation::references(self::CONTRACT);
		$this->assertSame('7781-2290', $r['customer']);
		$this->assertSame('MV-2026-118', $r['contract'], 'stops before the next word');
		$this->assertSame('0171 5550199', $r['phone']);
		$it = Cancellation::references("Spett.le cliente\nCodice cliente: LUM-448120\nNumero contratto 2026/7781\nPOD IT001E12345678");
		$this->assertSame('LUM-448120', $it['customer']);
		$this->assertSame('2026/7781', $it['contract']);
		$this->assertSame('IT001E12345678', $it['meter']);
		$en = Cancellation::references("Policy number: HP-55120-B\nCustomer no. 99812");
		$this->assertSame('HP-55120-B', $en['policy']);
		$this->assertSame('99812', $en['customer']);
		$this->assertSame([], Cancellation::references('Kundennummer: bitte angeben'), 'a value needs a digit');
	}

	public function testAddress(): void {
		$this->assertSame(['Hafenstraße 21', '28217 Bremen'], Cancellation::address(self::CONTRACT, 'Funkwelle Mobil GmbH'));
		$this->assertSame(['Via Roma 12', '20121 Milano'], Cancellation::address("Lumenia Energia S.p.A. · Via Roma 12 · 20121 Milano\nFattura n. 4471", 'Lumenia Energia S.p.A.'));
		$this->assertSame([], Cancellation::address('nothing here', 'Funkwelle Mobil GmbH'));
		// pdftotext layout: letterhead, return line with a right-hand column, the user's address window, footer
		$layout = "FunkNetz Mobil GmbH\n          Antennenring 5, 40210 Düsseldorf - www.funknetz-mobil.de\n\n"
			. "FunkNetz Mobil GmbH - Antennenring 5 - 40210 Düsseldorf                 Vertragsnummer:   FN-7781-2025\n"
			. "Lena Fischer                                                            Datum:            10.03.2025\nMusterweg 5\n24103 Nordhafen\n\nIhr Mobilfunkvertrag";
		$this->assertSame(['Antennenring 5', '40210 Düsseldorf'], Cancellation::address($layout, 'FunkNetz Mobil GmbH'), 'not the right-hand column');
		$this->assertSame(['Musterweg 5', '24103 Nordhafen'], Cancellation::address($layout, 'Lena Fischer'), 'the own address from the address window');
		$this->assertSame(['14 Harbour Road', 'Bristol BS1 5TT'], Cancellation::address("Brightwave Internet Ltd\n14 Harbour Road\nBristol BS1 5TT", 'Brightwave Internet Ltd'), 'UK postcode');
	}

	public function testLetterGerman(): void {
		$l = Cancellation::letter(['lang' => 'de', 'today' => '2026-12-01', 'place' => 'Köln', 'sender' => ['name' => 'Lena Fischer', 'lines' => ['Lindenweg 4', '50667 Köln']],
			'recipient' => ['name' => 'Funkwelle Mobil GmbH', 'lines' => ['Hafenstraße 21', '28217 Bremen']], 'refs' => ['customer' => '7781-2290', 'contract' => 'MV-2026-118'],
			'effective' => '2027-02-28', 'product' => 'Mobilfunkvertrag']);
		$this->assertSame('Kündigung Mobilfunkvertrag', $l['subject']);
		$this->assertSame('Köln, 1. Dezember 2026', $l['date']);
		$this->assertSame(['Kundennummer: 7781-2290', 'Vertragsnummer: MV-2026-118'], $l['refs']);
		$this->assertStringContainsString('fristgerecht zum 28. Februar 2027, hilfsweise zum nächstmöglichen Termin', $l['paragraphs'][0]);
		$this->assertStringContainsString('schriftlich', $l['paragraphs'][1]);
		$this->assertSame('2026-12-01 Kündigung Funkwelle Mobil GmbH.pdf', $l['filename']);
		$this->assertStringContainsString("Funkwelle Mobil GmbH\nHafenstraße 21\n28217 Bremen", $l['text']);
		$this->assertStringContainsString("Mit freundlichen Grüßen\n\n\nLena Fischer", $l['text']);
	}

	public function testLetterPriceIncreaseItalianEnglish(): void {
		$it = Cancellation::letter(['lang' => 'it', 'today' => '2026-12-01', 'sender' => ['name' => 'Giulia Conti'], 'recipient' => ['name' => 'Lumenia Energia S.p.A.'],
			'reason' => 'price_up', 'pct' => 12.5, 'effective' => '2027-01-31']);
		$this->assertStringContainsString('recesso', $it['paragraphs'][0]);
		$this->assertStringContainsString('aumento del 12,5 %', $it['paragraphs'][0]);
		$this->assertStringContainsString('31 gennaio 2027', $it['paragraphs'][0]);
		$this->assertSame('Spettabile Lumenia Energia S.p.A.,', $it['salutation']);
		$this->assertStringContainsString('Disdetta', $it['filename']);
		$en = Cancellation::letter(['lang' => 'en', 'today' => '2026-12-01', 'sender' => ['name' => 'Sam Hart'], 'recipient' => ['name' => 'CloudNest Ltd'], 'product' => 'CloudNest Plus']);
		$this->assertSame('Cancellation of CloudNest Plus', $en['subject']);
		$this->assertStringContainsString('at the earliest possible date', $en['paragraphs'][0]);
		$this->assertSame('en', Cancellation::letter(['lang' => 'fr', 'today' => '2026-12-01'])['lang'], 'unknown language -> English');
	}

	public function testLetterPdf(): void {
		$l = Cancellation::letter(['lang' => 'de', 'today' => '2026-12-01', 'sender' => ['name' => 'Lena Fischer', 'lines' => ['Lindenweg 4', '50667 Köln']],
			'recipient' => ['name' => 'Funkwelle Mobil GmbH', 'lines' => ['Hafenstraße 21', '28217 Bremen']], 'refs' => ['customer' => '7781-2290'], 'effective' => '2027-02-28']);
		$pdf = MiniPdf::letter($l);
		$this->assertTrue(PdfText::isPdf($pdf));
		$this->assertSame(1, PdfText::pages($pdf));
		$text = PdfText::extract($pdf);
		$this->assertStringContainsString('Funkwelle Mobil GmbH', $text);
		$this->assertStringContainsString('Kundennummer: 7781-2290', $text);
		$this->assertStringContainsString('Mit freundlichen', $text);
		$lines = MiniPdf::wrap(str_repeat('Kündigungsbestätigung ', 20), 11, 300);
		$this->assertTrue(count($lines) > 3);
		foreach ($lines as $x) {
			$this->assertTrue(MiniPdf::width($x, 11) <= 300, 'wrapped line fits');
		}
	}

	public function testConfirmationDetection(): void {
		$this->assertTrue(Cancellation::confirms('Hiermit bestätigen wir Ihre Kündigung zum 28.02.2027.'));
		$this->assertTrue(Cancellation::confirms('Kündigungsbestätigung Kundennummer 7781-2290'));
		$this->assertTrue(Cancellation::confirms('Le confermiamo la disdetta del contratto'));
		$this->assertTrue(Cancellation::confirms('We confirm your cancellation of CloudNest Plus'));
		$this->assertFalse(Cancellation::confirms('Kündigung zum 31.12. möglich'), 'a contract clause is no confirmation');
		$this->assertFalse(Cancellation::confirms('Rechnung November 2026'));
	}

	public function testFollowUp(): void {
		$c = ['correspondent' => 'Funkwelle Mobil GmbH', 'sentAt' => '2026-12-01', 'effective' => '2027-02-28'];
		$bill = fn ($id, $d) => ['id' => $id, 'type' => 'invoice', 'correspondent' => 'Funkwelle Mobil GmbH', 'date' => $d, 'amount' => 2999, 'currency' => 'EUR', 'text' => 'Rechnung'];
		$recs = [$bill(1, '2026-11-03'), $bill(2, '2026-12-03')];
		$f = Cancellation::follow($c, $recs, '2026-12-10');
		$this->assertSame('sent', $f['status']);
		$this->assertSame(80, $f['daysToEnd']);
		$this->assertSame('no_reply', Cancellation::follow($c, $recs, '2026-12-28')['status'], 'after 21 days without an answer');
		$this->assertTrue(Cancellation::follow($c, $recs, '2026-12-28')['nudge']);
		$recs[] = ['id' => 3, 'type' => 'letter', 'correspondent' => 'Funkwelle Mobil', 'date' => '2026-12-05', 'text' => 'Wir bestätigen Ihre Kündigung zum 28.02.2027.'];
		$f = Cancellation::follow($c, $recs, '2026-12-28');
		$this->assertSame('confirmed', $f['status']);
		$this->assertSame('2026-12-05', $f['confirmedAt']);
		$this->assertSame(3, $f['confirmedDoc']);
		$this->assertSame('ended', Cancellation::follow($c, $recs, '2027-03-15')['status']);
		$recs[] = $bill(4, '2027-03-03');
		$f = Cancellation::follow($c, $recs, '2027-03-15');
		$this->assertSame('billed_after', $f['status'], 'they keep charging after the end');
		$this->assertSame(4, $f['billsAfter'][0]['id']);
		$this->assertSame('confirmed', Cancellation::follow($c + ['confirmedAt' => '2026-12-02'], [], '2026-12-30')['status'], 'confirmed by hand');
	}
}
