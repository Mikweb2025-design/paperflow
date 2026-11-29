<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Ask your archive": a deterministic parser for questions in English, German and Italian
 * ("Quanto ho speso di luce nel 2025?", "Wie viel habe ich letztes Jahr für Versicherungen bezahlt?",
 * "When does my phone contract end?") into a structured query
 *   {intent: sum|count|list|next_deadline|last_document|compare, filters: {correspondent?, type?, category?, period},
 *    compare?: period, groupBy?, deadlineKind?, lang, confidence, understood, suggestion?}
 * and answer() which runs the query over document records and returns a short sentence in the question's language
 * plus the data of a mini chart. No language model involved: synonyms, keyword lists and a fuzzy name match.
 */
final class AskParser {
	public const THRESHOLD = 0.5;
	public const INTENTS = ['sum', 'count', 'list', 'next_deadline', 'last_document', 'compare'];

	/**
	 * Topic synonyms. "type" sets a document type filter, otherwise the key is a category matched on the record's
	 * category/tags, on known company names and on keywords in the text.
	 */
	public const TOPICS = [
		'energy' => ['words' => ['luce', 'elettricita', 'energia elettrica', 'corrente elettrica', 'bolletta della luce', 'bollette della luce', 'strom', 'stromrechnung', 'stromkosten', 'electricity', 'electric bill', 'power bill', 'energie', 'energy'],
			'names' => ['enel', 'hera', 'a2a', 'edison', 'iren', 'acea', 'sorgenia', 'plenitude', 'e on', 'eon', 'vattenfall', 'enbw', 'rwe', 'stadtwerke', 'octopus', 'edf', 'lichtblick'],
			'keywords' => ['strom', 'kwh', 'energia elettrica', 'electricity', 'luce'], 'label' => ['it' => 'luce', 'de' => 'Strom', 'en' => 'electricity']],
		'gas' => ['words' => ['gas', 'erdgas', 'metano', 'gasrechnung'], 'names' => ['italgas', 'eni gas', 'stadtwerke'], 'keywords' => ['gas', 'smc', 'erdgas', 'metano'],
			'label' => ['it' => 'gas', 'de' => 'Gas', 'en' => 'gas']],
		'water' => ['words' => ['acqua', 'wasser', 'water', 'abwasser'], 'names' => ['wasserwerke', 'acquedotto', 'abbanoa', 'smat'], 'keywords' => ['wasser', 'acqua', 'water', 'acquedotto'],
			'label' => ['it' => 'acqua', 'de' => 'Wasser', 'en' => 'water']],
		'telecom' => ['words' => ['telefono', 'telefonia', 'cellulare', 'internet', 'fibra', 'handy', 'handyvertrag', 'mobilfunk', 'mobilfunkvertrag', 'telefon', 'phone', 'mobile', 'broadband', 'smartphone'],
			'names' => ['telekom', 'vodafone', 'o2', 'telefonica', '1 1', 'tim', 'windtre', 'wind tre', 'iliad', 'fastweb', 'ho mobile', 'congstar', 'ee', 'bt'],
			'keywords' => ['mobilfunk', 'telefonia', 'internet', 'dsl', 'fibra', 'tariff', 'mobile', 'telefon'], 'label' => ['it' => 'telefono', 'de' => 'Telefon', 'en' => 'phone']],
		'rent' => ['words' => ['affitto', 'canone di locazione', 'miete', 'mietvertrag', 'rent'], 'names' => ['hausverwaltung'], 'keywords' => ['miete', 'affitto', 'locazione', 'rent'],
			'label' => ['it' => 'affitto', 'de' => 'Miete', 'en' => 'rent']],
		'car' => ['words' => ['auto', 'macchina', 'carburante', 'benzina', 'kfz', 'tanken', 'car', 'fuel'], 'names' => ['aral', 'shell', 'esso', 'q8', 'ip', 'tamoil'], 'keywords' => ['kfz', 'benzina', 'carburante', 'diesel', 'fuel', 'tankstelle'],
			'label' => ['it' => 'auto', 'de' => 'Auto', 'en' => 'car']],
		'insurance' => ['type' => 'insurance', 'words' => ['assicurazione', 'assicurazioni', 'polizza', 'polizze', 'versicherung', 'versicherungen', 'insurance', 'insurances'], 'label' => ['it' => 'assicurazioni', 'de' => 'Versicherungen', 'en' => 'insurance']],
		'medical' => ['type' => 'medical', 'words' => ['spese mediche', 'spese sanitarie', 'medico', 'medici', 'salute', 'farmacia', 'arzt', 'arzte', 'arztkosten', 'krankheitskosten', 'gesundheit', 'apotheke', 'medical', 'doctor', 'health', 'pharmacy'],
			'label' => ['it' => 'spese mediche', 'de' => 'Gesundheit', 'en' => 'medical costs']],
		'tax' => ['type' => 'tax', 'words' => ['tasse', 'imposte', 'steuern', 'steuer', 'taxes', 'tax'], 'label' => ['it' => 'tasse', 'de' => 'Steuern', 'en' => 'taxes']],
	];

	/** document type words (folded) */
	public const TYPE_WORDS = [
		'invoice' => ['fattura', 'fatture', 'bolletta', 'bollette', 'rechnung', 'rechnungen', 'invoice', 'invoices', 'bill', 'bills'],
		'receipt' => ['ricevuta', 'ricevute', 'scontrino', 'scontrini', 'beleg', 'belege', 'kassenbon', 'quittung', 'receipt', 'receipts'],
		'contract' => ['contratto', 'contratti', 'abbonamento', 'vertrag', 'vertrage', 'abo', 'contract', 'contracts', 'subscription'],
		'bank' => ['estratto conto', 'estratti conto', 'kontoauszug', 'kontoauszuge', 'bank statement', 'statements'],
		'payslip' => ['busta paga', 'buste paga', 'cedolino', 'gehaltsabrechnung', 'lohnabrechnung', 'payslip', 'payslips'],
		'warranty' => ['garanzia', 'garanzie', 'garantie', 'warranty', 'warranties'],
		'letter' => ['lettera', 'lettere', 'brief', 'briefe', 'letter', 'letters'],
	];

