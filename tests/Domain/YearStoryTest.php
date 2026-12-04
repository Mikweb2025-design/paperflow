<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\YearStory;
use OCA\Paperflow\Tests\TestCase;

class YearStoryTest extends TestCase {
	private int $n = 0;

	private function d(array $o): array {
		return $o + ['id' => ++$this->n, 'type' => 'invoice', 'correspondent' => 'Muster GmbH', 'date' => '2026-03-01', 'amount' => 1000, 'currency' => 'EUR', 'paid' => true, 'pages' => 2, 'due' => null, 'dueKind' => null];
	}

	private function archive(): array {
		$docs = [];
		foreach (range(1, 12) as $m) {
			$docs[] = $this->d(['correspondent' => 'Stadtwerke Nordhafen GmbH', 'date' => sprintf('2026-%02d-03', $m), 'amount' => 8500, 'due' => sprintf('2026-%02d-17', $m), 'dueKind' => 'payment',
				'paidAt' => $m === 5 ? '2026-05-25' : sprintf('2026-%02d-10', $m), 'category' => 'Energie']);
		}
		$docs[] = $this->d(['correspondent' => 'Möbelhaus Kranich', 'type' => 'receipt', 'date' => '2026-10-11', 'amount' => 129900, 'pages' => 1]);
		$docs[] = $this->d(['correspondent' => 'Hansa Logistik AG', 'type' => 'payslip', 'date' => '2026-11-28', 'amount' => 285000, 'pages' => 1]);
		$docs[] = $this->d(['correspondent' => 'Hansa Logistik AG', 'type' => 'payslip', 'date' => '2026-10-28', 'amount' => 285000, 'pages' => 1]);
		$docs[] = $this->d(['correspondent' => 'Praxis Dr. Roth', 'type' => 'medical', 'date' => '2026-10-20', 'amount' => 6400, 'pages' => 3]);
		$docs[] = $this->d(['correspondent' => 'Alt AG', 'date' => '2025-10-20', 'amount' => 99999]);
		return $docs;
	}

	private function kinds(array $s): array {
		return array_map(fn ($x) => $x['kind'], $s['slides']);
	}

	private function slide(array $s, string $kind): ?array {
		foreach ($s['slides'] as $x) {
			if ($x['kind'] === $kind) {
				return $x;
			}
		}
		return null;
	}

	public function testFullStory(): void {
		$docs = $this->archive();
		$subs = Recurrence::analyze($docs, '2026-12-04');
		$s = YearStory::build($docs, $subs, ['savings' => ['foundCents' => 36000, 'savedCents' => 12000]], 2026, 'en');
		$this->assertSame(['intro', 'volume', 'hoursSaved', 'money', 'biggest', 'topSender', 'busiestMonth', 'onTime', 'savings', 'subscriptions', 'funFact', 'outro'], $this->kinds($s));
		$t = $s['totals'];
		$this->assertSame(16, $t['documents'], 'only 2026');
		$this->assertSame(12 * 2 + 1 + 2 + 3, $t['pages']);
		$v = $this->slide($s, 'volume');
		$this->assertSame(16, $v['params']['documents']);
		$this->assertSame(365, $v['params']['daysInYear']);
		// hours: 16 docs * 1.5 + 16 * 0.25 * 4 + 12 deadlines * 2 = 24 + 16 + 24 = 64 minutes
		$this->assertSame(64, $t['minutesSaved']);
		$this->assertSame(round(64 / 60, 1), $t['hoursSaved']);
		$this->assertSame(2.5, $s['slides'][2]['params']['minutesPerDocument']);
		// money: bills + receipt + medical; payslips are received
		$m = $this->slide($s, 'money');
		$this->assertSame(12 * 8500 + 129900 + 6400, $m['params']['spentCents']);
		$this->assertSame(570000, $m['params']['receivedCents']);
		$this->assertSame('receipt', $m['params']['categories'][0]['key']);
		$this->assertSame('Energie', $m['params']['categories'][1]['key']);
		$this->assertSame(102000, $m['params']['categories'][1]['value']);
		$this->assertSame('bars', $m['chart']['type']);
		$this->assertSame('2,383.00', $m['params']['spentLabel']);
		$b = $this->slide($s, 'biggest');
		$this->assertSame(129900, $b['params']['amountCents']);
		$this->assertSame('Möbelhaus Kranich', $b['params']['name']);
		$ts = $this->slide($s, 'topSender');
		$this->assertSame('Stadtwerke Nordhafen GmbH', $ts['params']['name']);
		$this->assertSame(12, $ts['params']['count']);
		$bm = $this->slide($s, 'busiestMonth');
		$this->assertSame(10, $bm['params']['month'], 'October has the receipt, payslip, medical and bill');
		$this->assertSame('October', $bm['params']['monthName']);
		$this->assertSame(12, count($bm['chart']['values']));
		$this->assertSame(16, array_sum($bm['chart']['values']));
		// on time: 11 on time, one late (May)
		$o = $this->slide($s, 'onTime');
		$this->assertSame(11, $o['params']['onTime']);
		$this->assertSame(1, $o['params']['late']);
		$this->assertSame(92, $o['params']['rate']);
		$this->assertSame(36000, $this->slide($s, 'savings')['params']['foundCents']);
		$f = $this->slide($s, 'funFact');
		$this->assertSame('paper', $f['params']['variant']);
		$this->assertTrue($f['params']['playful']);
		$this->assertSame(round(30 * 0.1 / 10, 1), $t['stackCm']);
		$this->assertSame(round(30 * 5 / 1000, 2), $t['paperKg']);
		$this->assertSame('2026', (string)$s['slides'][0]['params']['year']);
	}

