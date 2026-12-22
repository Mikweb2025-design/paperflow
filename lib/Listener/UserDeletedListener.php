<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Listener;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\Files\AppData\IAppDataFactory;
use OCP\User\Events\UserDeletedEvent;

/** @template-implements IEventListener<Event> */
class UserDeletedListener implements IEventListener {
	public function __construct(private Store $store, private IAppDataFactory $appDataFactory, private SpaceStore $spaces) {
	}

	public function handle(Event $event): void {
		if ($event instanceof UserDeletedEvent) {
			$uid = $event->getUser()->getUID();
			$this->removeStoredFiles($this->store->docIds($uid));
			$this->store->purgeUser($uid);
			$this->spaces->purgeUser($uid);
		}
	}

	/** the thumbnails and the stored text locations (they contain recognized text) live in the app data folder, not in the user's files */
	private function removeStoredFiles(array $ids): void {
		try {
			$folder = $this->appDataFactory->get(Application::APP_ID)->getFolder('thumbs');
		} catch (\Throwable) {
			return;
		}
		foreach ($ids as $id) {
			foreach ([$id . '.jpg', $id . '-pdf-evidence.json'] as $name) {
				try {
					$folder->getFile($name)->delete();
				} catch (\Throwable) {
				}
			}
		}
	}
}
