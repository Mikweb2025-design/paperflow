<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Reads IMAP responses safely from a stream. Every read is bounded by a line limit, a literal limit and the run budget,
 * so a hostile server (endless line, huge or lying literal, missing CRLF, wrong tags, endless untagged chatter)
 * can only end in a MailException.
 */
final class ImapReader {
	/** @param resource $fp */
	public function __construct(
		private $fp,
		private Budget $budget,
		private int $maxLine = 262144,
		private int $maxLiteral = 33554432,
		private int $maxResponses = 5000,
	) {
	}

	public function checkBudget(): void {
		$this->budget->checkTime();
	}

	/** reads one physical line (up to and including LF); rejects a missing CRLF and overlong lines */
	public function readLine(): string {
		$this->budget->checkTime();
		$line = '';
		while (true) {
			$chunk = @fgets($this->fp, 8192);
			if ($chunk === false || $chunk === '') {
				if (@feof($this->fp)) {
					throw new MailException($line === '' ? 'net' : 'protocol', $line === '' ? 'connection closed' : 'missing CRLF at end of stream');
				}
				$meta = @stream_get_meta_data($this->fp);
				if (!empty($meta['timed_out'])) {
					throw new MailException('timeout', 'read timed out');
				}
				throw new MailException('net', 'read failed');
			}
			$this->budget->charge(strlen($chunk));
			$line .= $chunk;
			if (strlen($line) > $this->maxLine) {
				throw new MailException('limit', 'line too long');
			}
			if (str_ends_with($line, "\n")) {
				break;
			}
			$this->budget->checkTime();
		}
		if (!str_ends_with($line, "\r\n")) {
			throw new MailException('protocol', 'missing CRLF');
		}
		$line = substr($line, 0, -2);
		if (str_contains($line, "\r") || str_contains($line, "\n")) {
			throw new MailException('protocol', 'stray control character in line');
		}
		return $line;
	}

	public function readBytes(int $n): string {
		if ($n < 0 || $n > $this->maxLiteral) {
			throw new MailException('limit', 'literal too large');
		}
		if ($n > $this->budget->remainingBytes()) {
			throw new MailException('budget', 'literal exceeds the run budget');
		}
		$out = '';
		while (strlen($out) < $n) {
			$this->budget->checkTime();
			$chunk = @fread($this->fp, min(65536, $n - strlen($out)));
			if ($chunk === false || $chunk === '') {
				if (@feof($this->fp)) {
					throw new MailException('protocol', 'truncated literal');
				}
				$meta = @stream_get_meta_data($this->fp);
				if (!empty($meta['timed_out'])) {
					throw new MailException('timeout', 'read timed out');
				}
				throw new MailException('net', 'read failed');
			}
			$this->budget->charge(strlen($chunk));
			$out .= $chunk;
		}
		return $out;
	}

	/**
	 * Reads one logical response (line with any literals in it) and returns the joined line text
	 * with each literal replaced by "\x00LIT<n>\x00", plus the list of literals.
	 * @return array{line:string,literals:list<string>}
	 */
	public function readEntry(): array {
		$line = $this->readLine();
		$literals = [];
		$guard = 0;
		while (preg_match('/\{([^{}]*)\}$/', $line, $m) === 1) {
			if (++$guard > 1000) {
				throw new MailException('limit', 'too many literals in one response');
			}
			$raw = $m[1];
			// server literals are always non-negative decimal numbers without a plus sign
			if (preg_match('/^[0-9]{1,10}$/', $raw) !== 1) {
				throw new MailException('protocol', 'invalid literal length');
			}
			$n = (int)$raw;
			if ($n > $this->maxLiteral) {
				throw new MailException('limit', 'literal too large');
			}
			$data = $this->readBytes($n);
			$idx = count($literals);
			$literals[] = $data;
			$line = substr($line, 0, -strlen($m[0])) . "\x00LIT{$idx}\x00";
			$rest = $this->readLine();
			$line .= $rest;
		}
		return ['line' => $line, 'literals' => $literals];
	}

