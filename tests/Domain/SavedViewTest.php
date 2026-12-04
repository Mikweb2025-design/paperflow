<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\SavedView;
use OCA\Paperflow\Tests\TestCase;

class SavedViewTest extends TestCase {
	private function good(array $over = []): array {
		return array_replace_recursive(['name' => 'Offene Rechnungen', 'icon' => 'euro', 'color' => 'red',
			'filters' => ['types' => ['invoice'], 'paid' => false, 'status' => ['filed']], 'sort' => ['by' => 'due', 'dir' => 'asc']], $over);
	}

	private function codes(array $list): array {
		return array_map(fn ($e) => $e['path'] . ':' . $e['code'], $list);
	}

	public function testValidViewRoundTrips(): void {
		$r = SavedView::normalize($this->good());
		$this->assertTrue($r['ok']);
		$this->assertSame([], $r['errors']);
		$this->assertSame([], $r['warnings']);
		$this->assertSame('Offene Rechnungen', $r['view']['name']);
		$this->assertSame($r['view'], SavedView::normalize($r['view'])['view'], 'idempotent');
	}

	public function testNameRules(): void {
		$r = SavedView::normalize($this->good(['name' => '  Steuer    2025  ']));
		$this->assertSame('Steuer 2025', $r['view']['name'], 'trimmed, spaces collapsed');
		$this->assertTrue(SavedView::normalize($this->good(['name' => str_repeat('ä', 40)]))['ok'], '40 characters, not bytes');
		foreach (['', '   ', str_repeat('x', 41), '<script>alert(1)</script>', '<b>x</b>', 'a"onerror=alert(1)', 'onclick=alert(1)', 'javascript:alert(1)', 'x&#60;y', '&lt;b', '`x`', '${x}', '{{x}}', "a\nb", "a\u{202E}b", "a\0b", 'a\\b', 'data:text/html,x'] as $bad) {
			$r = SavedView::normalize($this->good(['name' => $bad]));
			$this->assertFalse($r['ok'], json_encode($bad));
			$this->assertNull($r['view']);
			$this->assertSame('name', $r['errors'][0]['path']);
		}
		foreach (['Müller & Söhne', 'Rechnungen 2025/26', "Dante's Café", 'Fatture (aperte)', '100% sicher'] as $ok) {
			$this->assertTrue(SavedView::normalize($this->good(['name' => $ok]))['ok'], $ok);
		}
		$this->assertFalse(SavedView::normalize(['icon' => 'euro'])['ok']);
		$this->assertFalse(SavedView::normalize(['name' => ['x']])['ok']);
		$this->assertFalse(SavedView::normalize('nope')['ok']);
		$this->assertSame(['name:name_required'], $this->codes(SavedView::validate(['name' => ''])));
	}

	public function testIconAndColor(): void {
		$r = SavedView::normalize($this->good(['icon' => 'rocket', 'color' => 'neon']));
		$this->assertTrue($r['ok']);
		$this->assertSame('filter', $r['view']['icon']);
		$this->assertSame('blue', $r['view']['color']);
		$this->assertSame(['icon:unknown_icon', 'color:invalid_color'], $this->codes($r['warnings']));
		$this->assertSame('#aa55cc', SavedView::normalize($this->good(['color' => '#A5C']))['view']['color']);
		$this->assertSame('#336699', SavedView::normalize($this->good(['color' => '#336699']))['view']['color']);
		foreach (['#12', '#gggggg', 'red;x', 'url(x)', '#1234567', 7] as $bad) {
			$this->assertSame('blue', SavedView::normalize($this->good(['color' => $bad]))['view']['color'], json_encode($bad));
		}
		foreach (SavedView::ICONS as $i) {
			$this->assertSame($i, SavedView::normalize($this->good(['icon' => $i]))['view']['icon']);
		}
	}

