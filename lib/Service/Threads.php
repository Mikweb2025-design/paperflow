<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Thread;

/**
 * "Red thread": computed on request from the stored text of the documents the user may see (own and shared). Only the
 * "I have answered this" marks are kept (user value thread_answered: document => date), one set per user.
 */
class Threads {
	private const DOCS = 3000;
	private const TEXT = 8000;
	private const SHOW = 40;

	public function __construct(private Store $store, private SpaceStore $spaces, private Spaces $access, private Settings $settings, private Insights $insights) {
	}

	/** @return array<int,string> */
	private function answered(string $uid): array {
		$out = [];
		foreach ($this->settings->json($uid, 'thread_answered', []) as $id => $date) {
			$out[(int)$id] = (string)$date;
		}
		return $out;
	}

	/** the documents this user may see, with their text @return list<array> */
	private function documents(string $me): array {
		$filter = ['status' => ['filed', 'review']];
		$docs = $this->access->withShared($me, $this->store->docs($me, $filter, self::DOCS), $filter, self::DOCS);
		// the text of a shared document is stored with the owner of its space; the ids above are already checked
		$owners = [];
		$byOwner = [];
		foreach ($docs as $d) {
			$owner = $me;
			if (!empty($d['shared'])) {
				$owner = $owners[$d['spaceId']] ??= (string)($this->spaces->get($d['spaceId'])['owner'] ?? '');
			}
			$byOwner[$owner][] = $d['id'];
		}
		$texts = [];
		foreach ($byOwner as $owner => $ids) {
			$texts += $owner === '' ? [] : $this->store->texts((string)$owner, $ids, self::TEXT);
		}
		$types = $this->settings->customTypes($me);
		$dates = array_column($docs, 'date', 'id');
		$out = [];
		foreach ($docs as $d) {
			// a copy of the same letter counts once; next year's letter with alike text is not a copy
			$orig = empty($d['dupOf']) ? null : ($dates[$d['dupOf']] ?? null);
			if ($orig !== null && $d['date'] !== null && abs(Dates::diffDays($orig, $d['date'])) < 6) {
				continue;
			}
			$d = CustomTypes::annotate($d, $types);
			$out[] = ['id' => $d['id'], 'name' => $d['name'], 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'base' => DocTypes::baseType($d), 'date' => $d['date'], 'amount' => $d['amount'], 'currency' => $d['currency'],
				'due' => $d['due'], 'paid' => $d['paid'], 'invoiceNo' => $d['invoiceNo'], 'shared' => !empty($d['shared']), 'text' => $texts[$d['id']] ?? ''];
		}
		return $out;
	}

	public function overview(string $me, string $q = ''): array {
		$today = $this->insights->today();
		$docs = $this->documents($me);
		$q = mb_substr(trim($q), 0, 40);
		$short = $q !== '' && strlen(Thread::key($q)) < 4;
		$threads = $short ? [] : Thread::build($docs, $this->answered($me), $today, $q === '' ? null : $q);
		$count = ['you' => 0, 'them' => 0, 'quiet' => 0, 'done' => 0];
		foreach ($threads as $t) {
			$count[$t['status']]++;
		}
		return ['threads' => array_slice($threads, 0, self::SHOW), 'total' => count($threads), 'count' => $count, 'docs' => count($docs), 'query' => $q, 'short' => $short, 'partial' => count($docs) >= self::DOCS, 'today' => $today];
	}

	/** the threads one document belongs to; the caller has checked that the user may see it */
	public function forDoc(string $me, int $id): array {
		$today = $this->insights->today();
		$mine = array_filter(Thread::build($this->documents($me), $this->answered($me), $today),
			static fn ($t) => in_array($id, array_column($t['knots'], 'docId'), true));
		return ['threads' => array_slice(array_values($mine), 0, 3), 'today' => $today];
	}

	/** "I have answered this" (or take it back); the caller has checked that the user may see the document */
	public function mark(string $me, int $id, bool $on): void {
		$a = $this->answered($me);
		unset($a[$id]);
		if ($on) {
			$a[$id] = $this->insights->today();
		}
		$this->settings->setJson($me, 'thread_answered', array_slice($a, -500, null, true));
	}
}
