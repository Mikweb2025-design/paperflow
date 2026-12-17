<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CaseRules;
use OCA\Paperflow\Domain\CaseTemplates;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Tests\TestCase;

class CaseTemplatesTest extends TestCase {
	public function testEveryTemplateHasSixToTwelveItemsInAllLanguages(): void {
		$this->assertSame(10, count(CaseTemplates::KEYS));
		foreach (CaseTemplates::KEYS as $k) {
			foreach (['en', 'de', 'it'] as $lang) {
				$items = CaseTemplates::build($k, $lang, '2027-03-01');
				if ($k === 'empty') {
					$this->assertSame([], $items);
					continue;
				}
				$this->assertTrue(count($items) >= 6 && count($items) <= 12, $k . ' has ' . count($items));
				foreach ($items as $i) {
					$this->assertTrue($i['label'] !== '' && mb_strlen($i['label']) <= CaseRules::MAX_LABEL, $k . ' label length: ' . $i['label']);
					$this->assertTrue(mb_strlen($i['keywords']) <= CaseRules::MAX_KEYWORDS, $k . ' keywords too long');
					$this->assertTrue($i['kind'] === 'task' ? $i['type'] === null : DocTypes::valid((string)$i['type']), $k . ' type ' . ($i['type'] ?? 'null'));
				}
			}
		}
	}

	public function testLanguagesDifferAndDocumentSlotsOutnumberNothingBroken(): void {
		$en = CaseTemplates::build('moving', 'en', null);
		$de = CaseTemplates::build('moving', 'de', null);
		$it = CaseTemplates::build('moving', 'it', null);
		$this->assertSame(count($en), count($de));
		$this->assertSame(count($en), count($it));
		$this->assertTrue($en[0]['label'] !== $de[0]['label'] && $de[0]['label'] !== $it[0]['label']);
		// an unknown language falls back to English
		$this->assertSame($en[0]['label'], CaseTemplates::build('moving', 'fr', null)[0]['label']);
		$this->assertSame([], CaseTemplates::build('nope', 'en', null));
	}

	public function testRelativeDueDates(): void {
		$items = CaseTemplates::build('moving', 'en', '2027-03-01');
		$due = array_column(array_filter($items, fn ($i) => $i['kind'] === 'task'), 'due');
		$this->assertTrue(in_array('2027-02-19', $due, true), 'mail forwarding 10 days before');
		$this->assertTrue(in_array('2027-03-15', $due, true), 'registration 14 days after');
		foreach ($items as $i) {
			if ($i['kind'] === 'document') {
				$this->assertNull($i['due']);
			}
		}
		// without a reference date nothing gets a date
		foreach (CaseTemplates::build('moving', 'en', null) as $i) {
			$this->assertNull($i['due']);
		}
		// a month end is handled by calendar arithmetic
		$job = CaseTemplates::build('job', 'en', '2027-03-31');
		$this->assertTrue(in_array('2027-01-30', array_column($job, 'due'), true), 'notice 60 days before');
	}

	public function testMetaIsValidForTheUi(): void {
		$all = CaseTemplates::all('de');
		$this->assertSame(10, count($all));
		foreach ($all as $t) {
			$this->assertTrue(in_array($t['color'], CaseTemplates::COLORS, true), $t['key'] . ' colour');
			$this->assertTrue(in_array($t['icon'], CaseTemplates::ICONS, true), $t['key'] . ' icon');
			$this->assertTrue($t['name'] !== '' && $t['desc'] !== '');
			$this->assertSame($t['count'], $t['docs'] + $t['tasks']);
		}
		$this->assertSame('Umzug', CaseTemplates::name('moving', 'de'));
		$this->assertSame('Trasloco', CaseTemplates::name('moving', 'it'));
		$this->assertTrue(CaseTemplates::exists('estate') && !CaseTemplates::exists('../etc'));
	}
}