	public function testFiltersNormalised(): void {
		$r = SavedView::normalize(['name' => 'x', 'filters' => [
			'q' => "  telekom \n 2025 ", 'types' => ['tax', 'invoice', 'tax', 'bogus'], 'correspondents' => ['Telekom', 'telekom', '  Vodafone  ', ''], 'tags' => ['b', 'A', 'a'],
			'year' => '2025', 'from' => '2025-12-31', 'to' => '2025-01-01', 'min' => '5000', 'max' => 100, 'status' => ['review', 'filed', 'nope'], 'paid' => 'false', 'hasDeadline' => 1,
			'evil' => 'x', '__proto__' => 'y']]);
		$f = $r['view']['filters'];
		$this->assertSame('telekom 2025', $f['q']);
		$this->assertSame(['invoice', 'tax'], $f['types'], 'deduplicated, unknown dropped, sorted');
		$this->assertSame(['Telekom', 'Vodafone'], $f['correspondents'], 'case-insensitive dedupe keeps the first spelling');
		$this->assertSame(['A', 'b'], $f['tags'], 'first spelling wins, sorted');
		$this->assertSame(2025, $f['year']);
		$this->assertSame(['2025-01-01', '2025-12-31'], [$f['from'], $f['to']], 'swapped');
		$this->assertSame([100, 5000], [$f['min'], $f['max']], 'swapped');
		$this->assertSame(['filed', 'review'], $f['status']);
		$this->assertFalse($f['paid']);
		$this->assertTrue($f['hasDeadline']);
		$this->assertFalse(isset($f['evil']));
		$this->assertContains('filters.evil:unknown_key_dropped', $this->codes($r['warnings']));
		$this->assertContains('filters.from:swapped', $this->codes($r['warnings']));
	}

	public function testBadFilterValuesAreDropped(): void {
		$r = SavedView::normalize(['name' => 'x', 'filters' => ['year' => 1800, 'from' => '2025-02-30', 'to' => 'tomorrow', 'min' => -5, 'max' => 'abc', 'paid' => 'maybe', 'q' => ['x'], 'types' => 'invoice']]);
		$this->assertSame(['types' => ['invoice']], $r['view']['filters'], 'a lone string is a one item list');
		$this->assertTrue(count($r['warnings']) >= 7);
		$this->assertFalse(SavedView::normalize(['name' => 'x', 'filters' => 'q=1'])['ok']);
		$big = SavedView::normalize(['name' => 'x', 'filters' => ['max' => PHP_INT_MAX]]);
		$this->assertSame(SavedView::MAX_CENTS, $big['view']['filters']['max'], 'clamped');
		$many = SavedView::normalize(['name' => 'x', 'filters' => ['tags' => array_map(fn ($i) => "t$i", range(1, 40))]]);
		$this->assertCount(SavedView::MAX_LIST, $many['view']['filters']['tags']);
		$this->assertSame(200, mb_strlen(SavedView::normalize(['name' => 'x', 'filters' => ['q' => str_repeat('a', 500)]])['view']['filters']['q']));
		$this->assertFalse(isset(SavedView::normalize(['name' => 'x', 'filters' => ['tags' => ['<b>', 'a,b']]])['view']['filters']['tags']), 'bad tags dropped');
	}

	public function testSortDefaultsAndUnknownKeys(): void {
		$r = SavedView::normalize(['name' => 'x', 'sort' => ['by' => 'hack', 'dir' => 'sideways'], 'extra' => 1, 'id' => 'a b']);
		$this->assertSame(['by' => 'date', 'dir' => 'desc'], $r['view']['sort']);
		$this->assertFalse(isset($r['view']['extra']));
		$this->assertFalse(isset($r['view']['id']), 'invalid id dropped');
		$this->assertSame('abc_12-3', SavedView::normalize(['name' => 'x', 'id' => 'abc_12-3'])['view']['id']);
		$this->assertSame(['by' => 'date', 'dir' => 'desc'], SavedView::normalize(['name' => 'x'])['view']['sort']);
	}