	private const LANG_MARKERS = [
		'it' => ['ho', 'di', 'nel', 'quanto', 'quanti', 'quante', 'ultima', 'ultimo', 'quando', 'mio', 'mia', 'miei', 'speso', 'pagato', 'anno', 'mese', 'rispetto', 'spese', 'fattura', 'scade', 'il', 'la', 'le', 'per', 'dal', 'da', 'negli', 'ultimi', 'quest', 'questo', 'scorso', 'mostra', 'contratto', 'della', 'del', 'e'],
		'de' => ['ich', 'wie', 'viel', 'viele', 'habe', 'fur', 'letztes', 'letzten', 'jahr', 'wann', 'mein', 'meine', 'meinen', 'rechnung', 'seit', 'im', 'letzte', 'bezahlt', 'ausgegeben', 'endet', 'der', 'die', 'das', 'dieses', 'diesen', 'zeig', 'zeige', 'vertrag', 'von', 'und', 'mit', 'ist'],
		'en' => ['how', 'much', 'many', 'did', 'i', 'my', 'when', 'does', 'last', 'year', 'spend', 'spent', 'the', 'what', 'invoice', 'on', 'for', 'is', 'show', 'me', 'this', 'since', 'contract', 'end', 'from', 'of', 'paid', 'in'],
	];

	private const INTENT_WORDS = [
		'compare' => ['rispetto a', 'rispetto al', 'rispetto all', 'rispetto agli', 'confronto', 'confronta', 'paragonato', 'vs', 'versus', 'im vergleich', 'verglichen', 'vergleich', 'vergleiche', 'gegenuber', 'compared', 'compare', 'comparison', 'than last'],
		'next_deadline' => ['quando scade', 'quando termina', 'quando finisce', 'prossima scadenza', 'scadenza', 'scadenze', 'scade', 'disdetta', 'disdire', 'wann endet', 'wann lauft', 'wann ist', 'endet', 'lauft ab', 'kundigen', 'kundigung', 'kundigungsfrist', 'nachste frist', 'frist', 'fristen', 'fallig',
			'when does', 'when do', 'when is', 'expire', 'expires', 'deadline', 'deadlines', 'cancel', 'due date', 'is due', 'next payment', 'ends'],
		'count' => ['quante', 'quanti', 'numero di', 'wie viele', 'wieviele', 'anzahl', 'how many', 'number of', 'count'],
		'sum' => ['quanto', 'speso', 'spendo', 'pagato', 'costato', 'costa', 'totale', 'somma', 'wie viel', 'wieviel', 'ausgegeben', 'bezahlt', 'gezahlt', 'kosten', 'kostet', 'summe', 'gesamt', 'how much', 'spent', 'spend', 'paid', 'pay', 'cost', 'total'],
		'list' => ['mostra', 'mostrami', 'elenca', 'elenco', 'tutte', 'tutti', 'quali', 'trova', 'cerca', 'zeig', 'zeige', 'liste', 'alle', 'welche', 'finde', 'suche', 'show', 'list', 'find', 'which', 'all'],
	];

