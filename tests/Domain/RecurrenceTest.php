<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Tests\TestCase;

class RecurrenceTest extends TestCase {
	private const TODAY = '2026-11-29';

	/** a series of bills: start date, count, step in months (0 = weekly), amounts (one per bill or a single one) */
	private function bills(string $corr, string $start, int $n, int $months, array|int $amounts, string $type = 'invoice', string $prefix = 'b'): array {
		$out = [];
		for ($i = 0; $i < $n; $i++) {
			$date = $months > 0 ? Dates::addMonths($start, $i * $months) : Dates::addDays($start, 7 * $i);
			$out[] = ['id' => $prefix . $i, 'type' => $type, 'correspondent' => $corr, 'date' => $date, 'amount' => is_array($amounts) ? $amounts[$i] : $amounts, 'currency' => 'EUR', 'tags' => []];
		}
		return $out;
	}

	private function item(array $r, string $corr): array {
		foreach ($r['items'] as $it) {
			if ($it['correspondent'] === $corr) {
				return $it;
			}
		}
		$this->fail('no item for ' . $corr . ' in ' . json_encode(array_column($r['items'], 'correspondent')));
	}

	public function testPeriodFromGaps(): void {
		$this->assertSame('weekly', Recurrence::period(7));
		$this->assertSame('weekly', Recurrence::period(8.5));
		$this->assertSame('monthly', Recurrence::period(30));
		$this->assertSame('monthly', Recurrence::period(28));
		$this->assertSame('bimonthly', Recurrence::period(61));
		$this->assertSame('quarterly', Recurrence::period(92));
		$this->assertSame('halfyearly', Recurrence::period(181));
		$this->assertSame('yearly', Recurrence::period(365));
		$this->assertSame('yearly', Recurrence::period(340));
		$this->assertNull(Recurrence::period(45));
		$this->assertNull(Recurrence::period(250));
		$this->assertSame('2026-02-28', Recurrence::addPeriod('2026-01-31', 'monthly'));
		$this->assertSame('2026-12-07', Recurrence::addPeriod('2026-11-30', 'weekly'));
	}

	public function testMonthlySubscriptionWithPriceRise(): void {
		$docs = $this->bills('Streamly Media GmbH', '2025-12-03', 12, 1, [1299, 1299, 1299, 1299, 1299, 1299, 1499, 1499, 1499, 1499, 1499, 1499]);
		$r = Recurrence::analyze($docs, self::TODAY);
		$it = $this->item($r, 'Streamly Media GmbH');
		$this->assertSame('monthly', $it['period']);
		$this->assertSame(1499, $it['amount']);
		$this->assertSame(1499 * 12, $it['yearly']);
		$this->assertSame(1499, $it['monthly']);
		$this->assertSame('2026-12-03', $it['next']);
		$this->assertSame('due', $it['status'], 'next bill in 4 days');
		$this->assertFalse($it['variable']);
		$this->assertCount(1, $it['priceChanges']);
		$c = $it['priceChanges'][0];
		$this->assertSame('2026-06-03', $c['date'], 'first date of the new price');
		$this->assertSame(1299, $c['from']);
		$this->assertSame(1499, $c['to']);
		$this->assertSame(15.4, $c['pct']);
		$this->assertTrue($it['priceUp']);
		$this->assertSame(1.0, $it['regularity']);
		$this->assertTrue($it['confidence'] >= 0.9);
		$this->assertCount(12, $it['trend']['values']);
		$this->assertSame(1499, $it['trend']['values'][11], 'November in the trend series');
		$this->assertSame(1299, $it['trend']['values'][0], 'December 2025 opens the 12 month window');
		$this->assertSame('2025-12', $it['trend']['months'][0]);
		$this->assertSame(12, $it['count']);
		$this->assertSame(1, $r['totals']['increases']);
		$this->assertSame(17988, $r['totals']['yearly']);
		$kinds = array_column($r['alerts'], 'kind');
		$this->assertContains('price_up', $kinds);
	}