	public function testStableJson(): void {
		$a = ['name' => 'V', 'sort' => ['dir' => 'asc', 'by' => 'amount'], 'filters' => ['status' => ['review', 'filed'], 'types' => ['tax', 'invoice'], 'q' => 'x'], 'color' => 'red', 'icon' => 'tag'];
		$b = ['icon' => 'tag', 'color' => 'RED', 'filters' => ['q' => ' x ', 'types' => ['invoice', 'tax'], 'status' => ['filed', 'review']], 'name' => ' V ', 'sort' => ['by' => 'amount', 'dir' => 'asc']];
		$this->assertSame(SavedView::toJson($a), SavedView::toJson($b));
		$this->assertSame('{"name":"V","icon":"tag","color":"red","filters":{"q":"x","types":["invoice","tax"],"status":["filed","review"]},"sort":{"by":"amount","dir":"asc"}}', SavedView::toJson($a));
		$this->assertSame('{"name":"Leer","icon":"filter","color":"blue","filters":{},"sort":{"by":"date","dir":"desc"}}', SavedView::toJson(['name' => 'Leer']));
		$this->assertStringContainsString('"name":"Müller"', SavedView::toJson(['name' => 'Müller']), 'no \\u escapes');
		$this->assertSame(SavedView::signature($a), SavedView::signature($b + ['name' => 'Other']), 'the signature ignores name and icon');
		$this->assertTrue(SavedView::signature($a) !== SavedView::signature(['sort' => ['by' => 'date']] + $a));
	}

	public function testToQuery(): void {
		$q = SavedView::toQuery($this->good(['filters' => ['q' => 'telekom', 'year' => 2025, 'min' => 1000, 'max' => 9900, 'correspondents' => ['Telekom']]]));
		$this->assertSame(['q' => 'telekom', 'type' => 'invoice', 'correspondent' => 'Telekom', 'year' => '2025', 'min' => '1000', 'max' => '9900', 'status' => 'filed', 'paid' => '0', 'sort' => 'due', 'dir' => 'asc'], $q);
		$q = SavedView::toQuery(['name' => 'x', 'filters' => ['types' => ['tax', 'invoice'], 'tags' => ['a', 'b'], 'from' => '2025-01-01', 'to' => '2025-12-31', 'hasDeadline' => true, 'status' => ['review', 'filed']]]);
		$this->assertSame(['invoice', 'tax'], $q['types']);
		$this->assertFalse(isset($q['type']));
		$this->assertSame(['a', 'b'], $q['tags']);
		$this->assertSame('1', $q['deadline']);
		$this->assertSame('filed,review', $q['status']);
		$this->assertSame('q=M%C3%BCller%20%26%20Co&sort=date&dir=desc', SavedView::toQueryString(['name' => 'x', 'filters' => ['q' => 'Müller & Co']]));
		$qs = SavedView::toQueryString(['name' => 'x', 'filters' => ['tags' => ['a', 'b']]]);
		$this->assertSame('tags%5B0%5D=a&tags%5B1%5D=b&sort=date&dir=desc', $qs);
		parse_str($qs, $back);
		$this->assertSame(['a', 'b'], $back['tags']);
	}

	public function testUnsupportedByCurrentApi(): void {
		$this->assertSame([], SavedView::unsupportedByApi(['name' => 'x', 'filters' => ['q' => 'a', 'types' => ['invoice'], 'year' => 2025, 'status' => ['filed']]]));
		$u = SavedView::unsupportedByApi($this->good(['filters' => ['types' => ['invoice', 'tax'], 'from' => '2025-01-01']]));
		$this->assertSame(['types', 'from', 'paid', 'sort'], $u);
	}

	public function testListLimits(): void {
		$list = [];
		for ($i = 1; $i <= 32; $i++) {
			$list[] = ['name' => "Ansicht $i"];
		}
		$r = SavedView::normalizeList($list);
		$this->assertCount(30, $r['views']);
		$this->assertSame(['too_many_views', 'too_many_views'], array_column($r['errors'], 'code'));
		$r = SavedView::normalizeList([['name' => 'A'], ['name' => 'a'], ['name' => '<x>'], ['name' => 'B'], 'junk']);
		$this->assertSame(['A', 'B'], array_column($r['views'], 'name'));
		$this->assertSame([['index' => 1, 'path' => 'name', 'code' => 'duplicate_name'], ['index' => 2, 'path' => 'name', 'code' => 'name_unsafe'], ['index' => 4, 'path' => '', 'code' => 'not_an_object']], $r['errors']);
		$this->assertSame(['views' => [], 'errors' => []], SavedView::normalizeList('x'));
	}
}
