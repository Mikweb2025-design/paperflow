<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The items of the notification bell, from document records: deadlines that are due within two weeks (or overdue),
 * documents waiting for review for days, documents that failed or hang in processing. Every item has a stable key.
 */
final class AlertPlan {
	public const HORIZON_DAYS = 14;
	public const STALE_REVIEW_DAYS = 3;
	public const STALE_PROCESSING_SECONDS = 3600;
	public const MAX_ITEMS = 40;

	/**
	 * @param list<array> $docs Store::doc shape
	 * @return list<array{key:string,kind:string,docId:int,title:string,text:string,date:?string,days:?int,action:string}>
	 */
	public static function build(array $docs, string $today, int $now): array {
		$items = [];
		foreach ($docs as $d) {
			$label = (string)($d['correspondent'] ?: $d['name']);
			$status = (string)$d['status'];
			if ($status === 'error') {
				$items[] = ['key' => 'err:' . $d['id'] . ':' . $d['updated'], 'kind' => 'error', 'docId' => $d['id'], 'title' => $label, 'text' => (string)($d['error'] ?? ''), 'date' => null, 'days' => null, 'action' => 'reprocess', 'sort' => 1];
				continue;
			}
			if ($status === 'processing') {
				if ($now - (int)$d['updated'] > self::STALE_PROCESSING_SECONDS) {
					$items[] = ['key' => 'stale:' . $d['id'] . ':' . $d['updated'], 'kind' => 'stale', 'docId' => $d['id'], 'title' => $label, 'text' => '', 'date' => null, 'days' => null, 'action' => 'reprocess', 'sort' => 2];
				}
				continue;
			}
			if ($status === 'review') {
				$since = (int)($d['updated'] ?: $d['created']);
				if ($now - $since > self::STALE_REVIEW_DAYS * 86400) {
					$items[] = ['key' => 'rev:' . $d['id'], 'kind' => 'review', 'docId' => $d['id'], 'title' => $label, 'text' => '', 'date' => null, 'days' => (int)floor(($now - $since) / 86400), 'action' => 'open', 'sort' => 4];
				}
				continue;
			}
			if ($status !== 'filed' || !empty($d['paid'])) {
				continue;
			}
			$seen = [];
			$dls = (array)($d['fields']['deadlines'] ?? []);
			if (($d['due'] ?? null) !== null && ($d['dueKind'] ?? null) !== null) {
				$dls[] = ['kind' => $d['dueKind'], 'date' => $d['due']];
			}
			foreach ($dls as $dl) {
				$date = (string)($dl['date'] ?? '');
				$kind = (string)($dl['kind'] ?? 'payment');
				if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) !== 1 || isset($seen[$kind . $date]) || $kind === 'warranty') {
					continue;
				}
				$seen[$kind . $date] = true;
				$days = Dates::diffDays($today, $date);
				if ($days > self::HORIZON_DAYS) {
					continue;
				}
				$items[] = ['key' => 'due:' . $d['id'] . ':' . $kind . ':' . $date, 'kind' => 'due', 'dueKind' => $kind, 'docId' => $d['id'], 'title' => $label, 'text' => '', 'date' => $date, 'days' => $days,
					'amount' => $d['amount'] ?? null, 'currency' => $d['currency'] ?? null, 'urgency' => Deadlines::urgency($date, $today), 'action' => $kind === 'payment' && ($d['amount'] ?? 0) > 0 ? 'paid' : 'open', 'sort' => $days < 0 ? 0 : 3];
			}
		}
		usort($items, fn ($a, $b) => [$a['sort'], $a['days'] ?? 0, $a['title'], $a['key']] <=> [$b['sort'], $b['days'] ?? 0, $b['title'], $b['key']]);
		$items = array_slice($items, 0, self::MAX_ITEMS);
		foreach ($items as &$it) {
			unset($it['sort']);
		}
		return $items;
	}

	/**
	 * @param list<array> $items
	 * @param list<string> $seen keys the user has already seen
	 * @return array{items:list<array>,unread:int,counts:array<string,int>}
	 */
	public static function summarize(array $items, array $seen): array {
		$flip = array_flip($seen);
		$unread = 0;
		$counts = ['due' => 0, 'overdue' => 0, 'review' => 0, 'error' => 0, 'stale' => 0];
		foreach ($items as &$it) {
			$it['seen'] = isset($flip[$it['key']]);
			$unread += $it['seen'] ? 0 : 1;
			$c = $it['kind'] === 'due' && $it['days'] < 0 ? 'overdue' : $it['kind'];
			$counts[$c]++;
		}
		return ['items' => $items, 'unread' => $unread, 'counts' => $counts];
	}
}
