<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\CaseStore;
use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Dates;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Notification\IManager;

/** Sends one notification per document and due date, "remind_days" before the date (also when the date is close already). */
class Reminders {
	public function __construct(private Store $store, private IManager $notifications, private Settings $settings, private ITimeFactory $time, private Cancellations $cancellations, private CaseStore $caseStore, private SpaceStore $spaces) {
	}

	/** who gets a shared document's reminders: the owner and every member (phase 3); personal documents only their owner @return list<string> */
	private function recipients(array $d): array {
		if (empty($d['spaceId']) || !$this->settings->spacesEnabled()) {
			return [(string)$d['uid']];
		}
		$s = $this->spaces->get((int)$d['spaceId']);
		if ($s === null) {
			return [(string)$d['uid']];
		}
		return array_values(array_unique(array_merge([(string)$s['owner']], array_column($this->spaces->members((int)$d['spaceId']), 'uid'))));
	}

	private function notify(string $ruid, string $object, string $id, string $subject, array $params): void {
		$n = $this->notifications->createNotification();
		$n->setApp('paperflow')->setUser($ruid)->setObject($object, $id);
		$this->notifications->markProcessed($n);
		$n->setDateTime(new \DateTime('@' . $this->time->getTime()))->setSubject($subject, $params);
		$this->notifications->notify($n);
	}

	/** @return int notifications sent */
	public function run(?string $today = null): int {
		$today ??= date('Y-m-d', $this->time->getTime());
		$sent = 0;
		$days = [];
		foreach ($this->store->dueForReminder($today, Dates::addDays($today, 90)) as $d) {
			if (!empty($d['dupOf'])) {
				continue;
			}
			$shared = !empty($d['spaceId']);
			// personal documents keep the one "reminded" marker; shared ones track who already got theirs (pf_reminder_sent)
			if (!$shared && $d['reminded'] === $d['due']) {
				continue;
			}
			foreach ($this->recipients($d) as $ruid) {
				if (!isset($days[$ruid])) {
					$days[$ruid] = $this->settings->allowed($ruid) ? (int)$this->settings->get($ruid, 'remind_days') : -1;
				}
				if ($days[$ruid] < 0 || Dates::diffDays($today, $d['due']) > $days[$ruid]) {
					continue;
				}
				if ($shared && $this->store->reminderSent((int)$d['id'], 'due', $ruid, (string)$d['due'], 0)) {
					continue;
				}
				$this->notify($ruid, 'doc', (string)$d['id'], 'due', [
					'kind' => $d['dueKind'] ?? 'payment', 'due' => $d['due'], 'correspondent' => $d['correspondent'], 'type' => $d['type'],
					'amount' => $d['amount'], 'currency' => $d['currency'], 'name' => $d['name'], 'shared' => $shared,
				]);
				if ($shared) {
					$this->store->markReminderSent((int)$d['id'], 'due', $ruid, (string)$d['due'], 0, $this->time->getTime());
				} else {
					$this->store->updateDoc($d['uid'], $d['id'], ['reminded' => $d['due']]);
				}
				$sent++;
			}
		}
		return $sent + $this->warranties($today) + $this->cancellationFollowUps() + $this->yearStories($today) + $this->caseTodos($today);
	}

	/** open to-dos of open cases: one notification per item and due date, "remind_days" before it (same rule as the document deadlines) */
	public function caseTodos(string $today): int {
		$sent = 0;
		$days = [];
		foreach ($this->caseStore->dueItems(null, $today, Dates::addDays($today, 90)) as $i) {
			$uid = $i['uid'];
			if (!isset($days[$uid])) {
				$days[$uid] = $this->settings->allowed($uid) ? (int)$this->settings->get($uid, 'remind_days') : -1;
			}
			if ($days[$uid] < 0 || ($i['kind'] === 'document' && $i['docId'] !== null) || $i['reminded'] === $i['due'] || Dates::diffDays($today, (string)$i['due']) > $days[$uid]) {
				continue;
			}
			$n = $this->notifications->createNotification();
			$n->setApp('paperflow')->setUser($uid)->setObject('case', (string)$i['id']);
			$this->notifications->markProcessed($n);
			$n->setDateTime(new \DateTime('@' . $this->time->getTime()))->setSubject('case_due', ['label' => $i['label'], 'case' => $i['caseTitle'], 'caseId' => $i['caseId'], 'due' => $i['due']]);
			$this->notifications->notify($n);
			$this->caseStore->updateItem($uid, $i['caseId'], $i['id'], ['reminded' => $i['due']]);
			$sent++;
		}
		return $sent;
	}

