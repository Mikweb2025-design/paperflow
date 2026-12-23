<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Tests\TestCase;

/** phase 2 (issue #30): rules belong to a scope and may move a document into a space */
class RulesScopeTest extends TestCase {
	private function rule(array $o = []): array {
		return $o + ['id' => 1, 'name' => '', 'enabled' => true, 'match' => 'all',
			'conditions' => [['field' => 'correspondent', 'op' => 'is', 'value' => 'Stadtwerke']], 'actions' => [['action' => 'tag', 'value' => 'home']]];
	}

	public function testForScopeKeepsScopesApart(): void {
		$personal = $this->rule(['id' => 1]);
		$legacy = $this->rule(['id' => 2]);
		unset($legacy['spaceId']); // rules saved before 0.30 have no spaceId: they are personal
		$home = $this->rule(['id' => 3, 'spaceId' => 7]);
		$all = [$personal, $legacy, $home];
		$this->assertSame([1, 2], array_column(Rules::forScope($all, null), 'id'), 'personal only');
		$this->assertSame([1, 2], array_column(Rules::forScope($all, 0), 'id'), '0 means personal');
		$this->assertSame([3], array_column(Rules::forScope($all, 7), 'id'), 'only this space');
		$this->assertSame([], Rules::forScope($all, 8), 'another space gets nothing');
	}

	public function testSanitizeKeepsSpaceAndScope(): void {
		$r = Rules::sanitize($this->rule(['spaceId' => '7', 'actions' => [['action' => 'space', 'value' => '7'], ['action' => 'tag', 'value' => 'x']]]));
		$this->assertSame(7, $r['spaceId']);
		$this->assertSame([['action' => 'space', 'value' => '7'], ['action' => 'tag', 'value' => 'x']], $r['actions']);
		$this->assertNull(Rules::sanitize($this->rule(['spaceId' => 0]))['spaceId'], '0 is personal');
		$this->assertNull(Rules::sanitize($this->rule(['spaceId' => -3]))['spaceId']);
		$this->assertNull(Rules::sanitize($this->rule(['actions' => [['action' => 'space', 'value' => 'Home']]])), 'a space action needs a numeric id');
	}

	public function testApplyReportsTheSpace(): void {
		$r = $this->rule(['actions' => [['action' => 'space', 'value' => '7']]]);
		$out = Rules::apply([$r], ['correspondent' => 'Stadtwerke', 'type' => 'invoice', 'text' => '']);
		$this->assertSame(7, $out['space']);
		$out2 = Rules::apply([$r], ['correspondent' => 'Telekom', 'type' => 'invoice', 'text' => '']);
		$this->assertNull($out2['space'], 'no match, no move');
	}
}