	public function testMissingBillAndEndedSubscription(): void {
		$docs = array_merge(
			$this->bills('Aqua Nordia Wasser GmbH', '2026-02-15', 8, 1, 4200, 'invoice', 'w'), // last 2026-09-15, next 2026-10-15
			$this->bills('FitPoint Studio', '2025-06-01', 10, 1, 2990, 'invoice', 'f'), // last 2026-03-01 -> long gone
		);
		$r = Recurrence::analyze($docs, self::TODAY);
		$w = $this->item($r, 'Aqua Nordia Wasser GmbH');
		$this->assertSame('missing', $w['status']);
		$this->assertSame('2026-10-15', $w['next']);
		$this->assertSame(45, $w['daysLate']);
		$f = $this->item($r, 'FitPoint Studio');
		$this->assertSame('ended', $f['status']);
		$this->assertSame(1, $r['totals']['missing']);
		$this->assertSame(1, $r['totals']['count'], 'ended subscriptions are not counted');
		$this->assertSame(4200 * 12, $r['totals']['yearly']);
		$missing = array_values(array_filter($r['alerts'], fn ($a) => $a['kind'] === 'missing'));
		$this->assertCount(1, $missing);
		$this->assertSame('Aqua Nordia Wasser GmbH', $missing[0]['correspondent']);
	}

	public function testYearlyQuarterlyWeeklyHalfYearly(): void {
		$docs = array_merge(
			$this->bills('Felsenfest Versicherung AG', '2023-02-01', 4, 12, [31000, 31000, 32550, 32550], 'insurance', 'y'),
			$this->bills('Hausverwaltung Kranich', '2025-01-10', 8, 3, 18000, 'invoice', 'q'),
			$this->bills('Biokiste Feldfrisch', '2026-09-04', 12, 0, 2450, 'receipt', 'k'),
			$this->bills('Kaminkehrer Russ', '2024-04-20', 6, 6, 6500, 'invoice', 'h'),
		);
		$r = Recurrence::analyze($docs, self::TODAY);
		$y = $this->item($r, 'Felsenfest Versicherung AG');
		$this->assertSame('yearly', $y['period']);
		$this->assertSame('2027-02-01', $y['next']);
		$this->assertSame(32550, $y['yearly']);
		$this->assertSame(5.0, $y['priceChanges'][0]['pct']);
		$this->assertSame('2025-02-01', $y['priceChanges'][0]['date']);
		$this->assertFalse($y['priceUp'], 'the rise is older than a year');
		$this->assertSame('insurance', $y['type']);
		$q = $this->item($r, 'Hausverwaltung Kranich');
		$this->assertSame('quarterly', $q['period']);
		$this->assertSame(72000, $q['yearly']);
		$k = $this->item($r, 'Biokiste Feldfrisch');
		$this->assertSame('weekly', $k['period']);
		$this->assertSame(2450 * 52, $k['yearly']);
		$this->assertSame('2026-11-20', $k['last']);
		$this->assertSame('2026-11-27', $k['next']);
		$this->assertSame('due', $k['status'], 'two days late is within the grace period');
		$h = $this->item($r, 'Kaminkehrer Russ');
		$this->assertSame('halfyearly', $h['period']);
		$this->assertSame(13000, $h['yearly']);
		$this->assertSame(['Biokiste Feldfrisch', 'Hausverwaltung Kranich', 'Felsenfest Versicherung AG', 'Kaminkehrer Russ'], array_column($r['items'], 'correspondent'), 'sorted by yearly cost');
	}

	public function testMeteredBillsAreVariableAndSkippedBillStillRegular(): void {
		$amounts = [8120, 9455, 7710, 6980, 7350, 9020];
		$docs = $this->bills('Lumen Energia S.p.A.', '2025-12-20', 6, 2, $amounts);
		$r = Recurrence::analyze($docs, self::TODAY);
		$it = $this->item($r, 'Lumen Energia S.p.A.');
		$this->assertSame('bimonthly', $it['period']);
		$this->assertTrue($it['variable']);
		$this->assertSame([], $it['priceChanges']);
		$this->assertSame((int)round(array_sum($amounts) / 6), $it['amount'], 'average of the last bills');
		$this->assertFalse($it['priceUp']);

		// one monthly bill missing in the archive: gaps 31, 61, 30 ... still monthly and regular
		$m = $this->bills('Cloudbox Speicher GmbH', '2026-01-10', 10, 1, 499);
		unset($m[4]);
		$r = Recurrence::analyze(array_values($m), self::TODAY);
		$c = $this->item($r, 'Cloudbox Speicher GmbH');
		$this->assertSame('monthly', $c['period']);
		$this->assertSame(1.0, $c['regularity']);
	}

