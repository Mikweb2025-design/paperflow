<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Tools;

/**
 * The external programs (poppler, ocrmypdf, tesseract, heif-convert). Found in the usual binary folders or at the
 * path an admin set. Commands run with proc_open (argument arrays, no shell) and a timeout.
 */
class ToolBox {
	public const NAMES = ['pdftotext', 'pdftoppm', 'ocrmypdf', 'tesseract', 'heif-convert', 'pdfseparate', 'pdfunite', 'qpdf'];
	private const DIRS = ['/usr/bin', '/usr/local/bin', '/bin', '/opt/homebrew/bin', '/opt/local/bin', '/snap/bin'];

	private array $cache = [];
	private $cancellation = null;
	public function setCancellation(?callable $fn): void { $this->cancellation = $fn; }

	public function __construct(private Settings $settings) {
	}

	public static function canRun(): bool {
		if (!function_exists('proc_open')) {
			return false;
		}
		$disabled = array_map('trim', explode(',', (string)ini_get('disable_functions')));
		return !in_array('proc_open', $disabled, true);
	}

	public function path(string $name): ?string {
		if (array_key_exists($name, $this->cache)) {
			return $this->cache[$name];
		}
		$found = null;
		if (self::canRun()) {
			$own = str_starts_with($name, 'heif') ? '' : $this->settings->admin('path_' . $name);
			$cands = $own !== '' ? [$own] : array_map(fn ($d) => $d . '/' . $name, self::DIRS);
			foreach ($cands as $c) {
				if (@is_file($c) && @is_executable($c)) {
					$found = $c;
					break;
				}
			}
		}
		return $this->cache[$name] = $found;
	}

	public function has(string $name): bool {
		return $this->path($name) !== null;
	}

	/**
	 * @param list<string> $args
	 * @return array{code:int,out:string,err:string,timeout:bool}
	 */
	public function run(string $name, array $args, int $timeout = 120, ?string $stdin = null): array {
		$bin = $this->path($name);
		if ($bin === null) {
			return ['code' => 127, 'out' => '', 'err' => $name . ' not found', 'timeout' => false];
		}
		$env = ['PATH' => '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin', 'LANG' => 'C.UTF-8', 'LC_ALL' => 'C.UTF-8', 'OMP_THREAD_LIMIT' => '1', 'HOME' => sys_get_temp_dir(), 'TMPDIR' => sys_get_temp_dir()];
		// Isolate the process tree when supported, so OCRmyPDF's child workers stop too.
		$group = PHP_OS_FAMILY === 'Linux' && function_exists('posix_kill') && is_executable('/usr/bin/setsid');
		$command = array_merge($group ? ['/usr/bin/setsid', '--', $bin] : [$bin], $args);
		$p = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
		if (!is_resource($p)) {
			return ['code' => 126, 'out' => '', 'err' => 'cannot start ' . $name, 'timeout' => false];
		}
		if ($stdin !== null) {
			fwrite($pipes[0], $stdin);
		}
		fclose($pipes[0]);
		stream_set_blocking($pipes[1], false);
		stream_set_blocking($pipes[2], false);
		$out = '';
		$err = '';
		$start = microtime(true);
		$timedOut = false;
		$terminate = static function (array $status) use ($p, $group): void {
			if ($group && ($status['pid'] ?? 0) > 1) { @posix_kill(-$status['pid'], 9); }
			proc_terminate($p, 9);
		};
		while (true) {
			$r = [$pipes[1], $pipes[2]];
			$w = null;
			$e = null;
			@stream_select($r, $w, $e, 0, 200000);
			$out .= (string)stream_get_contents($pipes[1]);
			$err .= (string)stream_get_contents($pipes[2]);
			$st = proc_get_status($p);
			if (!$st['running']) {
				$out .= (string)stream_get_contents($pipes[1]);
				$err .= (string)stream_get_contents($pipes[2]);
				$code = (int)$st['exitcode'];
				break;
			}
			if ($this->cancellation !== null && ($this->cancellation)()) { $terminate($st); $code = 130; break; }
			if (microtime(true) - $start > $timeout) {
				$terminate($st);
				$timedOut = true;
				$code = 124;
				break;
			}
			if (strlen($out) > 50 * 1024 * 1024) {
				$terminate($st);
				$code = 125;
				break;
			}
		}
		fclose($pipes[1]);
		fclose($pipes[2]);
		proc_close($p);
		return ['code' => $code, 'out' => $out, 'err' => mb_substr($err, 0, 2000), 'timeout' => $timedOut];
	}

	/** installed tools with versions and tesseract languages (admin page) */
	public function status(): array {
		$out = ['canRun' => self::canRun(), 'tools' => [], 'langs' => [], 'missingLangs' => [], 'hints' => Tools::hints()];
		foreach (self::NAMES as $n) {
			$p = $this->path($n);
			$v = null;
			if ($p !== null) {
				$r = $this->run($n, in_array($n, ['pdftotext', 'pdftoppm', 'pdfseparate', 'pdfunite'], true) ? ['-v'] : ['--version'], 15);
				$v = Tools::version($r['out'] . "\n" . $r['err']);
			}
			$out['tools'][$n] = ['path' => $p, 'version' => $v];
		}
		if ($this->has('tesseract')) {
			$r = $this->run('tesseract', ['--list-langs'], 15);
			$out['langs'] = Tools::langs($r['out'] . "\n" . $r['err']);
			$out['missingLangs'] = array_values(array_diff(Tools::WANTED_LANGS, $out['langs']));
		}
		$out['gd'] = function_exists('imagecreatefromstring');
		$out['level'] = $this->level();
		return $out;
	}

	/** full: text layer + OCR; text: digital PDFs (poppler or built-in); basic: built-in reader only */
	public function level(): string {
		if ($this->has('tesseract') || $this->has('ocrmypdf')) {
			return 'full';
		}
		return $this->has('pdftotext') ? 'text' : 'basic';
	}

	public function langArg(): string {
		static $langs = null;
		if ($langs === null) {
			$langs = $this->has('tesseract') ? Tools::langs(implode("\n", array_slice($this->run('tesseract', ['--list-langs'], 15), 1, 2))) : [];
		}
		return Tools::langArg($langs, $this->settings->admin('langs'));
	}
}
