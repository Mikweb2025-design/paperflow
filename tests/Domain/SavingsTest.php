<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\Savings;
use OCA\Paperflow\Tests\TestCase;

class SavingsTest extends TestCase {
	private const TODAY = '2026-12-04';
	private int $n = 100;

	private function doc(array $o): array {
		return $o + ['id' => ++$this->n, 'type' => 'invoice', 'correspondent' => 'Muster GmbH', 'date' => '2026-11-01', 'amount' => 1000, 'currency' => 'EUR', 'paid' => true, 'due' => null, 'dueKind' => null, 'text' => ''];
	}

	/** monthly bills from $from (YYYY-MM) to 2026-11, amounts per month index */
	private function monthly(string $name, array $amounts, string $startMonth = '2026-01', array $extra = []): array {
		$out = [];
		$d = $startMonth . '-05';
		foreach ($amounts as $a) {
			$out[] = $this->doc(['correspondent' => $name, 'date' => $d, 'amount' => $a] + $extra);
			$d = gmdate('Y-m-d', strtotime($d . ' +1 month'));
		}
		return $out;
	}

	private function run(array $docs, array $opts = []): array {
		$subs = Recurrence::analyze($docs, self::TODAY);
		return Savings::find($docs, $subs, self::TODAY, $opts);
	}

	private function kinds(array $r): array {
		return array_map(fn ($c) => $c['kind'], $r['cards']);
	}

	private function of(array $r, string $kind): array {
		return array_values(array_filter($r['cards'], fn ($c) => $c['kind'] === $kind));
	}

	public function testPriceIncreaseYearlyEffect(): void {
		$docs = $this->monthly('Streamflix Ltd', [1299, 1299, 1299, 1299, 1299, 1299, 1299, 1599, 1599, 1599, 1599]);
		$r = $this->run($docs);
		$c = $this->of($r, 'price_increase');
		$this->assertCount(1, $c);
		$this->assertSame(300 * 12, $c[0]['yearlyCents']);
		$this->assertSame('high', $c[0]['confidence']);
		$this->assertSame('savings.price_increase.title', $c[0]['titleKey']);
		$this->assertSame(1299, $c[0]['params']['fromCents']);
		$this->assertSame(1599, $c[0]['params']['toCents']);
		$this->assertTrue($c[0]['dismissible']);
		$this->assertTrue(count($c[0]['evidenceDocIds']) >= 1);
		$this->assertSame(3600, $r['total']['perYearCents']);
	}

	public function testOverlapInsuranceAndStreaming(): void {
		$docs = array_merge(
			$this->monthly('Nordstern Versicherung AG', array_fill(0, 11, 800), '2026-01', ['type' => 'insurance', 'category' => 'Haftpflicht']),
			$this->monthly('Sicherheit24 AG', array_fill(0, 11, 650), '2026-01', ['type' => 'insurance', 'category' => 'Haftpflicht']),
			$this->monthly('Streamflix Ltd', array_fill(0, 11, 1299), '2026-01', ['category' => 'streaming']),
			$this->monthly('Cinemax Plus', array_fill(0, 11, 899), '2026-01', ['category' => 'streaming']),
		);
		$r = $this->run($docs);
		$o = $this->of($r, 'overlap');
		$this->assertCount(2, $o);
		$byCat = [];
		foreach ($o as $c) {
			$byCat[$c['params']['category']] = $c;
		}
		$this->assertSame('medium', $byCat['insurance:liability']['confidence']);
		$this->assertSame(650 * 12, $byCat['insurance:liability']['yearlyCents']);
		$this->assertSame('low', $byCat['streaming']['confidence']);
		$this->assertNull($byCat['streaming']['yearlyCents'], 'never guess a saving for streaming');
		$this->assertSame(650 * 12, $r['total']['perYearCents'], 'low confidence cards are not summed');
		// a single streaming service or two different insurance kinds is not an overlap
		$ok = array_merge(
			$this->monthly('Nordstern Versicherung AG', array_fill(0, 11, 800), '2026-01', ['type' => 'insurance', 'category' => 'Haftpflicht']),
			$this->monthly('Sicherheit24 AG', array_fill(0, 11, 650), '2026-01', ['type' => 'insurance', 'category' => 'Hausrat']),
			$this->monthly('Streamflix Ltd', array_fill(0, 11, 1299), '2026-01', ['category' => 'streaming']),
		);
		$this->assertSame([], $this->of($this->run($ok), 'overlap'));
	}

