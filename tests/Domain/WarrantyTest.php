<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Warranty;
use OCA\Paperflow\Tests\TestCase;

class WarrantyTest extends TestCase {
	private const TODAY = '2026-11-29';

	private function doc(string $id, string $date, string $product, string $text = '', array $extra = []): array {
		return $extra + ['id' => $id, 'type' => 'receipt', 'correspondent' => 'Elektro Blitz GmbH', 'date' => $date, 'amount' => 49900, 'currency' => 'EUR', 'product' => $product, 'text' => $text, 'tags' => []];
	}

	public function testManufacturerWarrantyInThreeLanguages(): void {
		$cases = [
			['Kaffeevollautomat Barista 3000, 3 Jahre Herstellergarantie', 36],
			['Mit 5 Jahren Garantie auf den Motor', 60],
			['Garantie: 2 Jahre', 24],
			['Herstellergarantie von 36 Monaten', 36],
			['Lavatrice Spumosa X7 - garanzia 5 anni', 60],
			['Prodotto coperto da 3 anni di garanzia del produttore', 36],
			['Garanzia convenzionale di 4 anni', 48],
			['Includes a 3-year warranty', 36],
			['Manufacturer warranty: 18 months', 18],
			['10 year limited warranty on the frame', 120],
		];
		foreach ($cases as [$text, $months]) {
			$this->assertSame($months, Warranty::manufacturer($text)['months'], $text);
		}
		$this->assertNull(Warranty::manufacturer('Gesetzliche Gewährleistung 2 Jahre')['months'], 'the legal guarantee is not a manufacturer warranty');
		$this->assertNull(Warranty::manufacturer('Kassenbon Summe 12,00')['months']);
		$this->assertSame('2029-12-31', Warranty::manufacturer('Garantie bis 31.12.2029')['until']);
		$this->assertSame('2028-05-01', Warranty::manufacturer('Warranty valid until May 1, 2028')['until']);
	}

	public function testLegalDefaultAndManufacturerExtension(): void {
		$legal = Warranty::item($this->doc('a', '2025-06-10', 'Stabmixer Quirl'), self::TODAY);
		$this->assertSame('2027-06-10', $legal['end']);
		$this->assertSame('legal', $legal['kind']);
		$this->assertSame(24, $legal['legalMonths']);
		$this->assertSame(193, $legal['daysLeft']);
		$this->assertSame('ok', $legal['status']);
		$this->assertSame(730, $legal['totalDays']);
		$this->assertSame(round(193 / 730, 3), $legal['remaining']);
		$this->assertSame([['date' => '2027-03-12', 'daysBefore' => 90], ['date' => '2027-05-11', 'daysBefore' => 30], ['date' => '2027-06-03', 'daysBefore' => 7]], $legal['reminders']);
		$this->assertFalse($legal['legalEndsFirst']);

		$m = Warranty::item($this->doc('b', '2025-06-10', 'Kaffeevollautomat Barista 3000', 'Kassenbon ... 3 Jahre Herstellergarantie'), self::TODAY);
		$this->assertSame('2028-06-10', $m['end']);
		$this->assertSame('manufacturer', $m['kind']);
		$this->assertSame('2027-06-10', $m['legalEnd']);
		$this->assertSame(36, $m['manufacturerMonths']);
		$this->assertTrue($m['legalEndsFirst']);

		// an explicit end date and the record field override the text
		$u = Warranty::item($this->doc('c', '2025-01-01', 'Akkuschrauber', 'Garantie bis 31.12.2029'), self::TODAY);
		$this->assertSame('2029-12-31', $u['end']);
		$this->assertSame('until', $u['manufacturerSource']);
		$f = Warranty::item($this->doc('d', '2025-01-01', 'Akkuschrauber', '', ['warrantyMonths' => 48]), self::TODAY);
		$this->assertSame('2029-01-01', $f['end']);
		// a shorter manufacturer warranty never shortens the legal one
		$s = Warranty::item($this->doc('e', '2026-01-15', 'Ladekabel', '1 year warranty'), self::TODAY);
		$this->assertSame('legal', $s['kind']);
		$this->assertSame('2028-01-15', $s['end']);
		// delivery date counts when known
		$dd = Warranty::item($this->doc('f', '2026-01-15', 'Sofa Wolke', '', ['deliveryDate' => '2026-03-01']), self::TODAY);
		$this->assertSame('2028-03-01', $dd['end']);
	}

