<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Expense report builder (Spesenabrechnung / nota spese): pure rules, no Nextcloud, no I/O.
 *
 * Everything is integer cents. VAT is taken out of the gross amount (receipts show gross prices): vat = gross * r / (1 + r),
 * rounded half up per receipt, in the currency of the receipt; net = gross - vat, so gross = net + vat always holds. A receipt in a
 * foreign currency is converted with a rate the user types in (integer micro-units, 6 decimals): gross and VAT are converted
 * separately and net is the difference, so the converted lines add up exactly. No network, no exchange-rate service.
 *
 * Report: {id?, number?, title, person, status, currency, country, lang, period:{from,to}, billableTo, rates:{USD:{rate:'0,92',note}}, lines:[line]}
 * Line:   {id, kind: receipt|manual|mileage|perdiem, docId?, date, vendor, description, category, currency, amount (cents, gross),
 *          vatBp (basis points, 1900 = 19 %) or null, vatCents (explicit VAT amount, wins over vatBp) or null, payment: private|company,
 *          billable, note, km (mileage), rateMil (price per km in 1/1000 of a currency unit), qty + unit (per diem, cents each)}
 */
final class ExpenseReport {
	public const CATEGORIES = ['travel', 'meals', 'accommodation', 'fuel', 'parking', 'office', 'telecom', 'mileage', 'perdiem', 'other'];
	/** categories a receipt can be put in (mileage and per diem are manual lines) */
	public const RECEIPT_CATEGORIES = ['travel', 'meals', 'accommodation', 'fuel', 'parking', 'office', 'telecom', 'other'];
	public const STATUSES = ['draft', 'submitted', 'reimbursed'];
	public const KINDS = ['receipt', 'manual', 'mileage', 'perdiem'];
	public const MAX_LINES = 300;
	/** largest amount (cents) and rate (micro) so that cents * rate stays far below PHP_INT_MAX */
	public const MAX_CENTS = 1000000000;
	public const MAX_RATE = 1000000000;
	/** types of documents that are expense receipts */
	public const TYPES = ['receipt', 'invoice'];
	public const EXPENSE_TAGS = ['expense', 'expenses', 'spesen', 'reisekosten', 'spese', 'nota spese', 'rimborso'];

	/** VAT rates (basis points) offered per country; 0 is always allowed */
	public const VAT_PRESETS = [
		'DE' => [1900, 700, 0], 'AT' => [2000, 1000, 0], 'CH' => [810, 260, 380, 0], 'IT' => [2200, 1000, 500, 400, 0], 'EN' => [2000, 500, 0],
	];
	/** guidance only: mileage rate per km in 1/1000 currency units (0.30 EUR/km DE) and per diem in cents (DE 14 / 28 EUR for > 8 h / 24 h) */
	public const MILEAGE_MIL = ['DE' => 300, 'AT' => 420, 'CH' => 700, 'IT' => 300, 'EN' => 450];
	public const PERDIEM = ['DE' => ['over8' => 1400, 'full' => 2800]];

	private const CATEGORY_WORDS = [
		'fuel' => ['tankstelle', 'tanken', 'benzin', 'diesel', 'shell', 'aral', 'esso', 'agip', 'eni ', 'q8', 'total energies', 'totalenergies', 'carburante', 'rifornimento', 'distributore', 'fuel', 'petrol', 'gas station', 'ladestation', 'ionity', 'ricarica'],
		'parking' => ['parkhaus', 'parkplatz', 'parken', 'parkgebühr', 'parkgebuhr', 'parcheggio', 'parking', 'park & ride', 'apcoa', 'q-park', 'easypark'],
		'accommodation' => ['hotel', 'hostel', 'pension', 'unterkunft', 'übernachtung', 'ubernachtung', 'albergo', 'pernottamento', 'airbnb', 'booking.com', 'b&b', 'inn ', 'motel', 'accommodation', 'lodging', 'resort'],
		'travel' => ['deutsche bahn', 'bahn', 'db fernverkehr', 'zugticket', 'fahrkarte', 'fahrschein', 'flug', 'lufthansa', 'ryanair', 'easyjet', 'eurowings', 'ita airways', 'boarding', 'bordkarte', 'carta d\'imbarco', 'trenitalia', 'italo', 'taxi', 'uber', 'flixbus', 'flixtrain', 'treno', 'biglietto', 'sbb', 'öbb', 'obb', 'train', 'flight', 'ticket', 'car rental', 'autonoleggio', 'sixt', 'europcar', 'avis', 'hertz', 'mietwagen', 'mvg', 'bvg', 'hvv', 'atm milano'],
		'meals' => ['restaurant', 'ristorante', 'trattoria', 'osteria', 'pizzeria', 'gasthaus', 'gaststätte', 'gaststatte', 'café', 'cafe', 'caffè', 'caffe', 'bistro', 'imbiss', 'bewirtung', 'bar ', 'pub', 'mensa', 'bäckerei', 'backerei', 'mcdonald', 'burger', 'kebab', 'sushi', 'lunch', 'dinner', 'catering', 'trattoria', 'gelateria', 'pasticceria'],
		'telecom' => ['telekom', 'vodafone', 'o2 ', 'telefónica', 'telefonica', 'tim ', 'wind tre', 'iliad', 'fastweb', 'swisscom', 'sunrise', 'a1 ', 'magenta', 'mobilfunk', 'internet', 'sim-karte', 'roaming', 'telefon'],
		'office' => ['büro', 'buro', 'bürobedarf', 'schreibwaren', 'papier', 'staples', 'viking', 'ufficio', 'cancelleria', 'toner', 'druckerpatrone', 'office', 'stationery', 'porto', 'poste', 'post ', 'dhl', 'amazon', 'mediamarkt', 'saturn', 'conrad', 'notebook', 'monitor', 'tastatur'],
	];

