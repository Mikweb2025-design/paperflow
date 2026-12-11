<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;
use OCA\Paperflow\Service\{ServerOcr,Settings,ToolBox};
use OCA\Paperflow\Tests\TestCase;
class CapabilitySettings extends Settings {
	public function __construct(public bool $enabled = true) {}
	public function admin(string $key): string { return $key === 'ocr' ? ($this->enabled ? '1' : '0') : (self::ADMIN_DEFAULTS[$key] ?? ''); }
}
class CapabilityTools extends ToolBox {
	public function __construct(private array $tools, private string $langs = 'deu eng', private int $exit = 0) {}
	public function has(string $name): bool { return in_array($name, $this->tools, true); }
	public function run(string $name, array $args, int $timeout = 120, ?string $stdin = null): array { return ['code' => $this->exit, 'out' => $this->langs, 'err' => '', 'timeout' => false]; }
}
/** Fault injection at the process boundary; actual tool acceptance is tested separately in Docker. */
class FaultOcrTools extends ToolBox {
	public array $calls = [];
	public function __construct(private string $fault = '', private string $text = 'IMAGEPARTMARKER 67890') {}
	public function has(string $name): bool { return in_array($name, ['tesseract', 'pdftotext', 'pdftoppm', 'ocrmypdf', 'qpdf'], true); }
	public function run(string $name, array $args, int $timeout = 120, ?string $stdin = null): array {
		$this->calls[] = [$name, $args]; $ok = ['code' => 0, 'out' => '', 'err' => '', 'timeout' => false];
		$fixtures = dirname(__DIR__) . '/fixtures/ocr/';
		if ($name === 'tesseract' && $args === ['--list-langs']) { return array_replace($ok, ['out' => 'deu eng']); }
		if ($name === 'pdftoppm') {
			if ($this->fault === 'timeout') { return array_replace($ok, ['timeout' => true]); }
			if ($this->fault === 'tool') { return array_replace($ok, ['code' => 1]); }
			file_put_contents(end($args) . '.png', $this->fault === 'image' ? 'broken image' : file_get_contents($fixtures . 'image.png'));
		}
		if ($name === 'ocrmypdf') {
			if ($this->fault !== 'missing') { file_put_contents(end($args), $this->fault === 'corrupt' ? 'not a PDF' : file_get_contents($fixtures . 'image.pdf')); }
		}
		if ($name === 'pdftotext') { return array_replace($ok, ['out' => $this->text, 'code' => $this->fault === 'text' ? 1 : 0]); }
		return $ok;
	}
}
