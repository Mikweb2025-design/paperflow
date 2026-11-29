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
		try {
			$r = $processor->processPending($uid, 25);
			$review->afterRun($uid, $r['docs']);
		} catch (\Throwable $e) {
			$logger->warning('Paperflow: inbox of ' . $uid . ' failed: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
		}
	}
}
