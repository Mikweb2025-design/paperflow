<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\ExpenseReport as E;
use OCA\Paperflow\Tests\TestCase;

class ExpenseReportTest extends TestCase {
	private function rl(string $id, string $date, string $vendor, int $amount, array $x = []): array {
		return $x + ['id' => $id, 'kind' => 'receipt', 'docId' => (int)filter_var($id, FILTER_SANITIZE_NUMBER_INT) ?: 1, 'date' => $date, 'vendor' => $vendor, 'amount' => $amount, 'currency' => 'EUR', 'category' => 'travel', 'vatBp' => 1900];
	}

	private function report(array $lines, array $x = []): array {
		return $x + ['currency' => 'EUR', 'lines' => $lines, 'rates' => []];
	}

	public function testVatRoundingHalfUpWithIntegerCents(): void {
		$this->assertSame(0, E::vatFromGross(1, 1900));      // 0.16
		$this->assertSame(1, E::vatFromGross(6, 1900));      // 0.958
		$this->assertSame(19, E::vatFromGross(119, 1900));
		$this->assertSame(4, E::vatFromGross(25, 1900));     // 3.99
		$this->assertSame(0, E::vatFromGross(3, 1900));      // 0.479
		$this->assertSame(1, E::vatFromGross(4, 1900));      // 0.639
		$this->assertSame(1, E::vatFromGross(8, 700));       // 0.523
		$this->assertSame(7, E::vatFromGross(107, 700));
		$this->assertSame(1597, E::vatFromGross(10000, 1900));  // 1596.64
		$this->assertSame(1667, E::vatFromGross(10000, 2000));  // 1666.67
		$this->assertSame(0, E::vatFromGross(5000, 0));
		$this->assertSame(5, E::vatFromGross(55, 1000));
		// exactly half a cent rounds up: 15 at 20 % = 2.5
		$this->assertSame(3, E::vatFromGross(15, 2000));
		$this->assertSame(-3, E::vatFromGross(-15, 2000));   // and symmetrically for refunds
		$this->assertSame(-1597, E::vatFromGross(-10000, 1900));
		$this->assertSame(1, E::vatFromGross(3, 5000));      // 1.0
	}

	public function testGrossIsAlwaysNetPlusVat(): void {
		foreach ([1, 7, 99, 100, 119, 1234, 99999, 123456] as $g) {
			foreach ([1900, 700, 810, 260, 2200, 400, 0] as $bp) {
				$l = E::line(['kind' => 'manual', 'date' => '2026-11-03', 'vendor' => 'x', 'amount' => $g, 'vatBp' => $bp], 'EUR', []);
				$this->assertSame($g, $l['net'] + $l['vat'], "g=$g bp=$bp");
				$this->assertTrue($l['vat'] >= 0 && $l['vat'] <= $g);
			}
		}
	}

	public function testRateParsing(): void {
		$this->assertSame(920000, E::parseRate('0,92'));
		$this->assertSame(921500, E::parseRate('0.9215'));
		$this->assertNull(E::parseRate('1.234.567,5'));
		$this->assertSame(1100000, E::parseRate(1.1));
		$this->assertSame(1000000, E::parseRate('1'));
		$this->assertNull(E::parseRate('0'));
		$this->assertNull(E::parseRate('-1'));
		$this->assertNull(E::parseRate('abc'));
		$this->assertNull(E::parseRate(''));
		$this->assertNull(E::parseRate('0,1234567'));
		$this->assertSame('0,92', E::formatRate(920000, 'de'));
		$this->assertSame('0.9215', E::formatRate(921500, 'en'));
	}

	public function testConversionWithManualRateAndSeparateRounding(): void {
		$this->assertSame(4140, E::convert(4500, 920000));
		$this->assertSame(1, E::convert(1, 500000));     // 0.5 -> half up 1
		$this->assertSame(0, E::convert(1, 400000));
		$this->assertSame(-1, E::convert(-1, 500000));   // symmetric
		$rep = $this->report([
			$this->rl('1', '2026-11-03', 'Hotel Boston', 20000, ['currency' => 'USD', 'vatBp' => 0, 'category' => 'accommodation']),
			$this->rl('2', '2026-11-04', 'Taxi', 3333, ['currency' => 'USD', 'vatBp' => 2000]),
		], ['rates' => ['USD' => ['rate' => '0,9137', 'note' => 'ECB 3.11.']]]);
		$c = E::compute($rep);
		$this->assertSame([], $c['errors']);
		$this->assertSame(E::convert(20000, 913700), $c['lines'][0]['gross']);
		$l2 = $c['lines'][1];
		$this->assertSame(E::convert(3333, 913700), $l2['gross']);
		$this->assertSame(E::convert(E::vatFromGross(3333, 2000), 913700), $l2['vat']);
		$this->assertSame($l2['gross'], $l2['net'] + $l2['vat']);
		$this->assertSame($c['totals']['gross'], $c['lines'][0]['gross'] + $l2['gross']);
		$this->assertSame('USD', $c['byCurrency'][0]['currency']);
		$this->assertSame(23333, $c['byCurrency'][0]['original']);
	}

