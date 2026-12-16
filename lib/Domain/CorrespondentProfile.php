<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Everything the archive knows about one correspondent (spend, payment behaviour, IBANs, deadlines, price changes)
 * and suggestions for correspondents that are probably the same company. Pure; amounts are integer cents.
 * Suggestions are never applied automatically: every candidate carries autoMerge:false.
 */
final class CorrespondentProfile {
	/** single tokens (after folding) that are legal forms; stripped from the END of a name only */
	private const LEGAL = ['gmbh' => 'GmbH', 'mbh' => 'mbH', 'ag' => 'AG', 'kg' => 'KG', 'ohg' => 'OHG', 'ug' => 'UG', 'haftungsbeschraenkt' => '', 'se' => 'SE', 'ev' => 'e.V.', 'eg' => 'eG',
		'gbr' => 'GbR', 'srl' => 'S.r.l.', 'srls' => 'S.r.l.s.', 'spa' => 'S.p.A.', 'sas' => 'S.a.S.', 'snc' => 'S.n.c.', 'ltd' => 'Ltd', 'limited' => 'Ltd', 'inc' => 'Inc', 'incorporated' => 'Inc',
		'llc' => 'LLC', 'plc' => 'PLC', 'corp' => 'Corp', 'corporation' => 'Corp', 'co' => 'Co.', 'bv' => 'B.V.', 'nv' => 'N.V.', 'sa' => 'S.A.', 'sarl' => 'S.A.R.L.', 'oy' => 'Oy', 'ab' => 'AB',
		'kft' => 'Kft', 'pty' => 'Pty', 'spzoo' => 'Sp. z o.o.'];
	public const LEVELS = ['high' => 0.9, 'medium' => 0.75, 'low' => 0.55];

