<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Smart auto-fill of a case: for every open document slot it scores the documents of the archive and proposes the best ones.
 * Evidence: document type, keywords in the title, file name, sender and text, the sender of documents already in the case,
 * the date window around the reference date of the case, and an expected amount. Pure functions, nothing is ever attached here:
 * the user confirms every proposal.
 */
final class CaseScoring {
	public const MIN = 40;
	public const HIGH = 70;
	public const MEDIUM = 55;
	/** days before / after the reference date where a document is "in the window" */
	public const WINDOW_BEFORE = 120;
	public const WINDOW_AFTER = 270;
	public const ALTERNATIVES = 3;

	private const STOP = ['der', 'die', 'das', 'und', 'des', 'den', 'dem', 'von', 'vom', 'bei', 'für', 'fur', 'mit', 'oder', 'the', 'and', 'for', 'of', 'to', 'your', 'new', 'old', 'del', 'della', 'delle', 'dei', 'degli', 'per', 'con', 'del', 'dal', 'alla', 'nuovo', 'nuova', 'neue', 'neuer', 'neuen', 'alte', 'alten', 'falls', 'nötig', 'needed', 'wenn', 'last', 'letzte', 'letzten', 'ultime', 'ultimo'];

	/** words that only repeat the document type: they say nothing about WHICH contract or letter it is */
	private const GENERIC = ['contract', 'contratto', 'vertrag', 'invoice', 'rechnung', 'fattura', 'receipt', 'receipts', 'ricevuta', 'ricevute', 'quittung', 'beleg', 'belege', 'insurance', 'versicherung', 'assicurazione', 'letter', 'brief', 'lettera',
		'document', 'documents', 'dokument', 'dokumente', 'documento', 'documenti', 'unterlagen', 'papers', 'papiere', 'schreiben', 'nachweis', 'nachweise', 'bescheid', 'warranty', 'garantie', 'garanzia'];
	/** types that fit too many slots to be evidence on their own */
	private const WEAK_TYPES = ['other', 'letter'];

	/** @return list<string> the words that identify a slot: its keywords first, then the long words of its label */
	public static function terms(array $item): array {
		$out = [];
		foreach (explode(',', (string)($item['keywords'] ?? '')) as $k) {
			$k = trim(Text::fold($k));
			if (mb_strlen($k) >= 2) {
				$out[$k] = true;
			}
		}
		foreach (self::labelWords($item) as $w) {
			$out[$w] = true;
		}
		return array_slice(array_keys($out), 0, 40);
	}

	/** the long, specific words of the label (not the ones that just name the document type) */
	private static function labelWords(array $item): array {
		$out = [];
		foreach (preg_split('/[^\p{L}\p{N}-]+/u', Text::fold((string)($item['label'] ?? ''))) ?: [] as $w) {
			if (mb_strlen($w) >= 5 && !in_array($w, self::STOP, true) && !in_array($w, self::GENERIC, true)) {
				$out[$w] = true;
			}
		}
		return array_keys($out);
	}

	private static function hay(array $doc): array {
		$head = Text::fold(implode(' ', [(string)($doc['title'] ?? ''), (string)($doc['name'] ?? ''), (string)($doc['correspondent'] ?? ''), (string)($doc['product'] ?? ''), implode(' ', (array)($doc['tags'] ?? []))]));
		$body = Text::fold(mb_substr((string)($doc['text'] ?? ''), 0, 6000));
		return [$head, $body];
	}

	/** does $term occur as a word start (so "kfz" does not match "skfzs", but "rechnung" matches "rechnungen") */
	private static function has(string $hay, string $term): bool {
		if ($hay === '' || $term === '') {
			return false;
		}
		return preg_match('/(?<![\p{L}\p{N}])' . preg_quote($term, '/') . '/u', $hay) === 1;
	}

