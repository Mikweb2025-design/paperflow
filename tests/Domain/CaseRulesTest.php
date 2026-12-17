<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CaseRules;
use OCA\Paperflow\Tests\TestCase;

class CaseRulesTest extends TestCase {
	private function bad(callable $fn): array {
		try {
			$fn();
		} catch (\InvalidArgumentException $e) {
			return explode(',', $e->getMessage());
		}
		return [];
	}

	public function testTextIsPlainAndBounded(): void {
		$this->assertSame('a b', CaseRules::text("  a \t\n  b  ", 50));
		$this->assertSame('', CaseRules::text(null, 10));
		$this->assertSame('', CaseRules::text(['x'], 10));
		$this->assertSame(10, mb_strlen(CaseRules::text(str_repeat('ä', 500), 10)));
		$this->assertSame("a\nb", CaseRules::text("a\r\nb\0\x07", 20, true));
		$this->assertSame("a\n\nb", CaseRules::text("a\n\n\n\n\nb", 20, true));
		// markup stays text (it is escaped on output), control characters never survive
		$this->assertSame('<script>alert(1)</script>', CaseRules::text('<script>alert(1)</script>', 100));
		$this->assertTrue(mb_check_encoding(CaseRules::text("bad \xC3\x28 utf8", 50), 'UTF-8'));
		// four byte characters count as one character, not as four bytes
		$this->assertSame(3, mb_strlen(CaseRules::text('😀😀😀😀😀', 3)));
	}

	public function testDates(): void {
		$this->assertSame('2027-02-28', CaseRules::date('2027-02-28'));
		$this->assertNull(CaseRules::date('2027-02-29'));
		$this->assertNull(CaseRules::date('2027-13-01'));
		$this->assertNull(CaseRules::date('1899-01-01'));
		$this->assertNull(CaseRules::date('2101-01-01'));
		$this->assertNull(CaseRules::date('27-02-2027'));
		$this->assertNull(CaseRules::date("2027-02-01\n"));
		$this->assertNull(CaseRules::date(20270201));
		$this->assertNull(CaseRules::date(null));
	}

	public function testCaseInput(): void {
		$c = CaseRules::caseInput(['title' => '  Umzug  <b>Berlin</b> ', 'color' => 'blue', 'icon' => 'home', 'start' => '2027-03-01', 'note' => "x\ny"], true);
		$this->assertSame('Umzug <b>Berlin</b>', $c['title']);
		$this->assertSame('2027-03-01', $c['start_date']);
		$this->assertSame("x\ny", $c['note']);
		$this->assertSame(['title'], $this->bad(fn () => CaseRules::caseInput(['title' => '   '], true)));
		$this->assertSame(['title'], $this->bad(fn () => CaseRules::caseInput([], true)));
		$this->assertSame(['color', 'icon', 'start'], $this->bad(fn () => CaseRules::caseInput(['title' => 'x', 'color' => 'neon', 'icon' => '../x', 'start' => '2027-02-30'], true)));
		$this->assertSame([], CaseRules::caseInput([], false));
		$this->assertSame(['title'], $this->bad(fn () => CaseRules::caseInput(['title' => ''], false)));
		$this->assertSame(CaseRules::MAX_TITLE, mb_strlen(CaseRules::caseInput(['title' => str_repeat('x', 5000)], true)['title']));
		$this->assertSame(CaseRules::MAX_NOTE, mb_strlen(CaseRules::caseInput(['title' => 'x', 'note' => str_repeat('y', 99999)], true)['note']));
		// an empty start date clears it
		$this->assertNull(CaseRules::caseInput(['start' => ''], false)['start_date']);
		$this->assertSame(['color'], $this->bad(fn () => CaseRules::caseInput(['title' => 'x', 'color' => ['blue']], true)));
	}

