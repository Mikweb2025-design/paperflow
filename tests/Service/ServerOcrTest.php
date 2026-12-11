<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;
use OCA\Paperflow\Service\{ServerOcr,Settings,ToolBox};
use OCA\Paperflow\Tests\TestCase;
require_once __DIR__ . '/OcrFakes.php';
class ServerOcrTest extends TestCase {
	public function testDigitalPdfReturnsItsOriginalBytesWithoutOcrTools(): void {
		$input = dirname(__DIR__) . '/fixtures/ocr/digital.pdf';
		$result = (new ServerOcr(new CapabilityTools([]), new CapabilitySettings()))->process($input, 'application/pdf', 'eng', false, sys_get_temp_dir());
		$this->assertSame($input, $result['output']); $this->assertSame('existing-text', $result['engine']);
		$this->assertFalse($result['ocrApplied']); $this->assertTrue($result['autoAccept']);
	}
	public function testCapabilitiesRequireWholePipelineLanguageAndAdminPermission(): void {
		foreach ([false, true] as $enabled) {
			foreach ([[], ['tesseract'], ['tesseract','pdftoppm'], ['tesseract','pdftoppm','qpdf'], ['tesseract','pdftotext','pdftoppm','qpdf'], ['tesseract','pdftotext','pdftoppm','ocrmypdf']] as $tools) {
				foreach (['deu', 'eng'] as $lang) {
					$r = (new ServerOcr(new CapabilityTools($tools), new CapabilitySettings($enabled)))->capabilities($lang);
					$this->assertSame($enabled && in_array('tesseract', $tools, true), $r['image']);
					$this->assertSame($enabled && in_array('pdftotext', $tools, true) && in_array('pdftoppm', $tools, true) && (in_array('qpdf', $tools, true) || in_array('ocrmypdf', $tools, true)), $r['pdf']);
				}
			}
		}
		$r = (new ServerOcr(new CapabilityTools(['tesseract'], 'eng'), new CapabilitySettings()))->capabilities('deu');
		$this->assertFalse($r['image']); $this->assertSame('tools_or_language_missing', $r['reason']);
		$r = (new ServerOcr(new CapabilityTools(['tesseract'], 'eng', 1), new CapabilitySettings()))->capabilities('eng'); $this->assertFalse($r['image']);
	}
	public function testCapabilitiesReportMissingToolsAndLanguageDataSeparately(): void {
		$settings = new CapabilitySettings();
		$full = ['tesseract', 'pdftotext', 'pdftoppm', 'qpdf'];
		$result = (new ServerOcr(new CapabilityTools([]), $settings))->capabilities('eng');
		$this->assertSame(['tesseract', 'pdftotext', 'pdftoppm', 'ocrmypdf_or_qpdf'], $result['missingTools']);
		$this->assertFalse($result['languageDataMissing']);
		$result = (new ServerOcr(new CapabilityTools(['tesseract', 'pdftotext', 'pdftoppm']), $settings))->capabilities('eng');
		$this->assertTrue($result['image']);
		$this->assertFalse($result['pdf']);
		$this->assertSame(['ocrmypdf_or_qpdf'], $result['missingTools']);
		$result = (new ServerOcr(new CapabilityTools($full, 'eng'), $settings))->capabilities('deu+eng');
		$this->assertSame([], $result['missingTools']);
		$this->assertTrue($result['languageDataMissing']);
	}
	public function testReadinessDoesNotDependOnTheAdministratorSwitch(): void {
		$server = new ServerOcr(new CapabilityTools(['tesseract', 'pdftotext', 'pdftoppm', 'qpdf']), new CapabilitySettings(false));
		$result = $server->capabilities('deu+eng');
		$this->assertTrue($result['imageReady']);
		$this->assertTrue($result['pdfReady']);
		$this->assertFalse($result['image']);
		$this->assertFalse($result['pdf']);
		$this->assertSame('admin_disabled', $result['reason']);
	}
	public function testServerCapabilityRequiresEveryRequestedLanguage(): void {
		$server = new ServerOcr(new CapabilityTools(['tesseract', 'pdftotext', 'pdftoppm', 'ocrmypdf'], "deu\neng"), new CapabilitySettings());
		$this->assertTrue($server->capabilities('deu+eng')['pdf']);
		$this->assertFalse($server->capabilities('deu+ita+eng')['pdf']);
	}
}
