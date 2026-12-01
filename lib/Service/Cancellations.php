<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Cancellation;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\MiniPdf;
use OCP\Accounts\IAccountManager;
use OCP\IUserManager;
use Psr\Log\LoggerInterface;

/**
 * The cancellation assistant for one user: a letter draft for a subscription or contract of the radar, the PDF in
 * /Paperflow/Outbox, and the follow-up of every cancellation that was sent (stored as a user value, a short list).
 */
class Cancellations {
	public const OUTBOX = 'Paperflow/Outbox';
	public const MAX = 200;

	public function __construct(private Insights $insights, private Settings $settings, private Processor $processor, private IUserManager $users,
		private IAccountManager $accounts, private LoggerInterface $logger) {
	}

	/** @return list<array> */
	public function stored(string $uid): array {
		$l = json_decode($this->settings->get($uid, 'cancellations'), true);
		return is_array($l) ? array_values(array_filter($l, 'is_array')) : [];
	}

	private function store(string $uid, array $list): void {
		$this->settings->set($uid, 'cancellations', (string)json_encode(array_slice(array_values($list), -self::MAX), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	}

	private function item(string $uid, string $itemId): ?array {
		foreach ($this->insights->subscriptions($uid)['items'] as $it) {
			if ($it['id'] === $itemId) {
				return $it;
			}
		}
		return null;
	}

	/** the user's own name and address: what was used last time, else the Nextcloud profile */
	public function sender(string $uid): array {
		$s = json_decode($this->settings->get($uid, 'sender'), true);
		if (is_array($s) && trim((string)($s['name'] ?? '')) !== '') {
			return ['name' => (string)$s['name'], 'lines' => array_values(array_map('strval', (array)($s['lines'] ?? []))), 'place' => (string)($s['place'] ?? '')];
		}
		$user = $this->users->get($uid);
		$lines = [];
		try {
			if ($user !== null) {
				$addr = trim((string)$this->accounts->getAccount($user)->getProperty(IAccountManager::PROPERTY_ADDRESS)->getValue());
				$lines = array_values(array_filter(array_map('trim', preg_split('/\r?\n|,\s*/', $addr) ?: [])));
			}
		} catch (\Throwable $e) {
			$this->logger->debug('Paperflow: no profile address: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
		return ['name' => $user?->getDisplayName() ?? $uid, 'lines' => $lines, 'place' => ''];
	}

	/** everything the letter form needs, prefilled from the documents of this subscription */
	public function draft(string $uid, string $itemId): ?array {
		$it = $this->item($uid, $itemId);
		if ($it === null) {
			return null;
		}
		$ids = array_flip($it['docIds']);
		$all = $this->insights->records($uid);
		$docs = array_values(array_filter($all, fn ($r) => isset($ids[$r['id']])));
		// contracts first, then the newest bills
		usort($docs, fn ($a, $b) => (($b['type'] === 'contract') <=> ($a['type'] === 'contract')) ?: strcmp((string)$b['date'], (string)$a['date']));
		$refs = [];
		$address = [];
		$product = null;
		foreach ($docs as $d) {
			$refs += Cancellation::references((string)$d['text']);
			if ($address === []) {
				$address = Cancellation::address((string)$d['text'], (string)$it['correspondent']);
			}
			if ($product === null && $d['type'] === 'contract' && !empty($d['title']) && mb_strlen((string)$d['title']) <= 60) {
				$product = (string)$d['title'];
			}
		}
		$today = $this->insights->today();
		$c = $it['contract'] ?? null;
		$recentUp = $it['priceUp'] && $it['lastChange'] !== null && Dates::diffDays((string)$it['lastChange']['date'], $today) <= 92;
		$sender = $this->sender($uid);
		if ($sender['lines'] === [] && $sender['name'] !== '') {
			// the own address as printed in the address window of the documents
			usort($all, fn ($a, $b) => strcmp((string)$b['date'], (string)$a['date']));
			foreach (array_slice($all, 0, 60) as $r) {
				$own = Cancellation::address((string)$r['text'], $sender['name']);
				if ($own !== []) {
					$sender['lines'] = $own;
					break;
				}
			}
		}
		$input = [
			'lang' => $this->settings->lang($uid), 'today' => $today, 'place' => $sender['place'], 'sender' => ['name' => $sender['name'], 'lines' => $sender['lines']],
			'recipient' => ['name' => $it['correspondent'], 'lines' => $address], 'refs' => $refs, 'effective' => $c['end'] ?? null, 'product' => $product,
			'reason' => $recentUp ? 'price_up' : null, 'pct' => $recentUp ? $it['lastChange']['pct'] : null,
		];
		return [
			'item' => ['id' => $it['id'], 'correspondent' => $it['correspondent'], 'yearly' => $it['yearly'], 'currency' => $it['currency'], 'period' => $it['period'],
				'contract' => $c, 'priceUp' => $it['priceUp'], 'lastChange' => $it['lastChange']],
			'input' => $input, 'letter' => Cancellation::letter($input), 'tracking' => $this->find($uid, $itemId),
		];
	}

	private static function lines(mixed $v, int $max = 4): array {
		$l = is_array($v) ? $v : preg_split('/\r?\n/', (string)$v);
		return array_slice(array_values(array_filter(array_map(fn ($x) => mb_substr(trim((string)$x), 0, 80), $l ?: []), fn ($x) => $x !== '')), 0, $max);
	}

	/** letter from the (edited) form -> PDF in the outbox + follow-up entry */
	public function create(string $uid, string $itemId, array $in): ?array {
		$d = $this->draft($uid, $itemId);
		if ($d === null) {
			return null;
		}
		$x = $d['input'];
		$x['sender'] = ['name' => mb_substr(trim((string)($in['sender']['name'] ?? $x['sender']['name'])), 0, 80), 'lines' => self::lines($in['sender']['lines'] ?? $x['sender']['lines'])];
		$x['recipient'] = ['name' => mb_substr(trim((string)($in['recipient']['name'] ?? $x['recipient']['name'])), 0, 120), 'lines' => self::lines($in['recipient']['lines'] ?? $x['recipient']['lines'])];
		$x['place'] = mb_substr(trim((string)($in['place'] ?? $x['place'])), 0, 60);
		if (isset($in['refs']) && is_array($in['refs'])) {
			$x['refs'] = [];
			foreach (['customer', 'contract', 'policy', 'phone', 'meter'] as $k) {
				$v = mb_substr(trim((string)($in['refs'][$k] ?? '')), 0, 40);
				if ($v !== '') {
					$x['refs'][$k] = $v;
				}
			}
		}
		if (array_key_exists('effective', $in)) {
			$e = (string)$in['effective'];
			$x['effective'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', $e) === 1 && Dates::make((int)substr($e, 0, 4), (int)substr($e, 5, 2), (int)substr($e, 8, 2)) !== null ? $e : null;
		}
		if (isset($in['lang']) && in_array($in['lang'], ['de', 'it', 'en'], true)) {
			$x['lang'] = $in['lang'];
		}
		if (array_key_exists('priceUp', $in)) {
			$x['reason'] = $in['priceUp'] ? 'price_up' : null;
		}
		if (isset($in['product'])) {
			$p = mb_substr(trim((string)$in['product']), 0, 60);
			$x['product'] = $p === '' ? null : $p;
		}
		if ($x['sender']['name'] === '' || $x['recipient']['name'] === '') {
			throw new \InvalidArgumentException('name_missing');
		}
		$letter = Cancellation::letter($x);
		$file = $this->processor->writeFile($uid, self::OUTBOX, $letter['filename'], MiniPdf::letter($letter));
		$this->settings->set($uid, 'sender', (string)json_encode(['name' => $x['sender']['name'], 'lines' => $x['sender']['lines'], 'place' => $x['place']], JSON_UNESCAPED_UNICODE));
		$list = array_values(array_filter($this->stored($uid), fn ($c) => ($c['id'] ?? '') !== $itemId));
		$entry = ['id' => $itemId, 'correspondent' => $d['item']['correspondent'], 'sentAt' => $x['today'], 'effective' => $x['effective'], 'path' => $file['path'],
			'fileId' => $file['fileId'], 'lang' => $x['lang'], 'reason' => $x['reason'], 'yearly' => $d['item']['yearly'], 'currency' => $d['item']['currency']];
		$list[] = $entry;
		$this->store($uid, $list);
		return ['file' => $file, 'letter' => $letter, 'tracking' => $this->find($uid, $itemId)];
	}

	/** one entry with its follow-up state */
	public function find(string $uid, string $itemId): ?array {
		foreach ($this->all($uid) as $c) {
			if ($c['id'] === $itemId) {
				return $c;
			}
		}
		return null;
	}

	/** all sent cancellations with their follow-up (confirmation found? still billed?) @return list<array> */
	public function all(string $uid, ?array $records = null): array {
		$list = $this->stored($uid);
		if ($list === []) {
			return [];
		}
		$records ??= $this->insights->records($uid);
		$today = $this->insights->today();
		$out = [];
		foreach ($list as $c) {
			if (empty($c['id']) || empty($c['sentAt'])) {
				continue;
			}
			$out[] = $c + Cancellation::follow($c, $records, $today);
		}
		return $out;
	}

	/** subscription id => end date, for the cash flow forecast */
	public function ended(string $uid): array {
		$m = [];
		foreach ($this->stored($uid) as $c) {
			if (!empty($c['id']) && !empty($c['effective'])) {
				$m[(string)$c['id']] = (string)$c['effective'];
			}
		}
		return $m;
	}

	public function update(string $uid, string $itemId, ?string $confirmedAt, bool $remove = false): bool {
		$list = $this->stored($uid);
		$found = false;
		foreach ($list as $i => $c) {
			if (($c['id'] ?? '') !== $itemId) {
				continue;
			}
			$found = true;
			if ($remove) {
				unset($list[$i]);
			} else {
				$list[$i]['confirmedAt'] = $confirmedAt;
			}
		}
		if ($found) {
			$this->store($uid, $list);
		}
		return $found;
	}

	/** remember which follow-up state a notification was sent for */
	public function markNotified(string $uid, string $itemId, string $status): void {
		$list = $this->stored($uid);
		foreach ($list as $i => $c) {
			if (($c['id'] ?? '') === $itemId) {
				$list[$i]['notified'] = $status;
			}
		}
		$this->store($uid, $list);
	}
}
