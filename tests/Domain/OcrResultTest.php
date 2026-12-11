<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Domain;
use OCA\Paperflow\Domain\OcrResult;
use OCA\Paperflow\Tests\TestCase;
class OcrResultTest extends TestCase {
	public function testEveryPageMustBeAccountedForAndExistingTextPreserved(): void {
		$this->assertSame(['coverage_uncertain_1'], OcrResult::assess([['text' => 'x', 'uncertainCoverage' => true]], [['text' => 'x']], [1])['warnings']);
		$this->assertTrue(OcrResult::assess([], [], [])['autoAccept']);
		$r = OcrResult::assess([['text' => 'Amount 119,00']], [['text' => 'Amount 119,00 extra']], [1]);
		$this->assertSame('succeeded', $r['status']); $this->assertTrue($r['autoAccept']);
		$r = OcrResult::assess([['text' => '119,00']], [], [1]);
		$this->assertSame(['page_count', 'empty_page_1', 'text_changed_1'], $r['warnings']); $this->assertFalse($r['autoAccept']);
		$this->assertTrue(OcrResult::assess([['text' => '']], [['text' => '', 'blank' => true]], [1])['autoAccept']);
		$this->assertFalse(OcrResult::assess([['text' => '']], [['text' => '']], [1])['autoAccept']);
		$this->assertTrue(OcrResult::assess([['text' => 'Same Text']], [['text' => 'same text']], [])['autoAccept']);
	}
}