	public function testSkontoInThreeLanguages(): void {
		$cases = [
			['Rechnung 4711. Zahlbar innerhalb von 14 Tagen. 2 % Skonto bei Zahlung bis 12.12.2026, danach netto.', 2, '2026-12-12'],
			['Fattura 12. Sconto 3% entro il 10/12/2026 per pagamento anticipato.', 3, '2026-12-10'],
			['Invoice 12. 2% cash discount within 10 days of the invoice date.', 2, '2026-12-11'],
			['Rechnung. 1,5 % Skonto innerhalb von 7 Tagen nach Rechnungsdatum', 1.5, '2026-12-08'],
		];
		foreach ($cases as [$text, $pct, $deadline]) {
			$d = $this->doc(['date' => '2026-12-01', 'amount' => 100000, 'paid' => false, 'text' => $text, 'due' => '2026-12-31', 'dueKind' => 'payment']);
			$c = $this->of(Savings::find([$d], [], self::TODAY), 'early_payment_discount');
			$this->assertCount(1, $c, $text);
			$this->assertSame((float)$pct, $c[0]['params']['pct']);
			$this->assertSame($deadline, $c[0]['params']['deadline']);
			$this->assertSame((int)round(100000 * $pct / 100), $c[0]['params']['savingCents']);
			$this->assertNull($c[0]['yearlyCents'], 'one-off saving');
			$this->assertSame('high', $c[0]['confidence']);
		}
		$sum = Savings::find([$this->doc(['date' => '2026-12-01', 'amount' => 100000, 'paid' => false, 'text' => '2 % Skonto bei Zahlung bis 12.12.2026'])], [], self::TODAY);
		$this->assertSame(2000, $sum['total']['oneOffCents']);
		// deadline over, already paid, or no terms: nothing
		$late = $this->doc(['date' => '2026-11-01', 'amount' => 100000, 'paid' => false, 'text' => '2 % Skonto bei Zahlung bis 12.11.2026']);
		$paid = $this->doc(['date' => '2026-12-01', 'amount' => 100000, 'paid' => true, 'text' => '2 % Skonto bei Zahlung bis 12.12.2026']);
		$none = $this->doc(['date' => '2026-12-01', 'amount' => 100000, 'paid' => false, 'text' => 'Zahlbar innerhalb von 14 Tagen netto.']);
		$this->assertSame([], $this->of(Savings::find([$late, $paid, $none], [], self::TODAY), 'early_payment_discount'));
	}

	public function testOverdueAndDueSoon(): void {
		$docs = [
			$this->doc(['id' => 1, 'paid' => false, 'due' => '2026-11-27', 'dueKind' => 'payment', 'amount' => 5000]),
			$this->doc(['id' => 2, 'paid' => false, 'due' => '2026-12-06', 'dueKind' => 'payment', 'amount' => 5000]),
			$this->doc(['id' => 3, 'paid' => false, 'due' => '2026-12-20', 'dueKind' => 'payment', 'amount' => 5000]),
			$this->doc(['id' => 4, 'paid' => true, 'due' => '2026-11-20', 'dueKind' => 'payment', 'amount' => 5000]),
			$this->doc(['id' => 5, 'paid' => false, 'due' => '2026-08-01', 'dueKind' => 'payment', 'amount' => 5000]),
			$this->doc(['id' => 6, 'paid' => false, 'due' => '2026-12-05', 'dueKind' => 'cancel', 'amount' => 5000]),
		];
		$c = $this->of(Savings::find($docs, [], self::TODAY), 'overdue_fee_risk');
		$by = [];
		foreach ($c as $x) {
			$by[$x['evidenceDocIds'][0]] = $x;
		}
		$k = array_keys($by);
		sort($k);
		$this->assertSame([1, 2, 5], $k);
		$this->assertTrue($by[1]['params']['overdue']);
		$this->assertSame(7, $by[1]['params']['daysOverdue']);
		$this->assertFalse($by[2]['params']['overdue']);
		$this->assertSame(2, $by[2]['params']['daysLeft']);
		$this->assertSame('high', $by[1]['confidence']);
		$this->assertSame('low', $by[5]['confidence'], 'long overdue is probably stale data');
	}

