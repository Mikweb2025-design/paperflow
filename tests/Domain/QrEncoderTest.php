<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\QrEncoder;
use OCA\Paperflow\Tests\TestCase;

class QrEncoderTest extends TestCase {
	private function vectors(): array {
		return json_decode((string)file_get_contents(__DIR__ . '/../fixtures/payments/qr-vectors.json'), true, 512, JSON_THROW_ON_ERROR);
	}

	/** matrices with a forced mask equal the reference implementation (python-qrcode) bit for bit */
	public function testForcedMasksMatchReference(): void {
		foreach ($this->vectors()['forced'] as $c) {
			$q = QrEncoder::encode($c['text'], 'M', 1, 40, $c['mask']);
			$this->assertSame($c['version'], $q['version'], 'version for ' . strlen($c['text']) . ' bytes');
			$this->assertSame($c['rows'], QrEncoder::rows($q), 'matrix v' . $c['version'] . ' mask ' . $c['mask']);
		}
	}

	/** automatic mask choice is stable (these matrices were decoded with OpenCV when stored) */
	public function testAutoMaskRegression(): void {
		foreach ($this->vectors()['auto'] as $c) {
			$q = QrEncoder::encode($c['text']);
			$this->assertSame($c['mask'], $q['mask'], 'mask for ' . $c['text']);
			$this->assertSame($c['rows'], QrEncoder::rows($q));
		}
	}

	public function testVersionsAndCapacity(): void {
		$this->assertSame(14, QrEncoder::capacity(1, 'M'));
		$this->assertSame(213, QrEncoder::capacity(10, 'M'));
		$this->assertSame(331, QrEncoder::capacity(13, 'M'), 'EPC maximum (331 bytes) fits in version 13-M');
		$this->assertSame(1, QrEncoder::encode(str_repeat('a', 14))['version']);
		$this->assertSame(2, QrEncoder::encode(str_repeat('a', 15))['version']);
		$this->assertSame(13, QrEncoder::encode(str_repeat('a', 331))['version']);
		$this->assertSame(69, QrEncoder::encode(str_repeat('a', 331))['size']);
		$this->assertSame(5, QrEncoder::encode('x', 'M', 5)['version'], 'minimum version');
		$this->assertSame([6, 28, 50], QrEncoder::alignment(10));
		$this->assertSame([6, 34, 62], QrEncoder::alignment(13));
		$threw = false;
		try {
			QrEncoder::encode(str_repeat('a', 332), 'M', 1, 13);
		} catch (\InvalidArgumentException) {
			$threw = true;
		}
		$this->assertTrue($threw, 'too long for maxVersion');
	}

	/** known RS vector: ISO/IEC 18004 annex example "01234567" 1-M data codewords */
	public function testReedSolomon(): void {
		$data = [0x10, 0x20, 0x0C, 0x56, 0x61, 0x80, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11];
		$this->assertSame([0xA5, 0x24, 0xD4, 0xC1, 0xED, 0x36, 0xC7, 0x87, 0x2C, 0x55], QrEncoder::rsRemainder($data, 10));
	}

	public function testFunctionPatterns(): void {
		$q = QrEncoder::encode('Paperflow');
		$r = QrEncoder::rows($q);
		$this->assertSame('1111111', substr($r[0], 0, 7), 'finder top-left');
		$this->assertSame('1000001', substr($r[1], 0, 7));
		$this->assertSame('1111111', substr($r[0], -7), 'finder top-right');
		$this->assertSame('1111111', substr($r[$q['size'] - 1], 0, 7), 'finder bottom-left');
		$this->assertSame(1, $q['modules'][$q['size'] - 8][8], 'dark module');
		$timing = substr($r[6], 8, $q['size'] - 16);
		$this->assertSame(substr(str_repeat('10', 40), 0, strlen($timing)), $timing, 'timing row');
	}

	public function testSvgIsCrispWithQuietZone(): void {
		$q = QrEncoder::encode('HELLO');
		$svg = QrEncoder::toSvg($q, 5, 4, '#000', '#fff', 'Pay <now>');
		$this->assertStringContainsString('viewBox="0 0 29 29"', $svg, '21 + 2*4');
		$this->assertStringContainsString('width="145"', $svg);
		$this->assertStringContainsString('shape-rendering="crispEdges"', $svg);
		$this->assertStringContainsString('M4 4h7v1h-7z', $svg, 'top finder row is one merged run, offset by the quiet zone');
		$this->assertStringContainsString('Pay &lt;now&gt;', $svg);
		$this->assertTrue(@simplexml_load_string($svg) !== false, 'valid XML');
		// count dark modules in the path == dark modules in the matrix
		preg_match_all('/h(\d+)v1/', $svg, $m);
		$dark = array_sum(array_map('array_sum', $q['modules']));
		$this->assertSame($dark, array_sum(array_map('intval', $m[1])));
	}

	/** independent check: OpenCV decodes what we encode (skipped when python3 + cv2 are not installed) */
	public function testDecodesWithOpenCv(): void {
		$probe = @shell_exec('python3 -c "import cv2, numpy" 2>&1 && echo ok');
		if (!is_string($probe) || !str_contains($probe, 'ok')) {
			return;
		}
		$texts = ["BCD\n002\n1\nSCT\n\nMario Rossi\nIT60X0542811101000000123456\nEUR1234.50\n\n\nFattura 2026/117", 'Grüße aus München – €', str_repeat('Lorem ipsum ', 26)];
		for ($i = 0; $i < 6; $i++) {
			$texts[] = substr(str_repeat(hash('sha256', 'pf' . $i), 12), 0, 20 + $i * 50);
		}
		$cases = array_map(fn ($t) => ['hex' => bin2hex($t), 'rows' => QrEncoder::rows(QrEncoder::encode($t))], $texts);
		$p = proc_open(['python3', __DIR__ . '/../fixtures/payments/qr_decode.py'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
		$this->assertTrue(is_resource($p));
		fwrite($pipes[0], json_encode($cases));
		fclose($pipes[0]);
		$out = trim((string)stream_get_contents($pipes[1]));
		proc_close($p);
		$this->assertSame(count($cases) . ' ' . count($cases), $out, 'decoded / total');
	}
}
