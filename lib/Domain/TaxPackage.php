<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Tax package: sorts the documents of one tax year into the categories of the tax return (DE: Werbungskosten, §35a
 * Handwerkerleistungen, haushaltsnahe Dienstleistungen, Spenden, Krankheitskosten, Versicherungen/Vorsorge,
 * Kinderbetreuung, Arbeitszimmer; IT: spese mediche, interessi mutuo, ristrutturazioni/bonus, assicurazioni,
 * istruzione, donazioni, spese veterinarie; generic EN otherwise) by keyword and type rules plus manual override tags,
 * and builds the ZIP manifest (folders, file names), totals per category, a CSV and the data of a PDF summary page.
 *
 * Override tags: "tax:<category key>" (e.g. "tax:handwerker", "tax:spese_mediche") forces a category, "tax:none"
 * excludes a document. A tag equal to the category label ("Spenden", "Spese mediche") works too.
 */
final class TaxPackage {
	/**
	 * country => key => [labels {de,it,en}, keywords (folded, word start), types (a hint, +1), weight bonus for type alone]
	 * Keywords are matched on correspondent + product + tags + text.
	 */
	public const RULES = [
		'DE' => [
			'werbungskosten' => [['de' => 'Werbungskosten', 'it' => 'Spese professionali', 'en' => 'Work expenses'],
				['fachliteratur', 'fortbildung', 'weiterbildung', 'seminar', 'arbeitsmittel', 'berufskleidung', 'fahrtkosten', 'pendlerpauschale', 'gewerkschaft', 'bewerbung', 'dienstreise', 'laptop', 'notebook', 'fachbuch', 'schulung', 'monitor', 'bürostuhl'], []],
			'handwerker' => [['de' => 'Handwerkerleistungen (§35a)', 'it' => 'Lavori artigiani (§35a)', 'en' => 'Tradesmen (§35a)'],
				['handwerker', 'reparatur', 'installateur', 'sanitär', 'heizungswartung', 'heizung', 'elektriker', 'maler', 'dachdecker', 'schornsteinfeger', 'fliesen', 'tischler', 'schreiner', 'montage', 'arbeitslohn', 'arbeitskosten', 'rohrreinigung', 'wartung'], []],
			'haushaltsnah' => [['de' => 'Haushaltsnahe Dienstleistungen', 'it' => 'Servizi domestici', 'en' => 'Household services'],
				['gartenpflege', 'gärtner', 'reinigung', 'putzhilfe', 'haushaltshilfe', 'treppenhausreinigung', 'winterdienst', 'hausmeister', 'hausmeisterdienst', 'umzug', 'betriebskostenabrechnung', 'nebenkostenabrechnung', 'pflegedienst', 'fensterreinigung'], []],
			'spenden' => [['de' => 'Spenden', 'it' => 'Donazioni', 'en' => 'Donations'],
				['spende', 'spendenbescheinigung', 'zuwendungsbestätigung', 'zuwendung', 'mitgliedsbeitrag', 'gemeinnützig', 'e.v.', 'stiftung', 'kirchensteuer'], []],
			'krankheit' => [['de' => 'Krankheitskosten', 'it' => 'Spese mediche', 'en' => 'Medical costs'],
				['arzt', 'zahnarzt', 'apotheke', 'praxis', 'physiotherapie', 'brille', 'optiker', 'hörgerät', 'zuzahlung', 'krankenhaus', 'heilpraktiker', 'rezept', 'kieferorthop', 'eigenanteil', 'behandlung'], ['medical']],
			'vorsorge' => [['de' => 'Versicherungen & Vorsorge', 'it' => 'Assicurazioni e previdenza', 'en' => 'Insurance & pensions'],
				['versicherung', 'haftpflicht', 'berufsunfähigkeit', 'krankenversicherung', 'pflegeversicherung', 'rentenversicherung', 'riester', 'rürup', 'lebensversicherung', 'unfallversicherung', 'beitragsbescheinigung', 'kfz-haftpflicht'], ['insurance']],
			'kinderbetreuung' => [['de' => 'Kinderbetreuung', 'it' => 'Assistenza bambini', 'en' => 'Childcare'],
				['kita', 'kindergarten', 'kindertagesstätte', 'tagesmutter', 'hort', 'kinderbetreuung', 'babysitter', 'krippe', 'ganztagsbetreuung', 'ferienbetreuung'], []],
			'arbeitszimmer' => [['de' => 'Arbeitszimmer & Homeoffice', 'it' => 'Studio in casa', 'en' => 'Home office'],
				['arbeitszimmer', 'homeoffice', 'home-office', 'schreibtisch', 'büromöbel', 'arbeitsplatz zu hause'], []],
		],
		'IT' => [
			'spese_mediche' => [['de' => 'Krankheitskosten', 'it' => 'Spese mediche', 'en' => 'Medical costs'],
				['farmacia', 'medico', 'visita', 'ticket sanitario', 'ticket', 'dentista', 'odontoiatr', 'analisi', 'esami', 'fisioterapi', 'ottico', 'occhiali', 'lenti', 'scontrino parlante', 'specialistica', 'ospedale', 'ambulatorio', 'poliambulatorio', 'referto', 'asl', 'dispositivo medico'], ['medical']],
			'interessi_mutuo' => [['de' => 'Hypothekenzinsen', 'it' => 'Interessi mutuo', 'en' => 'Mortgage interest'],
				['mutuo', 'interessi passivi', 'quota interessi', 'certificazione interessi', 'prima casa', 'finanziamento casa'], []],
			'ristrutturazioni' => [['de' => 'Renovierung & Bonus', 'it' => 'Ristrutturazioni e bonus', 'en' => 'Renovation & bonuses'],
				['ristrutturazione', 'bonifico parlante', 'ecobonus', 'bonus mobili', 'superbonus', 'sismabonus', 'bonus casa', 'risparmio energetico', 'detrazione 50', 'detrazione 65', 'manutenzione straordinaria', 'infissi', 'caldaia', 'pannelli solari', 'climatizzatore'], []],
			'assicurazioni' => [['de' => 'Versicherungen', 'it' => 'Assicurazioni', 'en' => 'Insurance'],
				['assicurazione vita', 'polizza vita', 'infortuni', 'polizza', 'assicurazione', 'premio assicurativo', 'rischio morte', 'non autosufficienza', 'previdenza complementare', 'fondo pensione'], ['insurance']],
			'istruzione' => [['de' => 'Bildung', 'it' => 'Istruzione', 'en' => 'Education'],
				['scuola', 'università', 'universita', 'tasse universitarie', 'retta', 'mensa scolastica', 'iscrizione', 'asilo nido', 'asilo', 'gita scolastica', 'libri scolastici', 'master', 'corso di laurea'], []],
			'donazioni' => [['de' => 'Spenden', 'it' => 'Donazioni', 'en' => 'Donations'],
				['donazione', 'erogazione liberale', 'onlus', 'ets', 'odv', 'aps', 'fondazione', 'beneficenza'], []],
			'veterinarie' => [['de' => 'Tierarztkosten', 'it' => 'Spese veterinarie', 'en' => 'Vet costs'],
				['veterinari', 'clinica veterinaria', 'ambulatorio veterinario', 'farmaco veterinario', 'vaccino cane', 'vaccino gatto'], []],
		],
		'EN' => [
			'work' => [['de' => 'Werbungskosten', 'it' => 'Spese professionali', 'en' => 'Work expenses'], ['training', 'course', 'professional', 'union', 'work equipment', 'laptop', 'conference', 'business travel'], []],
			'medical' => [['de' => 'Krankheitskosten', 'it' => 'Spese mediche', 'en' => 'Medical costs'], ['doctor', 'dentist', 'pharmacy', 'hospital', 'clinic', 'prescription', 'optician', 'glasses', 'therapy'], ['medical']],
			'donations' => [['de' => 'Spenden', 'it' => 'Donazioni', 'en' => 'Donations'], ['donation', 'charity', 'foundation', 'gift aid', 'non-profit', 'nonprofit'], []],
			'insurance' => [['de' => 'Versicherungen', 'it' => 'Assicurazioni', 'en' => 'Insurance'], ['insurance', 'pension', 'life cover', 'premium'], ['insurance']],
			'home' => [['de' => 'Haus & Handwerker', 'it' => 'Casa e lavori', 'en' => 'Home & repairs'], ['repair', 'plumber', 'electrician', 'contractor', 'renovation', 'cleaning', 'gardening', 'maintenance'], []],
			'childcare' => [['de' => 'Kinderbetreuung', 'it' => 'Assistenza bambini', 'en' => 'Childcare'], ['childcare', 'nursery', 'daycare', 'babysitter', 'kindergarten', 'tuition', 'school'], []],
		],
	];