	// ---- number helpers --------------------------------------------------------------------------------------------

	/** "0,92" / "0.9215" / "1.234,5" / 1.1 -> micro-units (920000); null for zero, negative, garbage, more than 6 decimals or absurdly large */
	public static function parseRate(mixed $v): ?int {
		if (is_int($v) || is_float($v)) {
			$s = rtrim(rtrim(number_format((float)$v, 6, '.', ''), '0'), '.');
		} else {
			$s = trim(str_replace([' ', "'", "\u{00A0}"], '', (string)$v));
		}
		if ($s === '' || preg_match('/^\d[\d.,]*$/', $s) !== 1) {
			return null;
		}
		$c = strrpos($s, ',');
		$d = strrpos($s, '.');
		if ($c !== false && $d !== false) {
			$dec = $c > $d ? ',' : '.';
		} elseif ($c !== false || $d !== false) {
			$dec = $c !== false ? ',' : '.';
			// "1.234" / "1,234" with three digits after a single separator and a leading group: thousands, not decimals
			$p = (int)strrpos($s, $dec);
			if (strlen($s) - $p - 1 === 3 && substr_count($s, $dec) > 1) {
				$dec = null;
			}
		} else {
			$dec = null;
		}
		if ($dec === null) {
			$int = str_replace([',', '.'], '', $s);
			$frac = '';
		} else {
			$p = (int)strrpos($s, $dec);
			$int = str_replace([',', '.'], '', substr($s, 0, $p));
			$frac = substr($s, $p + 1);
			if (strlen($frac) > 6 || preg_match('/^\d*$/', $frac) !== 1) {
				return null;
			}
		}
		if ($int === '' || strlen($int) > 5) {
			$int = $int === '' ? '0' : $int;
			if (strlen($int) > 5) {
				return null;
			}
		}
		$micro = (int)$int * 1000000 + (int)str_pad($frac, 6, '0');
		return $micro > 0 && $micro <= self::MAX_RATE ? $micro : null;
	}

	/** 920000 -> "0,92" / "0.92" (trailing zeros trimmed, at least 2 decimals) */
	public static function formatRate(int $micro, string $lang = 'en'): string {
		$s = rtrim(number_format($micro / 1000000, 6, '.', ''), '0');
		if (strlen($s) - (int)strpos($s, '.') - 1 < 2) {
			$s = number_format($micro / 1000000, 2, '.', '');
		}
		return $lang === 'en' ? $s : str_replace('.', ',', $s);
	}

	/** cents * rate (micro), rounded half away from zero */
	public static function convert(int $cents, int $rateMicro): int {
		if ($rateMicro === 1000000) {
			return $cents;
		}
		$sign = $cents < 0 ? -1 : 1;
		return $sign * intdiv(abs($cents) * $rateMicro * 2 + 1000000, 2000000);
	}

	/** the VAT contained in a gross amount (cents) at $bp basis points, rounded half up (away from zero for refunds) */
	public static function vatFromGross(int $gross, int $bp): int {
		if ($bp <= 0) {
			return 0;
		}
		$sign = $gross < 0 ? -1 : 1;
		$den = 10000 + $bp;
		return $sign * intdiv(abs($gross) * $bp * 2 + $den, 2 * $den);
	}

	/** km (e.g. 123.4) x price per km (1/1000 currency units) -> cents, rounded half up */
	public static function mileageCents(int $kmHundredths, int $rateMil): int {
		return intdiv($kmHundredths * $rateMil * 2 + 1000, 2000);
	}

	/** "123,4" / "12.5" -> hundredths of a km (null when invalid or <= 0) */
	public static function parseKm(mixed $v): ?int {
		$s = trim(str_replace(' ', '', (string)$v));
		if (is_int($v) || is_float($v)) {
			$s = (string)$v;
		}
		$s = str_replace(',', '.', $s);
		if (preg_match('/^\d{1,6}(\.\d{1,2})?$/', $s) !== 1) {
			return null;
		}
		$h = (int)round((float)$s * 100);
		return $h > 0 ? $h : null;
	}

	public static function presets(string $country): array {
		return self::VAT_PRESETS[strtoupper($country)] ?? self::VAT_PRESETS['EN'];
	}

	/** 1900 -> "19 %", 810 -> "8,1 %" (de/it) or "8.1%" (en) */
	public static function formatBp(int $bp, string $lang = 'en'): string {
		$s = rtrim(rtrim(number_format($bp / 100, 2, '.', ''), '0'), '.');
		return $lang === 'en' ? $s . '%' : str_replace('.', ',', $s) . ' %';
	}

