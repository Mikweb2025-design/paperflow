<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** A tiny PDF writer for text summaries: A4 pages, Helvetica (WinAnsi), a title, bold and normal lines. */
final class MiniPdf {
	private static function esc(string $s): string {
		$s = (string)@iconv('UTF-8', 'Windows-1252//TRANSLIT', $s);
		return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', '', ''], $s);
	}

	/** Helvetica advance widths (1/1000 em) for the common characters; others count as 556 */
	private const W = [' ' => 278, 'i' => 222, 'j' => 222, 'l' => 222, 'f' => 278, 't' => 278, 'r' => 333, 'I' => 278, '.' => 278, ',' => 278, ':' => 278, ';' => 278, '-' => 333, '(' => 333, ')' => 333,
		'm' => 833, 'w' => 722, 'M' => 833, 'W' => 944, 'A' => 667, 'B' => 667, 'C' => 722, 'D' => 722, 'E' => 667, 'G' => 778, 'H' => 722, 'K' => 667, 'N' => 722, 'O' => 778, 'Q' => 778, 'R' => 722,
		'S' => 667, 'U' => 722, 'V' => 667, 'X' => 667, 'Y' => 667, 'Z' => 611, 'F' => 611, 'T' => 611, 'L' => 556, 'P' => 667, 'J' => 500, 'c' => 500, 'k' => 500, 's' => 500, 'v' => 500, 'x' => 500,
		'y' => 500, 'z' => 500, '"' => 355, "'" => 191, '/' => 278, '%' => 889, '@' => 1015];

	public static function width(string $s, float $size): float {
		$w = 0;
		foreach (mb_str_split($s) as $ch) {
			$w += self::W[$ch] ?? 556;
		}
		return $w * $size / 1000;
	}

	/** @return list<string> */
	public static function wrap(string $text, float $size, float $max): array {
		$out = [];
		$line = '';
		foreach (preg_split('/\s+/u', trim($text)) ?: [] as $word) {
			$try = $line === '' ? $word : $line . ' ' . $word;
			if ($line !== '' && self::width($try, $size) > $max) {
				$out[] = $line;
				$line = $word;
			} else {
				$line = $try;
			}
		}
		if ($line !== '') {
			$out[] = $line;
		}
		return $out;
	}

	/**
	 * A DIN-5008-like business letter on one or more A4 pages: sender line, address window, date, bold subject,
	 * references, wrapped paragraphs, closing and the name. $l = Cancellation::letter() shape.
	 */
	public static function letter(array $l): string {
		$pages = [];
		$cur = '';
		$y = 0.0;
		$left = 70.0;
		$maxW = 595 - $left - 60;
		$text = function (float $x, float $yy, string $s, string $font, float $size, string $rgb = '0.12 0.12 0.16') use (&$cur) {
			$cur .= 'BT ' . $font . ' ' . $size . ' Tf ' . $rgb . ' rg ' . round($x, 2) . ' ' . round($yy, 2) . ' Td (' . self::esc($s) . ") Tj ET\n";
		};
		$newPage = function () use (&$cur, &$y, &$pages) {
			if ($cur !== '') {
				$pages[] = $cur;
			}
			$cur = "0.43 0.36 0.96 rg 0 836 595 6 re f\n";
			$y = 780.0;
		};
		$need = function (float $h) use (&$y, $newPage) {
			if ($y - $h < 70) {
				$newPage();
			}
		};
		$newPage();
		$s = $l['sender'];
		// sender block top right
		$sy = 790.0;
		foreach (array_merge([$s['name']], $s['lines']) as $i => $line) {
			if ($line === '') {
				continue;
			}
			$text(595 - 60 - self::width($line, $i === 0 ? 10 : 9), $sy, $line, $i === 0 ? '/F2' : '/F1', $i === 0 ? 10 : 9, '0.3 0.3 0.36');
			$sy -= 12;
		}
		// return line + address window (DIN 5008: 45 mm from the top)
		$y = 842 - 45 * 2.835;
		$ret = implode(' · ', array_filter(array_merge([$s['name']], $s['lines'])));
		if ($ret !== '') {
			$text($left, $y, mb_substr($ret, 0, 90), '/F1', 7, '0.45 0.45 0.5');
			$cur .= '0.75 0.75 0.8 RG 0.4 w ' . $left . ' ' . ($y - 3) . ' m ' . ($left + min(240, self::width(mb_substr($ret, 0, 90), 7))) . ' ' . ($y - 3) . " l S\n";
		}
		$y -= 18;
		foreach (array_merge([$l['recipient']['name']], $l['recipient']['lines']) as $line) {
			if ($line !== '') {
				$text($left, $y, $line, '/F1', 11);
				$y -= 14;
			}
		}
		$y = min($y, 842 - 105 * 2.835) - 10;
		$text(595 - 60 - self::width($l['date'], 10), $y, $l['date'], '/F1', 10, '0.3 0.3 0.36');
		$y -= 34;
		foreach (self::wrap($l['subject'], 12, $maxW) as $line) {
			$text($left, $y, $line, '/F2', 12);
			$y -= 16;
		}
		foreach ($l['refs'] as $r) {
			$text($left, $y, $r, '/F1', 10, '0.3 0.3 0.36');
			$y -= 13;
		}
		$y -= 16;
		$text($left, $y, $l['salutation'], '/F1', 11);
		$y -= 22;
		foreach ($l['paragraphs'] as $para) {
			$wrapped = self::wrap($para, 11, $maxW);
			$need(15 * count($wrapped));
			foreach ($wrapped as $line) {
				$text($left, $y, $line, '/F1', 11);
				$y -= 15;
			}
			$y -= 9;
		}
		$need(80);
		$y -= 4;
		$text($left, $y, $l['closing'], '/F1', 11);
		$y -= 52;
		$cur .= '0.6 0.6 0.66 RG 0.5 w ' . $left . ' ' . ($y + 12) . ' m ' . ($left + 170) . ' ' . ($y + 12) . " l S\n";
		$text($left, $y, $s['name'], '/F1', 11);
		$pages[] = $cur;
		return self::assemble($pages);
	}

