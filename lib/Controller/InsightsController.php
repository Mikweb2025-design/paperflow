<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Insights;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataDownloadResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\File;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Subscriptions radar, warranty wallet, tax package and "ask your documents". */
class InsightsController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Insights $insights, private Settings $settings, private Processor $processor,
		private Store $store, private LoggerInterface $logger) {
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
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow insights: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	#[NoAdminRequired]
	public function subscriptions(): Response {
		return $this->run(fn (string $uid) => $this->insights->subscriptions($uid) + ['today' => $this->insights->today()]);
	}

	#[NoAdminRequired]
	public function warranties(): Response {
		return $this->run(fn (string $uid) => $this->insights->warranties($uid) + ['today' => $this->insights->today()]);
	}

	#[NoAdminRequired]
	public function tax(int $year = 0): Response {
		return $this->run(function (string $uid) use ($year) {
			$years = $this->insights->taxYears($uid);
			$y = $year > 0 ? $year : (int)($years[0] ?? date('Y'));
			$p = $this->insights->tax($uid, $y);
			unset($p['csv']);
			return $p + ['years' => $years, 'countrySetting' => $this->settings->country($uid)];
		});
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function taxPackage(int $year): Response {
		return $this->run(function (string $uid) use ($year) {
			$zip = $this->insights->taxZip($uid, $year, function (int $docId) use ($uid): ?string {
				$d = $this->store->getDoc($uid, $docId);
				$n = $d === null ? null : $this->processor->nodeById($uid, $d['fileId']);
				return $n instanceof File && $n->getSize() < 60 * 1024 * 1024 ? $n->getContent() : null;
			});
			$data = (string)file_get_contents($zip['path']);
			@unlink($zip['path']);
			return new DataDownloadResponse($data, $zip['name'], 'application/zip');
		});
	}

	#[NoAdminRequired]
	public function ask(string $q = ''): Response {
		return $this->run(fn (string $uid) => trim($q) === '' ? ['ok' => false, 'text' => ''] : $this->insights->ask($uid, $q));
	}
}
