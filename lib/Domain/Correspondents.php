<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Who sent the document. Strongest first: identifiers learned from earlier documents (IBAN, VAT id, e-mail domain,
 * names and aliases the user confirmed), then a company name in the letterhead or the return address line,
 * then the e-mail/web domain. The directory is learned per user (see Learner::rememberCorrespondent).
 */
final class Correspondents {
	public const SUFFIX = '(?:gmbh(?:\s?&\s?co\.?\s?kg)?|mbh|ag|kg|ohg|ug(?:\s?\(haftungsbeschränkt\))?|se|e\.\s?v\.|s\.\s?p\.\s?a\.?|spa|s\.\s?r\.\s?l\.?(?:s\.?)?|srl|s\.\s?n\.\s?c\.?|s\.\s?a\.\s?s\.?|ltd\.?|limited|llc|inc\.?|plc|corp\.?|b\.v\.|n\.v\.|sarl|gbr)';
	public const INSTITUTION = '(?:stadtwerke|sparkasse|volksbank|raiffeisenbank|bank|banca|banco|versicherung|assicurazioni|krankenkasse|finanzamt|agenzia delle entrate|comune di|stadt\s|gemeinde|universit|klinikum|ospedale|praxis|studio medico|dr\.\s?med\.|kanzlei|studio legale|hausverwaltung|amministrazione|inps|aok|tk\b|barmer|telekom|vodafone|enel|hera|a2a)';

	/** looks like an address, date, page number or a document title, never a sender */
	private static function noise(string $l): bool {
		$f = Text::lower($l);
		if (mb_strlen($l) < 3 || mb_strlen($l) > 70) {
			return true;
		}
		if (preg_match('/^\d{4,5}\s+\p{L}/u', $l) === 1 || preg_match('/\b\d{5}\s+[a-zäöüß]/iu', $l) === 1 && preg_match('/' . self::SUFFIX . '/iu', $l) !== 1) {
			return true; // postal code + city
		}
		if (preg_match('/(str\.|straße|strasse|weg\s\d|platz\s\d|allee|via\s|viale|piazza|corso\s|street|road|avenue|\bp\.?o\.? box)/u', $f) === 1 && preg_match('/' . self::SUFFIX . '/iu', $l) !== 1) {
			return true;
		}
		if (Dates::find($l) !== [] && mb_strlen($l) < 30) {
			return true;
		}
		if (preg_match('/^(rechnung|invoice|fattura|seite|page|pagina|tel|fax|e-?mail|www\.|iban|bic|ust|p\.?\s?iva|steuer|kunden|cliente|customer|datum|data|date|betreff|oggetto|subject|herr|frau|sig\.|mr\.|mrs\.|an:|to:|hallo|hello|hi\b|dear|liebe|sehr geehrte|gentile|egregio|ciao|buongiorno|guten tag|anbei|in allegato|please)/u', $f) === 1) {
			return true;
		}
		return false;
	}

	/** "ACME GmbH · Hauptstraße 1 · 10115 Berlin" -> "ACME GmbH" */
	public static function cut(string $l): string {
		$parts = preg_split('/\s(?:·|\||•|–|-|,)\s|,\s/u', $l) ?: [$l];
		return rtrim(trim($parts[0], " \t,;:-"), ' ');
	}

