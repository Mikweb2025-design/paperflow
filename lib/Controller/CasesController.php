<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\CaseLimitException;
use OCA\Paperflow\Service\Cases;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\StreamResponse;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Cases (Vorgänge, pratiche): every action works on the cases of the signed-in user only; other people's ids answer "not found". */
class CasesController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private Cases $cases, private LoggerInterface $logger) {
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
		} catch (CaseLimitException $e) {
			return new JSONResponse(['error' => 'too_big', 'reason' => $e->reason, 'limit' => $e->limit, 'actual' => $e->actual], Http::STATUS_REQUEST_ENTITY_TOO_LARGE);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => 'invalid', 'fields' => explode(',', $e->getMessage())], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			// the class and the message only: never the text of a document
			$this->logger->error('Paperflow cases: ' . get_class($e) . ' ' . $e->getMessage(), ['app' => 'paperflow']);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/** the JSON body (the route parameters of the URL are never part of it) */
	private function body(string ...$drop): array {
		$p = $this->request->getParams();
		unset($p['_route'], $p['id']);
		foreach ($drop as $k) {
			unset($p[$k]);
		}
		return $p;
	}

	#[NoAdminRequired]
	public function index(): Response {
		return $this->run(fn (string $uid) => $this->cases->overview($uid));
	}

	#[NoAdminRequired]
	public function create(): Response {
		return $this->run(fn (string $uid) => $this->cases->create($uid, $this->body()));
	}

	#[NoAdminRequired]
	public function show(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->get($uid, $id));
	}

	#[NoAdminRequired]
	public function update(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->update($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function destroy(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->delete($uid, $id));
	}

	#[NoAdminRequired]
	public function status(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->setStatus($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function ofDoc(int $docId): Response {
		return $this->run(fn (string $uid) => $this->cases->ofDoc($uid, $docId));
	}

	#[NoAdminRequired]
	public function itemAdd(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->addItem($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function itemUpdate(int $id, int $item): Response {
		return $this->run(fn (string $uid) => $this->cases->updateItem($uid, $id, $item, $this->body('item')));
	}

	#[NoAdminRequired]
	public function itemDelete(int $id, int $item): Response {
		return $this->run(fn (string $uid) => $this->cases->deleteItem($uid, $id, $item));
	}

	#[NoAdminRequired]
	public function eventAdd(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->addEvent($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function eventDelete(int $id, int $event): Response {
		return $this->run(fn (string $uid) => $this->cases->deleteEvent($uid, $id, $event));
	}

	#[NoAdminRequired]
	public function attach(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->attach($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function detach(int $id, int $doc): Response {
		return $this->run(fn (string $uid) => $this->cases->detach($uid, $id, $doc));
	}

	#[NoAdminRequired]
	public function suggestions(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->suggestions($uid, $id));
	}

	#[NoAdminRequired]
	public function arrivals(int $id, int $since = 0, int $slot = 0): Response {
		return $this->run(fn (string $uid) => $this->cases->arrivals($uid, $id, $since, $slot > 0 ? $slot : null));
	}

	#[NoAdminRequired]
	public function fill(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->fill($uid, $id, $this->body()));
	}

	#[NoAdminRequired]
	public function undo(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->undo($uid, $id));
	}

	/** builds the dossier (ZIP, index.pdf, optional merged PDF): at most 6 builds in 10 minutes per user */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 6, period: 600)]
	public function dossier(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->dossier($uid, $id));
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function download(int $id, string $kind): Response {
		return $this->run(function (string $uid) use ($id, $kind) {
			$f = $this->cases->dossierFile($uid, $id, $kind);
			$h = $f['node']->fopen('r');
			if (!is_resource($h)) {
				throw new NotFoundException('file');
			}
			$r = new StreamResponse($h);
			$r->addHeader('Content-Type', $f['mime']);
			$r->addHeader('Content-Disposition', 'attachment; filename="' . $f['name'] . '"');
			$r->addHeader('Content-Length', (string)$f['node']->getSize());
			$r->addHeader('X-Content-Type-Options', 'nosniff');
			return $r;
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 600)]
	public function share(int $id): Response {
		return $this->run(fn (string $uid) => $this->cases->share($uid, $id, $this->body()));
	}
}