	/** hints printed on the summary page */
	public const NOTES = [
		'handwerker' => ['de' => 'Nur Arbeits-, Fahrt- und Maschinenkosten sind absetzbar (20 %, max. 1.200 €); Zahlung per Überweisung.', 'it' => 'Detraibili solo manodopera e trasferta (20 %, max 1.200 €).', 'en' => 'Only labour and travel costs count (20 %, max €1,200).'],
		'haushaltsnah' => ['de' => '20 % der Arbeitskosten, max. 4.000 €; keine Barzahlung.', 'it' => '20 % dei costi di manodopera, max 4.000 €.', 'en' => '20 % of labour costs, max €4,000.'],
		'spese_mediche' => ['de' => 'Franchigia 129,11 €; Zahlung nachverfolgbar (außer Medikamente).', 'it' => 'Franchigia di 129,11 €; pagamento tracciabile (tranne farmaci e dispositivi medici).', 'en' => 'Deductible over €129.11; traceable payment required.'],
		'ristrutturazioni' => ['de' => 'Nur mit "bonifico parlante".', 'it' => 'Serve il bonifico parlante con codice fiscale e riferimento normativo.', 'en' => 'Requires the dedicated bank transfer ("bonifico parlante").'],
	];
	public const EXCLUDE_TYPES = ['payslip'];
	/** statements and letters only with strong evidence (a mortgage interest certificate, a donation receipt letter) */
	public const WEAK_TYPES = ['bank', 'letter'];
	public const MIN_SCORE = 2;

