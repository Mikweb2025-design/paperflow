<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * "Red thread": follows a reference number (claim, file, order, invoice, policy, contract, customer, meter number) through
 * the letters that quote it and says whose turn it is. Pure functions.
 *
 * Document: {id, name, correspondent, type, base, date, amount, currency, due, paid, invoiceNo, shared, text}
 * Nothing is guessed: a thread exists only when a number written in one letter stands in at least one other, every knot
 * carries the line it was found in, and "your turn" comes only from an unpaid due date or a written request with a date.
 */
final class Thread {
	/** most knots returned per thread (the newest ones) */
	private const KNOTS = 40;
	/** most distinct numbers read from one document */
	private const PER_DOC = 12;
	/** a request older than this no longer puts the ball in your court */
	private const STALE = 180;
	/** kinds that may join letters of different senders (insurer, garage and lawyer quote the same claim number) */
	private const ACROSS = ['claim', 'case'];
	private const RANK = ['claim' => 8, 'case' => 7, 'invoice' => 6, 'order' => 5, 'policy' => 4, 'contract' => 3, 'meter' => 2, 'customer' => 1];
	private const LABELS = [
		'claim' => ['schadennummer', 'schaden-nr', 'schadennr', 'schaden nr', 'schaden-nummer', 'leistungsnummer', 'numero del sinistro', 'numero di sinistro', 'numero sinistro', 'n. sinistro', 'sinistro n', 'claim number', 'claim no', 'claim reference'],
		'case' => ['aktenzeichen', 'geschäftszeichen', 'geschaeftszeichen', 'vorgangsnummer', 'vorgangs-nr', 'ticketnummer', 'ticket-nr', 'numero di pratica', 'numero pratica', 'n. pratica', 'numero di protocollo', 'protocollo n', 'case number', 'case no', 'reference number', 'ticket number', 'our reference', 'our ref'],
		'invoice' => ['rechnungsnummer', 'rechnungs-nr', 'rechnungsnr', 'rechnung nr', 'numero fattura', 'fattura n', 'invoice number', 'invoice no'],
		'order' => ['bestellnummer', 'bestell-nr', 'auftragsnummer', 'auftrags-nr', 'numero ordine', 'numero d\'ordine', 'n. ordine', 'order number', 'order no'],
		'policy' => ['versicherungsscheinnummer', 'versicherungsschein-nr', 'versicherungsnummer', 'policennummer', 'policen-nr', 'numero di polizza', 'numero polizza', 'n. polizza', 'polizza n', 'policy number', 'policy no'],
		'contract' => ['vertragsnummer', 'vertrags-nr', 'vertragsnr', 'vertragskonto', 'numero contratto', 'n. contratto', 'codice contratto', 'contract number', 'contract no', 'agreement number'],
		'meter' => ['zählernummer', 'zaehlernummer', 'codice pod', 'meter number'],
		'customer' => ['kundennummer', 'kunden-nr', 'kundennr', 'kunden nr', 'numero cliente', 'codice cliente', 'n. cliente', 'cod. cliente', 'customer number', 'customer no', 'customer id'],
	];
	private const VALUE = '\.?\s*(?:[:#]|nr\.?|n\.|n°|no\.?)?\s*[:#]?\s*([A-Z0-9]{1,}(?:[\/.\-][A-Z0-9]+)*(?: \d{2,12}(?![.,\/]\d)){0,4})';
	private const REMINDER = '/mahnung|zahlungserinnerung|sollecito|payment reminder|final reminder|overdue notice|messa in mora/u';
	private const CREDIT = '/gutschrift(?!sverfahren)|stornorechnung|nota di credito|credit note/u';
	private const CONFIRM = '/bestätigung|bestätigen wir|wir bestätigen|confermiamo|conferma di|we confirm|confirmation of/u';
	private const YOURS = '/hiermit (?:kündige|widerspreche|widerrufe|beantrage) ich|ich (?:kündige|widerspreche|widerrufe) |con la presente (?:disdico|recedo|contesto|chiedo)|sottoscritt[oa] (?:disdice|chiede|contesta)|i (?:hereby )?(?:cancel|dispute|object|am writing to (?:cancel|dispute|request))/u';
	private const ASK = '/\bbitte\b|senden sie|reichen sie|teilen sie|melden sie|nachreichen|rückmeldung|si prega|vi preghiamo|la preghiamo|la invitiamo|far pervenire|rispondere|please (?:send|return|reply|submit|provide|sign|respond|confirm|let us)/u';
	private const PAY = '/überweis|zahlen|zahlbar|fällig|betrag|pagamento|pagare|versare|scadenza|\bpay\b|payment|amount due/u';
	private const BY = '/(?:bis(?:\s+zum|\s+spätestens)?|spätestens(?:\s+am)?|entro(?:\s+e\s+non\s+oltre)?(?:\s+il)?|(?:no later than|by|before))\s*$/u';
	private const WITHIN = '/(?:innerhalb(?:\s+von)?|binnen|entro|within)\s+(\d{1,3})\s+(?:tagen|tage|giorni|days)/u';

