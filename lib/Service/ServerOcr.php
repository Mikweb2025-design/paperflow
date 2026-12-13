<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\OcrResult;

/** Per-page server OCR. Returns a candidate, never writes to the inbox. */
class ServerOcr {
	public function __construct(private ToolBox $tools, private Settings $settings) {}
	public function capabilities(string $language, bool $upload = false): array {
		$hasTesseract = $this->tools->has('tesseract');
		$langs = [];
		if ($hasTesseract) {
			$r = $this->tools->run('tesseract', ['--list-langs'], 15);
			$langs = $r['code'] === 0 ? (preg_split('/\s+/', trim($r['out'])) ?: []) : [];
		}
		$missing = [];
		foreach (['tesseract' => $hasTesseract, 'pdftotext' => $this->tools->has('pdftotext'), 'pdftoppm' => $this->tools->has('pdftoppm'),
			'ocrmypdf_or_qpdf' => $this->tools->has('ocrmypdf') || $this->tools->has('qpdf')] as $tool => $available) {
			if (!$available) { $missing[] = $tool; }
		}
		$languageAvailable = $language !== '' && array_diff(explode('+', $language), $langs) === [];
		$imageReady = $hasTesseract && $languageAvailable;
		$pdfReady = $imageReady && $missing === [];
		$enabled = $this->settings->adminBool('ocr');
		return ['image' => $enabled && $imageReady, 'pdf' => $enabled && $pdfReady,
			'imageReady' => $imageReady, 'pdfReady' => $pdfReady, 'languages' => array_values(array_intersect(['deu', 'eng'], $langs)),
			'reason' => !$enabled ? 'admin_disabled' : (!$imageReady ? 'tools_or_language_missing' : (!$pdfReady ? 'pdf_pipeline_missing' : null)),
			'missingTools' => $missing, 'languageDataMissing' => $hasTesseract && !$languageAvailable] + $this->settings->ocrLimits($upload);
	}
	public function process(string $input, string $mime, string $language, bool $force, string $dir, ?callable $cancelled = null, bool $upload = false): array {
		if (preg_match('/^[a-z]{3}(_[a-z]+)?(\+[a-z]{3}(_[a-z]+)?)*$/D', $language) !== 1) { throw new \InvalidArgumentException('language'); }
		$isPdf = $mime === 'application/pdf'; $cap = $this->capabilities($language, $upload);
		$deadline = microtime(true) + 600;
		$check = function () use ($cancelled, $deadline): void {
			if (microtime(true) >= $deadline) { throw new \RuntimeException('server_timeout'); } if ($cancelled && $cancelled()) { throw new \RuntimeException('cancelled'); } };
		$check();
		if (filesize($input) > $cap['maxBytes']) { throw new \RuntimeException('too_big'); }
		$before = $isPdf ? PdfTextLayer::inspect($input, $cap['maxPages']) : ['pages' => 1, 'pageResults' => [['page' => 1, 'text' => '', 'needsOcr' => true]]];
		if ($before['pages'] > $cap['maxPages']) { throw new \RuntimeException('too_many'); }
		$targets = [];
		foreach ($before['pageResults'] as $page) { if ($force || $page['needsOcr']) { $targets[] = $page['page']; } }
		if ($targets !== [] && !$cap[$isPdf ? 'pdf' : 'image']) { throw new \RuntimeException('server_unavailable'); }
		$output = $input; $engine = 'existing-text';
		$run = function (string $tool, array $args, int $timeout = 180) use ($check, $cancelled, $deadline): void {
			$check(); $this->tools->setCancellation($cancelled);
			try { $r = $this->tools->run($tool, $args, min($timeout, max(1, (int)($deadline - microtime(true))))); } finally { $this->tools->setCancellation(null); }
			$check();
			if ($r['timeout']) { throw new \RuntimeException('server_timeout'); }
			if ($r['code'] !== 0 && !($tool === 'qpdf' && $r['code'] === 3)) { throw new \RuntimeException('server_' . $tool . '_failed'); }
		};
		$blank = [];
		// Independently identify white pages; no text does not by itself establish a blank page.
		foreach ($targets as $n) {
			$check();
			if ($isPdf) { $run('pdftoppm', ['-f', (string)$n, '-l', (string)$n, '-scale-to', '300', '-gray', '-png', '-singlefile', $input, $dir . '/check-' . $n]); $img = $dir . '/check-' . $n . '.png'; }
			else { $img = $input; }
			$gd = @imagecreatefromstring((string)file_get_contents($img));
			if (!$gd) { throw new \RuntimeException('invalid_image'); }
			$dark = 0; $area = imagesx($gd) * imagesy($gd);
			for ($y = 0; $y < imagesy($gd); $y++) { for ($x = 0; $x < imagesx($gd); $x++) { $c = imagecolorat($gd, $x, $y); if ((($c >> 16 & 255) + ($c >> 8 & 255) + ($c & 255)) < 690) { $dark++; } } }
			unset($gd); $blank[$n] = $dark / max(1, $area) < 0.0005;
		}
		$ocrInput = $input;
		$rotated = array_values(array_map(fn ($p) => $p['page'], array_filter($before['pageResults'], fn ($p) => in_array($p['page'], $targets, true) && ($p['rotation'] ?? 0) % 360 !== 0)));
		if ($rotated !== []) {
			if (!$this->tools->has('qpdf')) { throw new \RuntimeException('rotation_normalization_unavailable'); }
			$ocrInput = $dir . '/normalized.pdf'; if (is_file($ocrInput)) { unlink($ocrInput); }
			$run('qpdf', [$input, '--rotate=0:' . implode(',', $rotated), $ocrInput]);
		}
		if ($targets !== []) {
			$output = $dir . '/result.pdf'; if (is_file($output)) { unlink($output); }
			if ($isPdf && $this->tools->has('ocrmypdf')) {
				$run('ocrmypdf', ['-l', $language, '--force-ocr', '--rotate-pages', '--pages', implode(',', $targets), '--optimize', '0', '--jobs', '1', '--output-type', 'pdf', '--tesseract-timeout', '120', $ocrInput, $output], 600);
				$engine = 'ocrmypdf';
			} else {
				$parts = [];
				foreach ($before['pageResults'] as $page) {
					$n = $page['page'];
					if (!in_array($n, $targets, true)) { $parts[] = $input; $parts[] = (string)$n; continue; }
					if ($isPdf) { $run('pdftoppm', ['-f', (string)$n, '-l', (string)$n, '-r', '180', '-scale-to', '2600', '-png', '-singlefile', $ocrInput, $dir . '/page-' . $n]); $src = $dir . '/page-' . $n . '.png'; } else { $src = $input; }
					$run('tesseract', [$src, $dir . '/part-' . $n, '-l', $language, 'pdf']);
					$parts[] = $dir . '/part-' . $n . '.pdf'; $parts[] = '1';
				}
				if ($isPdf) { $run('qpdf', array_merge(['--empty', '--pages'], $parts, ['--', $output])); }
				else { if (!copy($parts[0], $output)) { throw new \RuntimeException('server_output'); } }
				$engine = 'tesseract';
			}
		}
		$check();
		if (!is_file($output) || filesize($output) > $cap['maxBytes']) { throw new \RuntimeException('server_output'); }
		$after = PdfTextLayer::inspect($output, $cap['maxPages']);
		if ($this->tools->has('pdftotext')) {
			foreach ($after['pageResults'] as &$page) {
				$check(); $this->tools->setCancellation($cancelled);
				try { $r = $this->tools->run('pdftotext', ['-layout', '-enc', 'UTF-8', '-f', (string)$page['page'], '-l', (string)$page['page'], $output, '-'], min(60, max(1, (int)($deadline - microtime(true))))); }
				finally { $this->tools->setCancellation(null); }
				$check();
				if ($r['code'] !== 0 || $r['timeout']) { throw new \RuntimeException('server_text_read_failed'); }
				$page['text'] = \OCA\Paperflow\Domain\Text::clean($r['out']);
			} unset($page);
			$after['text'] = implode("\n\n", array_column($after['pageResults'], 'text'));
		}
		foreach ($after['pageResults'] as &$page) { $page['blank'] = $blank[$page['page']] ?? false; $page['status'] = in_array($page['page'], $targets, true) ? ($page['blank'] ? 'blank' : (trim($page['text']) !== '' ? 'recognized' : 'failed')) : 'existing'; } unset($page);
		return ['source' => 'server', 'engine' => $engine, 'text' => $after['text'], 'pages' => $after['pageResults'], 'targets' => $targets, 'ocrApplied' => $targets !== [], 'output' => $output, 'searchablePdf' => true] + OcrResult::assess($before['pageResults'], $after['pageResults'], $targets);
	}
}
