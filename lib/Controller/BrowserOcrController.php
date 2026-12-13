<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\ModuleRegistry;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;

/** Isolated browser runner; interactive entry points use the shared staged import flow. */
class BrowserOcrController extends Controller {
	public function __construct(
		IRequest $request,
		private Settings $settings,
		private IUserSession $session,
		private IURLGenerator $urls,
		private ModuleRegistry $modules,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(bool $embedded = false): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new RedirectResponse($this->urls->linkToRoute('paperflow.page.index'));
		}
		if (!$embedded) { return new RedirectResponse($this->urls->linkToRoute('paperflow.page.index') . '#settings/scanning'); }
		if (!$this->modules->enabled($uid, 'browser_ocr')) {
			return new DataDisplayResponse('Browser OCR is disabled. See Paperflow settings.', 403);
		}
		$this->settings->activate($uid);
		$file = fn (string $path) => $this->urls->linkTo(Application::APP_ID, $path);
		$versioned = fn (string $path) => $file($path) . '?v=' . substr(hash_file('sha256', dirname(__DIR__, 2) . '/' . $path), 0, 12);
		$r = new TemplateResponse(Application::APP_ID, 'browser-ocr', [
			'lang' => $this->settings->lang($uid),
			'embedded' => $embedded,
			'assets' => $file('assets/browser-ocr'),
			'fontAssets' => str_replace('placeholder.ttf', '', $this->urls->linkToRoute('paperflow.browserOcr.font', ['asset' => 'placeholder.ttf'])),
			'dataAssets' => $this->urls->linkToRoute('paperflow.browserOcr.asset', ['asset' => 'example.pdf']),
			'inbox' => $this->settings->inbox($uid),
			'dav' => $this->urls->linkTo('', 'remote.php') . '/dav/files/' . rawurlencode($uid),
			'app' => $this->urls->linkToRoute('paperflow.page.index'),
			'css' => $versioned('css/pf-browser-ocr.css'),
			'js' => [$versioned('js/pf-upload.js'), $file('assets/browser-ocr/tesseract/tesseract.min.js'), $file('assets/browser-ocr/pdf-lib/pdf-lib.min.js'), $versioned('js/pf-ocr-policy.js'), $versioned('js/pf-ocr-engine.js'), $versioned('js/pf-stack-engine.js'), $versioned('js/pf-browser-ocr.js')],
		], TemplateResponse::RENDER_AS_BLANK);
		$csp = new ContentSecurityPolicy();
		$csp->allowEvalWasm();
		$csp->addAllowedWorkerSrcDomain("'self'");
		$csp->addAllowedConnectDomain("'self'");
		$csp->addAllowedImageDomain('blob:');
		$csp->addAllowedImageDomain('data:');
		$r->setContentSecurityPolicy($csp);
		$r->addHeader('Cache-Control', 'no-store');
		$r->addHeader('Referrer-Policy', 'same-origin');
		return $r;
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function font(string $asset): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid) || !$this->modules->enabled($uid, 'browser_ocr') || preg_match('/^[A-Za-z0-9_-]+\.(pfb|ttf)$/D', $asset) !== 1) { return new DataDisplayResponse('', 404); }
		$path = dirname(__DIR__, 2) . '/assets/browser-ocr/pdfjs/standard_fonts/' . $asset;
		if (!is_file($path)) { return new DataDisplayResponse('', 404); }
		return new DataDisplayResponse((string)file_get_contents($path), 200, ['Content-Type' => 'application/octet-stream', 'Cache-Control' => 'private, max-age=86400']);
	}

	/** Nextcloud's static-file allowlist excludes PDF and gz; serve only these fixed app assets. */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function asset(string $asset): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		$files = [
			'example.pdf' => 'demo/image-only.pdf', 'mixed-example.pdf' => 'demo/mixed-page.pdf',
			'deu.traineddata.gz' => 'lang/deu.traineddata.gz', 'eng.traineddata.gz' => 'lang/eng.traineddata.gz',
			'osd.traineddata.gz' => 'lang/osd.traineddata.gz',
		];
		if ($uid === '' || !$this->settings->allowed($uid) || !$this->modules->enabled($uid, 'browser_ocr') || !isset($files[$asset])) {
			return new DataDisplayResponse('', 404);
		}
		$path = dirname(__DIR__, 2) . '/assets/browser-ocr/' . $files[$asset];
		if (!is_file($path)) {
			return new DataDisplayResponse('Browser OCR assets missing; run the asset build.', 503);
		}
		$r = new DataDisplayResponse((string)file_get_contents($path), 200, ['Content-Type' => str_ends_with($asset, '.pdf') ? 'application/pdf' : 'application/octet-stream']);
		$r->cacheFor(86400);
		return $r;
	}
}