	/** comparable form of a written number */
	public static function key(string $v): string {
		return (string)preg_replace('/[^A-Z0-9]/', '', strtoupper($v));
	}

	/** is this written value usable as a reference number (not a date, an amount or a year) */
	private static function usable(string $v): bool {
		$k = self::key($v);
		return strlen($k) >= 5 && strlen($k) <= 34 && preg_match_all('/\d/', $k) >= 3
			&& preg_match('/^(?:\d{1,2}\.\d{1,2}\.\d{2,4}|\d{4}-\d{2}-\d{2})$/', $v) !== 1 && preg_match('/^\d{1,3}(?:\.\d{3})*,\d{2}$/', $v) !== 1;
	}

	/** every labelled reference number of a text @return array<string,array{kind:string,value:string}> key => strongest reading */
	public static function refs(string $text, ?string $invoiceNo = null): array {
		$t = Text::clean($text);
		$out = [];
		$add = static function (string $kind, string $v) use (&$out): void {
			$v = trim($v, " .-/");
			$k = self::key($v);
			if (self::usable($v) && (!isset($out[$k]) || self::RANK[$kind] > self::RANK[$out[$k]['kind']])) {
				$out[$k] = ['kind' => $kind, 'value' => $v];
			}
		};
		foreach (self::LABELS as $kind => $labels) {
			$re = '/(?<![\p{L}])(?:' . implode('|', array_map(static fn ($l) => preg_quote($l, '/'), $labels)) . ')(?![\p{L}])' . self::VALUE . '/iu';
			if (preg_match_all($re, $t, $m) > 0) {
				foreach ($m[1] as $v) {
					$add($kind, $v);
				}
			}
		}
		if ($invoiceNo !== null) {
			$add('invoice', $invoiceNo);
		}
		return array_slice($out, 0, self::PER_DOC, true);
	}

	/** distinctive tokens of a text, to find letters that quote a number without naming it @return array<string,true> */
	public static function quoted(string $text): array {
		$out = [];
		if (preg_match_all('/[A-Z0-9]+(?:[\/.\-][A-Z0-9]+)*/i', $text, $m) > 0) {
			foreach ($m[0] as $w) {
				if (strlen($w) >= 7 && preg_match_all('/\d/', $w) >= 5 && self::usable($w)) {
					$out[self::key($w)] = true;
				}
			}
		}
		return $out;
	}

	/** what a letter is inside a correspondence: payment, credit, reminder, yours, confirm, bill or letter */
	public static function role(array $d, string $text): string {
		if (($d['base'] ?? $d['type']) === 'bank') {
			return 'payment';
		}
		$head = Text::lower(mb_substr(Text::clean($text), 0, 2500));
		if (preg_match(self::CREDIT, $head) === 1) {
			return 'credit';
		}
		if (preg_match(self::YOURS, $head) === 1) {
			return 'yours';
		}
		if (preg_match(self::REMINDER, $head) === 1) {
			return 'reminder';
		}
		if (in_array($d['base'] ?? $d['type'], ['invoice', 'receipt'], true) || (!empty($d['due']) && ($d['amount'] ?? null) > 0)) {
			return 'bill';
		}
		return preg_match(self::CONFIRM, $head) === 1 ? 'confirm' : 'letter';
	}

