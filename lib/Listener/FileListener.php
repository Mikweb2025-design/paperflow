<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Listener;

use OCA\Paperflow\BackgroundJob\InboxJob;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Settings;
use OCP\BackgroundJob\IJobList;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\Files\Events\Node\NodeCreatedEvent;
use OCP\Files\Events\Node\NodeDeletedEvent;
use OCP\Files\Events\Node\NodeRenamedEvent;
use OCP\Files\Events\Node\NodeWrittenEvent;
use OCP\Files\File;
use Psr\Log\LoggerInterface;

/**
 * Fast pickup: a file written into an inbox queues a job for its owner (no work in the request itself).
 * Keeps documents in sync when the user renames, moves or deletes a filed file in the Files app.
 * @template-implements IEventListener<Event>
 */
class FileListener implements IEventListener {
	public function __construct(private Settings $settings, private IJobList $jobs, private Store $store, private LoggerInterface $logger) {
	}

	/** "/alice/files/Paperflow/Inbox/a.pdf" -> ["alice", "Paperflow/Inbox/a.pdf"] */
	public static function split(string $path): ?array {
		return preg_match('#^/([^/]+)/files/(.+)$#', $path, $m) === 1 ? [$m[1], $m[2]] : null;
	}

	public function handle(Event $event): void {
		try {
			if ($event instanceof NodeCreatedEvent || $event instanceof NodeWrittenEvent) {
				$node = $event->getNode();
				if (!$node instanceof File || ($p = self::split($node->getPath())) === null) {
					return;
				}
				[$uid, $rel] = $p;
				$inbox = $this->settings->inbox($uid);
				if (dirname($rel) !== $inbox || str_starts_with($node->getName(), '.') || !$this->settings->allowed($uid)) {
					return;
				}
				$this->settings->activate($uid);
				if (!$this->jobs->has(InboxJob::class, ['uid' => $uid])) {
					$this->jobs->add(InboxJob::class, ['uid' => $uid]);
				}
			} elseif ($event instanceof NodeRenamedEvent) {
				$target = $event->getTarget();
				if (!$target instanceof File) {
					return;
				}
				foreach ($this->store->allByFileId((int)$target->getId()) as $d) {
					$p = self::split($target->getPath());
					if ($p !== null && $p[0] === $d['uid'] && '/' . $p[1] !== $d['path']) {
						$this->store->updateDoc($d['uid'], (int)$d['id'], ['path' => '/' . $p[1], 'name' => $target->getName()]);
					}
				}
			} elseif ($event instanceof NodeDeletedEvent) {
				$node = $event->getNode();
				if (!$node instanceof File) {
					return;
				}
				foreach ($this->store->allByFileId((int)$node->getId()) as $d) {
					$this->store->deleteDoc((string)$d['uid'], (int)$d['id']);
				}
			}
		} catch (\Throwable $e) {
			$this->logger->debug('Paperflow file listener: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
	}
}
