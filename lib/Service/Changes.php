<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Cancellation;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\LetterFacts;
use OCA\Paperflow\Domain\Predecessor;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\Text;
use OCA\Paperflow\Domain\TextDiff;

/**
 * "What changed?": puts a document next to the previous version of the same letter. Computed on request from the recognised
 * text that is already stored; only a predecessor picked by hand is kept (user value change_pairs: document => predecessor,
 * 0 = "this one has none").
 */
class Changes {
	/** characters of the recognised text that are compared (per document) */
	private const TEXT = 60000;
	private const LIST_TEXT = 9000;
	/** the overview: how far back a change counts as recent, how many documents it reads, how long it may take */
	private const MONTHS = 24;
	private const LIST_DOCS = 1500;
	private const PER_SENDER = 24;
	private const SECONDS = 4.0;
	private const STATUS = ['filed', 'review'];

	public function __construct(private Store $store, private Settings $settings, private Processor $processor, private Insights $insights) {
	}

	private static function sender(array $d): string {
		$n = (string)($d['correspondent'] ?? '');
		return Text::nameKey($n) ?: Text::lower(trim($n));
	}

	private static function brief(array $d): array {
		return ['id' => $d['id'], 'name' => $d['name'], 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'date' => $d['date'], 'amount' => $d['amount'], 'currency' => $d['currency'], 'pages' => $d['pages'], 'status' => $d['status']];
	}

	/** document => predecessor picked by hand @return array<int,int> */
	private function picked(string $uid): array {
		$out = [];
		foreach ($this->settings->json($uid, 'change_pairs', []) as $k => $v) {
			$out[(int)$k] = (int)$v;
		}
		return $out;
	}

	/** documents of the same sender in every spelling, newest first, without copies of the same letter @return list<array> */
	private function ofSender(string $uid, array $doc, int $limit = 300): array {
		$key = self::sender($doc);
		if ($key === '') {
			return [];
		}
		$names = array_values(array_filter($this->store->correspondentNames($uid), static fn ($n) => self::sender(['correspondent' => $n]) === $key));
		$types = $this->settings->customTypes($uid);
		$docs = array_map(static fn ($d) => CustomTypes::annotate($d, $types), $this->store->docs($uid, ['status' => self::STATUS, 'correspondents' => array_slice($names, 0, 200)], $limit));
		return self::withoutCopies($docs);
	}

	/**
	 * The duplicate check looks at the text only, so it also marks next year's letter as a copy of this year's. Here only a
	 * marked document with (nearly) the same date is a copy; a later one is exactly what this feature is about.
	 */
	private static function withoutCopies(array $docs): array {
		$dates = array_column($docs, 'date', 'id');
		return array_values(array_filter($docs, static function ($d) use ($dates) {
			$orig = empty($d['dupOf']) ? null : ($dates[$d['dupOf']] ?? null);
			return empty($d['dupOf']) || ($orig !== null && $d['date'] !== null && abs(Dates::diffDays($orig, $d['date'])) >= 6);
		}));
	}

	private static function pairable(array $d, string $text): array {
		return ['id' => $d['id'], 'type' => $d['type'], 'baseType' => $d['baseType'] ?? null, 'date' => $d['date'], 'signature' => $d['minhash'], 'refs' => Cancellation::references((string)preg_replace('/\x{00AD}(?=\d)/u', '-', $text)), 'amount' => $d['amount'], 'invoiceNo' => $d['invoiceNo']];
	}

	/** the billing period of the bills of one kind when at least three of them show it, for the effect per year @return ?array{period:string,bills:int} */
	private static function rhythm(array $doc, array $prev, array $sender, string $today): ?array {
		$base = DocTypes::baseType($doc);
		$same = array_values(array_filter($sender, static fn ($d) => DocTypes::baseType($d) === $base && $d['date'] !== null && $d['date'] <= $doc['date']));
		foreach (Recurrence::analyze($same, $today)['items'] as $it) {
			if ($it['count'] < 3 || $it['variable'] || $it['period'] === null || $it['regularity'] < 0.8) {
				continue;
			}
			// a metered bill is different every time: only a price that stood still before is worth twelve times a year
			$steady = count(array_filter($same, static fn ($d) => $d['amount'] !== null && $d['amount'] === $prev['amount'])) >= 2;
			if ($it['perYear'] === 1 || $steady) {
				return ['period' => $it['period'], 'bills' => $it['count']];
			}
		}
		return null;
	}

