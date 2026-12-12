<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Archive serial numbers (ASN): a number per document that is also printed as a QR label for the paper original. Stick the label on
 * the paper (or its folder), scan the paper, and later any phone camera that reads the label opens the document in Paperflow.
 *
 * This class makes the printable A4 label sheets (pure PDF, no libraries) and checks the numbers.
 */
final class Asn {
	public const MAX = 2000000000;
	public const MAX_LABELS = 480;

	/** name => [columns, rows, label width mm, label height mm, left margin mm, top margin mm, qr side mm, number font pt] */
	public const LAYOUTS = [
		'l24' => [3, 8, 70.0, 36.0, 0.0, 4.5, 26.0, 22.0],
		'l65' => [5, 13, 38.1, 21.2, 4.65, 10.7, 16.0, 11.5],
	];

	/** @return ?int the number ("42", "ASN 42", "#42", "000042"), null for empty input; anything else throws */
	public static function parse(mixed $v): ?int {
		if ($v === null || $v === '') {
			return null;
		}
		$str = is_int($v) ? (string)$v : trim((string)preg_replace('/^(asn|#)\s*/i', '', trim((string)$v)));
		if (preg_match('/^\d{1,10}$/', $str) !== 1) {
			throw new \InvalidArgumentException('asn');
		}
		$n = (int)$str;
		if ($n < 1 || $n > self::MAX) {
			throw new \InvalidArgumentException('asn');
		}
		return $n;
	}

	public static function format(int $n): string {
		return sprintf('%06d', $n);
	}

	/** what the QR code holds: a link that opens the document, whatever device scans it */
	public static function url(string $appUrl, int $n): string {
		return rtrim($appUrl, '#/') . '/#asn/' . $n;
	}

	public static function perSheet(string $layout): int {
		$l = self::LAYOUTS[$layout] ?? self::LAYOUTS['l24'];
		return $l[0] * $l[1];
	}

	private static function esc(string $s): string {
		return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], (string)@iconv('UTF-8', 'Windows-1252//TRANSLIT', $s));
	}

	/**
	 * @param int $from first number
	 * @param int $count how many labels (1..MAX_LABELS)
	 * @param int $skip labels already used on the first sheet (a part used sheet)
	 * @param bool $guides thin outlines around every label (test print on plain paper)
	 * @return string a PDF, one A4 page per sheet
	 */
	public static function labelsPdf(string $appUrl, int $from, int $count, int $skip = 0, string $layout = 'l24', bool $guides = false): string {
		if ($from < 1 || $from + $count - 1 > self::MAX || $count < 1 || $count > self::MAX_LABELS) {
			throw new \InvalidArgumentException('range');
		}
		[$cols, $rows, $lw, $lh, $mx, $my, $qrSide, $numPt] = self::LAYOUTS[$layout] ?? self::LAYOUTS['l24'];
		$per = $cols * $rows;
		$skip = max(0, min($per - 1, $skip));
		$mm = 72.0 / 25.4;
		$pages = (int)ceil(($skip + $count) / $per);
		$streams = [];
		for ($i = 0; $i < $count; $i++) {
			$slot = $skip + $i;
			$page = intdiv($slot, $per);
			$pos = $slot % $per;
			$col = $pos % $cols;
			$row = intdiv($pos, $cols);
			$n = $from + $i;
			$x = ($mx + $col * $lw) * $mm;
			$yTop = 842.0 - ($my + $row * $lh) * $mm;
			$w = $lw * $mm;
			$h = $lh * $mm;
			$c = &$streams[$page];
			$c ??= '';
			if ($guides) {
				$c .= sprintf("0.8 0.8 0.8 RG 0.4 w %.2f %.2f %.2f %.2f re S\n", $x, $yTop - $h, $w, $h);
			}
			// QR, vertically centred, with a quiet zone of at least four modules
			$qr = QrEncoder::encode(self::url($appUrl, $n), 'M');
			$size = $qr['size'];
			$side = min($qrSide, $h - 2.0) * $mm;
			$mod = floor($side / $size * 100) / 100;
			$pad = max(1.5 * $mm, 4 * $mod);
			$qx = $x + $pad;
			$qy = $yTop - ($h - $size * $mod) / 2 - $size * $mod;
			$c .= "0 0 0 rg\n";
			foreach ($qr['modules'] as $r => $line) {
				$run = null;
				foreach ($line as $cc => $v) {
					if ($v && $run === null) {
						$run = $cc;
					}
					if ((!$v || $cc === $size - 1) && $run !== null) {
						$end = $v ? $cc + 1 : $cc;
						$c .= sprintf("%.2f %.2f %.2f %.2f re f\n", $qx + $run * $mod, $qy + ($size - 1 - $r) * $mod, ($end - $run) * $mod, $mod);
						$run = null;
					}
				}
			}
			// the words: ASN, the number (big), the brand (small)
			$tx = $qx + $size * $mod + max(2.5 * $mm, 3 * $mod);
			$room = $x + $w - $tx - 1.5 * $mm;
			$num = self::format($n);
			$pt = $numPt;
			while ($pt > 6 && MiniPdf::width($num, $pt) * 1.07 > $room) {
				$pt -= 0.5;
			}
			$mid = $yTop - $h / 2;
			$c .= sprintf("BT /F1 %.1f Tf 0.35 0.35 0.4 rg %.2f %.2f Td (ASN) Tj ET\n", $pt * 0.5, $tx, $mid + $pt * 0.62);
			$c .= sprintf("BT /F2 %.1f Tf 0 0 0 rg %.2f %.2f Td (%s) Tj ET\n", $pt, $tx, $mid - $pt * 0.42, self::esc($num));
			$c .= sprintf("BT /F1 %.1f Tf 0.5 0.5 0.55 rg %.2f %.2f Td (Paperflow) Tj ET\n", max(5.0, $pt * 0.38), $tx, $mid - $pt * 0.42 - max(7.0, $pt * 0.62));
			unset($c);
		}
		// objects: 1 catalog, 2 pages, 3/4 fonts, then page + content pairs
		$kids = [];
		$objs = [];
		for ($p = 0; $p < $pages; $p++) {
			$kids[] = (5 + $p * 2) . ' 0 R';
			$stream = $streams[$p] ?? '';
			$objs[5 + $p * 2] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' . (6 + $p * 2) . ' 0 R >>';
			$objs[6 + $p * 2] = '<< /Length ' . strlen($stream) . " >>\nstream\n" . $stream . "endstream";
		}
		$objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
		$objs[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . $pages . ' >>';
		$objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
		$objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
		ksort($objs);
		$out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
		$off = [];
		foreach ($objs as $id => $body) {
			$off[$id] = strlen($out);
			$out .= $id . " 0 obj\n" . $body . "\nendobj\n";
		}
		$xref = strlen($out);
		$total = count($objs) + 1;
		$out .= "xref\n0 " . $total . "\n0000000000 65535 f \n";
		foreach ($objs as $id => $_) {
			$out .= sprintf("%010d 00000 n \n", $off[$id]);
		}
		return $out . "trailer\n<< /Size " . $total . " /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
	}
}
