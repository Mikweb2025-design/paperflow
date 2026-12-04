<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Splits a multi-document scan into documents. Works on per-page features that the caller extracts (OCR text, ink ratio,
 * size, parsed hints), so it is pure and testable.
 *
 * Page: {index, text, inkRatio 0..1, words, hasSeparatorCode, pageXofY:?{x,y}, firstLines[], senderGuess?, dateGuess?, amountGuess?, width, height}
 *
 * For every pair of consecutive content pages the evidence that the second one starts a new document is combined
 * (noisy OR) into a confidence. A consistent "page x of y" sequence is a veto: such a document is never split, except by an
 * explicit PAPERFLOW separator sheet (a deliberate act of the user). Weak signals (blank sheet, size change) are damped when
 * sender and date are unchanged, because then a blank page is most likely the back of a page.
 * Default aggressiveness is conservative: only confident boundaries split, the rest is reported as uncertain.
 */
final class StackSplit {
	public const PAYLOAD = 'PAPERFLOW SEPARATOR';
	public const PRESETS = [
		'conservative' => ['split' => 0.7, 'uncertain' => 0.4],
		'balanced' => ['split' => 0.55, 'uncertain' => 0.3],
		'aggressive' => ['split' => 0.4, 'uncertain' => 0.25],
	];

	/** the text (also usable as QR payload) printed on the separator sheet */
	public static function separatorPayload(): string {
		return self::PAYLOAD;
	}

	/** "Seite 1 von 3", "Page 2 of 5", "pagina 1 di 2" -> {x,y} */
	public static function pageXofY(string $text): ?array {
		if (preg_match('/\b(?:seite|page|pagina|pag\.)\s*(\d{1,3})\s*(?:von|of|di|\/)\s*(\d{1,3})\b/ui', $text, $m) === 1 && (int)$m[2] >= (int)$m[1] && (int)$m[1] >= 1) {
			return ['x' => (int)$m[1], 'y' => (int)$m[2]];
		}
		return null;
	}

	private static function isCode(array $p): bool {
		return !empty($p['hasSeparatorCode']) || preg_match('/paperflow[\s_:\-]*separator/i', (string)($p['text'] ?? '')) === 1;
	}

	private static function isBlank(array $p, float $ink, int $words): bool {
		if (self::isCode($p)) {
			return false;
		}
		if (isset($p['inkRatio'])) {
			return (float)$p['inkRatio'] < $ink && (int)($p['words'] ?? 0) <= $words;
		}
		return trim((string)($p['text'] ?? '')) === '' && (int)($p['words'] ?? 0) === 0;
	}

	private static function xy(array $p): ?array {
		$v = $p['pageXofY'] ?? self::pageXofY((string)($p['text'] ?? ''));
		return is_array($v) && isset($v['x'], $v['y']) && (int)$v['x'] >= 1 && (int)$v['y'] >= (int)$v['x'] ? ['x' => (int)$v['x'], 'y' => (int)$v['y']] : null;
	}

	private static function sim(string $a, string $b): float {
		similar_text($a, $b, $pct);
		return $pct;
	}

	/** @return string|null same|different|letterhead, null when unknown or unclear */
	private static function senderRelation(array $a, array $b): ?string {
		$sa = Text::nameKey((string)($a['senderGuess'] ?? ''));
		$sb = Text::nameKey((string)($b['senderGuess'] ?? ''));
		if ($sa !== '' && $sb !== '') {
			if ($sa === $sb || (strlen($sa) >= 3 && strlen($sb) >= 3 && (str_contains($sa, $sb) || str_contains($sb, $sa))) || self::sim($sa, $sb) >= 80) {
				return 'same';
			}
			return self::sim($sa, $sb) < 60 ? 'different' : null;
		}
		$la = Text::lower(implode(' ', array_slice(array_map('strval', (array)($a['firstLines'] ?? [])), 0, 2)));
		$lb = Text::lower(implode(' ', array_slice(array_map('strval', (array)($b['firstLines'] ?? [])), 0, 2)));
		if (strlen($la) >= 6 && strlen($lb) >= 6) {
			$s = self::sim($la, $lb);
			return $s >= 80 ? 'same' : ($s < 40 ? 'letterhead' : null);
		}
		return null;
	}

