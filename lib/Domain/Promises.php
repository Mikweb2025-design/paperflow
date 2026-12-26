<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Promised money": finds the sentences in letters that announce money for the reader (refund, credit balance, credit note)
 * and looks for that money in the bookings of the bank statements. Pure functions.
 *
 * Document: {id, name, correspondent, base, type, date, amount, currency, invoiceNo, shared, text}
 * Booking:  {date, amount (signed cents), currency, counterparty, reference, text, statementId, statementName}
 * Nothing is guessed: a promise needs a sentence with an amount and a currency, "arrived" needs a booking with exactly this
 * amount from this sender (or quoting a number of the letter), and "not found" is only said when the statements reach far enough.
 */
final class Promises {
	/** days Paperflow waits when the letter names no date */
	public const PATIENCE = 42;
	/** days a booking may follow the letter */
	private const WINDOW = 400;
	private const MAX_AGE = 1100;
	private const PER_DOC = 3;

	private const PROMISE = '/\bguthaben\b|\brückerstatt|\berstatt(?:en wir|ung|ungsbetrag|et\b)|wir erstatten|erstatten (?:ihnen|dir)|\brückzahlung|zurückzahlen|zurücküberweisen|überweisen wir ihnen|wir überweisen ihnen|wir überweisen [^.]{0,60}auf ihr|schreiben wir ihnen [^.]{0,40}gut|gutschrift (?:über|in höhe)|ihnen gutgeschrieben|auf ihr konto (?:überwiesen|zurück|gutgeschrieben|erstattet)'
		. '|\brimbors|(?:vi|le|ti) (?:accrediteremo|riaccrediteremo|restituiremo)|sar[àa] (?:riaccreditat|accreditat|restituit|bonificat)|(?:a|in) (?:suo|vostro) (?:credito|favore)'
		. '|\brefund(?!able)|will be (?:credited|reimbursed|paid into your)|credit balance|we (?:will )?(?:reimburse|owe you)|reimbursement of/u';
	private const NOT = '/\bkeine?n? (?:guthaben|erstattung|rückerstattung|rückzahlung)|nicht (?:erstattet|erstattungsfähig|zurückerstattet)|\bfalls\b|\bsofern\b|\bsoweit\b|\bwenn\b|\bsollten? sie\b|im falle|anspruch auf|beantragen|antrag|gutschein|prepaid|aufgeladen|aufladen|zahlen sie|bitte überweisen|bitte erstatten|gutschriftverfahren|reisekosten'
		. '|nessun rimborso|non (?:è |sono |sar[àa] )?rimbors|rimborso spese|\bqualora\b|\bin caso\b|\bse (?:il|la|lei|non|hai|ha)\b|diritto al rimborso|richiesta di rimborso'
		. '|\bno refund|not (?:be )?refund|non-refundable|\bif\b|\bunless\b|refund policy|request a refund/u';
	private const OFFSET = '/verrechn|abgezogen|compensat|detratt|dedott|storno nella prossima|prossima (?:bolletta|fattura)|nächsten (?:abschlag|rechnung)|offset against|deducted from|next (?:bill|invoice)/u';
	private const SAME_MONEY = '/\bbetrag\b|guthaben|gutschrift|erstattung|importo|credito|rimborso|\bamount\b|\bcredit\b|refund/u';
	private const CREDIT_NOTE = '/gutschrift(?!sverfahren)|stornorechnung|nota di credito|credit note/u';
	private const IN_LATER = '/guthaben|gutschrift|verrechn|credito|compens|credit/u';
	private const WITHIN = '/(?:innerhalb(?:\s+von)?|binnen|in den nächsten|entro|within)\s+(\d{1,3})\s+(?:(?:bank|werk|arbeits)?tagen?|giorni|(?:working |business )?days)/u';
	private const BY = '/(?:bis(?:\s+zum|\s+spätestens)?|spätestens(?:\s+am)?|\bam|entro(?:\s+e\s+non\s+oltre)?(?:\s+il)?|\bil|\bby|\bon|before)\s*$/u';

