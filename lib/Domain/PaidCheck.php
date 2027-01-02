<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Paid?": the server side of checking bills against a bank export. The export itself is read and matched in the browser
 * (js/pf-paid-engine.js) and never arrives here. This class says what a document offers for a comparison (amount, IBAN,
 * numbers, due date, cash discount terms) and what a list of confirmed payments means for a bill. Pure functions.
 *
 * Confirmed payment: {date: Y-m-d, amount: cents > 0, kind: pay|back, of?: cents of the whole collective booking}. Nothing else of
 * a booking is ever kept: no name, no account, no purpose text.
 */
final class PaidCheck {
	public const TYPES = ['invoice', 'tax', 'medical', 'insurance', 'other', 'receipt'];
	/** most payments kept on one bill, and most bills in one request */
	public const MAX_PAYMENTS = 36;
	public const MAX_ITEMS = 300;
	private const MAX_CENTS = 100000000000;
	private const ELSEWHERE = '/bereits (?:bezahlt|beglichen)|dankend erhalten|betrag erhalten|bezahlt (?:per|mit|via|am)|(?:zahlungsart|zahlungsmethode|zahlungsweise|modalità di pagamento|payment method)\s*:?\s*(?:paypal|kreditkarte|klarna|amazon pay|apple pay|google pay|bar\b|carta di credito|contanti|credit card|cash)|già pagat[oa]|pagat[oa] (?:con|il|tramite)|paid (?:in full|by|with|on)|payment received/u';

	/**
	 * what one document offers for the comparison, or null when it is nothing that is paid
	 * @param array $d document with `base` (the built-in type)
	 */
	public static function bill(array $d, string $text): ?array {
		$cents = (int)($d['amount'] ?? 0);
		$base = (string)($d['base'] ?? $d['type']);
		if ($cents <= 0 || !in_array($base, self::TYPES, true)) {
			return null;
		}
		$role = Thread::role($d, $text);
		if ($role === 'yours') {
			return null;
		}
		$refs = [];
		foreach (Thread::refs($text, $d['invoiceNo'] ?? null) as $key => $r) {
			$refs[] = ['kind' => $r['kind'], 'key' => (string)$key];
		}
		$payment = ($d['due'] ?? null) !== null && ($d['dueKind'] ?? 'payment') === 'payment';
		return [
			'id' => $d['id'], 'name' => $d['name'], 'sender' => $d['correspondent'], 'type' => $d['type'], 'date' => $d['date'], 'due' => $payment ? $d['due'] : null,
			'amount' => $cents, 'currency' => $d['currency'] ?: 'EUR', 'invoiceNo' => $d['invoiceNo'], 'iban' => $d['iban'] === null ? null : strtoupper((string)preg_replace('/\s+/', '', $d['iban'])),
			'refs' => $refs,
			// bill: asks for money, so a missing payment is worth a word; credit: money for you; paper: may be matched, is never called open
			'kind' => $role === 'credit' ? 'credit' : ($base === 'receipt' ? 'receipt' : ($role === 'reminder' ? 'reminder' : ($base === 'invoice' || $payment ? 'bill' : 'paper'))),
			'discounts' => self::discounts($text), 'elsewhere' => preg_match(self::ELSEWHERE, Text::lower($text)) === 1,
			'paid' => (bool)$d['paid'], 'paidAt' => $d['paidAt'], 'payments' => self::stored($d['paidTx'] ?? null),
			'accepted' => !empty($d['paidTx']['ok']), 'shared' => !empty($d['shared']), 'readOnly' => !empty($d['readOnly']),
		];
	}

	/**
	 * A reminder asks again for a bill that is already there: it is taken out and noted on the bill. A reminder without its bill stays and
	 * counts as the bill. @param list<array> $bills @return list<array>
	 */
	public static function foldReminders(array $bills): array {
		$first = [];
		foreach ($bills as $i => $b) {
			if ($b['kind'] === 'bill' && ($b['invoiceNo'] ?? '') !== '' && $b['invoiceNo'] !== null) {
				$first[Thread::key($b['invoiceNo'])][] = $i;
			}
		}
		$drop = [];
		foreach ($bills as $i => $b) {
			if ($b['kind'] !== 'reminder') {
				continue;
			}
			$bills[$i]['kind'] = 'bill';
			foreach ($b['refs'] as $r) {
				foreach ($first[$r['key']] ?? [] as $j) {
					if (PaymentMatcher::nameSimilarity((string)$bills[$j]['sender'], (string)$b['sender']) >= 0.85) {
						$bills[$j]['reminders'][] = $b['id'];
						$drop[$i] = true;
						break 2;
					}
				}
			}
		}
		return array_values(array_diff_key($bills, $drop));
	}