	/**
	 * Reads untagged responses until the tagged completion of $tag. Returns the untagged lines and the final tagged line.
	 * Rejects a foreign tag (tag mismatch), a missing OK and endless untagged chatter.
	 * @return array{untagged:list<array{line:string,literals:list<string>}>, final:string, status:string, text:string, literals:list<string>}
	 */
	public function readResponse(string $tag): array {
		$untagged = [];
		$count = 0;
		while (true) {
			$this->budget->checkTime();
			if (++$count > $this->maxResponses) {
				throw new MailException('limit', 'too many responses');
			}
			$entry = $this->readEntry();
			$line = $entry['line'];
			if ($line === '') {
				throw new MailException('protocol', 'empty response line');
			}
			if ($line[0] === '*') {
				$untagged[] = $entry;
				if (preg_match('/^\* BYE\b/i', $line) === 1) {
					throw new MailException('net', 'server closed the connection');
				}
				continue;
			}
			if ($line[0] === '+') {
				// an unexpected continuation request: the server waits for more input, which we never send here
				throw new MailException('protocol', 'unexpected continuation');
			}
			if (preg_match('/^([A-Za-z0-9]+)(?: |$)/', $line, $m) !== 1) {
				throw new MailException('protocol', 'malformed response');
			}
			if ($m[1] !== $tag) {
				throw new MailException('protocol', 'tag mismatch');
			}
			$rest = ltrim(substr($line, strlen($tag)));
			if (preg_match('/^(OK|NO|BAD)\b\s*(.*)$/i', $rest, $mm) !== 1) {
				throw new MailException('protocol', 'malformed tagged response');
			}
			return ['untagged' => $untagged, 'final' => $line, 'status' => strtoupper($mm[1]), 'text' => $mm[2], 'literals' => $entry['literals']];
		}
	}

	/** splits an IMAP line into tokens: atoms, quoted strings, parenthesised lists; placeholders of literals become their data */
	public static function tokenize(string $line, array $literals = []): array {
		$out = [];
		$i = 0;
		$len = strlen($line);
		while ($i < $len) {
			$c = $line[$i];
			if ($c === ' ' || $c === "\t") {
				$i++;
				continue;
			}
			if ($c === '(' || $c === ')') {
				$out[] = $c;
				$i++;
				continue;
			}
			if ($c === '"') {
				$s = '';
				$i++;
				while ($i < $len) {
					$ch = $line[$i];
					if ($ch === '\\' && $i + 1 < $len) {
						$s .= $line[$i + 1];
						$i += 2;
						continue;
					}
					if ($ch === '"') {
						$i++;
						break;
					}
					$s .= $ch;
					$i++;
				}
				$out[] = ['q' => $s];
				continue;
			}
			if ($c === "\x00" && preg_match('/\G\x00LIT(\d+)\x00/', $line, $m, 0, $i) === 1) {
				$out[] = ['lit' => $literals[(int)$m[1]] ?? ''];
				$i += strlen($m[0]);
				continue;
			}
			// atom, possibly containing a bracketed section like BODY[HEADER.FIELDS (X)]
			$start = $i;
			$depth = 0;
			while ($i < $len) {
				$ch = $line[$i];
				if ($ch === '[') {
					$depth++;
				} elseif ($ch === ']' && $depth > 0) {
					$depth--;
				} elseif ($depth === 0 && ($ch === ' ' || $ch === '(' || $ch === ')')) {
					break;
				}
				$i++;
			}
			$atom = substr($line, $start, $i - $start);
			if (preg_match('/^\x00LIT(\d+)\x00$/', $atom, $m) === 1) {
				$out[] = ['lit' => $literals[(int)$m[1]] ?? ''];
			} else {
				$out[] = $atom;
			}
		}
		return $out;
	}

	/** parses the nested parenthesised token list (used for BODYSTRUCTURE / ENVELOPE / LIST) */
	public static function parseList(array $tokens, int &$pos = 0): array|string|null {
		if (!isset($tokens[$pos])) {
			return null;
		}
		if ($tokens[$pos] === '(') {
			$pos++;
			$list = [];
			while (isset($tokens[$pos]) && $tokens[$pos] !== ')') {
				$list[] = self::parseList($tokens, $pos);
			}
			$pos++; // ')'
			return $list;
		}
		if ($tokens[$pos] === ')') {
			return null;
		}
		$t = $tokens[$pos++];
		if (is_array($t)) {
			return $t['q'] ?? $t['lit'] ?? '';
		}
		return $t;
	}
}
