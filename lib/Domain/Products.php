<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * What was bought: the product line of a receipt or invoice (a product word or a serial number), for the warranty
 * wallet; and how often a bill comes ("monatlich", "premio annuo", "per month") for the subscriptions radar.
 */
final class Products {
	public const WORDS = ['fernseher', 'tv', 'laptop', 'notebook', 'smartphone', 'handy', 'tablet', 'monitor', 'drucker', 'kamera', 'kopfhörer', 'kühlschrank', 'waschmaschine', 'trockner',
		'geschirrspüler', 'spülmaschine', 'staubsauger', 'kaffeevollautomat', 'fahrrad', 'e-bike', 'konsole', 'brille', 'uhr', 'herd', 'backofen', 'mikrowelle',
		'televisore', 'portatile', 'telefono', 'cellulare', 'stampante', 'fotocamera', 'cuffie', 'frigorifero', 'lavatrice', 'asciugatrice', 'lavastoviglie', 'aspirapolvere', 'bicicletta', 'occhiali', 'orologio', 'forno',
		'television', 'phone', 'printer', 'camera', 'headphones', 'fridge', 'washing machine', 'dryer', 'dishwasher', 'vacuum', 'bike', 'console', 'glasses', 'watch', 'oven'];

	/** the product line, or null when the document is no purchase of a thing */
	public static function product(string $text, string $type): ?string {
		if (!in_array($type, ['receipt', 'invoice', 'warranty'], true)) {
			return null;
		}
		$serial = preg_match('/(seriennummer|serien-nr|serial number|serial no|s\/n|numero di serie|matricola)/iu', $text) === 1;
		foreach (Text::lines($text) as $l) {
			$f = Text::lower($l);
			if (mb_strlen($l) > 140 || preg_match('/^(betreff|oggetto|subject)/u', $f) === 1) {
				continue;
			}
			foreach (self::WORDS as $p) {
				if (preg_match('/(?<![\p{L}])' . preg_quote($p, '/') . '(?![\p{L}])/u', $f) === 1) {
					$line = trim((string)preg_replace('/\s{2,}.*$/u', '', $l));
					$line = trim((string)preg_replace('/[,;]?\s*(seriennummer|serial number|numero di serie|s\/n)\b.*$/iu', '', $line));
					return mb_substr(self::tidy($line), 0, 120);
				}
			}
		}
		if ($serial || $type === 'warranty') {
			foreach (Text::lines($text) as $l) {
				if (preg_match('/(prodott|product|produkt|artikel|articolo)\w*\s*[:]\s*(.{3,80})/iu', $l, $m) === 1) {
					return trim($m[2], " .,;");
				}
			}
			return Analyzer::title($text) ?? '';
		}
		return null;
	}

	/** "Prodotto: occhiali da vista" -> "Occhiali da vista", "Thank you for buying the Kestrel KX-4K monitor." -> "Kestrel KX-4K monitor" */
	public static function tidy(string $l): string {
		$l = trim((string)preg_replace('/^(prodott[oi]|product|produkt|artikel|articolo|item)\s*:\s*/iu', '', $l));
		$l = trim((string)preg_replace('/^(thank you for (buying|purchasing)|vielen dank für (den kauf|ihren kauf)( von| des| der)?|grazie per (aver acquistato|l\'acquisto di))\s+(the |a |an |il |lo |la |gli |i |le |un |una |einen |eine |ein )?/iu', '', $l));
		$l = rtrim($l, ' .!');
		return $l === '' ? $l : mb_strtoupper(mb_substr($l, 0, 1)) . mb_substr($l, 1);
	}

	/** "monatlich 19,99" / "premio annuo" / "per year" -> monthly | quarterly | halfyearly | yearly */
	public static function period(string $text): ?string {
		$t = Text::lower($text);
		$map = [
			'monthly' => '/(?<![\p{L}])(monatlich\w*|pro monat|je monat|mensil\w*|al mese|monthly|per month)(?![\p{L}])/u',
			'quarterly' => '/(?<![\p{L}])(vierteljährlich\w*|quartalsweise|pro quartal|trimestral\w*|quarterly|per quarter)(?![\p{L}])/u',
			'halfyearly' => '/(?<![\p{L}])(halbjährlich\w*|semestral\w*|half-yearly|semi-annual\w*)(?![\p{L}])/u',
			'yearly' => '/(?<![\p{L}])(jährlich\w*|jahresbeitrag|jahresprämie|pro jahr|annu[oa]l?\w*|all\'anno|yearly|per year|annual\w*)(?![\p{L}])/u',
		];
		foreach ($map as $p => $re) {
			if (preg_match($re, $t) === 1) {
				return $p;
			}
		}
		return null;
	}
}
