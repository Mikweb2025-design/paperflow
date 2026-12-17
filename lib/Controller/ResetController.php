<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\Resets;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Factory reset (issue #26): the warning with the counts, and the reset itself. Always the signed-in user's own data. */
class ResetController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private Resets $resets, private LoggerInterface $logger) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function uid(): string {
		$uid = (string)$this->session->getUser()?->getUID();
		return $uid !== '' && $this->settings->allowed($uid) ? $uid : '';
	}

	#[NoAdminRequired]
	public function preview(): JSONResponse {
		$uid = $this->uid();
		if ($uid === '') {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		return new JSONResponse($this->resets->preview($uid));
	}

	#[NoAdminRequired]
	public function run(): JSONResponse {
		$uid = $this->uid();
		if ($uid === '') {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		$p = $this->request->getParams();
		unset($p['_route']);
		try {
			return new JSONResponse($this->resets->run($uid, $p));
		} catch (\InvalidArgumentException) {
			return new JSONResponse(['error' => 'invalid', 'fields' => ['confirm']], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow reset: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}
}
