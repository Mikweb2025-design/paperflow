<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Fuzzy;
use OCA\Paperflow\Tests\TestCase;

class FuzzyTest extends TestCase {
	/** the vectors of docs/dev/archive-domain.md: [query, text, score, ranges of the first field] (shared with the JS port) */
	private const VECTORS = [
		['tel', 'Telekom', 9.0, [[0, 3]]],
		['tel', 'Telekom Deutschland GmbH', 8.97, [[0, 3]]],
		['tdg', 'Telekom Deutschland GmbH', 7.27, [[0, 1], [8, 9], [20, 21]]],
		['telekom', 'Telekom', 24.0, [[0, 7]]],
		['telekom', 'Deutsche Telekom AG', 17.53, [[9, 16]]],
		['dtag', 'Deutsche Telekom AG', 9.98, [[0, 1], [9, 10], [17, 19]]],
		['mueller', 'Müller GmbH', 18.99, [[0, 6]]],
		['muller', 'Mueller', 14.4, [[0, 2], [3, 7]]],
		['strasse', 'Hauptstraße 5', 15.74, [[5, 11]]],
		['abc', 'abc', 14.0, [[0, 3]]],
		['abc', 'a-b-c', 8.8, [[0, 1], [2, 3], [4, 5]]],
		['abc', 'xabcx', 5.95, [[1, 4]]],
		['abc', 'a1b2c', 4.8, [[0, 1], [2, 3], [4, 5]]],
		['rechnung 2025', 'Rechnung 03/2025', 27.48, [[0, 8], [12, 16]]],
		['1.099,00', 'Betrag 1.099,00 EUR', 9.0, [[7, 15]]],
		['1099,00', 'Betrag 1.099,00 EUR', 9.0, [[7, 15]]],
		['10.12.2024', 'Frist 2024-12-10', 9.0, [[6, 16]]],
		['10.12.24', 'Datum 10.12.2024', 9.0, [[6, 16]]],
		['12345', 'RE-2025-12345', 5.0, [[8, 13]]],
		['citta', 'Città di Roma', 13.99, [[0, 5]]],
		['ae', 'Ärzte', 6.5, [[0, 1]]],
	];

	public function testVectors(): void {
		foreach (self::VECTORS as [$q, $t, $score, $ranges]) {
			$m = Fuzzy::match($q, [$t]);
			$this->assertTrue($m !== null, "$q | $t");
			$this->assertNear($score, $m['score'], 0.0001, "$q | $t");
			$this->assertSame($ranges, $m['ranges'][0], "$q | $t ranges");
		}
	}

	public function testNoMatch(): void {
		$this->assertNull(Fuzzy::score('xyz', 'abc'));
		$this->assertNull(Fuzzy::score('ba', 'abc'), 'order matters');
		$this->assertNull(Fuzzy::score('2025', 'Rechnung 10.12.2024'), 'a year is not a substring of another number');
		$this->assertNull(Fuzzy::score('telekom 2026', 'Telekom 2025'), 'every token must match');
		$this->assertNull(Fuzzy::score('10.12.2024', 'Frist 11.12.2024'));
	}

	public function testEmptyQueryMatchesEverything(): void {
		$this->assertSame(0.0, Fuzzy::score('', 'abc'));
		$this->assertSame(0.0, Fuzzy::score('   ', 'abc'));
		$r = Fuzzy::rank('', ['b', 'a', 'c'], '', 2);
		$this->assertSame(['b', 'a'], array_column($r, 'item'), 'original order, limited');
	}

	public function testBonusesOrderResults(): void {
		$s = fn (string $t) => Fuzzy::score('tel', $t);
		$this->assertTrue($s('Telekom') > $s('Deutsche Telekom'), 'prefix beats word start');
		$this->assertTrue($s('Deutsche Telekom') > $s('Hotel Berlin'), 'word start beats inside a word');
		$this->assertTrue(Fuzzy::score('abc', 'abcx') > Fuzzy::score('abc', 'a-b-c'), 'consecutive beats scattered');
		$this->assertTrue(Fuzzy::score('telekom', 'Telekom') > Fuzzy::score('telekom', 'Telekom Deutschland'), 'exact beats longer');
	}

	public function testFoldingGermanItalianAndCase(): void {
		$this->assertTrue(Fuzzy::score('muller', 'MÜLLER') !== null);
		$this->assertTrue(Fuzzy::score('mueller', 'Müller') !== null, 'ue reads as ü');
		$this->assertTrue(Fuzzy::score('strasse', 'Hauptstraße') !== null);
		$this->assertTrue(Fuzzy::score('citta', 'CITTÀ') !== null);
		$this->assertTrue(Fuzzy::score('perche', 'Perché') !== null);
		$this->assertSame('strasse', Fuzzy::fold('Straße'));
		$this->assertSame('cafe a', Fuzzy::fold('Café À'));
	}