	public static function lang(string $country, ?string $lang = null): string {
		if ($lang !== null && in_array($lang, ['de', 'it', 'en'], true)) {
			return $lang;
		}
		return match (strtoupper($country)) {
			'DE', 'AT' => 'de', 'IT' => 'it', default => 'en',
		};
	}

	/** @return array<string,array> rules of a country (AT uses the German ones, unknown countries the generic English ones) */
	public static function rules(string $country): array {
		$c = strtoupper($country);
		return self::RULES[$c === 'AT' ? 'DE' : $c] ?? self::RULES['EN'];
	}

	private static function has(string $hay, string $kw): bool {
		$kw = Text::fold($kw);
		return preg_match('/(?<![a-z0-9])' . preg_quote($kw, '/') . '/u', $hay) === 1;
	}

	/**
	 * the category of one document, or null
	 * @return array{key:string,score:int,source:string,matched:list<string>}|null
	 */
	public static function categorize(array $doc, string $country): ?array {
		$rules = self::rules($country);
		$tags = array_map(fn ($t) => Text::fold(trim((string)$t)), (array)($doc['tags'] ?? []));
		foreach ($tags as $t) {
			if (in_array($t, ['tax:none', 'steuer:nein', 'tax:no', 'no-tax', 'fiscale:no'], true)) {
				return null;
			}
			$k = (string)preg_replace('/^(tax|steuer|fisco|fiscale):/u', '', $t);
			$prefixed = $k !== $t;
			foreach ($rules as $key => [$labels]) {
				$alts = array_map(fn ($l) => Text::fold($l), array_values($labels));
				if (($prefixed && str_replace(['-', ' '], '_', $k) === $key) || in_array($k, $alts, true)) {
					return ['key' => $key, 'score' => 100, 'source' => 'tag', 'matched' => [$t]];
				}
			}
		}
		$type = (string)($doc['type'] ?? 'other');
		if (in_array($type, self::EXCLUDE_TYPES, true)) {
			return null;
		}
		$hay = ' ' . Text::fold(implode(' ', [(string)($doc['correspondent'] ?? ''), (string)($doc['product'] ?? ''), implode(' ', $tags), (string)($doc['title'] ?? ''), mb_substr((string)($doc['text'] ?? ''), 0, 6000)])) . ' ';
		$best = null;
		foreach ($rules as $key => [, $keywords, $types]) {
			$score = 0;
			$matched = [];
			foreach ($keywords as $kw) {
				if (self::has($hay, $kw)) {
					// longer, more specific keywords weigh more; the sender's name weighs double
					$w = mb_strlen($kw) >= 8 ? 2 : 1;
					if (self::has(' ' . Text::fold((string)($doc['correspondent'] ?? '')) . ' ', $kw)) {
						$w *= 2;
					}
					$score += $w;
					$matched[] = $kw;
				}
			}
			if (in_array($type, $types, true)) {
				$score += 2;
				$matched[] = 'type:' . $type;
			}
			if ($score >= (in_array($type, self::WEAK_TYPES, true) ? 2 * self::MIN_SCORE : self::MIN_SCORE) && ($best === null || $score > $best['score'])) {
				$best = ['key' => $key, 'score' => $score, 'source' => 'rules', 'matched' => $matched];
			}
		}
		return $best;
	}

