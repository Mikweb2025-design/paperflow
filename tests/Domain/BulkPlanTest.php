<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\BulkPlan;
use OCA\Paperflow\Domain\UndoPlanner;
use OCA\Paperflow\Tests\TestCase;

class BulkPlanTest extends TestCase {
	private function docs(): array {
		return [
			['id' => 1, 'fileId' => 101, 'name' => 'rechnung.pdf', 'path' => '/Archive/Inbox/rechnung.pdf', 'status' => 'filed', 'type' => 'invoice', 'correspondent' => 'Telekom', 'tags' => ['Steuer'], 'paid' => false, 'amount' => 4999, 'due' => '2025-03-01'],
			['id' => 2, 'fileId' => 102, 'name' => 'rechnung.pdf', 'path' => '/Archive/Inbox/sub/rechnung.pdf', 'status' => 'filed', 'type' => 'invoice', 'correspondent' => 'Vodafone', 'tags' => [], 'paid' => true, 'paidAt' => '2025-02-20', 'amount' => 1999],
			['id' => 3, 'fileId' => 103, 'name' => 'brief.pdf', 'path' => '/Archive/Briefe/brief.pdf', 'status' => 'review', 'type' => 'letter', 'correspondent' => null, 'tags' => ['a', 'B'], 'paid' => false, 'amount' => null, 'due' => null],
		];
	}

	private function item(array $plan, int $id): array {
		foreach ($plan['items'] as $it) {
			if ($it['docId'] === $id) {
				return $it;
			}
		}
		$this->fail('no item ' . $id);
	}