	/**
	 * Normalised identity of a name.
	 * @return array{display:string,key:string,tokens:list<string>,legalForm:?string,legalKey:string}
	 *   key: folded name without legal form ("Müller GmbH & Co. KG" -> "mueller"); German umlauts read as ae/oe/ue, other accents dropped.
	 */
	public static function identity(string $name): array {
		$display = trim((string)preg_replace('/\s+/u', ' ', $name));
		$s = mb_strtolower($display, 'UTF-8');
		$s = strtr($s, ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss', 'à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e',
			'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i', 'ñ' => 'n', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ø' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ý' => 'y', 'ÿ' => 'y',
			'š' => 's', 'ž' => 'z', 'č' => 'c', 'ł' => 'l', 'œ' => 'oe', 'æ' => 'ae']);
		$s = (string)preg_replace('/sp\.?\s?z\s?o\.?\s?o\.?/u', ' spzoo ', $s);
		// "s.r.l." -> "srl", "e.v." -> "ev"
		$s = (string)preg_replace_callback('/(?<![\p{L}\p{N}])(?:\p{L}\.){2,}\p{L}?(?![\p{L}])/u', static fn ($m) => str_replace('.', '', $m[0]), $s);
		$s = str_replace('&', ' ', $s);
		$s = trim((string)preg_replace('/[^a-z0-9]+/', ' ', $s));
		$tokens = $s === '' ? [] : explode(' ', $s);
		$legal = [];
		while (count($tokens) > 1 && isset(self::LEGAL[$tokens[count($tokens) - 1]])) {
			array_unshift($legal, array_pop($tokens));
		}
		if ($legal !== [] && count($tokens) > 1 && in_array($tokens[count($tokens) - 1], ['und', 'and', 'et', 'e'], true)) {
			array_pop($tokens);
		}
		return ['display' => $display, 'key' => implode(' ', $tokens), 'tokens' => $tokens, 'legalForm' => $legal === [] ? null : self::legalDisplay($legal), 'legalKey' => self::legalKey($legal)];
	}

	/** comparable form: synonyms (Ltd/Limited, Inc/Incorporated, Corp/Corporation) are the same */
	private static function legalKey(array $legal): string {
		return implode(' ', array_filter(array_map(static fn ($t) => isset(self::LEGAL[$t]) ? preg_replace('/[^a-z]/', '', strtolower(self::LEGAL[$t])) : $t, $legal), static fn ($x) => $x !== ''));
	}

	private static function legalDisplay(array $legal): string {
		if ($legal === ['gmbh', 'co', 'kg']) {
			return 'GmbH & Co. KG';
		}
		return trim(implode(' ', array_filter(array_map(static fn ($t) => self::LEGAL[$t] ?? $t, $legal), static fn ($x) => $x !== '')));
	}

	/**
	 * @param list<array> $docs document records (Store::doc shape); documents of other correspondents are ignored
	 * @param array{today?:string,months?:int,strict?:bool,priceChangePct?:float} $options strict: exact name instead of identity key
	 */
	public static function build(string $name, array $docs, array $options = []): array {
		$today = (string)($options['today'] ?? gmdate('Y-m-d'));
		$months = max(3, min(36, (int)($options['months'] ?? 12)));
		$pct = (float)($options['priceChangePct'] ?? 3.0);
		$id = self::identity($name);
		$mine = [];
		$aliases = [];
		foreach ($docs as $d) {
			$c = (string)($d['correspondent'] ?? '');
			if ($c === '') {
				continue;
			}
			$hit = !empty($options['strict']) ? $c === $name : self::identity($c)['key'] === $id['key'];
			if ($hit) {
				$mine[] = $d;
				$aliases[$c] = ($aliases[$c] ?? 0) + 1;
			}
		}
		arsort($aliases);
		$dates = array_values(array_filter(array_map(static fn ($d) => $d['date'] ?? null, $mine)));
		sort($dates);
		$byType = [];
		foreach ($mine as $d) {
			$t = (string)($d['type'] ?? 'other');
			$byType[$t] = ($byType[$t] ?? 0) + 1;
		}
		arsort($byType);

		return [
			'name' => $name, 'identity' => $id, 'aliases' => array_keys($aliases), 'docCount' => count($mine),
			'first' => $dates[0] ?? null, 'last' => $dates === [] ? null : $dates[count($dates) - 1], 'byType' => $byType,
			'spend' => self::spend($mine, $today, $months, CustomTypes::spendingTypes(CustomTypes::normalize($options['customTypes'] ?? []))),
			'payment' => self::payment($mine),
			'ibans' => self::ibans($mine),
			'deadlines' => self::deadlines($mine, $today),
			'invoices' => self::invoices($mine, $pct),
		];
	}

	/** @return array{currency:?string,total:int,byYear:array<string,int>,byMonth:array<string,int>,trend:list<array>,direction:string,yearOverYear:?array,otherCurrencies:int} */
	private static function spend(array $docs, string $today, int $months, array $spendingTypes = DocTypes::SPENDING): array {
		$rows = [];
		foreach ($docs as $d) {
			if (in_array($d['type'] ?? '', $spendingTypes, true) && is_int($d['amount'] ?? null) && $d['amount'] > 0 && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($d['date'] ?? '')) === 1) {
				$rows[] = [(string)($d['currency'] ?? 'EUR'), $d['date'], (int)$d['amount']];
			}
		}
		$cur = null;
		if ($rows !== []) {
			$cc = array_count_values(array_column($rows, 0));
			ksort($cc);
			arsort($cc);
			$cur = (string)array_key_first($cc);
		}
		$byYear = [];
		$byMonth = [];
		$other = 0;
		foreach ($rows as [$c, $date, $amt]) {
			if ($c !== $cur) {
				$other++;
				continue;
			}
			$byYear[substr($date, 0, 4)] = ($byYear[substr($date, 0, 4)] ?? 0) + $amt;
			$byMonth[substr($date, 0, 7)] = ($byMonth[substr($date, 0, 7)] ?? 0) + $amt;
		}
		ksort($byYear);
		ksort($byMonth);
		$counts = [];
		foreach ($rows as [$c, $date]) {
			if ($c === $cur) {
				$counts[substr($date, 0, 7)] = ($counts[substr($date, 0, 7)] ?? 0) + 1;
			}
		}
		$trend = [];
		$m = substr($today, 0, 7);
		for ($i = $months - 1; $i >= 0; $i--) {
			$k = substr(Dates::addMonths($m . '-01', -$i), 0, 7);
			$trend[] = ['month' => $k, 'total' => $byMonth[$k] ?? 0, 'count' => $counts[$k] ?? 0];
		}
		$half = intdiv($months, 2);
		$a = array_sum(array_column(array_slice($trend, 0, $months - $half), 'total'));
		$b = array_sum(array_column(array_slice($trend, $months - $half), 'total'));
		// compare per month so an odd window is not biased
		$a /= max(1, $months - $half);
		$b /= max(1, $half);
		$dir = $a == 0 && $b == 0 ? 'none' : ($b > $a * 1.1 ? 'up' : ($b < $a * 0.9 ? 'down' : 'flat'));
		$yoy = null;
		$years = array_keys($byYear);
		if (count($years) >= 2) {
			$y = (string)end($years);
			$p = (string)((int)$y - 1);
			if (isset($byYear[$p])) {
				$yoy = ['year' => (int)$y, 'total' => $byYear[$y], 'previous' => $byYear[$p], 'pct' => round(($byYear[$y] - $byYear[$p]) / $byYear[$p] * 100, 1)];
			}
		}
		return ['currency' => $cur, 'total' => array_sum($byYear), 'byYear' => $byYear, 'byMonth' => $byMonth, 'trend' => $trend, 'direction' => $dir, 'yearOverYear' => $yoy, 'otherCurrencies' => $other];
	}

	/** @return array{samples:int,avgDelayDays:?float,medianDelayDays:?float,lateCount:int,onTimeRate:?float,maxDelayDays:?int} delay = paid date minus due date (negative = early) */
	private static function payment(array $docs): array {
		$delays = [];
		foreach ($docs as $d) {
			$due = (string)($d['due'] ?? '');
			$paid = (string)($d['paidAt'] ?? '');
			if (!empty($d['paid']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $due) === 1 && preg_match('/^\d{4}-\d{2}-\d{2}/', $paid) === 1) {
				$delays[] = Dates::diffDays($due, substr($paid, 0, 10));
			}
		}
		if ($delays === []) {
			return ['samples' => 0, 'avgDelayDays' => null, 'medianDelayDays' => null, 'lateCount' => 0, 'onTimeRate' => null, 'maxDelayDays' => null];
		}
		$late = count(array_filter($delays, static fn ($x) => $x > 0));
		return ['samples' => count($delays), 'avgDelayDays' => round(array_sum($delays) / count($delays), 1), 'medianDelayDays' => self::median($delays),
			'lateCount' => $late, 'onTimeRate' => round(1 - $late / count($delays), 3), 'maxDelayDays' => max($delays)];
	}

	/** @return list<array{iban:string,count:int,last:?string}> most used first */
	private static function ibans(array $docs): array {
		$m = [];
		foreach ($docs as $d) {
			$i = strtoupper((string)preg_replace('/\s+/', '', (string)($d['iban'] ?? '')));
			if ($i === '') {
				continue;
			}
			$m[$i] ??= ['iban' => $i, 'count' => 0, 'last' => null];
			$m[$i]['count']++;
			$dt = $d['date'] ?? null;
			if ($dt !== null && ($m[$i]['last'] === null || $dt > $m[$i]['last'])) {
				$m[$i]['last'] = $dt;
			}
		}
		$l = array_values($m);
		usort($l, static fn ($a, $b) => $b['count'] <=> $a['count'] ?: strcmp($a['iban'], $b['iban']));
		return $l;
	}

	/** @return array{last:?array,next:?array,overdue:list<array>} last = latest due date up to today; next = earliest open one from today; overdue = open and past */
	private static function deadlines(array $docs, string $today): array {
		$last = null;
		$next = null;
		$over = [];
		foreach ($docs as $d) {
			$due = (string)($d['due'] ?? '');
			if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $due) !== 1) {
				continue;
			}
			$e = ['date' => $due, 'docId' => $d['id'] ?? null, 'amount' => $d['amount'] ?? null, 'paid' => !empty($d['paid'])];
			if ($due <= $today && ($last === null || $due > $last['date'])) {
				$last = $e;
			}
			if (empty($d['paid'])) {
				if ($due >= $today && ($next === null || $due < $next['date'])) {
					$next = $e + ['daysLeft' => Dates::diffDays($today, $due)];
				}
				if ($due < $today) {
					$over[] = $e + ['daysOverdue' => Dates::diffDays($due, $today)];
				}
			}
		}
		usort($over, static fn ($a, $b) => strcmp($a['date'], $b['date']));
		return ['last' => $last, 'next' => $next, 'overdue' => $over];
	}

	/**
	 * Invoice amounts and price change: the last step in the series (>= pct % and >= 1.00) counts when the three amounts before
	 * it agree within pct % and everything after stays within pct % of the new level.
	 * @return array{count:int,avgAmount:?int,medianAmount:?int,min:?int,max:?int,last:?array,priceChange:?array}
	 */
	private static function invoices(array $docs, float $pct): array {
		$rows = [];
		foreach ($docs as $d) {
			if (in_array($d['type'] ?? '', ['invoice', 'insurance'], true) && is_int($d['amount'] ?? null) && $d['amount'] > 0 && !empty($d['date'])) {
				$rows[] = ['date' => (string)$d['date'], 'amount' => (int)$d['amount'], 'id' => $d['id'] ?? null];
			}
		}
		usort($rows, static fn ($a, $b) => strcmp($a['date'], $b['date']) ?: ($a['id'] <=> $b['id']));
		if ($rows === []) {
			return ['count' => 0, 'avgAmount' => null, 'medianAmount' => null, 'min' => null, 'max' => null, 'last' => null, 'priceChange' => null];
		}
		$am = array_column($rows, 'amount');
		$within = static fn (int $x, int $y) => abs($x - $y) <= $y * $pct / 100;
		$change = null;
		for ($i = count($am) - 1; $i >= 2; $i--) {
			$prev = $am[$i - 1];
			if (abs($am[$i] - $prev) < max(100, $prev * $pct / 100) || !$within($am[$i - 2], $prev)) {
				continue;
			}
			$stable = true;
			for ($j = $i + 1; $j < count($am); $j++) {
				$stable = $stable && $within($am[$j], $am[$i]);
			}
			if ($stable) {
				$change = ['from' => $prev, 'to' => $am[$i], 'deltaCents' => $am[$i] - $prev, 'pct' => round(($am[$i] - $prev) / $prev * 100, 1), 'since' => $rows[$i]['date'], 'docsAtNewLevel' => count($am) - $i];
			}
			break;
		}
		$last = $rows[count($rows) - 1];
		return ['count' => count($am), 'avgAmount' => (int)round(array_sum($am) / count($am)), 'medianAmount' => (int)round(self::median($am)), 'min' => min($am), 'max' => max($am),
			'last' => ['date' => $last['date'], 'amount' => $last['amount'], 'docId' => $last['id']], 'priceChange' => $change];
	}

	private static function median(array $v): float {
		sort($v);
		$n = count($v);
		return $n % 2 === 1 ? (float)$v[intdiv($n, 2)] : ($v[$n / 2 - 1] + $v[$n / 2]) / 2;
	}

	// ---- merge suggestions -------------------------------------------------------------------------------------

	/**
	 * Pairs of names that may be the same company, most likely first. Never merges anything.
	 * Confidence = 0.5*soft + 0.3*base + 0.2*tokenScore (see docs/dev/archive-domain.md); same key and same legal form = 0.99.
	 * @param list<string> $names
	 * @param array<string,int> $counts documents per name
	 * @param array{min?:float,limit?:int} $options
	 * @return list<array{a:string,b:string,canonical:string,other:string,confidence:float,level:string,reason:string,legalFormConflict:bool,autoMerge:bool,signals:array}>
	 */
	public static function mergeCandidates(array $names, array $counts = [], array $options = []): array {
		$min = (float)($options['min'] ?? self::LEVELS['low']);
		$names = array_slice(array_values(array_unique(array_filter(array_map('trim', $names), static fn ($n) => $n !== ''))), 0, 300);
		$ids = array_map([self::class, 'identity'], $names);
		$out = [];
		for ($i = 0, $n = count($names); $i < $n; $i++) {
			for ($j = $i + 1; $j < $n; $j++) {
				$r = self::compare($ids[$i], $ids[$j]);
				if ($r === null || $r['confidence'] < $min) {
					continue;
				}
				[$canon, $other] = self::canonical($names[$i], $names[$j], $ids[$i], $ids[$j], $counts);
				$out[] = ['a' => $names[$i], 'b' => $names[$j], 'canonical' => $canon, 'other' => $other, 'confidence' => $r['confidence'], 'level' => self::level($r['confidence']),
					'reason' => $r['reason'], 'legalFormConflict' => $r['legalFormConflict'], 'autoMerge' => false, 'signals' => $r['signals']];
			}
		}
		usort($out, static fn ($x, $y) => $y['confidence'] <=> $x['confidence'] ?: strcmp($x['a'] . '|' . $x['b'], $y['a'] . '|' . $y['b']));
		return isset($options['limit']) ? array_slice($out, 0, (int)$options['limit']) : $out;
	}

	private static function level(float $c): string {
		return $c >= self::LEVELS['high'] ? 'high' : ($c >= self::LEVELS['medium'] ? 'medium' : 'low');
	}

	/** @return array{confidence:float,reason:string,legalFormConflict:bool,signals:array}|null */
	private static function compare(array $a, array $b): ?array {
		if ($a['key'] === '' || $b['key'] === '') {
			return null;
		}
		$sa = $a['tokens'];
		$sb = $b['tokens'];
		sort($sa);
		sort($sb);
		$sameLegal = $a['legalKey'] === $b['legalKey'];
		$conflict = $a['legalKey'] !== '' && $b['legalKey'] !== '' && !$sameLegal;
		$sig = ['jw' => 1.0, 'tokenSet' => 1.0, 'soft' => 1.0];
		if ($sa === $sb) {
			if ($sameLegal) {
				$same = $a['key'] === $b['key'];
				return ['confidence' => $same ? 0.99 : 0.9, 'reason' => $same ? 'same_name_ignoring_case_punctuation_legal_form' : 'same_words_reordered', 'legalFormConflict' => false, 'signals' => $sig];
			}
			if ($conflict) {
				return ['confidence' => 0.6, 'reason' => 'legal_form_differs', 'legalFormConflict' => true, 'signals' => $sig];
			}
			return ['confidence' => 0.88, 'reason' => 'legal_form_missing', 'legalFormConflict' => false, 'signals' => $sig];
		}
		// numbers that differ are different places/branches ("Hotel 1" / "Hotel 2")
		$na = array_filter($sa, 'ctype_digit');
		$nb = array_filter($sb, 'ctype_digit');
		if ($na !== $nb) {
			return null;
		}
		$jw = max(self::jaroWinkler($a['key'], $b['key']), self::jaroWinkler(implode(' ', $sa), implode(' ', $sb)));
		$inter = count(array_intersect($sa, $sb));
		$union = count(array_unique(array_merge($sa, $sb)));
		$jac = $union > 0 ? $inter / $union : 0.0;
		$contain = $inter / max(1, min(count($sa), count($sb)));
		$tokenScore = 0.5 * $jac + 0.5 * $contain;
		$soft = min(self::softTokens($sa, $sb), self::softTokens($sb, $sa));
		$conf = 0.5 * $soft + 0.3 * $jw + 0.2 * $tokenScore;
		if ($conflict) {
			$conf *= 0.9;
		}
		$conf = round(min(0.89, $conf), 3);
		$reason = $inter === 0 ? 'similar_spelling' : ($contain >= 1.0 ? 'one_name_contains_the_other' : 'shared_words');
		return ['confidence' => $conf, 'reason' => $reason, 'legalFormConflict' => $conflict, 'signals' => ['jw' => round($jw, 3), 'tokenSet' => round($tokenScore, 3), 'soft' => round($soft, 3)]];
	}

	/** mean over the tokens of $x of the best Jaro-Winkler match among the tokens of $y */
	private static function softTokens(array $x, array $y): float {
		$sum = 0.0;
		foreach ($x as $t) {
			$b = 0.0;
			foreach ($y as $u) {
				$b = max($b, self::jaroWinkler($t, $u));
			}
			$sum += $b;
		}
		return $x === [] ? 0.0 : $sum / count($x);
	}

	/** most used wins, then the one that spells out a legal form, then the longer, then alphabetical @return array{string,string} */
	private static function canonical(string $a, string $b, array $ia, array $ib, array $counts): array {
		$ca = (int)($counts[$a] ?? 0);
		$cb = (int)($counts[$b] ?? 0);
		if ($ca !== $cb) {
			return $ca > $cb ? [$a, $b] : [$b, $a];
		}
		$la = $ia['legalKey'] !== '';
		$lb = $ib['legalKey'] !== '';
		if ($la !== $lb) {
			return $la ? [$a, $b] : [$b, $a];
		}
		$la = mb_strlen($a);
		$lb = mb_strlen($b);
		if ($la !== $lb) {
			return $la > $lb ? [$a, $b] : [$b, $a];
		}
		return strcmp($a, $b) <= 0 ? [$a, $b] : [$b, $a];
	}

	public static function jaroWinkler(string $a, string $b): float {
		if ($a === $b) {
			return 1.0;
		}
		$x = preg_split('//u', $a, -1, PREG_SPLIT_NO_EMPTY) ?: [];
		$y = preg_split('//u', $b, -1, PREG_SPLIT_NO_EMPTY) ?: [];
		$nx = count($x);
		$ny = count($y);
		if ($nx === 0 || $ny === 0) {
			return 0.0;
		}
		$range = max(0, intdiv(max($nx, $ny), 2) - 1);
		$mx = array_fill(0, $nx, false);
		$my = array_fill(0, $ny, false);
		$m = 0;
		for ($i = 0; $i < $nx; $i++) {
			for ($j = max(0, $i - $range), $end = min($ny - 1, $i + $range); $j <= $end; $j++) {
				if (!$my[$j] && $x[$i] === $y[$j]) {
					$mx[$i] = $my[$j] = true;
					$m++;
					break;
				}
			}
		}
		if ($m === 0) {
			return 0.0;
		}
		$t = 0;
		$k = 0;
		for ($i = 0; $i < $nx; $i++) {
			if ($mx[$i]) {
				while (!$my[$k]) {
					$k++;
				}
				if ($x[$i] !== $y[$k]) {
					$t++;
				}
				$k++;
			}
		}
		$jaro = ($m / $nx + $m / $ny + ($m - $t / 2) / $m) / 3;
		$p = 0;
		while ($p < 4 && $p < $nx && $p < $ny && $x[$p] === $y[$p]) {
			$p++;
		}
		return $jaro > 0.7 ? $jaro + $p * 0.1 * (1 - $jaro) : $jaro;
	}
}