	/** "Stadtwerke Nord GmbH" -> "Stadtwerke_Nord_GmbH" (portable, max 40 chars) */
	public static function safeName(string $s, int $max = 40): string {
		$up = ['Ä' => 'A', 'Ö' => 'O', 'Ü' => 'U', 'À' => 'A', 'Á' => 'A', 'È' => 'E', 'É' => 'E', 'Ì' => 'I', 'Ò' => 'O', 'Ó' => 'O', 'Ù' => 'U', 'Ç' => 'C', 'Ñ' => 'N'];
		$s = implode('', array_map(fn ($ch) => $up[$ch] ?? (mb_strtolower($ch) !== $ch ? $ch : Text::fold($ch)), mb_str_split($s)));
		$s = (string)preg_replace('/[^a-z0-9._-]+/iu', '_', $s);
		$s = trim((string)preg_replace('/_+/', '_', $s), '_.-');
		return $s === '' ? 'doc' : substr($s, 0, $max);
	}

	private static function csvCell(string $v, string $sep): string {
		return preg_match('/["\n' . preg_quote($sep, '/') . ']/u', $v) === 1 ? '"' . str_replace('"', '""', $v) . '"' : $v;
	}

	/**
	 * @param list<array> $docs
	 * @param array{lang?:string,root?:string,includeUnsure?:bool} $opts
	 * @return array{year:int,country:string,lang:string,root:string,categories:list<array>,files:list<array>,total:int,currency:string,csv:string,summary:array,skipped:int}
	 */
	public static function build(array $docs, int $year, string $country = 'DE', array $opts = []): array {
		$lang = self::lang($country, $opts['lang'] ?? null);
		$rules = self::rules($country);
		$titles = ['de' => 'Steuer', 'it' => 'Dichiarazione', 'en' => 'Tax'];
		$root = (string)($opts['root'] ?? ($titles[$lang] . ' ' . $year));
		$cur = Stats::mainCurrency($docs);
		$cats = [];
		$i = 0;
		foreach ($rules as $key => [$labels]) {
			$i++;
			$cats[$key] = ['key' => $key, 'label' => $labels[$lang], 'folder' => sprintf('%02d %s', $i, self::safeName($labels[$lang], 50)), 'count' => 0, 'total' => 0, 'other' => [], 'docIds' => [],
				'note' => self::NOTES[$key][$lang] ?? null];
		}
		$files = [];
		$used = [];
		$skipped = 0;
		$inYear = array_filter($docs, fn ($d) => str_starts_with((string)($d['date'] ?? ''), (string)$year));
		usort($inYear, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']) ?: strcmp((string)($a['id'] ?? ''), (string)($b['id'] ?? '')));
		foreach ($inYear as $d) {
			$c = self::categorize($d, $country);
			if ($c === null) {
				$skipped++;
				continue;
			}
			$cat = &$cats[$c['key']];
			$amount = isset($d['amount']) ? (int)$d['amount'] : null;
			$dcur = (string)($d['currency'] ?? $cur);
			$cat['count']++;
			if ($amount !== null) {
				if ($dcur === $cur) {
					$cat['total'] += $amount;
				} else {
					$cat['other'][$dcur] = ($cat['other'][$dcur] ?? 0) + $amount;
				}
			}
			$cat['docIds'][] = $d['id'] ?? null;
			$ext = strtolower((string)($d['ext'] ?? pathinfo((string)($d['filename'] ?? ''), PATHINFO_EXTENSION) ?: 'pdf'));
			$base = $d['date'] . '_' . self::safeName((string)($d['correspondent'] ?? 'unbekannt'));
			if ($amount !== null) {
				$base .= '_' . number_format($amount / 100, 2, '.', '') . strtoupper(self::safeName($dcur, 3));
			}
			$path = $root . '/' . $cat['folder'] . '/' . $base . '.' . $ext;
			$n = 2;
			while (isset($used[$path])) {
				$path = $root . '/' . $cat['folder'] . '/' . $base . '_' . $n++ . '.' . $ext;
			}
			$used[$path] = true;
			$files[] = ['id' => $d['id'] ?? null, 'path' => $path, 'category' => $c['key'], 'date' => (string)$d['date'], 'correspondent' => (string)($d['correspondent'] ?? ''),
				'amount' => $amount, 'currency' => $dcur, 'source' => $c['source'], 'matched' => $c['matched']];
			unset($cat);
		}
		$categories = array_values(array_filter($cats, fn ($c) => $c['count'] > 0));
		$total = array_sum(array_column($categories, 'total'));
		$h = [
			'de' => ['Kategorie', 'Belege', 'Summe', 'Gesamt', 'Steuerunterlagen', 'Erstellt am', 'Datum', 'Absender', 'Betrag', 'Datei'],
			'it' => ['Categoria', 'Documenti', 'Totale', 'Totale complessivo', 'Documenti fiscali', 'Creato il', 'Data', 'Mittente', 'Importo', 'File'],
			'en' => ['Category', 'Documents', 'Total', 'Grand total', 'Tax documents', 'Created on', 'Date', 'Sender', 'Amount', 'File'],
		][$lang];
		$sep = $lang === 'en' ? ',' : ';';
		$fmt = fn (int $c) => Amounts::format($c, $lang, false);
		$nice = fn (int $c) => Amounts::format($c, $lang) . ' ' . $cur;
		// CSV: one line per document, then the category totals (opens in Excel/LibreOffice with the local decimal comma)
		$rows = [[$h[6], $h[0], $h[7], $h[8], 'Currency', $h[9]]];
		$labels = array_column($categories, 'label', 'key');
		foreach ($files as $f) {
			$rows[] = [$f['date'], $labels[$f['category']], $f['correspondent'], $f['amount'] === null ? '' : $fmt($f['amount']), $f['currency'], substr($f['path'], strlen($root) + 1)];
		}
		$rows[] = [];
		$rows[] = [$h[0], $h[1], $h[2], 'Currency'];
		foreach ($categories as $c) {
			$rows[] = [$c['label'], (string)$c['count'], $fmt($c['total']), $cur];
		}
		$rows[] = [$h[3], (string)array_sum(array_column($categories, 'count')), $fmt($total), $cur];
		$csv = '';
		foreach ($rows as $r) {
			$csv .= implode($sep, array_map(fn ($v) => self::csvCell((string)$v, $sep), $r)) . "\r\n";
		}
		$files[] = ['id' => null, 'path' => $root . '/' . self::safeName($h[4]) . '_' . $year . '.csv', 'category' => null, 'generated' => 'csv'];
		$files[] = ['id' => null, 'path' => $root . '/00 ' . self::safeName($h[4]) . '_' . $year . '.pdf', 'category' => null, 'generated' => 'summary'];
		$summary = [
			'title' => $h[4] . ' ' . $year, 'subtitle' => $country, 'lang' => $lang, 'columns' => [$h[0], $h[1], $h[2]],
			'rows' => array_map(fn ($c) => ['key' => $c['key'], 'label' => $c['label'], 'count' => $c['count'], 'total' => $c['total'], 'totalText' => $nice($c['total']),
				'note' => $c['note'], 'share' => $total > 0 ? round($c['total'] / $total, 3) : 0.0], $categories),
			'total' => $total, 'totalText' => $nice($total), 'totalLabel' => $h[3], 'createdLabel' => $h[5], 'currency' => $cur,
			'notes' => array_values(array_filter(array_map(fn ($c) => $c['note'] === null ? null : $c['label'] . ': ' . $c['note'], $categories))),
		];
		return ['year' => $year, 'country' => strtoupper($country), 'lang' => $lang, 'root' => $root, 'categories' => $categories, 'files' => $files, 'total' => $total,
			'currency' => $cur, 'csv' => $csv, 'summary' => $summary, 'skipped' => $skipped];
	}
}
