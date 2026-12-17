<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Emergency binder ("Notfallmappe", "cartella d'emergenza"): everything the people around you would need if you could not act,
 * worked out from the archive and printed on a few pages. Nothing is invented: every line names the documents it comes from, a missing
 * essential is shown as missing, and no passwords are ever stored. Pure functions; the Nextcloud side is Service\Binders.
 */
final class Binder {
	public const CORE = ['health', 'liability', 'home', 'bank', 'energy', 'tax', 'legal'];
	public const OPTIONAL = ['household', 'life', 'disability', 'pension', 'car', 'telecom', 'employer'];
	/** free text fields the user fills in once (never a password) */
	public const NOTES = ['owner' => 80, 'trusted' => 120, 'trustedPhone' => 60, 'doctor' => 160, 'lawyer' => 160, 'originals' => 300, 'vault' => 300, 'wishes' => 1500];

	/**
	 * words match at a word start (and at the word end too when they are short); 'types' = document types whose full text is searched,
	 * 'byType' = types that count on their own, 'not' = words that exclude a document, 'ages' = an old newest document is flagged "check"
	 */
	private const RULES = [
		'health' => ['types' => ['insurance', 'medical'], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['krankenversicherung', 'krankenkasse', 'techniker krankenkasse', 'aok', 'barmer', 'dak gesundheit', 'ikk', 'pflegeversicherung', 'assicurazione sanitaria', 'polizza sanitaria', 'tessera sanitaria', 'health insurance', 'health plan', 'medical insurance']],
		'liability' => ['types' => ['insurance'], 'byType' => [], 'ages' => true,
			'not' => ['kfz', 'auto', 'fahrzeug', 'rca', 'car', 'motor', 'vehicle', 'tierhalter', 'hundehaft', 'betriebshaftpflicht', 'berufshaftpflicht'],
			'words' => ['haftpflicht', 'privathaftpflicht', 'responsabilità civile', 'responsabilita civile', 'liability insurance', 'personal liability']],
		'home' => ['types' => ['contract'], 'byType' => [], 'ages' => false, 'not' => [],
			'words' => ['mietvertrag', 'nebenkostenabrechnung', 'grundbuch', 'kaufvertrag', 'baufinanzierung', 'immobiliardarlehen', 'wohngebäude', 'contratto di locazione', 'locazione', 'affitto', 'mutuo', 'rogito', 'atto notarile', 'lease agreement', 'rental agreement', 'tenancy', 'mortgage', 'property deed']],
		'bank' => ['types' => [], 'byType' => ['bank'], 'ages' => false, 'not' => [], 'words' => []],
		'energy' => ['types' => [], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['strom', 'gas', 'energie', 'stadtwerke', 'wasser', 'fernwärme', 'abwasser', 'luce', 'acqua', 'bolletta', 'enel', 'edison', 'electricity', 'utility', 'utilities', 'heating', 'eon', 'e.on', 'vattenfall', 'rwe']],
		'tax' => ['types' => ['tax'], 'byType' => ['tax'], 'ages' => false, 'not' => [],
			'words' => ['steuerbescheid', 'einkommensteuer', 'finanzamt', 'agenzia delle entrate', 'dichiarazione dei redditi', 'tax return', 'tax assessment']],
		'legal' => ['types' => ['letter', 'contract', 'other'], 'byType' => [], 'ages' => false, 'not' => [],
			'words' => ['vorsorgevollmacht', 'patientenverfügung', 'patientenverfuegung', 'betreuungsverfügung', 'generalvollmacht', 'testament', 'erbvertrag', 'procura', 'testamento', 'direttive anticipate', 'disposizioni anticipate di trattamento', 'living will', 'power of attorney', 'last will']],
		'household' => ['types' => ['insurance'], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['hausrat', 'hausratversicherung', 'polizza casa', 'contenuto', 'contents insurance', 'household insurance', 'home contents']],
		'life' => ['types' => ['insurance'], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['lebensversicherung', 'risikolebensversicherung', 'risikoleben', 'sterbegeld', 'assicurazione sulla vita', 'polizza vita', 'life insurance', 'term life']],
		'disability' => ['types' => ['insurance'], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['berufsunfähigkeit', 'berufsunfaehigkeit', 'erwerbsunfähigkeit', 'invalidità', 'invalidita', 'disability insurance', 'income protection']],
		'pension' => ['types' => ['insurance', 'letter'], 'byType' => [], 'ages' => false, 'not' => [],
			'words' => ['rentenversicherung', 'rentenbescheid', 'rentenauskunft', 'altersvorsorge', 'riester', 'rürup', 'pensione', 'previdenza', 'inps', 'pension', 'retirement']],
		'car' => ['types' => ['insurance'], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['kfz', 'fahrzeugschein', 'zulassungsbescheinigung', 'tüv', 'rca', 'polizza auto', 'car insurance', 'motor insurance', 'vehicle registration']],
		'telecom' => ['types' => [], 'byType' => [], 'ages' => true, 'not' => [],
			'words' => ['telekom', 'vodafone', 'o2', 'mobilfunk', 'internet', 'dsl', 'glasfaser', 'fibra', 'wind tre', 'iliad', 'fastweb', 'broadband', 'mobile phone', 'telefonica', '1&1']],
		'employer' => ['types' => ['contract'], 'byType' => ['payslip'], 'ages' => true, 'not' => [],
			'words' => ['arbeitsvertrag', 'contratto di lavoro', 'employment contract']],
	];

