<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

class CentralOcrSettings extends Settings {
	public array $values = [];
	public array $administrator = [];
	public function __construct() {}
	public function get(string $uid, string $key): string { return $this->values[$uid][$key] ?? ($key === 'lang' ? 'de' : (self::USER_DEFAULTS[$key] ?? '')); }
	public function set(string $uid, string $key, string $value): void { $this->values[$uid][$key] = $value; }
	public function admin(string $key): string { return $this->administrator[$key] ?? (self::ADMIN_DEFAULTS[$key] ?? ''); }
}

class OcrImportSettingsTest extends TestCase {
	public function testScannerCaptureModeIsAnIndependentUserPreference(): void {
		$s = new CentralOcrSettings();
		$this->assertSame(true, $s->forUser('alice')['scanAuto']);
		$this->assertSame([], $s->saveUser('alice', ['scanAuto' => false]));
		$this->assertSame(false, $s->forUser('alice')['scanAuto']);
		$this->assertSame(true, $s->forUser('bob')['scanAuto']);
		$this->assertSame(['scanAuto'], $s->saveUser('alice', ['scanAuto' => 'invalid']));
		$this->assertSame(false, $s->forUser('alice')['scanAuto']);
		$this->assertSame([], $s->saveUser('alice', ['scanAuto' => true]));
		$this->assertSame(true, $s->forUser('alice')['scanAuto']);
	}

	public function testCentralUploadMethodAppliesToAllOwnersWithoutChangingBackgroundOcr(): void {
		$s = new CentralOcrSettings();
		$this->assertSame('browser', $s->forUser('alice')['ocrImportMode']);
		foreach (['none', 'browser', 'server'] as $mode) {
			$s->administrator['ocr_import_mode'] = $mode;
			$this->assertSame($mode, $s->forUser('alice')['ocrImportMode']);
			$this->assertSame($mode, $s->forUser('bob')['ocrImportMode']);
			$this->assertSame('1', $s->admin('ocr'));
			$this->assertSame(['ocrImportMode'], $s->saveUser('alice', ['ocrImportMode' => 'browser']));
			$this->assertSame($mode, $s->forUser('alice')['ocrImportMode']);
		}
	}

	public function testBrowserUsesBothLanguagesByDefaultAndRetainsExplicitChoices(): void {
		$s = new CentralOcrSettings();
		$this->assertSame('deu+eng', $s->forUser('alice')['ocrBrowserLanguage']);
		foreach (['deu+eng', 'deu', 'eng', 'invalid'] as $language) {
			$s->administrator['ocr_browser_language'] = $language;
			$this->assertSame($language === 'invalid' ? 'deu+eng' : $language, $s->forUser('alice')['ocrBrowserLanguage']);
		}
	}

	public function testUploadAndServerProcessingLimitsAreIndependent(): void {
		$s = new CentralOcrSettings();
		$default = ['maxBytes' => 40 * 1024 * 1024, 'maxPages' => 20];
		$this->assertSame($default, $s->ocrLimits(true));
		$this->assertSame($default, $s->ocrLimits(false));
		$s->administrator = ['max_mb' => '25', 'max_pages' => '11', 'upload_max_mb' => '35', 'upload_max_pages' => '18'];
		$this->assertSame(['maxBytes' => 25 * 1024 * 1024, 'maxPages' => 11], $s->ocrLimits(false));
		$this->assertSame(['maxBytes' => 35 * 1024 * 1024, 'maxPages' => 18], $s->forUser('alice')['ocrUploadLimits']);
	}

	public function testUserValuesNeverOverrideCentralConfiguration(): void {
		$s = new CentralOcrSettings();
		$s->values['alice']['ocr_import_mode'] = 'none';
		foreach ([true, false, 1, 0, null, [], ['server'], new \stdClass(), '', 'auto', 'compare', 'server', '../server'] as $invalid) {
			$this->assertSame(['ocrImportMode'], $s->saveUser('alice', ['ocrImportMode' => $invalid]));
			$this->assertSame('browser', $s->forUser('alice')['ocrImportMode']);
		}
		$s->administrator['ocr_import_mode'] = 'corrupt';
		$this->assertSame('none', $s->forUser('alice')['ocrImportMode']);
	}
}