	/** a request for an answer with a date, with the sentence it stands in @return ?array{date:string,sentence:string} */
	public static function ask(string $text, ?string $docDate): ?array {
		if ($docDate === null) {
			return null;
		}
		$flat = self::unwrap(Text::clean(mb_substr($text, 0, 8000)));
		// a full stop after a digit is a date or an ordinal ("31. Januar"), not the end of a sentence
		foreach (preg_split('/(?<=[^\d\s][.!?])\s+(?=\p{Lu})|\n+/u', $flat) ?: [] as $s) {
			$low = Text::lower($s);
			if (preg_match(self::ASK, $low) !== 1 || preg_match(self::PAY, $low) === 1) {
				continue;
			}
			$date = null;
			foreach (Dates::find($s) as $f) {
				if (preg_match(self::BY, Text::lower(substr($s, 0, $f['pos']))) === 1 && $f['date'] > $docDate && Dates::diffDays($docDate, $f['date']) <= 400) {
					$date = $f['date'];
					break;
				}
			}
			if ($date === null && preg_match(self::WITHIN, $low, $m) === 1 && (int)$m[1] > 0 && (int)$m[1] <= 180) {
				$date = Dates::addDays($docDate, (int)$m[1]);
			}
			if ($date !== null) {
				return ['date' => $date, 'sentence' => mb_substr(trim($s), 0, 240)];
			}
		}
		return null;
	}

	/** joins the wrapped lines of a paragraph; a short line (heading, salutation) or a full stop ends it */
	private static function unwrap(string $text): string {
		$out = '';
		$prev = '';
		foreach (explode("\n", $text) as $l) {
			$join = $prev !== '' && $l !== '' && (preg_match('/^[\p{Ll}\d]/u', $l) === 1 || (mb_strlen($prev) >= 40 && preg_match('/[.!?:]$/', $prev) !== 1));
			$out .= ($out === '' ? '' : ($join ? ' ' : "\n")) . $l;
			$prev = $l;
		}
		return $out;
	}

	/** the line that carries the number, as evidence */
	public static function line(string $text, string $key): string {
		foreach (preg_split('/\R/u', $text) ?: [] as $l) {
			if (str_contains(self::key($l), $key)) {
				$l = trim((string)preg_replace('/\s+/u', ' ', $l));
				if (mb_strlen($l) <= 160) {
					return $l;
				}
				// cut a long line around the number
				preg_match('/' . implode('[^A-Z0-9]*', str_split($key)) . '/iu', $l, $m, PREG_OFFSET_CAPTURE);
				$at = isset($m[0]) ? mb_strlen(substr($l, 0, $m[0][1])) : 0;
				return ($at > 60 ? '…' : '') . mb_substr($l, max(0, $at - 60), 150) . '…';
			}
		}
		return '';
	}

	private static function sender(array $d): string {
		$n = (string)($d['correspondent'] ?? '');
		return Text::nameKey($n) ?: Text::lower(trim($n));
	}

