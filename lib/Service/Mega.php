<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\Retention;
use OCA\Paperflow\Domain\Savings;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\YearStory;
use OCP\AppFramework\Utility\ITimeFactory;

/** Savings Finder, Retention Advisor and the year story: the Nextcloud side of the pure modules in lib/Domain. */
class Mega {
	public function __construct(private Store $store, private Settings $settings, private Insights $insights, private Cancellations $cancellations, private Processor $processor, private ITimeFactory $time) {
	}

	// ---- savings -------------------------------------------------------------------------------------------------

	private function savingsState(string $uid): array {
		$s = $this->settings->json($uid, 'savings', []);
		return ['dismissed' => array_values(array_filter((array)($s['dismissed'] ?? []), 'is_string')), 'snoozed' => (array)($s['snoozed'] ?? []), 'saved' => array_values((array)($s['saved'] ?? []))];
	}

	public function savings(string $uid): array {
		$today = $this->insights->today();
		$st = $this->savingsState($uid);
		$records = $this->insights->records($uid);
		$subs = Recurrence::analyze($records, $today);
		$hidden = $st['dismissed'];
		foreach ($st['snoozed'] as $id => $until) {
			if (is_string($until) && $until >= $today) {
				$hidden[] = (string)$id;
			}
		}
		$cancelled = [];
		foreach ($this->cancellations->all($uid) as $c) {
			$cancelled[] = $c['id'];
		}
		$r = Savings::find($records, $subs, $today, ['dismissed' => $hidden, 'cancelled' => $cancelled]);
		// stale unpaid bills (probably paid long ago) are noise: only the recent ones, at most five
		$fees = 0;
		$r['cards'] = array_values(array_filter($r['cards'], function ($c) use (&$fees) {
			return $c['kind'] !== 'overdue_fee_risk' || ($c['confidence'] !== 'low' && ++$fees <= 5);
		}));
		$sum = Savings::summarize($st['dismissed'], $st['saved'], $r['cards']);
		$docs = [];
		foreach ($r['cards'] as $c) {
			foreach ($c['evidenceDocIds'] as $id) {
				foreach ($records as $d) {
					if ($d['id'] === $id) {
						$docs[$id] = ['id' => $id, 'name' => $d['correspondent'] ?: $d['name'], 'date' => $d['date'], 'type' => $d['type'], 'amount' => $d['amount'], 'currency' => $d['currency']];
					}
				}
			}
		}
		return $r + ['summary' => $sum, 'docs' => (object)$docs, 'today' => $today, 'snoozed' => count($st['snoozed'])];
	}

	/** dismiss / snooze / saved / restore a card */
	public function savingsAction(string $uid, string $action, string $id, int $cents = 0, int $days = 30): array {
		if (preg_match('/^[0-9a-f]{12}$/', $id) !== 1) {
			throw new \InvalidArgumentException('id');
		}
		$st = $this->savingsState($uid);
		$today = $this->insights->today();
		switch ($action) {
			case 'dismiss':
				$st['dismissed'] = array_values(array_unique(array_merge($st['dismissed'], [$id])));
				break;
			case 'restore':
				$st['dismissed'] = array_values(array_diff($st['dismissed'], [$id]));
				unset($st['snoozed'][$id]);
				break;
			case 'snooze':
				$st['snoozed'][$id] = Dates::addDays($today, max(1, min(365, $days)));
				break;
			case 'saved':
				$st['saved'] = array_values(array_filter($st['saved'], fn ($x) => ($x['id'] ?? '') !== $id));
				$st['saved'][] = ['id' => $id, 'cents' => max(0, min(100000000, $cents)), 'date' => $today];
				$st['dismissed'] = array_values(array_unique(array_merge($st['dismissed'], [$id])));
				break;
			default:
				throw new \InvalidArgumentException('action');
		}
		$this->settings->setJson($uid, 'savings', ['dismissed' => array_slice($st['dismissed'], -500), 'snoozed' => array_slice($st['snoozed'], -200, null, true), 'saved' => array_slice($st['saved'], -500)]);
		return $this->savings($uid);
	}

	// ---- retention -----------------------------------------------------------------------------------------------

	public function retentionSettings(string $uid): array {
		$s = $this->settings->json($uid, 'retention', []);
		$country = strtoupper((string)($s['country'] ?? ''));
		if (!in_array($country, ['DE', 'AT', 'CH', 'IT', 'GENERIC'], true)) {
			$country = ['de' => 'DE', 'it' => 'IT'][$this->settings->lang($uid)] ?? 'GENERIC';
		}
		$ctx = ($s['context'] ?? '') === 'business' ? 'business' : 'private';
		return ['country' => $country === 'GENERIC' ? 'generic' : $country, 'context' => $ctx];
	}

