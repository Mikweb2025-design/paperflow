<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Domain;

/** Shared, conservative result assessment; a successful process exit is not acceptance. */
final class OcrResult {
	public static function assess(array $original, array $pages, array $targets): array {
		$warnings = [];
		if (count($original) !== count($pages)) { $warnings[] = 'page_count'; }
		foreach ($original as $i => $before) {
			if (!empty($before['uncertainCoverage'])) { $warnings[] = 'coverage_uncertain_' . ($i + 1); }
			$after = $pages[$i] ?? [];
			$text = trim((string)($after['text'] ?? ''));
			if (in_array($i + 1, $targets, true) && $text === '' && empty($after['blank'])) { $warnings[] = 'empty_page_' . ($i + 1); }
			$tokens = preg_split('/\s+/u', Text::lower(trim((string)($before['text'] ?? '')))) ?: [];
			$normal = Text::lower($text);
			foreach (array_unique($tokens) as $token) {
				if ($token !== '' && !str_contains($normal, $token)) { $warnings[] = 'text_changed_' . ($i + 1); break; }
			}
		}
		return ['status' => $warnings === [] ? 'succeeded' : 'needs_review', 'warnings' => $warnings, 'autoAccept' => $warnings === []];
	}
}