	public function testCancellationWindow(): void {
		$docs = array_merge(
			$this->monthly('Fitness Welle GmbH', array_fill(0, 11, 2999), '2026-01'),
			[$this->doc(['type' => 'contract', 'correspondent' => 'Fitness Welle GmbH', 'date' => '2025-02-01', 'amount' => null, 'contractEnd' => '2027-01-31', 'noticeMonths' => 1, 'autoRenew' => true])],
			$this->monthly('Kleinkram Verlag', array_fill(0, 11, 299), '2026-01'),
			[$this->doc(['type' => 'contract', 'correspondent' => 'Kleinkram Verlag', 'date' => '2025-02-01', 'amount' => null, 'contractEnd' => '2027-01-31', 'noticeMonths' => 1, 'autoRenew' => true])],
		);
		$r = $this->run($docs);
		$c = $this->of($r, 'cancellation_window');
		$this->assertCount(1, $c, 'only the contract above the cost threshold');
		$this->assertSame('2026-12-31', $c[0]['params']['cancelBy']);
		$this->assertSame(27, $c[0]['params']['daysLeft']);
		$this->assertSame('high', $c[0]['confidence']);
		$this->assertNull($c[0]['yearlyCents']);
		// outside the window, nothing
		$this->assertSame([], $this->of($this->run($docs, ['cancelWindow' => 10]), 'cancellation_window'));
		// a sent cancellation silences it
		$subId = $c[0]['params']['itemId'];
		$this->assertSame([], $this->of($this->run($docs, ['cancelled' => [$subId]]), 'cancellation_window'));
		// a price hike makes a cheap subscription relevant and states the yearly effect
		$hike = array_merge(
			$this->monthly('Kleinkram Verlag', [299, 299, 299, 299, 299, 299, 299, 399, 399, 399, 399], '2026-01'),
			[$this->doc(['type' => 'contract', 'correspondent' => 'Kleinkram Verlag', 'date' => '2025-02-01', 'amount' => null, 'contractEnd' => '2027-01-31', 'noticeMonths' => 1, 'autoRenew' => true])],
		);
		$h = $this->of($this->run($hike), 'cancellation_window');
		$this->assertCount(1, $h);
		$this->assertSame(1200, $h[0]['yearlyCents']);
	}

	public function testUnmatchedCredit(): void {
		$docs = [
			$this->doc(['id' => 1, 'date' => '2026-10-01', 'amount' => 4500, 'paid' => false, 'text' => 'Gutschrift Nr. 77 zur Rechnung 4711']),
			$this->doc(['id' => 2, 'date' => '2026-10-01', 'amount' => 3000, 'paid' => false, 'text' => 'Nota di credito n. 5 - rimborso']),
			$this->doc(['id' => 3, 'date' => '2026-10-01', 'amount' => 2000, 'paid' => false, 'text' => 'Refund for order 5']),
			$this->doc(['id' => 4, 'date' => '2026-12-01', 'amount' => 2500, 'paid' => false, 'text' => 'Gutschrift neu']),
			$this->doc(['id' => 5, 'date' => '2026-10-01', 'amount' => 1000, 'paid' => true, 'text' => 'Gutschrift erhalten']),
			$this->doc(['id' => 6, 'date' => '2026-10-01', 'amount' => 1000, 'paid' => false, 'text' => 'Rechnung ohne Besonderheit']),
		];
		$r = Savings::find($docs, [], self::TODAY, ['payments' => [['date' => '2026-10-12', 'amount' => 2000]]]);
		$ids = array_map(fn ($c) => $c['evidenceDocIds'][0], $this->of($r, 'unmatched_credit'));
		sort($ids);
		$this->assertSame([1, 2], $ids, '3 matched by an incoming payment, 4 too young, 5 matched, 6 no credit');
		$this->assertSame('medium', $this->of($r, 'unmatched_credit')[0]['confidence']);
		$this->assertNull($this->of($r, 'unmatched_credit')[0]['yearlyCents']);
	}

