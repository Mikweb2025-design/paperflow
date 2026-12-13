<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Domain\Text;
use Smalot\PdfParser\Config;
use Smalot\PdfParser\Parser;

/** Reads existing text, including Type0/CID fonts and their ToUnicode maps. No OCR. */
final class PdfTextLayer {
	public const MAX_STREAM_BYTES = 16 * 1024 * 1024;
	public const MAX_DECODED_BYTES = 64 * 1024 * 1024;
	public const MAX_CHARS = 400000;

	/**
	 * Input is bounded before reading. Page limit bounds text extraction, not PDF object parsing.
	 * PHP's worker memory/time limits still apply; this is not a process isolation boundary.
	 * @return array{text:string,pages:int}
	 * @throws \Throwable malformed/encrypted PDF, missing dependency or exceeded budget
	 */
	public static function extractFile(string $path, int $maxPages): array {
		return self::read($path, $maxPages, false);
	}

	public static function inspect(string $path, int $maxPages = 20): array {
		return self::read($path, $maxPages, true);
	}

	private static function read(string $path, int $maxPages, bool $inspect): array {
		$size = @filesize($path);
		if ($size === false || $size > PdfText::MAX_BYTES) {
			throw new \RuntimeException('PDF exceeds the PHP reader input limit or is unreadable');
		}
		$data = @file_get_contents($path, false, null, 0, PdfText::MAX_BYTES + 1);
		if ($data === false || strlen($data) > PdfText::MAX_BYTES || !PdfText::isPdf($data)) {
			throw new \RuntimeException('Invalid PDF or PHP reader input limit exceeded');
		}
		$autoload = dirname(__DIR__, 2) . '/vendor/autoload.php';
		if (!is_file($autoload)) {
			throw new \RuntimeException('Paperflow PHP PDF dependency missing; rebuild the app with Composer');
		}
		require_once $autoload;
		$config = new Config();
		$config->setRetainImageContent(false);
		$config->setDecodeMemoryLimit(self::MAX_STREAM_BYTES);
		$config->setMaxNestingDepth(256);
		$parser = new Parser([
			'ignore_filter_decoding_errors' => false,
			'ignore_missing_filter_decoders' => false,
		], $config);
		$pdf = $parser->parseContent($data);
		unset($data);
		// The library's Flate fallback can return a prefix at the decode limit.
		// Reject that boundary rather than treating truncated text as successful.
		$decoded = 0;
		foreach ($pdf->getObjects() as $object) {
			$bytes = strlen((string)$object->getContent());
			$decoded += $bytes;
			if ($bytes >= self::MAX_STREAM_BYTES || $decoded > self::MAX_DECODED_BYTES) {
				throw new \RuntimeException('PDF decoded content exceeds the PHP reader budget');
			}
		}
		$pages = $pdf->getPages();
		$text = '';
		$details = [];
		foreach (array_slice($pages, 0, max(1, $maxPages)) as $page) {
			if ($inspect) {
				$content = $page->get('Contents');
				$streams = is_object($content) && method_exists($content, 'getContent') ? $content->getContent() : '';
				if (is_array($streams)) { $streams = implode(' ', array_map(fn ($o) => is_object($o) && method_exists($o, 'getContent') ? (string)$o->getContent() : '', $streams)); }
				$hidden = preg_match('/\b3\s+Tr\b/', (string)$streams) === 1;
				$images = count($page->getXObjects()) > 0 || preg_match('/\bBI\b/', (string)$streams) === 1;
				$pt = Text::clean(trim($page->getText()));
				$details[] = ['page' => count($details) + 1, 'text' => mb_substr($pt, 0, self::MAX_CHARS), 'hasImage' => $images, 'hasHiddenText' => $hidden,
					'rotation' => is_object($page->get('Rotate')) && method_exists($page->get('Rotate'), 'getContent') ? (int)$page->get('Rotate')->getContent() : 0,
					'uncertainCoverage' => $images && $hidden,
					'needsOcr' => $pt === '' || $images];
			}
			$text .= ($text === '' ? '' : "\n\n") . trim($page->getText());
			if (mb_strlen($text) >= self::MAX_CHARS) {
				if ($inspect) { throw new \RuntimeException('PDF text inspection limit exceeded'); }
				break;
			}
		}
		$text = Text::clean(mb_substr($text, 0, self::MAX_CHARS));
		if (!mb_check_encoding($text, 'UTF-8') || preg_match('/[\x00-\x08\x0E-\x1F]/', $text) === 1) {
			throw new \RuntimeException('PDF text contains invalid Unicode or undecoded glyph codes');
		}
		return ['text' => $text, 'pages' => max(1, count($pages))] + ($inspect ? ['pageResults' => $details] : []);
	}
}
