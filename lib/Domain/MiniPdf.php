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
}