	public function testHighBillAgainstOwnAverage(): void {
		$base = $this->monthly('Stadtwerke Nordhafen', [8000, 8200, 7900, 8100, 8000, 8300, 8100, 8000], '2026-03', ['category' => 'Strom']);
		$spike = array_merge($base, [$this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2026-11-10', 'amount' => 12500, 'id' => 900])]);
		$c = $this->of($this->run($spike), 'high_bill');
		$this->assertCount(1, $c);
		$this->assertSame(900, $c[0]['evidenceDocIds'][0]);
		$this->assertSame(12500, $c[0]['params']['amountCents']);
		$this->assertTrue($c[0]['params']['pct'] > 130);
		$this->assertSame('medium', $c[0]['confidence']);
		// 120 % of the average is not a card
		$mild = array_merge($base, [$this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2026-11-10', 'amount' => 9700])]);
		$this->assertSame([], $this->of($this->run($mild), 'high_bill'));
		// seasonal: a similarly high bill a year ago is normal
		$winter = array_merge($base, [
			$this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2025-11-12', 'amount' => 12000]),
			$this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2026-11-10', 'amount' => 12500]),
		]);
		$this->assertSame([], $this->of($this->run($winter), 'high_bill'));
		// too little history: no card
		$few = [$this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2026-10-10', 'amount' => 8000]), $this->doc(['correspondent' => 'Stadtwerke Nordhafen', 'category' => 'Strom', 'date' => '2026-11-10', 'amount' => 20000])];
		$this->assertSame([], $this->of($this->run($few), 'high_bill'));
		// a non-utility sender with a spike is not flagged
		$shop = $this->monthly('Baumarkt Kranich', [8000, 8200, 7900, 8100, 20000], '2026-06');
		$this->assertSame([], $this->of($this->run($shop), 'high_bill'));
	}

	public function testNormalArchiveHasNoCards(): void {
		$docs = array_merge(
			$this->monthly('Stadtwerke Nordhafen', array_fill(0, 11, 8500), '2026-01', ['category' => 'Strom']),
			$this->monthly('Streamflix Ltd', array_fill(0, 11, 1299), '2026-01'),
			$this->monthly('Nordstern Versicherung AG', array_fill(0, 11, 4500), '2026-01', ['type' => 'insurance']),
			[$this->doc(['type' => 'receipt', 'correspondent' => 'Bäckerei Korn', 'amount' => 450, 'date' => '2026-11-20']),
				$this->doc(['type' => 'letter', 'correspondent' => 'Gemeinde', 'amount' => null, 'date' => '2026-10-20', 'text' => 'Sehr geehrte Damen und Herren']),
				$this->doc(['type' => 'invoice', 'correspondent' => 'Elektro Wagner', 'amount' => 34900, 'paid' => false, 'date' => '2026-11-25', 'due' => '2026-12-25', 'dueKind' => 'payment', 'text' => 'Zahlbar innerhalb von 30 Tagen netto']),
				$this->doc(['type' => 'payslip', 'correspondent' => 'Hansa Logistik AG', 'amount' => 285000, 'date' => '2026-11-28'])],
		);
		$r = $this->run($docs);
		$this->assertSame([], $r['cards'], json_encode($r['cards']));
		$this->assertSame(0, $r['total']['perYearCents']);
		$empty = Savings::find([], [], self::TODAY);
		$this->assertSame([], $empty['cards']);
	}

	public function testStableIdsDismissalAndSummary(): void {
		$docs = $this->monthly('Streamflix Ltd', [1299, 1299, 1299, 1299, 1299, 1299, 1299, 1599, 1599, 1599, 1599]);
		$a = $this->run($docs);
		$b = $this->run($docs);
		$this->assertSame($a['cards'][0]['id'], $b['cards'][0]['id']);
		$this->assertSame(12, strlen($a['cards'][0]['id']));
		$h = $this->run($docs, ['dismissed' => [$a['cards'][0]['id']]]);
		$this->assertSame([], $h['cards']);
		$this->assertSame(0, $h['total']['perYearCents']);
		$s = Savings::summarize([$a['cards'][0]['id'], 'x1'], [['id' => 'c1', 'cents' => 3600, 'date' => '2026-05-01'], ['id' => 'c2', 'cents' => 1000, 'date' => '2025-03-01']], $a['cards']);
		$this->assertSame(2, $s['dismissed']);
		$this->assertSame(2, $s['saved']);
		$this->assertSame(4600, $s['savedCents']);
		$this->assertSame(['2025' => 1000, '2026' => 3600], $s['savedByYear']);
		$this->assertSame(0, $s['open']);
		$s2 = Savings::summarize([], [], $a['cards']);
		$this->assertSame(1, $s2['open']);
		$this->assertSame(3600, $s2['openPerYearCents']);
	}
}