	public function testDuplicatesIrregularAndSingleBillsAreIgnored(): void {
		$docs = $this->bills('Streamly Media GmbH', '2026-05-03', 6, 1, 1499);
		// a reminder copy two days after the bill
		$docs[] = ['id' => 'dup', 'type' => 'invoice', 'correspondent' => 'Streamly Media GmbH', 'date' => '2026-07-05', 'amount' => 1499, 'currency' => 'EUR'];
		$docs[] = ['id' => 'one', 'type' => 'invoice', 'correspondent' => 'Einmal Möbel KG', 'date' => '2026-03-01', 'amount' => 89900, 'currency' => 'EUR'];
		foreach (['2026-01-02', '2026-01-20', '2026-04-11', '2026-04-14', '2026-09-30'] as $i => $d) {
			$docs[] = ['id' => 'r' . $i, 'type' => 'receipt', 'correspondent' => 'Baumarkt Hammer', 'date' => $d, 'amount' => 1000 + $i, 'currency' => 'EUR'];
		}
		$docs[] = ['id' => 'pay', 'type' => 'payslip', 'correspondent' => 'Arbeitgeber AG', 'date' => '2026-10-31', 'amount' => 300000, 'currency' => 'EUR'];
		$r = Recurrence::analyze($docs, self::TODAY);
		$names = array_column($r['items'], 'correspondent');
		$this->assertSame(['Streamly Media GmbH'], $names);
		$this->assertSame(6, $r['items'][0]['count'], 'the copy is folded into its bill');
		$this->assertSame([], $r['items'][0]['priceChanges']);
	}

	public function testContractTermsGerman(): void {
		$t = "Mobilfunkvertrag TeleNova\nVertragsbeginn: 01.03.2025\nMindestlaufzeit 24 Monate. Kündigungsfrist 3 Monate zum Vertragsende.\nDer Vertrag verlängert sich automatisch um jeweils 12 Monate.";
		$terms = Recurrence::contractTerms($t);
		$this->assertSame('2025-03-01', $terms['start']);
		$this->assertSame(24, $terms['termMonths']);
		$this->assertSame(['n' => 3, 'unit' => 'm'], $terms['notice']);
		$this->assertTrue($terms['autoRenew']);
		$this->assertSame(12, $terms['renewMonths']);
		$c = Recurrence::contractDeadline($terms, '2026-10-01');
		$this->assertSame('2027-02-28', $c['end']);
		$this->assertSame('2026-11-28', $c['cancelBy']);
		$this->assertSame(0, $c['renewals']);
		$this->assertSame('running', $c['status']);
		$this->assertSame(58, $c['daysLeft']);
		// one day after the last day to cancel: the next possible end is a year later
		$c = Recurrence::contractDeadline($terms, self::TODAY);
		$this->assertSame('2028-02-29', $c['end']);
		$this->assertSame('2027-11-29', $c['cancelBy']);
		$this->assertSame(1, $c['renewals']);
		$this->assertSame('later', $c['urgency']);
	}

