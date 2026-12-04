<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The printable separator sheet of the Stack Splitter: one A4 page with a solid black band, the words PAPERFLOW SEPARATOR
 * (found by the text layer or OCR) and a QR code with the same words. Print it once, put a copy between the documents of a
 * scan stack. A scanner without text recognition still sees the black band, which is what ink() looks for.
 */
final class SeparatorSheet {
	public const BAND = 0.16; // share of the page height covered by the black band

	private const TEXT = [
		'en' => ['How to use', 'Print this sheet once and put a copy between the documents of a stack before you scan it.', 'Paperflow cuts the scan at every sheet like this one and files each document on its own.', 'The sheet itself is not kept.'],
		'de' => ['So funktioniert es', 'Dieses Blatt einmal drucken und vor dem Scannen als Trennblatt zwischen die Dokumente eines Stapels legen.', 'Paperflow schneidet den Scan an jedem solchen Blatt und legt jedes Dokument einzeln ab.', 'Das Blatt selbst wird nicht aufbewahrt.'],
		'it' => ['Come si usa', 'Stampa questo foglio una volta e mettine una copia tra i documenti di una pila prima di scansionarla.', 'Paperflow taglia la scansione a ogni foglio come questo e archivia ogni documento da solo.', 'Il foglio stesso non viene conservato.'],
	];

	private static function esc(string $s): string {
		$s = (string)@iconv('UTF-8', 'Windows-1252//TRANSLIT', $s);
		return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', '', ''], $s);
	}

	/** @return string a one page PDF */
	public static function pdf(string $lang = 'en'): string {
		$tx = self::TEXT[$lang] ?? self::TEXT['en'];
		$w = 595.0;
		$h = 842.0;
		$c = '';
		$bandH = $h * self::BAND;
		$c .= sprintf("0 0 0 rg 0 %.2f %.2f %.2f re f\n", $h - $bandH, $w, $bandH);
		$title = StackSplit::PAYLOAD;
		$size = 34.0;
		$tw = MiniPdf::width($title, $size) * 1.07;
		$c .= sprintf("BT /F2 %.1f Tf 1 1 1 rg %.2f %.2f Td (%s) Tj ET\n", $size, ($w - $tw) / 2, $h - $bandH / 2 - 12, self::esc($title));
		// the QR code, centred, 9 mm quiet zone is part of the white page
		$qr = QrEncoder::encode(StackSplit::separatorPayload(), 'M');
		$n = $qr['size'];
		$mod = floor(300.0 / $n * 10) / 10;
		$side = $mod * $n;
		$x0 = ($w - $side) / 2;
		$y0 = $h - $bandH - 70 - $side;
		$c .= "0 0 0 rg\n";
		foreach ($qr['modules'] as $r => $row) {
			$run = null;
			foreach ($row as $col => $v) {
				if ($v && $run === null) {
					$run = $col;
				}
				if ((!$v || $col === $n - 1) && $run !== null) {
					$end = $v ? $col + 1 : $col;
					$c .= sprintf("%.2f %.2f %.2f %.2f re f\n", $x0 + $run * $mod, $y0 + ($n - 1 - $r) * $mod, ($end - $run) * $mod, $mod);
					$run = null;
				}
			}
		}
		$y = $y0 - 46;
		$c .= sprintf("BT /F2 14 Tf 0.1 0.1 0.15 rg 60 %.2f Td (%s) Tj ET\n", $y, self::esc($tx[0]));
		$y -= 22;
		foreach (array_slice($tx, 1) as $para) {
			foreach (MiniPdf::wrap($para, 12.0, $w - 120) as $line) {
				$c .= sprintf("BT /F1 12 Tf 0.25 0.25 0.3 rg 60 %.2f Td (%s) Tj ET\n", $y, self::esc($line));
				$y -= 17;
			}
			$y -= 6;
		}
		$objs = [
			1 => '<< /Type /Catalog /Pages 2 0 R >>',
			2 => '<< /Type /Pages /Kids [5 0 R] /Count 1 >>',
			3 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
			4 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
			5 => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>',
			6 => '<< /Length ' . strlen($c) . " >>\nstream\n" . $c . "endstream",
		];
		$out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
		$off = [];
		foreach ($objs as $id => $body) {
			$off[$id] = strlen($out);
			$out .= $id . " 0 obj\n" . $body . "\nendobj\n";
		}
		$xref = strlen($out);
		$out .= "xref\n0 7\n0000000000 65535 f \n";
		for ($i = 1; $i <= 6; $i++) {
			$out .= sprintf("%010d 00000 n \n", $off[$i]);
		}
		return $out . "trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
	}

	/**
	 * Does a page look like the separator sheet without reading its text? A wide dark band along the top edge: at least 85 % of
	 * the top tenth of the page is dark, while the rest of the page is mostly white.
	 * @param float $topDark dark share of the first 10 % of the rows 0..1
	 * @param float $ink dark share of the whole page 0..1
	 */
	public static function looksLikeSheet(float $topDark, float $ink): bool {
		return $topDark >= 0.85 && $ink >= 0.08 && $ink <= 0.4;
	}
}
