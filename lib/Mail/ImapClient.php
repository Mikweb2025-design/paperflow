<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Hardened pure-PHP IMAP4rev1 client (no ext-imap).
 * Encrypted transport only (implicit TLS or STARTTLS before any credential), certificate verification on by default
 * with optional explicit SHA-256 pinning, SSRF-guarded connection to the resolved IP with SNI/peer_name set to the host name,
 * bounded reads and CRLF-injection-free command building. It never logs credentials or message content.
 */
final class ImapClient {
	private const CAPS_MAX = 200;
	private const FOLDERS_MAX = 500;
	private const SEARCH_MAX = 5000;

	/** @var resource|null */
	private $fp = null;
	private int $tagSeq = 0;
	/** @var list<string> */
	private array $caps = [];
	private ?string $connectedIp = null;
	/** @var array<string,mixed> */
	private array $tls = [];
	private ImapReader $reader;
	/** @var array<string,mixed> */
	private array $config;
	/** @var array<string,mixed> */
	private array $options;
	private bool $authed = false;

	/**
	 * @param array{host:string,port:int,security:string,username:string,password:string,pin?:string} $config
	 * @param array{allowPrivate?:bool,allowedHosts?:list<string>,allowedPorts?:list<int>,maxBytes?:int,maxLiteral?:int,connectTimeout?:float,readTimeout?:float,seconds?:float,resolver?:?callable,maxLine?:int} $options
	 */
	public function __construct(array $config, array $options = []) {
		$this->config = $config + ['pin' => ''];
		$this->options = $options + ['allowPrivate' => false, 'allowedHosts' => [], 'allowedPorts' => [993, 143], 'maxBytes' => 32 * 1024 * 1024,
			'maxLiteral' => 26 * 1024 * 1024, 'connectTimeout' => 8.0, 'readTimeout' => 12.0, 'seconds' => 25.0, 'resolver' => null, 'maxLine' => 262144];
	}

	public function __destruct() {
		try {
			$this->close();
		} catch (\Throwable) {
		}
	}

	public function capabilities(): array {
		return $this->caps;
	}

	public function hasCap(string $cap): bool {
		$cap = strtoupper($cap);
		foreach ($this->caps as $c) {
			if (strtoupper($c) === $cap || str_starts_with(strtoupper($c), $cap . '=')) {
				return true;
			}
		}
		return false;
	}

	/** @return array<string,mixed> resolvedIp, tls version/cipher/issuer/validTo/fingerprint */
	public function info(): array {
		return ['resolvedIp' => $this->connectedIp, 'tls' => $this->tls, 'capabilities' => $this->caps];
	}