	public function testConfigurablePerCategoryAndType(): void {
		$opts = ['categories' => ['used' => 12, 'software' => 0], 'types' => ['invoice' => 36], 'legalMonths' => 24];
		$used = Warranty::item($this->doc('u', '2026-03-01', 'Gebrauchtes Fahrrad', '', ['category' => 'Used']), self::TODAY, $opts);
		$this->assertSame(12, $used['legalMonths']);
		$this->assertSame('2027-03-01', $used['end']);
		$inv = Warranty::item($this->doc('i', '2026-03-01', 'Notebook Falke 14', '', ['type' => 'invoice']), self::TODAY, $opts);
		$this->assertSame('2029-03-01', $inv['end']);
		$this->assertNull(Warranty::item($this->doc('s', '2026-03-01', 'Lizenz Textprofi', '', ['category' => 'software']), self::TODAY, $opts), 'no legal and no manufacturer warranty');
		$sw = Warranty::item($this->doc('s2', '2026-03-01', 'Lizenz Textprofi', '2 years warranty', ['category' => 'software']), self::TODAY, $opts);
		$this->assertSame('manufacturer', $sw['kind']);
		$this->assertNull($sw['legalEnd']);
	}

	public function testStatusBucketsAndSkips(): void {
		$this->assertSame('expired', Warranty::status(-1));
		$this->assertSame('critical', Warranty::status(0));
		$this->assertSame('critical', Warranty::status(30));
		$this->assertSame('soon', Warranty::status(31));
		$this->assertSame('soon', Warranty::status(90));
		$this->assertSame('ok', Warranty::status(91));
		$docs = [
			$this->doc('ok', '2026-05-01', 'Staubsauger Wirbel'),
			$this->doc('soon', '2025-01-20', 'Toaster Kross', '', ['amount' => 3990]), // ends 2027-01-20 -> 52 days
			$this->doc('crit', '2024-12-10', 'Wasserkocher Blubb', '', ['amount' => 2990]), // ends 2026-12-10 -> 11 days
			$this->doc('exp', '2024-06-01', 'Föhn Taifun', '', ['amount' => 1990]),
			$this->doc('noprod', '2026-02-01', ''),
			['id' => 'contract', 'type' => 'contract', 'correspondent' => 'TeleNova', 'date' => '2026-01-01', 'product' => 'Handy', 'text' => '3 Jahre Garantie'],
			['id' => 'card', 'type' => 'warranty', 'correspondent' => 'Spumosa Elettrodomestici S.p.A.', 'date' => '2025-09-01', 'text' => 'Certificato di garanzia, garanzia 5 anni'],
		];
		$r = Warranty::analyze($docs, self::TODAY);
		$this->assertSame(['crit', 'soon', 'ok', 'card', 'exp'], array_column($r['items'], 'id'));
		$this->assertSame(['ok' => 2, 'soon' => 1, 'critical' => 1, 'expired' => 1], $r['counts']);
		$this->assertSame(49900 + 3990 + 2990, $r['covered'], 'warranty cards without amount count nothing');
		$this->assertSame('crit', $r['next']['id']);
		$this->assertSame(11, $r['next']['daysLeft']);
		$this->assertSame('Spumosa Elettrodomestici S.p.A.', $r['items'][3]['product'], 'a warranty card is named after the maker');
		$this->assertSame('2030-09-01', $r['items'][3]['end']);
		$this->assertSame(0.0, $r['items'][4]['remaining']);
		$this->assertSame([], $r['items'][4]['reminders']);
		$dates = array_column($r['reminders'], 'date');
		$sorted = $dates;
		sort($sorted);
		$this->assertSame($sorted, $dates, 'reminders sorted');
		$this->assertSame('2026-12-03', $dates[0], 'Wasserkocher 7 days before the end');
		$this->assertCount(4, Warranty::analyze($docs, self::TODAY, ['includeExpired' => false])['items']);
	}
}
