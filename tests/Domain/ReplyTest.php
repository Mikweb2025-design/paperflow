<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Reply;
use OCA\Paperflow\Tests\TestCase;

class ReplyTest extends TestCase {
	private function base(array $extra = []): array {
		return $extra + [
			'lang' => 'de', 'today' => '2026-12-20', 'tone' => 'dispute',
			'sender' => ['name' => 'Anna Beispiel', 'lines' => ['Musterweg 1', '10115 Berlin']],
			'recipient' => ['name' => 'Stadtwerke Nordhafen GmbH', 'lines' => ['Hafenweg 2', '20095 Hamburg']],
			'refs' => ['customer' => 'KN-4711', 'meter' => ''],
		];
	}

	public function testEveryToneEveryLanguage(): void {
		foreach (['de', 'it', 'en'] as $lang) {
			foreach (Reply::TONES as $tone) {
				$l = Reply::letter($this->base(['lang' => $lang, 'tone' => $tone]));
				$this->assertTrue($l['subject'] !== '', $lang . '/' . $tone . ' has a subject');
				$this->assertTrue(count($l['paragraphs']) >= 2, $lang . '/' . $tone . ' has paragraphs');
				$this->assertTrue($l['closing'] !== '' && $l['salutation'] !== '', $lang . '/' . $tone . ' greeting and closing');
				$this->assertTrue(str_contains($l['text'], 'Stadtwerke Nordhafen'), $lang . '/' . $tone . ' addresses the recipient');
				$this->assertTrue(str_contains($l['text'], 'Anna Beispiel'), $lang . '/' . $tone . ' signs with the sender');
			}
		}
	}

	public function testToneWording(): void {
		$de = Reply::letter($this->base(['tone' => 'dispute']));
		$this->assertTrue(str_contains($l = $de['paragraphs'][0], 'Widerspruch'), 'German dispute objects');
		$this->assertSame('Widerspruch', $de['subject']);
		$this->assertSame(['Kundennummer: KN-4711'], $de['refs'], 'only filled references are printed');

		$it = Reply::letter($this->base(['lang' => 'it', 'tone' => 'extend']));
		$this->assertTrue(str_contains($it['paragraphs'][0], 'proroga'), 'Italian extension asks for time');
		$this->assertSame('Richiesta di proroga', $it['subject']);

		$en = Reply::letter($this->base(['lang' => 'en', 'tone' => 'info']));
		$this->assertTrue(str_contains($en['paragraphs'][0], 'missing information'), 'English info request asks for the missing pieces');
	}

	public function testSubjectRefsBodyAndPlace(): void {
		$l = Reply::letter($this->base(['subject' => 'Rechnung 12/2026', 'place' => 'Berlin', 'body' => ['Mein eigener Satz.', 'Noch einer.']]));
		$this->assertSame('Rechnung 12/2026', $l['subject'], 'a given subject wins over the tone default');
		$this->assertSame(['Mein eigener Satz.', 'Noch einer.'], $l['paragraphs'], 'custom paragraphs replace the tone text');
		$this->assertSame('Berlin, 20. Dezember 2026', $l['date']);
		$this->assertTrue(str_ends_with($l['filename'], '.pdf') && str_contains($l['filename'], 'Stadtwerke'), 'file name carries the recipient: ' . $l['filename']);
	}

	public function testUnknownToneAndLanguageFallBack(): void {
		$l = Reply::letter($this->base(['lang' => 'fr', 'tone' => 'angry']));
		$this->assertSame('en', $l['lang']);
		$this->assertSame('accept', $l['tone']);
		$this->assertSame('accept', Reply::tone('nonsense'));
		$this->assertSame('dispute', Reply::tone('dispute'));
	}

	public function testShapeMatchesMiniPdf(): void {
		$l = Reply::letter($this->base());
		foreach (['subject', 'date', 'salutation', 'paragraphs', 'closing', 'refs', 'sender', 'recipient', 'lang', 'text', 'filename'] as $k) {
			$this->assertTrue(array_key_exists($k, $l), 'letter carries ' . $k);
		}
		$this->assertSame('Anna Beispiel', $l['sender']['name']);
		$this->assertSame(['Musterweg 1', '10115 Berlin'], $l['sender']['lines']);
	}
}
