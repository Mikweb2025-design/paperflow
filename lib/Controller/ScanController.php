<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Domain\ScannerAssets;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\ModuleRegistry;
use OCP\App\IAppManager;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\EmptyContentSecurityPolicy;
use OCP\AppFramework\Http\FeaturePolicy;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;

/**
 * Phone document camera (/apps/paperflow/scan): a standalone full-screen page (own <head>, no Nextcloud layout, so
 * iOS reads our manifest, icon and title for "Add to Home Screen") plus its PWA assets.
 * OCR results use private staging and explicit text review; image-only saves use WebDAV.
 */
class ScanController extends Controller {
	/** names served by asset(); the route requirement in appinfo/routes.php must list the same */
	public const ASSETS = ['manifest.webmanifest', 'sw.js', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

	public const NAME = ['en' => 'Paperflow Scan', 'de' => 'Paperflow Scan', 'it' => 'Paperflow Scan'];
	public const DESCRIPTION = [
		'en' => 'Scan paper documents into your Paperflow inbox',
		'de' => 'Papierdokumente in den Paperflow-Posteingang scannen',
		'it' => 'Scansiona documenti cartacei nella posta di Paperflow',
	];
	private const BG = '#07080f';

	public function __construct(
		IRequest $request,
		private Settings $settings,
		private IUserSession $session,
		private IURLGenerator $urls,
		private IAppManager $apps,
		private ModuleRegistry $modules,
		private \OCA\Paperflow\Service\Spaces $spaces,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): Response {
		$user = $this->session->getUser();
		$uid = $user ? $user->getUID() : '';
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new RedirectResponse($this->urls->linkToRoute('paperflow.page.index'));
		}
		$this->settings->activate($uid);
		$lang = $this->settings->lang($uid);
		$v = rawurlencode($this->scannerVersion());
		$file = fn (string $path) => $this->urls->linkTo(Application::APP_ID, $path) . '?v=' . $v;
		$scan = $this->urls->linkToRoute('paperflow.scan.index');
		$asset = fn (string $a) => $this->urls->linkToRoute('paperflow.scan.asset', ['asset' => $a]);
		$params = [
			'lang' => $lang,
			'title' => self::NAME[$lang] ?? self::NAME['en'],
			'uid' => $uid,
			'inbox' => $this->settings->inbox($uid),
			// other places a scan may go to: shared spaces this user can add to
			'spaces' => json_encode(array_values(array_map(fn (array $s) => ['id' => $s['id'], 'name' => $s['name'], 'inbox' => $s['inbox']],
				array_filter($this->spaces->list($uid), fn (array $s) => $s['inbox'] !== null && $s['role'] === 'editor'))), JSON_UNESCAPED_UNICODE),
			'dav' => $this->urls->linkTo('', 'remote.php') . '/dav/files/' . rawurlencode($uid),
			'app' => $this->urls->linkToRoute('paperflow.page.index'),
			'scan' => $scan,
			'manifest' => $asset('manifest.webmanifest'),
			'sw' => $asset('sw.js'),
			'icon' => $asset('icon-192.png'),
			'apple' => $asset('icon-180.png'),
			'css' => [$file('css/pf-scan.css')],
			'browserOcr' => $this->modules->enabled($uid, 'browser_ocr'),
			'scanAuto' => $this->settings->get($uid, 'scan_auto') !== '0',
			'js' => array_map(fn ($name) => $file('js/' . $name . '.js'), ['pf-i18n', 'pf-upload', 'pf-core', 'pf-modules', 'pf-ocr-policy', 'pf-browser-capabilities', 'pf-import', 'pf-module-browser-ocr', 'pf-scan-ocr', 'pf-pdfbuild', 'pf-scan']),
			'bg' => self::BG,
		];
		$r = new TemplateResponse(Application::APP_ID, 'scan', $params, TemplateResponse::RENDER_AS_BLANK);
		$r->setContentSecurityPolicy(self::csp());
		$fp = new FeaturePolicy();
		$fp->addAllowedCameraDomain("'self'");
		$r->setFeaturePolicy($fp);
		// the modern header; Nextcloud itself only sends the legacy Feature-Policy
		$r->addHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
		$r->addHeader('Referrer-Policy', 'same-origin');
		$r->addHeader('Cache-Control', 'no-store');
		return $r;
	}

	/**
	 * Merged by Nextcloud with its default policy (which adds the script nonce): own files, blob: images (page
	 * thumbnails), camera stream (srcObject needs no source, media-src covers blob playback), service worker,
	 * WebDAV upload on the same origin.
	 */
	public static function csp(): ContentSecurityPolicy {
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedImageDomain("'self'");
		$csp->addAllowedImageDomain('blob:');
		$csp->addAllowedImageDomain('data:');
		$csp->addAllowedMediaDomain("'self'");
		$csp->addAllowedMediaDomain('blob:');
		$csp->addAllowedMediaDomain('mediastream:');
		$csp->addAllowedConnectDomain("'self'");
		$csp->addAllowedFrameDomain("'self'");
		$csp->addAllowedWorkerSrcDomain("'self'");
		$csp->addAllowedWorkerSrcDomain('blob:');
		return $csp;
	}

