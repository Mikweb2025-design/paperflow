<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\ModuleRegistry;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\IUserSession;

class ModulesController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private ModuleRegistry $modules) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function index(): JSONResponse {
		$uid = (string)$this->session->getUser()?->getUID();
		return $uid !== '' && $this->settings->allowed($uid)
			? new JSONResponse(['modules' => $this->modules->all($uid)])
			: new JSONResponse(['error' => 'forbidden'], 403);
	}

	#[NoAdminRequired]
	public function update(string $id): JSONResponse {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], 403);
		}
		$params = $this->request->getParams();
		if (!is_bool($params['enabled'] ?? null) || array_diff(array_keys($params), ['id', 'enabled', '_route']) !== []) {
			return new JSONResponse(['error' => 'invalid'], 400);
		}
		try {
			return new JSONResponse(['module' => $this->modules->setEnabled($uid, $id, $params['enabled'])]);
		} catch (\DomainException) {
			return new JSONResponse(['error' => 'module_unavailable'], 403);
		} catch (\InvalidArgumentException) {
			return new JSONResponse(['error' => 'unknown_module'], 404);
		}
	}
}