	public function testTagAddRemove(): void {
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => ' Wichtig ', 'ids' => [1, 2]], ['op' => 'tag_remove', 'tag' => 'steuer', 'ids' => [1]]], $this->docs());
		$this->assertTrue($p['ok']);
		$this->assertSame([['op' => 'tag_add', 'tag' => 'Wichtig'], ['op' => 'tag_remove', 'tag' => 'Steuer']], $this->item($p, 1)['changes'], 'removal reports the real spelling');
		$this->assertSame([['op' => 'tag_add', 'tag' => 'Wichtig']], $this->item($p, 2)['changes']);
		$this->assertSame(['tag', 'untag', 'tag'], array_column($p['undo']['entries'], 'op'));
	}

	public function testTagNoopsAndLimits(): void {
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => 'STEUER', 'ids' => [1]], ['op' => 'tag_remove', 'tag' => 'x', 'ids' => [2]]], $this->docs());
		$this->assertTrue($this->item($p, 1)['noop'] && $this->item($p, 2)['noop']);
		$this->assertSame(2, $p['summary']['noop']);
		$this->assertSame([], $p['undo']['entries']);
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => 'n', 'ids' => [1]]], $this->docs(), ['maxTagsPerDoc' => 1]);
		$this->assertSame('too_many_tags', $this->item($p, 1)['error']['code']);
		foreach (['', '   ', 'a,b', '<b>', str_repeat('x', 65), "a\nb"] as $bad) {
			$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => $bad, 'ids' => [1]]], $this->docs());
			$this->assertSame('invalid_tag', $this->item($p, 1)['error']['code'], json_encode($bad));
		}
	}

	public function testSetTypeAndCorrespondent(): void {
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'tax'], ['op' => 'set_correspondent', 'correspondent' => 'Finanzamt  Mitte', 'ids' => [3]]], $this->docs());
		$this->assertSame([['op' => 'set_type', 'before' => 'invoice', 'after' => 'tax']], $this->item($p, 1)['changes']);
		$this->assertSame('Finanzamt Mitte', $this->item($p, 3)['changes'][1]['after']);
		$this->assertNull($this->item($p, 3)['changes'][1]['before']);
		$e = $p['undo']['entries'][0];
		$this->assertSame(['op' => 'fields', 'docId' => 1, 'before' => ['type' => 'invoice'], 'after' => ['type' => 'tax']], $e);
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'nonsense']], $this->docs());
		$this->assertSame('invalid_type', $this->item($p, 1)['error']['code']);
		$this->assertSame('invalid_type', $p['opErrors'][0]['code']);
		$p = BulkPlan::plan([['op' => 'set_correspondent', 'correspondent' => '']], $this->docs());
		$this->assertSame('invalid_correspondent', $this->item($p, 2)['error']['code']);
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'invoice', 'ids' => [1]]], $this->docs());
		$this->assertTrue($this->item($p, 1)['noop']);
	}

	public function testMarkPaid(): void {
		$p = BulkPlan::plan([['op' => 'mark_paid']], $this->docs(), ['today' => '2025-03-05']);
		$this->assertSame(['op' => 'mark_paid', 'before' => ['paid' => false, 'paidAt' => null], 'after' => ['paid' => true, 'paidAt' => '2025-03-05']], $this->item($p, 1)['changes'][0]);
		$this->assertTrue($this->item($p, 2)['noop'], 'already paid');
		$this->assertSame('not_payable', $this->item($p, 3)['error']['code'], 'a letter without amount');
		$p = BulkPlan::plan([['op' => 'mark_unpaid', 'ids' => [2]]], $this->docs());
		$this->assertSame(['paid' => true, 'paidAt' => '2025-02-20'], $this->item($p, 2)['changes'][0]['before']);
		$this->assertSame(['paid' => false, 'paidAt' => null], $this->item($p, 2)['changes'][0]['after']);
	}

	public function testMoveSafety(): void {
		foreach (['', '/etc', '../x', 'a/../b', 'a/./b', 'a//b', '.hidden', 'a\\b', 'C:/x', '~/x', 'a/b:c', "a\0b", 'a/' . str_repeat('x', 201), 'a/b/c/d/e/f/g/h/i', 'CON'] as $bad) {
			$p = BulkPlan::plan([['op' => 'move', 'folder' => $bad, 'ids' => [1]]], $this->docs());
			$this->assertSame('invalid_folder', $this->item($p, 1)['error']['code'], json_encode($bad));
		}
		$this->assertSame(['folder' => 'Steuer/2025'], BulkPlan::folder(' Steuer/2025/ '));
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'Steuer/Häuser', 'ids' => [1]]], $this->docs());
		$ch = $this->item($p, 1)['changes'][0];
		$this->assertSame('/Archive/Steuer/Häuser/rechnung.pdf', $ch['to']);
		$this->assertSame(['op' => 'move', 'docId' => 1, 'fileId' => 101, 'from' => '/Archive/Inbox/rechnung.pdf', 'to' => '/Archive/Steuer/Häuser/rechnung.pdf'], $p['undo']['entries'][0]);
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'Inbox', 'ids' => [1]]], $this->docs());
		$this->assertTrue($this->item($p, 1)['noop'], 'already there');
	}

	public function testMoveCollisions(): void {
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'Steuer', 'ids' => [1, 2]]], $this->docs());
		$this->assertSame('/Archive/Steuer/rechnung.pdf', $this->item($p, 1)['changes'][0]['to']);
		$this->assertSame('/Archive/Steuer/rechnung (2).pdf', $this->item($p, 2)['changes'][0]['to']);
		$this->assertTrue($this->item($p, 2)['changes'][0]['renamed']);
		$this->assertSame(1, $p['summary']['renamed']);
		// existing file on disk (not part of the batch) and case-insensitive clash
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'Briefe', 'ids' => [1]]], $this->docs(), ['exists' => fn ($x) => $x === '/Archive/Briefe/rechnung.pdf']);
		$this->assertSame('/Archive/Briefe/rechnung (2).pdf', $this->item($p, 1)['changes'][0]['to']);
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'briefe', 'ids' => [1]]], array_merge($this->docs(), [['id' => 9, 'path' => '/Archive/Briefe/Rechnung.PDF', 'name' => 'Rechnung.PDF', 'status' => 'filed', 'type' => 'invoice', 'tags' => []]]));
		$this->assertSame('/Archive/briefe/rechnung (2).pdf', $this->item($p, 1)['changes'][0]['to']);
	}

	public function testReprocessAndDelete(): void {
		$p = BulkPlan::plan([['op' => 'reprocess', 'ids' => [1]], ['op' => 'delete', 'confirm' => true, 'ids' => [2]]], $this->docs());
		$this->assertSame([['op' => 'reprocess']], $this->item($p, 1)['changes']);
		$this->assertSame('delete', $this->item($p, 2)['changes'][0]['op']);
		$this->assertSame([['docId' => 1, 'op' => 'reprocess'], ['docId' => 2, 'op' => 'delete']], $p['undo']['irreversible']);
		$this->assertSame([], $p['undo']['entries']);
		$p = BulkPlan::plan([['op' => 'delete', 'ids' => [2]]], $this->docs());
		$this->assertSame('confirm_required', $this->item($p, 2)['error']['code']);
		$d = $this->docs();
		$d[0]['status'] = 'processing';
		$p = BulkPlan::plan([['op' => 'reprocess', 'ids' => [1]]], $d);
		$this->assertSame('not_reprocessable', $this->item($p, 1)['error']['code']);
	}

	public function testErrorsDoNotAbortTheRest(): void {
		$p = BulkPlan::plan([['op' => 'mark_paid', 'ids' => [1, 3, 99]], ['op' => 'tag_add', 'tag' => 'x', 'ids' => [1, 3, 99]]], $this->docs());
		$this->assertSame('not_found', $this->item($p, 99)['error']['code']);
		$this->assertSame('not_payable', $this->item($p, 3)['error']['code']);
		$this->assertSame([], $this->item($p, 3)['changes'], 'a failing document is skipped as a whole');
		$this->assertCount(2, $this->item($p, 1)['changes']);
		$this->assertSame(1, $p['summary']['ok']);
		$this->assertSame(2, $p['summary']['failed']);
		$this->assertSame(['not_found' => 1, 'not_payable' => 1], $p['summary']['errors']);
		$this->assertEquals(['mark_paid' => 1, 'tag_add' => 1], $p['summary']['changes']);
	}

	public function testUnknownOpAndEmpty(): void {
		$p = BulkPlan::plan([['op' => 'explode', 'ids' => [1]]], $this->docs());
		$this->assertSame('unknown_op', $this->item($p, 1)['error']['code']);
		$this->assertSame('no_ops', BulkPlan::plan([], $this->docs())['error']['code']);
		$this->assertFalse(BulkPlan::plan([], $this->docs())['ok']);
	}

	public function testBatchLimits(): void {
		$docs = [];
		for ($i = 1; $i <= 501; $i++) {
			$docs[] = ['id' => $i, 'path' => "/Archive/x/$i.pdf", 'name' => "$i.pdf", 'status' => 'filed', 'type' => 'invoice', 'tags' => []];
		}
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => 'x']], $docs);
		$this->assertFalse($p['ok']);
		$this->assertSame('batch_too_large', $p['error']['code']);
		$this->assertSame([], $p['items']);
		$this->assertSame(501, $p['error']['got']);
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => 'x']], $docs, ['maxBatch' => 501]);
		$this->assertTrue($p['ok']);
		$this->assertCount(501, $p['items']);
		$ops = array_fill(0, 21, ['op' => 'tag_add', 'tag' => 'x', 'ids' => [1]]);
		$this->assertSame('too_many_ops', BulkPlan::plan($ops, $docs)['error']['code']);
	}

	public function testConflicts(): void {
		$cases = [
			[[['op' => 'set_type', 'type' => 'tax'], ['op' => 'set_type', 'type' => 'bank']]],
			[[['op' => 'mark_paid'], ['op' => 'mark_unpaid']]],
			[[['op' => 'tag_add', 'tag' => 'X'], ['op' => 'tag_remove', 'tag' => 'x']]],
			[[['op' => 'move', 'folder' => 'A'], ['op' => 'move', 'folder' => 'B']]],
			[[['op' => 'delete', 'confirm' => true], ['op' => 'tag_add', 'tag' => 'x']]],
			[[['op' => 'reprocess'], ['op' => 'set_type', 'type' => 'tax']]],
		];
		foreach ($cases as $i => [$ops]) {
			foreach ($ops as &$o) {
				$o['ids'] = [1];
			}
			unset($o);
			$p = BulkPlan::plan($ops, $this->docs());
			$this->assertSame('conflict', $this->item($p, 1)['error']['code'], 'case ' . $i);
			$this->assertSame([], $this->item($p, 1)['changes']);
			$this->assertSame([], $p['undo']['entries']);
		}
	}

	public function testSameValueTwiceAndDuplicateIds(): void {
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'tax', 'ids' => [1, 1, 2]], ['op' => 'set_type', 'type' => 'tax', 'ids' => [1]]], $this->docs());
		$this->assertCount(2, $p['items'], 'one item per document');
		$this->assertCount(1, $this->item($p, 1)['changes'], 'the same change twice is applied once');
		$this->assertSame(1, $p['summary']['duplicates']);
	}

	public function testMixedOpsOnOneDocument(): void {
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'tax', 'ids' => [1]], ['op' => 'tag_add', 'tag' => '2025', 'ids' => [1]], ['op' => 'mark_paid', 'ids' => [1]], ['op' => 'move', 'folder' => 'Steuer/2025', 'ids' => [1]]], $this->docs(), ['today' => '2025-03-05']);
		$this->assertSame(['set_type', 'tag_add', 'mark_paid', 'move'], array_column($this->item($p, 1)['changes'], 'op'));
		$after = BulkPlan::simulate($this->docs(), $p['items']);
		$d = $after[0];
		$this->assertSame('tax', $d['type']);
		$this->assertSame(['Steuer', '2025'], $d['tags']);
		$this->assertTrue($d['paid']);
		$this->assertSame('/Archive/Steuer/2025/rechnung.pdf', $d['path']);
		$this->assertSame($this->docs()[1], $after[1], 'untouched documents stay identical');
	}

	public function testUndoRoundTrip(): void {
		$docs = $this->docs();
		$ops = [['op' => 'set_type', 'type' => 'tax', 'ids' => [1, 2]], ['op' => 'set_correspondent', 'correspondent' => 'Finanzamt', 'ids' => [1, 3]], ['op' => 'tag_add', 'tag' => 'Neu'],
			['op' => 'tag_remove', 'tag' => 'a', 'ids' => [3]], ['op' => 'mark_unpaid', 'ids' => [2]], ['op' => 'move', 'folder' => 'Steuer', 'ids' => [1, 2, 3]]];
		$p = BulkPlan::plan($ops, $docs);
		$this->assertSame(0, $p['summary']['failed']);
		$done = BulkPlan::simulate($docs, $p['items']);
		$this->assertTrue($done !== $docs);
		// the files now live at the new paths
		$now = [];
		foreach ($done as $d) {
			$now[$d['path']] = true;
		}
		$inv = BulkPlan::inverse($p['undo'], fn ($x) => isset($now[$x]));
		$this->assertSame([], $inv['problems']);
		$restored = BulkPlan::applySteps($done, $inv['steps']);
		foreach ([&$restored, &$docs] as &$list) {
			foreach ($list as &$d) {
				sort($d['tags']); // tags are a set
			}
			unset($d);
		}
		unset($list);
		$this->assertEquals($docs, $restored);
		// every step knows its document
		foreach ($inv['steps'] as $s) {
			$this->assertTrue(isset($s['docId']));
		}
		// newest first
		$this->assertSame('move', $inv['steps'][0]['op']);
	}

	public function testInverseProblemsAndFreeNames(): void {
		$docs = $this->docs();
		$p = BulkPlan::plan([['op' => 'move', 'folder' => 'Steuer', 'ids' => [1, 3]]], $docs);
		// doc 3 was moved away by the user since, and its original name was taken again
		$exists = fn ($x) => in_array($x, ['/Archive/Steuer/rechnung.pdf', '/Archive/Inbox/rechnung.pdf'], true);
		$inv = BulkPlan::inverse($p['undo'], $exists);
		$this->assertSame([['op' => 'move', 'docId' => 3, 'path' => '/Archive/Steuer/brief.pdf', 'reason' => 'missing']], $inv['problems']);
		$this->assertSame('/Archive/Inbox/rechnung (2).pdf', $inv['steps'][0]['to']);
	}

	public function testUndoEntryWorksWithUndoPlanner(): void {
		$p = BulkPlan::plan([['op' => 'tag_add', 'tag' => 'N', 'ids' => [1, 2]], ['op' => 'set_type', 'type' => 'tax', 'ids' => [1]], ['op' => 'move', 'folder' => 'S', 'ids' => [1]], ['op' => 'delete', 'confirm' => true, 'ids' => [3]]], $this->docs());
		$this->assertSame('bulk', $p['undo']['kind']);
		$plan = UndoPlanner::plan($p['undo']['entries'], fn ($x) => true);
		$this->assertSame(['untag', 'move', 'fields', 'untag'], array_column($plan['steps'], 'op'));
		$this->assertSame(['type' => 'invoice'], $plan['steps'][2]['set']);
	}

	public function testPlanIsPure(): void {
		$docs = $this->docs();
		BulkPlan::plan([['op' => 'move', 'folder' => 'X'], ['op' => 'tag_add', 'tag' => 'x'], ['op' => 'set_type', 'type' => 'tax']], $docs);
		$this->assertSame($this->docs(), $docs);
	}
}
