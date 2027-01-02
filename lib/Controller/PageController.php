<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\ModuleRegistry;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\Util;

class PageController extends Controller {
	public function __construct(IRequest $request, private ModuleRegistry $modules, private IURLGenerator $urls) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): TemplateResponse {
		$scripts = ['pf-i18n', 'pf-i18n-050', 'pf-upload', 'pf-core', 'pf-fuzzy', 'pf-nav', 'pf-palette', 'pf-charts', 'pf-machine', 'pf-qr', 'pf-insights', 'pf-money', 'pf-savings', 'pf-story', 'pf-split', 'pf-mega', 'pf-payrun', 'pf-binder', 'pf-expiry', 'pf-trail', 'pf-tempo', 'pf-changes', 'pf-thread', 'pf-pieces', 'pf-promises', 'pf-paid-engine', 'pf-paid', 'pf-listen', 'pf-pdfbuild', 'pf-sign', 'pf-safecopy', 'pf-reply', 'pf-autopilot', 'pf-reset', 'pf-spaces', 'pf-guide', 'pf-flow', 'pf-income', 'pf-radar', 'pf-asn', 'pf-types', 'pf-expenses', 'pf-workspace', 'pf-cases', 'pf-modules', 'pf-ocr-policy', 'pf-browser-capabilities', 'pf-import', 'pf-mail', 'pf-motion'];
		foreach (array_merge($scripts, $this->modules->clientScripts(), ['pf-pdf-evidence', 'pf-app']) as $s) {
			Util::addScript(Application::APP_ID, $s);
		}
		Util::addStyle(Application::APP_ID, 'paperflow');
		Util::addStyle(Application::APP_ID, 'pf-nav');
		Util::addStyle(Application::APP_ID, 'pf-mega');
		Util::addStyle(Application::APP_ID, 'pf-import');
		Util::addStyle(Application::APP_ID, 'pf-expenses');
		Util::addStyle(Application::APP_ID, 'pf-cases');
		Util::addStyle(Application::APP_ID, 'pf-payrun');
		Util::addStyle(Application::APP_ID, 'pf-binder');
		Util::addStyle(Application::APP_ID, 'pf-expiry');
		Util::addStyle(Application::APP_ID, 'pf-trail');
		Util::addStyle(Application::APP_ID, 'pf-tempo');
		Util::addStyle(Application::APP_ID, 'pf-changes');
		Util::addStyle(Application::APP_ID, 'pf-thread');
		Util::addStyle(Application::APP_ID, 'pf-pieces');
		Util::addStyle(Application::APP_ID, 'pf-promises');
		Util::addStyle(Application::APP_ID, 'pf-paid');
		Util::addStyle(Application::APP_ID, 'pf-listen');
		Util::addStyle(Application::APP_ID, 'pf-sign');
		Util::addStyle(Application::APP_ID, 'pf-safecopy');
		Util::addStyle(Application::APP_ID, 'pf-reply');
		Util::addStyle(Application::APP_ID, 'pf-autopilot');
		Util::addStyle(Application::APP_ID, 'pf-reset');
		Util::addStyle(Application::APP_ID, 'pf-spaces');
		Util::addStyle(Application::APP_ID, 'pf-guide');
		Util::addStyle(Application::APP_ID, 'pf-flow');
		Util::addStyle(Application::APP_ID, 'pf-income');
		Util::addStyle(Application::APP_ID, 'pf-radar');
		Util::addStyle(Application::APP_ID, 'pf-asn');
		Util::addStyle(Application::APP_ID, 'pf-types');
		Util::addStyle(Application::APP_ID, 'pf-mail');
		Util::addStyle(Application::APP_ID, 'pf-motion');
		Util::addStyle(Application::APP_ID, 'pf-modern');
		$r = new TemplateResponse(Application::APP_ID, 'main', [
			'pdfAssets' => $this->urls->linkTo(Application::APP_ID, 'assets/browser-ocr/pdfjs'),
			'pdfFonts' => str_replace('placeholder.ttf', '', $this->urls->linkToRoute('paperflow.browserOcr.font', ['asset' => 'placeholder.ttf'])),
		]);
		// the document viewer embeds the original PDF/image of the app itself (no server side preview tools needed)
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedFrameDomain("'self'");
		$csp->addAllowedObjectDomain("'self'");
		$csp->addAllowedWorkerSrcDomain("'self'");
		$r->setContentSecurityPolicy($csp);
		return $r;
	}
}
