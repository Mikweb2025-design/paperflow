<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Pure-PHP text extraction for simple digital PDFs (used when poppler's pdftotext is not installed).
 * Reads the content streams (FlateDecode or plain), follows the text operators Tj, TJ, ', " and the
 * positioning operators for line breaks. Standard (WinAnsi) fonts only; CID fonts give no text, which
 * the caller treats as "needs OCR".
 */
final class PdfText {
	public const MAX_BYTES = 30 * 1024 * 1024;

	public static function isPdf(string $data): bool {
		return str_starts_with(ltrim(substr($data, 0, 1024)), '%PDF');
	}

	/** number of pages (count of /Type /Page objects) */
	public static function pages(string $data): int {
		return max(preg_match_all('/\/Type\s*\/Page(?![s\w])/', $data), 0);
	}

	public static function extract(string $data): string {
		if (!self::isPdf($data) || strlen($data) > self::MAX_BYTES) {
			return '';
		}
		$out = [];
		$off = 0;
		while (($p = strpos($data, 'stream', $off)) !== false) {
			// skip "endstream"
			if ($p >= 3 && substr($data, $p - 3, 3) === 'end') {
				$off = $p + 6;
				continue;
			}
			$dictStart = strrpos(substr($data, max(0, $p - 2048), min(2048, $p)), '<<');
			$dict = $dictStart === false ? '' : substr($data, max(0, $p - 2048) + $dictStart, $p - (max(0, $p - 2048) + $dictStart));
			$start = $p + 6;
			if (($data[$start] ?? '') === "\r") {
				$start++;
			}
			if (($data[$start] ?? '') === "\n") {
				$start++;
			}
			$end = strpos($data, 'endstream', $start);
			if ($end === false) {
				break;
			}
			$raw = rtrim(substr($data, $start, $end - $start), "\r\n");
			$off = $end + 9;
			if (preg_match('/\/Subtype\s*\/(Image|Type1C|CIDFontType0C|OpenType)|\/Type\s*\/(XRef|ObjStm|Metadata|EmbeddedFile)|\/Length1|\/Length2/', $dict) === 1) {
				continue;
			}
			if (str_contains($dict, '/FlateDecode')) {
				$dec = @gzuncompress($raw);
				if ($dec === false) {
					$dec = @gzinflate(substr($raw, 2));
				}
				if ($dec === false) {
					continue;
				}
				$raw = $dec;
			} elseif (preg_match('/\/Filter/', $dict) === 1) {
				continue; // other filters (DCT, LZW, ASCII85) are not text content
			}
			if (!str_contains($raw, 'BT')) {
				continue;
			}
			$t = self::content($raw);
			if (trim($t) !== '') {
				$out[] = $t;
			}
		}
		$text = implode("\n", $out);
		if (!mb_check_encoding($text, 'UTF-8')) {
			$text = (string)mb_convert_encoding($text, 'UTF-8', 'Windows-1252');
		}
		$text = Text::clean($text);
		// glyph ids of CID fonts come out as control characters: no usable text
		$ctrl = preg_match_all('/[\x00-\x08\x0E-\x1F]/', $text);
		if ($text === '' || $ctrl > strlen($text) / 10) {
			return '';
		}
		return $text;
	}

	/** interprets one content stream */
	public static function content(string $s): string {
		$out = '';
		$len = strlen($s);
		$stack = [];
		$i = 0;
		$lastY = null;
		while ($i < $len) {
			$c = $s[$i];
			if ($c === '(') {
				[$str, $i] = self::literal($s, $i);
				$stack[] = ['s', $str];
				continue;
			}
			if ($c === '<' && ($s[$i + 1] ?? '') !== '<') {
				$e = strpos($s, '>', $i);
				if ($e === false) {
					break;
				}
				$hex = (string)preg_replace('/[^0-9a-fA-F]/', '', substr($s, $i + 1, $e - $i - 1));
				if (strlen($hex) % 2 === 1) {
					$hex .= '0';
				}
				$stack[] = ['s', (string)hex2bin($hex)];
				$i = $e + 1;
				continue;
			}
			if ($c === '[') {
				$stack[] = ['[', null];
				$i++;
				continue;
			}
			if ($c === ']') {
				$arr = [];
				while ($stack !== [] && ($top = array_pop($stack))[0] !== '[') {
					array_unshift($arr, $top);
				}
				$stack[] = ['a', $arr];
				$i++;
				continue;
			}
			if ($c === '%') {
				$e = strpos($s, "\n", $i);
				$i = $e === false ? $len : $e + 1;
				continue;
			}
			if (ctype_space($c)) {
				$i++;
				continue;
			}
			if (preg_match('/\G[+\-]?(?:\d+\.?\d*|\.\d+)/', $s, $m, 0, $i) === 1) {
				$stack[] = ['n', (float)$m[0]];
				$i += strlen($m[0]);
				continue;
			}
			if (preg_match('/\G[A-Za-z\'"*]+[0-9]?/', $s, $m, 0, $i) === 1) {
				$op = $m[0];
				$i += strlen($op);
				switch ($op) {
					case 'Tj':
					case "'":
					case '"':
						if ($op !== 'Tj') {
							$out .= "\n";
						}
						$top = end($stack);
						if ($top !== false && $top[0] === 's') {
							$out .= $top[1];
						}
						break;
					case 'TJ':
						$top = end($stack);
						if ($top !== false && $top[0] === 'a') {
							foreach ($top[1] as $el) {
								if ($el[0] === 's') {
									$out .= $el[1];
								} elseif ($el[0] === 'n' && $el[1] < -180) {
									$out .= ' ';
								}
							}
						}
						break;
					case 'Td':
					case 'TD':
						$n = array_values(array_filter($stack, fn ($x) => $x[0] === 'n'));
						$ty = $n === [] ? 0 : end($n)[1];
						$tx = count($n) >= 2 ? $n[count($n) - 2][1] : 0;
						if (abs($ty) > 0.01) {
							$out .= "\n";
						} elseif ($tx > 0.01 && $out !== '' && !str_ends_with($out, ' ')) {
							$out .= ' ';
						}
						break;
					case 'Tm':
						$n = array_values(array_filter($stack, fn ($x) => $x[0] === 'n'));
						$y = $n === [] ? null : end($n)[1];
						if ($lastY !== null && $y !== null && abs($y - $lastY) > 0.5) {
							$out .= "\n";
						} elseif ($out !== '' && !str_ends_with($out, ' ') && !str_ends_with($out, "\n")) {
							$out .= ' ';
						}
						$lastY = $y;
						break;
					case 'T*':
						$out .= "\n";
						break;
					case 'ET':
						if (!str_ends_with($out, "\n")) {
							$out .= "\n";
						}
						break;
					case 'BI':
						$e = strpos($s, 'EI', $i);
						$i = $e === false ? $len : $e + 2;
						break;
				}
				$stack = [];
				continue;
			}
			$i++;
		}
		return $out;
	}

	/** reads a (literal string) with escapes and nested parentheses @return array{0:string,1:int} */
	private static function literal(string $s, int $i): array {
		$depth = 0;
		$out = '';
		$len = strlen($s);
		for ($i++; $i < $len; $i++) {
			$c = $s[$i];
			if ($c === '\\') {
				$n = $s[$i + 1] ?? '';
				$map = ['n' => "\n", 'r' => "\r", 't' => "\t", 'b' => "\x08", 'f' => "\x0C", '(' => '(', ')' => ')', '\\' => '\\'];
				if (isset($map[$n])) {
					$out .= $map[$n];
					$i++;
				} elseif (ctype_digit($n)) {
					preg_match('/\G[0-7]{1,3}/', $s, $m, 0, $i + 1);
					$out .= chr(octdec($m[0]) & 0xFF);
					$i += strlen($m[0]);
				} elseif ($n === "\n" || $n === "\r") {
					$i++;
				}
				continue;
			}
			if ($c === '(') {
				$depth++;
			} elseif ($c === ')') {
				if ($depth === 0) {
					return [$out, $i + 1];
				}
				$depth--;
			}
			$out .= $c;
		}
		return [$out, $i];
	}
}
