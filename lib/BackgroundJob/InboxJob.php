<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\BackgroundJob;

use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\ReviewNotifier;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\QueuedJob;
use Psr\Log\LoggerInterface;

/** Queued by the file listener when something lands in an inbox: the next cron run picks it up without waiting for the 5-minute job. */
class InboxJob extends QueuedJob {
	public function __construct(ITimeFactory $time, private Processor $processor, private ReviewNotifier $review, private LoggerInterface $logger) {
		parent::__construct($time);
	}

	protected function run($argument): void {
		$uid = (string)($argument['uid'] ?? '');
		if ($uid !== '') {
			ProcessJob::processUser($uid, $this->processor, $this->review, $this->logger);
		}
	}
}
