<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Autopilot;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Tests\TestCase;

class AutopilotTest extends TestCase {
	private function doc(array $o = []): array {
		return $o + ['status' => 'review', 'type' => 'invoice', 'error' => null, 'dupOf' => null, 'fields' => []];
	}

	private function res(array $o = []): array {
		return $o + ['caseId' => null, 'task' => null, 'autofile' => null];
	}

	public function testNothingHappensWithoutRulesOrFullLevel(): void {
		$p = Autopilot::plan($this->doc(), $this->res(), false, [1], [], true);
		$this->assertFalse(Autopilot::acts($p));
	}

	public function testFullLevelFilesReadableDocumentsOfAKnownType(): void {
		$this->assertTrue(Autopilot::plan($this->doc(), $this->res(), true, [], [], true)['file']);
		$this->assertFalse(Autopilot::plan($this->doc(['type' => 'other']), $this->res(), true, [], [], true)['file'], 'type unknown: stays in review');
		$this->assertFalse(Autopilot::plan($this->doc(), $this->res(), true, [], [], false)['file'], 'no text: stays in review');
	}

	public function testReviewRuleKeepsTheDocumentEvenInFullMode(): void {
		$this->assertFalse(Autopilot::plan($this->doc(), $this->res(['autofile' => false]), true, [], [], true)['file']);
	}

	public function testFileRuleFilesEvenWithoutFullLevel(): void {
		$this->assertTrue(Autopilot::plan($this->doc(['type' => 'other']), $this->res(['autofile' => true]), false, [], [], false)['file']);
	}

	public function testDuplicatesStacksErrorsAndFiledDocumentsAreNeverTouched(): void {
		foreach ([['dupOf' => 5], ['fields' => ['stack' => ['pages' => 4]]], ['fields' => ['duplicate' => ['id' => 5]]]] as $o) {
			$p = Autopilot::plan($this->doc($o), $this->res(['autofile' => true]), true, [], [], true);
			$this->assertFalse($p['file']);
			$this->assertSame(['blocked'], $p['skipped']);
		}
		$this->assertFalse(Autopilot::acts(Autopilot::plan($this->doc(['error' => 'boom']), $this->res(['autofile' => true, 'caseId' => 1]), true, [1], [], true)));
		$this->assertFalse(Autopilot::acts(Autopilot::plan($this->doc(['status' => 'filed']), $this->res(['autofile' => true, 'caseId' => 1]), true, [1], [], true)));
	}

	public function testCaseAssignmentNeedsTheCaseToExist(): void {
		$p = Autopilot::plan($this->doc(), $this->res(['caseId' => 7]), false, [1, 2], [], true);
		$this->assertSame(null, $p['case']);
		$this->assertSame(['case_missing'], $p['skipped']);
		$this->assertSame(2, Autopilot::plan($this->doc(), $this->res(['caseId' => 2]), false, [1, 2], [], true)['case']);
	}

	public function testTaskNeedsACaseAndIsNotCreatedTwice(): void {
		$t = ['label' => 'Pay the invoice', 'due' => '2026-12-31'];
		$alone = Autopilot::plan($this->doc(), $this->res(['task' => $t]), false, [1], [], true);
		$this->assertSame(null, $alone['task']);
		$this->assertSame(['task_without_case'], $alone['skipped']);
		$ok = Autopilot::plan($this->doc(), $this->res(['task' => $t, 'caseId' => 1]), false, [1], [], true);
		$this->assertSame($t, $ok['task']);
		$dup = Autopilot::plan($this->doc(), $this->res(['task' => $t, 'caseId' => 1]), false, [1], [1 => ['pay the invoice']], true);
		$this->assertSame(null, $dup['task']);
		$this->assertSame(['task_exists'], $dup['skipped']);
		$this->assertTrue($dup['case'] === 1 && Autopilot::acts($dup), 'the document still joins the case');
	}

	public function testRuleActionsCaseAndTaskAreCleaned(): void {
		$r = Rules::sanitize(['conditions' => [['field' => 'correspondent', 'op' => 'contains', 'value' => 'Stadtwerke']], 'actions' => [
			['action' => 'case', 'value' => '12'], ['action' => 'case', 'value' => 'abc'], ['action' => 'task', 'value' => 'Pay | 2026-12-31'],
			['action' => 'task', 'value' => 'No date | 2026-13-45'], ['action' => 'task', 'value' => '  '],
		]], []);
		$this->assertTrue($r !== null);
		$acts = array_map(fn ($a) => $a['action'] . '=' . $a['value'], $r['actions']);
		$this->assertSame(['case=12', 'task=Pay|2026-12-31', 'task=No date'], $acts);
	}

	public function testRulesApplyCarriesCaseAndTask(): void {
		$rule = Rules::sanitize(['conditions' => [['field' => 'correspondent', 'op' => 'contains', 'value' => 'Stadtwerke']], 'actions' => [['action' => 'case', 'value' => '3'], ['action' => 'task', 'value' => 'Check meter|2027-01-15']]], []);
		$hit = Rules::apply([$rule], ['correspondent' => 'Stadtwerke Nord', 'type' => 'invoice']);
		$this->assertSame(3, $hit['caseId']);
		$this->assertSame(['label' => 'Check meter', 'due' => '2027-01-15'], $hit['task']);
		$miss = Rules::apply([$rule], ['correspondent' => 'Other', 'type' => 'invoice']);
		$this->assertSame(null, $miss['caseId']);
		$this->assertSame(null, $miss['task']);
	}
}
