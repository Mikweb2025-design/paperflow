<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Domain\ModuleDefinition;
use OCA\Paperflow\Service\ModuleRegistry;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

class ModuleTestSettings extends Settings {
	public array $preferences = [];
	public array $administrator = [];
	public function __construct() {}
	public function allowed(string $uid): bool { return $uid !== 'blocked'; }
	public function admin(string $key): string { return $this->administrator[$key] ?? (self::ADMIN_DEFAULTS[$key] ?? ''); }
	public function json(string $uid, string $key, array $default = []): array { return $this->preferences[$uid][$key] ?? []; }
	public function setJson(string $uid, string $key, array $value): void { $this->preferences[$uid][$key] = $value; }
}

class ModuleRegistryTest extends TestCase {
	public function testBrowserOcrIsManagedCentrally(): void {
		$s = new ModuleTestSettings(); $r = new ModuleRegistry($s);
		$s->preferences['alice']['modules']['browser_ocr'] = false;
		$this->assertTrue($r->enabled('alice', 'browser_ocr'));
		$this->assertTrue($r->enabled('bob', 'browser_ocr'));
		try { $r->setEnabled('alice', 'browser_ocr', false); $this->fail('owner changed administrator-managed mode'); } catch (\DomainException) {}
		$s->administrator['module_browser_ocr'] = '0';
		$this->assertFalse($r->enabled('alice', 'browser_ocr'));
		$this->assertFalse($r->enabled('bob', 'browser_ocr'));
		try { $r->setEnabled('bob', 'browser_ocr', true); $this->fail('admin override bypass'); } catch (\DomainException) {}
		$s->administrator['module_browser_ocr'] = '1';
		$this->assertTrue($r->enabled('alice', 'browser_ocr'));
		$this->assertFalse($r->enabled('blocked', 'browser_ocr'));
	}

	public function testBundledModuleNeedsOnlyRegistration(): void {
		$r = new ModuleRegistry(new ModuleTestSettings());
		$r->register(new ModuleDefinition('example', 'example_title', 'example_description', 'pf-module-example', 'grid', ['view'], false));
		$this->assertCount(2, $r->all('alice'));
		$this->assertFalse($r->enabled('alice', 'example'));
		$r->setEnabled('alice', 'example', true);
		$this->assertTrue($r->enabled('alice', 'example'));
		$this->assertFalse($r->enabled('bob', 'example'));
		$this->assertSame('modules/example', $r->descriptor('alice', 'example')['route']);
		$this->assertContains('pf-module-example', $r->clientScripts());
		try { $r->register(new ModuleDefinition('example', 'a', 'b', 'pf-example')); $this->fail('duplicate'); } catch (\InvalidArgumentException) {}
		try { $r->setEnabled('alice', 'missing', true); $this->fail('unknown'); } catch (\InvalidArgumentException) {}
		try { new ModuleDefinition('../evil', 'a', 'b', 'https://remote'); $this->fail('unsafe metadata'); } catch (\InvalidArgumentException) {}
		$this->assertCount(2, $r->all('alice'));
	}
}