	public function testGermanFormatting(): void {
		$s = YearStory::build($this->archive(), [], [], 2026, 'de');
		$m = $this->slide($s, 'money');
		$this->assertSame('1.399,00', \OCA\Paperflow\Domain\Amounts::format(139900, 'de'));
		$this->assertSame(\OCA\Paperflow\Domain\Amounts::format(12 * 8500 + 129900 + 6400, 'de'), $m['params']['spentLabel']);
		$this->assertSame('Oktober', $this->slide($s, 'busiestMonth')['params']['monthName']);
		$it = YearStory::build($this->archive(), [], [], 2026, 'it');
		$this->assertSame('ottobre', $this->slide($it, 'busiestMonth')['params']['monthName']);
		$xx = YearStory::build($this->archive(), [], [], 2026, 'fr');
		$this->assertSame('en', $xx['lang']);
	}

	public function testLeapYear(): void {
		$docs = [];
		foreach (['2028-02-28', '2028-02-29', '2028-02-29', '2028-03-01', '2028-12-31'] as $i => $d) {
			$docs[] = $this->d(['date' => $d, 'amount' => 1000 + $i, 'correspondent' => 'Ein Absender ' . ($i % 2)]);
		}
		$s = YearStory::build($docs, [], [], 2028, 'en');
		$this->assertSame(366, $s['totals']['daysInYear']);
		$this->assertSame(366, $this->slide($s, 'volume')['params']['daysInYear']);
		$this->assertSame(round(5 / 366, 2), $s['totals']['perDay']);
		$bm = $this->slide($s, 'busiestMonth');
		$this->assertSame(2, $bm['params']['month'], 'Feb 29 counts in February');
		$this->assertSame(3, $bm['params']['count']);
		$this->assertSame(365, YearStory::build($docs, [], [], 2026, 'en')['totals']['daysInYear']);
		$this->assertSame(366, YearStory::daysInYear(2000));
		$this->assertSame(365, YearStory::daysInYear(2100));
	}

	public function testEmptyYearAndLowData(): void {
		$e = YearStory::build($this->archive(), [], [], 1999, 'en');
		$this->assertSame(['intro', 'empty', 'outro'], $this->kinds($e));
		$this->assertSame(0, $e['totals']['documents']);
		$this->assertSame(0.0, $e['totals']['hoursSaved']);
		$this->assertTrue($e['totals']['lowData']);
		$this->assertSame(['intro', 'empty', 'outro'], $this->kinds(YearStory::build([], [], [], 2026, 'de')));
		// one single document: only what can honestly be said
		$one = YearStory::build([$this->d(['amount' => 5000])], [], [], 2026, 'en');
		$this->assertSame(['intro', 'volume', 'hoursSaved', 'money', 'funFact', 'outro'], $this->kinds($one));
		$this->assertTrue($one['totals']['lowData']);
		$this->assertNull($one['totals']['onTimeRate']);
		// documents without amounts: no money slide, no crash
		$na = YearStory::build([$this->d(['amount' => null, 'type' => 'letter']), $this->d(['amount' => null, 'type' => 'letter'])], [], [], 2026, 'en');
		$this->assertNull($this->slide($na, 'money'));
		$this->assertSame(2, $na['totals']['documents']);
	}

	public function testOnTimeCountsUnpaidPastDueAndSkipsFuture(): void {
		$docs = [
			$this->d(['date' => '2026-03-01', 'due' => '2026-03-15', 'dueKind' => 'payment', 'paid' => true, 'paidAt' => '2026-03-15']),
			$this->d(['date' => '2026-04-01', 'due' => '2026-04-15', 'dueKind' => 'payment', 'paid' => false]),
			$this->d(['date' => '2026-11-20', 'due' => '2026-12-20', 'dueKind' => 'payment', 'paid' => false]),
		];
		$s = YearStory::build($docs, [], ['today' => '2026-12-04'], 2026, 'en');
		$this->assertSame(1, $s['totals']['onTime']);
		$this->assertSame(1, $s['totals']['late']);
		$this->assertSame(0.5, $s['totals']['onTimeRate']);
	}

