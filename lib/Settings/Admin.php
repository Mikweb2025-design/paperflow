<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Settings;

use OCP\AppFramework\Http\TemplateResponse;
use OCP\Settings\ISettings;
use OCP\Util;

class Admin implements ISettings {
	public function getForm(): TemplateResponse {
		Util::addScript('paperflow', 'pf-i18n');
		Util::addScript('paperflow', 'pf-admin');
		Util::addStyle('paperflow', 'paperflow');
		Util::addStyle('paperflow', 'pf-import');
		return new TemplateResponse('paperflow', 'admin', [], '');
	}

	public function getSection(): string {
		return 'paperflow';
	}

	public function getPriority(): int {
		return 10;
	}
}
