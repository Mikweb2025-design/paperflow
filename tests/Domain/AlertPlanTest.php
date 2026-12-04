<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\AlertPlan;
use OCA\Paperflow\Tests\TestCase;

class AlertPlanTest extends TestCase {
	private const TODAY = '2026-12-03';
	private const NOW = 1796292000; // 2026-12-03 10:00 UTC

	private function doc(int $id, array $o = []): array {
		return $o + ['id' => $id, 'name' => 'doc' . $id . '.pdf', 'correspondent' => 'Sender ' . $id, 'status' => 'filed', 'paid' => false, 'due' => null, 'dueKind' => null, 'amount' => 1000, 'currency' => 'EUR',
			'fields' => [], 'updated' => self::NOW - 100, 'created' => self::NOW - 100, 'error' => null];
	}

	public function testDueSoonAndOverdueAreListedWithStableKeys(): void {
		$items = AlertPlan::build([
			$this->doc(1, ['due' => '2026-12-05', 'dueKind' => 'payment']),
			$this->doc(2, ['due' => '2026-11-28', 'dueKind' => 'payment']),
			$this->doc(3, ['due' => '2027-02-01', 'dueKind' => 'payment']),
			$this->doc(4, ['due' => '2026-12-20', 'dueKind' => 'cancellation']),
		], self::TODAY, self::NOW);
		$this->assertSame(['due:2:payment:2026-11-28', 'due:1:payment:2026-12-05'], array_column($items, 'key'), 'overdue first, then soonest; far ahead and beyond two weeks left out');
		$this->assertSame(-5, $items[0]['days']);
		$this->assertSame('overdue', $items[0]['urgency']);
		$this->assertSame('paid', $items[1]['action'], 'a bill can be marked paid right from the bell');
	}

	public function testPaidAndWarrantyDeadlinesAreSkipped(): void {
		$items = AlertPlan::build([
			$this->doc(1, ['due' => '2026-12-05', 'dueKind' => 'payment', 'paid' => true]),
			$this->doc(2, ['due' => '2026-12-05', 'dueKind' => 'warranty']),
		], self::TODAY, self::NOW);
		$this->assertSame([], $items);
	}

	public function testDeadlineListOfADocumentAndNoDuplicates(): void {
		$items = AlertPlan::build([$this->doc(1, ['due' => '2026-12-06', 'dueKind' => 'payment', 'fields' => ['deadlines' => [['kind' => 'payment', 'date' => '2026-12-06'], ['kind' => 'cancellation', 'date' => '2026-12-10']]]])], self::TODAY, self::NOW);
		$this->assertSame(2, count($items), 'the same kind and date is listed once');
		$this->assertSame('cancellation', $items[1]['dueKind']);
		$this->assertSame('open', $items[1]['action']);
	}

	public function testReviewFailedAndStaleDocuments(): void {
		$items = AlertPlan::build([
			$this->doc(1, ['status' => 'review', 'updated' => self::NOW - 5 * 86400]),
			$this->doc(2, ['status' => 'review', 'updated' => self::NOW - 3600]),
			$this->doc(3, ['status' => 'error', 'error' => 'unreadable']),
			$this->doc(4, ['status' => 'processing', 'updated' => self::NOW - 7200]),
			$this->doc(5, ['status' => 'processing', 'updated' => self::NOW - 60]),
		], self::TODAY, self::NOW);
		$kinds = array_column($items, 'kind', 'docId');
		$this->assertSame([3 => 'error', 4 => 'stale', 1 => 'review'], $kinds, 'fresh review and fresh processing are not alerts; order: errors, stale, review');
		$this->assertSame(5, $items[2]['days']);
		$this->assertSame('reprocess', $items[0]['action']);
	}

	public function testSummaryCountsUnreadAndGroups(): void {
		$items = AlertPlan::build([
			$this->doc(1, ['due' => '2026-12-05', 'dueKind' => 'payment']),
			$this->doc(2, ['due' => '2026-11-28', 'dueKind' => 'payment']),
			$this->doc(3, ['status' => 'error']),
		], self::TODAY, self::NOW);
		$s = AlertPlan::summarize($items, ['due:1:payment:2026-12-05']);
		$this->assertSame(2, $s['unread']);
		$this->assertSame(['due' => 1, 'overdue' => 1, 'review' => 0, 'error' => 1, 'stale' => 0], $s['counts']);
		$this->assertTrue($s['items'][2]['seen'] ?? false);
	}

	public function testListIsCapped(): void {
		$docs = [];
		for ($i = 1; $i <= 80; $i++) {
			$docs[] = $this->doc($i, ['due' => '2026-12-05', 'dueKind' => 'payment']);
		}
		$this->assertSame(AlertPlan::MAX_ITEMS, count(AlertPlan::build($docs, self::TODAY, self::NOW)));
	}
}
