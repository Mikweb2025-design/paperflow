<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Decides whether a user-supplied mail server may be contacted at all (SSRF guard).
 * Everything is pure except the resolver callback, so the rules can be tested exhaustively.
 */
final class HostGuard {
	/** IPv4 ranges that are never a public mail server */
	private const V4_BLOCKED = [
		'0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
		'192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15',
		'198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
	];
	/** IPv6 ranges that are never a public mail server */
	private const V6_BLOCKED = [
		'::/128', '::1/128', '64:ff9b::/96', '100::/64', '2001:db8::/32', '2002::/16',
		'fc00::/7', 'fe80::/10', 'ff00::/8',
	];

	/** trims, strips brackets and trailing dots, lowercases, converts IDN; rejects control characters and userinfo tricks */
	public static function normalizeHost(string $host): string {
		$host = trim($host);
		if ($host === '' || strlen($host) > 300) {
			throw new MailException('blocked', 'empty or overlong host');
		}
		if (preg_match('/[\x00-\x20\x7f@\/\\\\?#]/', $host) === 1 || str_contains($host, '://')) {
			throw new MailException('blocked', 'invalid host characters');
		}
		if ($host[0] === '[' && str_ends_with($host, ']')) {
			$host = substr($host, 1, -1);
		}
		if (str_contains($host, ':')) {
			// only a canonical IPv6 literal may contain a colon; no zone id, no brackets, no port
			if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) === false) {
				throw new MailException('blocked', 'invalid IPv6 literal');
			}
			$bin = inet_pton($host);
			return $bin === false ? throw new MailException('blocked', 'invalid IPv6 literal') : strtolower((string)inet_ntop($bin));
		}
		// one trailing dot is a valid fully qualified name; two are not
		if (str_ends_with($host, '.')) {
			$host = substr($host, 0, -1);
			if ($host === '' || str_ends_with($host, '.')) {
				throw new MailException('blocked', 'invalid trailing dot');
			}
		}
		$lower = strtolower($host);
		if (preg_match('/[^\x21-\x7e]/', $lower) === 1) {
			if (!function_exists('idn_to_ascii')) {
				throw new MailException('blocked', 'international host names are not supported here');
			}
			$ascii = idn_to_ascii($lower, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
			if ($ascii === false || $ascii === '') {
				throw new MailException('blocked', 'invalid international host name');
			}
			$lower = strtolower($ascii);
		}
		if (strlen($lower) > 253) {
			throw new MailException('blocked', 'host name too long');
		}
		// numeric tricks: only a canonical dotted quad is an IPv4 literal
		if (preg_match('/^[0-9.]+$/', $lower) === 1) {
			if (filter_var($lower, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) {
				throw new MailException('blocked', 'non-canonical numeric host');
			}
			return $lower;
		}
		if (preg_match('/^0x[0-9a-f]+$/i', $lower) === 1 || preg_match('/^[0-9]+$/', $lower) === 1) {
			throw new MailException('blocked', 'numeric host form');
		}
		// hexadecimal/octal dotted forms like 0x7f.0.0.1 or 0177.0.0.1
		if (preg_match('/^[0-9a-fx.]+$/', $lower) === 1 && str_contains($lower, '.') && preg_match('/(^|\.)0x[0-9a-f]+/i', $lower) === 1) {
			throw new MailException('blocked', 'numeric host form');
		}
		if (preg_match('/^[0-9a-f.]+$/', $lower) === 1 && str_contains($lower, '.') && !preg_match('/[g-z]/', $lower)) {
			// only hex digits and dots, and every label is numeric: e.g. 0x7f.0.0.1, 0177.0.0.1
			$labels = explode('.', $lower);
			if (array_filter($labels, static fn ($l) => preg_match('/^(0x[0-9a-f]+|[0-9]+)$/i', $l) === 1) === $labels) {
				throw new MailException('blocked', 'numeric host form');
			}
		}
		if (!preg_match('/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/', $lower)) {
			throw new MailException('blocked', 'invalid host name');
		}
		return $lower;
	}

	public static function isIpLiteral(string $host): bool {
		return filter_var($host, FILTER_VALIDATE_IP) !== false;
	}

	/** true for every address that is loopback, private, link-local, CGNAT, multicast, reserved or IPv4-mapped to one of those */
	public static function isForbiddenIp(string $ip): bool {
		if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
			return self::inPrefixes($ip, self::V4_BLOCKED);
		}
		if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
			$bin = inet_pton($ip);
			if ($bin === false || strlen($bin) !== 16) {
				return true;
			}
			// IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible: judge the embedded address
			if (substr($bin, 0, 10) === "\0\0\0\0\0\0\0\0\0\0" && (substr($bin, 10, 2) === "\xff\xff" || substr($bin, 10, 2) === "\0\0")) {
				$v4 = inet_ntop(substr($bin, 12, 4));
				return $v4 === false || self::isForbiddenIp($v4);
			}
			if (self::inPrefixes($ip, self::V6_BLOCKED)) {
				return true;
			}
			// only global unicast (2000::/3) is acceptable
			return (ord($bin[0]) & 0xe0) !== 0x20;
		}
		return true;
	}

	/** @param list<string> $prefixes */
	private static function inPrefixes(string $ip, array $prefixes): bool {
		$bin = inet_pton($ip);
		if ($bin === false) {
			return true;
		}
		$len = strlen($bin) * 8;
		foreach ($prefixes as $cidr) {
			[$net, $bits] = array_pad(explode('/', $cidr, 2), 2, (string)$len);
			$nbin = inet_pton($net);
			if ($nbin === false || strlen($nbin) !== strlen($bin)) {
				continue;
			}
			$bits = (int)$bits;
			$full = intdiv($bits, 8);
			$rem = $bits % 8;
			if (substr($bin, 0, $full) !== substr($nbin, 0, $full)) {
				continue;
			}
			if ($rem === 0) {
				return true;
			}
			$mask = (0xff << (8 - $rem)) & 0xff;
			if ((ord($bin[$full]) & $mask) === (ord($nbin[$full]) & $mask)) {
				return true;
			}
		}
		return false;
	}

	/** @param list<string> $allowedHosts */
	public static function hostAllowed(string $host, array $allowedHosts): bool {
		if ($allowedHosts === []) {
			return true;
		}
		foreach ($allowedHosts as $raw) {
			$entry = strtolower(trim((string)$raw));
			if ($entry === '') {
				continue;
			}
			if (str_starts_with($entry, '*.')) {
				$suffix = substr($entry, 1);
				if (str_ends_with($host, $suffix) && strlen($host) > strlen($suffix)) {
					return true;
				}
			} elseif (str_starts_with($entry, '.')) {
				if (str_ends_with($host, $entry) && strlen($host) > strlen($entry)) {
					return true;
				}
			} elseif ($host === $entry) {
				return true;
			}
		}
		return false;
	}

	/** @return list<int> */
	public static function parsePorts(string $raw): array {
		$out = [];
		foreach (preg_split('/[\s,]+/', $raw) ?: [] as $p) {
			if (ctype_digit($p) && (int)$p >= 1 && (int)$p <= 65535) {
				$out[] = (int)$p;
			}
		}
		return array_values(array_unique($out)) ?: [993, 143];
	}

	/**
	 * Syntax, port and allowlist check before any DNS lookup happens.
	 * @param list<string> $allowedHosts
	 * @param list<int> $allowedPorts
	 */
	public static function validate(string $host, int $port, string $security, bool $allowPrivate, array $allowedHosts, array $allowedPorts): string {
		if (!in_array($security, ['tls', 'starttls'], true)) {
			throw new MailException('blocked', 'only encrypted connections are allowed');
		}
		if ($port < 1 || $port > 65535 || !in_array($port, $allowedPorts, true)) {
			throw new MailException('blocked', 'port not allowed');
		}
		$host = self::normalizeHost($host);
		if (!self::hostAllowed($host, $allowedHosts)) {
			throw new MailException('blocked', 'host not on the allowed list');
		}
		if (self::isIpLiteral($host)) {
			if (!$allowPrivate && self::isForbiddenIp($host)) {
				throw new MailException('blocked', 'private or reserved address');
			}
			return $host;
		}
		$lower = strtolower($host);
		if ($lower === 'localhost' || str_ends_with($lower, '.localhost')) {
			if (!$allowPrivate) {
				throw new MailException('blocked', 'localhost is not allowed');
			}
		}
		if (str_ends_with($lower, '.local') || $lower === 'local') {
			throw new MailException('blocked', 'local names are not allowed');
		}
		return $host;
	}

	/**
	 * Resolves the host exactly once and validates every address that came back.
	 * @param callable(string):list<string>|null $resolver
	 * @return list<string> IP addresses to connect to (in order)
	 */
	public static function resolve(string $host, bool $allowPrivate, ?callable $resolver = null): array {
		if (self::isIpLiteral($host)) {
			if (!$allowPrivate && self::isForbiddenIp($host)) {
				throw new MailException('blocked', 'private or reserved address');
			}
			return [$host];
		}
		$ips = [];
		if ($resolver !== null) {
			$ips = array_map('strval', $resolver($host));
		} else {
			$v4 = @gethostbynamel($host);
			if (is_array($v4)) {
				$ips = array_merge($ips, $v4);
			}
			$rec = @dns_get_record($host, DNS_AAAA);
			if (is_array($rec)) {
				foreach ($rec as $r) {
					if (isset($r['ipv6']) && is_string($r['ipv6'])) {
						$ips[] = $r['ipv6'];
					}
				}
			}
		}
		$out = [];
		foreach ($ips as $ip) {
			if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
				continue;
			}
			if (!$allowPrivate && self::isForbiddenIp($ip)) {
				throw new MailException('blocked', 'host resolves to a private or reserved address');
			}
			if (!in_array($ip, $out, true)) {
				$out[] = $ip;
			}
		}
		if ($out === []) {
			throw new MailException('host', 'host could not be resolved');
		}
		return $out;
	}
}