	/** @param list<string> $pages content streams */
	private static function assemble(array $pages): string {
		$objs = [];
		$objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
		$kids = [];
		$n = 5;
		$pageObjs = [];
		foreach ($pages as $content) {
			$pid = $n++;
			$cid = $n++;
			$kids[] = $pid . ' 0 R';
			$pageObjs[$pid] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' . $cid . ' 0 R >>';
			$pageObjs[$cid] = '<< /Length ' . strlen($content) . " >>\nstream\n" . $content . "\nendstream";
		}
		$objs[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($kids) . ' >>';
		$objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
		$objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
		$objs += $pageObjs;
		ksort($objs);
		$out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
		$offsets = [];
		foreach ($objs as $id => $body) {
			$offsets[$id] = strlen($out);
			$out .= $id . " 0 obj\n" . $body . "\nendobj\n";
		}
		$xref = strlen($out);
		$max = max(array_keys($objs));
		$out .= "xref\n0 " . ($max + 1) . "\n0000000000 65535 f \n";
		for ($i = 1; $i <= $max; $i++) {
			$out .= isset($offsets[$i]) ? sprintf("%010d 00000 n \n", $offsets[$i]) : "0000000000 65535 f \n";
		}
		$out .= "trailer\n<< /Size " . ($max + 1) . " /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
		return $out;
	}

	/** @param list<array{0:string,1:string}> $lines [style ('b' or ''), text] */
	public static function render(string $title, array $lines): string {
		$pages = [];
		$y = 0;
		$cur = '';
		$start = function () use (&$cur, &$y, $title, &$pages) {
			$cur = "0.43 0.36 0.96 rg 50 800 6 22 re f\nBT /F2 18 Tf 0.1 0.1 0.15 rg 64 804 Td (" . self::esc($title) . ") Tj ET\n";
			$cur .= "0.85 0.85 0.9 RG 50 790 m 545 790 l S\n";
			$y = 766;
		};
		$start();
		foreach ($lines as [$style, $text]) {
			if ($y < 60) {
				$pages[] = $cur;
				$start();
			}
			$font = $style === 'b' ? '/F2 11' : '/F1 9.5';
			$cur .= 'BT ' . $font . ' Tf ' . ($style === 'b' ? '0.1 0.1 0.15' : '0.25 0.25 0.3') . ' rg ' . ($style === 'b' ? 50 : 62) . ' ' . $y . ' Td (' . self::esc($text) . ") Tj ET\n";
			$y -= $style === 'b' ? 18 : 14;
		}
		$pages[] = $cur;
		return self::assemble($pages);
	}
}
