<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\CaseStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Reset;
use OCA\Paperflow\Mail\MailStore;
use OCP\IConfig;
use OCP\IDBConnection;
use Psr\Log\LoggerInterface;

/**
 * Factory reset of one user (issue #26): "start over". Which values go and which stay is decided in Domain\Reset; this class does it.
 * It only ever touches the user's own records, their own Paperflow settings and, if they ask for it, the files Paperflow knows of
 * (they move to the Nextcloud trash, they are not erased for good). Outside effects (calendar entries, public links, files) go first,
 * then the database in one transaction.
 */
class Resets {
	private const APP = 'paperflow';

	public function __construct(
		private Store $store,
		private CaseStore $cases,
		private MailStore $mail,
		private Processor $processor,
		private Calendar $calendar,
		private Shares $shares,
		private IConfig $config,
		private IDBConnection $db,
		private LoggerInterface $logger,
	) {
	}

	/** what a reset would remove, for the warning @return array<string,mixed> */
	public function preview(string $uid): array {
		$refs = $this->store->fileRefs($uid);
		$summary = Reset::summary([
			'docs' => count($refs),
			'files' => count(array_filter($refs, static fn (array $r): bool => $r['fileId'] > 0)),
			'cases' => $this->cases->countCases($uid),
			'rules' => count($this->store->rules($uid)),
			'mailAccounts' => count($this->mail->accounts($uid)),
			'links' => count(array_filter($this->shares->all($uid), static fn (array $e): bool => empty($e['revoked']) && empty($e['expired']))),
			'events' => count($this->calendarUris($uid, $refs)),
		]);
		$summary['token'] = Reset::TOKEN;
		return $summary;
	}

	/**
	 * @param array<string,mixed> $in keepSettings, keepFiles, confirm
	 * @return array<string,mixed> what was done
	 * @throws \InvalidArgumentException when the confirmation word is missing
	 */
	public function run(string $uid, array $in): array {
		$o = Reset::options($in);
		if (!$o['confirmed']) {
			throw new \InvalidArgumentException('confirm');
		}
		$refs = $this->store->fileRefs($uid);
		$out = ['docs' => count($refs), 'cases' => $this->cases->countCases($uid), 'events' => 0, 'links' => 0, 'files' => ['trashed' => 0, 'missing' => 0, 'failed' => 0], 'folders' => 0,
			'keepSettings' => $o['keepSettings'], 'keepFiles' => $o['keepFiles']];

		foreach ($this->calendarUris($uid, $refs) as $uri) {
			$this->calendar->delete($uid, $uri);
			$out['events']++;
		}
		// the log of "send to accountant" goes with the reset: its public links must not outlive it
		foreach ($this->shares->all($uid) as $e) {
			if (empty($e['revoked']) && isset($e['token']) && $this->shares->revoke($uid, (string)$e['token']) && empty($e['expired'])) {
				$out['links']++; // an expired link is cleaned up too, but it was not open, so it is not counted
			}
		}
		if (!$o['keepFiles']) {
			$made = $this->store->madeFolders($uid); // first: a file that goes takes its log entries with it (FileListener)
			foreach ($refs as $r) {
				$this->trashFile($uid, $r['fileId'], $out['files']);
			}
			$out['folders'] = $this->processor->clearFolders($uid, $made, array_map(static fn (array $r): string => (string)($r['path'] ?? ''), $refs));
		}
		foreach ($refs as $r) {
			$this->processor->deleteThumb($r['id']);
		}

		$this->db->beginTransaction();
		try {
			$this->store->wipe($uid, Reset::tables($o['keepSettings']));
			$this->db->commit();
		} catch (\Throwable $e) {
			$this->db->rollBack();
			throw $e;
		}
		foreach (Reset::keys($this->config->getUserKeys($uid, self::APP), $o['keepSettings']) as $k) {
			$this->config->deleteUserValue($uid, self::APP, $k);
		}
		$this->logger->info('Paperflow factory reset for a user: ' . json_encode($out), ['app' => 'paperflow']);
		return $out;
	}

	/** the calendar entries of documents and of case tasks @param list<array{id:int,fileId:int,calUri:?string}> $refs @return list<string> */
	private function calendarUris(string $uid, array $refs): array {
		$uris = [];
		foreach ($refs as $r) {
			if ($r['calUri'] !== null) {
				$uris[$r['calUri']] = true;
			}
		}
		foreach ($this->cases->allItems($uid) as $items) {
			foreach ($items as $i) {
				if (!empty($i['calUri'])) {
					$uris[(string)$i['calUri']] = true;
				}
			}
		}
		return array_map('strval', array_keys($uris));
	}

	/** @param array{trashed:int,missing:int,failed:int} $count */
	private function trashFile(string $uid, int $fileId, array &$count): void {
		if ($fileId > 0) {
			$count[$this->processor->trashFile($uid, $fileId)]++;
		}
	}
}
