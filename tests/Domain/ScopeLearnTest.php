<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\ScopeLearn;
use OCA\Paperflow\Tests\TestCase;

/** phase 2 (issue #30): learning whether a sender's documents belong to the user or to a shared space */
class ScopeLearnTest extends TestCase {
	private function recordN(array $stats, ?string $corr, string $type, ?int $space, int $n): array {
		for ($i = 0; $i < $n; $i++) {
			$stats = ScopeLearn::record($stats, $corr, $type, $space);
		}
		return $stats;
	}

	public function testNoIdeaWithoutSamples(): void {
		$this->assertNull(ScopeLearn::suggest([], 'Stadtwerke', 'invoice'));
		$this->assertNull(ScopeLearn::suggest(ScopeLearn::record([], 'Stadtwerke', 'invoice', 1), 'Stadtwerke', 'invoice'), 'one sample is not yet an idea');
	}

	public function testConfidentAfterThreeSharedFromOneSender(): void {
		$st = $this->recordN([], 'Stadtwerke', 'invoice', 7, 3);
		$s = ScopeLearn::suggest($st, 'Stadtwerke', 'invoice');
		$this->assertSame(7, $s['spaceId']);
		$this->assertTrue($s['confident']);
		$this->assertSame('correspondent', $s['from']);
		$this->assertSame(3, $s['samples']);
	}

	public function testMixedHistoryIsNotConfident(): void {
		$st = $this->recordN([], 'Stadtwerke', 'invoice', 7, 2);
		$st = $this->recordN($st, 'Stadtwerke', 'invoice', null, 2);
		$s = ScopeLearn::suggest($st, 'Stadtwerke', 'invoice');
		$this->assertFalse($s['confident'], '50/50 is a suggestion at most');
		$this->assertSame(0.5, $s['share']);
		$this->assertNull($s['spaceId'], 'ties stay personal');
	}

	public function testSenderBeatsTypeAndTypeFillsTheGap(): void {
		$st = $this->recordN([], 'Stadtwerke', 'invoice', null, 3);
		$st = $this->recordN($st, 'Telekom', 'invoice', 4, 3);
		$s = ScopeLearn::suggest($st, 'Wasserwerke', 'invoice');
		$this->assertSame('type', $s['from'], 'an unknown sender falls back to the type');
		$this->assertNull($s['spaceId'], 'type overall is mostly personal (3:3)');
		$s2 = ScopeLearn::suggest($st, 'Stadtwerke', 'invoice');
		$this->assertSame('correspondent', $s2['from']);
		$this->assertNull($s2['spaceId'], 'this sender is always personal');
		$this->assertTrue($s2['confident']);
	}

	public function testUndoRemovesTheSampleAgain(): void {
		$st = $this->recordN([], 'Stadtwerke', 'invoice', 7, 3);
		$st = ScopeLearn::record($st, 'Stadtwerke', 'invoice', 7, -1);
		$st = ScopeLearn::record($st, 'Stadtwerke', 'invoice', 7, -1);
		$st = ScopeLearn::record($st, 'Stadtwerke', 'invoice', 7, -1);
		$this->assertNull(ScopeLearn::suggest($st, 'Stadtwerke', 'invoice'), 'forgotten again');
		$this->assertSame(ScopeLearn::empty(), $st);
	}

	public function testCaseAndDiacriticsOfTheSenderDoNotMatter(): void {
		$st = $this->recordN([], 'Stadtwerke GmbH', 'invoice', 2, 3);
		$this->assertSame(2, ScopeLearn::suggest($st, 'STADTWERKE GMBH', 'invoice')['spaceId']);
	}

	public function testOnlyTheSenderItselfRoutesWithoutAsking(): void {
		$stats = ScopeLearn::empty();
		for ($i = 0; $i < 5; $i++) {
			$stats = ScopeLearn::record($stats, 'Stadtwerke', 'invoice', 1);
		}
		$this->assertTrue(ScopeLearn::routes(ScopeLearn::suggest($stats, 'Stadtwerke', 'invoice')));
		$new = ScopeLearn::suggest($stats, 'Privat Versicherung', 'invoice');
		$this->assertSame(1, $new['spaceId'], 'still offered as a suggestion');
		$this->assertFalse(ScopeLearn::routes($new), 'a new sender is never shared on the type alone');
		$this->assertFalse(ScopeLearn::routes(null));
	}
}