	public function testForeignCurrencyWithoutRateIsAnErrorNotAGuess(): void {
		$c = E::compute($this->report([$this->rl('1', '2026-11-03', 'Hotel', 20000, ['currency' => 'USD'])]));
		$this->assertSame('rate:USD', $c['errors'][0]['code']);
		$this->assertSame(1, count($c['errors']), 'one problem, not a follow-up error');
		$g = E::compute($this->report([$this->rl('1', '2026-11-03', 'Hotel', 20000, ['currency' => 'GBP', 'vatCents' => 3333])]));
		$this->assertSame(['rate:GBP'], array_column($g['errors'], 'code'), 'a typed VAT amount does not fail because the rate is missing');
		$this->assertSame(0, $c['totals']['gross']);
		$this->assertContains('rate:USD', E::problems($c));
		$ok = E::compute($this->report([$this->rl('1', '2026-11-03', 'Hotel', 20000, ['currency' => 'USD'])], ['rates' => ['USD' => ['rate' => '1,1']]]));
		$this->assertSame([], $ok['errors']);
		$this->assertSame(22000, $ok['totals']['gross']);
	}

	public function testMixedVatRatesAndSummary(): void {
		$c = E::compute($this->report([
			$this->rl('1', '2026-11-03', 'Bahn', 4590, ['vatBp' => 700]),
			$this->rl('2', '2026-11-03', 'Hotel', 11900, ['vatBp' => 1900, 'category' => 'accommodation']),
			$this->rl('3', '2026-11-04', 'Restaurant', 5950, ['vatBp' => 1900, 'category' => 'meals']),
			$this->rl('4', '2026-11-04', 'Taxi Schweiz', 2000, ['vatBp' => 0]),
			// a restaurant bill with 19 % and 7 % parts: the user types the VAT amount
			$this->rl('5', '2026-11-05', 'Gasthof', 8000, ['vatBp' => null, 'vatCents' => 1100, 'category' => 'meals']),
			// no rate at all: no VAT, shown as "none"
			$this->rl('6', '2026-11-05', 'Kiosk', 500, ['vatBp' => null]),
		]));
		$by = array_column($c['byVat'], null, 'key');
		$this->assertSame(['1900', '700', '0', 'custom', 'none'], array_column($c['byVat'], 'key'));
		$this->assertSame(11900 + 5950, $by['1900']['gross']);
		$this->assertSame(1900 + 950, $by['1900']['vat']);
		$this->assertSame(E::vatFromGross(4590, 700), $by['700']['vat']);
		$this->assertSame(1100, $by['custom']['vat']);
		$this->assertSame(6900, $by['custom']['net']);
		$sumVat = 0;
		foreach ($c['byVat'] as $v) {
			$sumVat += $v['vat'];
		}
		$this->assertSame($c['totals']['vat'], $sumVat);
		$this->assertSame($c['totals']['gross'], $c['totals']['net'] + $c['totals']['vat']);
		$this->assertSame(4590 + 11900 + 5950 + 2000 + 8000 + 500, $c['totals']['gross']);
	}

	public function testPerCategoryTotalsAndShares(): void {
		$c = E::compute($this->report([
			$this->rl('1', '2026-11-03', 'Bahn', 6000, ['category' => 'travel']),
			$this->rl('2', '2026-11-03', 'Zug 2', 4000, ['category' => 'travel']),
			$this->rl('3', '2026-11-04', 'Hotel', 30000, ['category' => 'accommodation']),
			$this->rl('4', '2026-11-04', 'Restaurant', 10000, ['category' => 'bogus']),
		]));
		$cat = array_column($c['byCategory'], null, 'key');
		$this->assertSame(10000, $cat['travel']['gross']);
		$this->assertSame(2, $cat['travel']['count']);
		$this->assertSame(10000, $cat['other']['gross']);   // unknown categories become "other"
		$this->assertSame('accommodation', $c['byCategory'][0]['key']);
		$this->assertNear(0.6, $cat['accommodation']['share'], 0.0001);
		$this->assertNear(1.0, array_sum(array_column($c['byCategory'], 'share')), 0.001);
	}

