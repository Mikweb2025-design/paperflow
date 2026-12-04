<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\AlertPlan;
use OCP\AppFramework\Utility\ITimeFactory;

/**
 * What the bell in the top bar shows: deadlines that are due soon (or overdue), documents waiting for review for days,
 * documents that failed, and the inbox backlog. Every item has a stable key so "seen" survives reloads.
 */
class Alerts {
	public function __construct(private Store $store, private Settings $settings, private Processor $processor, private ITimeFactory $time) {
	}

	/** @return array{items:list<array>,unread:int,counts:array<string,int>,pending:int,today:string} */
	public function forUser(string $uid): array {
		$now = $this->time->getTime();
		$today = date('Y-m-d', $now);
		$docs = $this->store->docs($uid, ['status' => ['filed', 'review', 'error', 'processing']], 3000);
		$r = AlertPlan::summarize(AlertPlan::build($docs, $today, $now), $this->settings->json($uid, 'alerts_seen', []));
		return $r + ['pending' => count($this->processor->pendingInfo($uid)), 'today' => $today];
	}

	/** @param list<string> $keys */
	public function markSeen(string $uid, array $keys): void {
		$have = $this->settings->json($uid, 'alerts_seen', []);
		$all = array_slice(array_values(array_unique(array_merge($have, array_map('strval', $keys)))), -300);
		$this->settings->setJson($uid, 'alerts_seen', $all);
	}
}
