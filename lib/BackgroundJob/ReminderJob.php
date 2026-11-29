<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\BackgroundJob;

use OCA\Paperflow\Service\Reminders;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;

/** Hourly: notifications for deadlines that come within the reminder window of each user. */
class ReminderJob extends TimedJob {
	public function __construct(ITimeFactory $time, private Reminders $reminders) {
		parent::__construct($time);
		$this->setInterval(3600);
	}

	protected function run($argument): void {
		$this->reminders->run();
	}
}
