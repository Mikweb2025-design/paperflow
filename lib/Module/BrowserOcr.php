<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Module;

use OCA\Paperflow\Domain\ModuleDefinition;

final class BrowserOcr {
	public static function definition(): ModuleDefinition {
		return new ModuleDefinition('browser_ocr', 'module_browser_ocr', 'module_browser_ocr_desc', 'pf-module-browser-ocr', 'scan', ['import-preprocessor', 'pdf-stack'], userConfigurable: false);
	}
}
