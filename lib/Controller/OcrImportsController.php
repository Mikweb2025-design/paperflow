<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Service\OcrImports;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\StreamResponse;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;
use OCP\IUserSession;

class OcrImportsController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private OcrImports $imports) { parent::__construct(Application::APP_ID, $request); }
	private function guard(callable $fn): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) { return new JSONResponse(['error' => 'forbidden'], 403); }
		if (array_key_exists('uid', $this->request->getParams())) { return new JSONResponse(['error' => 'invalid_owner'], 400); }
		try { $r = $fn($uid); $response = $r instanceof Response ? $r : new JSONResponse($r); $response->addHeader('Cache-Control', 'no-store'); return $response; }
		catch (\JsonException) { return new JSONResponse(['error' => 'invalid_json'], 400); }
		catch (\OutOfBoundsException) { return new JSONResponse(['error' => 'not_found_or_expired'], 404); }
		catch (\InvalidArgumentException $e) { return new JSONResponse(['error' => $e->getMessage()], 400); }
		catch (\DomainException $e) { return new JSONResponse(['error' => $e->getMessage()], 409); }
		catch (\Throwable) { return new JSONResponse(['error' => 'ocr_import_failed'], 500); }
	}
	private function upload(): array {
		$file = $this->request->getUploadedFile('file');
		if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'] ?? '')) { throw new \InvalidArgumentException('upload'); }
		return $file;
	}
	#[NoAdminRequired]
	public function capabilities(string $language = 'deu', string $flow = ''): Response { return $this->guard(fn ($uid) => $this->imports->capabilities($uid, $language, $flow === 'direct')); }
	#[NoAdminRequired]
	public function create(string $language = 'deu', string $flow = ''): Response { return $this->guard(function ($uid) use ($language, $flow) { $f = $this->upload(); return $this->imports->create($uid, $f['tmp_name'], $f['name'], $language, $flow === 'direct'); }); }
	#[NoAdminRequired]
	public function view(string $id): Response { return $this->guard(fn ($uid) => $this->imports->view($uid, $id)); }
	#[NoAdminRequired]
	public function start(string $id, bool $force = false): Response { return $this->guard(function ($uid) use ($id, $force) { if (!is_bool($this->request->getParam('force', false))) { throw new \InvalidArgumentException('force'); } return $this->imports->start($uid, $id, $force); }); }
	#[NoAdminRequired]
	public function browser(string $id, string $inputSha256 = '', string $blankPages = '[]', int $durationMs = 0): Response {
		return $this->guard(function ($uid) use ($id, $inputSha256, $blankPages, $durationMs) { $f = $this->upload(); $blank = json_decode($blankPages, true, 16, JSON_THROW_ON_ERROR); if (!is_array($blank) || !array_is_list($blank) || count($blank) > Settings::MAX_OCR_PAGES || array_filter($blank, fn ($v) => !is_int($v) || $v < 1 || $v > Settings::MAX_OCR_PAGES)) { throw new \InvalidArgumentException('blank_pages'); } return $this->imports->browser($uid, $id, $f['tmp_name'], $inputSha256, $blank, $durationMs); });
	}
	#[NoAdminRequired]
	public function cancel(string $id): Response { return $this->guard(fn ($uid) => $this->imports->cancel($uid, $id)); }
	#[NoAdminRequired]
	public function browserFailure(string $id, string $error = 'invalid'): Response { return $this->guard(fn ($uid) => $this->imports->browserFailure($uid, $id, $error)); }
	#[NoAdminRequired]
	public function accept(string $id, string $attempt, bool $confirmed = false, bool $reviewRequired = false): Response { return $this->guard(function ($uid) use ($id, $attempt, $confirmed, $reviewRequired) { if (!is_bool($this->request->getParam('reviewRequired', false))) { throw new \InvalidArgumentException('reviewRequired'); } if (!is_bool($this->request->getParam('confirmed', false))) { throw new \InvalidArgumentException('confirmed'); } return $this->imports->accept($uid, $id, $attempt, $confirmed, $reviewRequired); }); }
	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function candidate(string $id, string $attempt): Response { return $this->guard(function ($uid) use ($id, $attempt) { return new StreamResponse(fopen($this->imports->candidate($uid, $id, $attempt), 'r'), 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'inline; filename="ocr-candidate.pdf"']); }); }
}