	public function saveRetentionSettings(string $uid, array $in): array {
		$cur = $this->retentionSettings($uid);
		if (isset($in['country']) && in_array(strtoupper((string)$in['country']), ['DE', 'AT', 'CH', 'IT', 'GENERIC'], true)) {
			$cur['country'] = strtoupper((string)$in['country']) === 'GENERIC' ? 'generic' : strtoupper((string)$in['country']);
		}
		if (isset($in['context']) && in_array($in['context'], ['private', 'business'], true)) {
			$cur['context'] = $in['context'];
		}
		$this->settings->setJson($uid, 'retention', $cur);
		return $cur;
	}

	public function retention(string $uid): array {
		$set = $this->retentionSettings($uid);
		$today = $this->insights->today();
		$records = $this->insights->records($uid, false);
		$sum = Retention::summary($records, $today, $set + ['limit' => 200]);
		$byId = [];
		foreach ($records as $d) {
			$byId[$d['id']] = $d;
		}
		foreach ($sum['removable'] as &$r) {
			$r['name'] = $byId[$r['id']]['correspondent'] ?? '';
		}
		unset($r);
		$holds = array_values(array_map(fn ($d) => ['id' => $d['id'], 'name' => $d['correspondent'] ?: $d['name'], 'type' => $d['type'], 'date' => $d['date']], array_filter($records, fn ($d) => !empty($d['legalHold']))));
				$removed = 0;
		foreach ($this->store->docs($uid, ['status' => ['ignored']], 5000) as $d) {
			if (!empty($d['fields']['retiredFrom'])) {
				$removed++;
			}
		}
		return $sum + ['settings' => $set, 'today' => $today, 'holds' => $holds, 'removedFolder' => 'Paperflow/Removed', 'removedCount' => $removed, 'currency' => 'EUR'];
	}

	/** keep forever (legal hold) on or off */
	public function hold(string $uid, array $ids, bool $hold): int {
		$n = 0;
		foreach (array_slice(array_unique(array_map('intval', $ids)), 0, 500) as $id) {
			$d = $this->store->getDoc($uid, $id);
			if ($d === null) {
				continue;
			}
			$f = $d['fields'];
			if ($hold) {
				$f['hold'] = true;
			} else {
				unset($f['hold']);
			}
			$this->store->updateDoc($uid, $id, ['fields' => $f]);
			$n++;
		}
		return $n;
	}

	/** only what Retention says is removable and not held: moved to the Removed folder as one undoable batch */
	public function remove(string $uid, array $ids): array {
		$set = $this->retentionSettings($uid);
		$today = $this->insights->today();
		$ok = [];
		foreach ($this->insights->records($uid, false) as $d) {
			if (in_array($d['id'], array_map('intval', $ids), true) && Retention::assess($d, $set + ['today' => $today])['status'] === 'removable' && empty($d['legalHold'])) {
				$ok[$d['id']] = true;
			}
		}
		$logIds = [];
		$done = [];
		$failed = 0;
		foreach (array_slice(array_keys($ok), 0, 500) as $id) {
			try {
				$r = $this->processor->retire($uid, $id, 'Paperflow/Removed');
				$logIds[] = $r['logId'];
				$done[] = $id;
			} catch (\Throwable) {
				$failed++;
			}
		}
		$logId = null;
		if ($logIds !== []) {
			$logId = $this->store->addLog($uid, 0, 'bulk', [['op' => 'batch', 'what' => 'retention', 'value' => null, 'logIds' => $logIds, 'docIds' => $done, 'summary' => ['count' => count($done)]]], $this->time->getTime());
		}
		return ['removed' => count($done), 'failed' => $failed, 'skipped' => count($ids) - count($done) - $failed, 'logId' => $logId];
	}

	// ---- year story ------------------------------------------------------------------------------------------------

	public function years(string $uid): array {
		$now = (int)substr($this->insights->today(), 0, 4);
		return array_values(array_filter($this->insights->taxYears($uid), fn ($y) => $y <= $now));
	}

	public function story(string $uid, int $year): array {
		$records = $this->insights->records($uid);
		$today = $this->insights->today();
		$subs = Recurrence::analyze($records, $today);
		$sv = $this->savingsState($uid);
		$found = 0;
		foreach ($this->savings($uid)['cards'] as $c) {
			$found += (int)($c['yearlyCents'] ?? 0);
		}
		$saved = 0;
		foreach ($sv['saved'] as $x) {
			if (str_starts_with((string)($x['date'] ?? ''), (string)$year)) {
				$saved += (int)($x['cents'] ?? 0);
			}
		}
		$story = YearStory::build($records, $subs, ['today' => $today, 'customTypes' => $this->settings->customTypes($uid), 'savings' => ['foundCents' => $found, 'savedCents' => $saved]], $year, $this->settings->lang($uid));
		return $story + ['years' => $this->years($uid)];
	}

	public function shareable(string $uid, int $year, array $ticks): array {
		$allowed = [];
		foreach (array_intersect(['amounts', 'biggest', 'senders'], $ticks) as $k) {
			$allowed[$k] = true;
		}
		return YearStory::shareable($this->story($uid, $year), $allowed);
	}
}