	/**
	 * score of one document for one slot, 0..100, with the reasons
	 * @param array $item {label,type,keywords,amount,kind}
	 * @param array $doc {type,correspondent,date,amount,title,name,text,tags}
	 * @param array $ctx {start:?string,senders:list<string> (senders already in the case),caseText:string}
	 * @return array{score:int,reasons:list<string>}
	 */
	public static function score(array $item, array $doc, array $ctx = []): array {
		$score = 0;
		$why = [];
		$type = (string)($item['type'] ?? '');
		$typeHit = false;
		if ($type !== '' && (($doc['type'] ?? '') === $type || ($doc['baseType'] ?? '') === $type)) {
			$typeHit = true;
			$score += 32;
			$why[] = 'type';
		}
		[$head, $body] = $doc['_hay'] ?? self::hay($doc);
		$hitHead = 0;
		$hitBody = 0;
		$explicit = [];
		foreach (explode(',', (string)($item['keywords'] ?? '')) as $k) {
			$k = trim(Text::fold($k));
			if (mb_strlen($k) >= 2) {
				$explicit[$k] = true;
			}
		}
		foreach (array_keys($explicit) as $t) {
			if (self::has($head, $t)) {
				$hitHead++;
			} elseif (self::has($body, $t)) {
				$hitBody++;
			}
		}
		$kw = 0;
		if ($hitHead > 0) {
			$kw += min(36, 24 + ($hitHead - 1) * 6);
		}
		if ($hitBody > 0) {
			$kw += min(24, 14 + ($hitBody - 1) * 4);
		}
		// the words of the label count too, but less than the keywords the template chose on purpose
		$labHead = 0;
		$labBody = 0;
		foreach (self::labelWords($item) as $t) {
			if (isset($explicit[$t])) {
				continue;
			}
			if (self::has($head, $t)) {
				$labHead++;
			} elseif (self::has($body, $t)) {
				$labBody++;
			}
		}
		$kw += min(14, 9 * $labHead) + min(8, 5 * $labBody);
		$kw = min(40, $kw);
		if ($kw > 0) {
			$score += $kw;
			$why[] = 'keyword';
		}
		// words of the case itself (title, note, e.g. the street of a move) found in the document
		$caseWords = [];
		foreach (preg_split('/[^\p{L}\p{N}-]+/u', Text::fold((string)($ctx['caseText'] ?? ''))) ?: [] as $w) {
			if (mb_strlen($w) >= 5 && !in_array($w, self::STOP, true) && !in_array($w, self::GENERIC, true)) {
				$caseWords[$w] = true;
			}
		}
		foreach (array_slice(array_keys($caseWords), 0, 12) as $w) {
			if (self::has($head, $w) || self::has($body, $w)) {
				$score += 9;
				$why[] = 'case';
				break;
			}
		}
		$corr = Text::fold((string)($doc['correspondent'] ?? ''));
		if ($corr !== '') {
			$known = array_map(fn ($s) => Text::fold((string)$s), (array)($ctx['senders'] ?? []));
			$inCase = Text::fold((string)($ctx['caseText'] ?? ''));
			$first = preg_split('/\s+/u', $corr)[0] ?? '';
			if (in_array($corr, $known, true)) {
				$score += 8;
				$why[] = 'sender';
			} elseif (mb_strlen($first) >= 4 && self::has($inCase, $first)) {
				$score += 10;
				$why[] = 'sender';
			}
		}
		$itemAmount = $item['amount'] ?? null;
		$docAmount = $doc['amount'] ?? null;
		if ($itemAmount !== null && (int)$itemAmount > 0 && $docAmount !== null) {
			$diff = abs((int)$docAmount - (int)$itemAmount) / max(1, (int)$itemAmount);
			if ($diff <= 0.01) {
				$score += 28;
				$why[] = 'amount';
			} elseif ($diff <= 0.1) {
				$score += 10;
				$why[] = 'amount';
			}
		}
		$start = $ctx['start'] ?? null;
		$date = $doc['date'] ?? null;
		if ($start !== null && $date !== null && $date !== '') {
			$d = Dates::diffDays($start, (string)$date);
			if ($d >= -self::WINDOW_BEFORE && $d <= self::WINDOW_AFTER) {
				$score += 15;
				$why[] = 'date';
			} elseif ($d >= -400 && $d <= 700) {
				$score += 3;
			} else {
				$score -= 14;
			}
		}
		// without any real evidence (type, keyword, amount) a date or a sender alone never proposes a document; a generic type (letter, other) is no evidence on its own
		$weak = $typeHit && $kw === 0 && in_array($type, self::WEAK_TYPES, true);
		if ((!$typeHit && $kw === 0 && !in_array('amount', $why, true)) || ($weak && !in_array('amount', $why, true))) {
			return ['score' => 0, 'reasons' => []];
		}
		return ['score' => max(0, min(100, $score)), 'reasons' => $why];
	}

