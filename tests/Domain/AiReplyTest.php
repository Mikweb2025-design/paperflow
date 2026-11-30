<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\AiReply;
use OCA\Paperflow\Tests\TestCase;

class AiReplyTest extends TestCase {
	public function testParsesFencedJson(): void {
		$raw = "Here you go:\n```json\n{\"type\":\"invoice\",\"correspondent\":\"Stadtwerke Nordhafen GmbH\",\"date\":\"2026-09-03\",\"amount\":58.9,\"currency\":\"EUR\",\"due\":\"2026-09-17\",\"title\":\"Strom September\"}\n```";
		$this->assertSame([
			'type' => 'invoice', 'correspondent' => 'Stadtwerke Nordhafen GmbH', 'date' => '2026-09-03', 'due' => '2026-09-17',
			'amount' => 5890, 'currency' => 'EUR', 'title' => 'Strom September',
		], AiReply::parse($raw));
	}

	public function testDropsInvalidValues(): void {
		$raw = '{"type":"spaceship","correspondent":"' . str_repeat('x', 140) . '","date":"03.09.2026","amount":"much","currency":"eur","due":null}';
		$this->assertSame([], AiReply::parse($raw));
	}

	public function testIgnoresGarbageAndMissingFields(): void {
		$this->assertSame([], AiReply::parse('no json here'));
		$this->assertSame([], AiReply::parse('{broken'));
		$this->assertSame(['type' => 'receipt'], AiReply::parse('{"type":"receipt","amount":null,"date":null}'));
	}
}