	public function testSubscriptionsAndFunFactVariants(): void {
		$subs = ['items' => [
			['first' => '2026-02-05', 'count' => 10, 'status' => 'active', 'yearly' => 15588, 'currency' => 'EUR', 'last' => '2026-11-05'],
			['first' => '2024-02-05', 'count' => 20, 'status' => 'ended', 'yearly' => 9900, 'currency' => 'EUR', 'last' => '2026-06-05'],
			['first' => '2023-02-05', 'count' => 30, 'status' => 'active', 'yearly' => 9900, 'currency' => 'EUR', 'last' => '2026-11-05'],
		]];
		$docs = [];
		for ($i = 0; $i < 300; $i++) {
			$docs[] = $this->d(['date' => '2026-05-05', 'pages' => 2, 'correspondent' => 'S' . ($i % 7)]);
		}
		$s = YearStory::build($docs, $subs, [], 2026, 'en');
		$sub = $this->slide($s, 'subscriptions');
		$this->assertSame(1, $sub['params']['started']);
		$this->assertSame(1, $sub['params']['ended']);
		$this->assertSame(0, $sub['params']['net']);
		$this->assertSame(15588, $sub['params']['startedYearlyCents']);
		$f = $this->slide($s, 'funFact');
		$this->assertSame('stack', $f['params']['variant'], '600 pages');
		$this->assertSame(6.0, $f['params']['stackCm']);
		$this->assertSame(3.0, $f['params']['paperKg']);
		$big = [];
		for ($i = 0; $i < 2100; $i++) {
			$big[] = $this->d(['date' => '2026-05-05', 'pages' => 2]);
		}
		$g = $this->slide(YearStory::build($big, [], [], 2026, 'en'), 'funFact');
		$this->assertSame('trees', $g['params']['variant']);
		$this->assertSame(round(4200 / 8333, 3), $g['params']['trees']);
		// formula parameters are overridable
		$h = YearStory::build($docs, [], ['opts' => ['minutesFiling' => 1.0, 'findRate' => 0.0, 'minutesDeadline' => 0.0]], 2026, 'en');
		$this->assertSame(300, $h['totals']['minutesSaved']);
		$this->assertSame(5.0, $h['totals']['hoursSaved']);
		// deterministic
		$this->assertSame(json_encode($s), json_encode(YearStory::build($docs, $subs, [], 2026, 'en')));
	}

	public function testShareableIsAnonymised(): void {
		$docs = $this->archive();
		$subs = Recurrence::analyze($docs, '2026-12-04');
		$s = YearStory::build($docs, $subs, ['savings' => ['foundCents' => 36000, 'savedCents' => 12000], 'name' => 'Erika Mustermann'], 2026, 'de');
		$sh = YearStory::shareable($s, []);
		$json = json_encode($sh, JSON_UNESCAPED_UNICODE);
		foreach (['Stadtwerke', 'Kranich', 'Hansa', 'Praxis', 'Roth', 'Erika', 'Mustermann', 'DE89', 'spentCents', 'receivedCents', 'biggest', 'savings', '129900', '36000', '8500', '570000'] as $leak) {
			$this->assertStringNotContainsString($leak, $json, $leak);
		}
		$this->assertSame(16, $sh['documents']);
		$this->assertSame(2026, $sh['year']);
		$this->assertSame(10, $sh['busiestMonth']);
		$this->assertSame(0.92, $sh['onTimeRate']);
		$this->assertSame(75, $sh['topSenderShare']);
		$this->assertTrue(isset($sh['funFact']['stackCm']));
		$a = YearStory::shareable($s, ['amounts' => true]);
		$this->assertSame(12 * 8500 + 129900 + 6400, $a['spentCents']);
		$this->assertSame(36000, $a['savingsFoundCents']);
		$this->assertFalse(isset($a['topSender']));
		$this->assertFalse(isset($a['biggestCents']));
		$n = YearStory::shareable($s, ['senders' => true, 'biggest' => true]);
		$this->assertSame('Stadtwerke Nordhafen GmbH', $n['topSender']);
		$this->assertSame(129900, $n['biggestCents']);
		$this->assertFalse(isset($n['spentCents']));
		// an empty year shares only zeros
		$z = YearStory::shareable(YearStory::build([], [], [], 2026, 'en'), ['amounts' => true]);
		$this->assertSame(0, $z['documents']);
		$this->assertFalse(isset($z['busiestMonth']));
	}
}
