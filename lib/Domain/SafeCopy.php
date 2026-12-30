<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Safe copy": the pure rules of the register of handed out copies. The copy itself (black bars and recipient stamp painted
 * into the page pictures) is made in the browser; the server only accepts a PDF without any font (so without selectable
 * text) and remembers who got which code. No database: the register is one user value, newest first, capped.
 */
final class SafeCopy {
	public const CATEGORIES = ['iban', 'card', 'taxid', 'social', 'birth', 'contact', 'reference', 'amount', 'custom', 'manual'];
	public const PURPOSES = ['rental', 'warranty', 'office', 'other'];
	public const MAX = 300;
	public const MAX_PAGES = 20;

	public static function validCode(string $code): bool {
		return preg_match('/^SC-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/', $code) === 1;
	}

	/** a PDF made of page pictures only: no font means no text that could be copied out from under a bar */
	public static function imageOnlyPdf(string $pdf): bool {
		return str_starts_with($pdf, '%PDF-1.') && str_contains($pdf, '/Subtype /Image') && !str_contains($pdf, '/Font') && !str_contains($pdf, '/ObjStm');
	}

	/** @param mixed $hidden category => count, as sent by the client @return array<string,int> */
	public static function hidden(mixed $hidden): array {
		$out = [];
		foreach (self::CATEGORIES as $c) {
			$n = is_array($hidden) && is_numeric($hidden[$c] ?? null) ? (int)$hidden[$c] : 0;
			if ($n > 0) {
				$out[$c] = min($n, 999);
			}
		}
		return $out;
	}

	private static function line(mixed $v, int $max): string {
		return mb_substr(trim((string)preg_replace('/[\x00-\x1F\x7F]+/u', ' ', is_scalar($v) ? (string)$v : '')), 0, $max);
	}

	/**
	 * One register entry from the client's fields. Throws InvalidArgumentException with a short reason.
	 * @return array{code:string,recipient:string,purpose:string,hidden:array<string,int>,pages:int}
	 */
	public static function input(array $in): array {
		$code = self::line($in['code'] ?? '', 20);
		if (!self::validCode($code)) {
			throw new \InvalidArgumentException('code');
		}
		$recipient = self::line($in['recipient'] ?? '', 80);
		if ($recipient === '') {
			throw new \InvalidArgumentException('recipient');
		}
		$purpose = self::line($in['purpose'] ?? '', 20);
		$pages = (int)($in['pages'] ?? 0);
		if ($pages < 1 || $pages > self::MAX_PAGES) {
			throw new \InvalidArgumentException('pages');
		}
		return ['code' => $code, 'recipient' => $recipient, 'purpose' => in_array($purpose, self::PURPOSES, true) ? $purpose : 'other',
			'hidden' => self::hidden($in['hidden'] ?? null), 'pages' => $pages];
	}

	/** the register without junk (hand edited or older values) @return list<array> */
	public static function clean(array $list): array {
		return array_values(array_filter($list, static fn ($e) => is_array($e) && isset($e['code'], $e['recipient']) && is_string($e['code']) && self::validCode($e['code'])));
	}

	public static function has(array $list, string $code): bool {
		return in_array($code, array_column($list, 'code'), true);
	}

	/** newest first, at most MAX entries @return list<array> */
	public static function add(array $list, array $entry): array {
		if (self::has($list, $entry['code'])) {
			throw new \InvalidArgumentException('code_used');
		}
		array_unshift($list, $entry);
		return array_slice($list, 0, self::MAX);
	}

	/** @return list<array> */
	public static function without(array $list, string $code): array {
		return array_values(array_filter($list, static fn ($e) => ($e['code'] ?? '') !== $code));
	}
}