	/** Manifest, service worker and icons. Public: browsers fetch the manifest and icons without cookies. No user data. */
	#[PublicPage]
	#[NoCSRFRequired]
	public function asset(string $asset): Response {
		$lang = $this->lang();
		switch ($asset) {
			case 'manifest.webmanifest':
				$body = json_encode($this->manifest($lang), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
				$r = new DataDisplayResponse((string)$body, Http::STATUS_OK, ['Content-Type' => 'application/manifest+json; charset=utf-8']);
				$r->cacheFor(3600);
				return $r;
			case 'sw.js':
				$r = new DataDisplayResponse($this->serviceWorker(), Http::STATUS_OK, ['Content-Type' => 'text/javascript; charset=utf-8']);
				$csp = new EmptyContentSecurityPolicy();
				$csp->addAllowedConnectDomain("'self'");
				$r->setContentSecurityPolicy($csp);
				// the worker lives at /scan/sw.js but controls the page /scan itself
				$r->addHeader('Service-Worker-Allowed', $this->urls->linkToRoute('paperflow.scan.index'));
				$r->addHeader('Cache-Control', 'no-cache');
				return $r;
			case 'icon-180.png':
			case 'icon-192.png':
			case 'icon-512.png':
				$png = base64_decode(self::ICONS[(int)substr($asset, 5, 3)], true);
				$r = new DataDisplayResponse((string)$png, Http::STATUS_OK, ['Content-Type' => 'image/png']);
				$r->cacheFor(86400 * 7);
				return $r;
		}
		return new DataDisplayResponse('', Http::STATUS_NOT_FOUND);
	}

	/** @return array<string,mixed> */
	public function manifest(string $lang): array {
		$scan = $this->urls->linkToRoute('paperflow.scan.index');
		$icon = fn (string $s) => $this->urls->linkToRoute('paperflow.scan.asset', ['asset' => 'icon-' . $s . '.png']);
		return [
			'id' => $scan,
			'name' => 'Paperflow',
			'short_name' => 'Paperflow',
			'description' => self::DESCRIPTION[$lang] ?? self::DESCRIPTION['en'],
			'lang' => $lang,
			'start_url' => $scan,
			'scope' => $scan,
			'display' => 'standalone',
			'orientation' => 'portrait',
			'background_color' => self::BG,
			'theme_color' => self::BG,
			'categories' => ['productivity', 'utilities'],
			'prefer_related_applications' => false,
			// Android: "Share -> Paperflow" from any app. A worker catches the POST (see serviceWorker()); the share endpoint is the fallback
			'share_target' => [
				'action' => $scan . '/share', 'method' => 'POST', 'enctype' => 'multipart/form-data',
				'params' => ['title' => 'title', 'text' => 'text', 'url' => 'url', 'files' => [['name' => 'files', 'accept' => ['application/pdf', 'image/*', 'application/xml', 'text/xml', '.pdf', '.jpg', '.jpeg', '.png', '.heic', '.heif', '.tif', '.tiff', '.webp', '.xml']]]],
			],
			'icons' => [
				['src' => $icon('192'), 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
				['src' => $icon('512'), 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
				['src' => $icon('512'), 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable'],
			],
		];
	}

	/** Network first for the page, cache first for the versioned scanner files; never touches WebDAV or the API. */
	public function serviceWorker(): string {
		$v = $this->scannerVersion();
		$q = '?v=' . rawurlencode($v);
		$shell = [
			$this->urls->linkTo(Application::APP_ID, 'css/pf-scan.css') . $q,
			$this->urls->linkTo(Application::APP_ID, 'js/pf-pdfbuild.js') . $q,
			$this->urls->linkTo(Application::APP_ID, 'js/pf-scan.js') . $q,
		];
		$page = $this->urls->linkToRoute('paperflow.scan.index');
		$cfg = json_encode(['cache' => 'pf-scan-' . $v, 'shell' => $shell, 'page' => $page, 'share' => $this->urls->linkToRoute('paperflow.share.receive'), 'app' => $this->urls->linkToRoute('paperflow.page.index')], JSON_UNESCAPED_SLASHES);
		return <<<JS
/* Paperflow Scan service worker */
'use strict';
const CFG = {$cfg};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CFG.cache).then((c) => Promise.all(CFG.shell.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.indexOf('pf-scan-') === 0 && k !== CFG.cache).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method === 'POST' && u.origin === self.location.origin && u.pathname === CFG.share) {
    // Android share sheet: keep the files in the cache; the app page uploads them with its own login and request token
    e.respondWith((async () => {
      try {
        const files = (await r.formData()).getAll('files').filter((f) => f && f.name);
        const c = await caches.open('pf-share'), stamp = Date.now();
        let i = 0;
        for (const f of files) { await c.put('/pf-share/' + stamp + '-' + (i++), new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(f.name) } })); }
        return Response.redirect(CFG.app + '#inbox', 303);
      } catch (err) { return Response.redirect(CFG.app + '#inbox', 303); }
    })());
    return;
  }
  if (r.method !== 'GET') { return; }
  if (u.origin !== self.location.origin) { return; }
  if (CFG.shell.indexOf(u.pathname + u.search) >= 0) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { const cp = res.clone(); caches.open(CFG.cache).then((c) => c.put(r, cp)); return res; })));
    return;
  }
  if (r.mode === 'navigate' && u.pathname === CFG.page) {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(CFG.cache).then((c) => c.put(CFG.page, cp)); } return res; }).catch(() => caches.match(CFG.page).then((hit) => hit || Response.error())));
  }
});

JS;
	}

	private function scannerVersion(): string {
		return ScannerAssets::version($this->apps->getAppVersion(Application::APP_ID), __DIR__ . '/../../js/pf-scan.js');
	}

	private function lang(): string {
		$user = $this->session->getUser();
		if ($user !== null) {
			return $this->settings->lang($user->getUID());
		}
		$al = strtolower(substr((string)$this->request->getHeader('Accept-Language'), 0, 2));
		return in_array($al, ['de', 'it'], true) ? $al : 'en';
	}

	/** PWA icons (gradient tile, paper stack, scan corners), generated once, palette PNG */
	private const ICONS = [
		180 => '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',
		192 => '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',
		512 => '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',
	];
}
