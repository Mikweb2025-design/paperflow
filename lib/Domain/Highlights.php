<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Word boxes of the first page (from pdftotext -bbox or tesseract TSV) and the boxes of the found values,
 * normalised to 0..1 of the page, for the highlight overlay on the thumbnail.
 */
final class Highlights {
	private static function norm(string $s): string {
		return (string)preg_replace('/[^\p{L}\p{N}]+/u', '', Text::lower($s));
	}

	/** pdftotext -bbox(-layout) XHTML -> words @return list<array{t:string,x0:float,y0:float,x1:float,y1:float}> */
	public static function parseBbox(string $html): array {
		$words = [];
		if (preg_match('/<page width="([\d.]+)" height="([\d.]+)">(.*?)<\/page>/s', $html, $pm) !== 1) {
			return [];
		}
		$w = max(1.0, (float)$pm[1]);
		$h = max(1.0, (float)$pm[2]);
		preg_match_all('/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)<\/word>/s', $pm[3], $mm, PREG_SET_ORDER);
		foreach ($mm as $m) {
			$words[] = ['t' => html_entity_decode($m[5], ENT_QUOTES | ENT_HTML5, 'UTF-8'), 'x0' => (float)$m[1] / $w, 'y0' => (float)$m[2] / $h, 'x1' => (float)$m[3] / $w, 'y1' => (float)$m[4] / $h];
		}
		return $words;
	}

	/** tesseract TSV (level 5 = word) -> words of page 1 */
	public static function parseTsv(string $tsv): array {
		$rows = explode("\n", trim($tsv));
		$words = [];
		$pw = 1.0;
		$ph = 1.0;
		foreach ($rows as $i => $r) {
			$c = explode("\t", $r);
			if ($i === 0 || count($c) < 12) {
				continue;
			}
			if ((int)$c[0] === 1) {
				$pw = max(1.0, (float)$c[8]);
				$ph = max(1.0, (float)$c[9]);
			}
			if ((int)$c[1] > 1) {
				break;
			}
			if ((int)$c[0] === 5 && trim($c[11]) !== '') {
				$x = (float)$c[6];
				$y = (float)$c[7];
				$words[] = ['t' => $c[11], 'x0' => $x / $pw, 'y0' => $y / $ph, 'x1' => ($x + (float)$c[8]) / $pw, 'y1' => ($y + (float)$c[9]) / $ph];
			}
		}
		return $words;
	}

	/**
	 * @param array<string,string> $values field => raw text as found in the document
	 * @return array<string,array{x:float,y:float,w:float,h:float}>
	 */
	public static function locate(array $words, array $values): array {
		$norms = array_map(fn ($w) => self::norm($w['t']), $words);
		$out = [];
		foreach ($values as $field => $raw) {
			$target = self::norm((string)$raw);
			if ($target === '' || $words === []) {
				continue;
			}
			$n = count($words);
			for ($i = 0; $i < $n && !isset($out[$field]); $i++) {
				if ($norms[$i] === '' || !str_starts_with($target, $norms[$i]) && !str_starts_with($norms[$i], $target)) {
					continue;
				}
				$acc = '';
				for ($j = $i; $j < $n && $j < $i + 12; $j++) {
					$acc .= $norms[$j];
					if ($acc === $target || ($j === $i && str_starts_with($acc, $target) && strlen($target) >= 4)) {
						$box = ['x0' => 1.0, 'y0' => 1.0, 'x1' => 0.0, 'y1' => 0.0];
						for ($k = $i; $k <= $j; $k++) {
							$box['x0'] = min($box['x0'], $words[$k]['x0']);
							$box['y0'] = min($box['y0'], $words[$k]['y0']);
							$box['x1'] = max($box['x1'], $words[$k]['x1']);
							$box['y1'] = max($box['y1'], $words[$k]['y1']);
						}
						$out[$field] = ['x' => round($box['x0'], 4), 'y' => round($box['y0'], 4), 'w' => round($box['x1'] - $box['x0'], 4), 'h' => round($box['y1'] - $box['y0'], 4)];
						break;
					}
					if (strlen($acc) >= strlen($target) || !str_starts_with($target, $acc)) {
						break;
					}
				}
			}
		}
		return $out;
	}
}