	private const INSURANCE_KEYS = ['health', 'liability', 'household', 'life', 'disability', 'car'];
	private const REF_RE = '/(?:versicherungsschein-?(?:nr|nummer)?\.?|versicherungsnummer|policen-?(?:nr|nummer)\.?|vertragsnummer|kundennummer|mitgliedsnummer|polizza(?: n\.?| numero)?|numero (?:di )?polizza|policy (?:number|no\.?)|contract (?:number|no\.?)|customer (?:number|no\.?))\s*[:.#]?\s*([A-Z0-9][A-Z0-9\-\/\.]{3,22}[A-Z0-9])/iu';

	/** a word list match on lowercased text; short words must be whole words ("gas" is not "Gasse") */
	public static function hasWord(string $hay, array $words): bool {
		foreach ($words as $w) {
			$w = mb_strtolower($w);
			$tail = mb_strlen($w) <= 4 ? '(?![\p{L}\p{N}])' : '';
			if (preg_match('/(?<![\p{L}\p{N}])' . preg_quote($w, '/') . $tail . '/u', $hay) === 1) {
				return true;
			}
		}
		return false;
	}

	/** does this document speak for the essential? */
	public static function matches(string $key, array $doc): bool {
		$r = self::RULES[$key] ?? null;
		if ($r === null) {
			return false;
		}
		$base = DocTypes::baseType($doc);
		if (in_array($base, $r['byType'], true)) {
			return true;
		}
		if ($r['words'] === []) {
			return false;
		}
		$head = mb_strtolower(implode(' ', [(string)($doc['correspondent'] ?? ''), (string)($doc['name'] ?? ''), (string)($doc['title'] ?? ''), (string)($doc['subcategory'] ?? '')]));
		$hay = $head;
		if (in_array($base, $r['types'], true)) {
			$hay .= ' ' . mb_strtolower(mb_substr((string)($doc['text'] ?? ''), 0, 2500));
		}
		if ($r['not'] !== [] && self::hasWord($hay, $r['not'])) {
			return false;
		}
		return self::hasWord($hay, $r['words']);
	}

	/** the first policy / contract / customer number in a text, or null */
	public static function reference(string $text): ?string {
		if (preg_match(self::REF_RE, mb_substr($text, 0, 6000), $m) !== 1) {
			return null;
		}
		$v = trim($m[1], " .-/");
		return preg_match('/\d/', $v) === 1 ? $v : null;
	}

