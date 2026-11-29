<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Parsing of the version/language output of the external OCR tools and the install hints shown to admins. */
final class Tools {
	public const WANTED_LANGS = ['deu', 'ita', 'eng'];

	public static function version(string $out): ?string {
		return preg_match('/(\d+\.\d+(?:\.\d+)?)/', $out, $m) === 1 ? $m[1] : null;
	}

	/** "List of available languages in "/usr/share/…" (3):\neng\nita\nosd" -> [eng, ita, osd] */
	public static function langs(string $out): array {
		$langs = [];
		foreach (preg_split('/\R/', $out) ?: [] as $l) {
			$l = trim($l);
			if (preg_match('/^[a-z]{3}(_[a-z]+)?$/', $l) === 1) {
				$langs[] = $l;
			}
		}
		sort($langs);
		return $langs;
	}

	/** the "-l" argument: wanted languages that are installed, joined with "+", eng as last resort */
	public static function langArg(array $installed, string $wanted = 'deu+ita+eng'): string {
		$want = array_values(array_filter(explode('+', $wanted), fn ($l) => preg_match('/^[a-z]{3}(_[a-z]+)?$/', $l) === 1));
		$have = array_values(array_intersect($want, $installed));
		return $have === [] ? 'eng' : implode('+', $have);
	}

	public static function hints(): array {
		return [
			'debian' => 'sudo apt-get install -y poppler-utils ocrmypdf tesseract-ocr tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng',
			'docker' => 'docker exec -u 0 <nextcloud-container> sh -c "apt-get update && apt-get install -y poppler-utils ocrmypdf tesseract-ocr-deu tesseract-ocr-ita tesseract-ocr-eng"',
			'alpine' => 'apk add poppler-utils tesseract-ocr tesseract-ocr-data-deu tesseract-ocr-data-ita ocrmypdf',
		];
	}
}
