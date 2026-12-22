<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The facts that move between two versions of the same letter: amounts, unit prices, percentages, dates, periods, notice
 * period, minimum term and bank account - each with the sentence it stands in. Two facts belong together when the words
 * around them are the same; a value without a counterpart is never reported as "changed" (the text comparison shows it).
 *
 * Fact: {kind, value, cur?, unit?, raw, sentence, label, before:list<string>, after:list<string>, ord:int, at:float, period:?string}
 * value: amount = cents, rate = 1/10000 cent, percent = 1/1000 %, date = Y-m-d, period = "Y-m-d/Y-m-d", notice/term/renew = "3m", iban = IBAN
 */
final class LetterFacts {
	/** most facts taken from one text */
	private const MAX = 220;
	private const MATCH = 0.55;
	/** a sentence shown as evidence is cut around the value at this length */
	private const SENTENCE = 260;
	private const RATE = '/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,6})?)\s?(cents?|ct|€|eur|euro)\s?(?:\/|pro\s|je\s|per\s|al\s|a\s)\s?(kwh|mwh|m³|m3|smc|mc|gb|mb|min|km|liter|litro)(?![\p{L}\d])/iu';
	private const PERCENT = '/(?<![\d.,])([+\-]?\d{1,3}(?:[.,]\d{1,3})?)\s?(?:%|prozent(?!\p{L})|percent(?!\p{L})|per\s?cent(?!\p{L})|per\s?cento(?!\p{L}))/iu';
	private const DEBIT = '/lastschrift|abbuch|abgebucht|\bihr(?:em|es)?\s+(?:bank)?konto|sepa-mandat|einzug|eingezogen|addebit|(?:suo|vostro|tuo)\s+conto|your\s+(?:bank\s+)?account|direct\s+debit/iu';
	private const TERMS = '/frist|kündig|laufzeit|verläng|preavviso|disdett|durata|vincolo|rinnov|notice|\bterm\b|renew|before the end|zum ablauf|prima della scadenza/iu';
	private const WEIGHT = ['iban' => 100, 'notice' => 80, 'rate' => 70, 'amount' => 60, 'term' => 58, 'renew' => 56, 'percent' => 40, 'date' => 20, 'period' => 12];

	/** the one billing period named in this piece of text ("€/Monat", "Jahresbeitrag", "canone mensile"), null when none or more than one */
	public static function statedPeriod(string $text): ?string {
		$t = Text::lower($text);
		$t = (string)preg_replace(['/\/\s?(monat|mese|month)(?!\p{L})/u', '/\/\s?(jahr|anno|year)(?!\p{L})/u', '/\/\s?(quartal|trimestre|quarter)(?!\p{L})/u', '/(?<!\p{L})(mtl|monatl)\./u', '/(?<!\p{L})(jährl)\./u', '/(?<!\p{L})p\.\s?a\.(?!\p{L})/u',
			'/(?<!\p{L})monats(beitrag|miete|rate|abschlag|prämie|gebühr|preis|entgelt|betrag)/u', '/(?<!\p{L})(jahresgebühr|jahresentgelt|jahrespreis|jahresbetrag)/u', '/(?<!\p{L})(quartalsbeitrag|vierteljahresbeitrag)/u'],
			[' pro monat ', ' pro jahr ', ' pro quartal ', 'monatlich', 'jährlich', ' pro jahr ', 'monatlich $1', 'jährlich $1', 'pro quartal $1'], $t);
		$h = Recurrence::hints($t);
		return count($h) === 1 ? $h[0] : null;
	}

	/** @return list<string> comparable words without numbers */
	private static function tokens(string $s): array {
		$out = [];
		foreach (preg_split('/[\s\/|]+/u', str_replace("\x01", ' ', $s)) ?: [] as $w) {
			$k = TextDiff::key($w);
			if ($k !== '' && preg_match('/[a-z]/', $k) === 1 && preg_match('/\d/', $k) !== 1) {
				$out[] = $k;
			}
		}
		return $out;
	}

	private static function days(string $v): int {
		return (int)$v * ['d' => 1, 'w' => 7, 'm' => 30, 'y' => 365][substr($v, -1)];
	}