	public function testMileageAndPerDiemLines(): void {
		$this->assertSame(3704, E::mileageCents(12345, 300));   // 123.45 km x 0.30 = 37.035 -> 37.04 (half up of 3703.5)
		$this->assertSame(3000, E::mileageCents(10000, 300));
		$this->assertSame(2, E::mileageCents(5, 300));          // 0.05 km = 0.015 EUR = 1.5 c -> 2
		$this->assertSame(123450, E::parseKm('1234,5'));
		$this->assertSame(12345, E::parseKm('123,45'));
		$this->assertNull(E::parseKm('0'));
		$this->assertNull(E::parseKm('abc'));
		$this->assertNull(E::parseKm('1,234'));
		$c = E::compute($this->report([
			['id' => 'm1', 'kind' => 'mileage', 'date' => '2026-11-10', 'km' => '120,5', 'rateMil' => 300, 'description' => 'Berlin - Leipzig'],
			['id' => 'p1', 'kind' => 'perdiem', 'date' => '2026-11-10', 'qty' => 2, 'unit' => 1400, 'description' => '>8 h'],
			['id' => 'p2', 'kind' => 'perdiem', 'date' => '2026-11-11', 'qty' => 1, 'unit' => 2800, 'vatBp' => 1900, 'currency' => 'USD'],
		]));
		$this->assertSame([], $c['errors']);
		$m = $c['lines'][0];
		$this->assertSame(3615, $m['amount']);               // 120.5 * 0.30 = 36.15
		$this->assertSame(0, $m['vat']);
		$this->assertSame('mileage', $m['category']);
		$this->assertSame(120.5, $m['km']);
		$this->assertSame(2800, $c['lines'][1]['amount']);
		$this->assertSame('EUR', $c['lines'][2]['currency']);  // per diem is always in the report currency
		$this->assertSame(0, $c['lines'][2]['vat']);           // and never has VAT
		$this->assertSame(3615 + 2800 + 2800, $c['totals']['gross']);
		$this->assertSame(0, $c['totals']['receipts']);
		$bad = E::compute($this->report([['id' => 'm', 'kind' => 'mileage', 'date' => '2026-11-10', 'km' => '0', 'rateMil' => 0]]));
		$this->assertSame(['km', 'rate'], array_column($bad['errors'], 'code'));
	}

	public function testPaymentMethodSplitsReimbursable(): void {
		$c = E::compute($this->report([
			$this->rl('1', '2026-11-03', 'A', 10000, ['payment' => 'private']),
			$this->rl('2', '2026-11-03', 'B', 4000, ['payment' => 'company']),
		]));
		$this->assertSame(14000, $c['totals']['gross']);
		$this->assertSame(10000, $c['totals']['reimbursable']);
		$this->assertSame(4000, $c['totals']['company']);
	}

	public function testEmptyReport(): void {
		$c = E::compute(['currency' => 'EUR', 'lines' => []]);
		$this->assertSame(0, $c['totals']['count']);
		$this->assertSame(0, $c['totals']['gross']);
		$this->assertSame([], $c['byCategory']);
		$this->assertSame(['empty'], E::problems($c));
		$csv = E::csv($c, ['lang' => 'de']);
		$this->assertTrue(str_starts_with($csv, "\xEF\xBB\xBF"));
		$this->assertStringContainsString('Gesamt', $csv);
		$c2 = E::compute(['lines' => 'garbage']);
		$this->assertSame(0, $c2['totals']['count']);
	}

