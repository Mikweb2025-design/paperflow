<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\PdfEvidence;
use OCA\Paperflow\Tests\TestCase;

/** PR #11: text lines with their rectangles, from poppler output and from the browser. */
class PdfEvidenceTest extends TestCase {
	private const XHTML = '<?xml version="1.0" encoding="UTF-8"?><doc><page width="200.0" height="400.0">'
		. '<flow><block><line xMin="20.0" yMin="40.0" xMax="100.0" yMax="60.0"><word>Total</word><word>86,35</word></line>'
		. '<line xMin="10.0" yMin="10.0" xMax="10.0" yMax="20.0"><word>flat</word></line></block></flow></page>'
		. '<page width="0" height="0"><line xMin="1" yMin="1" xMax="2" yMax="2"><word>x</word></line></page></doc>';

	public function testPopplerLinesBecomeRelativeRectangles(): void {
		$pages = PdfEvidence::fromPoppler(self::XHTML);
		$this->assertCount(2, $pages);
		$this->assertCount(1, $pages[0], 'a line without area is dropped');
		$this->assertSame('Total 86,35', $pages[0][0]['text']);
		foreach ([0.1, 0.1, 0.5, 0.15] as $i => $want) {
			$this->assertTrue(abs($pages[0][0]['rect'][$i] - $want) < 0.0001, 'rect ' . $i);
		}
		$this->assertSame([], $pages[1], 'a page without size has no lines');
	}

	public function testBrokenOrHostileXmlGivesNoPages(): void {
		$this->assertSame([], PdfEvidence::fromPoppler('not xml'));
		$xxe = '<?xml version="1.0"?><!DOCTYPE d [<!ENTITY e SYSTEM "file:///etc/passwd">]><doc><page width="10" height="10"><line xMin="1" yMin="1" xMax="5" yMax="5"><word>&e;</word></line></page></doc>';
		foreach (PdfEvidence::fromPoppler($xxe) as $lines) {
			foreach ($lines as $l) {
				$this->assertStringNotContainsString('root:', $l['text']);
			}
		}
	}

	public function testBrowserPagesAreValidatedAndCleaned(): void {
		$ok = [[['text' => 'Hello', 'rect' => [0.1, 0.1, 0.4, 0.2], 'extra' => 'dropped']]];
		$this->assertSame([[['text' => 'Hello', 'rect' => [0.1, 0.1, 0.4, 0.2]]]], PdfEvidence::browserPages($ok, 5));
	}

	public function testBrowserPagesRejectBadInput(): void {
		foreach (self::badPages() as $name => [$pages, $max]) {
			try {
				PdfEvidence::browserPages($pages, $max);
				$this->fail('accepted: ' . $name);
			} catch (\InvalidArgumentException) {
				$this->assertTrue(true);
			}
		}
	}

	public static function badPages(): array {
		$l = fn (array $over = []) => [$over + ['text' => 'a', 'rect' => [0.1, 0.1, 0.2, 0.2]]];
		return [
			'no pages' => [[], 5],
			'too many pages' => [[$l(), $l(), $l()], 2],
			'not a list' => [['a' => $l()], 5],
			'empty text' => [[$l(['text' => '  '])], 5],
			'text not string' => [[$l(['text' => 5])], 5],
			'rect outside page' => [[$l(['rect' => [0.1, 0.1, 1.5, 0.2]])], 5],
			'rect negative' => [[$l(['rect' => [-0.1, 0.1, 0.2, 0.2]])], 5],
			'rect upside down' => [[$l(['rect' => [0.5, 0.1, 0.2, 0.2]])], 5],
			'rect keys' => [[$l(['rect' => ['x' => 0.1, 'y' => 0.1, 'w' => 0.2, 'h' => 0.2]])], 5],
			'rect not numeric' => [[$l(['rect' => ['a', 0.1, 0.2, 0.2]])], 5],
			'too many lines' => [[array_fill(0, 501, ['text' => 'a', 'rect' => [0.1, 0.1, 0.2, 0.2]])], 5],
			'too much text' => [[array_fill(0, 300, ['text' => str_repeat('a', 3900), 'rect' => [0.1, 0.1, 0.2, 0.2]])], 5],
		];
	}
}
