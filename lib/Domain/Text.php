<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Text helpers shared by the analyzers: normalisation, tokens, lines. Pure functions. */
final class Text {
	private const STOP = ['der', 'die', 'das', 'und', 'oder', 'mit', 'von', 'für', 'auf', 'ist', 'im', 'in', 'zu', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'bei', 'an', 'als', 'auch', 'aus', 'nach', 'sie', 'wir', 'ihr', 'ihre', 'ihnen',
		'the', 'and', 'or', 'of', 'to', 'for', 'on', 'is', 'in', 'at', 'by', 'a', 'an', 'be', 'this', 'that', 'with', 'from', 'your', 'you', 'we', 'our', 'are', 'it',
		'il', 'lo', 'la', 'le', 'gli', 'di', 'da', 'del', 'della', 'dei', 'delle', 'per', 'con', 'su', 'un', 'una', 'che', 'non', 'al', 'alla', 'ai', 'nel', 'nella', 'si', 'sono', 'vostro', 'vostra', 'suo', 'sua', 'e', 'o', 'ed'];

	/** NFC-ish cleanup: unify whitespace, typographic dashes/quotes and common OCR artefacts */
	public static function clean(string $s): string {
		$s = str_replace(["\r\n", "\r", "\f", "\u{00A0}", "\u{2007}", "\u{202F}"], ["\n", "\n", "\n", ' ', ' ', ' '], $s);
		$s = str_replace(["\u{2013}", "\u{2014}", "\u{2212}", "\u{201C}", "\u{201D}", "\u{201E}", "\u{2018}", "\u{2019}", "\u{FB01}", "\u{FB02}"], ['-', '-', '-', '"', '"', '"', "'", "'", 'fi', 'fl'], $s);
		$s = (string)preg_replace('/[ \t]+/u', ' ', $s);
		$s = (string)preg_replace('/\n{3,}/u', "\n\n", $s);
		return trim($s);
	}

	public static function lower(string $s): string {
		return mb_strtolower($s, 'UTF-8');
	}

	/** lowercase and strip diacritics (für -> fur, città -> citta) for fuzzy keys */
	public static function fold(string $s): string {
		$s = self::lower($s);
		$map = ['ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss', 'à' => 'a', 'á' => 'a', 'â' => 'a', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i',
			'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ç' => 'c', 'ñ' => 'n', 'ë' => 'e', 'ï' => 'i'];
		return strtr($s, $map);
	}

	/** @return list<string> non-empty trimmed lines */
	public static function lines(string $s): array {
		$out = [];
		foreach (explode("\n", $s) as $l) {
			$l = trim($l);
			if ($l !== '') {
				$out[] = $l;
			}
		}
		return $out;
	}

	/** word tokens for the classifier: folded, 3..24 chars, no pure numbers, no stop words; plus a few shape tokens @return list<string> */
	public static function tokens(string $s, int $max = 1500): array {
		$s = self::fold($s);
		preg_match_all('/[a-z][a-z0-9\-]{2,23}/u', $s, $m);
		$out = [];
		foreach ($m[0] as $w) {
			$w = trim($w, '-');
			if (strlen($w) < 3 || in_array($w, self::STOP, true)) {
				continue;
			}
			$out[] = $w;
			if (count($out) >= $max) {
				break;
			}
		}
		return $out;
	}

	/** a compact key for comparing names: "ACME GmbH & Co. KG" -> "acme" */
	public static function nameKey(string $name): string {
		$k = self::fold($name);
		$k = (string)preg_replace('/\b(gmbh|mbh|ag|kg|ohg|ug|se|e\.?\s?v|co|s\.?p\.?a|s\.?r\.?l|s\.?r\.?l\.?s|s\.?n\.?c|s\.?a\.?s|spa|srl|ltd|limited|llc|inc|plc|corp|bv|nv|sa|sarl|gbr|haftungsbeschrankt)\b\.?/u', ' ', $k);
		$k = (string)preg_replace('/[^a-z0-9]+/u', ' ', $k);
		return trim((string)preg_replace('/\s+/', ' ', $k));
	}

	public static function sentenceCase(string $s): string {
		return mb_strtoupper(mb_substr($s, 0, 1)) . mb_substr($s, 1);
	}
}
