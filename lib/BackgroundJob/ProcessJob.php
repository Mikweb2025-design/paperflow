<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\BackgroundJob;

use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\ReviewNotifier;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\IJob;
use OCP\BackgroundJob\TimedJob;
use OCP\Lock\ILockingProvider;
use OCP\Lock\LockedException;
use Psr\Log\LoggerInterface;

/** Every 5 minutes: processes what waits in the inboxes of the users of the app. */
class ProcessJob extends TimedJob {
	public function __construct(ITimeFactory $time, private Settings $settings, private Processor $processor, private ReviewNotifier $review, private LoggerInterface $logger) {
		parent::__construct($time);
		$this->setInterval(300);
		$this->setTimeSensitivity(IJob::TIME_SENSITIVE);
	}

	protected function run($argument): void {
		foreach ($this->settings->activeUsers() as $uid) {
			self::processUser($uid, $this->processor, $this->review, $this->logger);
		}
	}

	public static function processUser(string $uid, Processor $processor, ReviewNotifier $review, LoggerInterface $logger): void {
		$locks = \OCP\Server::get(ILockingProvider::class);
		$key = 'paperflow/process/' . $uid;
		try {
			$locks->acquireLock($key, ILockingProvider::LOCK_EXCLUSIVE, 'Paperflow inbox of ' . $uid);
		} catch (LockedException) {
			return; // another worker is on it and will pick up what is waiting
		}
		try {
			// files that arrive while the batch runs are taken in the next round
			for ($round = 0; $round < 5; $round++) {
				$r = $processor->processPending($uid, 25);
				$review->afterRun($uid, $r['docs']);
				if ($r['docs'] === [] || $r['remaining'] === 0) {
					break;
				}
			}
		} catch (\Throwable $e) {
			$logger->warning('Paperflow: inbox of ' . $uid . ' failed: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
		} finally {
			try {
				$locks->releaseLock($key, ILockingProvider::LOCK_EXCLUSIVE);
			} catch (\Throwable) {
			}
		}
	}

	/** used by the file listener right after an upload */
	public static function processUserNow(string $uid): void {
		self::processUser($uid, \OCP\Server::get(Processor::class), \OCP\Server::get(ReviewNotifier::class), \OCP\Server::get(LoggerInterface::class));
	}
}