	/** @param list<array> $sender */
	private function facts(array $doc, array $prev, string $old, string $new, array $sender, array $own, string $today): array {
		$known = [];
		foreach ($sender as $d) {
			if (!empty($d['iban']) && $d['id'] !== $doc['id'] && $d['date'] !== null && $d['date'] < $doc['date']) {
				$known[] = strtoupper((string)preg_replace('/\s+/', '', (string)$d['iban']));
			}
		}
		return LetterFacts::compare($old, $new, $prev, $doc, ['ownIbans' => $own, 'knownIbans' => array_values(array_unique($known)), 'rhythm' => self::rhythm($doc, $prev, $sender, $today)]);
	}

	/** the effect per year of the whole letter: its total when the period is known, else the largest amount whose own sentence names the period */
	private static function headline(array $facts): ?array {
		$best = null;
		foreach ($facts as $f) {
			if ($f['yearly'] === null) {
				continue;
			}
			$y = $f['yearly'] + ['cur' => $f['cur'], 'label' => $f['label'], 'main' => $f['main']];
			if ($f['main']) {
				return $y;
			}
			if ($best === null || abs($y['cents']) > abs($best['cents'])) {
				$best = $y;
			}
		}
		return $best;
	}

	private function own(string $uid): array {
		$own = array_values(array_filter((array)($this->processor->memory($uid)['ownIbans'] ?? []), 'is_string'));
		$payer = (string)($this->settings->json($uid, 'payrun_payer', [])['iban'] ?? '');
		return $payer !== '' ? array_merge($own, [$payer]) : $own;
	}

	/** one document next to its predecessor (brief: without the word by word comparison); null when the document does not exist */
	public function forDoc(string $uid, int $id, bool $brief = false): ?array {
		$doc = $this->store->getDoc($uid, $id);
		if ($doc === null) {
			return null;
		}
		$doc = CustomTypes::annotate($doc, $this->settings->customTypes($uid));
		$today = $this->insights->today();
		$sender = $this->ofSender($uid, $doc);
		$before = array_values(array_filter($sender, static fn ($d) => $d['id'] !== $doc['id'] && ($doc['date'] === null || $d['date'] === null || $d['date'] <= $doc['date'])));
		$new = mb_substr($this->store->getText($uid, $id), 0, self::TEXT);
		$picked = $this->picked($uid)[$id] ?? null;
		$prev = $picked !== null && $picked > 0 ? $this->store->getDoc($uid, $picked) : null;
		$how = $prev !== null ? 'manual' : ($picked === 0 ? 'off' : 'auto');
		$found = ['id' => null, 'why' => $doc['correspondent'] === null ? 'sender' : 'none', 'sim' => 0.0, 'shared' => [], 'sameType' => false];
		if ($how === 'auto' && $doc['correspondent'] !== null) {
			$near = array_slice($before, 0, 80);
			$texts = $this->store->texts($uid, array_column($near, 'id'), self::LIST_TEXT);
			$found = Predecessor::find(self::pairable($doc, $new), array_map(static fn ($d) => self::pairable($d, $texts[$d['id']] ?? ''), $near));
			foreach ($near as $d) {
				$prev = $d['id'] === $found['id'] ? $d : $prev;
			}
		}
		$out = ['doc' => self::brief($doc), 'prev' => null, 'how' => $how, 'match' => $found, 'today' => $today,
			'candidates' => array_map([self::class, 'brief'], array_slice($before, 0, 40))];
		if ($prev === null) {
			return $out;
		}
		$old = mb_substr($this->store->getText($uid, $prev['id']), 0, self::TEXT);
		$r = $this->facts($doc, $prev, $old, $new, $sender, $this->own($uid), $today);
		$out['prev'] = self::brief($prev);
		$out['noText'] = trim($old) === '' || trim($new) === '';
		$out['facts'] = array_slice($r['facts'], 0, 40);
		$out['unchanged'] = $r['unchanged'];
		$out['yearly'] = self::headline($r['facts']);
		if (!$brief) {
			$out['diff'] = TextDiff::diff($old, $new, $prev['date'], $doc['date']);
		}
		return $out;
	}

	/** predecessor by hand: an id, 0 for "none", null for "find it yourself"; false when one of the documents is not the user's */
	public function pick(string $uid, int $id, ?int $prev): bool {
		if ($this->store->getDoc($uid, $id) === null || $prev === $id || ($prev !== null && $prev > 0 && $this->store->getDoc($uid, $prev) === null)) {
			return false;
		}
		$p = $this->picked($uid);
		unset($p[$id]);
		if ($prev !== null) {
			$p[$id] = max(0, $prev);
		}
		$this->settings->setJson($uid, 'change_pairs', array_slice($p, -500, null, true));
		return true;
	}

