<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\Spaces;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

class SpacesController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $session,
		private Spaces $spaces,
		private Processor $processor,
		private Settings $settings,
		private LoggerInterface $logger,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function guard(callable $fn): JSONResponse {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		$this->processor->setActor($uid);
		try {
			return new JSONResponse($fn($uid));
		} catch (NotFoundException) {
			return new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow spaces: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	#[NoAdminRequired]
	public function index(): JSONResponse {
		return $this->guard(fn (string $uid) => ['spaces' => $this->spaces->list($uid)]);
	}

	#[NoAdminRequired]
	public function create(string $name = ''): JSONResponse {
		return $this->guard(function (string $uid) use ($name) {
			$id = $this->spaces->create($uid, $name);
			return ['id' => $id, 'spaces' => $this->spaces->list($uid)];
		});
	}

	#[NoAdminRequired]
	public function setMember(int $id, string $user = '', string $role = 'editor'): JSONResponse {
		return $this->guard(function (string $uid) use ($id, $user, $role) {
			$this->spaces->setMember($uid, $id, $user, $role);
			return ['spaces' => $this->spaces->list($uid)];
		});
	}

	#[NoAdminRequired]
	public function removeMember(int $id, string $user): JSONResponse {
		return $this->guard(function (string $uid) use ($id, $user) {
			$this->spaces->removeMember($uid, $id, $user);
			return ['spaces' => $this->spaces->list($uid)];
		});
	}

	#[NoAdminRequired]
	public function delete(int $id): JSONResponse {
		return $this->guard(function (string $uid) use ($id) {
			$this->spaces->delete($uid, $id);
			return ['spaces' => $this->spaces->list($uid)];
		});
	}

	/** an own document into a space, or back to the personal archive (space empty) */
	#[NoAdminRequired]
	public function move(int $id, $space = null): JSONResponse {
		return $this->guard(fn (string $uid) => $this->processor->setSpace($uid, $id, empty($space) ? null : (int)$space));
	}
}