	public function testInvalidLinesAreReportedNotCounted(): void {
		$c = E::compute($this->report([
			$this->rl('1', '2026-13-45', 'Bad date', 1000),
			$this->rl('2', '2026-11-03', 'Zero', 0),
			$this->rl('3', '2026-11-03', 'Huge', 99999999999),
			$this->rl('4', '2026-11-03', 'OK', 1000),
			['id' => '5', 'kind' => 'manual', 'date' => '2026-11-03', 'vendor' => 'VAT too big', 'amount' => 1000, 'vatCents' => 5000],
		]));
		$codes = array_map(fn ($e) => $e['no'] . ':' . $e['code'], $c['errors']);
		$this->assertSame(['1:date', '2:amount', '3:amount', '5:vat'], $codes);
		$this->assertSame(1, $c['totals']['count']);
		$this->assertSame(1000, $c['totals']['gross']);
	}

	public function testRefundsHaveNegativeAmounts(): void {
		$c = E::compute($this->report([$this->rl('1', '2026-11-03', 'Hotel', 11900, ['vatBp' => 1900]), $this->rl('2', '2026-11-04', 'Hotel refund', -11900, ['vatBp' => 1900])]));
		$this->assertSame([], $c['errors']);
		$this->assertSame(0, $c['totals']['gross']);
		$this->assertSame(0, $c['totals']['vat']);
	}

	public function testDuplicateLinesWarn(): void {
		$c = E::compute($this->report([
			$this->rl('1', '2026-11-03', 'Café Müller', 1250),
			$this->rl('2', '2026-11-03', 'cafe muller', 1250),
			$this->rl('3', '2026-11-03', 'Café Müller', 1260),
		]));
		$this->assertSame([['code' => 'duplicate', 'lines' => ['1', '2']]], $c['warnings']);
	}

	public function testNumbering(): void {
		$this->assertSame('ER-2026-001', E::number(2026, 1));
		$this->assertSame('ER-2026-042', E::number(2026, 42));
		$this->assertSame(7, E::sequence('ER-2026-007', 2026));
		$this->assertSame(0, E::sequence('ER-2025-007', 2026));
		$this->assertSame(1, E::nextSequence([], 2026));
		$this->assertSame(4, E::nextSequence(['ER-2026-001', 'ER-2026-003', 'ER-2025-009', 'junk'], 2026));
		// a number handed out and deleted is never reused
		$this->assertSame(6, E::nextSequence(['ER-2026-001'], 2026, 5));
		$c = E::compute($this->report([$this->rl('a', '2026-11-03', 'A', 100), $this->rl('b', '2026-11-03', 'B', 200), $this->rl('c', '2026-11-03', 'C', 300)]));
		$this->assertSame([1, 2, 3], array_column($c['lines'], 'no'));
		$rev = E::compute($this->report([$this->rl('c', '2026-11-03', 'C', 300), $this->rl('a', '2026-11-03', 'A', 100)]));
		$this->assertSame(['c', 'a'], array_column($rev['lines'], 'id'));   // order = the user's order
		$this->assertSame([1, 2], array_column($rev['lines'], 'no'));
	}

	public function testPeriodsAndTitle(): void {
		$this->assertSame(['from' => '2026-11-01', 'to' => '2026-11-30'], E::range('month', '2026-11'));
		$this->assertSame(['from' => '2028-02-01', 'to' => '2028-02-29'], E::range('month', '2028-02'));
		$this->assertSame(['from' => '2026-10-01', 'to' => '2026-12-31'], E::range('quarter', '2026-Q4'));
		$this->assertSame(['from' => '2026-01-01', 'to' => '2026-12-31'], E::range('year', '2026'));
		$this->assertNull(E::range('month', '2026-13'));
		$this->assertSame('Expense report – Daniele Michelin – November 2026', E::title('en', 'Daniele Michelin', '2026-11-01', '2026-11-30'));
		$this->assertSame('Spesenabrechnung – Daniele Michelin – November 2026', E::title('de', 'Daniele Michelin', '2026-11-01', '2026-11-30'));
		$this->assertSame('Nota spese – Daniele Michelin – dicembre 2026', E::title('it', 'Daniele Michelin', '2026-12-01', '2026-12-31'));
		$this->assertSame('Spesenabrechnung – Q4 2026', E::title('de', '', '2026-10-01', '2026-12-31'));
		$this->assertSame('Nota spese – 03.11.2026 – 15.11.2026', E::title('it', '', '2026-11-03', '2026-11-15'));
		$this->assertSame('Expense report – 2026-11-03 – 2026-11-15', E::title('en', '', '2026-11-03', '2026-11-15'));
	}