	/** @return array<string,string> */
	public static function cleanNotes(array $in): array {
		$out = [];
		foreach (self::NOTES as $k => $max) {
			$v = isset($in[$k]) && is_scalar($in[$k]) ? (string)$in[$k] : '';
			$v = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v);
			$out[$k] = mb_substr(trim($v), 0, $max);
		}
		return $out;
	}

	private static function brief(array $d): array {
		return ['id' => (int)$d['id'], 'name' => (string)(($d['correspondent'] ?? '') !== '' && $d['correspondent'] !== null ? $d['correspondent'] : ($d['name'] ?? '')), 'file' => (string)($d['name'] ?? ''),
			'date' => $d['date'] ?? null, 'type' => (string)($d['type'] ?? 'other'), 'amount' => $d['amount'] ?? null, 'currency' => $d['currency'] ?? null];
	}

	/**
	 * @param list<array> $docs Insights::records() shape (id,type,correspondent,name,title,date,amount,currency,due,paid,text,...)
	 * @param array $subs Recurrence::analyze() result
	 * @param list<string> $ownIbans the user's own IBANs
	 * @param array $notes cleanNotes() shape
	 */
	public static function compute(array $docs, array $subs, array $ownIbans, array $notes, string $today): array {
		$docs = array_values(array_filter($docs, fn ($d) => is_array($d) && isset($d['id'])));
		usort($docs, fn ($a, $b) => strcmp((string)($b['date'] ?? ''), (string)($a['date'] ?? '')) ?: ($b['id'] <=> $a['id']));
		$stale = gmdate('Y-m-d', strtotime($today . ' -730 days'));

		$essentials = [];
		$hitsByKey = [];
		foreach (array_merge(self::CORE, self::OPTIONAL) as $key) {
			$hits = array_values(array_filter($docs, fn ($d) => self::matches($key, $d)));
			if ($key === 'bank' && $hits === [] && $ownIbans !== []) {
				$status = 'found';
			} elseif ($hits === []) {
				$status = 'missing';
			} else {
				$latest = (string)($hits[0]['date'] ?? '');
				$status = self::RULES[$key]['ages'] && $latest !== '' && $latest < $stale ? 'check' : 'found';
			}
			$hitsByKey[$key] = $hits;
			$essentials[] = ['key' => $key, 'core' => in_array($key, self::CORE, true), 'status' => $status, 'count' => count($hits), 'latest' => $hits[0]['date'] ?? null,
				'ownIbans' => $key === 'bank' ? count($ownIbans) : 0, 'docs' => array_map([self::class, 'brief'], array_slice($hits, 0, 3))];
		}
		$pts = 0.0;
		$max = 0.0;
		$coreFound = 0;
		foreach ($essentials as $e) {
			$w = $e['core'] ? 2.0 : 1.0;
			$max += $w;
			$pts += $w * ($e['status'] === 'found' ? 1.0 : ($e['status'] === 'check' ? 0.5 : 0.0));
			if ($e['core'] && $e['status'] !== 'missing') {
				$coreFound++;
			}
		}

		// insurances grouped by company
		$ins = [];
		foreach ($docs as $d) {
			$kinds = [];
			foreach (self::INSURANCE_KEYS as $k) {
				if (in_array($d['id'], array_column($hitsByKey[$k], 'id'), true)) {
					$kinds[] = $k;
				}
			}
			if ($kinds === [] && DocTypes::baseType($d) !== 'insurance') {
				continue;
			}
			$name = trim((string)($d['correspondent'] ?? ''));
			if ($name === '') {
				continue;
			}
			$gk = Text::nameKey($name) ?: mb_strtolower($name);
			$g = $ins[$gk] ?? ['name' => $name, 'kinds' => [], 'last' => null, 'amount' => null, 'currency' => null, 'ref' => null, 'docIds' => []];
			$g['kinds'] = array_values(array_unique(array_merge($g['kinds'], $kinds)));
			if ($g['last'] === null) { // newest first
				$g['last'] = $d['date'] ?? null;
				$g['amount'] = $d['amount'] ?? null;
				$g['currency'] = $d['currency'] ?? null;
			}
			if ($g['ref'] === null) {
				$g['ref'] = self::reference((string)($d['text'] ?? ''));
			}
			if (count($g['docIds']) < 5) {
				$g['docIds'][] = (int)$d['id'];
			}
			$ins[$gk] = $g;
		}
		$insurances = array_slice(array_values($ins), 0, 25);

		// regular payments and contracts
		$recurring = [];
		foreach ((array)($subs['items'] ?? []) as $i) {
			if (!in_array($i['status'] ?? '', ['active', 'due', 'missing', 'contract'], true)) {
				continue;
			}
			$recurring[] = ['name' => (string)$i['correspondent'], 'period' => $i['period'] ?? null, 'monthly' => (int)($i['monthly'] ?? 0), 'yearly' => (int)($i['yearly'] ?? 0), 'currency' => (string)($i['currency'] ?? 'EUR'),
				'cancelBy' => $i['contract']['cancelBy'] ?? null, 'docId' => ($i['docIds'][0] ?? null), 'kind' => (string)($i['baseType'] ?? $i['type'] ?? 'other')];
		}
		usort($recurring, fn ($a, $b) => $b['yearly'] <=> $a['yearly'] ?: strcmp($a['name'], $b['name']));
		$recurring = array_slice($recurring, 0, 30);

		// bank accounts: the user's own IBANs plus those on statements
		$acc = [];
		foreach ($docs as $d) {
			if (DocTypes::baseType($d) !== 'bank') {
				continue;
			}
			$iban = Identifiers::ibanFormat((string)($d['iban'] ?? ''));
			if ($iban !== '' && !isset($acc[$iban])) {
				$acc[$iban] = ['iban' => $iban, 'bank' => (string)($d['correspondent'] ?? ''), 'last' => $d['date'] ?? null, 'docId' => (int)$d['id']];
			}
		}
		foreach ($ownIbans as $o) {
			$iban = Identifiers::ibanFormat((string)$o);
			if ($iban !== '' && !isset($acc[$iban])) {
				$acc[$iban] = ['iban' => $iban, 'bank' => '', 'last' => null, 'docId' => null];
			}
		}
		$accounts = array_slice(array_values($acc), 0, 12);

		// what is still open soon
		$from = gmdate('Y-m-d', strtotime($today . ' -30 days'));
		$to = gmdate('Y-m-d', strtotime($today . ' +120 days'));
		$deadlines = [];
		foreach ($docs as $d) {
			$due = $d['due'] ?? null;
			if ($due === null || !empty($d['paid']) || $due < $from || $due > $to) {
				continue;
			}
			$deadlines[] = self::brief($d) + ['due' => $due, 'dueKind' => $d['dueKind'] ?? null, 'overdue' => $due < $today];
		}
		usort($deadlines, fn ($a, $b) => strcmp($a['due'], $b['due']));

		$cur = (string)($subs['currency'] ?? 'EUR');
		return [
			'today' => $today, 'score' => (int)round(100 * $pts / max(1.0, $max)), 'coreFound' => $coreFound, 'coreTotal' => count(self::CORE),
			'essentials' => $essentials, 'insurances' => $insurances, 'recurring' => $recurring, 'accounts' => $accounts, 'deadlines' => array_slice($deadlines, 0, 15),
			'monthlyCents' => (int)($subs['totals']['monthly'] ?? 0), 'currency' => $cur, 'docCount' => count($docs), 'notes' => self::cleanNotes($notes),
		];
	}

	// ---- the PDF ----------------------------------------------------------------------------------------------------

	private const STR = [
		'en' => ['title' => 'Emergency binder', 'for' => 'for', 'made' => 'Made on', 'conf' => 'CONFIDENTIAL: contains account numbers. Keep it in a safe place and hand it only to people you trust. It contains no passwords.',
			'ready' => 'How complete is it', 'readyLine' => '{s}% ready, {c} of {n} core essentials on file.', 'people' => 'People and places', 'ess' => 'Essentials', 'ins' => 'Insurances', 'rec' => 'Contracts and regular payments',
			'acc' => 'Bank accounts', 'dl' => 'Open deadlines', 'found' => 'on file', 'check' => 'on file, but old: please check', 'missing' => 'not found', 'month' => 'per month', 'cancel' => 'cancel by', 'no' => 'No.',
			'monthlyLine' => 'Regular payments that run every month: about {v}.', 'none' => 'Nothing found yet', 'overdue' => 'overdue', 'last' => 'last',
			'footer' => 'Made with Paperflow from the documents in the archive. Please check the details before you rely on them.',
			'n_owner' => 'Name', 'n_trusted' => 'Person to call first', 'n_trustedPhone' => 'Phone', 'n_doctor' => 'Doctor', 'n_lawyer' => 'Lawyer / notary / tax advisor', 'n_originals' => 'Where the paper originals are',
			'n_vault' => 'Where passwords and keys are kept (no passwords here)', 'n_wishes' => 'Wishes and notes',
			'e_health' => 'Health insurance', 'e_liability' => 'Personal liability insurance', 'e_home' => 'Home: lease or purchase', 'e_bank' => 'Bank account', 'e_energy' => 'Electricity, gas, water', 'e_tax' => 'Tax notice',
			'e_legal' => 'Power of attorney, living will, will', 'e_household' => 'Household contents insurance', 'e_life' => 'Life insurance', 'e_disability' => 'Disability insurance', 'e_pension' => 'Pension',
			'e_car' => 'Car', 'e_telecom' => 'Phone and internet', 'e_employer' => 'Employer', 'optional' => 'if it applies to you'],
		'de' => ['title' => 'Notfallmappe', 'for' => 'für', 'made' => 'Erstellt am', 'conf' => 'VERTRAULICH: enthält Kontonummern. Sicher aufbewahren und nur an Menschen geben, denen du vertraust. Passwörter stehen hier nicht drin.',
			'ready' => 'Wie vollständig ist sie', 'readyLine' => '{s}% bereit, {c} von {n} wichtigen Unterlagen vorhanden.', 'people' => 'Menschen und Orte', 'ess' => 'Das Wichtigste', 'ins' => 'Versicherungen', 'rec' => 'Verträge und laufende Zahlungen',
			'acc' => 'Bankkonten', 'dl' => 'Offene Fristen', 'found' => 'vorhanden', 'check' => 'vorhanden, aber alt: bitte prüfen', 'missing' => 'nicht gefunden', 'month' => 'pro Monat', 'cancel' => 'kündbar bis', 'no' => 'Nr.',
			'monthlyLine' => 'Laufende Zahlungen, die jeden Monat anfallen: etwa {v}.', 'none' => 'Noch nichts gefunden', 'overdue' => 'überfällig', 'last' => 'zuletzt',
			'footer' => 'Mit Paperflow aus den Dokumenten im Archiv erstellt. Bitte Angaben prüfen, bevor man sich darauf verlässt.',
			'n_owner' => 'Name', 'n_trusted' => 'Zuerst anrufen', 'n_trustedPhone' => 'Telefon', 'n_doctor' => 'Hausarzt', 'n_lawyer' => 'Anwalt / Notar / Steuerberater', 'n_originals' => 'Wo die Originale liegen',
			'n_vault' => 'Wo Passwörter und Schlüssel liegen (keine Passwörter hier)', 'n_wishes' => 'Wünsche und Hinweise',
			'e_health' => 'Krankenversicherung', 'e_liability' => 'Privathaftpflicht', 'e_home' => 'Wohnen: Miet- oder Kaufvertrag', 'e_bank' => 'Bankkonto', 'e_energy' => 'Strom, Gas, Wasser', 'e_tax' => 'Steuerbescheid',
			'e_legal' => 'Vollmacht, Patientenverfügung, Testament', 'e_household' => 'Hausratversicherung', 'e_life' => 'Lebensversicherung', 'e_disability' => 'Berufsunfähigkeit', 'e_pension' => 'Rente',
			'e_car' => 'Auto', 'e_telecom' => 'Telefon und Internet', 'e_employer' => 'Arbeitgeber', 'optional' => 'falls zutreffend'],
		'it' => ['title' => 'Cartella d\'emergenza', 'for' => 'per', 'made' => 'Creata il', 'conf' => 'RISERVATO: contiene numeri di conto. Conservala in un posto sicuro e dalla solo a persone di fiducia. Non contiene password.',
			'ready' => 'Quanto è completa', 'readyLine' => 'Pronta al {s}%, {c} di {n} documenti essenziali presenti.', 'people' => 'Persone e luoghi', 'ess' => 'L\'essenziale', 'ins' => 'Assicurazioni', 'rec' => 'Contratti e pagamenti ricorrenti',
			'acc' => 'Conti bancari', 'dl' => 'Scadenze aperte', 'found' => 'presente', 'check' => 'presente, ma vecchio: da controllare', 'missing' => 'non trovato', 'month' => 'al mese', 'cancel' => 'disdetta entro', 'no' => 'N.',
			'monthlyLine' => 'Pagamenti ricorrenti ogni mese: circa {v}.', 'none' => 'Ancora nulla', 'overdue' => 'scaduto', 'last' => 'ultimo',
			'footer' => 'Creata con Paperflow dai documenti dell\'archivio. Controlla i dati prima di farci affidamento.',
			'n_owner' => 'Nome', 'n_trusted' => 'Chi chiamare per primo', 'n_trustedPhone' => 'Telefono', 'n_doctor' => 'Medico', 'n_lawyer' => 'Avvocato / notaio / commercialista', 'n_originals' => 'Dove sono gli originali cartacei',
			'n_vault' => 'Dove sono password e chiavi (qui nessuna password)', 'n_wishes' => 'Desideri e note',
			'e_health' => 'Assicurazione sanitaria', 'e_liability' => 'Responsabilità civile', 'e_home' => 'Casa: affitto o acquisto', 'e_bank' => 'Conto bancario', 'e_energy' => 'Luce, gas, acqua', 'e_tax' => 'Avviso fiscale',
			'e_legal' => 'Procura, DAT, testamento', 'e_household' => 'Assicurazione casa', 'e_life' => 'Assicurazione vita', 'e_disability' => 'Invalidità', 'e_pension' => 'Pensione',
			'e_car' => 'Auto', 'e_telecom' => 'Telefono e internet', 'e_employer' => 'Datore di lavoro', 'optional' => 'se ti riguarda'],
	];

	public static function money(?int $cents, string $cur, string $lang): string {
		if ($cents === null) {
			return '';
		}
		$s = $lang === 'en' ? number_format($cents / 100, 2, '.', ',') : number_format($cents / 100, 2, ',', '.');
		return $s . ' ' . ($cur === 'EUR' ? 'EUR' : $cur);
	}

	/** the binder as an A4 PDF (Helvetica, WinAnsi) @param array $b compute() result */
	public static function pdf(array $b, string $lang, string $date): string {
		$s = self::STR[$lang] ?? self::STR['en'];
		$L = [];
		$wrap = function (string $text, string $indent = '') use (&$L) {
			foreach (MiniPdf::wrap($text, 9.5, 470) as $i => $line) {
				$L[] = ['', ($i === 0 ? $indent : '    ') . $line];
			}
		};
		$head = function (string $t) use (&$L) {
			$L[] = ['', ''];
			$L[] = ['b', $t];
		};
		$n = $b['notes'] ?? [];
		$L[] = ['', ($n['owner'] ?? '') !== '' ? $s['for'] . ' ' . $n['owner'] . ' · ' . $s['made'] . ' ' . $date : $s['made'] . ' ' . $date];
		$wrap($s['conf']);
		$head($s['ready']);
		$wrap(str_replace(['{s}', '{c}', '{n}'], [(string)$b['score'], (string)$b['coreFound'], (string)$b['coreTotal']], $s['readyLine']));
		if ($b['monthlyCents'] > 0) {
			$wrap(str_replace('{v}', self::money($b['monthlyCents'], (string)$b['currency'], $lang), $s['monthlyLine']));
		}
		$head($s['people']);
		$any = false;
		foreach (['trusted', 'trustedPhone', 'doctor', 'lawyer', 'originals', 'vault', 'wishes'] as $k) {
			if (($n[$k] ?? '') !== '') {
				$wrap($s['n_' . $k] . ': ' . $n[$k]);
				$any = true;
			}
		}
		if (!$any) {
			$L[] = ['', '-'];
		}
		$head($s['ess']);
		foreach ($b['essentials'] as $e) {
			$mark = ['found' => '[x]', 'check' => '[?]', 'missing' => '[ ]'][$e['status']];
			$line = $mark . ' ' . $s['e_' . $e['key']] . ': ' . $s[$e['status']];
			if (!$e['core']) {
				$line .= ' (' . $s['optional'] . ')';
			}
			if ($e['latest']) {
				$line .= ' - ' . $s['last'] . ' ' . $e['latest'];
			}
			$wrap($line);
		}
		$head($s['ins']);
		if ($b['insurances'] === []) {
			$L[] = ['', $s['none']];
		}
		foreach ($b['insurances'] as $i) {
			$kinds = $i['kinds'] === [] ? '' : ' (' . implode(', ', array_map(fn ($k) => $s['e_' . $k], $i['kinds'])) . ')';
			$wrap($i['name'] . $kinds . ($i['ref'] ? ' - ' . $s['no'] . ' ' . $i['ref'] : '') . ($i['amount'] !== null ? ' - ' . self::money((int)$i['amount'], (string)($i['currency'] ?? 'EUR'), $lang) : ''), '- ');
		}
		$head($s['rec']);
		if ($b['recurring'] === []) {
			$L[] = ['', $s['none']];
		}
		foreach ($b['recurring'] as $r) {
			$wrap($r['name'] . ' - ' . self::money($r['monthly'], $r['currency'], $lang) . ' ' . $s['month'] . ($r['cancelBy'] ? ' - ' . $s['cancel'] . ' ' . $r['cancelBy'] : ''), '- ');
		}
		$head($s['acc']);
		if ($b['accounts'] === []) {
			$L[] = ['', $s['none']];
		}
		foreach ($b['accounts'] as $a) {
			$wrap($a['iban'] . ($a['bank'] !== '' ? ' - ' . $a['bank'] : ''), '- ');
		}
		$head($s['dl']);
		if ($b['deadlines'] === []) {
			$L[] = ['', $s['none']];
		}
		foreach ($b['deadlines'] as $d) {
			$wrap($d['due'] . ' - ' . $d['name'] . ($d['amount'] !== null ? ' - ' . self::money((int)$d['amount'], (string)($d['currency'] ?? 'EUR'), $lang) : '') . ($d['overdue'] ? ' (' . $s['overdue'] . ')' : ''), '- ');
		}
		$L[] = ['', ''];
		$wrap($s['footer']);
		return MiniPdf::render($s['title'], $L);
	}
}
