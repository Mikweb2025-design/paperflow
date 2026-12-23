<?php

declare(strict_types=1);

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Gaps;
use OCA\Paperflow\Tests\TestCase;

class GapsTest extends TestCase {
	private int $id = 0;

	private function doc(string $date, array $more = []): array {
		return $more + ['id' => ++$this->id, 'name' => 'd' . $this->id . '.pdf', 'correspondent' => 'Acme GmbH', 'base' => 'invoice', 'type' => 'invoice', 'date' => $date, 'amount' => 1000,
			'currency' => 'EUR', 'iban' => null, 'spaceId' => null, 'text' => ''];
	}

	private function states(array $series): array {
		$out = [];
		foreach ($series['cells'] as $c) {
			$out[$c['ym']] = $c['state'];
		}
		return $out;
	}

	public function testEmptyAndThin(): void {
		$this->assertSame([], Gaps::build([], [], '2026-12-23'));
		$this->assertSame([], Gaps::build([$this->doc('2026-01-05')], [], '2026-12-23'));
		// three monthly documents are not yet a monthly series
		$this->assertSame([], Gaps::build([$this->doc('2026-09-05'), $this->doc('2026-10-05'), $this->doc('2026-11-05')], [], '2026-12-23'));
		// no sender, no date, a type that never forms a series
		$this->assertSame([], Gaps::build(array_map(fn ($m) => $this->doc("2026-$m-05", ['base' => 'receipt']), ['01', '02', '03', '04', '05']), [], '2026-12-23'));
	}

	public function testHoleAndJitterAcrossTheYearEnd(): void {
		$docs = array_map(fn ($d) => $this->doc($d), ['2025-10-31', '2025-12-01', '2025-12-30', '2026-03-01', '2026-03-31', '2026-05-02']);
		$s = Gaps::build($docs, [], '2026-05-20');
		$this->assertCount(1, $s);
		$this->assertSame(1, $s[0]['step']);
		$this->assertSame(1, $s[0]['missing'], json_encode($this->states($s[0])));
		$this->assertSame(0, $s[0]['late']);
		$this->assertSame(1000, $s[0]['amount']);
		$hole = array_values(array_filter($s[0]['cells'], static fn ($c) => $c['state'] === 'missing'))[0];
		$this->assertSame(3, $hole['before']['id'] - $docs[0]['id'] + 1);
		$this->assertSame(4, $hole['after']['id'] - $docs[0]['id'] + 1);
	}

	public function testLateThenEnded(): void {
		$docs = array_map(fn ($m) => $this->doc("2026-$m-05"), ['01', '02', '03', '04', '05', '06']);
		$s = Gaps::build($docs, [], '2026-07-10')[0];
		$this->assertSame(0, $s['late'], 'inside the grace days');
		$s = Gaps::build($docs, [], '2026-08-20')[0];
		$this->assertSame(2, $s['late']);
		$this->assertSame('next', $s['cells'][count($s['cells']) - 1]['state']);
		$s = Gaps::build($docs, [], '2027-03-01')[0];
		$this->assertTrue($s['ended']);
		$this->assertSame(0, $s['late']);
		$this->assertSame('have', $s['cells'][count($s['cells']) - 1]['state']);
	}

	public function testMarks(): void {
		$docs = array_map(fn ($m) => $this->doc("2026-$m-05"), ['01', '02', '04', '05', '06']);
		$id = Gaps::build($docs, [], '2026-06-20')[0]['id'];
		$s = Gaps::build($docs, [$id . ':2026-03' => true], '2026-06-20')[0];
		$this->assertSame(0, $s['missing']);
		$this->assertSame('skipped', $this->states($s)['2026-03']);
		$s = Gaps::build($docs, [$id => true], '2026-06-20')[0];
		$this->assertTrue($s['muted']);
		$this->assertSame(0, $s['missing']);
	}

