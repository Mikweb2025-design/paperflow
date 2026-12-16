<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */

namespace OCA\Paperflow\Domain;

/** Text lines and their rectangles in the displayed page, with the origin at top left. */
final class PdfEvidence {
	public static function fromPoppler(string $xhtml): array {
		$document = new \DOMDocument();
		if (!@$document->loadXML($xhtml, LIBXML_NONET)) {
			return [];
		}
		$pages = [];
		foreach ($document->getElementsByTagName('page') as $page) {
			$width = (float)$page->getAttribute('width');
			$height = (float)$page->getAttribute('height');
			$lines = [];
			if ($width > 0 && $height > 0) {
				foreach ($page->getElementsByTagName('line') as $line) {
					$words = [];
					foreach ($line->getElementsByTagName('word') as $word) {
						$words[] = $word->textContent;
					}
					[$x0, $y0, $x1, $y1] = array_map(fn ($attribute) => (float)$line->getAttribute($attribute), ['xMin', 'yMin', 'xMax', 'yMax']);
					$rect = [
						max(0.0, $x0 / $width), max(0.0, $y0 / $height),
						min(1.0, $x1 / $width), min(1.0, $y1 / $height),
					];
					if ($words !== [] && $rect[2] > $rect[0] && $rect[3] > $rect[1]) {
						$lines[] = ['text' => mb_substr(implode(' ', $words), 0, 1000), 'rect' => $rect];
					}
					if (count($lines) >= 500) {
						break;
					}
				}
			}
			$pages[] = $lines;
		}
		return $pages;
	}

	/** Validate the data returned by the browser before saving it in private app storage. */
	public static function browserPages(array $pages, int $maxPages): array {
		if (!array_is_list($pages) || count($pages) < 1 || count($pages) > $maxPages) {
			throw new \InvalidArgumentException('pages');
		}
		$total = 0;
		foreach ($pages as $lines) {
			if (!is_array($lines) || !array_is_list($lines) || count($lines) > 500) {
				throw new \InvalidArgumentException('lines');
			}
			foreach ($lines as $line) {
				$text = $line['text'] ?? null;
				$rect = $line['rect'] ?? null;
				if (!is_string($text) || trim($text) === '' || strlen($text) > 4000
					|| !is_array($rect) || array_keys($rect) !== [0, 1, 2, 3]) {
					throw new \InvalidArgumentException('line');
				}
				$total += strlen($text);
				if ($total > 800000) {
					throw new \InvalidArgumentException('text');
				}
				foreach ($rect as $position) {
					if ((!is_int($position) && !is_float($position)) || !is_finite((float)$position) || $position < 0 || $position > 1) {
						throw new \InvalidArgumentException('position');
					}
				}
				if ($rect[0] >= $rect[2] || $rect[1] >= $rect[3]) {
					throw new \InvalidArgumentException('position');
				}
			}
		}
		return array_map(fn ($lines) => array_map(fn ($line) => ['text' => $line['text'], 'rect' => $line['rect']], $lines), $pages);
	}
}
