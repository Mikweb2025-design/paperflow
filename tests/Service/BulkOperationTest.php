<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Domain\BulkPlan;
use OCA\Paperflow\Service\Bulk;
use OCA\Paperflow\Tests\TestCase;

/** the API's short operations are translated into planner operations and planned against the real records */
class BulkOperationTest extends TestCase {
	private function docs(): array {
		return [
			['id' => 1, 'fileId' => 11, 'name' => 'a.pdf', 'path' => '/Paperflow/Archive/2026/invoice/a.pdf', 'type' => 'invoice', 'correspondent' => 'Telekom', 'tags' => ['Strom'], 'paid' => false, 'amount' => 900, 'due' => '2026-12-10', 'status' => 'filed'],
			['id' => 2, 'fileId' => 12, 'name' => 'b.pdf', 'path' => '/Paperflow/Archive/2026/letter/b.pdf', 'type' => 'letter', 'correspondent' => 'Amt', 'tags' => [], 'paid' => false, 'amount' => null, 'due' => null, 'status' => 'filed'],
		];
	}

	public function testOperationIsTranslated(): void {
		$o = Bulk::operation(['op' => 'tag_add', 'value' => ' Steuer ', 'ids' => ['1', 2, 2, 0]]);
		$this->assertSame([1, 2], $o['ids'], 'ids are unique integers');
		$this->assertSame(['op' => 'tag_add', 'ids' => [1, 2], 'tag' => ' Steuer '], $o['plan']);
		$this->assertSame('set_type', Bulk::operation(['op' => 'type', 'value' => 'tax', 'ids' => [1]])['plan']['op']);
		$d = Bulk::operation(['op' => 'delete', 'ids' => [1]])['plan'];
		$this->assertTrue($d['confirm'], 'the UI asks first, the planner needs the confirmation');
	}

	public function testBadInputIsRefused(): void {
		foreach ([['op' => 'nope', 'ids' => [1]], ['op' => 'paid', 'ids' => []], ['op' => 'paid', 'ids' => range(1, 501)]] as $in) {
			try {
				Bulk::operation($in);
				$this->fail('should be refused');
			} catch (\InvalidArgumentException $e) {
				$this->assertTrue(in_array($e->getMessage(), ['op', 'ids'], true));
			}
		}
	}

	public function testPlanningAgainstRecords(): void {
		$p = BulkPlan::plan([Bulk::operation(['op' => 'paid', 'ids' => [1, 2]])['plan']], $this->docs(), ['archiveRoot' => '/Paperflow/Archive']);
		$this->assertTrue($p['ok']);
		$byId = array_column($p['items'], null, 'docId');
		$this->assertSame('mark_paid', $byId[1]['changes'][0]['op']);
		$this->assertSame('not_payable', $byId[2]['error']['code'], 'a letter without amount cannot be marked paid');
		$m = BulkPlan::plan([Bulk::operation(['op' => 'folder', 'value' => '../etc', 'ids' => [1]])['plan']], $this->docs(), ['archiveRoot' => '/Paperflow/Archive']);
		$this->assertSame('invalid_folder', $m['opErrors'][0]['code'], 'no way out of the archive');
		$t = BulkPlan::plan([Bulk::operation(['op' => 'tag_remove', 'value' => 'strom', 'ids' => [1]])['plan']], $this->docs());
		$this->assertSame('Strom', $t['items'][0]['changes'][0]['tag'], 'tags match case-insensitively and keep the stored spelling');
	}
}
