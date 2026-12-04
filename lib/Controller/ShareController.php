<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Domain\ShareGuard;
use OCA\Paperflow\Service\Extractor;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\NoSameSiteCookieRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/**
 * Web Share Target of the installed phone app (Android: Share -> Paperflow, from any app).
 * The service worker normally catches the share and the page uploads it with its own request token. This endpoint is the
 * fallback when no worker is active: it takes the multipart POST of the browser, which cannot carry a CSRF token, so it
 * accepts only requests the browser itself marks as coming from this site or from the installed app ("Sec-Fetch-Site"
 * same-origin / same-site / none), only files of the known kinds and only into the user's own inbox folder.
 */
class ShareController extends Controller {
	public const MAX_FILES = 20;

	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private Processor $processor, private IURLGenerator $urls, private LoggerInterface $logger) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[NoSameSiteCookieRequired]
	public function receive(): Response {
		if (!ShareGuard::trustedSite((string)$this->request->getHeader('Sec-Fetch-Site'))) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		$up = $this->request->getUploadedFile('files');
		$list = [];
		if (is_array($up) && isset($up['name'])) {
			foreach ((array)$up['name'] as $i => $name) {
				$list[] = ['name' => (string)$name, 'tmp' => (string)((array)$up['tmp_name'])[$i], 'error' => (int)((array)$up['error'])[$i], 'type' => (string)((array)($up['type'] ?? []))[$i]];
			}
		}
		$max = (int)$this->settings->admin('max_mb') * 1024 * 1024;
		$stored = 0;
		foreach (array_slice($list, 0, self::MAX_FILES) as $f) {
			$name = basename(str_replace('\\', '/', $f['name']));
			if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp']) || filesize($f['tmp']) > $max || !Extractor::supported($f['type'], $name)) {
				continue;
			}
			try {
				$this->processor->writeFile($uid, $this->settings->inbox($uid), $name, (string)file_get_contents($f['tmp']));
				$stored++;
			} catch (\Throwable $e) {
				$this->logger->warning('Paperflow share target: ' . $e->getMessage(), ['app' => Application::APP_ID]);
			}
		}
		$this->settings->activate($uid);
		return new RedirectResponse($this->urls->linkToRoute('paperflow.page.index') . '#inbox', Http::STATUS_SEE_OTHER);
	}
}