	public function testStatusFlow(): void {
		$this->assertTrue(E::canMove('draft', 'submitted'));
		$this->assertTrue(E::canMove('submitted', 'reimbursed'));
		$this->assertTrue(E::canMove('submitted', 'draft'));
		$this->assertTrue(E::canMove('reimbursed', 'submitted'));
		$this->assertFalse(E::canMove('reimbursed', 'draft'));
		$this->assertFalse(E::canMove('draft', 'draft'));
		$this->assertFalse(E::canMove('draft', 'nonsense'));
	}

	// ---- selecting receipts -------------------------------------------------------------------------------------------

	private function docs(): array {
		$d = fn (int $id, string $type, string $corr, string $date, ?int $amount, array $x = []) => $x + ['id' => $id, 'type' => $type, 'correspondent' => $corr, 'date' => $date, 'amount' => $amount, 'currency' => 'EUR', 'tags' => [], 'text' => '', 'name' => 'f' . $id . '.pdf', 'status' => 'filed'];
		return [
			$d(1, 'receipt', 'Deutsche Bahn', '2026-11-03', 4590, ['text' => 'Fahrkarte ICE Berlin-Leipzig. Summe 45,90 EUR. MwSt 7% 3,00']),
			$d(2, 'invoice', 'Hotel Adlon', '2026-11-04', 21400, ['text' => 'Übernachtung. Brutto 214,00. 19 % MwSt 34,17']),
			$d(3, 'receipt', 'Edeka', '2026-11-05', 1234),
			$d(4, 'invoice', 'Telekom', '2026-10-15', 3999),                 // outside the period
			$d(5, 'receipt', 'No amount', '2026-11-06', null),               // no amount
			$d(6, 'receipt', 'Zero', '2026-11-06', 0),
			$d(7, 'contract', 'Vermieter', '2026-11-01', 90000),             // wrong type
			$d(8, 'letter', 'Reisebüro', '2026-11-08', 15000, ['tags' => ['Spesen']]),   // expense tag overrides the type
			$d(9, 'other', 'Lufthansa', '2026-11-09', 18000, ['name' => 'Boarding Pass FRA-BER.pdf', 'text' => 'Boarding pass Lufthansa LH123']),
			$d(10, 'receipt', 'Shell Tankstelle', '2026-11-12', 6420, ['tags' => ['Projekt Alpha']]),
			$d(11, 'receipt', 'Undated', '', 1000),
			$d(12, 'receipt', 'Copy of DB', '2026-11-03', 4590, ['dupOf' => 1]),
		];
	}

	public function testCandidatesRules(): void {
		$r = E::candidates($this->docs(), [], ['from' => '2026-11-01', 'to' => '2026-11-30']);
		$ids = array_column($r['items'], 'docId');
		$this->assertSame([1, 2, 3, 8, 9, 10], $ids);
		$this->assertSame(['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-08', '2026-11-09', '2026-11-12'], array_column($r['items'], 'date'));
		$this->assertSame(0, $r['claimed']);
	}

	public function testCandidatesFilters(): void {
		$all = ['from' => '2026-11-01', 'to' => '2026-11-30'];
		$this->assertSame([10], array_column(E::candidates($this->docs(), [], $all + ['tag' => 'projekt alpha'])['items'], 'docId'));
		$this->assertSame([2], array_column(E::candidates($this->docs(), [], $all + ['correspondent' => 'adlon'])['items'], 'docId'));
		$this->assertSame([1], array_column(E::candidates($this->docs(), [], $all + ['correspondent' => 'DEUTSCHE'])['items'], 'docId'));
		$this->assertSame([3], array_column(E::candidates($this->docs(), [], $all + ['q' => 'edeka'])['items'], 'docId'));
		$this->assertSame([4], array_column(E::candidates($this->docs(), [], ['from' => '2026-10-01', 'to' => '2026-10-31'])['items'], 'docId'));
		$this->assertSame([], E::candidates($this->docs(), [], ['from' => '2027-01-01', 'to' => '2027-01-31'])['items']);
	}

	public function testDoubleClaimPrevention(): void {
		$claimed = [1 => ['id' => 5, 'number' => 'ER-2026-005', 'status' => 'submitted'], 3 => ['id' => 6, 'number' => 'ER-2026-006', 'status' => 'draft']];
		$r = E::candidates($this->docs(), $claimed, ['from' => '2026-11-01', 'to' => '2026-11-30']);
		$this->assertSame([2, 8, 9, 10], array_column($r['items'], 'docId'));
		$this->assertSame(2, $r['claimed']);
		// editing report 5: its own receipt stays available (marked as already in this report), the other report's does not
		$own = E::candidates($this->docs(), $claimed, ['from' => '2026-11-01', 'to' => '2026-11-30', 'reportId' => 5]);
		$this->assertSame([1, 2, 8, 9, 10], array_column($own['items'], 'docId'));
		$this->assertTrue($own['items'][0]['inThis']);
		$this->assertFalse($own['items'][1]['inThis']);
	}

