<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Matches bank transactions (BankStatement) to open invoices. Every pair gets a score from independent signals
 * (exact amount, invoice number in the booking text, IBAN, fuzzy payee name, booking date near the due date); the
 * assignment is one-to-one, greedy by score, and pairs whose best alternative is just as good are left for the user.
 * Each match carries a confidence level and the reasons, so the UI can explain it ("same amount · invoice no. in
 * reference · same IBAN").
 */
final class PaymentMatcher {
	public const W_AMOUNT = 0.40;
	public const W_AMOUNT_CLOSE = 0.15;
	public const W_NUMBER = 0.35;
	public const W_NUMBER_PART = 0.20;
	public const W_IBAN = 0.25;
	public const W_NAME = 0.20;
	public const W_DATE = 0.10;
	public const W_NAME_MISMATCH = 0.15;

	public const DEFAULTS = [
		'minScore' => 0.5,      // below: not proposed
		'ambiguityMargin' => 0.05, // best alternative closer than this -> ambiguous unless the score is high
		'closeCents' => 200,     // "almost the amount" (bank fees, rounding) up to 2,00 ...
		'closePercent' => 0.03,  // ... or 3 % (cash discount / Skonto)
		'daysBefore' => 10,      // booking may be this many days before the invoice date
		'daysAfterDue' => 60,    // window after the due date that still earns the date bonus
	];

	/**
	 * @param list<array> $transactions BankStatement transactions {date, amount (signed cents), currency?, counterparty?, iban?, reference?, text?}
	 * @param list<array> $invoices {id, amount (cents, positive), currency?, invoiceNumber? (or invoiceNo), correspondent?, iban?, dueDate? (or due), date?, direction? 'payable'|'receivable'}
	 * @return array{matches:list<array>,ambiguous:list<array>,unmatchedTransactions:list<int>,unmatchedInvoices:list<int|string>}
	 *   match: {invoiceId, tx (index), transaction, score, confidence: high|medium|low, reasons: list<{code,weight,detail?}>}
	 */
	public static function match(array $transactions, array $invoices, array $options = []): array {
		$o = $options + self::DEFAULTS;
		$pairs = [];
		foreach ($transactions as $ti => $tx) {
			foreach ($invoices as $inv) {
				$s = self::score($tx, $inv, $o);
				if ($s !== null && $s['score'] >= $o['minScore']) {
					$pairs[] = ['tx' => $ti, 'inv' => $inv['id']] + $s;
				}
			}
		}
		// strongest first; equal scores: the booking closest to the due date
		usort($pairs, fn ($a, $b) => $b['score'] <=> $a['score'] ?: $a['dateDistance'] <=> $b['dateDistance'] ?: $a['tx'] <=> $b['tx']);
		$usedTx = [];
		$usedInv = [];
		$matches = [];
		$ambiguous = [];
		foreach ($pairs as $p) {
			if (isset($usedTx[$p['tx']]) || isset($usedInv[$p['inv']])) {
				continue;
			}
			// another still-free pair sharing this transaction or invoice that scores almost the same?
			$rivals = array_values(array_filter($pairs, fn ($q) => $q !== $p && !isset($usedTx[$q['tx']]) && !isset($usedInv[$q['inv']])
				&& ($q['tx'] === $p['tx'] || $q['inv'] === $p['inv']) && $p['score'] - $q['score'] < $o['ambiguityMargin']));
			if ($rivals !== [] && $p['score'] < 0.8) {
				$ambiguous[] = ['tx' => $p['tx'], 'candidates' => array_values(array_unique(array_merge([$p['inv']], array_column($rivals, 'inv')), SORT_REGULAR)), 'score' => $p['score']];
				$usedTx[$p['tx']] = true;
				foreach ($rivals as $r) {
					if ($r['tx'] !== $p['tx']) {
						$usedTx[$r['tx']] = true;
					}
				}
				continue;
			}
			$usedTx[$p['tx']] = true;
			$usedInv[$p['inv']] = true;
			$matches[] = ['invoiceId' => $p['inv'], 'tx' => $p['tx'], 'transaction' => $transactions[$p['tx']], 'score' => round($p['score'], 3),
				'confidence' => $p['score'] >= 0.8 ? 'high' : ($p['score'] >= 0.6 ? 'medium' : 'low'), 'reasons' => $p['reasons']];
		}
		$unTx = array_values(array_diff(array_keys($transactions), array_column($matches, 'tx')));
		$matched = array_column($matches, 'invoiceId');
		$unInv = array_values(array_map(fn ($i) => $i['id'], array_filter($invoices, fn ($i) => !in_array($i['id'], $matched, true))));
		return ['matches' => $matches, 'ambiguous' => $ambiguous, 'unmatchedTransactions' => $unTx, 'unmatchedInvoices' => $unInv];
	}

	/**
	 * Score one pair; null when it can never match (wrong direction or currency, neither amount nor invoice number fit, paid before issued).
	 * @return ?array{score:float,reasons:list<array>,dateDistance:int}
	 */
	public static function score(array $tx, array $inv, array $options = []): ?array {
		$o = $options + self::DEFAULTS;
		$receivable = ($inv['direction'] ?? 'payable') === 'receivable';
		$txAmount = (int)($tx['amount'] ?? 0);
		if ($txAmount === 0 || ($receivable ? $txAmount < 0 : $txAmount > 0)) {
			return null;
		}
		$cur = strtoupper((string)($inv['currency'] ?? '')) ?: 'EUR';
		if (strtoupper((string)($tx['currency'] ?? 'EUR')) !== $cur) {
			return null;
		}
		$paid = abs($txAmount);
		$due = $inv['amount'] ?? null;
		$reasons = [];
		$score = 0.0;
		if ($due !== null && (int)$due === $paid) {
			$score += self::W_AMOUNT;
			$reasons[] = ['code' => 'amount', 'weight' => self::W_AMOUNT];
		} elseif ($due !== null && $due > 0 && $paid < $due && ($due - $paid <= $o['closeCents'] || ($due - $paid) / $due <= $o['closePercent'])) {
			$score += self::W_AMOUNT_CLOSE;
			$reasons[] = ['code' => 'amount_close', 'weight' => self::W_AMOUNT_CLOSE, 'detail' => $paid - (int)$due];
		}
		$haystack = trim(($tx['reference'] ?? '') . ' ' . ($tx['text'] ?? '') . ' ' . ($tx['counterparty'] ?? ''));
		$num = self::numberMatch((string)($inv['invoiceNumber'] ?? $inv['invoiceNo'] ?? ''), $haystack);
		if ($num === 'full') {
			$score += self::W_NUMBER;
			$reasons[] = ['code' => 'invoice_number', 'weight' => self::W_NUMBER];
		} elseif ($num === 'partial') {
			$score += self::W_NUMBER_PART;
			$reasons[] = ['code' => 'invoice_number_partial', 'weight' => self::W_NUMBER_PART];
		}
		// neither the amount (or almost) nor the invoice number: never a match on name/IBAN alone (regular payments to the same payee)
		if ($reasons === [] || ($reasons[0]['code'] !== 'amount' && $reasons[0]['code'] !== 'amount_close' && $num !== 'full')) {
			return null;
		}
		$invIban = strtoupper((string)preg_replace('/\s+/', '', (string)($inv['iban'] ?? '')));
		$txIban = strtoupper((string)preg_replace('/\s+/', '', (string)($tx['iban'] ?? '')));
		if ($invIban !== '' && $txIban !== '' && $invIban === $txIban) {
			$score += self::W_IBAN;
			$reasons[] = ['code' => 'iban', 'weight' => self::W_IBAN];
		}
		$name = (string)($inv['correspondent'] ?? '');
		if ($name !== '') {
			$sim = self::nameSimilarity($name, (string)($tx['counterparty'] ?? ''), (string)($tx['text'] ?? ''));
			if ($sim >= 0.85) {
				$w = round(self::W_NAME * $sim, 3);
				$score += $w;
				$reasons[] = ['code' => 'name', 'weight' => $w, 'detail' => round($sim, 2)];
			} elseif ($sim >= 0.7) {
				$score += self::W_NAME / 2;
				$reasons[] = ['code' => 'name_similar', 'weight' => self::W_NAME / 2, 'detail' => round($sim, 2)];
			} elseif ($sim < 0.6 && trim((string)($tx['counterparty'] ?? '')) !== '') {
				// a clearly different payee: amount and date alone must not win
				$score -= self::W_NAME_MISMATCH;
				$reasons[] = ['code' => 'name_mismatch', 'weight' => -self::W_NAME_MISMATCH, 'detail' => round($sim, 2)];
			}
		}
		$date = (string)($tx['date'] ?? '');
		$dist = 9999;
		if ($date !== '' && !empty($inv['date']) && Dates::diffDays((string)$inv['date'], $date) < -$o['daysBefore']) {
			return null; // paid long before the invoice was written
		}
		$dueDate = (string)($inv['dueDate'] ?? $inv['due'] ?? '');
		$ref = $dueDate !== '' ? $dueDate : (string)($inv['date'] ?? '');
		if ($date !== '' && $ref !== '') {
			$d = Dates::diffDays($ref, $date);
			$dist = abs($d);
			if ($d >= -45 && $d <= $o['daysAfterDue']) {
				$w = round(self::W_DATE * ($dist <= 7 ? 1 : 0.5), 3);
				$score += $w;
				$reasons[] = ['code' => 'date', 'weight' => $w, 'detail' => $d];
			}
		}
		return ['score' => max(0.0, min(1.0, round($score, 4))), 'reasons' => $reasons, 'dateDistance' => $dist];
	}

	/** invoice number in the booking text: 'full' (all characters, separators ignored), 'partial' (its longest digit run, >= 4), or null */
	public static function numberMatch(string $number, string $text): ?string {
		$n = strtolower((string)preg_replace('/[^a-z0-9]/i', '', $number));
		if (strlen($n) < 3 || preg_match('/\d/', $n) !== 1 || (ctype_digit($n) && strlen($n) === 4 && (int)$n >= 1990 && (int)$n <= 2100)) {
			return null;
		}
		$flat = strtolower((string)preg_replace('/[^a-z0-9]/i', '', $text));
		if (str_contains($flat, $n)) {
			// a pure number must stand alone ("117" must not match "2026117")
			if (ctype_digit($n) && strlen($n) < 6 && preg_match('/(?<!\d)' . $n . '(?!\d)/', (string)preg_replace('/(?<=\d)[\/\-.](?=\d)/', '', $text)) !== 1) {
				return null;
			}
			return 'full';
		}
		preg_match_all('/\d+/', $number, $m);
		$runs = $m[0];
		usort($runs, fn ($a, $b) => strlen($b) <=> strlen($a));
		$long = $runs[0] ?? '';
		// the year alone ("2026") says nothing
		if (strlen($long) >= 4 && !(strlen($long) === 4 && (int)$long >= 1990 && (int)$long <= 2100) && preg_match('/(?<!\d)0*' . ltrim($long, '0') . '(?!\d)/', $text) === 1) {
			return 'partial';
		}
		return null;
	}

	/** "Ditta Rossi S.r.l." vs "DITTA ROSSI SRL" -> 1.0; legal forms and accents ignored; 0..1 */
	public static function nameSimilarity(string $a, string $b, string $fallbackText = ''): float {
		$ka = self::normalizeName($a);
		if ($ka === '') {
			return 0.0;
		}
		$kb = self::normalizeName($b);
		$best = 0.0;
		if ($kb !== '') {
			if ($ka === $kb) {
				return 1.0;
			}
			$best = self::jaroWinkler($ka, $kb);
			$ta = array_values(array_filter(explode(' ', $ka), fn ($w) => strlen($w) >= 3));
			$tb = array_values(array_filter(explode(' ', $kb), fn ($w) => strlen($w) >= 3));
			if ($ta !== [] && $tb !== []) {
				$common = count(array_intersect($ta, $tb));
				// "Stadtwerke Nordhafen" vs "Stadtwerke Nordhafen Energie und Wasser": all words of the shorter name
				$best = max($best, $common / min(count($ta), count($tb)) * ($common >= 2 || min(count($ta), count($tb)) === 1 ? 0.95 : 0.8));
				// OCR typos: per-word Levenshtein
				$close = 0;
				foreach ($ta as $w) {
					foreach ($tb as $v) {
						if (abs(strlen($w) - strlen($v)) <= 2 && levenshtein($w, $v) <= max(1, intdiv(min(strlen($w), strlen($v)), 5))) {
							$close++;
							break;
						}
					}
				}
				$best = max($best, $close / max(count($ta), count($tb)) * 0.95);
			}
		}
		if ($best < 0.85 && $fallbackText !== '') {
			$fold = ' ' . self::normalizeName($fallbackText) . ' ';
			$words = array_values(array_filter(explode(' ', $ka), fn ($w) => strlen($w) >= 3));
			if ($words !== [] && count(array_filter($words, fn ($w) => str_contains($fold, ' ' . $w . ' '))) === count($words)) {
				$best = max($best, 0.9);
			}
		}
		return round($best, 4);
	}

	/** lower-case, no accents, no legal form (GmbH, AG, S.r.l., S.p.A., Ltd ...), no punctuation */
	public static function normalizeName(string $name): string {
		$k = Text::nameKey($name);
		$k = (string)preg_replace('/\b(?:e\s?k|kgaa|gmbh\s?co|und|and|the|di|de|der|die|das|snc|sas|scarl|soc\s?coop|onlus|fa|firma|ditta)\b/u', ' ', ' ' . $k . ' ');
		$k = trim((string)preg_replace('/\s+/', ' ', $k));
		// "s r l" left over from spaced abbreviations
		$k = trim((string)preg_replace('/(?:^|\s)(?:[a-z]\s){1,3}[a-z](?=\s|$)/u', ' ', ' ' . $k . ' '));
		return trim((string)preg_replace('/\s+/', ' ', $k));
	}

	public static function jaroWinkler(string $a, string $b): float {
		if ($a === $b) {
			return 1.0;
		}
		$la = strlen($a);
		$lb = strlen($b);
		if ($la === 0 || $lb === 0) {
			return 0.0;
		}
		$range = max(0, intdiv(max($la, $lb), 2) - 1);
		$ma = array_fill(0, $la, false);
		$mb = array_fill(0, $lb, false);
		$m = 0;
		for ($i = 0; $i < $la; $i++) {
			for ($j = max(0, $i - $range); $j < min($lb, $i + $range + 1); $j++) {
				if (!$mb[$j] && $a[$i] === $b[$j]) {
					$ma[$i] = $mb[$j] = true;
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
		for ($i = 0; $i < $la; $i++) {
			if ($ma[$i]) {
				while (!$mb[$k]) {
					$k++;
				}
				if ($a[$i] !== $b[$k]) {
					$t++;
				}
				$k++;
			}
		}
		$jaro = ($m / $la + $m / $lb + ($m - $t / 2) / $m) / 3;
		$prefix = 0;
		for ($i = 0; $i < min(4, $la, $lb) && $a[$i] === $b[$i]; $i++) {
			$prefix++;
		}
		return $jaro + $prefix * 0.1 * (1 - $jaro);
	}
}
