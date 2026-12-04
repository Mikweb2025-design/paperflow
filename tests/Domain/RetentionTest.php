<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Retention;
use OCA\Paperflow\Tests\TestCase;

class RetentionTest extends TestCase {
	private function a(array $doc, array $opts = []): array {
		return Retention::assess($doc, $opts + ['country' => 'DE', 'context' => 'business', 'today' => '2026-12-04']);
	}

	public function testYearEndRuleEdgeCases(): void {
		// 8 years from the END of the document year: 2018-01-01 and 2018-12-31 both run to 2026-12-31
		foreach (['2018-01-01', '2018-06-15', '2018-12-31'] as $date) {
			$r = $this->a(['type' => 'invoice', 'date' => $date]);
			$this->assertSame('2026-12-31', $r['keepUntil'], $date);
			$this->assertSame('soon', $r['status'], $date);
		}
		// on 31 December the last day is still a keep day, on 1 January it is removable
		$this->assertSame('soon', $this->a(['type' => 'invoice', 'date' => '2017-03-01'], ['today' => '2025-12-31'])['status']);
		$this->assertSame('removable', $this->a(['type' => 'invoice', 'date' => '2017-03-01'], ['today' => '2026-01-01'])['status']);
		$this->assertSame('2025-12-31', $this->a(['type' => 'invoice', 'date' => '2017-12-31'])['keepUntil']);
		$this->assertSame('2026-12-31', $this->a(['type' => 'invoice', 'date' => '2018-01-01'])['keepUntil']);
		// far away
		$this->assertSame('keep', $this->a(['type' => 'invoice', 'date' => '2025-05-01'])['status']);
		// the soon window is configurable
		$this->assertSame('keep', $this->a(['type' => 'invoice', 'date' => '2018-05-01'], ['soonDays' => 10])['status']);
		$this->assertSame('removable', $this->a(['type' => 'invoice', 'date' => '2010-05-01'])['status']);
		$this->assertSame('retention.DE.business.invoice', $this->a(['type' => 'invoice', 'date' => '2010-05-01'])['ruleKey']);
	}

	public function testGermanBusinessPeriods(): void {
		$d = '2015-04-01';
		$this->assertSame('2023-12-31', $this->a(['type' => 'invoice', 'date' => $d])['keepUntil'], 'Buchungsbelege 8 y');
		$this->assertSame('2021-12-31', $this->a(['type' => 'letter', 'date' => $d])['keepUntil'], 'Geschäftsbriefe 6 y');
		$this->assertSame('2025-12-31', $this->a(['type' => 'tax', 'date' => $d])['keepUntil'], 'Jahresabschluss 10 y');
		$this->assertSame('2021-12-31', $this->a(['type' => 'payslip', 'date' => $d])['keepUntil'], 'Lohnkonto 6 y');
		$this->assertTrue($this->a(['type' => 'invoice', 'date' => $d])['binding']);
	}

	public function testCountryAndContextSwitching(): void {
		$doc = ['type' => 'invoice', 'date' => '2019-03-01'];
		$this->assertSame('2027-12-31', $this->a($doc)['keepUntil']);
		$this->assertSame('2026-12-31', $this->a($doc, ['country' => 'AT'])['keepUntil']);
		$this->assertSame('2029-12-31', $this->a($doc, ['country' => 'CH'])['keepUntil']);
		$this->assertSame('2029-12-31', $this->a($doc, ['country' => 'IT'])['keepUntil']);
		$this->assertSame('2029-12-31', $this->a($doc, ['country' => 'generic'])['keepUntil']);
		$this->assertSame('2029-12-31', $this->a($doc, ['country' => 'xx'])['keepUntil'], 'unknown country falls back to generic');
		$this->assertSame('2022-12-31', $this->a($doc, ['context' => 'private'])['keepUntil'], 'private DE invoices: 3 years');
		$this->assertFalse($this->a($doc, ['context' => 'private'])['binding']);
		$this->assertSame('2021-12-31', $this->a($doc, ['context' => 'private', 'minimum' => true])['keepUntil'], 'minimum: 2 years');
		// a private invoice that matters for the tax return is kept like a tax document
		$this->assertSame('2029-12-31', $this->a($doc + ['taxRelevant' => true], ['context' => 'private'])['keepUntil']);
		$this->assertSame('de', strtolower($this->a($doc)['country']));
	}

	public function testPrivateGuidanceRules(): void {
		$p = ['context' => 'private'];
		$this->assertSame('forever', $this->a(['type' => 'payslip', 'date' => '1999-01-01'], $p)['status']);
		$this->assertNull($this->a(['type' => 'payslip', 'date' => '1999-01-01'], $p)['keepUntil']);
		$this->assertSame('forever', $this->a(['type' => 'medical', 'date' => '1999-01-01'], $p)['status']);
		// insurance: end + 3 years; a running one is kept
		$this->assertSame('2028-12-31', $this->a(['type' => 'insurance', 'date' => '2010-01-01', 'contractEnd' => '2025-06-30'], $p)['keepUntil']);
		$run = $this->a(['type' => 'insurance', 'date' => '2010-01-01'], $p);
		$this->assertSame('keep', $run['status']);
		$this->assertNull($run['keepUntil']);
		$this->assertSame('retention.note.contractRunning', $run['noteKey']);
		$this->assertSame('removable', $this->a(['type' => 'contract', 'date' => '2010-01-01', 'contractEnd' => '2020-02-01'], $p)['status']);
		// tax documents 10 years (6 as minimum)
		$this->assertSame('2023-12-31', $this->a(['type' => 'tax', 'date' => '2013-05-05'], $p)['keepUntil']);
		$this->assertSame('2019-12-31', $this->a(['type' => 'tax', 'date' => '2013-05-05'], $p + ['minimum' => true])['keepUntil']);
	}

