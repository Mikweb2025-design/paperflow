<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\SeparatorSheet;
use OCA\Paperflow\Domain\StackSplit;

/**
 * Stack Splitter, the file side: reads a multi-page PDF page by page (text layer, how much ink, page size), asks the pure
 * StackSplit module where the documents begin and cuts the PDF into parts. Needs poppler (pdftotext, pdftoppm, pdfseparate +
 * pdfunite) or qpdf; without them the feature is simply off (status() says what is missing).
 */
class Stacks {
	public const MAX_PAGES = 80;
	public const ORIGINALS = 'Paperflow/Originals';

	public function __construct(private ToolBox $tools, private Settings $settings) {
	}

	/** the cutting tool: qpdf, or poppler's pdfseparate + pdfunite */
	public function cutter(): ?string {
		if ($this->tools->has('qpdf')) {
			return 'qpdf';
		}
		return $this->tools->has('pdfseparate') && $this->tools->has('pdfunite') ? 'poppler' : null;
	}

	/** @return array{available:bool,cutter:?string,missing:list<string>,auto:bool,mode:string,hint:string} */
	public function status(string $uid = ''): array {
		$missing = [];
		foreach (['pdftotext', 'pdftoppm'] as $n) {
			if (!$this->tools->has($n)) {
				$missing[] = $n;
			}
		}
		if ($this->cutter() === null) {
			$missing[] = 'qpdf | pdfseparate + pdfunite';
		}
		return [
			'available' => $missing === [], 'cutter' => $this->cutter(), 'missing' => $missing,
			'auto' => $uid === '' ? true : $this->settings->get($uid, 'stack_auto') === '1',
			'mode' => $uid === '' ? 'conservative' : $this->mode($uid),
			'hint' => 'apt-get install -y poppler-utils qpdf',
		];
	}

	public function mode(string $uid): string {
		$m = $this->settings->get($uid, 'stack_mode');
		return in_array($m, ['conservative', 'balanced', 'aggressive'], true) ? $m : 'conservative';
	}

	public function enabled(): bool {
		return $this->status()['available'];
	}

	private function tmpDir(): string {
		$d = sys_get_temp_dir() . '/pfstack' . bin2hex(random_bytes(6));
		mkdir($d, 0700);
		return $d;
	}

	private static function rmrf(string $d): void {
		foreach (glob($d . '/*') ?: [] as $f) {
			@unlink($f);
		}
		@rmdir($d);
	}

	/**
	 * Per page features of a local PDF: text, share of dark pixels, size.
	 * @return list<array>|null null when the file cannot be read as a PDF with several pages
	 */
	public function pages(string $local): ?array {
		if (!$this->enabled() || !is_file($local)) {
			return null;
		}
		$r = $this->tools->run('pdftotext', ['-enc', 'UTF-8', $local, '-'], 90);
		if ($r['code'] !== 0) {
			return null;
		}
		$texts = explode("\f", $r['out']);
		if (end($texts) === '') {
			array_pop($texts);
		}
		$n = count($texts);
		if ($n < 2 || $n > self::MAX_PAGES) {
			return null;
		}
		$dir = $this->tmpDir();
		try {
			$g = $this->tools->run('pdftoppm', ['-r', '20', '-gray', $local, $dir . '/p'], 120);
			if ($g['code'] !== 0) {
				return null;
			}
			$files = glob($dir . '/p-*.pgm') ?: [];
			sort($files, SORT_NATURAL);
			if (count($files) !== $n) {
				$n = min($n, count($files));
			}
			$pages = [];
			for ($i = 0; $i < $n; $i++) {
				$px = self::pgm($files[$i] ?? '');
				$text = trim((string)$texts[$i]);
				$lines = array_values(array_filter(array_map('trim', preg_split('/\R/u', $text) ?: []), fn ($l) => $l !== ''));
				$sheet = $px !== null && SeparatorSheet::looksLikeSheet($px['top'], $px['ink']);
				$pages[] = [
					'index' => $i + 1, 'text' => mb_substr($text, 0, 3000), 'inkRatio' => $px['ink'] ?? 0.0, 'words' => preg_match_all('/\S+/u', $text) ?: 0,
					'hasSeparatorCode' => $sheet || preg_match('/paperflow[\s_:\-]*separator/i', $text) === 1,
					'firstLines' => array_slice($lines, 0, 3), 'senderGuess' => $lines[0] ?? '', 'width' => $px['w'] ?? null, 'height' => $px['h'] ?? null,
				];
			}
			return $pages;
		} finally {
			self::rmrf($dir);
		}
	}

