<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\Expenses;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataDownloadResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Expense reports (Insights -> Expenses): create, edit, submit, export, share. */
class ExpensesController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private Expenses $expenses, private LoggerInterface $logger) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function run(callable $fn): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		try {
			$r = $fn($uid);
			return $r instanceof Response ? $r : new JSONResponse($r);
		} catch (NotFoundException) {
			return new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => 'invalid', 'fields' => explode(',', $e->getMessage())], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow expenses: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	private function body(): array {
		$p = $this->request->getParams();
		unset($p['_route'], $p['id'], $p['logId'], $p['kind']);
		return $p;
	}

	#[NoAdminRequired]
	public function index(): Response {
		return $this->run(fn (string $uid) => $this->expenses->overview($uid));
	}

	#[NoAdminRequired]
	public function candidates(): Response {
		return $this->run(fn (string $uid) => $this->expenses->candidates($uid, $this->body()));
	}

	#[NoAdminRequired]
	public function preview(): Response {
		return $this->run(fn (string $uid) => $this->expenses->preview($uid, $this->body()));
	}

	#[NoAdminRequired]
	public function create(): Response {
		return $this->run(fn (string $uid) => $this->expenses->save($uid, null, $this->body()));
	}

	#[NoAdminRequired]
	public function show(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->get($uid, $id));
	}

	#[NoAdminRequired]
	public function update(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->save($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function destroy(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->delete($uid, $id));
	}

	#[NoAdminRequired]
	public function status(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->setStatus($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function export(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->export($uid, $id));
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function download(int $id, string $kind): Response {
		return $this->run(function (string $uid) use ($id, $kind) {
			$f = $this->expenses->download($uid, $id, $kind);
			return new DataDownloadResponse($f['data'], $f['name'], $f['mime']);
		});
	}

	#[NoAdminRequired]
	public function share(int $id): Response {
		return $this->run(fn (string $uid) => $this->expenses->share($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function undo(int $logId): Response {
		return $this->run(fn (string $uid) => $this->expenses->undoDelete($uid, $logId));
	}

	#[NoAdminRequired]
	public function dismiss(): Response {
		return $this->run(function (string $uid) {
			$this->expenses->dismissSuggestion($uid, (string)($this->body()['key'] ?? ''));
			return ['ok' => true];
		});
	}
}