	public function testWarrantyKeepsTheReceipt(): void {
		$old = ['type' => 'receipt', 'date' => '2019-01-10'];
		$this->assertSame('removable', $this->a($old, ['context' => 'private'])['status']);
		$w = $this->a($old + ['warrantyEnd' => '2029-01-10'], ['context' => 'private']);
		$this->assertSame('2029-01-10', $w['keepUntil']);
		$this->assertSame('keep', $w['status']);
		// warranty documents: until the warranty ends, then removable the day after
		$this->assertSame('soon', $this->a(['type' => 'warranty', 'date' => '2024-01-01', 'warrantyEnd' => '2026-12-04'], ['context' => 'private'])['status']);
		$this->assertSame('removable', $this->a(['type' => 'warranty', 'date' => '2024-01-01', 'warrantyEnd' => '2026-12-03'], ['context' => 'private'])['status']);
		$this->assertSame('2029-03-01', $this->a(['type' => 'warranty', 'date' => '2024-03-01'], ['context' => 'private'])['keepUntil'], 'fallback date + 5 years');
	}

	public function testLegalHoldAndUnknown(): void {
		$r = $this->a(['type' => 'invoice', 'date' => '2001-01-01', 'legalHold' => true]);
		$this->assertSame('keep', $r['status']);
		$this->assertTrue($r['legalHold']);
		$this->assertNull($r['keepUntil']);
		$this->assertSame('retention.note.legalHold', $r['noteKey']);
		foreach ([['type' => 'other', 'date' => '2001-01-01'], ['type' => 'martian', 'date' => '2001-01-01'], ['date' => '2001-01-01'], ['type' => 'invoice'], ['type' => 'invoice', 'date' => 'garbage']] as $doc) {
			$x = $this->a($doc);
			$this->assertSame('keep', $x['status'], json_encode($doc));
			$this->assertNull($x['keepUntil']);
		}
		$this->assertSame('keep', $this->a(['type' => 'letter', 'date' => '2001-01-01'], ['context' => 'private'])['status'], 'private letters: no rule, kept');
	}

	public function testTableIsExtensible(): void {
		$rules = ['DE' => ['business' => ['letter' => ['years' => 10, 'basis' => 'yearEnd', 'binding' => true, 'source' => 'custom policy', 'minYears' => null, 'note' => null]]]];
		$this->assertSame('2025-12-31', $this->a(['type' => 'letter', 'date' => '2015-04-01'], ['rules' => $rules])['keepUntil']);
		$tbl = Retention::table();
		foreach (Retention::COUNTRIES as $c) {
			foreach (Retention::CONTEXTS as $ctx) {
				$this->assertTrue(isset($tbl[$c][$ctx]['invoice']['source']) && $tbl[$c][$ctx]['invoice']['source'] !== '', $c . $ctx);
			}
		}
	}

	public function testSummary(): void {
		$docs = [
			['id' => 1, 'type' => 'invoice', 'date' => '2012-02-01', 'size' => 500000, 'correspondent' => 'Alt GmbH'],
			['id' => 2, 'type' => 'invoice', 'date' => '2013-02-01', 'size' => 900000, 'correspondent' => 'Alt GmbH'],
			['id' => 3, 'type' => 'invoice', 'date' => '2018-08-01', 'size' => 100000],
			['id' => 4, 'type' => 'invoice', 'date' => '2024-08-01', 'size' => 100000],
			['id' => 5, 'type' => 'payslip', 'date' => '2024-08-01', 'size' => 50000],
			['id' => 6, 'type' => 'invoice', 'date' => '2012-02-01', 'size' => 70000, 'legalHold' => true],
			['id' => 7, 'type' => 'letter', 'date' => '2016-01-01', 'size' => 20000],
		];
		$s = Retention::summary($docs, '2026-12-04', ['country' => 'DE', 'context' => 'business']);
		$this->assertSame(7, $s['total']);
		$this->assertSame(['keep' => 3, 'soon' => 1, 'removable' => 3, 'forever' => 0], $s['counts']);
		$this->assertSame(1420000, $s['bytes']['removable']);
		$this->assertSame(1420000, $s['removableBytes']);
		$this->assertSame([2, 1, 7], array_column($s['removable'], 'id'), 'ranked by size');
		$this->assertTrue($s['removable'][0]['daysOver'] > 0);
		$this->assertSame('retention.disclaimer', $s['disclaimerKey']);
		$this->assertSame('2025-01-01', $s['asOf']);
		$this->assertSame('2026-12', $s['nextExpiry']['month'], 'the 2018 invoice runs out 2026-12-31');
		$this->assertSame(1, $s['nextExpiry']['count']);
		$months = array_column($s['timeline'], 'month');
		$sorted = $months;
		sort($sorted);
		$this->assertSame($sorted, $months);
		$inv = array_values(array_filter($s['byType'], fn ($t) => $t['type'] === 'invoice'))[0];
		$this->assertSame(5, $inv['count']);
		$this->assertSame(2, $inv['removable']);
		// private mode: payslip is forever
		$p = Retention::summary($docs, '2026-12-04', ['country' => 'DE', 'context' => 'private']);
		$this->assertSame(1, $p['counts']['forever']);
		$e = Retention::summary([], '2026-12-04');
		$this->assertSame(0, $e['total']);
		$this->assertNull($e['nextExpiry']);
	}
}
