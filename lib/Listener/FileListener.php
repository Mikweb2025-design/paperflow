<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Listener;

use OCA\DAV\Events\SabrePluginAddEvent;
use OCA\Paperflow\BackgroundJob\InboxJob;
use OCA\Paperflow\BackgroundJob\ProcessJob;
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
use Sabre\HTTP\ResponseInterface;

/**
 * Fast pickup: a file written into an inbox queues a job for its owner (no work in the request itself).
 * Keeps documents in sync when the user renames, moves or deletes a filed file in the Files app.
 * @template-implements IEventListener<Event>
 */
class FileListener implements IEventListener {
	private static bool $hasDavResponseHook = false;
	/** @var array<string, bool> whether each scheduled owner has been processed in this request */
	private static array $scheduled = [];

	public function __construct(private Settings $settings, private IJobList $jobs, private Store $store, private LoggerInterface $logger) {
	}

	/** "/alice/files/Paperflow/Inbox/a.pdf" -> ["alice", "Paperflow/Inbox/a.pdf"] */
	public static function split(string $path): ?array {
		return preg_match('#^/([^/]+)/files/(.+)$#', $path, $m) === 1 ? [$m[1], $m[2]] : null;
	}

	private function scanNow(string $uid): void {
		if (PHP_SAPI === 'cli' || isset(self::$scheduled[$uid]) || $this->settings->get($uid, 'instant') === '0') {
			return;
		}
		if (self::$scheduled === [] && !self::$hasDavResponseHook) {
			register_shutdown_function(self::processScheduled(...));
		}
		self::$scheduled[$uid] = false;
	}

	private static function processScheduled(): void {
		if (self::$scheduled === []) {
			return;
		}
		if (function_exists('fastcgi_finish_request')) {
			fastcgi_finish_request();
		}
		ignore_user_abort(true);
		@set_time_limit(290);
		foreach (self::$scheduled as $uid => $processed) {
			if ($processed) {
				continue;
			}
			self::$scheduled[$uid] = true;
			try {
				ProcessJob::processUserNow((string)$uid);
			} catch (\Throwable) {
			}
		}
	}

	public function handle(Event $event): void {
		try {
			if ($event instanceof SabrePluginAddEvent) {
				self::$hasDavResponseHook = true;
				// Run after WebDAV releases its upload locks and sends the response, before
				// Nextcloud clears the locking provider's cached shared locks at shutdown.
				$event->getServer()->on('afterResponse', static function ($request, ResponseInterface $response): void {
					if ($response->getStatus() < 400) {
						self::processScheduled();
					}
				}, 200);
			} elseif ($event instanceof NodeCreatedEvent || $event instanceof NodeWrittenEvent) {
				$node = $event->getNode();
				if (!$node instanceof File || ($p = self::split($node->getPath())) === null) {
					return;
				}
				[$uid, $rel] = $p;
				$inboxes = $this->settings->inboxes($uid);
				if (str_starts_with($node->getName(), '.')) {
					return;
				}
				if (!in_array(dirname($rel), $inboxes, true)) {
					// a member of a shared space wrote into its inbox: the work belongs to the owner of the folder
					$owner = basename(dirname($rel)) === 'Inbox' ? (string)$node->getOwner()?->getUID() : '';
					if ($owner === '' || $owner === $uid || $this->settings->spaceFolders($owner) === []) {
						return;
					}
					$uid = $owner;
				}
				if (!$this->settings->allowed($uid)) {
					return;
				}
				$this->settings->activate($uid);
				if (!$this->jobs->has(InboxJob::class, ['uid' => $uid])) {
					$this->jobs->add(InboxJob::class, ['uid' => $uid]);
				}
				$this->scanNow($uid);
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
