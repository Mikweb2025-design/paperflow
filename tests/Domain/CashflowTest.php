<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Cashflow;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Tests\TestCase;

class CashflowTest extends TestCase {
	private const TODAY = '2026-12-01';

	private function records(): array {
		$r = [];
		$id = 1;
		foreach (['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'] as $m) {
			$r[] = ['id' => $id++, 'type' => 'invoice', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'date' => '2026-' . $m . '-03', 'amount' => $m >= '09' ? 9200 : 8635, 'currency' => 'EUR', 'paid' => true, 'due' => null, 'dueKind' => null];
		}
		foreach (['06', '07', '08', '09', '10', '11'] as $m) {
			$r[] = ['id' => $id++, 'type' => 'payslip', 'correspondent' => 'Hansa Logistik AG', 'date' => '2026-' . $m . '-28', 'amount' => 285000, 'currency' => 'EUR', 'paid' => false];
		}
		$r[] = ['id' => 50, 'type' => 'invoice', 'correspondent' => 'Elektro Wagner', 'date' => '2026-11-25', 'amount' => 34900, 'currency' => 'EUR', 'paid' => false, 'due' => '2026-12-09', 'dueKind' => 'payment'];
		$r[] = ['id' => 51, 'type' => 'invoice', 'correspondent' => 'Praxis Dr. Roth', 'date' => '2026-10-20', 'amount' => 6400, 'currency' => 'EUR', 'paid' => false, 'due' => '2026-11-20', 'dueKind' => 'payment'];
		$r[] = ['id' => 52, 'type' => 'receipt', 'correspondent' => 'Möbelhaus Kranich', 'date' => '2026-10-11', 'amount' => 129900, 'currency' => 'EUR', 'paid' => true];
		$r[] = ['id' => 53, 'type' => 'invoice', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'date' => '2026-12-01', 'amount' => 9200, 'currency' => 'EUR', 'paid' => false, 'due' => '2026-12-15', 'dueKind' => 'payment'];
		$r[] = ['id' => 54, 'type' => 'invoice', 'correspondent' => 'Old Ltd', 'date' => '2026-01-01', 'amount' => 999, 'currency' => 'GBP', 'paid' => false, 'due' => '2026-12-05', 'dueKind' => 'payment'];
		return $r;
	}

	public function testHistoryAndFixedShare(): void {
		$recs = $this->records();
		$subs = Recurrence::analyze($recs, self::TODAY);
		$c = Cashflow::build($recs, $subs, self::TODAY);
		$this->assertSame('EUR', $c['currency']);
		$this->assertSame('2026-12', $c['totals']['month']);
		$i = array_search('2026-10', $c['history']['months'], true);
		$this->assertSame(9200 + 129900 + 6400, $c['history']['out'][$i], 'October: electricity + furniture + doctor');
		$this->assertSame(9200, $c['history']['fixed'][$i], 'only the recurring bill is fixed');
		$this->assertSame(129900 + 6400, $c['history']['variable'][$i]);
		$this->assertSame(285000, $c['history']['in'][$i]);
		$this->assertSame('Möbelhaus Kranich', $c['topSenders'][0]['name']);
		$this->assertTrue($c['totals']['avgOut'] > 0 && $c['totals']['fixedShare'] > 0 && $c['totals']['fixedShare'] <= 1);
		$this->assertSame(9200, $c['totals']['fixedMonthly']);
	}

	public function testForecast(): void {
		$recs = $this->records();
		$subs = Recurrence::analyze($recs, self::TODAY);
		$c = Cashflow::build($recs, $subs, self::TODAY, ['days' => 90]);
		$this->assertSame('2027-03-01', $c['until']);
		$kinds = array_count_values(array_column($c['events'], 'kind'));
		$this->assertSame(1, $kinds['overdue'], 'the doctor bill is overdue');
		$this->assertSame(2, $kinds['bill'], 'electrician and the December electricity bill (GBP ignored)');
		$exp = array_values(array_filter($c['events'], fn ($e) => $e['kind'] === 'expected'));
		$this->assertSame(['2027-01-01', '2027-02-01', '2027-03-01'], array_column($exp, 'date'), 'monthly after the open December bill, up to the last day');
		$this->assertSame(9200, $exp[0]['amount']);
		$inc = array_values(array_filter($c['events'], fn ($e) => $e['kind'] === 'income'));
		$this->assertSame(['2026-12-28', '2027-01-28', '2027-02-28'], array_column($inc, 'date'));
		$this->assertSame(34900 + 9200 + 6400, $c['totals']['out30'], 'open bills in 30 days + overdue');
		$this->assertSame(34900 + 9200 + 6400 + 9200 * 3, $c['totals']['out90']);
		$this->assertSame(285000 * 3, $c['totals']['in90']);
		$this->assertSame(6400, $c['totals']['overdue']);
		$this->assertSame(13, count($c['weeks']));
		$this->assertSame(34900 + 6400, $c['weeks'][1]['out'] + $c['weeks'][0]['out'] - 0, 'overdue counts in the first week, electrician in the second');
		$last = $c['weeks'][count($c['weeks']) - 1]['net'];
		$this->assertSame(285000 * 3 - (34900 + 9200 + 6400 + 9200 * 3), $last, 'running balance');
		$this->assertSame(34900, $c['biggest']['amount']);
	}

	public function testCancelledStopsProjectionAndSavings(): void {
		$recs = $this->records();
		$subs = Recurrence::analyze($recs, self::TODAY);
		$id = $subs['items'][0]['id'];
		$this->assertTrue($subs['items'][0]['priceUp']);
		$c = Cashflow::build($recs, $subs, self::TODAY);
		$this->assertSame('price_up', $c['savings'][0]['kind']);
		$this->assertSame((9200 - 8635) * 12, $c['savings'][0]['yearly']);
		$stopped = Cashflow::build($recs, $subs, self::TODAY, ['ended' => [$id => '2027-01-15']]);
		$exp = array_values(array_filter($stopped['events'], fn ($e) => $e['kind'] === 'expected'));
		$this->assertSame(['2027-01-01'], array_column($exp, 'date'), 'no bills after the end of a cancelled contract');
		$this->assertSame([], $stopped['savings'], 'already cancelled');
	}

	public function testEmpty(): void {
		$c = Cashflow::build([], ['items' => [], 'totals' => []], self::TODAY, ['days' => 30]);
		$this->assertSame([], $c['events']);
		$this->assertSame(0, $c['totals']['out30']);
		$this->assertNull($c['totals']['fixedShare']);
		$this->assertNull($c['biggest']);
		$this->assertSame(5, count($c['weeks']));
	}
}