	public function connect(): void {
		$host = (string)($this->config['host'] ?? '');
		$port = (int)($this->config['port'] ?? 993);
		$security = (string)($this->config['security'] ?? 'tls');
		$host = HostGuard::validate($host, $port, $security, (bool)$this->options['allowPrivate'], $this->options['allowedHosts'], $this->options['allowedPorts']);
		$ips = HostGuard::resolve($host, (bool)$this->options['allowPrivate'], $this->options['resolver']);
		$pin = self::cleanPin((string)($this->config['pin'] ?? ''));
		$ctx = stream_context_create(['ssl' => $this->sslOptions($host, $pin)]);

		$last = null;
		foreach ($ips as $ip) {
			$peer = str_contains($ip, ':') ? '[' . $ip . ']' : $ip;
			$scheme = $security === 'tls' ? 'ssl' : 'tcp';
			$errno = 0;
			$errstr = '';
			$fp = @stream_socket_client($scheme . '://' . $peer . ':' . $port, $errno, $errstr, (float)$this->options['connectTimeout'], STREAM_CLIENT_CONNECT, $ctx);
			if ($fp === false) {
				$isTls = str_contains(strtolower($errstr), 'certificate') || str_contains(strtolower($errstr), 'ssl');
				if ($security === 'tls' && $pin === '') {
					// Probe only the certificate metadata (no credentials, no IMAP command) so the setup wizard can
					// show the SHA-256 fingerprint for explicit pinning. The real connection still fails without a pin.
					$probeTls = $this->probeImplicitTls($peer, $host, $port);
					if ($probeTls !== null) {
						$this->tls = $probeTls;
						$this->connectedIp = $ip;
						$last = new MailException('cert', 'certificate could not be verified');
						continue;
					}
				}
				$last = new MailException($isTls ? 'tls' : 'net', 'connect failed');
				continue;
			}
			$this->fp = $fp;
			$this->connectedIp = $ip;
			try {
				stream_set_timeout($fp, max(1, (int)ceil((float)$this->options['readTimeout'])));
				$this->reader = new ImapReader($fp, new Budget((int)$this->options['maxBytes'], (float)$this->options['seconds']), (int)$this->options['maxLine'], (int)$this->options['maxLiteral']);
				$this->tls = $security === 'tls' ? $this->describeTls($fp, $host, $pin) : [];
				break;
			} catch (MailException $e) {
				$this->closeSocket();
				$last = $e;
			}
		}
		if ($this->fp === null || !isset($this->reader)) {
			throw $last ?? new MailException('net', 'connect failed');
		}
		try {
			// greeting
			$greet = $this->reader->readEntry();
			if (preg_match('/^\* (OK|PREAUTH|BYE)\b/i', $greet['line'], $m) !== 1) {
				throw new MailException('protocol', 'unexpected greeting');
			}
			if (strtoupper($m[1]) === 'BYE') {
				throw new MailException('protocol', 'server refused connection');
			}
			$this->caps = $this->commandCapability();
			if ($security === 'starttls') {
				if (!$this->hasCap('STARTTLS')) {
					throw new MailException('starttls', 'server does not offer STARTTLS');
				}
				$r = $this->command('STARTTLS');
				if ($r['status'] !== 'OK') {
					throw new MailException('starttls', 'STARTTLS refused');
				}
				$method = STREAM_CRYPTO_METHOD_TLS_CLIENT;
				if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
					$method |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
				}
				$ok = @stream_socket_enable_crypto($this->fp, true, $method);
				if ($ok !== true) {
					if ($pin === '') {
						$probeTls = $this->probeStartTls($ip, $peer, $host, $port);
						if ($probeTls !== null) {
							$this->tls = $probeTls;
							throw new MailException('cert', 'certificate could not be verified');
						}
					}
					throw new MailException('tls', 'TLS handshake failed');
				}
				$this->tls = $this->describeTls($this->fp, $host, $pin);
				$this->caps = $this->commandCapability();
			}
			$this->login();
			$this->authed = true;
		} catch (\Throwable $e) {
			$this->closeSocket();
			if ($e instanceof MailException) {
				throw $e;
			}
			throw new MailException('protocol', 'handshake failed');
		}
	}

	/** @return array<string,mixed>|null */
	private function probeImplicitTls(string $peer, string $host, int $port): ?array {
		try {
			$probeCtx = stream_context_create(['ssl' => [
				'peer_name' => $host, 'SNI_enabled' => true, 'capture_peer_cert' => true,
				'verify_peer' => false, 'verify_peer_name' => false, 'allow_self_signed' => true, 'disable_compression' => true,
			]]);
			$probe = @stream_socket_client('ssl://' . $peer . ':' . $port, $e2, $s2, (float)$this->options['connectTimeout'], STREAM_CLIENT_CONNECT, $probeCtx);
			if ($probe === false) {
				return null;
			}
			try {
				$tls = $this->describeTls($probe, $host, '');
			} catch (\Throwable) {
				$tls = null;
			}
			@fclose($probe);
			return $tls;
		} catch (\Throwable) {
			return null;
		}
	}

	/** reads certificate metadata after STARTTLS with verification off; never sends credentials */
	private function probeStartTls(string $ip, string $peer, string $host, int $port): ?array {
		$raw = null;
		try {
			$probeSsl = ['peer_name' => $host, 'SNI_enabled' => true, 'capture_peer_cert' => true, 'verify_peer' => false, 'verify_peer_name' => false, 'allow_self_signed' => true, 'disable_compression' => true];
			if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
				$probeSsl['crypto_method'] = STREAM_CRYPTO_METHOD_TLS_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
			}
			$probeCtx = stream_context_create(['ssl' => $probeSsl]);
			$raw = @stream_socket_client('tcp://' . $peer . ':' . $port, $e2, $s2, (float)$this->options['connectTimeout'], STREAM_CLIENT_CONNECT, $probeCtx);
			if ($raw === false) {
				return null;
			}
			stream_set_timeout($raw, 5);
			$greet = @fgets($raw, 4096);
			if (!is_string($greet) || preg_match('/^\* (OK|PREAUTH)/i', $greet) !== 1) {
				@fclose($raw);
				return null;
			}
			@fwrite($raw, "P1 CAPABILITY\r\n");
			$offer = false;
			for ($i = 0; $i < 30; $i++) {
				$line = @fgets($raw, 4096);
				if (!is_string($line)) {
					@fclose($raw);
					return null;
				}
				if (stripos($line, 'STARTTLS') !== false) {
					$offer = true;
				}
				if (str_starts_with($line, 'P1 ')) {
					break;
				}
			}
			if (!$offer) {
				@fclose($raw);
				return null;
			}
			@fwrite($raw, "P2 STARTTLS\r\n");
			$ok = false;
			for ($i = 0; $i < 5; $i++) {
				$line = @fgets($raw, 4096);
				if (!is_string($line)) {
					break;
				}
				if (str_starts_with($line, 'P2 ')) {
					$ok = stripos($line, 'P2 OK') === 0;
					break;
				}
			}
			if (!$ok) {
				@fclose($raw);
				return null;
			}
			$method = STREAM_CRYPTO_METHOD_TLS_CLIENT;
			if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
				$method |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
			}
			$res = @stream_socket_enable_crypto($raw, true, $method);
			if ($res !== true) {
				@fclose($raw);
				return null;
			}
			$tls = $this->describeTls($raw, $host, '');
			@fclose($raw);
			return $tls;
		} catch (\Throwable) {
			if (is_resource($raw)) {
				@fclose($raw);
			}
			return null;
		}
	}

	/** @return array<string,mixed> */
	private function sslOptions(string $host, string $pin): array {
		$opts = [
			'peer_name' => $host,
			'SNI_enabled' => true,
			'capture_peer_cert' => true,
			'verify_peer' => $pin === '',
			'verify_peer_name' => $pin === '',
			'allow_self_signed' => $pin !== '',
			'disable_compression' => true,
		];
		if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
			$opts['crypto_method'] = STREAM_CRYPTO_METHOD_TLS_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
		}
		return $opts;
	}

	private static function cleanPin(string $pin): string {
		$pin = strtolower(str_replace([':', ' ', '-'], '', trim($pin)));
		if ($pin !== '' && preg_match('/^[0-9a-f]{64}$/', $pin) !== 1) {
			throw new MailException('cert', 'invalid fingerprint');
		}
		return $pin;
	}

	/** @param resource $fp @return array<string,mixed> */
	private function describeTls($fp, string $host, string $pin): array {
		$meta = @stream_get_meta_data($fp);
		$crypto = is_array($meta['crypto'] ?? null) ? $meta['crypto'] : [];
		$params = @stream_context_get_params($fp);
		$cert = $params['options']['ssl']['peer_certificate'] ?? null;
		if (!$cert instanceof \OpenSSLCertificate) {
			throw new MailException('cert', 'no server certificate');
		}
		$parsed = @openssl_x509_parse($cert);
		$pem = '';
		if (!@openssl_x509_export($cert, $pem)) {
			throw new MailException('cert', 'certificate unreadable');
		}
		$der = base64_decode((string)preg_replace('/-----[^-]+-----|\s+/', '', $pem), true);
		if ($der === false) {
			throw new MailException('cert', 'certificate unreadable');
		}
		$fpHash = hash('sha256', $der);
		if ($pin !== '' && !hash_equals($pin, $fpHash)) {
			throw new MailException('cert', 'certificate fingerprint mismatch');
		}
		$issuer = [];
		foreach (['CN', 'O', 'OU'] as $k) {
			if (isset($parsed['issuer'][$k])) {
				$issuer[] = $k . '=' . (is_array($parsed['issuer'][$k]) ? implode('/', $parsed['issuer'][$k]) : (string)$parsed['issuer'][$k]);
			}
		}
		$subject = [];
		foreach (['CN', 'O'] as $k) {
			if (isset($parsed['subject'][$k])) {
				$subject[] = (string)(is_array($parsed['subject'][$k]) ? implode('/', $parsed['subject'][$k]) : $parsed['subject'][$k]);
			}
		}
		return [
			'version' => (string)($crypto['protocol'] ?? ''),
			'cipher' => (string)($crypto['cipher_name'] ?? ''),
			'issuer' => implode(', ', $issuer),
			'subject' => implode(', ', $subject),
			'validFrom' => isset($parsed['validFrom_time_t']) ? (int)$parsed['validFrom_time_t'] : null,
			'validTo' => isset($parsed['validTo_time_t']) ? (int)$parsed['validTo_time_t'] : null,
			'fingerprint' => $fpHash,
			'pinned' => $pin !== '',
			'host' => $host,
		];
	}

	private function nextTag(): string {
		$this->tagSeq++;
		return 'A' . $this->tagSeq;
	}

	/** validates an argument that must not inject another command */
	private static function safe(string $value): string {
		if (preg_match('/[\r\n\x00]/', $value) === 1) {
			throw new MailException('protocol', 'invalid control character in command argument');
		}
		return $value;
	}

	public static function quote(string $value): string {
		$value = self::safe($value);
		return '"' . str_replace(['\\', '"'], ['\\\\', '\\"'], $value) . '"';
	}

	/** @return array{status:string,text:string,untagged:list<array{line:string,literals:list<string>}>,literals:list<string>} */
	private function command(string $command, string $args = ''): array {
		if ($this->fp === null) {
			throw new MailException('net', 'not connected');
		}
		$this->reader->checkBudget();
		$tag = $this->nextTag();
		$line = $tag . ' ' . self::safe($command) . ($args !== '' ? ' ' . self::safe($args) : '') . "\r\n";
		$written = @fwrite($this->fp, $line);
		if ($written === false || $written < strlen($line)) {
			throw new MailException('net', 'write failed');
		}
		return $this->reader->readResponse($tag);
	}

	/** @return list<string> */
	private function commandCapability(): array {
		$r = $this->command('CAPABILITY');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'CAPABILITY failed');
		}
		$caps = [];
		foreach ($r['untagged'] as $u) {
			if (preg_match('/^\* CAPABILITY\s*(.*)$/i', $u['line'], $m) === 1) {
				foreach (preg_split('/\s+/', trim($m[1])) ?: [] as $c) {
					if ($c !== '' && count($caps) < self::CAPS_MAX) {
						$caps[] = strtoupper($c);
					}
				}
			}
		}
		return array_values(array_unique($caps));
	}

	private function login(): void {
		$user = self::safe((string)($this->config['username'] ?? ''));
		$pass = self::safe((string)($this->config['password'] ?? ''));
		if ($user === '' || $pass === '') {
			throw new MailException('auth', 'missing credentials');
		}
		if ($this->hasCap('AUTH=PLAIN')) {
			$tag = $this->nextTag();
			$line = $tag . " AUTHENTICATE PLAIN\r\n";
			if (@fwrite($this->fp, $line) !== strlen($line)) {
				throw new MailException('net', 'write failed');
			}
			// wait for the continuation request, then send the SASL PLAIN payload
			$untagged = [];
			$count = 0;
			while (true) {
				if (++$count > 200) {
					throw new MailException('limit', 'too many responses');
				}
				$entry = $this->reader->readEntry();
				$l = $entry['line'];
				if ($l !== '' && $l[0] === '+') {
					$payload = base64_encode("\0" . $user . "\0" . $pass);
					if (@fwrite($this->fp, $payload . "\r\n") !== strlen($payload) + 2) {
						throw new MailException('net', 'write failed');
					}
					continue;
				}
				if ($l !== '' && $l[0] === '*') {
					$untagged[] = $entry;
					continue;
				}
				if (preg_match('/^' . preg_quote($tag, '/') . ' (OK|NO|BAD)\b/i', $l, $m) === 1) {
					if (strtoupper($m[1]) !== 'OK') {
						throw new MailException('auth', 'login failed');
					}
					return;
				}
				throw new MailException('protocol', 'malformed AUTHENTICATE response');
			}
		}
		$r = $this->command('LOGIN', self::quote($user) . ' ' . self::quote($pass));
		if ($r['status'] !== 'OK') {
			throw new MailException('auth', 'login failed');
		}
	}

	/** @return list<string> */
	public function listMailboxes(): array {
		$r = $this->command('LIST', '"" "*"');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'LIST failed');
		}
		$out = [];
		foreach ($r['untagged'] as $u) {
			$tokens = ImapReader::tokenize($u['line'], $u['literals']);
			// * LIST (<flags>) "/" <name>
			if (count($tokens) < 2 || !is_string($tokens[0]) || strtoupper($tokens[0]) !== '*') {
				continue;
			}
			// find the last string token that is the mailbox name: skip *, LIST, flags list, delimiter
			$name = null;
			$seenDelim = false;
			foreach ($tokens as $i => $t) {
				if ($i < 3) {
					continue;
				}
				if (is_string($t) && in_array($t, ['(', ')'], true)) {
					continue;
				}
				if (!$seenDelim) {
					// the delimiter comes right after the flags list; anything after the delimiter is the name
					if (is_string($t) && ($t === '/' || $t === '.' || $t === 'NIL')) {
						$seenDelim = true;
					} elseif (is_array($t) && isset($t['q']) && ($t['q'] === '/' || $t['q'] === '.')) {
						$seenDelim = true;
					} elseif (is_array($t) && array_key_exists('q', $t) && $t['q'] === '') {
						// NIL delimiter represented as empty quoted string by tokenizer only if server quoted it
					}
					continue;
				}
				$name = is_array($t) ? (string)($t['q'] ?? $t['lit'] ?? '') : (string)$t;
				break;
			}
			if ($name === null) {
				// fallback: last token
				$last = end($tokens);
				$name = is_array($last) ? (string)($last['q'] ?? $last['lit'] ?? '') : (string)$last;
			}
			if ($name !== '' && count($out) < self::FOLDERS_MAX) {
				$out[] = $name;
			}
		}
		return array_values(array_unique($out));
	}

	/**
	 * @return array{exists:int,uidvalidity:int,uidnext:int,flags:list<string>,readOnly:bool}
	 */
	public function select(string $folder, bool $readOnly = false): array {
		$r = $this->command($readOnly ? 'EXAMINE' : 'SELECT', self::quote($folder));
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'folder not available');
		}
		$out = ['exists' => 0, 'uidvalidity' => 0, 'uidnext' => 0, 'flags' => [], 'readOnly' => $readOnly];
		foreach ($r['untagged'] as $u) {
			$l = $u['line'];
			if (preg_match('/^\* (\d+) EXISTS$/i', $l, $m) === 1) {
				$out['exists'] = (int)$m[1];
			} elseif (preg_match('/^\* OK \[UIDVALIDITY (\d+)\]/i', $l, $m) === 1) {
				$out['uidvalidity'] = (int)$m[1];
			} elseif (preg_match('/^\* OK \[UIDNEXT (\d+)\]/i', $l, $m) === 1) {
				$out['uidnext'] = (int)$m[1];
			} elseif (preg_match('/^\* FLAGS \((.*)\)$/i', $l, $m) === 1) {
				$out['flags'] = array_values(array_filter(preg_split('/\s+/', trim($m[1])) ?: []));
			}
		}
		if ($out['uidvalidity'] === 0) {
			// some servers return it only on a second NOOP/STATUS; an absent value is handled as a changed cursor by the caller
			$out['uidvalidity'] = 0;
		}
		return $out;
	}

	/** @return list<int> ascending UIDs */
	public function uidSearch(string $criteria = 'ALL'): array {
		$criteria = self::safe($criteria);
		if (preg_match('/^[A-Za-z0-9:*,()\s\-]+$/', $criteria) !== 1) {
			throw new MailException('protocol', 'invalid search criteria');
		}
		$r = $this->command('UID SEARCH', $criteria);
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'SEARCH failed');
		}
		$uids = [];
		foreach ($r['untagged'] as $u) {
			if (preg_match('/^\* SEARCH\b(.*)$/i', $u['line'], $m) === 1) {
				foreach (preg_split('/\s+/', trim($m[1])) ?: [] as $n) {
					if (ctype_digit($n) && (int)$n > 0 && count($uids) < self::SEARCH_MAX) {
						$uids[] = (int)$n;
					}
				}
			}
		}
		$uids = array_values(array_unique($uids));
		sort($uids);
		return $uids;
	}

	/**
	 * @return array{uid:int,date:?string,subject:string,from:list<array{name:string,email:string}>,to:list<array{name:string,email:string}>,cc:list<array{name:string,email:string}>,messageId:?string,bodystructure:mixed}
	 */
	public function fetchMeta(int $uid): ?array {
		$r = $this->command('UID FETCH', $uid . ' (UID FLAGS ENVELOPE BODYSTRUCTURE)');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'FETCH failed');
		}
		foreach ($r['untagged'] as $u) {
			if (preg_match('/^\* \d+ FETCH\b/i', $u['line']) !== 1) {
				continue;
			}
			$tokens = ImapReader::tokenize($u['line'], $u['literals']);
			$parsed = self::parseFetchTokens($tokens);
			if (($parsed['uid'] ?? null) === $uid) {
				return $parsed;
			}
		}
		return null;
	}

	/** @return array{uid:int,date:?string,subject:string,from:list<array{name:string,email:string}>,to:list<array{name:string,email:string}>,cc:list<array{name:string,email:string}>,messageId:?string,bodystructure:mixed} */
	public static function parseFetchTokens(array $tokens): array {
		$out = ['uid' => 0, 'flags' => [], 'date' => null, 'subject' => '', 'from' => [], 'to' => [], 'cc' => [], 'messageId' => null, 'bodystructure' => null, 'body' => null];
		$n = count($tokens);
		for ($i = 0; $i < $n; $i++) {
			$t = $tokens[$i];
			if (!is_string($t)) {
				continue;
			}
			$u = strtoupper($t);
			if ($u === 'UID' && isset($tokens[$i + 1]) && is_string($tokens[$i + 1]) && ctype_digit($tokens[$i + 1])) {
				$out['uid'] = (int)$tokens[$i + 1];
				$i++;
			} elseif ($u === 'FLAGS') {
				$pos = $i + 1;
				$flags = ImapReader::parseList($tokens, $pos);
				if (is_array($flags)) {
					foreach ($flags as $f) {
						if (is_string($f)) {
							$out['flags'][] = $f;
						}
					}
				}
				$i = $pos - 1;
			} elseif ($u === 'ENVELOPE') {
				$pos = $i + 1;
				$env = ImapReader::parseList($tokens, $pos);
				if (is_array($env)) {
					$out['date'] = self::str($env[0] ?? null);
					$out['subject'] = self::str($env[1] ?? null);
					$out['from'] = self::addresses($env[2] ?? null);
					$out['to'] = self::addresses($env[5] ?? null);
					$out['cc'] = self::addresses($env[6] ?? null);
					$out['messageId'] = self::str($env[9] ?? null);
				}
				$i = $pos - 1;
			} elseif ($u === 'BODYSTRUCTURE') {
				$pos = $i + 1;
				$out['bodystructure'] = ImapReader::parseList($tokens, $pos);
				$i = $pos - 1;
			} elseif (str_starts_with($u, 'BODY[') || str_starts_with($u, 'BODY.PEEK[') || $u === 'RFC822') {
				if (isset($tokens[$i + 1]) && is_array($tokens[$i + 1]) && array_key_exists('lit', $tokens[$i + 1])) {
					$out['body'] = (string)$tokens[$i + 1]['lit'];
					$i++;
				} elseif (isset($tokens[$i + 1]) && is_array($tokens[$i + 1]) && array_key_exists('q', $tokens[$i + 1])) {
					$out['body'] = (string)$tokens[$i + 1]['q'];
					$i++;
				}
			}
		}
		return $out;
	}

	private static function str(mixed $v): ?string {
		// NIL is IMAP for "no value"; a quoted "NIL" arrives as ['q' => ...] and stays text
		if ($v === null || $v === 'NIL') {
			return null;
		}
		if (is_array($v)) {
			return isset($v['q']) ? (string)$v['q'] : (isset($v['lit']) ? (string)$v['lit'] : null);
		}
		return (string)$v;
	}

	/** @return list<array{name:string,email:string}> */
	private static function addresses(mixed $list): array {
		$out = [];
		if (!is_array($list)) {
			return $out;
		}
		// envelope address list: ((name route mailbox host) ...)
		if (isset($list[0]) && !is_array($list[0])) {
			return $out;
		}
		foreach ($list as $addr) {
			if (!is_array($addr)) {
				continue;
			}
			$name = self::str($addr[0] ?? null) ?? '';
			$mailbox = self::str($addr[2] ?? null) ?? '';
			$host = self::str($addr[3] ?? null) ?? '';
			$email = $mailbox !== '' && $host !== '' ? $mailbox . '@' . $host : ($mailbox !== '' ? $mailbox : '');
			if ($email !== '' || $name !== '') {
				$out[] = ['name' => $name, 'email' => $email];
			}
		}
		return $out;
	}

	/** fetches the raw message (headers and body) with BODY.PEEK so it stays unread */
	public function fetchMessage(int $uid): ?string {
		$r = $this->command('UID FETCH', $uid . ' (UID BODY.PEEK[])');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'FETCH failed');
		}
		foreach ($r['untagged'] as $u) {
			if (preg_match('/^\* \d+ FETCH\b/i', $u['line']) !== 1) {
				continue;
			}
			$tokens = ImapReader::tokenize($u['line'], $u['literals']);
			$parsed = self::parseFetchTokens($tokens);
			if (($parsed['uid'] ?? null) === $uid && is_string($parsed['body'] ?? null)) {
				return $parsed['body'];
			}
		}
		return null;
	}

	public function storeFlag(int $uid, string $flag, bool $add = true): void {
		if (preg_match('/^\\\\[A-Za-z]+$/', $flag) !== 1) {
			throw new MailException('protocol', 'invalid flag');
		}
		$r = $this->command('UID STORE', $uid . ' ' . ($add ? '+' : '-') . 'FLAGS.SILENT (' . $flag . ')');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'STORE failed');
		}
	}

	public function copy(int $uid, string $folder): void {
		$r = $this->command('UID COPY', $uid . ' ' . self::quote($folder));
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'COPY failed');
		}
	}

	public function move(int $uid, string $folder): void {
		if ($this->hasCap('MOVE')) {
			$r = $this->command('UID MOVE', $uid . ' ' . self::quote($folder));
			if ($r['status'] !== 'OK') {
				throw new MailException('protocol', 'MOVE failed');
			}
			return;
		}
		$this->copy($uid, $folder);
		$this->storeFlag($uid, '\\Deleted', true);
		$r = $this->command('EXPUNGE');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'EXPUNGE failed');
		}
	}

	public function delete(int $uid): void {
		$this->storeFlag($uid, '\\Deleted', true);
		$r = $this->command('EXPUNGE');
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'EXPUNGE failed');
		}
	}

	public function createFolder(string $folder): void {
		$r = $this->command('CREATE', self::quote($folder));
		if ($r['status'] !== 'OK') {
			throw new MailException('protocol', 'CREATE failed');
		}
	}

	public function logout(): void {
		try {
			if ($this->fp !== null && $this->authed) {
				$this->command('LOGOUT');
			}
		} catch (\Throwable) {
		} finally {
			$this->closeSocket();
		}
	}

	private function close(): void {
		$this->closeSocket();
	}

	private function closeSocket(): void {
		if (is_resource($this->fp)) {
			@fclose($this->fp);
		}
		$this->fp = null;
		$this->authed = false;
	}
}
