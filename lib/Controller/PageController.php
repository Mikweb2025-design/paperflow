<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\Util;

class PageController extends Controller {
	public function __construct(IRequest $request) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): TemplateResponse {
		foreach (['pf-i18n', 'pf-core', 'pf-charts', 'pf-machine', 'pf-qr', 'pf-insights', 'pf-money', 'pf-app'] as $s) {
			Util::addScript(Application::APP_ID, $s);
		}
		Util::addStyle(Application::APP_ID, 'paperflow');
		return new TemplateResponse(Application::APP_ID, 'main');
	}
}
