<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\BackgroundJob;

use OCA\Paperflow\Mail\MailService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;

/** Every 10 minutes: check due Mail-in accounts per user with per-run limits and jittered next checks. */
class MailJob extends TimedJob {
	public function __construct(ITimeFactory $time, private MailService $mail) {
		parent::__construct($time);
		$this->setInterval(600);
	}

	protected function run($argument): void {
		$this->mail->runJob();
	}
}