	public function testCategoryGuessAndVatDetection(): void {
		$cat = fn (string $corr, string $text = '') => E::guessCategory(['correspondent' => $corr, 'text' => $text]);
		$this->assertSame('travel', $cat('Deutsche Bahn', 'Fahrkarte'));
		$this->assertSame('accommodation', $cat('Hotel Adlon', 'Übernachtung'));
		$this->assertSame('fuel', $cat('Shell Tankstelle', 'Super E10'));
		$this->assertSame('meals', $cat('Trattoria Da Mario', 'Coperto'));
		$this->assertSame('parking', $cat('APCOA Parking', ''));
		$this->assertSame('telecom', $cat('Telekom', 'Mobilfunk'));
		$this->assertSame('other', $cat('Hans Meier', 'Dienstleistung'));
		$this->assertSame('other', $cat('Stadtwerke Nordhafen GmbH', 'Bitte überweisen Sie den Betrag. Hafenstraße 12'));   // "über" is not "Uber"
		$v = E::detectVat('Fahrkarte. Summe 45,90 EUR. MwSt 7% 3,00', 4590, null, 'DE');
		$this->assertSame(['bp' => 700, 'cents' => 300, 'source' => 'text'], $v);
		$v = E::detectVat("Brutto 214,00\n19 % MwSt 34,17", 21400, null, 'DE');
		$this->assertSame(['bp' => 1900, 'cents' => 3417, 'source' => 'text'], $v);
		// the rate only (the amount on the line does not agree): rate known, amount computed later
		$v = E::detectVat('inkl. 19% MwSt', 5000, null, 'DE');
		$this->assertSame(['bp' => 1900, 'cents' => null, 'source' => 'text'], $v);
		$this->assertNull(E::detectVat('Total 12,00', 1200, null, 'DE'));
		$this->assertNull(E::detectVat('Rabatt 15 % auf alles', 1200, null, 'DE'));   // a percent that is not a VAT rate
		$this->assertSame(['bp' => 700, 'cents' => 588, 'source' => 'text'], E::detectVat('Gesamtbetrag 89,90 EUR enthaelt MwSt 7 % 5,88 EUR', 8990, null, 'EN'));   // a German receipt of a user in the UK setting
		$this->assertSame(['bp' => 2200, 'cents' => 396, 'source' => 'text'], E::detectVat('IVA 22% 3,96 Totale 21,96', 2196, null, 'IT'));
		$this->assertSame(['bp' => 810, 'cents' => 123, 'source' => 'text'], E::detectVat('MWST 8.1% 1.23 Total CHF 16.40', 1640, null, 'CH'));
		// an e-invoice breakdown wins over everything
		$this->assertSame(['bp' => 1900, 'cents' => 1900, 'source' => 'document'], E::detectVat('', 11900, [['rate' => 19.0, 'base' => 10000, 'amount' => 1900]]));
		$this->assertSame(['bp' => null, 'cents' => 2500, 'source' => 'document'], E::detectVat('', 20000, [['rate' => 19.0, 'base' => 10000, 'amount' => 1900], ['rate' => 7.0, 'base' => 8571, 'amount' => 600]]) + ['cents' => 2500]);
	}

	public function testCandidatesCarryDetectedVat(): void {
		$r = E::candidates($this->docs(), [], ['from' => '2026-11-01', 'to' => '2026-11-30']);
		$by = array_column($r['items'], null, 'docId');
		$this->assertSame(700, $by[1]['vat']['bp']);
		$this->assertSame('travel', $by[1]['category']);
		$this->assertSame('accommodation', $by[2]['category']);
		$this->assertSame('fuel', $by[10]['category']);
		$this->assertNull($by[3]['vat']);
	}

