<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** IBAN (with mod-97 checksum), VAT ids (USt-IdNr, Partita IVA, EU VAT), invoice numbers, e-mail domains. */
final class Identifiers {
	private const IBAN_LEN = ['DE' => 22, 'AT' => 20, 'CH' => 21, 'IT' => 27, 'FR' => 27, 'ES' => 24, 'NL' => 18, 'BE' => 16, 'LU' => 20, 'GB' => 22, 'IE' => 22, 'PT' => 25,
		'PL' => 28, 'CZ' => 24, 'SM' => 27, 'LI' => 21, 'DK' => 18, 'SE' => 24, 'FI' => 18, 'NO' => 15, 'SI' => 19, 'HR' => 21, 'SK' => 24, 'HU' => 28, 'GR' => 27, 'MT' => 31];

	public static function ibanValid(string $iban): bool {
		$i = strtoupper((string)preg_replace('/\s+/', '', $iban));
		if (preg_match('/^([A-Z]{2})(\d{2})([A-Z0-9]{11,30})$/', $i, $m) !== 1) {
			return false;
		}
		if (isset(self::IBAN_LEN[$m[1]]) && strlen($i) !== self::IBAN_LEN[$m[1]]) {
			return false;
		}
		$r = substr($i, 4) . substr($i, 0, 4);
		$num = '';
		foreach (str_split($r) as $ch) {
			$num .= ctype_alpha($ch) ? (string)(ord($ch) - 55) : $ch;
		}
		$mod = 0;
		foreach (str_split($num, 7) as $chunk) {
			$mod = (int)(($mod . $chunk)) % 97;
		}
		return $mod === 1;
	}

	public static function ibanFormat(string $iban): string {
		$i = strtoupper((string)preg_replace('/\s+/', '', $iban));
		return trim(chunk_split($i, 4, ' '));
	}

	/** valid IBANs in reading order (spaces inside allowed), with the raw text @return list<array{iban:string,raw:string}> */
	public static function ibans(string $text): array {
		$out = [];
		if (preg_match_all('/\b([A-Z]{2}\s?\d{2}(?:\s?[A-Z0-9]{2,4}){3,8})\b/u', strtoupper($text), $mm, PREG_OFFSET_CAPTURE) > 0) {
			foreach ($mm[1] as [$raw, $pos]) {
				// the regex may swallow one group too many (a following word): shrink until valid
				$cand = (string)preg_replace('/\s+/', '', $raw);
				$parts = preg_split('/\s+/', trim($raw)) ?: [];
				while ($cand !== '' && !self::ibanValid($cand) && count($parts) > 2) {
					array_pop($parts);
					$cand = implode('', $parts);
				}
				$rawLen = strlen(implode(' ', $parts));
				if (!self::ibanValid($cand)) {
					// "DE89370400440532013000 BIC": cut the compact form at the country's IBAN length
					$compact = (string)preg_replace('/\s+/', '', $raw);
					$len = self::IBAN_LEN[substr($compact, 0, 2)] ?? 0;
					if ($len > 0 && strlen($compact) > $len && self::ibanValid(substr($compact, 0, $len))) {
						$cand = substr($compact, 0, $len);
						for ($i = 0, $n = 0; $i < strlen($raw) && $n < $len; $i++) {
							$n += ctype_space($raw[$i]) ? 0 : 1;
						}
						$rawLen = $i;
					}
				}
				if (self::ibanValid($cand) && !in_array($cand, array_column($out, 'iban'), true)) {
					$out[] = ['iban' => $cand, 'raw' => substr($text, $pos, $rawLen)];
				}
			}
		}
		return $out;
	}

	/** Italian Partita IVA check digit (Luhn-like) */
	public static function pivaValid(string $p): bool {
		if (preg_match('/^\d{11}$/', $p) !== 1) {
			return false;
		}
		$s = 0;
		for ($i = 0; $i < 11; $i++) {
			$d = (int)$p[$i];
			if ($i % 2 === 1) {
				$d *= 2;
				if ($d > 9) {
					$d -= 9;
				}
			}
			$s += $d;
		}
		return $s % 10 === 0;
	}