	/** joins wrapped lines, then splits into sentences @return list<string> */
	public static function sentences(string $text): array {
		$joined = '';
		foreach (explode("\n", Text::clean(mb_substr($text, 0, 8000))) as $line) {
			$line = trim($line);
			if ($line === '') {
				$joined .= "\n";
				continue;
			}
			$joined .= $line . (mb_strlen($line) >= 45 && preg_match('/[.!?:]$/u', $line) !== 1 ? ' ' : "\n");
		}
		// a full stop after a digit is a date or an ordinal ("31. Januar"), not the end of a sentence
		$parts = preg_split('/(?<=[^\d\s][.!?])\s+(?=\p{Lu})|\n+/u', $joined) ?: [];
		return array_values(array_filter(array_map('trim', $parts), static fn ($s) => $s !== ''));
	}

	/**
	 * the money a letter announces for the reader
	 * @return list<array{cents:int,currency:string,sentence:string,deadline:?string,kind:string,creditNote:bool}>
	 */
	public static function extract(array $d): array {
		$base = $d['base'] ?? $d['type'] ?? '';
		$date = $d['date'] ?? null;
		if ($date === null || $base === 'bank' || $base === 'payslip') {
			return [];
		}
		$out = [];
		$deadline = null;
		$offset = false;
		foreach (self::sentences((string)($d['text'] ?? '')) as $s) {
			$low = Text::lower($s);
			if (mb_strlen($s) > 400 || preg_match(self::NOT, $low) === 1) {
				continue;
			}
			if (preg_match(self::PROMISE, $low, $m, PREG_OFFSET_CAPTURE) !== 1) {
				// "the amount is offset against the next bill" speaks of the money named just before
				if ($out !== [] && preg_match(self::SAME_MONEY, $low) === 1) {
					$deadline ??= self::deadline($s, $date);
					$offset = $offset || preg_match(self::OFFSET, $low) === 1;
				}
				continue;
			}
			$when = self::deadline($s, $date);
			$off = preg_match(self::OFFSET, $low) === 1;
			$deadline ??= $when;
			$offset = $offset || $off;
			// the first amount after the promising word, else the nearest one before it
			$pick = null;
			foreach (Amounts::find($s) as $a) {
				if (abs($a['cents']) < 50 || $a['currency'] === null) {
					continue;
				}
				if ($a['pos'] >= $m[0][1]) {
					if ($pick === null || $pick['pos'] < $m[0][1] || $a['pos'] < $pick['pos']) {
						$pick = $a;
					}
				} elseif ($pick === null || ($pick['pos'] < $m[0][1] && $a['pos'] > $pick['pos'])) {
					$pick = $a;
				}
			}
			if ($pick === null) {
				continue;
			}
			$key = abs($pick['cents']) . $pick['currency'];
			$out[$key] ??= ['cents' => abs($pick['cents']), 'currency' => $pick['currency'], 'sentence' => mb_substr($s, 0, 260), 'deadline' => $when, 'kind' => $off ? 'offset' : 'transfer', 'creditNote' => false];
		}
		$out = array_slice(array_values($out), 0, self::PER_DOC);
		// "we will transfer the balance within 14 days" in a sentence of its own belongs to the single amount above it
		if (count($out) === 1) {
			$out[0]['deadline'] ??= $deadline;
			$out[0]['kind'] = $offset ? 'offset' : $out[0]['kind'];
		}
		if ($out === [] && !empty($d['amount']) && preg_match(self::CREDIT_NOTE, Text::lower(mb_substr(Text::clean((string)($d['text'] ?? '')), 0, 600)), $m) === 1) {
			$low = Text::lower((string)$d['text']);
			if (preg_match(self::NOT, $low) !== 1) {
				$out[] = ['cents' => abs((int)$d['amount']), 'currency' => $d['currency'] ?: 'EUR', 'sentence' => $m[0], 'deadline' => null, 'kind' => preg_match(self::OFFSET, $low) === 1 ? 'offset' : 'transfer', 'creditNote' => true];
			}
		}
		return $out;
	}