	public function testPresetsPerCountry(): void {
		$this->assertSame([1900, 700, 0], E::presets('DE'));
		$this->assertSame([2000, 1000, 0], E::presets('AT'));
		$this->assertSame([810, 260, 380, 0], E::presets('CH'));
		$this->assertSame([2200, 1000, 500, 400, 0], E::presets('IT'));
		$this->assertSame('19 %', E::formatBp(1900, 'de'));
		$this->assertSame('8,1 %', E::formatBp(810, 'it'));
		$this->assertSame('2.6%', E::formatBp(260, 'en'));
	}

	// ---- outputs ------------------------------------------------------------------------------------------------------

	public function testCsvGermanAndEnglish(): void {
		$rep = $this->report([$this->rl('1', '2026-11-03', 'Deutsche Bahn', 123456, ['vatBp' => 700, 'note' => 'ICE; "first" class'])]);
		$c = E::compute($rep);
		$de = E::csv($c, ['lang' => 'de', 'files' => ['1' => '01_2026-11-03_Deutsche_Bahn_1234.56EUR.pdf']]);
		$this->assertTrue(str_starts_with($de, "\xEF\xBB\xBF"));
		$this->assertStringContainsString("\r\n", $de);
		$this->assertStringContainsString(';1234,56;', $de);
		$this->assertStringContainsString('"ICE; ""first"" class"', $de);
		$this->assertStringContainsString('01_2026-11-03_Deutsche_Bahn_1234.56EUR.pdf', $de);
		$en = E::csv($c, ['lang' => 'en']);
		$this->assertStringContainsString(',1234.56,', $en);
		$this->assertStringContainsString(',EUR,1234.56,,1153.79,7.00,80.77,1234.56,', $en);
		// every data row has as many cells as the header
		$rows = [str_getcsv(explode("\r\n", substr($de, 3))[0], ';', '"', ''), str_getcsv(explode("\r\n", substr($de, 3))[1], ';', '"', '')];
		$this->assertSame(count($rows[0]), count($rows[1]));
	}

	public function testCsvInjectionIsDefused(): void {
		$evil = ['=HYPERLINK("http://evil","x")', '+cmd|calc', '-2+3', '@SUM(A1)', "\tcmd", '  =1+1', "\r=1"];
		$lines = [];
		foreach ($evil as $i => $e) {
			$lines[] = $this->rl((string)($i + 1), '2026-11-03', $e, 1000, ['description' => $e, 'billable' => $e, 'note' => $e]);
		}
		$c = E::compute($this->report($lines));
		$csv = E::csv($c, ['lang' => 'de', 'files' => ['1' => '=evil.pdf']]);
		// parse every record properly (cells may contain line breaks) and check the first character of each text cell
		$fh = fopen('php://memory', 'w+');
		fwrite($fh, substr($csv, 3));
		rewind($fh);
		$bad = 0;
		$n = 0;
		while (($row = fgetcsv($fh, null, ';', '"', '')) !== false) {
			foreach ($row as $cell) {
				$n++;
				$t = ltrim((string)$cell, " \t\r\n");
				if ($t !== '' && strpbrk($t[0], '=+@') !== false) {
					$bad++;
				}
				if ($t !== '' && $t[0] === '-' && !preg_match('/^-\d+(,\d+)?$/', $t)) {
					$bad++;
				}
			}
		}
		fclose($fh);
		$this->assertTrue($n > 30);
		$this->assertSame(0, $bad, 'cells that start like a formula');
		$this->assertSame("'=HYPERLINK(\"http://evil\",\"x\")", E::safeText('=HYPERLINK("http://evil","x")'));
		$this->assertSame("'+1", E::safeText('+1'));
		$this->assertSame("'-1+1", E::safeText('-1+1'));
		$this->assertSame("'@x", E::safeText('@x'));
		$this->assertSame('Müller', E::safeText('Müller'));
		$this->assertSame('', E::safeText(''));
		// negative numbers stay numbers
		$neg = E::csv(E::compute($this->report([$this->rl('1', '2026-11-03', 'Refund', -1250)])), ['lang' => 'de']);
		$this->assertStringContainsString(';-12,50;', $neg);
	}