	/** VAT ids: DE123456789, ATU12345678, IT12345678901, "P.IVA 12345678901" (checked) @return list<string> normalised */
	public static function vatIds(string $text): array {
		$out = [];
		$u = strtoupper($text);
		if (preg_match_all('/\b(DE\s?\d{9}|ATU\s?\d{8}|IT\s?\d{11}|CHE[\s\-]?\d{3}\.?\d{3}\.?\d{3}|FR\s?[0-9A-Z]{2}\s?\d{9}|NL\s?\d{9}B\d{2}|ES\s?[0-9A-Z]\d{7}[0-9A-Z]|GB\s?\d{9})\b/u', $u, $m) > 0) {
			foreach ($m[1] as $v) {
				$v = (string)preg_replace('/[\s.\-]/', '', $v);
				if (str_starts_with($v, 'IT') && !self::pivaValid(substr($v, 2))) {
					continue;
				}
				$out[] = $v;
			}
		}
		if (preg_match_all('/(?:P\.?\s?IVA|PARTITA\s+IVA|C\.F\.\s*\/\s*P\.?\s?IVA)\s*[:.]?\s*(?:IT)?\s?(\d{11})\b/u', $u, $m) > 0) {
			foreach ($m[1] as $v) {
				if (self::pivaValid($v)) {
					$out[] = 'IT' . $v;
				}
			}
		}
		return array_values(array_unique($out));
	}

	public const INVOICE_LABELS = ['rechnungsnummer', 'rechnungs-nr', 'rechnung nr', 'rechnung-nr', 're-nr', 'beleg-nr', 'belegnummer', 'bon-nr', 'invoice number', 'invoice no', 'invoice #', 'invoice nr',
		'numero fattura', 'fattura n', 'fattura nr', 'n. fattura', 'nr. fattura', 'documento n', 'vertragsnummer', 'policennummer', 'versicherungsnummer', 'numero polizza', 'polizza n', 'policy number', 'contract number', 'numero contratto'];

	/** the invoice (or contract/policy) number after a label @return array{value:string,raw:string,label:string}|null */
	public static function invoiceNumber(string $text): ?array {
		$t = Text::lower($text);
		foreach (self::INVOICE_LABELS as $lab) {
			$re = '/(?<![\p{L}])' . preg_quote($lab, '/') . '\.?\s*(?:[:#.]|nr\.?|no\.?|n\.)?\s*([a-z0-9][a-z0-9\-\/_.]{1,30}[a-z0-9]|\d)/u';
			if (preg_match($re, $t, $m, PREG_OFFSET_CAPTURE) === 1) {
				$val = substr($text, $m[1][1], strlen($m[1][0]));
				if (preg_match('/\d/', $val) !== 1 || Dates::find($val) !== []) {
					continue;
				}
				return ['value' => $val, 'raw' => $val, 'label' => $lab];
			}
		}
		return null;
	}

	private const MAIL_SKIP = ['gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'web.de', 'yahoo.com', 'yahoo.it', 'outlook.com', 'hotmail.com', 'libero.it', 'icloud.com', 'example.com', 't-online.de', 'pec.it', 'legalmail.it'];

	/** company e-mail/web domains ("rechnung@stadtwerke-nord.de", "www.acme.it") @return list<string> */
	public static function domains(string $text): array {
		$out = [];
		if (preg_match_all('/(?:[a-z0-9._%+\-]+@|www\.)((?:[a-z0-9\-]+\.)+[a-z]{2,10})\b/iu', $text, $m) > 0) {
			foreach ($m[1] as $d) {
				$d = strtolower($d);
				$parts = explode('.', $d);
				// registrable domain: two labels, three for "co.uk", "com.au" and the like
				$n = count($parts) >= 3 && strlen($parts[count($parts) - 1]) === 2 && in_array($parts[count($parts) - 2], ['co', 'com', 'org', 'net', 'gov', 'ac', 'or', 'ne', 'gv'], true) ? 3 : 2;
				$base = implode('.', array_slice($parts, -$n));
				if (!in_array($base, self::MAIL_SKIP, true) && !in_array($d, self::MAIL_SKIP, true)) {
					$out[] = $base;
				}
			}
		}
		return array_values(array_unique($out));
	}

	/** "stadtwerke-nord.de" -> "Stadtwerke Nord" */
	public static function nameFromDomain(string $domain): string {
		$base = explode('.', $domain)[0];
		return implode(' ', array_map(fn ($w) => strlen($w) <= 3 ? strtoupper($w) : ucfirst($w), preg_split('/[\-_]+/', $base) ?: [$base]));
	}
}
