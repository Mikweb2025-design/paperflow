<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

class MemoryTypeSettings extends Settings {
	public array $values = [];
	public function __construct() {}
	public function get(string $uid, string $key): string { return $this->values[$uid][$key] ?? ($key === 'lang' ? 'it' : (self::USER_DEFAULTS[$key] ?? '')); }
	public function set(string $uid, string $key, string $value): void { $this->values[$uid][$key] = $value; }
	public function admin(string $key): string { return self::ADMIN_DEFAULTS[$key] ?? ''; }
}

class CustomTypesSettingsTest extends TestCase {
	public function testEachUserHasHisOwnTypes(): void {
		$s = new MemoryTypeSettings();
		[$a] = $s->saveCustomType('alice', ['label' => 'Abitazione', 'keywords' => 'affitto']);
		[$b] = $s->saveCustomType('bob', ['label' => 'Auto']);
		$this->assertSame('c1', $a['key']);
		$this->assertSame('c1', $b['key']);
		$this->assertSame('Abitazione', $s->customTypes('alice')[0]['label']);
		$this->assertSame('Auto', $s->customTypes('bob')[0]['label']);
		$this->assertCount(12, $s->typeKeys('alice'));
		$this->assertSame([], $s->customTypes('carol'));
		$this->assertSame(11, count($s->typeKeys('carol')));
		$this->assertSame('Abitazione', $s->forUser('alice')['customTypes'][0]['label']);
		// editing a key that only exists for the other user is refused
		$this->assertSame(['key'], $s->saveCustomType('carol', ['label' => 'x'], 'c1')[1]);
	}

	public function testKeysOfDeletedTypesAreNotReused(): void {
		$s = new MemoryTypeSettings();
		$s->saveCustomType('alice', ['label' => 'Uno']);
		$s->saveCustomType('alice', ['label' => 'Due']);
		$s->removeCustomType('alice', 'c2');
		[$e] = $s->saveCustomType('alice', ['label' => 'Tre']);
		$this->assertSame('c3', $e['key']);
		$s->removeCustomType('alice', 'c1');
		$s->removeCustomType('alice', 'c3');
		[$e] = $s->saveCustomType('alice', ['label' => 'Quattro']);
		$this->assertSame('c4', $e['key'], 'even when the list is empty again');
	}

	public function testLimitAndRoundTripOfTheStoredJson(): void {
		$s = new MemoryTypeSettings();
		for ($i = 1; $i <= 20; $i++) {
			$this->assertSame([], $s->saveCustomType('alice', ['label' => 'T' . $i, 'color' => '#0f766e', 'keywords' => ['kw' . $i], 'spending' => $i === 1])[1]);
		}
		$this->assertSame(['limit'], $s->saveCustomType('alice', ['label' => 'Troppo'])[1]);
		$stored = json_decode($s->values['alice']['custom_types'], true);
		$this->assertCount(20, $stored);
		$this->assertSame(['key', 'label', 'color', 'keywords', 'spending'], array_keys($stored[0]));
		$this->assertTrue($stored[0]['spending']);
		// a hand-edited or corrupt setting never breaks the app
		$s->values['alice']['custom_types'] = '{"not":"a list"}';
		$this->assertSame([], $s->customTypes('alice'));
		$s->values['alice']['custom_types'] = 'garbage';
		$this->assertSame([], $s->customTypes('alice'));
	}
}