	public function testContractTermsItalianAndEnglish(): void {
		$it = "Contratto fornitura gas. Data inizio: 01/01/2026. Durata 12 mesi con rinnovo tacito di 12 mesi. Disdetta con preavviso di 30 giorni.";
		$terms = Recurrence::contractTerms($it);
		$this->assertSame(['n' => 30, 'unit' => 'd'], $terms['notice']);
		$this->assertSame(12, $terms['termMonths']);
		$this->assertTrue($terms['autoRenew']);
		$c = Recurrence::contractDeadline($terms, self::TODAY);
		$this->assertSame('2026-12-31', $c['end']);
		$this->assertSame('2026-12-01', $c['cancelBy']);
		$this->assertSame('urgent', $c['urgency']);
		$this->assertSame(2, $c['daysLeft']);

		$en = "Gym membership agreement. Start date: 15 January 2026. Minimum term of 12 months. The membership renews automatically for successive 1-month periods. Cancellation requires one month's notice.";
		$terms = Recurrence::contractTerms($en);
		$this->assertSame('2026-01-15', $terms['start']);
		$this->assertSame(['n' => 1, 'unit' => 'm'], $terms['notice']);
		$this->assertSame(1, $terms['renewMonths']);
		$c = Recurrence::contractDeadline($terms, self::TODAY);
		$this->assertSame('2027-01-14', $c['end']);
		$this->assertSame('2026-12-14', $c['cancelBy']);

		$terms = Recurrence::contractTerms("Service agreement. End date: 30 June 2027. 3 months' notice before the end of the term.");
		$this->assertSame('2027-06-30', $terms['end']);
		$this->assertSame(['n' => 3, 'unit' => 'm'], $terms['notice']);
		$this->assertFalse($terms['autoRenew']);
		$c = Recurrence::contractDeadline($terms, self::TODAY);
		$this->assertSame('2027-03-30', $c['cancelBy']);

		$this->assertSame(['n' => 6, 'unit' => 'w'], Recurrence::contractTerms('Die Kündigungsfrist beträgt sechs Wochen zum Quartalsende.')['notice']);
		$this->assertSame(['n' => 3, 'unit' => 'm'], Recurrence::contractTerms('disdetta da inviare 3 mesi prima della scadenza')['notice']);
		$this->assertSame(['n' => 2, 'unit' => 'm'], Recurrence::contractTerms('The notice period is two months.')['notice']);
		// without automatic renewal a missed deadline stays missed
		$c = Recurrence::contractDeadline(['start' => null, 'end' => '2026-12-31', 'termMonths' => null, 'notice' => ['n' => 3, 'unit' => 'm'], 'autoRenew' => false, 'renewMonths' => null], self::TODAY);
		$this->assertSame('locked', $c['status']);
		$c = Recurrence::contractDeadline(['start' => null, 'end' => '2026-06-30', 'termMonths' => null, 'notice' => null, 'autoRenew' => false, 'renewMonths' => null], self::TODAY);
		$this->assertSame('ended', $c['status']);
	}

	public function testRadarCombinesContractAndBills(): void {
		$docs = $this->bills('TeleNova Mobilfunk GmbH', '2025-04-05', 20, 1, 2999);
		$docs[] = ['id' => 'contract', 'type' => 'contract', 'correspondent' => 'TeleNova Mobilfunk GmbH', 'date' => '2025-03-20', 'amount' => null, 'currency' => 'EUR',
			'text' => "Vertragsbeginn 01.04.2025\nMindestlaufzeit 24 Monate\nKündigungsfrist 1 Monat zum Ende der Mindestlaufzeit"];
		// a contract with no bills in the archive (paid by direct debit, no invoices)
		$docs[] = ['id' => 'gym', 'type' => 'contract', 'correspondent' => 'Muskelwerk Fitness', 'date' => '2026-01-10', 'amount' => 3490, 'currency' => 'EUR',
			'text' => 'Mitgliedsbeitrag monatlich 34,90 EUR. Laufzeitende: 31.12.2026. Kündigungsfrist 4 Wochen zum Laufzeitende.'];
		$r = Recurrence::analyze($docs, self::TODAY);
		$t = $this->item($r, 'TeleNova Mobilfunk GmbH');
		$this->assertSame('2027-03-31', $t['contract']['end']);
		$this->assertSame('2027-02-28', $t['contract']['cancelBy']);
		$this->assertContains('contract', $t['docIds']);
		$g = $this->item($r, 'Muskelwerk Fitness');
		$this->assertSame('contract', $g['status']);
		$this->assertSame('monthly', $g['period']);
		$this->assertSame(3490 * 12, $g['yearly']);
		$this->assertSame('2026-12-03', $g['contract']['cancelBy']);
		$soon = array_values(array_filter($r['alerts'], fn ($a) => $a['kind'] === 'cancel_soon'));
		$this->assertCount(1, $soon);
		$this->assertSame('Muskelwerk Fitness', $soon[0]['correspondent']);
		$this->assertSame(1, $r['totals']['cancelSoon']);
		// record fields override the text
		$docs[] = ['id' => 'fix', 'type' => 'contract', 'correspondent' => 'Muskelwerk Fitness', 'date' => '2026-02-01', 'contractEnd' => '2027-06-30', 'noticeMonths' => 2];
		$g = $this->item(Recurrence::analyze($docs, self::TODAY), 'Muskelwerk Fitness');
		$this->assertSame('2027-06-30', $g['contract']['end']);
		$this->assertSame('2027-04-30', $g['contract']['cancelBy']);
	}
}
