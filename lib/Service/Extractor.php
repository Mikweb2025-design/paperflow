<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Highlights;
use OCA\Paperflow\Domain\PdfEvidence;
use OCA\Paperflow\Domain\PdfText;
use Psr\Log\LoggerInterface;

/**
 * Text, word boxes (page 1) and a preview image from a local file.
 * PDF: pdftotext, else the packaged PHP text-layer reader. Scanned PDF: ocrmypdf (also gives a searchable PDF), else pdftoppm + tesseract.
 * Images: tesseract (HEIC converted with heif-convert first). Without any tool the result is empty text and the
 * caller sorts by file name only.
 */
class Extractor {
	public const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/tiff', 'image/webp', 'image/heic', 'image/heif', 'image/bmp', 'image/gif'];
	public const THUMB_WIDTH = 900;

	public function __construct(private ToolBox $tools, private Settings $settings, private LoggerInterface $logger) {
	}

	public static function supported(string $mime, string $name): bool {
		return $mime === 'application/pdf' || in_array($mime, self::IMAGE_MIMES, true) || self::isXml($mime, $name) || preg_match('/\.(pdf|jpe?g|png|tiff?|webp|heic|heif)$/i', $name) === 1;
	}

	/** XML e-invoices (XRechnung, Peppol, CII) */
	public static function isXml(string $mime, string $name): bool {
		return in_array($mime, ['application/xml', 'text/xml'], true) || preg_match('/\.xml$/i', $name) === 1;
	}

	private function tmp(string $suffix = ''): string {
		$f = tempnam(sys_get_temp_dir(), 'pf');
		if ($suffix !== '') {
			@unlink($f);
			$f .= $suffix;
		}
		return $f;
	}

	/** Geometry from the PDF that is actually displayed, including a searchable OCR layer if present. */
	public function pdfEvidence(string $path, int $maxPages): array {
		if (!$this->tools->has('pdftotext')) {
			return [];
		}
		$result = $this->tools->run('pdftotext', ['-cropbox', '-bbox-layout', '-enc', 'UTF-8', '-l', (string)$maxPages, $path, '-'], 25);
		return $result['code'] === 0 && $result['out'] !== '' ? PdfEvidence::fromPoppler($result['out']) : [];
	}

	/**
	 * @return array{text:string,engine:string,pages:int,words:list<array>,thumb:?string,searchable:?string,ocr:bool}
	 * thumb = JPEG bytes, searchable = path of an OCR'd PDF to store instead of the scan (caller deletes it)
	 */
	public function extract(string $path, string $mime, string $name, bool $existingOnly = false): array {
		$res = ['text' => '', 'engine' => 'none', 'pages' => 1, 'words' => [], 'thumb' => null, 'searchable' => null, 'ocr' => false];
		$isPdf = $mime === 'application/pdf' || preg_match('/\.pdf$/i', $name) === 1;
		try {
			if ($isPdf) {
				$this->pdf($path, $res, $existingOnly);
			} else {
				$this->image($path, $mime, $name, $res);
			}
		} catch (\Throwable $e) {
			$this->logger->warning('Paperflow extraction failed for ' . $name . ': ' . $e->getMessage(), ['app' => 'paperflow']);
		}
		$res['text'] = trim(mb_substr($res['text'], 0, 400000));
		return $res;
	}

