<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Mail\MailException;
use OCA\Paperflow\Mail\MailService;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Mail-in endpoints for the logged-in user; every operation is scoped to the session user. */
class MailController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $session,
		private MailService $mail,
		private Settings $settings,
		private LoggerInterface $logger,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function uid(): string {
		return (string)$this->session->getUser()?->getUID();
	}

	private function guard(callable $fn): Response {
		$uid = $this->uid();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		try {
			$r = $fn($uid);
			return $r instanceof Response ? $r : new JSONResponse($r);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => 'invalid', 'fields' => explode(',', $e->getMessage())], Http::STATUS_BAD_REQUEST);
		} catch (MailException $e) {
			return new JSONResponse(['error' => $e->kind], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow mail API: ' . get_class($e), ['app' => 'paperflow']);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	private function body(): array {
		$p = $this->request->getParams();
		unset($p['_route']);
		return $p;
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function status(): Response {
		return $this->guard(fn (string $uid) => $this->mail->status($uid));
	}

	#[NoAdminRequired]
	public function save(): Response {
		return $this->guard(function (string $uid) {
			$b = $this->body();
			$id = isset($b['id']) && is_numeric($b['id']) ? (int)$b['id'] : null;
			unset($b['id']);
			return $this->mail->saveAccount($uid, $id, $b);
		});
	}

	#[NoAdminRequired]
	public function delete(int $id): Response {
		return $this->guard(function (string $uid) use ($id) {
			$this->mail->deleteAccount($uid, $id);
			return ['ok' => true, 'status' => $this->mail->status($uid)];
		});
	}

	#[NoAdminRequired]
	public function test(): Response {
		return $this->guard(function (string $uid) {
			$r = $this->mail->testConnection($uid, $this->body());
			return $this->rate($r);
		});
	}

	#[NoAdminRequired]
	public function preview(): Response {
		return $this->guard(function (string $uid) {
			$r = $this->mail->preview($uid, $this->body());
			return $this->rate($r);
		});
	}

	#[NoAdminRequired]
	public function allowSender(int $id): Response {
		return $this->guard(function (string $uid) use ($id) {
			$b = $this->body();
			return $this->mail->allowSender($uid, $id, (string)($b['sender'] ?? ''));
		});
	}

	#[NoAdminRequired]
	public function check(): Response {
		return $this->guard(function (string $uid) {
			$b = $this->body();
			$id = isset($b['accountId']) && is_numeric($b['accountId']) ? (int)$b['accountId'] : null;
			$r = $this->mail->checkNow($uid, $id);
			return $this->rate($r);
		});
	}

	private function rate(array $r): Response {
		if (!empty($r['rateLimited'])) {
			return new JSONResponse($r + ['error' => 'rate_limited'], Http::STATUS_TOO_MANY_REQUESTS);
		}
		return new JSONResponse($r);
	}
}