	public function testRangesAreInOriginalText(): void {
		$m = Fuzzy::match('strasse', ['Hauptstraße 5']);
		$this->assertSame([[5, 11]], $m['ranges'][0], 'ß is one character of the original');
		$m = Fuzzy::match('mueller', ['Dr. Müller']);
		$this->assertSame([[4, 10]], $m['ranges'][0]);
		$m = Fuzzy::match('tel rech', ['Telekom Rechnung']);
		$this->assertSame([[0, 3], [8, 12]], $m['ranges'][0]);
	}

	public function testTokenKinds(): void {
		$k = array_column(Fuzzy::tokens('telekom 2025 1.099,00 10.12.2024 12345 2024-12-10 31.02.2025'), 'kind');
		$this->assertSame(['text', 'year', 'amount', 'date', 'number', 'date', 'text'], $k, '31.02.2025 is no date and no amount');
		$t = Fuzzy::tokens('1.099,00 10.12.24');
		$this->assertSame(109900, $t[0]['value']);
		$this->assertSame('2024-12-10', $t[1]['value']);
		$this->assertCount(Fuzzy::MAX_TOKENS, Fuzzy::tokens('a b c d e f g h i j k'));
	}

	public function testAmountDateAndYearRecognition(): void {
		$this->assertTrue(Fuzzy::score('1.099,00', 'Gesamt 1.099,00 EUR') !== null);
		$this->assertTrue(Fuzzy::score('1099,00', 'Total 1,099.00 USD') !== null, 'same cents in the other notation');
		$this->assertNull(Fuzzy::score('1.099,01', 'Gesamt 1.099,00 EUR'));
		$this->assertTrue(Fuzzy::score('10.12.2024', 'vom 10/12/2024') !== null);
		$this->assertTrue(Fuzzy::score('2025', 'RE 20250042') === null, 'adjacent digit');
		$this->assertTrue(Fuzzy::score('2025', 'Rechnung 2025') !== null);
		$this->assertTrue(Fuzzy::score('2025', 'Datum 2025-03-01') !== null);
		$this->assertTrue(Fuzzy::score('0042', 'RE 2025-0042') !== null, 'invoice number');
		$this->assertTrue(Fuzzy::score('10,12', 'Frist 10.12.2024') === null, 'an amount is not taken out of a date');
	}

	public function testMultiTokenAcrossFields(): void {
		$doc = ['Telekom Deutschland GmbH', 'Rechnung Nr. 5', '2025-03-01', '1.099,00'];
		$m = Fuzzy::match('telekom 2025 rechnung', $doc);
		$this->assertTrue($m !== null);
		$this->assertSame([[0, 7]], $m['ranges'][0]);
		$this->assertSame([[0, 8]], $m['ranges'][1]);
		$this->assertSame([[0, 4]], $m['ranges'][2]);
		$this->assertTrue(Fuzzy::match('telekom 1.099,00 03.2025', $doc) === null);
		$this->assertTrue(Fuzzy::match('rechnung telekom', $doc) !== null, 'token order is free');
	}

	public function testFieldWeights(): void {
		$first = Fuzzy::match('telekom', ['Telekom', 'x']);
		$second = Fuzzy::match('telekom', ['x', 'Telekom']);
		$this->assertTrue($first['score'] > $second['score']);
		$this->assertNear(24.0 * 0.9, $second['score'], 0.01);
		$this->assertSame([1 => [[0, 7]]], $second['ranges']);
	}

	public function testRankStableAndLimit(): void {
		$c = [['n' => 'Telekom Shop'], ['n' => 'Telekom Shop'], ['n' => 'Telekom'], ['n' => 'Vodafone'], ['n' => 'Hotel Kom']];
		$r = Fuzzy::rank('telekom', $c, 'n');
		$this->assertSame([2, 0, 1], array_column($r, 'index'), 'best first, equal scores keep the original order');
		$this->assertCount(2, Fuzzy::rank('telekom', $c, 'n', 2));
		$r = Fuzzy::rank('rech', [['a' => 'x', 'b' => 'Rechnung'], ['a' => 'rechnung', 'b' => 'y']], fn ($d) => [$d['a'], $d['b']]);
		$this->assertSame([1, 0], array_column($r, 'index'), 'first field counts more');
		$this->assertSame(['Telekom'], array_column(Fuzzy::rank('tele', ['Telekom', 'Vodafone']), 'item'));
	}

	public function testLongTextsAreCapped(): void {
		$long = str_repeat('x', 300) . ' telekom';
		$this->assertNull(Fuzzy::score('telekom', $long), 'only the first 256 characters are searched');
		$this->assertTrue(Fuzzy::score('xxxx', $long) !== null);
	}

	public function testGapWindowBoundary(): void {
		// 10 and 11 skipped characters cost the same (the gap penalty is capped), the scan must not lose the far candidate
		$a = Fuzzy::score('ab', 'a' . str_repeat('-', 10) . 'b');
		$b = Fuzzy::score('ab', 'a' . str_repeat('-', 11) . 'b');
		$c = Fuzzy::score('ab', 'a' . str_repeat('-', 30) . 'b');
		$this->assertTrue($a !== null && $b !== null && $c !== null);
		$this->assertTrue($a >= $b && $b >= $c);
	}
}
