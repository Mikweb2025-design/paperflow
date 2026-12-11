<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Service;

/** Private local staging with atomic metadata updates. Names never contain user input. */
class OcrWorkspace {
	public const TTL = 86400;
	private ?\Closure $beforeExpiry;
	public function __construct(private string $root, ?callable $beforeExpiry = null) {
		$this->beforeExpiry = $beforeExpiry === null ? null : \Closure::fromCallable($beforeExpiry);
		if (!is_dir($root) && !mkdir($root, 0700, true) && !is_dir($root)) { throw new \RuntimeException('staging_unavailable'); }
	}
	public function path(string $uid, string $id): string {
		if ($uid === '' || !preg_match('/^[a-f0-9]{32}$/D', $id)) { throw new \InvalidArgumentException('id'); }
		return $this->root . '/' . hash('sha256', $uid) . '/' . $id;
	}
	public function create(string $uid, array $metadata): array {
		$this->cleanup(); $parent = $this->root . '/' . hash('sha256', $uid);
		if (count(array_filter(glob($parent . '/*/state.json') ?: [], fn ($file) => in_array(json_decode((string)@file_get_contents($file), true)['status'] ?? '', ['open', 'committing'], true))) >= 20) { throw new \RuntimeException('too_many_imports'); }
		$id = bin2hex(random_bytes(16)); $dir = $this->path($uid, $id);
		if (!mkdir($dir, 0700, true)) { throw new \RuntimeException('staging_unavailable'); }
		$data = ['id' => $id, 'owner' => $uid, 'created' => time(), 'expires' => time() + self::TTL, 'status' => 'open', 'attempts' => []] + $metadata;
		$this->write($dir, $data); return $data;
	}
	private function write(string $dir, array $data): void {
		$tmp = $dir . '/state-' . bin2hex(random_bytes(4));
		if (file_put_contents($tmp, json_encode($data, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE)) === false || !rename($tmp, $dir . '/state.json')) { throw new \RuntimeException('staging_write'); }
		chmod($dir . '/state.json', 0600);
	}
	public function get(string $uid, string $id): array {
		$dir = $this->path($uid, $id); $raw = @file_get_contents($dir . '/state.json');
		if ($raw === false) { throw new \OutOfBoundsException('not_found'); }
		$data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
		if ($data['expires'] < time()) { throw new \OutOfBoundsException('expired'); }
		return $data;
	}
	public function update(string $uid, string $id, callable $fn): array {
		$dir = $this->path($uid, $id); $this->get($uid, $id);
		$lock = fopen($dir . '/state.lock', 'c'); if (!$lock || !flock($lock, LOCK_EX)) { throw new \RuntimeException('staging_lock'); }
		try { $data = $this->get($uid, $id); $fn($data); $this->write($dir, $data); return $data; }
		finally { flock($lock, LOCK_UN); fclose($lock); }
	}
	public function withUserLock(string $uid, callable $fn): mixed {
		$path = $this->root . '/' . hash('sha256', $uid) . '/accept.lock';
		$lock = fopen($path, 'c'); if (!$lock || !flock($lock, LOCK_EX)) { throw new \RuntimeException('accept_lock'); }
		try { return $fn(); } finally { flock($lock, LOCK_UN); fclose($lock); }
	}

	public function removeBlobs(string $uid, string $id): void {
		foreach (glob($this->path($uid, $id) . '/*') ?: [] as $file) { if (!is_dir($file) && !in_array(basename($file), ['state.json', 'state.lock', 'worker.lock'], true)) { @unlink($file); } }
	}
	public function cleanup(?int $now = null): void {
		$now ??= time();
		foreach (glob($this->root . '/*/*/state.json') ?: [] as $state) {
			$data = json_decode((string)@file_get_contents($state), true);
			if (is_array($data) && ($data['expires'] ?? 0) < $now) {
				$dir = dirname($state); $lock = @fopen($dir . '/worker.lock', 'c');
				if (!$lock) { continue; }
				if (flock($lock, LOCK_EX | LOCK_NB)) {
					$meta = @fopen($dir . '/state.lock', 'c');
					if (!$meta || !flock($meta, LOCK_EX | LOCK_NB)) { if ($meta) { fclose($meta); } flock($lock, LOCK_UN); fclose($lock); continue; }
					try {
						if ($this->beforeExpiry) { ($this->beforeExpiry)($data); }
						foreach (glob($dir . '/*') ?: [] as $file) { if (!is_dir($file)) { @unlink($file); } }
						@rmdir($dir);
					} catch (\Throwable) { /* Keep metadata so a failed external cleanup can be retried. */ }
					finally { flock($meta, LOCK_UN); fclose($meta); flock($lock, LOCK_UN); }
				}
				fclose($lock);
			}
		}
	}
}