	/** dark share of a binary PGM (P5) @return array{w:int,h:int,ink:float,top:float}|null */
	public static function pgm(string $file): ?array {
		$b = @file_get_contents($file);
		if (!is_string($b) || preg_match('/^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/', $b, $m) !== 1) {
			return null;
		}
		$w = (int)$m[1];
		$h = (int)$m[2];
		$data = substr($b, strlen($m[0]));
		if ($w < 1 || $h < 1 || strlen($data) < $w * $h) {
			return null;
		}
		$dark = 0;
		$topDark = 0;
		$topRows = max(1, (int)floor($h * 0.1));
		$counts = count_chars(substr($data, 0, $w * $h), 1);
		foreach ($counts as $byte => $c) {
			if ($byte < 215) {
				$dark += $c;
			}
		}
		$top = count_chars(substr($data, 0, $w * $topRows), 1);
		foreach ($top as $byte => $c) {
			if ($byte < 128) {
				$topDark += $c;
			}
		}
		return ['w' => $w, 'h' => $h, 'ink' => $dark / ($w * $h), 'top' => $topDark / ($w * $topRows)];
	}

	/**
	 * Where do the documents of this PDF begin?
	 * @return array{pages:int,documents:list<array>,separators:list<int>,uncertain:list<int>,dropped:list<int>,boundaries:list<array>,explicit:bool,duplex:bool}|null
	 *         null: not a stack (or the feature is off)
	 */
	public function analyze(string $local, string $uid = ''): ?array {
		$pages = $this->pages($local);
		if ($pages === null) {
			return null;
		}
		$d = StackSplit::detect($pages, ['aggressiveness' => $uid === '' ? 'conservative' : $this->mode($uid)]);
		$codes = array_values(array_map(fn ($p) => $p['index'], array_filter($pages, fn ($p) => $p['hasSeparatorCode'])));
		if (count($d['documents']) < 2 && $d['uncertain'] === []) {
			return null;
		}
		return $d + ['pages' => count($pages), 'explicit' => $codes !== [], 'codePages' => $codes];
	}

	/** is a list of ranges a valid cut of a PDF with $n pages? @param list<array{from:int,to:int}> $ranges */
	public static function validRanges(array $ranges, int $n): bool {
		$prev = 0;
		foreach ($ranges as $r) {
			if (!isset($r['from'], $r['to']) || (int)$r['from'] < 1 || (int)$r['to'] < (int)$r['from'] || (int)$r['to'] > $n || (int)$r['from'] <= $prev) {
				return false;
			}
			$prev = (int)$r['to'];
		}
		return $ranges !== [];
	}

	/**
	 * Cuts a PDF into parts (one temp file per range).
	 * @param list<array{from:int,to:int}> $ranges
	 * @return list<string> temp file paths in order; the caller deletes them
	 */
	public function cut(string $local, array $ranges): array {
		$mode = $this->cutter() ?? throw new \RuntimeException('no cutting tool');
		$out = [];
		$dir = $this->tmpDir();
		try {
			foreach ($ranges as $i => $r) {
				$dest = (string)tempnam(sys_get_temp_dir(), 'pfpart');
				$a = (int)$r['from'];
				$b = (int)$r['to'];
				if ($mode === 'qpdf') {
					$x = $this->tools->run('qpdf', ['--empty', '--pages', $local, $a . '-' . $b, '--', $dest], 120);
					if ($x['code'] > 3) { // qpdf: 3 = warnings
						throw new \RuntimeException('qpdf: ' . $x['err']);
					}
				} elseif ($a === $b) {
					$x = $this->tools->run('pdfseparate', ['-f', (string)$a, '-l', (string)$a, $local, $dest], 60);
					if ($x['code'] !== 0) {
						throw new \RuntimeException('pdfseparate: ' . $x['err']);
					}
				} else {
					$x = $this->tools->run('pdfseparate', ['-f', (string)$a, '-l', (string)$b, $local, $dir . '/' . $i . '-%d.pdf'], 90);
					$files = [];
					for ($p = $a; $p <= $b; $p++) {
						$files[] = $dir . '/' . $i . '-' . $p . '.pdf';
					}
					if ($x['code'] !== 0 || array_filter($files, fn ($f) => !is_file($f)) !== []) {
						throw new \RuntimeException('pdfseparate: ' . $x['err']);
					}
					$u = $this->tools->run('pdfunite', array_merge($files, [$dest]), 90);
					if ($u['code'] !== 0) {
						throw new \RuntimeException('pdfunite: ' . $u['err']);
					}
				}
				if (!is_file($dest) || filesize($dest) < 100) {
					throw new \RuntimeException('empty part');
				}
				$out[] = $dest;
			}
		} catch (\Throwable $e) {
			foreach ($out as $f) {
				@unlink($f);
			}
			throw $e;
		} finally {
			self::rmrf($dir);
		}
		return $out;
	}
}