	public const MONTH_NAMES = [
		'it' => [1 => 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
		'de' => [1 => 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
		'en' => [1 => 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
	];

	private static function norm(string $q): string {
		$q = Text::fold(Text::clean($q));
		$q = str_replace(["'", '`', '´'], ' ', $q);
		$q = (string)preg_replace('/[?!.,;:()"]+/u', ' ', $q);
		return ' ' . trim((string)preg_replace('/\s+/u', ' ', $q)) . ' ';
	}

	private static function hasPhrase(string $q, string $p): bool {
		return str_contains($q, ' ' . $p . ' ');
	}

	public static function language(string $q, string $default = 'en'): array {
		$words = array_filter(explode(' ', trim(self::norm($q))));
		$score = ['it' => 0, 'de' => 0, 'en' => 0];
		foreach ($words as $w) {
			foreach (self::LANG_MARKERS as $l => $list) {
				if (in_array($w, $list, true)) {
					$score[$l]++;
				}
			}
		}
		arsort($score);
		$best = (string)array_key_first($score);
		$vals = array_values($score);
		if ($vals[0] === 0 || ($vals[0] === $vals[1] && $score[$default] === $vals[0])) {
			return [$default, $vals[0]];
		}
		return [$best, $vals[0]];
	}

	private static function monthIndex(): array {
		$idx = [];
		foreach (Dates::MONTHS as $name => $n) {
			if (mb_strlen($name) >= 4 || in_array($name, ['mai', 'may'], true)) {
				$idx[Text::fold($name)] = $n;
			}
		}
		return $idx;
	}

	private static function endOfMonth(int $y, int $m): string {
		return (new \DateTimeImmutable(sprintf('%04d-%02d-01', $y, $m)))->format('Y-m-t');
	}

	private static function quarter(string $today, int $shift): array {
		$y = (int)substr($today, 0, 4);
		$q = intdiv((int)substr($today, 5, 2) - 1, 3) + $shift;
		while ($q < 0) {
			$q += 4;
			$y--;
		}
		$m = $q * 3 + 1;
		return [sprintf('%04d-%02d-01', $y, $m), self::endOfMonth($y, $m + 2), $y, $q + 1];
	}

	/**
	 * every period mentioned in the question, in reading order
	 * @return list<array{from:string,to:string,kind:string,arg?:mixed,pos:int}>
	 */
	public static function periods(string $question, string $today): array {
		$q = self::norm($question);
		$y = (int)substr($today, 0, 4);
		$m = (int)substr($today, 5, 2);
		$out = [];
		$taken = [];
		$add = function (int $pos, int $len, array $p) use (&$out, &$taken) {
			foreach ($taken as [$a, $b]) {
				if ($pos < $b && $pos + $len > $a) {
					return;
				}
			}
			$taken[] = [$pos, $pos + $len];
			$out[] = $p + ['pos' => $pos];
		};
		$months = self::monthIndex();
		$mre = implode('|', array_map(fn ($k) => preg_quote($k, '/'), array_keys($months)));
		// last N units
		if (preg_match_all('/ (?:negli |nei |in den |in the |over the |the )?(?:ultimi|ultime|letzten|vergangenen|last|past) (\d{1,3}) (mesi|mese|monaten|monate|monat|months?|giorni|tagen|tage|days?|settimane|wochen|weeks?|anni|jahren|jahre|years?) /u', $q, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
			foreach ($mm as $x) {
				$n = (int)$x[1][0];
				$u = $x[2][0];
				$from = match (true) {
					preg_match('/^(mes|monat|month)/', $u) === 1 => Dates::addMonths($today, -$n),
					preg_match('/^(settiman|woche|week)/', $u) === 1 => Dates::addDays($today, -7 * $n),
					preg_match('/^(ann|jahr|year)/', $u) === 1 => Dates::addMonths($today, -12 * $n),
					default => Dates::addDays($today, -$n),
				};
				$unit = preg_match('/^(mes|monat|month)/', $u) === 1 ? 'm' : (preg_match('/^(settiman|woche|week)/', $u) === 1 ? 'w' : (preg_match('/^(ann|jahr|year)/', $u) === 1 ? 'y' : 'd'));
				$add($x[0][1], strlen($x[0][0]), ['from' => Dates::addDays($from, 1), 'to' => $today, 'kind' => 'last_n', 'arg' => [$n, $unit]]);
			}
		}
		// since <month> / since <year>
		if (preg_match_all('/ (?:da|dal mese di|dall inizio di|seit|ab|since|from) (' . $mre . '|(?:19|20)\d{2}) /u', $q, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
			foreach ($mm as $x) {
				$w = $x[1][0];
				if (ctype_digit($w)) {
					$add($x[0][1], strlen($x[0][0]), ['from' => $w . '-01-01', 'to' => $today, 'kind' => 'since_year', 'arg' => (int)$w]);
				} else {
					$mon = $months[$w];
					$yy = $mon <= $m ? $y : $y - 1;
					$add($x[0][1], strlen($x[0][0]), ['from' => sprintf('%04d-%02d-01', $yy, $mon), 'to' => $today, 'kind' => 'since_month', 'arg' => $mon]);
				}
			}
		}
		// relative words
		$rel = [
			'this_month' => ['questo mese', 'mese corrente', 'diesen monat', 'dieser monat', 'diesem monat', 'this month', 'current month'],
			'last_month' => ['mese scorso', 'scorso mese', 'ultimo mese', 'mese passato', 'letzten monat', 'letzter monat', 'vormonat', 'vergangenen monat', 'last month', 'previous month'],
			'this_year' => ['quest anno', 'questo anno', 'anno corrente', 'dieses jahr', 'diesem jahr', 'dieses jahres', 'heuer', 'this year', 'current year', 'year to date'],
			'last_year' => ['anno scorso', 'scorso anno', 'anno passato', 'anno precedente', 'letztes jahr', 'letzten jahr', 'letzten jahres', 'vergangenes jahr', 'vergangenen jahr', 'vorjahr', 'last year', 'previous year'],
			'this_quarter' => ['questo trimestre', 'trimestre corrente', 'dieses quartal', 'diesem quartal', 'this quarter', 'current quarter'],
			'last_quarter' => ['ultimo trimestre', 'trimestre scorso', 'scorso trimestre', 'letztes quartal', 'letzten quartal', 'vorquartal', 'vergangenen quartal', 'last quarter', 'previous quarter'],
		];
		foreach ($rel as $kind => $phrases) {
			foreach ($phrases as $p) {
				$off = 0;
				while (($pos = strpos($q, ' ' . $p . ' ', $off)) !== false) {
					[$from, $to] = match ($kind) {
						'this_month' => [sprintf('%04d-%02d-01', $y, $m), self::endOfMonth($y, $m)],
						'last_month' => (function () use ($today) {
							$d = Dates::addMonths(substr($today, 0, 8) . '01', -1);
							return [$d, self::endOfMonth((int)substr($d, 0, 4), (int)substr($d, 5, 2))];
						})(),
						'this_year' => [$y . '-01-01', $y . '-12-31'],
						'last_year' => [($y - 1) . '-01-01', ($y - 1) . '-12-31'],
						'this_quarter' => array_slice(self::quarter($today, 0), 0, 2),
						'last_quarter' => array_slice(self::quarter($today, -1), 0, 2),
					};
					$add($pos, strlen($p) + 2, ['from' => $from, 'to' => $to, 'kind' => $kind]);
					$off = $pos + 1;
				}
			}
		}
		// month (+ year)
		if (preg_match_all('/ (' . $mre . ')(?: (19\d{2}|20\d{2}))? /u', $q, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
			foreach ($mm as $x) {
				$mon = $months[$x[1][0]];
				$yy = isset($x[2]) && $x[2][0] !== '' ? (int)$x[2][0] : ($mon <= $m ? $y : $y - 1);
				$add($x[0][1], strlen($x[0][0]), ['from' => sprintf('%04d-%02d-01', $yy, $mon), 'to' => self::endOfMonth($yy, $mon), 'kind' => 'month', 'arg' => [$yy, $mon]]);
			}
		}
		// plain years
		if (preg_match_all('/ ((?:19|20)\d{2}) /u', $q, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
			foreach ($mm as $x) {
				$add($x[1][1], 4, ['from' => $x[1][0] . '-01-01', 'to' => $x[1][0] . '-12-31', 'kind' => 'year', 'arg' => (int)$x[1][0]]);
			}
		}
		usort($out, fn ($a, $b) => $a['pos'] <=> $b['pos']);
		return $out;
	}

	/** the period before, of the same kind and length */
	public static function previous(array $p): array {
		switch ($p['kind']) {
			case 'year':
			case 'this_year':
			case 'last_year':
				$yy = (int)substr($p['from'], 0, 4) - 1;
				return ['from' => $yy . '-01-01', 'to' => $yy . '-12-31', 'kind' => 'year', 'arg' => $yy];
			case 'month':
			case 'this_month':
			case 'last_month':
				$d = Dates::addMonths($p['from'], -1);
				return ['from' => $d, 'to' => self::endOfMonth((int)substr($d, 0, 4), (int)substr($d, 5, 2)), 'kind' => 'month', 'arg' => [(int)substr($d, 0, 4), (int)substr($d, 5, 2)]];
			case 'this_quarter':
			case 'last_quarter':
				$d = Dates::addMonths($p['from'], -3);
				return ['from' => $d, 'to' => self::endOfMonth((int)substr($d, 0, 4), (int)substr($d, 5, 2) + 2), 'kind' => 'range'];
			default:
				$len = Dates::diffDays($p['from'], $p['to']) + 1;
				return ['from' => Dates::addDays($p['from'], -$len), 'to' => Dates::addDays($p['from'], -1), 'kind' => 'range'];
		}
	}

	private static function lev(string $a, string $b): int {
		return levenshtein($a, $b);
	}

	/**
	 * the correspondent the question is about (fuzzy: "enel" -> "Enel Energia S.p.A.", "vodafon" -> "Vodafone GmbH")
	 * @return array{name:string,score:float}|null
	 */
	public static function matchCorrespondent(string $question, array $names): ?array {
		$q = self::norm($question);
		$qTokens = array_values(array_filter(explode(' ', trim($q)), fn ($t) => strlen($t) >= 2));
		$best = null;
		foreach (array_unique($names) as $name) {
			$key = Text::nameKey((string)$name);
			if ($key === '') {
				continue;
			}
			$tokens = explode(' ', $key);
			if (strlen($key) >= 3 && str_contains($q, ' ' . $key . ' ')) {
				$score = 1.0 + strlen($key) / 100; // the longest full name wins
			} else {
				$total = array_sum(array_map('strlen', $tokens));
				$hit = 0.0;
				$first = false;
				foreach ($tokens as $i => $t) {
					if (strlen($t) < 3) {
						continue;
					}
					foreach ($qTokens as $qt) {
						if ($qt === $t || (strlen($t) >= 5 && strlen($qt) >= 4 && self::lev($qt, $t) === 1)) {
							$hit += strlen($t) * ($qt === $t ? 1.0 : 0.8);
							$first = $first || ($i === 0 && strlen($t) >= 4);
							break;
						}
					}
				}
				$score = $total > 0 ? $hit / $total : 0.0;
				if ($first) {
					$score = max($score, 0.7);
				}
			}
			if ($score >= 0.6 && ($best === null || $score > $best['score'])) {
				$best = ['name' => (string)$name, 'score' => round(min(1.0, $score), 3)];
			}
		}
		return $best;
	}

	/**
	 * @param array{correspondents?:list<string>,lang?:string} $opts
	 */
	public static function parse(string $question, string $today, array $opts = []): array {
		$q = self::norm($question);
		[$lang, $markers] = self::language($question, (string)($opts['lang'] ?? 'en'));
		$conf = 0.2 + ($markers >= 2 ? 0.05 : 0.0);
		// intent
		$found = [];
		foreach (self::INTENT_WORDS as $intent => $words) {
			foreach ($words as $w) {
				if (self::hasPhrase($q, $w)) {
					$found[$intent] = true;
					break;
				}
			}
		}
		$lastDoc = preg_match('/ (?:l )?(?:ultim[ao]|ultime|letzte|letzten|last|latest|most recent|neueste|newest|piu recente) (?!(?:\d|mes|anno|anni|settiman|trimestr|giorn|monat|jahr|quartal|woche|tag|year|month|quarter|week|day|\d))/u', $q) === 1;
		$intent = match (true) {
			isset($found['compare']) => 'compare',
			isset($found['next_deadline']) && !isset($found['sum']) => 'next_deadline',
			$lastDoc && !isset($found['sum']) && !isset($found['count']) => 'last_document',
			isset($found['count']) => 'count',
			isset($found['sum']) => 'sum',
			isset($found['list']) => 'list',
			default => null,
		};
		if ($intent !== null) {
			$conf += 0.35;
		}
		$measure = isset($found['count']) ? 'count' : 'sum';
		// topic / type
		$filters = [];
		$topicHit = null;
		$bestLen = 0;
		foreach (self::TOPICS as $key => $t) {
			foreach ($t['words'] as $w) {
				if (strlen($w) > $bestLen && self::hasPhrase($q, $w)) {
					$topicHit = $key;
					$bestLen = strlen($w);
				}
			}
		}
		$type = null;
		$typeLen = 0;
		foreach (self::TYPE_WORDS as $t => $words) {
			foreach ($words as $w) {
				if (strlen($w) > $typeLen && self::hasPhrase($q, $w)) {
					$type = $t;
					$typeLen = strlen($w);
				}
			}
		}
		if ($topicHit !== null && isset(self::TOPICS[$topicHit]['type']) && ($type === null || $type === 'invoice')) {
			$type = self::TOPICS[$topicHit]['type'];
		} elseif ($topicHit !== null && !isset(self::TOPICS[$topicHit]['type'])) {
			$filters['category'] = $topicHit;
		}
		if ($type !== null) {
			$filters['type'] = $type;
		}
		$names = $opts['correspondents'] ?? [];
		$corr = $names !== [] ? self::matchCorrespondent($question, $names) : null;
		if ($corr !== null) {
			$filters['correspondent'] = $corr['name'];
			unset($filters['category']); // the company is more specific than "electricity"
		}
		if ($filters !== []) {
			$conf += 0.25;
		}
		// period(s)
		$ps = self::periods($question, $today);
		$period = $ps[0] ?? null;
		$compare = null;
		if ($intent === 'compare') {
			$period ??= ['from' => substr($today, 0, 4) . '-01-01', 'to' => substr($today, 0, 4) . '-12-31', 'kind' => 'this_year'];
			$compare = $ps[1] ?? self::previous($period);
		}
		if ($ps !== []) {
			$conf += 0.15;
		}
		$deadlineKind = null;
		if ($intent === 'next_deadline') {
			$deadlineKind = match (true) {
				preg_match('/ (disdetta|disdire|recesso|kundig\w*|cancel\w*|notice) /u', $q) === 1 => 'cancellation',
				preg_match('/ (scade|scadenza contratto|termina|finisce|endet|ende|lauft ab|end|ends|expire|expires) /u', $q) === 1 => 'end',
				preg_match('/ (pagare|pagamento|zahlen|zahlung|fallig|pay|payment|due date|is due) /u', $q) === 1 => 'payment',
				default => null,
			};
			if ($deadlineKind !== 'payment' && !isset($filters['type']) && ($filters['category'] ?? null) !== null) {
				$filters['type'] = 'contract';
			}
		}
		$groupBy = match (true) {
			preg_match('/ (per mese|al mese|mensile|pro monat|nach monat|monatlich|by month|per month|monthly) /u', $q) === 1 => 'month',
			preg_match('/ (per anno|ogni anno|pro jahr|nach jahr|by year|per year|yearly) /u', $q) === 1 => 'year',
			preg_match('/ (per fornitore|per mittente|nach anbieter|nach absender|by sender|by company|by provider|by correspondent) /u', $q) === 1 => 'correspondent',
			default => null,
		};
		$intent ??= $filters !== [] || $ps !== [] ? 'list' : null;
		$conf = round(min(1.0, $conf), 2);
		$filters['period'] = $period === null ? null : ['from' => $period['from'], 'to' => $period['to'], 'kind' => $period['kind'], 'arg' => $period['arg'] ?? null];
		$query = [
			'intent' => $intent, 'measure' => $intent === 'compare' ? $measure : null, 'filters' => $filters,
			'compare' => $compare === null ? null : ['from' => $compare['from'], 'to' => $compare['to'], 'kind' => $compare['kind'], 'arg' => $compare['arg'] ?? null],
			'groupBy' => $groupBy, 'deadlineKind' => $deadlineKind, 'lang' => $lang, 'confidence' => $conf,
			'understood' => $intent !== null && $conf >= (float)($opts['threshold'] ?? self::THRESHOLD),
		];
		if (!$query['understood']) {
			$query['suggestion'] = self::suggestion($lang);
		}
		return $query;
	}

	public static function suggestion(string $lang): string {
		return [
			'it' => 'Non ho capito bene. Prova ad esempio: "Quanto ho speso di luce nel 2025?" oppure "Ultima fattura di Enel".',
			'de' => 'Das habe ich nicht verstanden. Versuch es z. B. mit "Wie viel habe ich letztes Jahr für Versicherungen bezahlt?" oder "Letzte Rechnung von Vodafone".',
			'en' => 'I did not get that. Try for example "How much did I spend on electricity in 2025?" or "Last invoice from Vodafone".',
		][$lang] ?? 'I did not get that.';
	}

	/** does a record belong to a topic category */
	public static function inCategory(array $doc, string $cat): bool {
		if (($doc['category'] ?? null) === $cat) {
			return true;
		}
		$t = self::TOPICS[$cat] ?? null;
		if ($t === null) {
			return false;
		}
		foreach ((array)($doc['tags'] ?? []) as $tag) {
			$f = Text::fold((string)$tag);
			if ($f === $cat || in_array($f, $t['words'], true)) {
				return true;
			}
		}
		$key = ' ' . Text::nameKey((string)($doc['correspondent'] ?? '')) . ' ';
		foreach ($t['names'] ?? [] as $n) {
			if (str_contains($key, ' ' . $n . ' ')) {
				return true;
			}
		}
		$hay = ' ' . trim((string)preg_replace('/[^a-z0-9]+/u', ' ', Text::fold(($doc['title'] ?? '') . ' ' . mb_substr((string)($doc['text'] ?? ''), 0, 3000)))) . ' ';
		foreach ($t['keywords'] ?? [] as $k) {
			if (str_contains($hay, ' ' . $k . (strlen($k) >= 6 ? '' : ' '))) { // long keywords also as word start ("mobilfunkvertrag")
				return true;
			}
		}
		return false;
	}

	/** records matching the filters (period optional so compare can reuse it) */
	public static function filter(array $docs, array $filters, ?array $period = null): array {
		$ck = isset($filters['correspondent']) ? Text::nameKey((string)$filters['correspondent']) : null;
		return array_values(array_filter($docs, function ($d) use ($filters, $period, $ck) {
			if ($ck !== null && Text::nameKey((string)($d['correspondent'] ?? '')) !== $ck) {
				return false;
			}
			if (isset($filters['type']) && ($d['type'] ?? null) !== $filters['type']) {
				return false;
			}
			if (isset($filters['category']) && !self::inCategory($d, (string)$filters['category'])) {
				return false;
			}
			if ($period !== null) {
				$date = (string)($d['date'] ?? '');
				if ($date === '' || $date < $period['from'] || $date > $period['to']) {
					return false;
				}
			}
			return true;
		}));
	}

	public static function money(int $cents, string $currency, string $lang): string {
		$sym = ['EUR' => '€', 'USD' => '$', 'GBP' => '£'][$currency] ?? null;
		$n = Amounts::format($cents, $lang);
		return $lang === 'en' && $sym !== null ? $sym . $n : $n . ' ' . ($sym ?? $currency);
	}

	public static function date(string $d, string $lang): string {
		if ($lang === 'en') {
			return self::MONTH_NAMES['en'][(int)substr($d, 5, 2)] . ' ' . (int)substr($d, 8, 2) . ', ' . substr($d, 0, 4);
		}
		return substr($d, 8, 2) . '.' . substr($d, 5, 2) . '.' . substr($d, 0, 4);
	}

	public static function periodLabel(?array $p, string $lang): string {
		if ($p === null) {
			return ['it' => 'in totale', 'de' => 'insgesamt', 'en' => 'in total'][$lang];
		}
		$mn = self::MONTH_NAMES[$lang];
		$arg = $p['arg'] ?? null;
		$fixed = [
			'this_year' => ['it' => 'quest\'anno', 'de' => 'dieses Jahr', 'en' => 'this year'], 'last_year' => ['it' => 'l\'anno scorso', 'de' => 'letztes Jahr', 'en' => 'last year'],
			'this_month' => ['it' => 'questo mese', 'de' => 'diesen Monat', 'en' => 'this month'], 'last_month' => ['it' => 'il mese scorso', 'de' => 'letzten Monat', 'en' => 'last month'],
			'this_quarter' => ['it' => 'questo trimestre', 'de' => 'dieses Quartal', 'en' => 'this quarter'], 'last_quarter' => ['it' => 'lo scorso trimestre', 'de' => 'letztes Quartal', 'en' => 'last quarter'],
		];
		if (isset($fixed[$p['kind']])) {
			return $fixed[$p['kind']][$lang];
		}
		switch ($p['kind']) {
			case 'year':
				return ['it' => 'nel ' . $arg, 'de' => 'im Jahr ' . $arg, 'en' => 'in ' . $arg][$lang];
			case 'month':
				return ['it' => 'a ' . $mn[$arg[1]] . ' ' . $arg[0], 'de' => 'im ' . $mn[$arg[1]] . ' ' . $arg[0], 'en' => 'in ' . $mn[$arg[1]] . ' ' . $arg[0]][$lang];
			case 'since_month':
				return ['it' => 'da ' . $mn[$arg], 'de' => 'seit ' . $mn[$arg], 'en' => 'since ' . $mn[$arg]][$lang];
			case 'since_year':
				return ['it' => 'dal ' . $arg, 'de' => 'seit ' . $arg, 'en' => 'since ' . $arg][$lang];
			case 'last_n':
				[$n, $u] = $arg;
				$units = ['it' => ['m' => ['mese', 'mesi'], 'w' => ['settimana', 'settimane'], 'y' => ['anno', 'anni'], 'd' => ['giorno', 'giorni']],
					'de' => ['m' => ['Monat', 'Monaten'], 'w' => ['Woche', 'Wochen'], 'y' => ['Jahr', 'Jahren'], 'd' => ['Tag', 'Tagen']],
					'en' => ['m' => ['month', 'months'], 'w' => ['week', 'weeks'], 'y' => ['year', 'years'], 'd' => ['day', 'days']]][$lang][$u][$n === 1 ? 0 : 1];
				return ['it' => 'negli ultimi ' . $n . ' ' . $units, 'de' => 'in den letzten ' . $n . ' ' . $units, 'en' => 'in the last ' . $n . ' ' . $units][$lang];
			default:
				return ['it' => 'dal ' . self::date($p['from'], 'it') . ' al ' . self::date($p['to'], 'it'), 'de' => 'vom ' . self::date($p['from'], 'de') . ' bis ' . self::date($p['to'], 'de'),
					'en' => 'from ' . self::date($p['from'], 'en') . ' to ' . self::date($p['to'], 'en')][$lang];
		}
	}

	private static function subject(array $q, string $lang): string {
		$f = $q['filters'];
		if (!empty($f['correspondent'])) {
			return (string)$f['correspondent'];
		}
		if (!empty($f['category'])) {
			return self::TOPICS[$f['category']]['label'][$lang];
		}
		if (!empty($f['type'])) {
			foreach (self::TOPICS as $t) {
				if (($t['type'] ?? null) === $f['type']) {
					return $t['label'][$lang];
				}
			}
			return DocTypes::label((string)$f['type'], $lang, true);
		}
		return '';
	}

	/** income and statements are not spending */
	private static function spending(array $docs, array $filters, string $cur): array {
		return array_values(array_filter($docs, fn ($d) => ($d['amount'] ?? null) !== null && (int)$d['amount'] > 0 && ($d['currency'] ?? $cur) === $cur
			&& (isset($filters['type']) || !in_array($d['type'] ?? 'other', ['bank', 'payslip'], true))));
	}

	/** bars per month (<= 24 months) or per year */
	private static function series(array $docs, ?array $period, string $by, string $lang, bool $count = false): array {
		if ($docs === [] && $period === null) {
			return ['labels' => [], 'values' => []];
		}
		$dates = array_column($docs, 'date');
		$from = $period['from'] ?? (min($dates ?: ['2000-01-01']));
		$to = $period['to'] ?? (max($dates ?: ['2000-01-01']));
		if ($by === 'month' && (int)substr($to, 0, 4) * 12 + (int)substr($to, 5, 2) - (int)substr($from, 0, 4) * 12 - (int)substr($from, 5, 2) > 23) {
			$by = 'year';
		}
		$keys = [];
		if ($by === 'month') {
			for ($d = substr($from, 0, 7) . '-01'; substr($d, 0, 7) <= substr($to, 0, 7); $d = Dates::addMonths($d, 1)) {
				$keys[substr($d, 0, 7)] = 0;
			}
		} else {
			for ($yy = (int)substr($from, 0, 4); $yy <= (int)substr($to, 0, 4); $yy++) {
				$keys[(string)$yy] = 0;
			}
		}
		foreach ($docs as $d) {
			$k = $by === 'month' ? substr((string)$d['date'], 0, 7) : substr((string)$d['date'], 0, 4);
			if (isset($keys[$k])) {
				$keys[$k] += $count ? 1 : (int)$d['amount'];
			}
		}
		$labels = array_map(function ($k) use ($by, $lang) {
			$k = (string)$k;
			return $by === 'month' ? mb_substr(self::MONTH_NAMES[$lang][(int)substr($k, 5, 2)], 0, 3) . ' ' . substr($k, 2, 2) : $k;
		}, array_keys($keys));
		return ['labels' => $labels, 'keys' => array_map('strval', array_keys($keys)), 'values' => array_values($keys)];
	}

	private static function byCorrespondent(array $docs, bool $count): array {
		$g = [];
		foreach ($docs as $d) {
			$n = (string)($d['correspondent'] ?? '?');
			$g[$n] = ($g[$n] ?? 0) + ($count ? 1 : (int)$d['amount']);
		}
		arsort($g);
		$g = array_slice($g, 0, 8, true);
		return ['labels' => array_map('strval', array_keys($g)), 'values' => array_values($g)];
	}

	private static function brief(array $d): array {
		return ['id' => $d['id'] ?? null, 'date' => $d['date'] ?? null, 'correspondent' => $d['correspondent'] ?? null, 'type' => $d['type'] ?? null,
			'amount' => isset($d['amount']) ? (int)$d['amount'] : null, 'currency' => $d['currency'] ?? null];
	}

	/** upcoming deadlines of the records: due dates plus contract end / cancellation from the contract text */
	public static function deadlines(array $docs, string $today): array {
		$out = [];
		foreach ($docs as $d) {
			if (!empty($d['due']) && $d['due'] >= $today && ($d['paid'] ?? false) !== true) {
				$out[] = ['date' => (string)$d['due'], 'kind' => (string)($d['dueKind'] ?? 'payment'), 'doc' => $d];
			}
			if (($d['type'] ?? '') === 'contract' || ($d['type'] ?? '') === 'insurance' || isset($d['contractEnd'])) {
				$terms = Recurrence::contractTerms((string)($d['text'] ?? ''));
				$terms['end'] = $d['contractEnd'] ?? $terms['end'];
				$terms['start'] = $d['contractStart'] ?? $terms['start'];
				$c = Recurrence::contractDeadline($terms, $today);
				if ($c['end'] !== null && $c['end'] >= $today) {
					$out[] = ['date' => $c['end'], 'kind' => 'end', 'doc' => $d, 'cancelBy' => $c['cancelBy'], 'autoRenew' => $c['autoRenew']];
				}
				if ($c['cancelBy'] !== null && $c['cancelBy'] >= $today) {
					$out[] = ['date' => $c['cancelBy'], 'kind' => 'cancellation', 'doc' => $d, 'end' => $c['end']];
				}
			}
		}
		usort($out, fn ($a, $b) => strcmp($a['date'], $b['date']));
		$seen = [];
		return array_values(array_filter($out, function ($x) use (&$seen) {
			$k = $x['date'] . $x['kind'] . Text::nameKey((string)($x['doc']['correspondent'] ?? ''));
			if (isset($seen[$k])) {
				return false;
			}
			return $seen[$k] = true;
		}));
	}

	/**
	 * Run a question (or a parsed query) over the records.
	 * @param string|array $question
	 * @return array{ok:bool,text:string,value:mixed,unit:?string,currency:string,query:array,items:list<array>,chart:?array}
	 */
	public static function answer(string|array $question, array $docs, string $today, array $opts = []): array {
		$opts['correspondents'] ??= array_values(array_unique(array_filter(array_map(fn ($d) => (string)($d['correspondent'] ?? ''), $docs))));
		$q = is_string($question) ? self::parse($question, $today, $opts) : $question;
		$lang = $q['lang'] ?? 'en';
		$cur = Stats::mainCurrency($docs);
		$base = ['ok' => false, 'text' => '', 'value' => null, 'unit' => null, 'currency' => $cur, 'query' => $q, 'items' => [], 'chart' => null];
		if (!($q['understood'] ?? false)) {
			return ['text' => $q['suggestion'] ?? self::suggestion($lang)] + $base;
		}
		$f = $q['filters'];
		$period = $f['period'] ?? null;
		$subject = self::subject($q, $lang);
		$pl = self::periodLabel($period, $lang);
		$T = fn (array $s) => $s[$lang] ?? $s['en'];
		switch ($q['intent']) {
			case 'sum':
				$rows = self::spending(self::filter($docs, $f, $period), $f, $cur);
				$sum = array_sum(array_map(fn ($d) => (int)$d['amount'], $rows));
				$m = self::money($sum, $cur, $lang);
				$n = count($rows);
				$nd = $n === 1 ? $T(['it' => '1 documento', 'de' => '1 Beleg', 'en' => '1 document']) : $T(['it' => "$n documenti", 'de' => "$n Belege", 'en' => "$n documents"]);
				$text = $subject === ''
					? $T(['it' => "Hai speso $m $pl ($nd).", 'de' => "Du hast $pl $m ausgegeben ($nd).", 'en' => "You spent $m $pl ($nd)."])
					: $T(['it' => "Hai speso $m per $subject $pl ($nd).", 'de' => "Du hast $pl $m für $subject ausgegeben ($nd).", 'en' => "You spent $m on $subject $pl ($nd)."]);
				$chart = ($q['groupBy'] ?? null) === 'correspondent' ? ['kind' => 'bar'] + self::byCorrespondent($rows, false) : ['kind' => 'bar'] + self::series($rows, $period, $q['groupBy'] ?? 'month', $lang);
				return ['ok' => true, 'text' => $text, 'value' => $sum, 'unit' => 'money', 'items' => array_map([self::class, 'brief'], array_slice($rows, -20)), 'chart' => $chart + ['unit' => 'money', 'currency' => $cur]] + $base;
			case 'count':
			case 'list':
				$rows = self::filter($docs, $f, $period);
				usort($rows, fn ($a, $b) => strcmp((string)($b['date'] ?? ''), (string)($a['date'] ?? '')));
				$n = count($rows);
				$what = $subject !== '' ? $subject : $T(['it' => 'documenti', 'de' => 'Dokumente', 'en' => 'documents']);
				$nd = $n === 1 ? $T(['it' => '1 documento', 'de' => '1 Dokument', 'en' => '1 document']) : $T(['it' => "$n documenti", 'de' => "$n Dokumente", 'en' => "$n documents"]);
				$text = $q['intent'] === 'count'
					? $T(['it' => "Ho trovato $nd ($what) $pl.", 'de' => "$nd ($what) $pl gefunden.", 'en' => "Found $nd ($what) $pl."])
					: ($n === 0 ? $T(['it' => "Nessun documento ($what) $pl.", 'de' => "Keine Dokumente ($what) $pl.", 'en' => "No documents ($what) $pl."])
						: $T(['it' => "Ecco $n documenti ($what) $pl.", 'de' => "Hier sind $n Dokumente ($what) $pl.", 'en' => "Here are $n documents ($what) $pl."]));
				$chart = ($q['groupBy'] ?? null) === 'correspondent' || (!isset($f['correspondent']) && ($q['groupBy'] ?? null) === null)
					? ['kind' => 'bar'] + self::byCorrespondent($rows, true) : ['kind' => 'bar'] + self::series($rows, $period, $q['groupBy'] ?? 'month', $lang, true);
				return ['ok' => true, 'text' => $text, 'value' => $n, 'unit' => 'count', 'items' => array_map([self::class, 'brief'], array_slice($rows, 0, 50)), 'chart' => $chart + ['unit' => 'count']] + $base;
			case 'last_document':
				$rows = self::filter($docs, $f, $period);
				usort($rows, fn ($a, $b) => strcmp((string)($b['date'] ?? ''), (string)($a['date'] ?? '')));
				if ($rows === []) {
					return ['ok' => true, 'text' => $T(['it' => 'Non ho trovato nessun documento.', 'de' => 'Kein passendes Dokument gefunden.', 'en' => 'No matching document found.'])] + $base;
				}
				$d = $rows[0];
				$kind = DocTypes::label((string)($d['type'] ?? 'other'), $lang);
				$who = (string)($d['correspondent'] ?? '?');
				$date = self::date((string)$d['date'], $lang);
				$amt = isset($d['amount']) ? self::money((int)$d['amount'], (string)($d['currency'] ?? $cur), $lang) : null;
				$kindLower = mb_strtolower($kind);
				$text = $T([
					'it' => "L'ultima " . ($kindLower === 'documento' ? 'documento' : $kindLower) . " di $who è del $date" . ($amt !== null ? ": $amt." : '.'),
					'de' => "Die letzte $kind von $who ist vom $date" . ($amt !== null ? ": $amt." : '.'),
					'en' => "The last $kindLower from $who is dated $date" . ($amt !== null ? ": $amt." : '.'),
				]);
				if ($lang === 'it' && in_array($d['type'] ?? '', ['contract', 'letter', 'other', 'medical', 'tax', 'bank'], true)) {
					$text = "L'ultimo documento ($kindLower) di $who è del $date" . ($amt !== null ? ": $amt." : '.');
				}
				if ($lang === 'de' && in_array($d['type'] ?? '', ['receipt', 'contract', 'letter', 'other', 'bank', 'medical'], true)) {
					$text = "Das letzte Dokument ($kind) von $who ist vom $date" . ($amt !== null ? ": $amt." : '.');
				}
				$hist = array_reverse(array_values(array_filter(array_slice($rows, 0, 12), fn ($x) => isset($x['amount']))));
				return ['ok' => true, 'text' => $text, 'value' => self::brief($d), 'unit' => 'document', 'items' => [self::brief($d)],
					'chart' => count($hist) >= 2 ? ['kind' => 'line', 'labels' => array_map(fn ($x) => self::date((string)$x['date'], $lang), $hist), 'values' => array_map(fn ($x) => (int)$x['amount'], $hist), 'unit' => 'money', 'currency' => $cur] : null] + $base;
			case 'next_deadline':
				$rows = self::filter($docs, $f, $period);
				$all = self::deadlines($rows, $today);
				$want = $q['deadlineKind'] ?? null;
				$pick = $want !== null ? array_values(array_filter($all, fn ($x) => $x['kind'] === $want)) : $all;
				if ($pick === [] && $want === 'cancellation') {
					$pick = array_values(array_filter($all, fn ($x) => $x['kind'] === 'end'));
				}
				if ($pick === []) {
					$pick = $all;
				}
				if ($pick === []) {
					return ['ok' => true, 'text' => $T(['it' => 'Nessuna scadenza in vista.', 'de' => 'Keine anstehenden Fristen gefunden.', 'en' => 'No upcoming deadline found.'])] + $base;
				}
				$x = $pick[0];
				$who = (string)($x['doc']['correspondent'] ?? '?');
				$date = self::date($x['date'], $lang);
				$days = Dates::diffDays($today, $x['date']);
				$in = $T(['it' => "tra $days giorni", 'de' => "in $days Tagen", 'en' => "in $days days"]);
				$text = match ($x['kind']) {
					'end' => $T(['it' => "Il contratto con $who scade il $date ($in).", 'de' => "Der Vertrag mit $who endet am $date ($in).", 'en' => "Your contract with $who ends on $date ($in)."]),
					'cancellation' => $T(['it' => "Puoi disdire il contratto con $who entro il $date ($in).", 'de' => "Den Vertrag mit $who kannst du bis $date kündigen ($in).", 'en' => "You can cancel your contract with $who until $date ($in)."]),
					'warranty' => $T(['it' => "La garanzia ($who) scade il $date ($in).", 'de' => "Die Garantie ($who) endet am $date ($in).", 'en' => "The warranty ($who) ends on $date ($in)."]),
					default => $T(['it' => "Prossima scadenza: $who il $date ($in).", 'de' => "Nächste Frist: $who am $date ($in).", 'en' => "Next deadline: $who on $date ($in)."]),
				};
				if ($x['kind'] === 'end' && !empty($x['cancelBy']) && $x['cancelBy'] >= $today) {
					$cb = self::date((string)$x['cancelBy'], $lang);
					$text .= ' ' . $T(['it' => "Disdetta entro il $cb.", 'de' => "Kündigen bis $cb.", 'en' => "Cancel by $cb."]);
				}
				$items = array_map(fn ($y) => ['date' => $y['date'], 'kind' => $y['kind'], 'days' => Dates::diffDays($today, $y['date'])] + self::brief($y['doc']), array_slice($all, 0, 10));
				return ['ok' => true, 'text' => $text, 'value' => $x['date'], 'unit' => 'date', 'items' => $items,
					'chart' => ['kind' => 'timeline', 'labels' => array_map(fn ($y) => (string)($y['doc']['correspondent'] ?? '?'), array_slice($all, 0, 6)), 'values' => array_map(fn ($y) => Dates::diffDays($today, $y['date']), array_slice($all, 0, 6)), 'unit' => 'days']] + $base;
			case 'compare':
				$cmp = $q['compare'];
				$count = ($q['measure'] ?? 'sum') === 'count';
				$a = self::filter($docs, $f, $period);
				$b = self::filter($docs, $f, $cmp);
				if (!$count) {
					$a = self::spending($a, $f, $cur);
					$b = self::spending($b, $f, $cur);
				}
				$va = $count ? count($a) : array_sum(array_map(fn ($d) => (int)$d['amount'], $a));
				$vb = $count ? count($b) : array_sum(array_map(fn ($d) => (int)$d['amount'], $b));
				$pct = $vb > 0 ? round(100 * ($va - $vb) / $vb, 1) : null;
				$fa = $count ? (string)$va : self::money($va, $cur, $lang);
				$fb = $count ? (string)$vb : self::money($vb, $cur, $lang);
				$la = self::periodLabel($period, $lang);
				$lb = self::periodLabel($cmp, $lang);
				$delta = $pct === null ? '' : ' (' . ($pct > 0 ? '+' : '') . ($lang === 'en' ? (string)$pct : str_replace('.', ',', (string)$pct)) . ' %)';
				$head = $subject !== '' ? Text::sentenceCase($subject) . ': ' : '';
				$text = $head . $T(['it' => "$fa $la contro $fb $lb$delta.", 'de' => "$fa $la gegenüber $fb $lb$delta.", 'en' => "$fa $la vs $fb $lb$delta."]);
				return ['ok' => true, 'text' => $text, 'value' => ['current' => $va, 'previous' => $vb, 'changePct' => $pct], 'unit' => $count ? 'count' : 'money',
					'items' => array_map([self::class, 'brief'], array_slice(array_merge($b, $a), -20)),
					'chart' => ['kind' => 'compare', 'labels' => [$lb, $la], 'values' => [$vb, $va], 'unit' => $count ? 'count' : 'money', 'currency' => $cur]] + $base;
		}
		return ['text' => self::suggestion($lang)] + $base;
	}
}