	public static function confidence(int $score): string {
		return $score >= self::HIGH ? 'high' : ($score >= self::MEDIUM ? 'medium' : 'low');
	}

	/**
	 * proposals for all open document slots. One document is proposed for one slot only (best pairs first), every slot also lists
	 * a few alternatives the user can pick instead.
	 * @param list<array> $items checklist items {id,kind,label,type,keywords,amount,docId}
	 * @param list<array> $docs archive records
	 * @param array{start?:?string,senders?:list<string>,caseText?:string,exclude?:list<int>} $ctx
	 * @return array{proposals:list<array>,open:int,found:int,filled:int,total:int}
	 */
	public static function propose(array $items, array $docs, array $ctx = []): array {
		$exclude = array_flip(array_map('intval', (array)($ctx['exclude'] ?? [])));
		$slots = array_values(array_filter($items, fn ($i) => ($i['kind'] ?? 'document') === 'document'));
		$open = array_values(array_filter($slots, fn ($i) => empty($i['docId'])));
		$pairs = [];
		$cands = [];
		$prepared = [];
		foreach ($docs as $d) {
			$id = (int)($d['id'] ?? 0);
			if ($id > 0 && !isset($exclude[$id])) {
				$d['_hay'] = self::hay($d);
				$prepared[$id] = $d;
			}
		}
		foreach ($open as $it) {
			foreach ($prepared as $id => $d) {
				$s = self::score($it, $d, $ctx);
				if ($s['score'] >= self::MIN) {
					$pairs[] = [$s['score'], (int)$it['id'], $id, $s['reasons'], (string)($d['date'] ?? '')];
					$cands[(int)$it['id']][] = ['docId' => $id, 'score' => $s['score'], 'confidence' => self::confidence($s['score']), 'reasons' => $s['reasons']];
				}
			}
		}
		usort($pairs, fn ($a, $b) => $b[0] <=> $a[0] ?: strcmp($b[4], $a[4]) ?: $a[1] <=> $b[1] ?: $a[2] <=> $b[2]);
		$usedSlot = [];
		$usedDoc = [];
		$best = [];
		foreach ($pairs as [$score, $slot, $doc, $why]) {
			if (isset($usedSlot[$slot]) || isset($usedDoc[$doc])) {
				continue;
			}
			$usedSlot[$slot] = $usedDoc[$doc] = true;
			$best[$slot] = ['itemId' => $slot, 'docId' => $doc, 'score' => $score, 'confidence' => self::confidence($score), 'reasons' => $why];
		}
		$out = [];
		foreach ($open as $it) {
			$id = (int)$it['id'];
			if (!isset($best[$id])) {
				continue;
			}
			$alts = array_values(array_filter($cands[$id] ?? [], fn ($c) => $c['docId'] !== $best[$id]['docId']));
			usort($alts, fn ($a, $b) => $b['score'] <=> $a['score'] ?: $a['docId'] <=> $b['docId']);
			$out[] = $best[$id] + ['alternatives' => array_slice($alts, 0, self::ALTERNATIVES)];
		}
		$filled = count($slots) - count($open);
		return ['proposals' => $out, 'open' => count($open), 'found' => count($out), 'filled' => $filled, 'total' => count($slots)];
	}
}