	public function testItemInput(): void {
		$types = ['invoice', 'contract', 'c3'];
		$i = CaseRules::itemInput(['label' => 'Lease', 'kind' => 'document', 'type' => 'contract', 'keywords' => 'Mietvertrag, LEASE ,, lease', 'amount' => 120000, 'due' => '2027-03-01'], true, $types);
		$this->assertSame('contract', $i['type_key']);
		$this->assertSame('mietvertrag,lease', $i['keywords']);
		$this->assertSame(120000, $i['amount']);
		$this->assertSame('2027-03-01', $i['due_date']);
		$this->assertSame(['label'], $this->bad(fn () => CaseRules::itemInput(['label' => ' '], true, $types)));
		$this->assertSame(['kind'], $this->bad(fn () => CaseRules::itemInput(['label' => 'x', 'kind' => 'evil'], true, $types)));
		$this->assertSame(['type'], $this->bad(fn () => CaseRules::itemInput(['label' => 'x', 'type' => 'nonsense'], true, $types)));
		$this->assertSame(['amount'], $this->bad(fn () => CaseRules::itemInput(['label' => 'x', 'amount' => -5], true, $types)));
		$this->assertSame(['amount'], $this->bad(fn () => CaseRules::itemInput(['label' => 'x', 'amount' => '12'], true, $types)));
		$this->assertSame(['due'], $this->bad(fn () => CaseRules::itemInput(['label' => 'x', 'due' => 'tomorrow'], true, $types)));
		$this->assertNull(CaseRules::itemInput(['type' => ''], false, $types)['type_key']);
		$this->assertSame(1, CaseRules::itemInput(['done' => true], false, $types)['done']);
		$this->assertTrue(mb_strlen(CaseRules::keywords(str_repeat('abcdef,', 100))) <= CaseRules::MAX_KEYWORDS);
	}

	public function testEventInput(): void {
		$e = CaseRules::eventInput(['text' => " called the insurer\n", 'date' => '2027-01-05']);
		$this->assertSame('called the insurer', $e['body']);
		$this->assertSame('2027-01-05', $e['event_date']);
		$this->assertSame(['text'], $this->bad(fn () => CaseRules::eventInput(['text' => ''])));
		$this->assertSame(['text', 'date'], $this->bad(fn () => CaseRules::eventInput(['text' => '', 'date' => 'x'])));
		$this->assertNull(CaseRules::eventInput(['text' => 'x'])['event_date']);
		$this->assertSame(CaseRules::MAX_EVENT, mb_strlen(CaseRules::eventInput(['text' => str_repeat('z', 9000)])['body']));
	}

	public function testIdsRejectForgedValues(): void {
		$this->assertSame([5, 7], CaseRules::ids([5, '7', 5]));
		$this->assertSame([], CaseRules::ids([0, -3, 'abc', '1e3', 1.5, null, [1], '9999999999999999999', true]));
		$this->assertSame([], CaseRules::ids('5'));
		$this->assertSame(2, count(CaseRules::ids(range(1, 50), 2)));
	}

	public function testProgressAndDeadlines(): void {
		$items = [
			['id' => 1, 'kind' => 'document', 'label' => 'A', 'docId' => 9, 'done' => false, 'due' => '2027-02-01'],
			['id' => 2, 'kind' => 'document', 'label' => 'B', 'docId' => null, 'done' => false, 'due' => '2027-03-01'],
			['id' => 3, 'kind' => 'task', 'label' => 'C', 'docId' => null, 'done' => true, 'due' => '2027-01-01'],
			['id' => 4, 'kind' => 'task', 'label' => 'D', 'docId' => null, 'done' => false, 'due' => '2027-01-15'],
			['id' => 5, 'kind' => 'document', 'label' => 'E', 'docId' => null, 'done' => true, 'due' => '2027-04-01'],
			['id' => 6, 'kind' => 'task', 'label' => 'F', 'docId' => null, 'done' => false, 'due' => null],
		];
		$this->assertSame([3, 6], CaseRules::progress($items));
		$case = ['id' => 7, 'title' => 'T', 'status' => 'open'];
		$dl = CaseRules::deadlines($case, $items);
		$this->assertSame([4, 2], array_column($dl, 'itemId'), 'only open items with a date, oldest first (filled slot, ticked and undated ones are gone)');
		$this->assertSame([], CaseRules::deadlines(['status' => 'done'] + $case, $items), 'a closed case has no deadlines');
	}
}
