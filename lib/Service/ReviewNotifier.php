<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Notification\IManager;

/** One notification "N documents need a look" per user, replaced after each background run that left documents for review. */
class ReviewNotifier {
	public function __construct(private IManager $notifications, private Store $store, private Settings $settings, private ITimeFactory $time) {
	}

	public function afterRun(string $uid, array $processed): void {
		$new = array_filter($processed, fn ($d) => ($d['status'] ?? '') === 'review');
		if ($new === [] || $this->settings->get($uid, 'notify_review') !== '1') {
			return;
		}
		$n = count($this->store->docs($uid, ['status' => 'review'], 500));
		$x = $this->notifications->createNotification();
		$x->setApp('paperflow')->setUser($uid)->setObject('review', 'queue');
		$this->notifications->markProcessed($x);
		$x->setDateTime(new \DateTime('@' . $this->time->getTime()))->setSubject('review', ['n' => $n]);
		$this->notifications->notify($x);
	}
}