	/**
	 * All threads of a set of documents.
	 * @param list<array> $docs
	 * @param array<int,string> $answered document id => date the user said they answered it
	 * @param ?string $want a number typed by the user: only threads containing it, also with a single document
	 * @return list<array>
	 */
	public static function build(array $docs, array $answered, string $today, ?string $want = null): array {
		$docs = array_column($docs, null, 'id');
		$refs = [];
		$has = [];
		$bySender = [];
		foreach ($docs as $id => $d) {
			$refs[$id] = self::refs((string)$d['text'], $d['invoiceNo'] ?? null);
			foreach (self::quoted((string)$d['text']) + array_fill_keys(array_keys($refs[$id]), true) as $k => $_) {
				$has[$k][$id] = true;
			}
			$bySender[$id] = self::sender($d);
		}
		$wanted = $want === null ? null : self::key($want);
		$seeds = [];
		foreach ($docs as $id => $d) {
			// a bank statement names everybody's numbers: it joins threads, it does not start them
			if (($d['base'] ?? $d['type']) === 'bank') {
				continue;
			}
			foreach ($refs[$id] as $k => $r) {
				$k = (string)$k;
				$group = in_array($r['kind'], self::ACROSS, true) ? '*' : $bySender[$id];
				$g = $group . '|' . $k;
				if (!isset($seeds[$g]) || self::RANK[$r['kind']] > self::RANK[$seeds[$g]['kind']]) {
					$seeds[$g] = ['key' => $k, 'kind' => $r['kind'], 'value' => $r['value'], 'sender' => $group];
				}
			}
		}
		$sets = [];
		foreach ($seeds as $s) {
			$members = [];
			// a short number counts only where it is named, a long one wherever it is written
			$distinct = strlen($s['key']) >= 7 && preg_match_all('/\d/', $s['key']) >= 5;
			foreach (array_keys($has[$s['key']] ?? []) as $id) {
				if (!isset($refs[$id][$s['key']]) && !$distinct) {
					continue;
				}
				if ($s['sender'] === '*' || $bySender[$id] === $s['sender'] || ($docs[$id]['base'] ?? $docs[$id]['type']) === 'bank') {
					$members[] = $id;
				}
			}
			if ($wanted !== null) {
				if ($s['key'] !== $wanted && !str_contains($s['key'], $wanted)) {
					continue;
				}
			} elseif (count($members) < 2) {
				continue;
			}
			sort($members);
			$sig = implode(',', $members);
			if (!isset($sets[$sig])) {
				$sets[$sig] = ['seed' => $s, 'ids' => $members, 'also' => []];
			} elseif (self::RANK[$s['kind']] > self::RANK[$sets[$sig]['seed']['kind']]) {
				$sets[$sig]['also'][] = $sets[$sig]['seed'];
				$sets[$sig]['seed'] = $s;
			} else {
				$sets[$sig]['also'][] = $s;
			}
		}
		// a typed number that no label names still finds the letters that write it
		if ($wanted !== null && $sets === [] && strlen($wanted) >= 4) {
			$members = [];
			foreach ($docs as $id => $d) {
				if (str_contains(self::key((string)$d['text']), $wanted)) {
					$members[] = $id;
				}
			}
			if ($members !== []) {
				$sets['q'] = ['seed' => ['key' => $wanted, 'kind' => 'search', 'value' => trim((string)$want), 'sender' => '*'], 'ids' => $members, 'also' => []];
			}
		}
		$out = [];
		foreach ($sets as $set) {
			$out[] = self::thread($set, $docs, $answered, $today);
		}
		$order = ['you' => 0, 'them' => 1, 'quiet' => 2, 'done' => 3];
		usort($out, static fn ($a, $b) => ($order[$a['status']] <=> $order[$b['status']])
			?: ($a['status'] === 'you' ? strcmp((string)$a['action']['date'], (string)$b['action']['date']) : strcmp((string)$b['last'], (string)$a['last']))
			?: strcmp($a['key'], $b['key']));
		return $out;
	}

