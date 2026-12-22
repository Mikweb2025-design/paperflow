<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\TextDiff;
use OCA\Paperflow\Tests\TestCase;

class TextDiffTest extends TestCase {
	private function changes(array $d): array {
		return array_values(array_map(fn ($o) => [$o[0], trim($o[1]), trim($o[2])], array_filter($d['ops'], fn ($o) => $o[0] !== '=')));
	}

	public function testOneNumber(): void {
		$d = TextDiff::diff('Ihr Beitrag beträgt 412,80 € im Jahr.', 'Ihr Beitrag beträgt 447,10 € im Jahr.');
		$this->assertSame([['~', '412,80 €', '447,10 €']], $this->changes($d));
		$this->assertTrue($d['likeness'] > 0.8);
	}

	public function testNoiseIsNoChange(): void {
		$old = "Datum: 12. November 2025\nSeite 1 von 3\nDie Versiche-\nrungssumme bleibt unverändert und die Bedingungen gelten weiter\nfür alle Verträge.\nModernes Wohnen: 5 Zimmer";
		$new = "Datum: 14. November 2026\nDie Versicherungssumme bleibt unverändert und die\nBedingungen gelten weiter für alle Verträge.\nModemes  Wohnen: 5 Zimmer\nSeite 2/4\n- 2 -";
		$this->assertSame([], $this->changes(TextDiff::diff($old, $new, '2025-11-12', '2026-11-14')));
	}

	public function testOtherDatesAndSmallWordsCount(): void {
		$d = TextDiff::diff('Gültig ab 1. Januar 2026. Sie haben keinen Anspruch.', 'Gültig ab 1. Januar 2027. Sie haben einen Anspruch.', '2025-11-12', '2026-11-14');
		$this->assertSame([['~', '1. Januar 2026.', '1. Januar 2027.'], ['~', 'keinen', 'einen']], $this->changes($d));
	}

	public function testDigitsAreExact(): void {
		$this->assertCount(1, $this->changes(TextDiff::diff('Tarif 80', 'Tarif 60')));
		$this->assertCount(1, $this->changes(TextDiff::diff('Zahl 1 234 hier', 'Zahl 12 34 hier')));
		$this->assertSame([], $this->changes(TextDiff::diff('Ihre Vertrags nummer hier', 'Ihre Vertragsnummer hier')), 'a word split by the scanner');
	}

	public function testAddedAndRemovedSentences(): void {
		$d = TextDiff::diff("Erster Absatz bleibt.\nDieser Satz fällt weg.\nLetzter Absatz bleibt.", "Erster Absatz bleibt.\nLetzter Absatz bleibt.\nNeu ist dieser Hinweis.");
		$this->assertSame([['-', 'Dieser Satz fällt weg.', ''], ['+', '', 'Neu ist dieser Hinweis.']], $this->changes($d));
	}

	public function testEmptyAndUnlike(): void {
		$this->assertSame([], TextDiff::diff('', '')['ops']);
		$this->assertSame(0.0, TextDiff::diff('', '')['likeness']);
		$this->assertSame([['+', '', 'Hallo Welt']], $this->changes(TextDiff::diff('', 'Hallo Welt')));
		$this->assertSame(0.0, TextDiff::diff('Apfel Birne Kirsche', 'Auto Haus Garten')['likeness']);
	}

	public function testLongTextsStayFastAndExact(): void {
		$a = [];
		mt_srand(7);
		for ($i = 0; $i < 5000; $i++) {
			$a[] = 'wort' . chr(97 + mt_rand(0, 25)) . chr(97 + mt_rand(0, 25)) . ($i % 12 === 11 ? "\n" : '');
		}
		$b = $a;
		$b[100] = 'geändert';
		$b[4000] = 'ersetzt';
		array_splice($b, 2500, 3);
		$t = microtime(true);
		$d = TextDiff::diff(implode(' ', $a), implode(' ', $b));
		$this->assertTrue(microtime(true) - $t < 3, 'seconds: ' . round(microtime(true) - $t, 2));
		$this->assertTrue($d['removed'] >= 5 && $d['removed'] <= 9 && $d['added'] <= 6, json_encode([$d['removed'], $d['added']]));
		$this->assertTrue(TextDiff::diff(str_repeat('gleich ', 7000), 'gleich')['cut'], 'cut texts say so');
	}
}