	/** "Your Paperwork Year" is ready: once per user and year, from 20 December until 10 January (users can switch it off) */
	public function yearStories(string $today): int {
		$md = substr($today, 5);
		$year = $md >= '12-20' ? (int)substr($today, 0, 4) : ($md <= '01-10' ? (int)substr($today, 0, 4) - 1 : 0);
		if ($year === 0) {
			return 0;
		}
		$sent = 0;
		foreach ($this->settings->activeUsers() as $uid) {
			if ($this->settings->get($uid, 'notify_year') !== '1' || $this->settings->get($uid, 'story_year') === (string)$year) {
				continue;
			}
			$n = $this->notifications->createNotification();
			$n->setApp('paperflow')->setUser($uid)->setObject('year', (string)$year);
			$this->notifications->markProcessed($n);
			$n->setDateTime(new \DateTime('@' . $this->time->getTime()))->setSubject('year', ['year' => $year]);
			$this->notifications->notify($n);
			$this->settings->set($uid, 'story_year', (string)$year);
			$sent++;
		}
		return $sent;
	}

	/** a sent cancellation without an answer after 21 days, or bills after the end: one notification per state */
	public function cancellationFollowUps(): int {
		$sent = 0;
		foreach ($this->settings->activeUsers() as $uid) {
			if ($this->cancellations->stored($uid) === []) {
				continue;
			}
			foreach ($this->cancellations->all($uid) as $c) {
				if (!$c['nudge'] || ($c['notified'] ?? null) === $c['status']) {
					continue;
				}
				$n = $this->notifications->createNotification();
				$n->setApp('paperflow')->setUser($uid)->setObject('cancel', (string)$c['id']);
				$this->notifications->markProcessed($n);
				$n->setDateTime(new \DateTime('@' . $this->time->getTime()))->setSubject('cancel', [
					'status' => $c['status'], 'correspondent' => $c['correspondent'], 'sentAt' => $c['sentAt'], 'days' => $c['daysSinceSent'],
				]);
				$this->notifications->notify($n);
				$this->cancellations->markNotified($uid, (string)$c['id'], (string)$c['status']);
				$sent++;
			}
		}
		return $sent;
	}

	/** warranty ends: one notification 90, 30 and 7 days before (Warranty::REMIND); shared documents remind every member */
	public function warranties(string $today): int {
		$sent = 0;
		foreach ($this->store->warrantiesEnding($today, Dates::addDays($today, 90)) as $d) {
			$left = Dates::diffDays($today, (string)$d['warrantyEnd']);
			$bucket = null;
			foreach ([7, 30, 90] as $b) {
				if ($left <= $b) {
					$bucket = $b;
					break;
				}
			}
			if ($bucket === null) {
				continue;
			}
			$shared = !empty($d['spaceId']);
			if (!$shared && $d['wReminded'] !== null && $d['wReminded'] <= $bucket) {
				continue;
			}
			foreach ($this->recipients($d) as $ruid) {
				if (!$this->settings->allowed($ruid)) {
					continue;
				}
				if ($shared && $this->store->reminderSent((int)$d['id'], 'warranty', $ruid, (string)$d['warrantyEnd'], $bucket)) {
					continue;
				}
				$this->notify($ruid, 'warranty', (string)$d['id'], 'warranty', [
					'product' => $d['product'] ?: ($d['correspondent'] ?? ''), 'end' => $d['warrantyEnd'], 'days' => $left, 'name' => $d['name'], 'shared' => $shared,
				]);
				if ($shared) {
					$this->store->markReminderSent((int)$d['id'], 'warranty', $ruid, (string)$d['warrantyEnd'], $bucket, $this->time->getTime());
				} else {
					$this->store->updateDoc($d['uid'], $d['id'], ['wReminded' => $bucket]);
				}
				$sent++;
			}
		}
		return $sent;
	}
}