	/**
	 * @param list<array{name:string,ibans?:list<string>,vats?:list<string>,domains?:list<string>,keys?:list<string>}> $directory
	 * @param list<string> $ownIbans IBANs of the user (never identify a sender)
	 * @return array{name:string,confidence:float,source:string}|null
	 */
	public static function detect(string $text, array $directory = [], array $ownIbans = []): ?array {
		$text = Text::clean($text);
		$ibans = array_values(array_diff(array_column(Identifiers::ibans($text), 'iban'), $ownIbans));
		$vats = Identifiers::vatIds($text);
		$domains = Identifiers::domains($text);
		$fold = ' ' . Text::nameKey($text) . ' ';

		// 1. learned identifiers (unique to one correspondent)
		$hits = [];
		foreach ($directory as $c) {
			$score = 0.0;
			$src = '';
			if (array_intersect($ibans, $c['ibans'] ?? []) !== []) {
				$score += 0.5;
				$src = 'iban';
			}
			if (array_intersect($vats, $c['vats'] ?? []) !== []) {
				$score += 0.5;
				$src = $src ?: 'vat';
			}
			if (array_intersect($domains, $c['domains'] ?? []) !== []) {
				$score += 0.35;
				$src = $src ?: 'domain';
			}
			foreach (array_merge([Text::nameKey($c['name'])], $c['keys'] ?? []) as $k) {
				if (strlen($k) >= 3 && str_contains($fold, ' ' . $k . ' ')) {
					$score += 0.3 + min(0.2, strlen($k) / 60);
					$src = $src ?: 'name';
					break;
				}
			}
			if ($score > 0) {
				$hits[] = ['name' => $c['name'], 'score' => $score, 'source' => $src];
			}
		}
		if ($hits !== []) {
			usort($hits, fn ($a, $b) => $b['score'] <=> $a['score']);
			$second = $hits[1]['score'] ?? 0.0;
			if ($hits[0]['score'] > $second) {
				return ['name' => $hits[0]['name'], 'confidence' => round(min(0.98, 0.55 + $hits[0]['score'] * 0.4 - $second * 0.2), 3), 'source' => 'known:' . $hits[0]['source']];
			}
		}

		// 2. letterhead and return address line
		$lines = Text::lines($text);
		$head = array_slice($lines, 0, 18);
		$foot = array_slice($lines, -10);
		$best = null;
		foreach ([[$head, 1.0], [$foot, 0.8]] as [$set, $w]) {
			foreach ($set as $i => $l) {
				$c = self::cut($l);
				if (self::noise($c)) {
					continue;
				}
				$s = 0.0;
				if (preg_match('/' . self::SUFFIX . '(?![\p{L}])/iu', $c) === 1) {
					$s = 0.8;
				} elseif (preg_match('/' . self::INSTITUTION . '/iu', $c) === 1) {
					$s = 0.7;
				} elseif ($i === 0 && $w === 1.0 && preg_match('/^[\p{Lu}][\p{L}&.\' \-]{2,40}$/u', $c) === 1 && mb_strlen($c) <= 40 && str_word_count($c) <= 5) {
					$s = 0.45; // a plain first line in title case: probably the sender
				}
				$s *= $w * (1 - min(0.3, $i * 0.02));
				if ($s > 0 && ($best === null || $s > $best['score'])) {
					$best = ['name' => $c, 'score' => $s];
				}
			}
		}
		// a learned alias may still be inside the letterhead line ("Stadtwerke Nord GmbH Kundenservice")
		if ($best !== null) {
			return ['name' => self::tidy($best['name']), 'confidence' => round(min(0.85, $best['score']), 3), 'source' => 'letterhead'];
		}
		// 3. company domain
		if ($domains !== []) {
			return ['name' => Identifiers::nameFromDomain($domains[0]), 'confidence' => 0.45, 'source' => 'domain'];
		}
		return null;
	}

	/** "ACME   GMBH" -> "ACME GmbH", keeps the rest of the spelling */
	public static function tidy(string $name): string {
		$name = trim((string)preg_replace('/\s+/u', ' ', $name), " \t,;:-");
		// a logo mark read by OCR as a lone letter or symbol in front of the name ("E Studio Medico", "■ ACME")
		$name = (string)preg_replace('/^(?:[^\p{L}\p{N}\s]+|\p{L})\s+(?=\p{Lu}\p{L})/u', '', $name);
		// a trailing full stop is punctuation unless it closes an abbreviation (S.r.l., Inc., Dr.)
		if (str_ends_with($name, '.') && preg_match('/(\b\p{L}\.|\b(inc|ltd|corp|co|dr|med)\.)$/iu', $name) !== 1) {
			$name = rtrim($name, '.');
		}
		if (mb_strtoupper($name) === $name && mb_strlen($name) > 4) {
			// ALL CAPS letterheads -> Title Case, but keep short acronyms and legal forms
			$name = implode(' ', array_map(function ($w) {
				return mb_strlen($w) <= 3 || preg_match('/^(GMBH|S\.P\.A\.?|S\.R\.L\.?|SPA|SRL|AG|KG|SE|LTD|LLC|INC)$/u', $w) === 1 ? $w : mb_convert_case($w, MB_CASE_TITLE);
			}, explode(' ', $name)));
		}
		return (string)preg_replace_callback('/\b(gmbh|mbh)\b/iu', fn ($m) => strtolower($m[1]) === 'gmbh' ? 'GmbH' : 'mbH', $name);
	}
}