	/** every fact of a text, in reading order @return list<array> */
	public static function extract(string $text, string $currency = 'EUR'): array {
		$segs = TextDiff::segments($text);
		$n = max(1, count($segs));
		$out = [];
		$seen = [];
		foreach ($segs as $i => $seg) {
			if (preg_match('/\d/', $seg) !== 1) {
				if (preg_match(self::TERMS, $seg) !== 1) {
					continue;
				}
			}
			$found = [];
			$mask = $seg;
			$take = static function (array $f, int $pos, int $len) use (&$found, &$mask): void {
				$found[] = $f + ['pos' => $pos, 'len' => $len];
				$mask = substr($mask, 0, $pos) . str_repeat("\x01", $len) . substr($mask, $pos + $len);
			};
			foreach (Identifiers::ibans($seg) as $x) {
				$p = strpos($seg, $x['raw']);
				if ($p !== false) {
					$take(['kind' => 'iban', 'value' => $x['iban'], 'raw' => $x['raw'], 'debit' => preg_match(self::DEBIT, $seg) === 1], $p, strlen($x['raw']));
				}
			}
			$dates = Dates::find($mask);
			for ($k = 0; $k < count($dates); $k++) {
				$d = $dates[$k];
				$end = $d['pos'] + strlen($d['raw']);
				$next = $dates[$k + 1] ?? null;
				if ($next !== null && preg_match('/^\s*(?:-|bis(?:\s+zum)?|al|fino\s+al|to|until|through)\s*$/iu', substr($mask, $end, $next['pos'] - $end)) === 1) {
					$len = $next['pos'] + strlen($next['raw']) - $d['pos'];
					$take(['kind' => 'period', 'value' => $d['date'] . '/' . $next['date'], 'raw' => substr($seg, $d['pos'], $len)], $d['pos'], $len);
					$k++;
					continue;
				}
				$head = substr($mask, 0, $d['pos']);
				if (preg_match('/(?<!\d)(\d{1,2})\.\s?(\d{1,2})\.\s*(?:-|bis(?:\s+zum)?)\s*$/iu', $head, $m) === 1) { // 01.01. - 31.12.2026
					$from = Dates::make((int)substr($d['date'], 0, 4), (int)$m[2], (int)$m[1]);
					if ($from !== null && $from <= $d['date']) {
						$p = strlen($head) - strlen($m[0]);
						$take(['kind' => 'period', 'value' => $from . '/' . $d['date'], 'raw' => substr($seg, $p, $end - $p)], $p, $end - $p);
						continue;
					}
				}
				$take(['kind' => 'date', 'value' => $d['date'], 'raw' => $d['raw']], $d['pos'], strlen($d['raw']));
			}
			if (preg_match_all(self::RATE, $mask, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
				foreach ($mm as $m) {
					$v = (float)str_replace(',', '.', $m[1][0]) * (preg_match('/^c/i', $m[2][0]) === 1 ? 1 : 100);
					$unit = strtr(Text::lower($m[3][0]), ['m3' => 'm³', 'smc' => 'm³', 'mc' => 'm³', 'kwh' => 'kWh', 'mwh' => 'MWh', 'gb' => 'GB', 'mb' => 'MB', 'litro' => 'l', 'liter' => 'l']);
					$take(['kind' => 'rate', 'value' => (int)round($v * 10000), 'unit' => $unit, 'raw' => $m[0][0]], $m[0][1], strlen($m[0][0]));
				}
			}
			if (preg_match_all(self::PERCENT, $mask, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
				foreach ($mm as $m) {
					$take(['kind' => 'percent', 'value' => (int)round((float)str_replace(',', '.', $m[1][0]) * 1000), 'raw' => $m[0][0]], $m[0][1], strlen($m[0][0]));
				}
			}
			foreach (Amounts::find($mask) as $a) {
				$take(['kind' => 'amount', 'value' => $a['cents'], 'cur' => $a['currency'] ?? $currency, 'raw' => $a['raw']], $a['pos'], strlen($a['raw']));
			}
			foreach (Amounts::labelled($mask) as $a) {
				// without a currency sign only a number with cents after a total label counts ("Summe 412,80"); "Betrag 2026" is no money
				if (preg_match('/[.,]\d{2}$/', $a['raw']) === 1 && ($p = strpos($mask, $a['raw'], $a['pos'])) !== false) {
					$take(['kind' => 'amount', 'value' => $a['cents'], 'cur' => $a['currency'] ?? $currency, 'raw' => $a['raw']], $p, strlen($a['raw']));
				}
			}
			usort($found, static fn ($x, $y) => $x['pos'] <=> $y['pos']);
			$ord = [];
			$money = count(array_filter($found, static fn ($f) => $f['kind'] === 'amount'));
			foreach ($found as $k => $f) {
				$prevEnd = $k > 0 ? $found[$k - 1]['pos'] + $found[$k - 1]['len'] : 0;
				$end = $f['pos'] + $f['len'];
				$nextPos = $found[$k + 1]['pos'] ?? strlen($seg);
				$head = str_replace("\x01", ' ', substr($mask, 0, $f['pos']));
				$before = array_slice(self::tokens($head), -8);
				$label = self::label(substr($seg, $prevEnd, $f['pos'] - $prevEnd)) ?? self::label($head);
				if ($before === [] && $i > 0 && mb_strlen($segs[$i - 1]) <= 60 && preg_match('/\p{L}{3}/u', $segs[$i - 1]) === 1) {
					$before = array_slice(self::tokens($segs[$i - 1]), -8);
					$label ??= self::label($segs[$i - 1]);
				}
				$ord[$f['kind']] = ($ord[$f['kind']] ?? -1) + 1;
				$period = null;
				if ($f['kind'] === 'amount') {
					$period = $money === 1 ? self::statedPeriod($seg) : self::statedPeriod(substr($seg, $prevEnd, $f['pos'] - $prevEnd) . ' ' . substr($seg, $end, $nextPos - $end));
				}
				$out[] = array_diff_key($f, ['pos' => 1, 'len' => 1]) + ['sentence' => self::cut($seg, $f['pos'], $f['len']), 'label' => $label, 'before' => $before,
					'after' => array_slice(self::tokens(substr($mask, $end, $nextPos - $end)), 0, 4), 'ord' => $ord[$f['kind']], 'at' => round($i / $n, 4), 'period' => $period];
			}
			if (preg_match(self::TERMS, $seg) === 1) {
				$c = Recurrence::contractTerms($seg);
				$terms = ['notice' => $c['notice'] === null ? null : $c['notice']['n'] . $c['notice']['unit'], 'term' => $c['termMonths'] === null ? null : $c['termMonths'] . 'm', 'renew' => $c['renewMonths'] === null ? null : $c['renewMonths'] . 'm'];
				foreach ($terms as $kind => $v) {
					if ($v !== null && !isset($seen[$kind])) { // the first one written is the one that is compared
						$seen[$kind] = true;
						$out[] = ['kind' => $kind, 'value' => $v, 'raw' => '', 'sentence' => self::cut($seg, 0, 0), 'label' => null, 'before' => [], 'after' => [], 'ord' => 0, 'at' => round($i / $n, 4), 'period' => null];
					}
				}
			}
			if (count($out) >= self::MAX) {
				break;
			}
		}
		return $out;
	}

	/** the words in front of a value as a caption: "Ihr neuer Jahresbeitrag beträgt" -> as written, at most seven words */
	private static function label(string $s): ?string {
		$s = trim((string)preg_replace('/\s+/u', ' ', str_replace("\x01", ' ', $s)), " \t:;,.|-(=*");
		if (preg_match('/\p{L}{3}/u', $s) !== 1) {
			return null;
		}
		$s = trim((string)preg_replace('/(?:\s+(?:beträgt|betragen|beläuft sich auf|ist|sind|von|bis zum|bis|zum|am|vom|is|of|by|until|è|di|del|al|entro il|ammonta a|EUR|€))+$/iu', '', $s), " \t:;,.");
		$w = explode(' ', $s);
		$s = implode(' ', array_slice($w, -7));
		return mb_strlen($s) > 64 ? null : $s;
	}

	private static function cut(string $s, int $pos, int $len): string {
		if (mb_strlen($s) <= self::SENTENCE) {
			return $s;
		}
		$at = mb_strlen(substr($s, 0, $pos));
		$from = max(0, min($at - 120, mb_strlen($s) - self::SENTENCE));
		return ($from > 0 ? '… ' : '') . trim(mb_substr($s, $from, self::SENTENCE)) . ($from + self::SENTENCE < mb_strlen($s) ? ' …' : '');
	}

	private static function dice(array $a, array $b): float {
		if ($a === [] || $b === []) {
			return $a === $b ? 1.0 : 0.0;
		}
		$ca = array_count_values($a);
		$hit = 0;
		foreach (array_count_values($b) as $k => $n) {
			$hit += min($n, $ca[$k] ?? 0);
		}
		return 2 * $hit / (count($a) + count($b));
	}

	private static function likeness(array $x, array $y): float {
		if ($x['before'] === [] && $y['before'] === [] && $x['after'] === [] && $y['after'] === []) {
			return 0.0; // a number without a word next to it says nothing
		}
		$noAfter = $x['after'] === [] && $y['after'] === [];
		$s = $noAfter ? self::dice($x['before'], $y['before']) : 0.75 * self::dice($x['before'], $y['before']) + 0.25 * self::dice($x['after'], $y['after']);
		$lx = $x['before'][count($x['before']) - 1] ?? '';
		if ($lx !== '' && $lx === ($y['before'][count($y['before']) - 1] ?? '')) {
			$s += 0.1;
		}
		return $s - ($x['ord'] === $y['ord'] ? 0 : 0.2) - 0.1 * abs($x['at'] - $y['at']);
	}

	private static function sig(array $f): string {
		return $f['kind'] . '|' . ($f['cur'] ?? '') . ($f['unit'] ?? '') . '|' . implode(' ', $f['before']) . '|' . $f['ord'];
	}

	/**
	 * @param array $a older document {date?:string, amount?:int, currency?:string}
	 * @param array $b newer document
	 * @param array{ownIbans?:list<string>,knownIbans?:list<string>,rhythm?:?array{period:string,bills:int}} $opts knownIbans: accounts this sender named in documents before the new one;
	 *        rhythm: the billing period computed from the dates of the bills (only used for the total of the document)
	 * @return array{facts:list<array>,unchanged:int,iban:?array}
	 */
	public static function compare(string $old, string $new, array $a = [], array $b = [], array $opts = []): array {
		$fa = self::extract($old, (string)($a['currency'] ?? 'EUR'));
		$fb = self::extract($new, (string)($b['currency'] ?? 'EUR'));
		$cand = [];
		$countA = array_count_values(array_map([self::class, 'sig'], $fa));
		$countB = array_count_values(array_map([self::class, 'sig'], $fb));
		$byKind = [];
		foreach ($fa as $i => $x) {
			if ($x['kind'] !== 'iban') {
				$byKind[$x['kind'] . '|' . ($x['cur'] ?? $x['unit'] ?? '')][] = $i;
			}
		}
		foreach ($fb as $j => $y) {
			foreach ($byKind[$y['kind'] . '|' . ($y['cur'] ?? $y['unit'] ?? '')] ?? [] as $i) {
				$s = in_array($y['kind'], ['notice', 'term', 'renew'], true) ? 1.0 : self::likeness($fa[$i], $y);
				if ($s >= self::MATCH) {
					// of two equally good partners the unchanged one wins: rather no change than a wrong one
					$cand[] = [$s + ($fa[$i]['value'] === $y['value'] ? 0.05 : 0), -abs($fa[$i]['at'] - $y['at']), $i, $j];
				}
			}
		}
		usort($cand, static fn ($x, $y) => $y[0] <=> $x[0] ?: $y[1] <=> $x[1] ?: $x[2] <=> $y[2] ?: $x[3] <=> $y[3]);
		$doneA = [];
		$doneB = [];
		$facts = [];
		$same = 0;
		foreach ($cand as [, , $i, $j]) {
			if (isset($doneA[$i]) || isset($doneB[$j])) {
				continue;
			}
			$doneA[$i] = $doneB[$j] = true;
			$x = $fa[$i];
			$y = $fb[$j];
			if ($x['value'] === $y['value'] || (in_array($y['kind'], ['notice', 'term', 'renew'], true) && self::days($x['value']) === self::days($y['value']))) {
				$same++;
				continue;
			}
			if ($countA[self::sig($x)] !== $countB[self::sig($y)]) {
				continue; // three rows with the same words on one side and two on the other: which is which would be a guess
			}
			if ($y['kind'] === 'date' && ($x['value'] === ($a['date'] ?? '') || $y['value'] === ($b['date'] ?? ''))) {
				continue; // the date of the letter
			}
			$f = self::fact($x, $y);
			if ($y['kind'] === 'date' && !empty($a['date']) && !empty($b['date']) && abs($f['delta'] - Dates::diffDays($a['date'], $b['date'])) <= 21) {
				$f['rolled'] = true; // "payable by" moves along with every bill
			}
			$key = $f['kind'] . '|' . $f['old'] . '|' . $f['new'];
			if (isset($facts[$key])) {
				$facts[$key]['times']++;
				// the occurrence that names its period or has the better caption stands for all
				if ($facts[$key]['yearly'] === null && $f['yearly'] !== null || $facts[$key]['label'] === null && $f['label'] !== null) {
					$facts[$key] = ['times' => $facts[$key]['times']] + $f;
				}
			} else {
				$facts[$key] = $f;
			}
		}
		$facts = array_values($facts);
		$facts = self::total($facts, $fa, $fb, $a, $b, $opts['rhythm'] ?? null);
		$iban = self::iban($fa, $fb, $opts);
		if ($iban !== null) {
			$facts[] = $iban;
		}
		foreach ($facts as &$f) {
			$f['weight'] = self::WEIGHT[$f['kind']] + (!empty($f['main']) ? 30 : 0) + ($f['yearly'] !== null ? 8 : 0) - (!empty($f['rolled']) ? 10 : 0) - ($f['kind'] === 'iban' && $f['level'] !== 'warn' ? 40 : 0);
		}
		unset($f);
		usort($facts, static fn ($x, $y) => $y['weight'] <=> $x['weight'] ?: abs($y['pct'] ?? 0) <=> abs($x['pct'] ?? 0) ?: $x['atNew'] <=> $y['atNew']);
		return ['facts' => $facts, 'unchanged' => $same, 'iban' => $iban];
	}

	private static function yearly(?int $delta, ?string $period, string $basis, int $bills = 0): ?array {
		if ($delta === null || $period === null || !isset(Recurrence::PERIODS[$period])) {
			return null;
		}
		return ['cents' => $delta * Recurrence::PERIODS[$period][1], 'period' => $period, 'basis' => $basis, 'bills' => $bills];
	}

	private static function fact(array $x, array $y): array {
		$num = in_array($y['kind'], ['amount', 'rate', 'percent'], true);
		$f = [
			'kind' => $y['kind'], 'label' => $y['label'] ?? $x['label'], 'old' => $x['value'], 'new' => $y['value'], 'cur' => $y['cur'] ?? null, 'unit' => $y['unit'] ?? null,
			'delta' => $num ? $y['value'] - $x['value'] : null, 'pct' => in_array($y['kind'], ['amount', 'rate'], true) && $x['value'] > 0 ? round(100 * ($y['value'] - $x['value']) / $x['value'], 1) : null,
			'oldRaw' => $x['raw'], 'newRaw' => $y['raw'], 'oldSentence' => $x['sentence'], 'newSentence' => $y['sentence'], 'atOld' => $x['at'], 'atNew' => $y['at'], 'times' => 1, 'main' => false, 'rolled' => false, 'yearly' => null,
		];
		if (in_array($y['kind'], ['notice', 'term', 'renew'], true)) {
			$f['delta'] = self::days($y['value']) - self::days($x['value']);
		}
		if ($y['kind'] === 'date') {
			$f['delta'] = Dates::diffDays($x['value'], $y['value']);
			$f['rolled'] = self::rolled($x['value'], $y['value']);
		}
		if ($y['kind'] === 'period') {
			[$a1, $a2] = explode('/', $x['value']);
			[$b1, $b2] = explode('/', $y['value']);
			$f['rolled'] = Dates::diffDays($a1, $a2) - Dates::diffDays($b1, $b2) === 0 || (self::rolled($a1, $b1) && self::rolled($a2, $b2));
		}
		if ($y['kind'] === 'amount' && $x['period'] !== null && $x['period'] === $y['period']) {
			$f['yearly'] = self::yearly($f['delta'], $y['period'], 'stated');
		}
		return $f;
	}

	/** the same day some years later (1 January 2026 -> 1 January 2027, 28 -> 29 February) */
	private static function rolled(string $x, string $y): bool {
		$years = (int)substr($y, 0, 4) - (int)substr($x, 0, 4);
		return $years !== 0 && Dates::addMonths($x, 12 * $years) === $y || (substr($x, 5, 2) === '02' && substr($y, 5) === '02-29' && substr($x, 8) === '28');
	}

	/** the total Paperflow keeps for both documents (which the user may have corrected) leads the list */
	private static function total(array $facts, array $fa, array $fb, array $a, array $b, ?array $rhythm): array {
		$o = $a['amount'] ?? null;
		$n = $b['amount'] ?? null;
		$cur = (string)($b['currency'] ?? 'EUR');
		if ($o === null || $n === null || (int)$o === (int)$n || (string)($a['currency'] ?? 'EUR') !== $cur) {
			return $facts;
		}
		$o = (int)$o;
		$n = (int)$n;
		$hit = null;
		foreach ($facts as $k => $f) {
			if ($f['kind'] === 'amount' && $f['old'] === $o && $f['new'] === $n) {
				$hit = $k;
				break;
			}
		}
		if ($hit === null) {
			$where = static function (array $list, int $cents): ?array {
				foreach ($list as $f) {
					if ($f['kind'] === 'amount' && $f['value'] === $cents) {
						return $f;
					}
				}
				return null;
			};
			$x = $where($fa, $o);
			$y = $where($fb, $n);
			if ($x !== null && $y !== null && self::likeness($x, $y) < self::MATCH) {
				return $facts; // the total of one letter is something else than the total of the other
			}
			$none = ['raw' => '', 'sentence' => '', 'at' => 0.5, 'period' => null, 'label' => null];
			$f = self::fact(['value' => $o] + ($x ?? $none), ['kind' => 'amount', 'value' => $n, 'cur' => $cur] + ($y ?? $none));
			$f['label'] = null;
			$facts[] = $f;
			$hit = count($facts) - 1;
		}
		$facts[$hit]['main'] = true;
		$facts[$hit]['yearly'] ??= $rhythm === null ? null : self::yearly($n - $o, $rhythm['period'], 'rhythm', (int)$rhythm['bills']);
		return $facts;
	}

	/** another bank account of the same sender: level "warn" (never seen from this sender), "known" (used by it before) or "debit" (the account they take the money from) */
	private static function iban(array $fa, array $fb, array $opts): ?array {
		$own = array_flip(array_map('strval', (array)($opts['ownIbans'] ?? [])));
		$pick = static function (array $list) use ($own): array {
			$out = [];
			foreach ($list as $f) {
				if ($f['kind'] === 'iban' && !isset($own[$f['value']])) {
					$out[$f['value']] ??= $f;
				}
			}
			return $out;
		};
		$x = $pick($fa);
		$y = $pick($fb);
		$added = array_diff_key($y, $x);
		if ($x === [] || $added === []) {
			return null; // no account before: nothing to compare with
		}
		$gone = array_diff_key($x, $y);
		$known = array_flip(array_map('strval', (array)($opts['knownIbans'] ?? [])));
		$best = null;
		foreach ($added as $iban => $f) {
			$level = isset($known[$iban]) ? 'known' : ($f['debit'] ? 'debit' : 'warn');
			$rank = ['known' => 0, 'debit' => 1, 'warn' => 2][$level];
			if ($best === null || $rank > $best[0]) {
				$best = [$rank, $level, $f];
			}
		}
		$o = $gone !== [] ? array_values($gone)[0] : array_values($x)[0];
		return ['level' => $best[1], 'added' => $gone === [], 'label' => null] + self::fact(['label' => null] + $o, ['label' => null] + $best[2]);
	}
}