	/**
	 * The newest change of every letter that comes again, all senders, most relevant first.
	 * @return array{items:list<array>,compared:int,quiet:int,senders:int,partial:bool,today:string}
	 */
	public function overview(string $uid): array {
		$start = microtime(true);
		$today = $this->insights->today();
		$since = Dates::addMonths($today, -self::MONTHS);
		$types = $this->settings->customTypes($uid);
		$groups = [];
		foreach ($this->store->docs($uid, ['status' => self::STATUS], 5000) as $d) {
			$k = self::sender($d);
			if ($k !== '' && $d['date'] !== null) {
				$groups[$k][] = CustomTypes::annotate($d, $types);
			}
		}
		// the documents come newest first, so the senders do too
		$groups = array_map([self::class, 'withoutCopies'], $groups);
		$groups = array_filter($groups, static fn ($g) => count($g) > 1 && $g[0]['date'] >= $since);
		$picked = $this->picked($uid);
		$own = $this->own($uid);
		$items = [];
		$compared = 0;
		$quiet = 0;
		$read = 0;
		$partial = false;
		foreach ($groups as $sender) {
			if ($read >= self::LIST_DOCS || microtime(true) - $start > self::SECONDS) {
				$partial = true;
				break;
			}
			$near = array_slice($sender, 0, self::PER_SENDER);
			$read += count($near);
			$texts = $this->store->texts($uid, array_column($near, 'id'), self::LIST_TEXT);
			$pairs = array_map(static fn ($d) => self::pairable($d, $texts[$d['id']] ?? ''), $near);
			$done = [];
			foreach ($near as $i => $doc) {
				if (isset($done[$doc['id']]) || $doc['date'] < $since) {
					continue;
				}
				// follow this letter back until a version that changed something
				$at = $i;
				$hit = null;
				$steps = 0;
				while ($at !== null && $steps < 4 && $near[$at]['date'] >= $since) {
					$new = $near[$at];
					$done[$new['id']] = true;
					$j = $this->previous($near, $pairs, $at, $picked[$new['id']] ?? null);
					if ($j === null) {
						break;
					}
					$steps++;
					$old = $near[$j];
					$r = $this->facts($new, $old, $texts[$old['id']] ?? '', $texts[$new['id']] ?? '', $sender, $own, $today);
					$compared++;
					$facts = array_values(array_filter($r['facts'], static fn ($f) => !$f['rolled'] && !in_array($f['kind'], ['date', 'period'], true)));
					if ($facts !== []) {
						$hit = ['doc' => self::brief($new), 'prev' => self::brief($old), 'how' => isset($picked[$new['id']]) ? 'manual' : 'auto', 'yearly' => self::headline($facts), 'iban' => $r['iban']['level'] ?? null,
							'count' => count($facts), 'facts' => array_map(static fn ($f) => array_intersect_key($f, array_flip(['kind', 'label', 'old', 'new', 'cur', 'unit', 'delta', 'pct', 'main', 'level', 'added'])), array_slice($facts, 0, 3))];
						$at = $j;
						break;
					}
					$at = $j;
				}
				// older versions of the same letter are the same story
				for ($n = 0; $at !== null && $n < self::PER_SENDER; $n++) {
					$done[$near[$at]['id']] = true;
					$at = $this->previous($near, $pairs, $at, $picked[$near[$at]['id']] ?? null);
				}
				if ($hit !== null) {
					$items[] = $hit;
				} elseif ($steps > 0) {
					$quiet++;
				}
			}
		}
		$rank = static function (array $x): array {
			$f = $x['facts'][0];
			return [$x['iban'] === 'warn' ? 1 : 0, abs($x['yearly']['cents'] ?? 0), in_array($f['kind'], ['notice', 'term', 'rate'], true) ? 1 : 0, abs((float)($f['pct'] ?? 0)), (string)$x['doc']['date'], $x['doc']['id']];
		};
		usort($items, static fn ($a, $b) => $rank($b) <=> $rank($a));
		return ['items' => array_slice($items, 0, 60), 'compared' => $compared, 'quiet' => $quiet, 'senders' => count($groups), 'partial' => $partial, 'today' => $today];
	}

	/** index of the predecessor inside the documents of one sender */
	private function previous(array $near, array $pairs, int $at, ?int $picked): ?int {
		if ($picked === 0) {
			return null;
		}
		$id = $picked ?? Predecessor::find($pairs[$at], array_slice($pairs, $at + 1))['id'];
		foreach ($near as $j => $d) {
			if ($d['id'] === $id && $j !== $at) {
				return $j;
			}
		}
		return null;
	}
}
