<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * QR Code model 2 encoder (ISO/IEC 18004), byte mode, versions 1-40, error correction L/M/Q/H (default M):
 * Reed-Solomon over GF(256), all eight masks scored with the standard penalty rules, format and version info.
 * Pure PHP; js/pf-qr.js is a line-by-line port and must produce the same matrix (tests/frontend/qr.test.js).
 */
final class QrEncoder {
	/** per version 1..40: [ec codewords per block, blocks group 1, data codewords group 1, blocks group 2, data codewords group 2] */
	private const BLOCKS = [
		'L' => [[7,1,19,0,0],[10,1,34,0,0],[15,1,55,0,0],[20,1,80,0,0],[26,1,108,0,0],[18,2,68,0,0],[20,2,78,0,0],[24,2,97,0,0],[30,2,116,0,0],[18,2,68,2,69],[20,4,81,0,0],[24,2,92,2,93],[26,4,107,0,0],[30,3,115,1,116],[22,5,87,1,88],[24,5,98,1,99],[28,1,107,5,108],[30,5,120,1,121],[28,3,113,4,114],[28,3,107,5,108],[28,4,116,4,117],[28,2,111,7,112],[30,4,121,5,122],[30,6,117,4,118],[26,8,106,4,107],[28,10,114,2,115],[30,8,122,4,123],[30,3,117,10,118],[30,7,116,7,117],[30,5,115,10,116],[30,13,115,3,116],[30,17,115,0,0],[30,17,115,1,116],[30,13,115,6,116],[30,12,121,7,122],[30,6,121,14,122],[30,17,122,4,123],[30,4,122,18,123],[30,20,117,4,118],[30,19,118,6,119]],
		'M' => [[10,1,16,0,0],[16,1,28,0,0],[26,1,44,0,0],[18,2,32,0,0],[24,2,43,0,0],[16,4,27,0,0],[18,4,31,0,0],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44],[30,1,50,4,51],[22,6,36,2,37],[22,8,37,1,38],[24,4,40,5,41],[24,5,41,5,42],[28,7,45,3,46],[28,10,46,1,47],[26,9,43,4,44],[26,3,44,11,45],[26,3,41,13,42],[26,17,42,0,0],[28,17,46,0,0],[28,4,47,14,48],[28,6,45,14,46],[28,8,47,13,48],[28,19,46,4,47],[28,22,45,3,46],[28,3,45,23,46],[28,21,45,7,46],[28,19,47,10,48],[28,2,46,29,47],[28,10,46,23,47],[28,14,46,21,47],[28,14,46,23,47],[28,12,47,26,48],[28,6,47,34,48],[28,29,46,14,47],[28,13,46,32,47],[28,40,47,7,48],[28,18,47,31,48]],
		'Q' => [[13,1,13,0,0],[22,1,22,0,0],[18,2,17,0,0],[26,2,24,0,0],[18,2,15,2,16],[24,4,19,0,0],[18,2,14,4,15],[22,4,18,2,19],[20,4,16,4,17],[24,6,19,2,20],[28,4,22,4,23],[26,4,20,6,21],[24,8,20,4,21],[20,11,16,5,17],[30,5,24,7,25],[24,15,19,2,20],[28,1,22,15,23],[28,17,22,1,23],[26,17,21,4,22],[30,15,24,5,25],[28,17,22,6,23],[30,7,24,16,25],[30,11,24,14,25],[30,11,24,16,25],[30,7,24,22,25],[28,28,22,6,23],[30,8,23,26,24],[30,4,24,31,25],[30,1,23,37,24],[30,15,24,25,25],[30,42,24,1,25],[30,10,24,35,25],[30,29,24,19,25],[30,44,24,7,25],[30,39,24,14,25],[30,46,24,10,25],[30,49,24,10,25],[30,48,24,14,25],[30,43,24,22,25],[30,34,24,34,25]],
		'H' => [[17,1,9,0,0],[28,1,16,0,0],[22,2,13,0,0],[16,4,9,0,0],[22,2,11,2,12],[28,4,15,0,0],[26,4,13,1,14],[26,4,14,2,15],[24,4,12,4,13],[28,6,15,2,16],[24,3,12,8,13],[28,7,14,4,15],[22,12,11,4,12],[24,11,12,5,13],[24,11,12,7,13],[30,3,15,13,16],[28,2,14,17,15],[28,2,14,19,15],[26,9,13,16,14],[28,15,15,10,16],[30,19,16,6,17],[24,34,13,0,0],[30,16,15,14,16],[30,30,16,2,17],[30,22,15,13,16],[30,33,16,4,17],[30,12,15,28,16],[30,11,15,31,16],[30,19,15,26,16],[30,23,15,25,16],[30,23,15,28,16],[30,19,15,35,16],[30,11,15,46,16],[30,59,16,1,17],[30,22,15,41,16],[30,2,15,64,16],[30,24,15,46,16],[30,42,15,32,16],[30,10,15,67,16],[30,20,15,61,16]],
	];
	private const EC_BITS = ['L' => 1, 'M' => 0, 'Q' => 3, 'H' => 2];

	/** @var list<int>|null */
	private static ?array $exp = null;
	/** @var list<int>|null */
	private static ?array $log = null;

	/** data codewords of a version/level */
	public static function dataCodewords(int $version, string $ecc = 'M'): int {
		$b = self::BLOCKS[$ecc][$version - 1];
		return $b[1] * $b[2] + $b[3] * $b[4];
	}

	/** how many bytes fit (byte mode) */
	public static function capacity(int $version, string $ecc = 'M'): int {
		$bits = self::dataCodewords($version, $ecc) * 8 - 4 - ($version < 10 ? 8 : 16);
		return intdiv($bits, 8);
	}

	/**
	 * @param string $data raw bytes (UTF-8 text is encoded as is)
	 * @param ?int $mask 0..7 to force a mask, null = lowest penalty
	 * @return array{version:int,ecc:string,mask:int,size:int,modules:list<list<int>>} modules[y][x], 1 = dark
	 * @throws \InvalidArgumentException when the data does not fit in maxVersion
	 */
	public static function encode(string $data, string $ecc = 'M', int $minVersion = 1, int $maxVersion = 40, ?int $mask = null): array {
		$ecc = strtoupper($ecc);
		if (!isset(self::BLOCKS[$ecc])) {
			throw new \InvalidArgumentException('ecc must be L, M, Q or H');
		}
		$len = strlen($data);
		$version = 0;
		for ($v = max(1, $minVersion); $v <= min(40, $maxVersion); $v++) {
			if ($len <= self::capacity($v, $ecc)) {
				$version = $v;
				break;
			}
		}
		if ($version === 0) {
			throw new \InvalidArgumentException('data too long: ' . $len . ' bytes');
		}
		$codewords = self::addEcc(self::dataBytes($data, $version, $ecc), $version, $ecc);
		[$base, $fn] = self::functionPatterns($version);
		$base = self::placeData($base, $fn, $codewords);
		$best = null;
		$bestPenalty = PHP_INT_MAX;
		foreach ($mask === null ? range(0, 7) : [$mask] as $mk) {
			$m = self::applyMask($base, $fn, $mk);
			self::drawFormat($m, $ecc, $mk);
			$p = $mask === null ? self::penalty($m) : 0;
			if ($p < $bestPenalty) {
				$bestPenalty = $p;
				$best = ['version' => $version, 'ecc' => $ecc, 'mask' => $mk, 'size' => count($m), 'modules' => $m];
			}
		}
		return $best;
	}

	/** rows as "0101..." strings (fixtures, debugging) @return list<string> */
	public static function rows(array $qr): array {
		return array_map(fn ($r) => implode('', $r), $qr['modules']);
	}

	/**
	 * Crisp SVG: one path, horizontal runs merged, shape-rendering crispEdges, quiet zone of $quiet modules.
	 * @param int $scale pixels per module for width/height (the viewBox is in modules, so it scales cleanly)
	 */
	public static function toSvg(array $qr, int $scale = 4, int $quiet = 4, string $fg = '#000', string $bg = '#fff', string $title = ''): string {
		$n = $qr['size'] + 2 * $quiet;
		$d = '';
		foreach ($qr['modules'] as $y => $row) {
			$x = 0;
			$size = count($row);
			while ($x < $size) {
				if ($row[$x] === 1) {
					$s = $x;
					while ($x < $size && $row[$x] === 1) {
						$x++;
					}
					$d .= 'M' . ($s + $quiet) . ' ' . ($y + $quiet) . 'h' . ($x - $s) . 'v1h-' . ($x - $s) . 'z';
				} else {
					$x++;
				}
			}
		}
		$esc = fn (string $s) => htmlspecialchars($s, ENT_QUOTES | ENT_XML1, 'UTF-8');
		$px = $n * max(1, $scale);
		return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $n . ' ' . $n . '" width="' . $px . '" height="' . $px . '" shape-rendering="crispEdges" role="img"'
			. ($title !== '' ? ' aria-label="' . $esc($title) . '"' : '') . '>'
			. ($title !== '' ? '<title>' . $esc($title) . '</title>' : '')
			. ($bg !== '' && $bg !== 'none' ? '<rect width="' . $n . '" height="' . $n . '" fill="' . $esc($bg) . '"/>' : '')
			. '<path fill="' . $esc($fg) . '" d="' . $d . '"/></svg>';
	}

	/** encode + toSvg in one call */
	public static function svg(string $data, int $scale = 4, string $ecc = 'M', string $title = ''): string {
		return self::toSvg(self::encode($data, $ecc), $scale, 4, '#000', '#fff', $title);
	}

	// ---- bit stream -------------------------------------------------------------------------------------------

	/** mode indicator, length, bytes, terminator, padding @return list<int> */
	private static function dataBytes(string $data, int $version, string $ecc): array {
		$bits = [];
		$push = function (int $val, int $n) use (&$bits): void {
			for ($i = $n - 1; $i >= 0; $i--) {
				$bits[] = ($val >> $i) & 1;
			}
		};
		$push(0b0100, 4);
		$push(strlen($data), $version < 10 ? 8 : 16);
		foreach (unpack('C*', $data) ?: [] as $b) {
			$push($b, 8);
		}
		$cap = self::dataCodewords($version, $ecc) * 8;
		$push(0, min(4, $cap - count($bits)));
		$push(0, (8 - count($bits) % 8) % 8);
		$out = [];
		foreach (array_chunk($bits, 8) as $byte) {
			$v = 0;
			foreach ($byte as $b) {
				$v = ($v << 1) | $b;
			}
			$out[] = $v;
		}
		for ($pad = 0xEC; count($out) < $cap / 8; $pad ^= 0xEC ^ 0x11) {
			$out[] = $pad;
		}
		return $out;
	}

	// ---- Reed-Solomon -----------------------------------------------------------------------------------------

	private static function gf(): void {
		if (self::$exp !== null) {
			return;
		}
		$exp = array_fill(0, 512, 0);
		$log = array_fill(0, 256, 0);
		$x = 1;
		for ($i = 0; $i < 255; $i++) {
			$exp[$i] = $x;
			$log[$x] = $i;
			$x <<= 1;
			if ($x & 0x100) {
				$x ^= 0x11D;
			}
		}
		for ($i = 255; $i < 512; $i++) {
			$exp[$i] = $exp[$i - 255];
		}
		self::$exp = $exp;
		self::$log = $log;
	}

	private static function mul(int $a, int $b): int {
		return $a === 0 || $b === 0 ? 0 : self::$exp[self::$log[$a] + self::$log[$b]];
	}

	/** generator polynomial (x - a^0)...(x - a^(n-1)), highest coefficient (1) omitted @return list<int> */
	private static function generator(int $n): array {
		self::gf();
		$g = [1];
		for ($i = 0; $i < $n; $i++) {
			$next = array_fill(0, count($g) + 1, 0);
			foreach ($g as $j => $c) {
				$next[$j] ^= $c;
				$next[$j + 1] ^= self::mul($c, self::$exp[$i]);
			}
			$g = $next;
		}
		return array_slice($g, 1);
	}

	/** EC codewords of one block @param list<int> $data @return list<int> */
	public static function rsRemainder(array $data, int $n): array {
		$gen = self::generator($n);
		$rem = array_fill(0, $n, 0);
		foreach ($data as $b) {
			$factor = $b ^ $rem[0];
			array_shift($rem);
			$rem[] = 0;
			for ($i = 0; $i < $n; $i++) {
				$rem[$i] ^= self::mul($gen[$i], $factor);
			}
		}
		return $rem;
	}

	/** split into blocks, add EC, interleave @return list<int> */
	private static function addEcc(array $data, int $version, string $ecc): array {
		[$ecLen, $b1, $d1, $b2, $d2] = self::BLOCKS[$ecc][$version - 1];
		$blocks = [];
		$ecs = [];
		$pos = 0;
		for ($i = 0; $i < $b1 + $b2; $i++) {
			$len = $i < $b1 ? $d1 : $d2;
			$blk = array_slice($data, $pos, $len);
			$pos += $len;
			$blocks[] = $blk;
			$ecs[] = self::rsRemainder($blk, $ecLen);
		}
		$out = [];
		for ($i = 0; $i < max($d1, $d2); $i++) {
			foreach ($blocks as $blk) {
				if ($i < count($blk)) {
					$out[] = $blk[$i];
				}
			}
		}
		for ($i = 0; $i < $ecLen; $i++) {
			foreach ($ecs as $e) {
				$out[] = $e[$i];
			}
		}
		return $out;
	}

	// ---- matrix -----------------------------------------------------------------------------------------------

	/** @return list<int> alignment pattern centre coordinates */
	public static function alignment(int $version): array {
		if ($version === 1) {
			return [];
		}
		$num = intdiv($version, 7) + 2;
		$size = $version * 4 + 17;
		$step = $version === 32 ? 26 : intdiv($version * 4 + $num * 2 + 1, $num * 2 - 2) * 2;
		$out = [];
		for ($i = 0, $p = $size - 7; $i < $num - 1; $i++, $p -= $step) {
			array_unshift($out, $p);
		}
		array_unshift($out, 6);
		return $out;
	}

	/** finder, separators, timing, alignment, dark module; format/version areas reserved @return array{0:list<list<int>>,1:list<list<bool>>} */
	private static function functionPatterns(int $version): array {
		$size = $version * 4 + 17;
		$m = array_fill(0, $size, array_fill(0, $size, 0));
		$fn = array_fill(0, $size, array_fill(0, $size, false));
		$set = function (int $x, int $y, int $v) use (&$m, &$fn): void {
			$m[$y][$x] = $v;
			$fn[$y][$x] = true;
		};
		for ($i = 0; $i < $size; $i++) {
			$set(6, $i, $i % 2 === 0 ? 1 : 0);
			$set($i, 6, $i % 2 === 0 ? 1 : 0);
		}
		foreach ([[3, 3], [$size - 4, 3], [3, $size - 4]] as [$cx, $cy]) {
			for ($dy = -4; $dy <= 4; $dy++) {
				for ($dx = -4; $dx <= 4; $dx++) {
					$x = $cx + $dx;
					$y = $cy + $dy;
					if ($x >= 0 && $x < $size && $y >= 0 && $y < $size) {
						$dist = max(abs($dx), abs($dy));
						$set($x, $y, $dist !== 2 && $dist !== 4 ? 1 : 0);
					}
				}
			}
		}
		$al = self::alignment($version);
		$n = count($al);
		for ($i = 0; $i < $n; $i++) {
			for ($j = 0; $j < $n; $j++) {
				if (($i === 0 && $j === 0) || ($i === 0 && $j === $n - 1) || ($i === $n - 1 && $j === 0)) {
					continue;
				}
				for ($dy = -2; $dy <= 2; $dy++) {
					for ($dx = -2; $dx <= 2; $dx++) {
						$set($al[$i] + $dx, $al[$j] + $dy, max(abs($dx), abs($dy)) !== 1 ? 1 : 0);
					}
				}
			}
		}
		// reserve format info (drawn per mask), dark module
		for ($i = 0; $i < 9; $i++) {
			$fn[8][$i] = $fn[$i][8] = true;
		}
		for ($i = 0; $i < 8; $i++) {
			$fn[8][$size - 1 - $i] = $fn[$size - 1 - $i][8] = true;
		}
		$set(8, $size - 8, 1);
		if ($version >= 7) {
			$rem = $version;
			for ($i = 0; $i < 12; $i++) {
				$rem = ($rem << 1) ^ (($rem >> 11) * 0x1F25);
			}
			$bits = ($version << 12) | $rem;
			for ($i = 0; $i < 18; $i++) {
				$bit = ($bits >> $i) & 1;
				$a = $size - 11 + $i % 3;
				$b = intdiv($i, 3);
				$set($a, $b, $bit);
				$set($b, $a, $bit);
			}
		}
		return [$m, $fn];
	}

	/** zig-zag placement from the bottom right, two columns at a time, skipping the vertical timing column */
	private static function placeData(array $m, array $fn, array $codewords): array {
		$size = count($m);
		$i = 0;
		$total = count($codewords) * 8;
		for ($right = $size - 1; $right >= 1; $right -= 2) {
			if ($right === 6) {
				$right = 5;
			}
			for ($vert = 0; $vert < $size; $vert++) {
				for ($j = 0; $j < 2; $j++) {
					$x = $right - $j;
					$upward = (($right + 1) & 2) === 0;
					$y = $upward ? $size - 1 - $vert : $vert;
					if (!$fn[$y][$x] && $i < $total) {
						$m[$y][$x] = ($codewords[$i >> 3] >> (7 - ($i & 7))) & 1;
						$i++;
					}
				}
			}
		}
		return $m;
	}

	public static function maskBit(int $mask, int $y, int $x): bool {
		return match ($mask) {
			0 => ($y + $x) % 2 === 0,
			1 => $y % 2 === 0,
			2 => $x % 3 === 0,
			3 => ($y + $x) % 3 === 0,
			4 => (intdiv($y, 2) + intdiv($x, 3)) % 2 === 0,
			5 => ($y * $x) % 2 + ($y * $x) % 3 === 0,
			6 => (($y * $x) % 2 + ($y * $x) % 3) % 2 === 0,
			default => (($y + $x) % 2 + ($y * $x) % 3) % 2 === 0,
		};
	}

	private static function applyMask(array $m, array $fn, int $mask): array {
		$size = count($m);
		for ($y = 0; $y < $size; $y++) {
			for ($x = 0; $x < $size; $x++) {
				if (!$fn[$y][$x] && self::maskBit($mask, $y, $x)) {
					$m[$y][$x] ^= 1;
				}
			}
		}
		return $m;
	}

	/** 15-bit BCH format info, both copies */
	private static function drawFormat(array &$m, string $ecc, int $mask): void {
		$size = count($m);
		$data = (self::EC_BITS[$ecc] << 3) | $mask;
		$rem = $data;
		for ($i = 0; $i < 10; $i++) {
			$rem = ($rem << 1) ^ (($rem >> 9) * 0x537);
		}
		$bits = (($data << 10) | $rem) ^ 0x5412;
		$bit = fn (int $i) => ($bits >> $i) & 1;
		for ($i = 0; $i <= 5; $i++) {
			$m[$i][8] = $bit($i);
		}
		$m[7][8] = $bit(6);
		$m[8][8] = $bit(7);
		$m[8][7] = $bit(8);
		for ($i = 9; $i < 15; $i++) {
			$m[8][14 - $i] = $bit($i);
		}
		for ($i = 0; $i < 8; $i++) {
			$m[8][$size - 1 - $i] = $bit($i);
		}
		for ($i = 8; $i < 15; $i++) {
			$m[$size - 15 + $i][8] = $bit($i);
		}
		$m[$size - 8][8] = 1;
	}

	/** ISO penalty: runs >= 5 (3 + n-5), 2x2 blocks (3), finder-like 1011101 next to 4 light (40), dark balance (10 per 5%) */
	public static function penalty(array $m): int {
		$size = count($m);
		$p = 0;
		$dark = 0;
		$pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
		$pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
		for ($pass = 0; $pass < 2; $pass++) {
			for ($a = 0; $a < $size; $a++) {
				$line = [];
				for ($b = 0; $b < $size; $b++) {
					$line[] = $pass === 0 ? $m[$a][$b] : $m[$b][$a];
				}
				$run = 1;
				for ($b = 1; $b <= $size; $b++) {
					if ($b < $size && $line[$b] === $line[$b - 1]) {
						$run++;
					} else {
						if ($run >= 5) {
							$p += 3 + $run - 5;
						}
						$run = 1;
					}
				}
				for ($b = 0; $b + 11 <= $size; $b++) {
					$seg = array_slice($line, $b, 11);
					if ($seg === $pat1 || $seg === $pat2) {
						$p += 40;
					}
				}
			}
		}
		for ($y = 0; $y < $size; $y++) {
			for ($x = 0; $x < $size; $x++) {
				$c = $m[$y][$x];
				$dark += $c;
				if ($y + 1 < $size && $x + 1 < $size && $c === $m[$y][$x + 1] && $c === $m[$y + 1][$x] && $c === $m[$y + 1][$x + 1]) {
					$p += 3;
				}
			}
		}
		$total = $size * $size;
		$p += 10 * intdiv(abs($dark * 100 - $total * 50), $total * 5);
		return $p;
	}
}