	/** a date or a number of days written in the sentence */
	public static function deadline(string $sentence, string $docDate): ?string {
		$low = Text::lower($sentence);
		if (preg_match(self::WITHIN, $low, $m) === 1 && (int)$m[1] > 0 && (int)$m[1] <= 180) {
			return Dates::addDays($docDate, (int)$m[1]);
		}
		foreach (Dates::find($low) as $f) {
			if (preg_match(self::BY, substr($low, 0, $f['pos'])) === 1 && $f['date'] > $docDate && Dates::diffDays($docDate, $f['date']) <= 200) {
				return $f['date'];
			}
		}
		return null;
	}

	/** does the booking come from this sender or quote a number of the letter */
	private static function belongs(array $p, array $tx): bool {
		$hay = trim(($tx['reference'] ?? '') . ' ' . ($tx['text'] ?? '') . ' ' . ($tx['counterparty'] ?? ''));
		$flat = Thread::key($hay);
		foreach ($p['numbers'] as $n) {
			if (str_contains($flat, $n)) {
				return true;
			}
		}
		return $p['sender'] !== '' && PaymentMatcher::nameSimilarity($p['sender'], (string)($tx['counterparty'] ?? ''), $hay) >= 0.7;
	}

	private static function written(int $cents, string $text): bool {
		foreach (Amounts::find($text) as $a) {
			if (abs($a['cents']) === $cents) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param list<array> $docs
	 * @param list<array> $bookings
	 * @param array<string,string> $marks "docId:cents" => got | drop | no (not that booking)
	 * @return array{items:list<array>,totals:list<array>,covered:?string,dropped:list<array>}
	 */
	public static function build(array $docs, array $bookings, array $marks, string $today): array {
		usort($docs, static fn ($a, $b) => [$a['date'] ?? '', $a['id']] <=> [$b['date'] ?? '', $b['id']]);
		$covered = null;
		foreach ($bookings as $tx) {
			if (!empty($tx['date']) && ($covered === null || $tx['date'] > $covered)) {
				$covered = $tx['date'];
			}
		}
		$items = [];
		$seen = [];
		foreach ($docs as $d) {
			if (empty($d['date']) || Dates::diffDays($d['date'], $today) > self::MAX_AGE) {
				continue;
			}
			foreach (self::extract($d) as $x) {
				$sender = trim((string)($d['correspondent'] ?? ''));
				$same = ($sender === '' ? '#' . $d['id'] : Text::nameKey($sender)) . '|' . $x['cents'] . $x['currency'];
				// a second letter about the same money (credit note and cover letter, reminder) is one promise
				if (isset($seen[$same]) && Dates::diffDays($items[$seen[$same]]['date'], $d['date']) <= 75) {
					$items[$seen[$same]]['also'][] = ['id' => $d['id'], 'name' => $d['name']];
					continue;
				}
				$numbers = array_keys(Thread::refs((string)$d['text'], $d['invoiceNo'] ?? null));
				$first = $numbers === [] ? null : Thread::refs((string)$d['text'], $d['invoiceNo'] ?? null)[$numbers[0]]['value'];
				$seen[$same] = count($items);
				$items[] = ['docId' => $d['id'], 'name' => $d['name'], 'sender' => $sender, 'date' => $d['date'], 'cents' => $x['cents'], 'currency' => $x['currency'], 'sentence' => $x['sentence'], 'kind' => $x['kind'],
					'creditNote' => $x['creditNote'], 'deadline' => $x['deadline'] ?? Dates::addDays($d['date'], self::PATIENCE), 'assumed' => $x['deadline'] === null, 'shared' => !empty($d['shared']),
					'numbers' => array_map('strval', $numbers), 'ref' => $first, 'also' => [], 'status' => null, 'booking' => null, 'later' => null];
			}
		}
		$used = [];
		$inWindow = static fn (array $p, array $tx): bool => !empty($tx['date']) && ($tx['amount'] ?? 0) === $p['cents'] && strtoupper((string)($tx['currency'] ?? 'EUR') ?: 'EUR') === $p['currency']
			&& Dates::diffDays($p['date'], $tx['date']) >= -3 && Dates::diffDays($p['date'], $tx['date']) <= self::WINDOW;
		usort($bookings, static fn ($a, $b) => ($a['date'] ?? '') <=> ($b['date'] ?? ''));
		// bookings that clearly belong to a promise first, so that a mere equal amount cannot take them
		foreach ([true, false] as $strong) {
			foreach ($items as &$p) {
				$mark = $marks[$p['docId'] . ':' . $p['cents']] ?? '';
				if ($p['booking'] !== null || $mark === 'drop' || (!$strong && $mark === 'no')) {
					continue;
				}
				foreach ($bookings as $i => $tx) {
					if (isset($used[$i]) || !$inWindow($p, $tx) || self::belongs($p, $tx) !== $strong) {
						continue;
					}
					$used[$i] = true;
					$p['booking'] = ['date' => $tx['date'], 'counterparty' => (string)($tx['counterparty'] ?? ''), 'reference' => mb_substr((string)($tx['reference'] ?? ''), 0, 140),
						'statementId' => $tx['statementId'], 'statement' => (string)($tx['statementName'] ?? '')];
					$p['status'] = $strong ? 'arrived' : 'maybe';
					break;
				}
			}
			unset($p);
		}
		$dropped = [];
		$out = [];
		foreach ($items as $p) {
			$mark = $marks[$p['docId'] . ':' . $p['cents']] ?? '';
			if ($mark === 'got') {
				$p['booking'] = $p['status'] === null ? null : $p['booking'];
				$p['status'] = $p['status'] === 'arrived' ? 'arrived' : 'got';
			}
			if ($p['status'] === null && $p['kind'] === 'offset') {
				foreach ($docs as $d) {
					if ($d['id'] !== $p['docId'] && !empty($d['date']) && $d['date'] > $p['date'] && $p['sender'] !== '' && Text::nameKey((string)$d['correspondent']) === Text::nameKey($p['sender'])
						&& preg_match(self::IN_LATER, Text::lower((string)$d['text'])) === 1 && self::written($p['cents'], mb_substr((string)$d['text'], 0, 8000))) {
						$p['status'] = 'settled';
						$p['later'] = ['id' => $d['id'], 'name' => $d['name'], 'date' => $d['date']];
						break;
					}
				}
				$p['status'] ??= 'offset';
			}
			if ($p['status'] === null) {
				if (Dates::diffDays($p['deadline'], $today) <= 3) {
					$p['status'] = 'waiting';
				} else {
					$p['status'] = $covered !== null && $covered >= $p['deadline'] ? 'overdue' : 'unchecked';
				}
			}
			$p['days'] = Dates::diffDays($p['date'], $p['booking']['date'] ?? $today);
			$p['late'] = max(0, Dates::diffDays($p['deadline'], $today));
			unset($p['numbers']);
			if ($mark === 'drop') {
				$dropped[] = $p;
			} else {
				$out[] = $p;
			}
		}
		$rank = ['overdue' => 0, 'maybe' => 1, 'unchecked' => 2, 'waiting' => 3, 'offset' => 4, 'arrived' => 5, 'got' => 5, 'settled' => 5];
		usort($out, static fn ($a, $b) => [$rank[$a['status']], $b['date'], $a['docId']] <=> [$rank[$b['status']], $a['date'], $b['docId']]);
		return ['items' => $out, 'totals' => self::totals($out), 'covered' => $covered, 'dropped' => $dropped];
	}

	/** per currency, the one with the most open money first @return list<array> */
	public static function totals(array $items): array {
		$group = ['overdue' => 'overdue', 'maybe' => 'check', 'unchecked' => 'check', 'waiting' => 'waiting', 'offset' => 'waiting', 'arrived' => 'arrived', 'got' => 'arrived', 'settled' => 'arrived'];
		$sum = [];
		foreach ($items as $p) {
			$c = $p['currency'];
			$sum[$c] ??= ['currency' => $c, 'open' => 0, 'overdue' => 0, 'check' => 0, 'waiting' => 0, 'arrived' => 0, 'openCount' => 0, 'arrivedCount' => 0];
			$g = $group[$p['status']];
			$sum[$c][$g] += $p['cents'];
			if ($g === 'arrived') {
				$sum[$c]['arrivedCount']++;
			} else {
				$sum[$c]['open'] += $p['cents'];
				$sum[$c]['openCount']++;
			}
		}
		usort($sum, static fn ($a, $b) => [$b['open'], $b['arrived']] <=> [$a['open'], $a['arrived']]);
		return $sum;
	}
}