	private static function thread(array $set, array $docs, array $answered, string $today): array {
		$seed = $set['seed'];
		$members = array_map(static fn ($id) => $docs[$id], $set['ids']);
		usort($members, static fn ($a, $b) => [(string)($a['date'] ?? ''), $a['id']] <=> [(string)($b['date'] ?? ''), $b['id']]);
		$knots = [];
		$names = [];
		foreach ($members as $d) {
			$role = self::role($d, (string)$d['text']);
			if (($d['correspondent'] ?? null) !== null && $role !== 'payment') {
				$n = (string)$d['correspondent'];
				$names[$n] = ($names[$n] ?? 0) + 1;
			}
			$knots[] = ['docId' => $d['id'], 'date' => $d['date'], 'role' => $role, 'side' => in_array($role, ['payment', 'yours'], true) ? 'you' : 'them',
				'name' => $d['name'], 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'amount' => $d['amount'], 'currency' => $d['currency'], 'due' => $d['due'] ?? null, 'paid' => !empty($d['paid']),
				'invoiceNo' => $d['invoiceNo'] ?? null, 'shared' => !empty($d['shared']), 'line' => self::line((string)$d['text'], $seed['key']), 'ask' => $role === 'payment' || $role === 'yours' ? null : self::ask((string)$d['text'], $d['date']),
				'answered' => $answered[$d['id']] ?? null];
		}
		// what you owe: due dates of bills and reminders not marked as paid; a reminder replaces the bill it repeats
		$open = [];
		foreach ($knots as $k) {
			if (in_array($k['role'], ['bill', 'reminder'], true) && $k['due'] !== null) {
				$open[$k['invoiceNo'] !== null ? self::key($k['invoiceNo']) : 'd' . $k['docId']] = $k;
			}
		}
		$owed = array_values(array_filter($open, static fn ($k) => !$k['paid'] && $k['amount'] !== null && $k['amount'] > 0));
		usort($owed, static fn ($a, $b) => strcmp($a['due'], $b['due']));
		// what they want from you: the latest request with a date that nothing of yours followed
		$ask = null;
		foreach ($knots as $k) {
			if ($k['side'] === 'you') {
				$ask = null;
			} elseif ($k['ask'] !== null) {
				$ask = $k['answered'] === null ? $k : null;
			}
		}
		if ($ask !== null && Dates::diffDays($ask['ask']['date'], $today) > self::STALE) {
			$ask = null;
		}
		$action = null;
		if ($owed !== []) {
			$action = ['type' => 'pay', 'date' => $owed[0]['due'], 'amount' => $owed[0]['amount'], 'currency' => $owed[0]['currency'], 'docId' => $owed[0]['docId'], 'sentence' => null];
		}
		if ($ask !== null && ($action === null || $ask['ask']['date'] < $action['date'])) {
			$action = ['type' => 'answer', 'date' => $ask['ask']['date'], 'amount' => null, 'currency' => null, 'docId' => $ask['docId'], 'sentence' => $ask['ask']['sentence']];
		}
		// your last move, if nothing of theirs came after it
		$mine = null;
		foreach ($knots as $k) {
			if ($k['role'] === 'yours') {
				$mine = $k['date'];
			} elseif ($k['role'] !== 'payment' && ($mine === null || ($k['date'] ?? '') > $mine)) {
				$mine = null;
			}
			if ($k['answered'] !== null) {
				$mine = max((string)$mine, $k['answered']);
			}
		}
		$lastTheirs = '';
		foreach ($knots as $k) {
			if ($k['side'] === 'them') {
				$lastTheirs = max($lastTheirs, (string)$k['date']);
			}
		}
		$status = 'quiet';
		$since = null;
		if ($action !== null) {
			$status = 'you';
		} elseif ($mine !== null && $mine >= $lastTheirs) {
			$status = 'them';
			$since = $mine;
		} elseif ($open !== [] && $owed === []) {
			$status = 'done';
		}
		$dates = array_values(array_filter(array_column($knots, 'date')));
		arsort($names);
		return ['key' => substr(md5($seed['sender'] . '|' . $seed['key']), 0, 12), 'kind' => $seed['kind'], 'ref' => $seed['value'],
			'also' => array_values(array_map(static fn ($s) => ['kind' => $s['kind'], 'value' => $s['value']], array_slice($set['also'], 0, 3))),
			'sender' => $names === [] ? null : (string)array_key_first($names), 'others' => max(0, count($names) - 1),
			'first' => $dates[0] ?? null, 'last' => $dates === [] ? null : $dates[count($dates) - 1], 'status' => $status, 'since' => $since, 'action' => $action,
			'count' => count($knots), 'knots' => array_slice($knots, -self::KNOTS)];
	}
}