	public function testQuarterlyAndYearly(): void {
		$q = Gaps::build(array_map(fn ($d) => $this->doc($d), ['2025-01-10', '2025-04-12', '2025-07-09', '2026-01-11', '2026-04-10']), [], '2026-05-01')[0];
		$this->assertSame(3, $q['step']);
		$this->assertSame('missing', $this->states($q)['2025-10']);
		$y = Gaps::build(array_map(fn ($d) => $this->doc($d, ['base' => 'tax']), ['2022-02-01', '2023-02-03', '2025-02-02']), [], '2025-03-01');
		$this->assertCount(0, $y, 'two years apart once out of two: no clear rhythm');
		$y = Gaps::build(array_map(fn ($d) => $this->doc($d, ['base' => 'tax']), ['2021-02-01', '2022-02-03', '2023-02-01', '2025-02-02']), [], '2025-03-01')[0];
		$this->assertSame(12, $y['step']);
		$this->assertSame('missing', $this->states($y)['2024-02']);
	}

	public function testPurchasesAreNoSeries(): void {
		$docs = array_map(fn ($d) => $this->doc($d), ['2026-01-03', '2026-02-27', '2026-03-14', '2026-04-22', '2026-06-08', '2026-07-30']);
		$this->assertSame([], Gaps::build($docs, [], '2026-08-30'), 'the days of the month do not cluster');
		$many = [];
		foreach (['01', '02', '03', '04'] as $m) {
			$many[] = $this->doc("2026-$m-05");
			$many[] = $this->doc("2026-$m-19");
		}
		$this->assertSame([], Gaps::build($many, [], '2026-05-01'), 'two a month is not a rhythm');
	}

	public function testPayslipsUseTheirPeriod(): void {
		// printed all on the same day: only the period in the text tells the month
		$docs = array_map(fn ($m) => $this->doc('2026-07-01', ['base' => 'payslip', 'type' => 'payslip', 'text' => "Entgeltabrechnung\nAbrechnungsmonat: $m/2026"]), ['01', '02', '03', '05', '06']);
		$s = Gaps::build($docs, [], '2026-07-02')[0];
		$this->assertSame(['2026-04'], array_keys(array_filter($this->states($s), static fn ($x) => $x === 'missing')));
	}

	public function testBankNumbersAndAccounts(): void {
		$mk = fn ($m, $nr, $iban) => $this->doc("2026-$m-28", ['base' => 'bank', 'type' => 'bank', 'iban' => $iban, 'amount' => null, 'text' => "Kontoauszug Nr. $nr/2026\nZeitraum: 01.$m.2026 - 28.$m.2026"]);
		$docs = [$mk('01', 1, 'A'), $mk('02', 2, 'A'), $mk('03', 3, 'A'), $mk('05', 5, 'A'), $mk('06', 6, 'A'), $mk('01', 1, 'B'), $mk('02', 2, 'B')];
		$s = Gaps::build($docs, [], '2026-07-01');
		$this->assertCount(1, $s);
		$hole = array_values(array_filter($s[0]['cells'], static fn ($c) => $c['state'] === 'missing'))[0];
		$this->assertSame(['from' => 4, 'to' => 4, 'year' => 2026], $hole['numbers']);
		$this->assertNull(Gaps::number('Rechnung Nr. 4'));
		$this->assertSame(12, Gaps::number('Estratto conto n. 12')['nr']);
		$this->assertSame('2026-03-31', Gaps::period('bank', 'Statement period: 01.03.2026 to 31.03.2026', '2026-12-23'));
		$this->assertNull(Gaps::period('bank', 'Saldo 12', '2026-12-23'));
	}

	public function testDayClusterWrapsTheMonthEnd(): void {
		[$day, $tight] = Gaps::dayCluster(['2026-01-31', '2026-03-01', '2026-03-30']);
		$this->assertTrue($day >= 30 || $day <= 1, (string)$day);
		$this->assertTrue($tight > 0.9);
	}
}