	private static function validDate(mixed $d): ?string {
		$d = (string)$d;
		if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $d, $m) === 1 && checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && (int)$m[1] >= 1990 && (int)$m[1] <= 2100) {
			return $d;
		}
		return null;
	}

	// ---- period, title, number -------------------------------------------------------------------------------------

	/** @return array{from:string,to:string} for 'month' (anchor "2026-11"), 'quarter' ("2026-Q4") or 'year' ("2026") */
	public static function range(string $kind, string $anchor): ?array {
		if ($kind === 'month' && preg_match('/^(\d{4})-(\d{2})$/', $anchor, $m) === 1 && (int)$m[2] >= 1 && (int)$m[2] <= 12) {
			return ['from' => sprintf('%04d-%02d-01', $m[1], $m[2]), 'to' => date('Y-m-t', (int)mktime(12, 0, 0, (int)$m[2], 1, (int)$m[1]))];
		}
		if ($kind === 'quarter' && preg_match('/^(\d{4})-Q([1-4])$/', $anchor, $m) === 1) {
			$s = ((int)$m[2] - 1) * 3 + 1;
			return ['from' => sprintf('%04d-%02d-01', $m[1], $s), 'to' => date('Y-m-t', (int)mktime(12, 0, 0, $s + 2, 1, (int)$m[1]))];
		}
		if ($kind === 'year' && preg_match('/^(\d{4})$/', $anchor) === 1) {
			return ['from' => $anchor . '-01-01', 'to' => $anchor . '-12-31'];
		}
		return null;
	}

	private const MONTHS = [
		'en' => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
		'de' => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
		'it' => ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
	];
	private const TITLE = ['en' => 'Expense report', 'de' => 'Spesenabrechnung', 'it' => 'Nota spese'];

	public static function title(string $lang, string $person, string $from, string $to): string {
		$lang = isset(self::TITLE[$lang]) ? $lang : 'en';
		$when = self::periodLabel($lang, $from, $to);
		return implode(' – ', array_filter([self::TITLE[$lang], trim($person), $when], fn ($x) => $x !== ''));
	}

	/** "November 2026", "Q4 2026", "2026" or "03.11.2026 – 15.12.2026" (ISO dates in English) */
	public static function periodLabel(string $lang, string $from, string $to): string {
		$lang = isset(self::MONTHS[$lang]) ? $lang : 'en';
		if (self::validDate($from) === null || self::validDate($to) === null) {
			return '';
		}
		foreach (['month', 'quarter', 'year'] as $kind) {
			$y = substr($from, 0, 4);
			$a = $kind === 'month' ? substr($from, 0, 7) : ($kind === 'quarter' ? $y . '-Q' . (intdiv((int)substr($from, 5, 2) - 1, 3) + 1) : $y);
			$r = self::range($kind, $a);
			if ($r !== null && $r['from'] === $from && $r['to'] === $to) {
				if ($kind === 'month') {
					return self::MONTHS[$lang][(int)substr($from, 5, 2) - 1] . ' ' . $y;
				}
				return $kind === 'quarter' ? 'Q' . (intdiv((int)substr($from, 5, 2) - 1, 3) + 1) . ' ' . $y : $y;
			}
		}
		$f = fn (string $d) => $lang === 'en' ? $d : substr($d, 8, 2) . '.' . substr($d, 5, 2) . '.' . substr($d, 0, 4);
		return $from === $to ? $f($from) : $f($from) . ' – ' . $f($to);
	}

	/** "ER-2026-007" */
	public static function number(int $year, int $seq, string $prefix = 'ER'): string {
		return sprintf('%s-%04d-%03d', $prefix, $year, $seq);
	}

	/** the sequence of a number of that year, 0 when it is not of that year or shape */
	public static function sequence(string $number, int $year, string $prefix = 'ER'): int {
		return preg_match('/^' . preg_quote($prefix, '/') . '-' . $year . '-(\d{3,})$/', $number, $m) === 1 ? (int)$m[1] : 0;
	}

	/** the next free sequence for a year: above every existing number and above the counter of numbers handed out before */
	public static function nextSequence(array $numbers, int $year, int $counter = 0, string $prefix = 'ER'): int {
		$max = $counter;
		foreach ($numbers as $n) {
			$max = max($max, self::sequence((string)$n, $year, $prefix));
		}
		return $max + 1;
	}

	// ---- status ----------------------------------------------------------------------------------------------------

	private const FLOW = ['draft' => ['submitted', 'reimbursed'], 'submitted' => ['draft', 'reimbursed'], 'reimbursed' => ['submitted']];

	public static function canMove(string $from, string $to): bool {
		return in_array($to, self::FLOW[$from] ?? [], true);
	}

	// ---- lines and totals ------------------------------------------------------------------------------------------

	/**
	 * @return array the line with its computed values: ok, errors[], kind, category, currency, rateMicro, amount (original currency),
	 *   vatBp, vatSource, vatOrig, gross, vat, net (report currency), reimbursable
	 */
	public static function line(array $in, string $currency, array $rates): array {
		$errors = [];
		$kind = in_array($in['kind'] ?? '', self::KINDS, true) ? (string)$in['kind'] : (!empty($in['docId']) ? 'receipt' : 'manual');
		$date = self::validDate($in['date'] ?? '');
		if ($date === null) {
			$errors[] = 'date';
		}
		$cur = $kind === 'mileage' || $kind === 'perdiem' ? $currency : strtoupper(trim((string)(($in['currency'] ?? '') !== '' ? $in['currency'] : $currency)));
		if (preg_match('/^[A-Z]{3}$/', $cur) !== 1) {
			$errors[] = 'currency';
			$cur = $currency;
		}
		$out = [
			'id' => (string)($in['id'] ?? ''), 'kind' => $kind, 'docId' => isset($in['docId']) && $in['docId'] !== '' && $in['docId'] !== null ? (int)$in['docId'] : null,
			'date' => (string)($in['date'] ?? ''), 'vendor' => mb_substr(trim((string)($in['vendor'] ?? '')), 0, 190), 'description' => mb_substr(trim((string)($in['description'] ?? '')), 0, 250),
			'currency' => $cur, 'payment' => ($in['payment'] ?? 'private') === 'company' ? 'company' : 'private', 'billable' => mb_substr(trim((string)($in['billable'] ?? '')), 0, 120),
			'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 300),
		];
		$out['category'] = $kind === 'mileage' ? 'mileage' : ($kind === 'perdiem' ? 'perdiem' : (in_array($in['category'] ?? '', self::RECEIPT_CATEGORIES, true) ? (string)$in['category'] : 'other'));
		$amount = 0;
		if ($kind === 'mileage') {
			$km = self::parseKm($in['km'] ?? null);
			$rate = isset($in['rateMil']) && is_numeric($in['rateMil']) ? (int)$in['rateMil'] : 0;
			if ($km === null) {
				$errors[] = 'km';
			}
			if ($rate <= 0 || $rate > 100000) {
				$errors[] = 'rate';
			}
			$out['km'] = $km === null ? null : $km / 100;
			$out['rateMil'] = $rate;
			$amount = $km !== null && $rate > 0 && $rate <= 100000 ? self::mileageCents($km, $rate) : 0;
		} elseif ($kind === 'perdiem') {
			$qty = (int)($in['qty'] ?? 0);
			$unit = (int)($in['unit'] ?? 0);
			if ($qty < 1 || $qty > 366) {
				$errors[] = 'qty';
			}
			if ($unit <= 0 || $unit > 1000000) {
				$errors[] = 'unit';
			}
			$out['qty'] = $qty;
			$out['unit'] = $unit;
			$amount = $qty >= 1 && $qty <= 366 && $unit > 0 && $unit <= 1000000 ? $qty * $unit : 0;
		} else {
			$amount = isset($in['amount']) && is_numeric($in['amount']) ? (int)$in['amount'] : 0;
			if ($amount === 0 || abs($amount) > self::MAX_CENTS) {
				$errors[] = 'amount';
				$amount = abs($amount) > self::MAX_CENTS ? 0 : $amount;
			}
		}
		$out['amount'] = $amount;
		// exchange rate
		$rate = 1000000;
		$noRate = false;
		if ($cur !== $currency) {
			$r = $rates[$cur]['rate'] ?? null;
			$rate = self::parseRate($r) ?? 0;
			if ($rate === 0) {
				$errors[] = 'rate:' . $cur;
				$rate = 1000000;
				$noRate = true;
			}
		}
		$out['rateMicro'] = $rate;
		// VAT: none on mileage and per diem; else an explicit amount wins over a rate; no rate and no amount means no VAT
		$vat = 0;
		$bp = null;
		$src = 'none';
		if ($kind !== 'mileage' && $kind !== 'perdiem') {
			$hasCents = isset($in['vatCents']) && $in['vatCents'] !== '' && $in['vatCents'] !== null && is_numeric($in['vatCents']);
			if ($hasCents) {
				$vat = (int)$in['vatCents'];
				if (($amount >= 0 && ($vat < 0 || $vat > $amount)) || ($amount < 0 && ($vat > 0 || $vat < $amount))) {
					$errors[] = 'vat';
					$vat = 0;
				}
				$src = in_array($in['vatSource'] ?? '', ['document', 'text', 'default', 'manual'], true) ? (string)$in['vatSource'] : 'manual';
				$bp = isset($in['vatBp']) && is_numeric($in['vatBp']) ? max(0, min(10000, (int)$in['vatBp'])) : null;
			} elseif (isset($in['vatBp']) && $in['vatBp'] !== '' && $in['vatBp'] !== null && is_numeric($in['vatBp'])) {
				$bp = max(0, min(10000, (int)$in['vatBp']));
				$vat = self::vatFromGross($amount, $bp);
				$src = in_array($in['vatSource'] ?? '', ['document', 'text', 'default', 'manual'], true) ? (string)$in['vatSource'] : 'manual';
			}
		}
		$out['vatBp'] = $bp;
		$out['vatSource'] = $src;
		$out['vatOrig'] = $vat;
		// without a rate nothing is converted (and nothing counts): the line is reported, not guessed
		$gross = $noRate ? 0 : self::convert($amount, $rate);
		$vatBase = $noRate ? 0 : self::convert($vat, $rate);
		$out['gross'] = $gross;
		$out['vat'] = $vatBase;
		$out['net'] = $gross - $vatBase;
		$out['reimbursable'] = $out['payment'] === 'private';
		$out['errors'] = $errors;
		$out['ok'] = $errors === [];
		return $out;
	}

	/**
	 * all numbers of a report: normalised lines (numbered 1..n in the given order), totals, per category, per VAT rate, per currency, warnings
	 * @return array{lines:list<array>,totals:array,byCategory:list<array>,byVat:list<array>,byCurrency:list<array>,warnings:list<array>,errors:list<array>,currency:string}
	 */
	public static function compute(array $report): array {
		$currency = strtoupper((string)($report['currency'] ?? 'EUR'));
		if (preg_match('/^[A-Z]{3}$/', $currency) !== 1) {
			$currency = 'EUR';
		}
		$rates = (array)($report['rates'] ?? []);
		$lines = [];
		$errors = [];
		$n = 0;
		foreach (array_slice(array_values((array)($report['lines'] ?? [])), 0, self::MAX_LINES) as $in) {
			if (!is_array($in)) {
				continue;
			}
			$l = self::line($in, $currency, $rates);
			$l['no'] = ++$n;
			if ($l['id'] === '') {
				$l['id'] = 'l' . $n;
			}
			foreach ($l['errors'] as $e) {
				$errors[] = ['line' => $l['id'], 'no' => $n, 'code' => $e];
			}
			$lines[] = $l;
		}
		$t = ['gross' => 0, 'net' => 0, 'vat' => 0, 'reimbursable' => 0, 'company' => 0, 'count' => 0, 'receipts' => 0];
		$cat = [];
		$vats = [];
		$cur = [];
		foreach ($lines as $l) {
			if (!$l['ok']) {
				continue;
			}
			$t['count']++;
			$t['receipts'] += $l['docId'] !== null ? 1 : 0;
			$t['gross'] += $l['gross'];
			$t['net'] += $l['net'];
			$t['vat'] += $l['vat'];
			$t[$l['reimbursable'] ? 'reimbursable' : 'company'] += $l['gross'];
			$c = &$cat[$l['category']];
			$c ??= ['key' => $l['category'], 'count' => 0, 'gross' => 0, 'net' => 0, 'vat' => 0];
			$c['count']++;
			$c['gross'] += $l['gross'];
			$c['net'] += $l['net'];
			$c['vat'] += $l['vat'];
			unset($c);
			$vk = $l['vatSource'] === 'none' ? 'none' : ($l['vatBp'] === null ? 'custom' : (string)$l['vatBp']);
			$v = &$vats[$vk];
			$v ??= ['key' => $vk, 'bp' => $vk === 'none' || $vk === 'custom' ? null : (int)$vk, 'count' => 0, 'net' => 0, 'vat' => 0, 'gross' => 0];
			$v['count']++;
			$v['net'] += $l['net'];
			$v['vat'] += $l['vat'];
			$v['gross'] += $l['gross'];
			unset($v);
			$k = &$cur[$l['currency']];
			$k ??= ['currency' => $l['currency'], 'count' => 0, 'original' => 0, 'rateMicro' => $l['rateMicro'], 'converted' => 0];
			$k['count']++;
			$k['original'] += $l['amount'];
			$k['converted'] += $l['gross'];
			unset($k);
		}
		$byCat = array_values($cat);
		usort($byCat, fn ($a, $b) => $b['gross'] <=> $a['gross'] ?: strcmp($a['key'], $b['key']));
		$totalAbs = array_sum(array_map(fn ($c) => abs($c['gross']), $byCat));
		foreach ($byCat as &$c) {
			$c['share'] = $totalAbs > 0 ? round(abs($c['gross']) / $totalAbs, 4) : 0.0;
		}
		unset($c);
		$byVat = array_values($vats);
		// highest rate first, then custom / none
		usort($byVat, fn ($a, $b) => ($b['bp'] ?? -1) <=> ($a['bp'] ?? -1));
		return ['lines' => $lines, 'totals' => $t, 'byCategory' => $byCat, 'byVat' => $byVat, 'byCurrency' => array_values($cur), 'warnings' => self::warnings($lines), 'errors' => $errors, 'currency' => $currency];
	}

	/** possible double entries: same vendor, date, amount and currency twice in one report @return list<array{code:string,lines:list<string>}> */
	public static function warnings(array $lines): array {
		$seen = [];
		foreach ($lines as $l) {
			if (($l['kind'] ?? '') === 'mileage' || ($l['kind'] ?? '') === 'perdiem' || ($l['amount'] ?? 0) === 0) {
				continue;
			}
			$seen[Text::fold((string)$l['vendor']) . '|' . $l['date'] . '|' . $l['amount'] . '|' . $l['currency']][] = (string)$l['id'];
		}
		$out = [];
		foreach ($seen as $ids) {
			if (count($ids) > 1) {
				$out[] = ['code' => 'duplicate', 'lines' => $ids];
			}
		}
		return $out;
	}

	/** can the report be submitted? @return list<string> problems (empty = ok) */
	public static function problems(array $computed): array {
		$p = [];
		if ($computed['totals']['count'] === 0) {
			$p[] = 'empty';
		}
		foreach ($computed['errors'] as $e) {
			$p[] = $e['code'];
		}
		return array_values(array_unique($p));
	}

	// ---- selecting receipts ----------------------------------------------------------------------------------------

	/** a category suggestion from sender, title and text @return string one of RECEIPT_CATEGORIES */
	public static function guessCategory(array $doc): string {
		$hay = ' ' . Text::fold(implode(' ', [(string)($doc['correspondent'] ?? ''), (string)($doc['product'] ?? ''), (string)($doc['title'] ?? ''), (string)($doc['name'] ?? ''), mb_substr((string)($doc['text'] ?? ''), 0, 3000)])) . ' ';
		$best = 'other';
		$bestScore = 0;
		foreach (self::CATEGORY_WORDS as $cat => $words) {
			$score = 0;
			foreach ($words as $w) {
				$f = rtrim(Text::fold($w));
				// short words must stand alone ("uber" is not "überweisen"), longer ones may be the start of a word
				$re = '/(?<![a-z0-9])' . preg_quote($f, '/') . (strlen($f) <= 7 ? '(?![a-z0-9])' : '') . '/u';
				if (preg_match($re, $hay) === 1) {
					// the sender's name counts double
					$score += preg_match($re, ' ' . Text::fold((string)($doc['correspondent'] ?? '')) . ' ') === 1 ? 3 : 1;
				}
			}
			if ($score > $bestScore) {
				$bestScore = $score;
				$best = $cat;
			}
		}
		return $best;
	}

	/**
	 * the VAT of a receipt: from the e-invoice tax breakdown when there is one, else from a "MwSt 19 % 3,19" line of the text that agrees
	 * with the gross amount, else only the rate when a known rate is printed next to a VAT word; null when nothing can be told
	 * @param ?list<array{rate:float|int,base?:?int,amount?:?int}> $taxes
	 * @return ?array{bp:?int,cents:?int,source:string}
	 */
	public static function detectVat(string $text, int $gross, ?array $taxes = null, string $country = 'DE'): ?array {
		if ($taxes) {
			$sum = 0;
			foreach ($taxes as $t) {
				$sum += (int)($t['amount'] ?? 0);
			}
			if (count($taxes) === 1) {
				return ['bp' => (int)round((float)$taxes[0]['rate'] * 100), 'cents' => (int)($taxes[0]['amount'] ?? 0) ?: null, 'source' => 'document'];
			}
			return ['bp' => null, 'cents' => $sum, 'source' => 'document'];
		}
		// the rates of the user's country first, but a receipt from a trip abroad shows the rate of that country: any known rate counts
		$presets = array_values(array_unique(array_filter(array_merge(self::presets($country), ...array_values(self::VAT_PRESETS)), fn ($b) => $b > 0)));
		$word = '(?:mwst|mehrwertsteuer|umsatzsteuer|ust|iva|imposta|vat|tax|steuer|mwst\.|ust\.)';
		$known = null;
		foreach (preg_split('/\R/u', mb_substr($text, 0, 8000)) ?: [] as $line) {
			$l = Text::lower($line);
			if (preg_match_all('/(?<![\d,.])(\d{1,2}(?:[.,]\d{1,2})?)\s?%/u', $l, $pm) === 0) {
				continue;
			}
			$hasWord = preg_match('/' . $word . '/u', $l) === 1;
			foreach ($pm[1] as $p) {
				$bp = (int)round((float)str_replace(',', '.', $p) * 100);
				if (!in_array($bp, $presets, true)) {
					continue;
				}
				// amounts on the line (without the percent figure itself)
				$rest = (string)preg_replace('/(?<![\d,.])' . preg_quote($p, '/') . '\s?%/u', ' ', $l);
				preg_match_all('/(?<![\d.,])(\d{1,3}(?:[.\' ]\d{3})*,\d{2}|\d+[.,]\d{2})(?![\d])/u', $rest, $am);
				foreach ($am[1] as $a) {
					$c = Amounts::parseNumber($a);
					if ($c !== null && $gross !== 0 && abs($c - abs(self::vatFromGross($gross, $bp))) <= 2 && $c > 0) {
						return ['bp' => $bp, 'cents' => $gross < 0 ? -$c : $c, 'source' => 'text'];
					}
				}
				if ($hasWord && $known === null) {
					$known = $bp;
				}
			}
		}
		return $known === null ? null : ['bp' => $known, 'cents' => null, 'source' => 'text'];
	}

	/**
	 * receipts that can go into a report.
	 * Rules: an amount (not zero), a date inside the period, type receipt/invoice (or an expense tag / "boarding pass"), not a copy of another document,
	 * not in another report (the one being edited, opts.reportId, keeps its own), optionally a tag and a sender filter.
	 * @param list<array> $docs Insights::records() shape (+ 'einvoiceTaxes')
	 * @param array<int,array{id:int,number:string,status:string}> $claimed docId => the report that holds it
	 * @param array{from?:string,to?:string,tag?:string,correspondent?:string,reportId?:int,types?:list<string>,q?:string,country?:string} $opts
	 * @return array{items:list<array>,claimed:int,skipped:int}
	 */
	public static function candidates(array $docs, array $claimed, array $opts = []): array {
		$from = self::validDate($opts['from'] ?? '');
		$to = self::validDate($opts['to'] ?? '');
		$types = (array)($opts['types'] ?? self::TYPES);
		$tag = Text::fold(trim((string)($opts['tag'] ?? '')));
		$corr = Text::fold(trim((string)($opts['correspondent'] ?? '')));
		$q = Text::fold(trim((string)($opts['q'] ?? '')));
		$own = (int)($opts['reportId'] ?? 0);
		$country = (string)($opts['country'] ?? 'DE');
		$items = [];
		$claimedN = 0;
		$skipped = 0;
		foreach ($docs as $d) {
			$amount = $d['amount'] ?? null;
			$date = self::validDate($d['date'] ?? '');
			if ($amount === null || (int)$amount === 0 || $date === null || !empty($d['dupOf'])) {
				$skipped++;
				continue;
			}
			if (($from !== null && $date < $from) || ($to !== null && $date > $to)) {
				continue;
			}
			$tags = array_map(fn ($x) => Text::fold(trim((string)$x)), (array)($d['tags'] ?? []));
			$expenseTag = array_intersect($tags, array_map([Text::class, 'fold'], self::EXPENSE_TAGS)) !== [];
			$boarding = preg_match('/boarding\s?pass|bordkarte|carta d.imbarco/iu', (string)($d['correspondent'] ?? '') . ' ' . (string)($d['title'] ?? '') . ' ' . (string)($d['name'] ?? '') . ' ' . mb_substr((string)($d['text'] ?? ''), 0, 600)) === 1;
			if (!in_array(DocTypes::baseType($d), $types, true) && !$expenseTag && !$boarding) {
				continue;
			}
			if ($tag !== '' && !in_array($tag, $tags, true)) {
				continue;
			}
			if ($corr !== '' && !str_contains(Text::fold((string)($d['correspondent'] ?? '')), $corr)) {
				continue;
			}
			if ($q !== '' && !str_contains(Text::fold(implode(' ', [(string)($d['correspondent'] ?? ''), (string)($d['title'] ?? ''), (string)($d['name'] ?? ''), (string)($d['invoiceNo'] ?? '')])), $q)) {
				continue;
			}
			$c = $claimed[(int)$d['id']] ?? null;
			if ($c !== null && (int)$c['id'] !== $own) {
				$claimedN++;
				continue;
			}
			$vat = self::detectVat((string)($d['text'] ?? ''), (int)$amount, $d['einvoiceTaxes'] ?? null, $country);
			$items[] = [
				'docId' => (int)$d['id'], 'date' => $date, 'vendor' => (string)($d['correspondent'] ?? '') !== '' ? (string)$d['correspondent'] : (string)($d['name'] ?? ''),
				'description' => (string)($d['title'] ?? $d['product'] ?? ''), 'amount' => (int)$amount, 'currency' => (string)($d['currency'] ?? '') ?: null, 'category' => self::guessCategory($d),
				'vat' => $vat, 'type' => (string)($d['type'] ?? ''), 'invoiceNo' => $d['invoiceNo'] ?? null, 'review' => ($d['status'] ?? '') === 'review', 'ext' => strtolower(pathinfo((string)($d['name'] ?? ''), PATHINFO_EXTENSION)) ?: 'pdf',
				'inThis' => $c !== null,
			];
		}
		usort($items, fn ($a, $b) => strcmp($a['date'], $b['date']) ?: $a['docId'] <=> $b['docId']);
		return ['items' => $items, 'claimed' => $claimedN, 'skipped' => $skipped];
	}

	// ---- bank matching (reimbursement) -----------------------------------------------------------------------------

	/**
	 * the submitted reports as "invoices to be paid to you" for PaymentMatcher (direction receivable, the report number is the reference)
	 * @param list<array> $reports stored reports with their computed totals under 'totals'
	 */
	public static function receivables(array $reports): array {
		$out = [];
		foreach ($reports as $r) {
			if (($r['status'] ?? '') !== 'submitted' || (int)($r['totals']['reimbursable'] ?? 0) <= 0) {
				continue;
			}
			$out[] = ['id' => (int)$r['id'], 'amount' => (int)$r['totals']['reimbursable'], 'currency' => (string)($r['currency'] ?? 'EUR'), 'invoiceNumber' => (string)($r['number'] ?? ''),
				'correspondent' => (string)(($r['employer'] ?? '') ?: ($r['billableTo'] ?? '')), 'date' => (string)(($r['submittedOn'] ?? '') ?: ($r['period']['to'] ?? '')), 'direction' => 'receivable'];
		}
		return $out;
	}

	// ---- outputs ---------------------------------------------------------------------------------------------------

	/** a formula-safe text cell: a leading = + - @ tab or CR (even behind spaces) is defused with an apostrophe */
	public static function safeText(string $v): string {
		$v = str_replace("\0", '', $v);
		$t = ltrim($v, " \t\r\n");
		if ($t !== '' && strpbrk($t[0], "=+-@\t\r") !== false) {
			return "'" . $v;
		}
		return $v;
	}

	private static function csvCell(string $v, string $sep): string {
		return preg_match('/["\r\n' . preg_quote($sep, '/') . ']/u', $v) === 1 ? '"' . str_replace('"', '""', $v) . '"' : $v;
	}

	/** the file name of a receipt in the ZIP: "03_2026-11-03_Deutsche_Bahn_45.90EUR.pdf" */
	public static function fileName(array $line, string $ext, int $width = 2): string {
		$amount = number_format(abs((int)$line['amount']) / 100, 2, '.', '') . strtoupper(TaxPackage::safeName((string)$line['currency'], 3));
		$ext = strtolower(preg_replace('/[^a-z0-9]/i', '', $ext) ?: 'pdf');
		// a vendor that is really a file name ("Taxi.pdf") loses its extension; a cut name does not end in a separator
		$vendor = rtrim(TaxPackage::safeName((string)preg_replace(['/\.(pdf|jpe?g|png|heic|webp|tiff?)$/i', '/\s[-\x{2013}\x{2014}]+\s/u'], ['', ' '], (string)($line['vendor'] ?: 'receipt')), 30), '_.-') ?: 'receipt';
		return str_pad((string)$line['no'], $width, '0', STR_PAD_LEFT) . '_' . ($line['date'] ?: 'undated') . '_' . $vendor . '_' . ((int)$line['amount'] < 0 ? '-' : '') . $amount . '.' . $ext;
	}

	/** zero-padding width for the receipt numbers of a report */
	public static function width(int $count): int {
		return max(2, strlen((string)$count));
	}

	/** @return array{fmt:callable,sep:string} number formatter and column separator of a language */
	private static function locale(string $lang): array {
		return ['fmt' => fn (int $c) => Amounts::format($c, $lang, false), 'sep' => $lang === 'en' ? ',' : ';'];
	}

	private const CSV_HEAD = [
		'de' => ['Nr', 'Datum', 'Lieferant', 'Beschreibung', 'Kategorie', 'Währung', 'Betrag Original', 'Kurs', 'Netto', 'MwSt-Satz', 'MwSt', 'Brutto', 'Zahlung', 'Weiterberechnen an', 'Notiz', 'Belegdatei', 'Privat', 'Firmenkarte',
			'Gesamt', 'Zu erstatten', 'Mit Firmenkarte bezahlt', 'Kategorie', 'Anzahl', 'MwSt-Satz', 'gemischt', 'ohne'],
		'it' => ['N.', 'Data', 'Fornitore', 'Descrizione', 'Categoria', 'Valuta', 'Importo originale', 'Cambio', 'Netto', 'Aliquota IVA', 'IVA', 'Lordo', 'Pagamento', 'Addebita a', 'Nota', 'File giustificativo', 'Privato', 'Carta aziendale',
			'Totale', 'Da rimborsare', 'Pagato con carta aziendale', 'Categoria', 'Numero', 'Aliquota IVA', 'misto', 'senza'],
		'en' => ['No', 'Date', 'Vendor', 'Description', 'Category', 'Currency', 'Original amount', 'Rate', 'Net', 'VAT rate', 'VAT', 'Gross', 'Payment', 'Bill to', 'Note', 'Receipt file', 'Private', 'Company card',
			'Total', 'To reimburse', 'Paid with company card', 'Category', 'Count', 'VAT rate', 'mixed', 'none'],
	];
	public const CATEGORY_LABELS = [
		'en' => ['travel' => 'Travel', 'meals' => 'Meals', 'accommodation' => 'Accommodation', 'fuel' => 'Fuel', 'parking' => 'Parking', 'office' => 'Office', 'telecom' => 'Telecom', 'mileage' => 'Mileage', 'perdiem' => 'Per diem', 'other' => 'Other'],
		'de' => ['travel' => 'Reise', 'meals' => 'Verpflegung', 'accommodation' => 'Unterkunft', 'fuel' => 'Kraftstoff', 'parking' => 'Parken', 'office' => 'Büro', 'telecom' => 'Telekommunikation', 'mileage' => 'Fahrtkosten (km)', 'perdiem' => 'Verpflegungspauschale', 'other' => 'Sonstiges'],
		'it' => ['travel' => 'Viaggio', 'meals' => 'Pasti', 'accommodation' => 'Alloggio', 'fuel' => 'Carburante', 'parking' => 'Parcheggio', 'office' => 'Ufficio', 'telecom' => 'Telefonia', 'mileage' => 'Rimborso km', 'perdiem' => 'Diaria', 'other' => 'Altro'],
	];

	public static function categoryLabel(string $key, string $lang): string {
		return (self::CATEGORY_LABELS[$lang] ?? self::CATEGORY_LABELS['en'])[$key] ?? $key;
	}

	/**
	 * CSV for Excel / LibreOffice: UTF-8 with BOM, ";" and decimal comma in German and Italian, "," and point in English, CRLF.
	 * Text cells are defused against formula injection, numbers are plain.
	 * @param array $computed ExpenseReport::compute()
	 * @param array{lang?:string,files?:array<string,string>} $meta files: line id => receipt file name in the ZIP
	 */
	public static function csv(array $computed, array $meta = []): string {
		$lang = isset(self::CSV_HEAD[$meta['lang'] ?? '']) ? (string)$meta['lang'] : 'en';
		$H = self::CSV_HEAD[$lang];
		['fmt' => $fmt, 'sep' => $sep] = self::locale($lang);
		$cur = $computed['currency'];
		$rows = [];
		$text = fn (string $v) => ['t', $v];
		$rows[] = array_map($text, [$H[0], $H[1], $H[2], $H[3], $H[4], $H[5], $H[6], $H[7], $H[8] . ' ' . $cur, $H[9], $H[10] . ' ' . $cur, $H[11] . ' ' . $cur, $H[12], $H[13], $H[14], $H[15]]);
		foreach ($computed['lines'] as $l) {
			if (!$l['ok']) {
				continue;
			}
			$vr = $l['vatSource'] === 'none' ? '' : ($l['vatBp'] === null ? $H[24] : Amounts::format($l['vatBp'], $lang, false));
			$rows[] = [['n', (string)$l['no']], ['n', $l['date']], $text($l['vendor']), $text($l['description'] !== '' ? $l['description'] : ($l['kind'] === 'mileage' ? $l['km'] . ' km' : '')),
				$text(self::categoryLabel($l['category'], $lang)), ['n', $l['currency']], ['n', $fmt($l['amount'])], ['n', $l['currency'] === $cur ? '' : self::formatRate($l['rateMicro'], $lang)],
				['n', $fmt($l['net'])], ['n', $vr], ['n', $fmt($l['vat'])], ['n', $fmt($l['gross'])], ['n', $l['payment'] === 'company' ? $H[17] : $H[16]], $text($l['billable']), $text($l['note']), $text((string)($meta['files'][$l['id']] ?? ''))];
		}
		$t = $computed['totals'];
		$rows[] = [];
		$rows[] = [['n', $H[18]], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', $cur], ['n', ''], ['n', ''], ['n', $fmt($t['net'])], ['n', ''], ['n', $fmt($t['vat'])], ['n', $fmt($t['gross'])]];
		$rows[] = [['n', $H[19]], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', $cur], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', $fmt($t['reimbursable'])]];
		$rows[] = [['n', $H[20]], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', $cur], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', ''], ['n', $fmt($t['company'])]];
		$rows[] = [];
		$rows[] = array_map($text, [$H[21], $H[22], '', '', '', $H[5], '', '', $H[8], '', $H[10], $H[11]]);
		foreach ($computed['byCategory'] as $c) {
			$rows[] = [$text(self::categoryLabel($c['key'], $lang)), ['n', (string)$c['count']], ['n', ''], ['n', ''], ['n', ''], ['n', $cur], ['n', ''], ['n', ''], ['n', $fmt($c['net'])], ['n', ''], ['n', $fmt($c['vat'])], ['n', $fmt($c['gross'])]];
		}
		$rows[] = [];
		$rows[] = array_map($text, [$H[23], $H[22], '', '', '', $H[5], '', '', $H[8], '', $H[10], $H[11]]);
		foreach ($computed['byVat'] as $v) {
			$label = $v['key'] === 'none' ? $H[25] : ($v['key'] === 'custom' ? $H[24] : Amounts::format((int)$v['bp'], $lang, false) . '%');
			$rows[] = [['n', $label], ['n', (string)$v['count']], ['n', ''], ['n', ''], ['n', ''], ['n', $cur], ['n', ''], ['n', ''], ['n', $fmt($v['net'])], ['n', ''], ['n', $fmt($v['vat'])], ['n', $fmt($v['gross'])]];
		}
		$csv = "\xEF\xBB\xBF";
		foreach ($rows as $r) {
			$csv .= implode($sep, array_map(fn ($c) => self::csvCell($c[0] === 't' ? self::safeText($c[1]) : $c[1], $sep), $r)) . "\r\n";
		}
		return $csv;
	}
}
