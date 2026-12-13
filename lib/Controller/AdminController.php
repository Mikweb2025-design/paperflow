<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\Ai;
use OCA\Paperflow\Service\ServerOcr;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\ToolBox;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IGroupManager;
use OCP\IRequest;

/** Admin only (no NoAdminRequired attribute): configuration and tool detection. */
class AdminController extends Controller {
	public function __construct(IRequest $request, private Settings $settings, private ToolBox $tools, private ServerOcr $serverOcr, private Ai $ai, private IGroupManager $groups) {
		parent::__construct(Application::APP_ID, $request);
	}

	public function get(): JSONResponse {
		return new JSONResponse(['config' => $this->settings->adminAll(), 'groups' => array_map(fn ($g) => $g->getGID(), $this->groups->search('', 200))]);
	}

	public function save(): JSONResponse {
		$p = $this->request->getParams();
		unset($p['_route']);
		$bad = $this->settings->saveAdmin($p);
		if ($bad !== []) {
			return new JSONResponse(['error' => 'invalid', 'fields' => $bad], Http::STATUS_BAD_REQUEST);
		}
		return new JSONResponse(['config' => $this->settings->adminAll()]);
	}

	public function tools(): JSONResponse {
		return new JSONResponse($this->tools->status() + ['serverOcr' => $this->serverOcr->capabilities($this->tools->langArg(), upload: true), 'browserOcrLanguages' => Settings::BROWSER_OCR_LANGUAGES, 'ai' => $this->ai->status(), 'aiExternal' => $this->ai->externalStatus()]);
	}

	/** "test" button on the admin page: one classification against the configured provider */
	public function aiTest(): JSONResponse {
		return new JSONResponse($this->ai->test() + ['status' => $this->ai->externalStatus()]);
	}
}