	public function testReceiptFileNames(): void {
		$c = E::compute($this->report([$this->rl('1', '2026-11-03', 'Café Müller & Söhne GmbH – Filiale Süd Nummer Zwei Und Drei', 4590, ['currency' => 'EUR'])]));
		$n = E::fileName($c['lines'][0], 'PDF');
		$this->assertTrue(preg_match('/^01_2026-11-03_[A-Za-z0-9_.-]+_45\.90EUR\.pdf$/', $n) === 1, $n);
		$this->assertTrue(strlen($n) < 80);
		$this->assertSame('007_2026-11-03_X_1.00EUR.jpg', E::fileName(['no' => 7, 'date' => '2026-11-03', 'vendor' => 'X', 'amount' => 100, 'currency' => 'EUR'], 'jpg', 3));
		$this->assertSame('02_undated_receipt_-1.00EUR.pdf', E::fileName(['no' => 2, 'date' => '', 'vendor' => '', 'amount' => -100, 'currency' => 'EUR'], 'pdf'));
		$this->assertSame('04_2026-11-05_Taxi_Berlin_23.40EUR.pdf', E::fileName(['no' => 4, 'date' => '2026-11-05', 'vendor' => 'Taxi_Berlin.pdf', 'amount' => 2340, 'currency' => 'EUR'], 'pdf'));
		$this->assertSame('09_2026-11-24_Gasthaus_zum_Lowen_Sohne_Weins_96.00EUR.pdf', E::fileName(['no' => 9, 'date' => '2026-11-24', 'vendor' => 'Gasthaus zum Löwen & Söhne - Weinstube Ünterberg', 'amount' => 9600, 'currency' => 'EUR'], 'pdf'));
		$this->assertSame(2, E::width(5));
		$this->assertSame(3, E::width(120));
		$this->assertSame('01_2026-11-03_a_b_c_1.00EUR.pdf', E::fileName(['no' => 1, 'date' => '2026-11-03', 'vendor' => 'a/b\\c', 'amount' => 100, 'currency' => 'EUR'], 'pdf'));
	}

	public function testReimbursementMatchingUsesPaymentMatcher(): void {
		$c = E::compute($this->report([$this->rl('1', '2026-11-03', 'Hotel', 21400), $this->rl('2', '2026-11-04', 'Taxi', 2250, ['payment' => 'company'])]));
		$reports = [
			['id' => 7, 'number' => 'ER-2026-007', 'status' => 'submitted', 'currency' => 'EUR', 'employer' => 'Acme GmbH', 'totals' => $c['totals'], 'period' => ['to' => '2026-11-30']],
			['id' => 8, 'number' => 'ER-2026-008', 'status' => 'draft', 'currency' => 'EUR', 'totals' => $c['totals'], 'period' => ['to' => '2026-11-30']],
			['id' => 9, 'number' => 'ER-2026-009', 'status' => 'reimbursed', 'currency' => 'EUR', 'totals' => $c['totals'], 'period' => ['to' => '2026-11-30']],
		];
		$rec = E::receivables($reports);
		$this->assertCount(1, $rec);
		$this->assertSame(21400, $rec[0]['amount']);
		$this->assertSame('receivable', $rec[0]['direction']);
		$m = \OCA\Paperflow\Domain\PaymentMatcher::match([
			['date' => '2026-12-03', 'amount' => 21400, 'currency' => 'EUR', 'counterparty' => 'Acme GmbH', 'reference' => 'Spesen ER-2026-007'],
			['date' => '2026-12-03', 'amount' => -21400, 'currency' => 'EUR', 'counterparty' => 'Vermieter', 'reference' => 'Miete'],
		], $rec);
		$this->assertCount(1, $m['matches']);
		$this->assertSame(7, $m['matches'][0]['invoiceId']);
		$this->assertSame('high', $m['matches'][0]['confidence']);
	}

	public function testLineWithoutCurrencyUsesTheReportCurrency(): void {
		$l = E::line(['kind' => 'manual', 'date' => '2026-11-03', 'amount' => 500, 'currency' => '', 'vatBp' => 1900], 'CHF', []);
		$this->assertTrue($l['ok']);
		$this->assertSame('CHF', $l['currency']);
	}

	public function testStrangeInputDoesNotBreak(): void {
		$c = E::compute(['currency' => 'xx', 'lines' => [null, 'x', ['amount' => 'abc'], ['kind' => 'bogus', 'amount' => '5', 'date' => '2026-01-01', 'vatBp' => '1900'], ['amount' => 100, 'date' => '2026-01-01', 'vendor' => str_repeat('ä', 500)]]]);
		$this->assertSame('EUR', $c['currency']);
		$this->assertSame(2, $c['totals']['count']);
		$this->assertTrue(mb_strlen($c['lines'][1]['vendor']) <= 190);
	}
}
