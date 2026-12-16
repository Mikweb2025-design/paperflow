<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\AppInfo;

use OCA\DAV\Events\SabrePluginAddEvent;
use OCA\Paperflow\Dashboard\DueWidget;
use OCA\Paperflow\Listener\FileListener;
use OCA\Paperflow\Listener\UserDeletedListener;
use OCA\Paperflow\Notification\Notifier;
use OCA\Paperflow\Search\DocumentProvider;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\Files\Events\Node\NodeCreatedEvent;
use OCP\Files\Events\Node\NodeDeletedEvent;
use OCP\Files\Events\Node\NodeRenamedEvent;
use OCP\Files\Events\Node\NodeWrittenEvent;
use OCP\User\Events\UserDeletedEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'paperflow';

	public function __construct() {
		parent::__construct(self::APP_ID);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerNotifierService(Notifier::class);
		foreach ([NodeCreatedEvent::class, NodeWrittenEvent::class, NodeRenamedEvent::class, NodeDeletedEvent::class, SabrePluginAddEvent::class] as $e) {
			$context->registerEventListener($e, FileListener::class);
		}
		$context->registerEventListener(UserDeletedEvent::class, UserDeletedListener::class);
		$context->registerSearchProvider(DocumentProvider::class);
		$context->registerDashboardWidget(DueWidget::class);
	}

	public function boot(IBootContext $context): void {
	}
}