	private function pdf(string $path, array &$res, bool $existingOnly = false): void {
		$maxPages = $existingOnly ? $this->settings->ocrLimits(true)['maxPages'] : (int)$this->settings->admin('max_pages');
		$data = null;
		if ($this->tools->has('pdftotext')) {
			$r = $this->tools->run('pdftotext', ['-layout', '-enc', 'UTF-8', '-l', (string)$maxPages, $path, '-'], 90);
			$res['text'] = $r['code'] === 0 ? $r['out'] : '';
			$res['engine'] = 'pdftotext';
		} else {
			$res['engine'] = 'php-pdfparser';
			try {
				$layer = PdfTextLayer::extractFile($path, $maxPages);
				$res['text'] = $layer['text'];
				$res['pages'] = $layer['pages'];
			} catch (\Throwable $e) {
				// An unreadable text layer must not prevent the existing optional OCR fallback.
				$this->logger->warning('Paperflow PHP PDF reader failed: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		if ($res['engine'] !== 'php-pdfparser' || $res['text'] === '') {
			$data ??= (string)@file_get_contents($path, false, null, 0, 20 * 1024 * 1024);
			$res['pages'] = max($res['pages'], 1, PdfText::pages($data));
		}
		$digital = mb_strlen(trim((string)preg_replace('/\s+/', ' ', $res['text']))) >= 40 * min($res['pages'], 3) / 3 + 20;
		$source = $path;
		if (!$existingOnly) {
			$handled = false;
			try {
				$inspection = PdfTextLayer::inspect($path, $maxPages);
				$needs = array_filter($inspection['pageResults'], fn ($page) => $page['needsOcr']);
				if ($needs !== []) {
					$res['reviewRequired'] = true;
					$res['ocrDetails'] = ['status' => 'needs_review', 'warnings' => ['ocr_needed'], 'pages' => $inspection['pageResults']];
					$server = new ServerOcr($this->tools, $this->settings);
					$lang = $this->tools->langArg();
					if ($server->capabilities($lang)['pdf']) {
						$dir = $this->tmp(); @unlink($dir); mkdir($dir, 0700);
						try {
							$candidate = $server->process($path, 'application/pdf', $lang, false, $dir);
							$out = $this->tmp('.pdf'); if (!copy($candidate['output'], $out)) { throw new \RuntimeException('server_output'); }
							$res['text'] = $candidate['text']; $res['pages'] = count($candidate['pages']); $res['engine'] = $candidate['engine'];
							$res['searchable'] = $out; $res['ocr'] = true; $source = $out; $handled = true;
							$res['reviewRequired'] = !$candidate['autoAccept'];
							$res['ocrDetails'] = ['status' => $candidate['status'], 'warnings' => $candidate['warnings'], 'pages' => $candidate['pages']];
						} finally { foreach (glob($dir . '/*') ?: [] as $tmp) { @unlink($tmp); } @rmdir($dir); }
					}
				}
			} catch (\Throwable $e) {
				$res['reviewRequired'] = true;
				$this->logger->warning('Paperflow per-page OCR could not complete: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
			if (!$handled && !$digital && $this->settings->adminBool('ocr')) {
				if ($this->tools->has('ocrmypdf')) {
					$out = $this->tmp('.pdf');
					$side = $this->tmp('.txt');
					$r = $this->tools->run('ocrmypdf', ['-l', $this->tools->langArg(), '--skip-text', '--pages', '1-' . min($maxPages, $res['pages']), '--optimize', '0', '--jobs', '1', '--output-type', 'pdf', '--sidecar', $side, '--quiet', $path, $out], 600);
					if ($r['code'] === 0 && is_file($out)) {
						$res['text'] = (string)file_get_contents($side);
						if ($this->tools->has('pdftotext')) {
							// the layout mode keeps "Datum:  01.11.2026" on one line, the sidecar splits columns
							$lay = $this->tools->run('pdftotext', ['-layout', '-enc', 'UTF-8', '-l', (string)$maxPages, $out, '-'], 90);
							if ($lay['code'] === 0 && trim($lay['out']) !== '') {
								$res['text'] = $lay['out'];
							}
						}
						$res['engine'] = 'ocrmypdf';
						$res['ocr'] = true;
						$res['searchable'] = $out;
						$source = $out;
					} else {
						@unlink($out);
						$this->logger->info('Paperflow: ocrmypdf failed: ' . $r['err'], ['app' => 'paperflow']);
					}
					@unlink($side);
				}
				if (!$res['ocr'] && $this->tools->has('tesseract') && $this->tools->has('pdftoppm')) {
					$prefix = $this->tmp();
					$this->tools->run('pdftoppm', ['-r', '200', '-gray', '-png', '-l', (string)min($maxPages, 10), $path, $prefix], 180);
					$pages = glob($prefix . '-*.png') ?: [];
					sort($pages);
					$txt = [];
					foreach ($pages as $i => $png) {
						$base = $this->tmp();
						$this->tools->run('tesseract', [$png, $base, '-l', $this->tools->langArg(), 'txt', 'tsv'], 180);
						$txt[] = (string)@file_get_contents($base . '.txt');
						if ($i === 0) {
							$res['words'] = Highlights::parseTsv((string)@file_get_contents($base . '.tsv'));
						}
						@unlink($base . '.txt');
						@unlink($base . '.tsv');
						@unlink($base);
						@unlink($png);
					}
					@unlink($prefix);
					if ($txt !== []) {
						$res['text'] = implode("\n\f", $txt);
						$res['engine'] = 'tesseract';
						$res['ocr'] = true;
					}
				}
			}
		}
		if ($res['words'] === [] && $this->tools->has('pdftotext')) {
			$r = $this->tools->run('pdftotext', ['-bbox', '-f', '1', '-l', '1', $source, '-'], 60);
			if ($r['code'] === 0) {
				$res['words'] = Highlights::parseBbox($r['out']);
			}
		}
		if ($this->tools->has('pdftoppm')) {
			$prefix = $this->tmp();
			$r = $this->tools->run('pdftoppm', ['-f', '1', '-l', '1', '-scale-to', (string)self::THUMB_WIDTH, '-jpeg', '-jpegopt', 'quality=82', $path, $prefix], 60);
			$files = glob($prefix . '*.jpg') ?: [];
			if ($r['code'] === 0 && $files !== []) {
				$res['thumb'] = (string)file_get_contents($files[0]);
			}
			foreach ($files as $f) {
				@unlink($f);
			}
			@unlink($prefix);
		}
	}

	private function image(string $path, string $mime, string $name, array &$res): void {
		$src = $path;
		$tmpConv = null;
		if (in_array($mime, ['image/heic', 'image/heif'], true) || preg_match('/\.hei[cf]$/i', $name) === 1) {
			if ($this->tools->has('heif-convert')) {
				$tmpConv = $this->tmp('.jpg');
				$this->tools->run('heif-convert', ['-q', '90', $path, $tmpConv], 60);
				$src = is_file($tmpConv) ? $tmpConv : $path;
			} elseif (class_exists('Imagick')) {
				try {
					$im = new \Imagick($path);
					$im->setImageFormat('jpeg');
					$tmpConv = $this->tmp('.jpg');
					$im->writeImage($tmpConv);
					$src = $tmpConv;
				} catch (\Throwable) {
				}
			}
		}
		if ($this->settings->adminBool('ocr') && $this->tools->has('tesseract')) {
			// photos and receipts: automatic page segmentation drops right-aligned price columns, a single
			// uniform block (psm 6) keeps them; the run with more money values wins
			$best = null;
			foreach (['3', '6'] as $psm) {
				$base = $this->tmp();
				$r = $this->tools->run('tesseract', [$src, $base, '-l', $this->tools->langArg(), '--psm', $psm, 'txt', 'tsv'], 180);
				if ($r['code'] === 0) {
					$txt = (string)@file_get_contents($base . '.txt');
					$score = preg_match_all('/\d[.,]\d{2}\b/', $txt) * 3 + min(200, mb_strlen($txt)) / 100;
					if ($best === null || $score > $best[0]) {
						$best = [$score, $txt, Highlights::parseTsv((string)@file_get_contents($base . '.tsv'))];
					}
				}
				@unlink($base . '.txt');
				@unlink($base . '.tsv');
				@unlink($base);
			}
			if ($best !== null) {
				[, $res['text'], $res['words']] = $best;
				$res['engine'] = 'tesseract';
				$res['ocr'] = true;
			}
		}
		$res['thumb'] = self::scaleJpeg((string)@file_get_contents($src));
		if ($tmpConv !== null) {
			@unlink($tmpConv);
		}
	}

	/** any GD-readable image -> JPEG of THUMB_WIDTH px */
	public static function scaleJpeg(string $bytes): ?string {
		if ($bytes === '' || !function_exists('imagecreatefromstring')) {
			return null;
		}
		$im = @imagecreatefromstring($bytes);
		if ($im === false) {
			return null;
		}
		$w = imagesx($im);
		$h = imagesy($im);
		$nw = min(self::THUMB_WIDTH, $w);
		$nh = max(1, (int)round($h * $nw / max(1, $w)));
		$dst = imagecreatetruecolor($nw, $nh);
		imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
		imagecopyresampled($dst, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
		ob_start();
		imagejpeg($dst, null, 82);
		$out = (string)ob_get_clean();
		imagedestroy($im);
		imagedestroy($dst);
		return $out;
	}
}