	/** "2 % Skonto innerhalb von 10 Tagen" @return list<array{permille:int,days:?int}> */
	public static function discounts(string $text): array {
		$t = (string)preg_replace('/\s+/u', ' ', Text::lower($text));
		$word = '(?:skonto|sconto|cash discount|discount|early payment)';
		$out = [];
		if (preg_match_all('/(?<![\d.,])(\d{1,2}(?:[.,]\d{1,2})?)\s?%\s*(?:\p{L}+\s+){0,2}' . $word . '|' . $word . '(?:\s+\p{L}+){0,2}\s+(\d{1,2}(?:[.,]\d{1,2})?)\s?%/u', $t, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
			foreach ($m as $x) {
				$pct = (float)str_replace(',', '.', ($x[1][0] ?? '') !== '' ? $x[1][0] : ($x[2][0] ?? '0'));
				if ($pct <= 0 || $pct > 10) {
					continue;
				}
				// the days stand in the same sentence, before or after the percentage
				$from = max(0, $x[0][1] - 90);
				$before = substr($t, $from, $x[0][1] - $from);
				$after = substr($t, $x[0][1] + strlen($x[0][0]), 90);
				$days = null;
				$re = '/(?:innerhalb(?: von)?|binnen|entro|within|bei zahlung in)\s+(\d{1,2})\s+(?:\p{L}+\s+)?(?:tage|giorn|days)/u';
				if (preg_match('/^[^.;]*?' . substr($re, 1, -2) . '/u', $after, $a) === 1) {
					$days = (int)$a[1];
				} elseif (preg_match_all($re, $before, $b) > 0) {
					$days = (int)end($b[1]);
				}
				$out[] = ['permille' => (int)round($pct * 10), 'days' => $days];
				if (count($out) >= 3) {
					break;
				}
			}
		}
		return array_values(array_unique($out, SORT_REGULAR));
	}

	/** the confirmed payments on a document; an entry of the statement match (one booking, signed amount) counts too @return list<array> */
	public static function stored(mixed $tx): array {
		if (!is_array($tx)) {
			return [];
		}
		if (is_array($tx['payments'] ?? null)) {
			try {
				return self::payments($tx['payments']);
			} catch (\InvalidArgumentException) {
				return [];
			}
		}
		if (is_string($tx['date'] ?? null) && is_int($tx['amount'] ?? null) && $tx['amount'] !== 0) {
			return [['date' => $tx['date'], 'amount' => abs($tx['amount']), 'kind' => 'pay']];
		}
		return [];
	}

	/** checks what a client sends @return list<array{date:string,amount:int,kind:string,of?:int}> @throws \InvalidArgumentException */
	public static function payments(mixed $in): array {
		if (!is_array($in) || $in === [] || count($in) > self::MAX_PAYMENTS) {
			throw new \InvalidArgumentException('payments');
		}
		$out = [];
		foreach ($in as $p) {
			$date = is_array($p) && is_string($p['date'] ?? null) ? $p['date'] : '';
			$amount = is_array($p) ? ($p['amount'] ?? null) : null;
			if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $m) !== 1 || Dates::make((int)$m[1], (int)$m[2], (int)$m[3]) === null
				|| !is_int($amount) || $amount <= 0 || $amount > self::MAX_CENTS || !in_array($p['kind'] ?? 'pay', ['pay', 'back'], true)) {
				throw new \InvalidArgumentException('payments');
			}
			$row = ['date' => $date, 'amount' => $amount, 'kind' => $p['kind'] ?? 'pay'];
			if (isset($p['of'])) {
				if (!is_int($p['of']) || $p['of'] <= 0 || $p['of'] > self::MAX_CENTS) {
					throw new \InvalidArgumentException('payments');
				}
				$row['of'] = $p['of'];
			}
			$out[] = $row;
		}
		usort($out, static fn ($a, $b) => [$a['date'], $a['kind'] === 'pay' ? 0 : 1] <=> [$b['date'], $b['kind'] === 'pay' ? 0 : 1]);
		return $out;
	}

	/** known payments plus new ones; the same booking in a second export counts once, two equal bookings of one day stay two @return list<array> */
	public static function merge(array $old, array $new): array {
		$key = static fn (array $p): string => $p['date'] . '|' . $p['amount'] . '|' . $p['kind'];
		$have = array_count_values(array_map($key, $old));
		$out = $old;
		foreach ($new as $p) {
			$k = $key($p);
			if (($have[$k] ?? 0) > 0) {
				$have[$k]--;
				continue;
			}
			$out[] = $p;
		}
		return self::payments(array_slice($out, -self::MAX_PAYMENTS));
	}

	/**
	 * what the payments mean for the bill
	 * @param bool $ok the user says the amount is fine as it is (cash discount, rounding)
	 * @return array{state:string,paid:bool,paidAt:?string,net:int,diff:int,late:int} state: paid | accepted | short | over | twice | returned
	 */
	public static function settle(int $amount, array $payments, bool $ok, ?string $due): array {
		$net = 0;
		$paidAt = null;
		$full = 0;
		foreach ($payments as $p) {
			$was = $net;
			$net += $p['kind'] === 'back' ? -$p['amount'] : $p['amount'];
			if ($p['amount'] === $amount) {
				$full += $p['kind'] === 'back' ? -1 : 1;
			}
			if ($p['kind'] === 'pay' && $was < $amount && ($net >= $amount || $ok)) {
				$paidAt = $p['date'];
			}
		}
		if ($net <= 0) {
			return ['state' => 'returned', 'paid' => false, 'paidAt' => null, 'net' => $net, 'diff' => $net - $amount, 'late' => 0];
		}
		$state = $net === $amount ? 'paid' : ($net < $amount ? ($ok ? 'accepted' : 'short') : ($full >= 2 ? 'twice' : ($ok ? 'accepted' : 'over')));
		$paid = $state !== 'short';
		return ['state' => $state, 'paid' => $paid, 'paidAt' => $paid ? $paidAt : null, 'net' => $net, 'diff' => $net - $amount, 'late' => $paid ? self::late($paidAt, $due) : 0];
	}

	/** days a booking is behind the due date; a due date on a weekend moves to Monday */
	public static function late(?string $paidAt, ?string $due): int {
		if ($paidAt === null || $due === null) {
			return 0;
		}
		$day = (int)gmdate('N', (int)strtotime($due . ' 12:00:00 UTC'));
		$last = $day >= 6 ? Dates::addDays($due, 8 - $day) : $due;
		return $paidAt <= $last ? 0 : Dates::diffDays($due, $paidAt);
	}
}