	private static function sizeChanged(array $a, array $b): bool {
		if (!isset($a['width'], $a['height'], $b['width'], $b['height']) || (float)$a['width'] <= 0 || (float)$a['height'] <= 0) {
			return false;
		}
		$dw = abs((float)$b['width'] - (float)$a['width']) / (float)$a['width'];
		$dh = abs((float)$b['height'] - (float)$a['height']) / (float)$a['height'];
		return $dw > 0.05 || $dh > 0.05;
	}

	/**
	 * @param list<array> $pages in scan order
	 * @param array $opts aggressiveness(conservative|balanced|aggressive) splitThreshold? uncertainThreshold? blankInk(0.015) blankWords(5)
	 *        dropBlankBacks(false) duplex(auto|true|false)
	 * @return array{documents:list<array>,separators:list<int>,uncertain:list<int>,dropped:list<int>,boundaries:list<array>,duplex:bool}
	 */
	public static function detect(array $pages, array $opts = []): array {
		$pages = array_values($pages);
		$n = count($pages);
		$empty = ['documents' => [], 'separators' => [], 'uncertain' => [], 'dropped' => [], 'boundaries' => [], 'duplex' => false];
		if ($n === 0) {
			return $empty;
		}
		$preset = self::PRESETS[$opts['aggressiveness'] ?? 'conservative'] ?? self::PRESETS['conservative'];
		$tSplit = (float)($opts['splitThreshold'] ?? $preset['split']);
		$tUnsure = (float)($opts['uncertainThreshold'] ?? $preset['uncertain']);
		$ink = (float)($opts['blankInk'] ?? 0.015);
		$bw = (int)($opts['blankWords'] ?? 5);
		$drop = !empty($opts['dropBlankBacks']);
		$idx = fn (int $i): int => (int)($pages[$i]['index'] ?? $i);

		$kind = [];
		foreach ($pages as $i => $p) {
			$kind[$i] = self::isCode($p) ? 'code' : (self::isBlank($p, $ink, $bw) ? 'blank' : 'content');
		}
		$content = array_keys(array_filter($kind, fn ($k) => $k === 'content'));
		if ($content === []) {
			$sep = array_values(array_map($idx, array_keys(array_filter($kind, fn ($k) => $k === 'code'))));
			return ['dropped' => $drop ? array_values(array_map($idx, array_keys(array_filter($kind, fn ($k) => $k === 'blank')))) : []] + ['separators' => $sep] + $empty;
		}

		// duplex scanning: nearly every content page is followed by exactly one blank page (its back)
		$duplexOpt = $opts['duplex'] ?? 'auto';
		$backs = 0;
		foreach ($content as $i) {
			if (($kind[$i + 1] ?? '') === 'blank' && ($kind[$i + 2] ?? 'content') !== 'blank') {
				$backs++;
			}
		}
		$duplex = $duplexOpt === 'auto' ? (count($content) >= 3 && $backs / count($content) >= 0.7) : (bool)$duplexOpt;
		$blankSep = !$drop && !$duplex;

		$bounds = [];
		for ($k = 1; $k < count($content); $k++) {
			$ai = $content[$k - 1];
			$bi = $content[$k];
			$A = $pages[$ai];
			$B = $pages[$bi];
			$gap = range($ai + 1, $bi - 1);
			$codes = count(array_filter($gap, fn ($g) => $kind[$g] === 'code'));
			$blanks = count(array_filter($gap, fn ($g) => $kind[$g] === 'blank'));
			$sig = [];
			$reasons = [];
			$veto = false;
			$xa = self::xy($A);
			$xb = self::xy($B);
			$seqOk = $xa !== null && $xb !== null && $xa['y'] === $xb['y'] && $xb['x'] === $xa['x'] + 1;
			if ($xb !== null && !$seqOk) {
				if ($xb['x'] === 1) {
					$sig[] = ['page_one_restart', 0.8, false];
					if ($xa !== null && $xa['x'] < $xa['y']) {
						$reasons[] = 'previous_incomplete';
					}
				} elseif ($xa !== null && $xa['x'] === $xa['y']) {
					$sig[] = ['orphan_page', 0.35, false];
				} elseif ($xa !== null && $xa['y'] !== $xb['y']) {
					$sig[] = ['sequence_mismatch', 0.5, false];
				}
			}
			$rel = self::senderRelation($A, $B);
			$da = (string)($A['dateGuess'] ?? '');
			$db = (string)($B['dateGuess'] ?? '');
			$dateDiff = $da !== '' && $db !== '' && $da !== $db;
			if ($rel === 'different') {
				$sig[] = ['sender_change', 0.65, false];
				if ($dateDiff) {
					$sig[] = ['new_date_and_sender', 0.25, false];
				}
			} elseif ($rel === 'letterhead') {
				$sig[] = ['letterhead_change', 0.45, true];
				if ($dateDiff) {
					$sig[] = ['new_date_and_sender', 0.2, false];
				}
			} elseif ($dateDiff) {
				$sig[] = ['new_date', 0.2, true];
				if (($A['amountGuess'] ?? null) !== null && ($B['amountGuess'] ?? null) !== null && $A['amountGuess'] != $B['amountGuess']) {
					$sig[] = ['new_amount', 0.15, true];
				}
			}
			if (self::sizeChanged($A, $B)) {
				$sig[] = ['page_size_change', 0.5, true];
			}
			if ($blanks > 0 && $blankSep) {
				$sig[] = [$blanks > 1 ? 'multiple_blank_pages' : 'blank_page', $blanks > 1 ? 0.85 : 0.75, $blanks === 1];
			}
			$sameCtx = $rel === 'same' && ($da === '' || $db === '' || $da === $db);
			$conf = 1.0;
			$why = [];
			foreach ($sig as [$name, $s, $weak]) {
				$conf *= 1 - ($weak && $sameCtx ? $s * 0.6 : $s);
				$why[] = $name;
			}
			$conf = $sig === [] ? 0.0 : 1 - $conf;
			if ($seqOk) {
				$veto = true;
			}
			if ($codes > 0) {
				$conf = $veto ? 0.95 : 1.0;
				$why = $veto ? ['separator_code', 'overrides_page_sequence'] : ['separator_code'];
			} elseif ($veto) {
				$conf = 0.0;
				$why = ['page_sequence_consistent'];
			}
			$bounds[] = ['at' => $idx($bi), 'pos' => $bi, 'prev' => $ai, 'confidence' => round($conf, 2), 'reasons' => array_merge($why, $reasons), 'gap' => $gap, 'sequence' => $seqOk];
		}

		// decide
		$split = [];
		$uncertain = [];
		foreach ($bounds as $bi => &$b) {
			$b['split'] = $b['confidence'] >= $tSplit && $b['confidence'] > 0;
			$b['uncertain'] = !$b['split'] && $b['confidence'] >= $tUnsure;
			if ($b['uncertain']) {
				$uncertain[] = $b['at'];
			}
		}
		unset($b);

		// assemble documents
		$groups = [[$content[0]]];
		$startB = [null];
		foreach ($bounds as $bi => $b) {
			if ($b['split']) {
				$groups[] = [$b['pos']];
				$startB[] = $bi;
			} else {
				$groups[count($groups) - 1][] = $b['pos'];
			}
		}
		$separators = [];
		$dropped = [];
		$docs = [];
		foreach ($groups as $gi => $g) {
			$first = $g[0];
			$last = $g[count($g) - 1];
			$to = $last;
			// trailing blanks directly after the last page: its back (duplex) or dropped
			if (!$blankSep && $gi === count($groups) - 1) {
				while (($kind[$to + 1] ?? '') === 'blank') {
					$to++;
				}
			}
			if (!$blankSep && isset($groups[$gi + 1])) {
				$to = $last;
				while ($to + 1 < $groups[$gi + 1][0] && $kind[$to + 1] === 'blank') {
					$to++;
				}
			}
			$kept = [];
			for ($i = $first; $i <= $to; $i++) {
				if ($kind[$i] === 'blank' && $drop) {
					$dropped[] = $idx($i);
				} else {
					$kept[] = $idx($i);
				}
			}
			$conf = 1.0;
			$reasons = [];
			if ($startB[$gi] !== null) {
				$conf = min($conf, $bounds[$startB[$gi]]['confidence']);
				$reasons = $bounds[$startB[$gi]]['reasons'];
			} else {
				$reasons[] = 'stack_start';
			}
			if (isset($startB[$gi + 1])) {
				$conf = min($conf, $bounds[$startB[$gi + 1]]['confidence']);
			}
			$seq = false;
			foreach ($bounds as $b) {
				if ($b['pos'] > $first && $b['pos'] <= $last && !$b['split']) {
					if ($b['uncertain']) {
						$conf = min($conf, 1 - $b['confidence']);
						$reasons[] = 'uncertain_boundary_inside';
					}
					$seq = $seq || $b['sequence'];
				}
			}
			if ($seq) {
				$reasons[] = 'page_sequence_consistent';
			}
			if ($duplex) {
				$reasons[] = 'duplex_blank_backs';
			}
			$docs[] = ['from' => $idx($first), 'to' => $idx($to), 'confidence' => round($conf, 2), 'reasons' => array_values(array_unique($reasons)), 'pages' => $kept];
		}
		// separator pages: codes always, blank sheets between documents when they are used as separators
		foreach ($kind as $i => $k) {
			$inside = false;
			foreach ($docs as $d) {
				if ($idx($i) >= $d['from'] && $idx($i) <= $d['to']) {
					$inside = true;
				}
			}
			if ($inside) {
				continue;
			}
			if ($k === 'code' || ($k === 'blank' && $blankSep)) {
				$separators[] = $idx($i);
			} elseif ($k === 'blank' && $drop) {
				$dropped[] = $idx($i);
			}
		}
		sort($dropped);
		return ['documents' => $docs, 'separators' => $separators, 'uncertain' => $uncertain, 'dropped' => array_values(array_unique($dropped)),
			'boundaries' => array_map(fn ($b) => ['at' => $b['at'], 'confidence' => $b['confidence'], 'reasons' => $b['reasons'], 'split' => $b['split']], $bounds), 'duplex' => $duplex];
	}

	/**
	 * Parts to cut a source file into: "<base> – part N". A single document keeps the base name.
	 * @param array $docs detect() result or its documents list ({from,to})
	 * @return array{parts:list<array{from:int,to:int,name:string}>,ext:string}
	 */
	public static function plan(array $docs, string $name): array {
		$list = $docs['documents'] ?? $docs;
		$ext = '';
		$base = trim($name);
		if (preg_match('/^(.*?)(\.[A-Za-z0-9]{2,5})$/u', $base, $m) === 1) {
			$base = $m[1];
			$ext = $m[2];
		}
		$base = $base === '' ? 'Scan' : $base;
		$parts = [];
		$i = 0;
		foreach ($list as $d) {
			if (!isset($d['from'], $d['to'])) {
				continue;
			}
			$i++;
			$parts[] = ['from' => (int)$d['from'], 'to' => (int)$d['to'], 'name' => $base . ' – part ' . $i];
		}
		if (count($parts) === 1) {
			$parts[0]['name'] = $base;
		}
		return ['parts' => $parts, 'ext' => $ext];
	}
}
