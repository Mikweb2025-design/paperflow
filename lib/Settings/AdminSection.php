<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Settings;

use OCP\IURLGenerator;
use OCP\Settings\IIconSection;

class AdminSection implements IIconSection {
	public function __construct(private IURLGenerator $urls) {
	}

	public function getID(): string {
		return 'paperflow';
	}

	public function getName(): string {
		return 'Paperflow';
	}

	public function getPriority(): int {
		return 75;
	}

	public function getIcon(): string {
		return $this->urls->imagePath('paperflow', 'app-dark.svg');
	}
}
