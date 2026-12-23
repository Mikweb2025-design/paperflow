<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Epc;
use OCA\Paperflow\Domain\MiniPdf;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Domain\Stats;
use OCA\Paperflow\Service\Cases;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\ModuleRegistry;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\Spaces;
use OCA\Paperflow\Service\ToolBox;
use OCP\App\IAppManager;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\StreamResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

class ApiController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $session,
		private Processor $processor,
		private Store $store,
		private Settings $settings,
		private ToolBox $tools,
		private ITimeFactory $time,
		private IURLGenerator $urls,
		private LoggerInterface $logger,
		private ModuleRegistry $modules,
		private IAppManager $apps,
		private Cases $cases,
		private Spaces $spaces,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function uid(): string {
		return (string)$this->session->getUser()?->getUID();
	}

	/** runs $fn for an allowed user; maps errors to JSON */
	private function guard(callable $fn): Response {
		$uid = $this->uid();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		// phase 3 audit trail: the log remembers who acted, also on other people's documents
		$this->processor->setActor($uid);
		try {
			$r = $fn($uid);
			return $r instanceof Response ? $r : new JSONResponse($r);
		} catch (NotFoundException) {
			return new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => 'invalid', 'fields' => explode(',', $e->getMessage())], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow API: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/**
	 * Phase 3: duplicate detection runs across scopes of the owner, but a member must never learn about a document
	 * they cannot open (a personal one of the owner, or one of another space): hide the mark there.
	 * @param list<array> $docs
	 * @return list<array>
	 */
	private function hideForeignDup(array $docs, string $me): array {
		foreach ($docs as &$d) {
			if (empty($d['dupOf'])) {
				continue;
			}
			try {
				$this->spaces->actor($me, (int)$d['dupOf']);
			} catch (NotFoundException) {
				$d['dupOf'] = null;
				unset($d['fields']['duplicate']);
			}
		}
		return $docs;
	}

	private function body(): array {
		$p = $this->request->getParams();
		unset($p['_route'], $p['id'], $p['logId']);
		return $p;
	}

	/** 400 {"error":"subcategory"} when the request carries a subcategory that is not plain text up to 60 characters */
	private function badSubcategory(): ?Response {
		$b = $this->body();
		if (array_key_exists('subcategory', $b) && !CustomTypes::cleanSubcategory($b['subcategory'])[1]) {
			return new JSONResponse(['error' => 'subcategory'], Http::STATUS_BAD_REQUEST);
		}
		return null;
	}

	private function today(): string {
		return date('Y-m-d', $this->time->getTime());
	}

	#[NoAdminRequired]
	public function inbox(): Response {
		return $this->guard(function (string $uid) {
			$this->settings->activate($uid);
			$this->processor->ensureInbox($uid);
			$filter = ['status' => ['filed', 'review', 'error', 'processing']];
			$all = $this->hideForeignDup($this->spaces->withShared($uid, $this->store->docs($uid, $filter, 3000), $filter, 3000), $uid);
			$mySpaces = $this->spaces->list($uid);
			$drawers = array_fill_keys($this->settings->typeKeys($uid), 0);
			$review = [];
			$recent = [];
			$errors = [];
			$processing = [];
			$since = $this->time->getTime() - 7 * 86400;
			foreach ($all as $d) {
				if ($d['status'] === 'filed') {
					$drawers[$d['type']] = ($drawers[$d['type']] ?? 0) + 1;
					if (($d['filedAt'] ?? 0) >= $since) {
						$recent[] = $d;
					}
				} elseif ($d['status'] === 'review' && empty($d['readOnly'])) {
					$review[] = $this->processor->present($d);
				} elseif ($d['status'] === 'error') {
					$errors[] = $this->processor->present($d);
				} elseif ($d['status'] === 'processing') {
					$processing[] = ['id' => $d['id'], 'name' => (string)($d['original'] ?? $d['name'] ?? ''), 'updated' => (int)$d['updated']];
				}
			}
			usort($recent, fn ($a, $b) => $b['filedAt'] <=> $a['filedAt']);
			return [
				'uid' => $uid,
				'spacesEnabled' => $this->spaces->enabled(),
				'spaces' => $mySpaces,
				'pending' => $this->processor->pendingInfo($uid),
				'review' => $review,
				'errors' => $errors,
				'processing' => $processing,
				'recent' => array_map([$this->processor, 'present'], array_slice($recent, 0, 24)),
				'drawers' => $drawers,
				'subcategories' => CustomTypes::suggestions($all),
				'total' => count(array_filter($all, static fn (array $d): bool => in_array($d['status'], ['filed', 'review'], true))), // what the archive lists: filed and in review, not errors or documents still being read
				'settings' => $this->settings->forUser($uid),
				'level' => $this->tools->level(),
				'app' => ['version' => $this->apps->getAppVersion(Application::APP_ID)],
				'phoneScanUrl' => $this->settings->phoneScanUrl(),
				'today' => $this->today(),
				'davRoot' => $this->urls->linkTo('', 'remote.php') . '/dav/files/' . rawurlencode($uid),
			];
		});
	}

	#[NoAdminRequired]
	public function process(int $limit = 1): Response {
		return $this->guard(function (string $uid) use ($limit) {
			$r = $this->processor->processPending($uid, max(1, min(10, $limit)), true);
			foreach ($r['docs'] as &$d) {
				$d['snippet'] = mb_substr($this->store->getText($uid, $d['id']), 0, 1400);
			}
			return $r;
		});
	}

	#[NoAdminRequired]
	public function docs(string $q = '', string $type = '', string $correspondent = '', string $tag = '', string $year = '', string $min = '', string $max = '', string $status = '', string $subcategory = ''): Response {
		return $this->guard(function (string $uid) use ($q, $type, $correspondent, $tag, $year, $min, $max, $status, $subcategory) {
			$f = ['status' => $status !== '' ? explode(',', $status) : ['filed', 'review']];
			foreach (['q' => $q, 'type' => $type, 'correspondent' => $correspondent, 'tag' => $tag, 'year' => $year, 'subcategory' => $subcategory] as $k => $v) {
				if ($v !== '') {
					$f[$k] = $v;
				}
			}
			if ($min !== '' && is_numeric($min)) {
				$f['min'] = (int)$min;
			}
			if ($max !== '' && is_numeric($max)) {
				$f['max'] = (int)$max;
			}
			$docs = $this->hideForeignDup($this->spaces->withShared($uid, $this->store->docs($uid, $f, 2000), $f, 2000), $uid);
			return ['docs' => array_map([$this->processor, 'present'], $docs), 'q' => $q];
		});
	}

	#[NoAdminRequired]
	public function doc(int $id): Response {
		return $this->guard(function (string $me) use ($id) {
			$uid = $this->spaces->actor($me, $id);
			$d = $this->store->getDoc($uid, $id) ?? throw new NotFoundException();
			$d = CustomTypes::annotate($d, $this->settings->customTypes($uid));
			$out = $this->processor->present($d);
			$text = $this->store->getText($uid, $id);
			$out['text'] = mb_substr($text, 0, 20000);
			// "pay with one scan": SEPA QR (EPC069-12 / GiroCode) for open bills with IBAN and amount in EUR
			$out['epc'] = null;
			if (!$d['paid'] && !empty($d['iban']) && ($d['amount'] ?? 0) > 0 && in_array(DocTypes::baseType($d), ['invoice', 'tax', 'medical', 'insurance', 'other'], true)) {
				try {
					$label = ['de' => 'Rechnung', 'it' => 'Fattura', 'en' => 'Invoice'][$this->settings->lang($uid)] ?? 'Invoice';
					$b = Epc::fromDocument($d, $text, $label);
					$q = Epc::qr($b, 5);
					if ($q !== null) {
						$out['epc'] = $q + ['fields' => $b['fields'] ?? null, 'warnings' => $b['warnings'] ?? []];
					}
				} catch (\Throwable $e) {
					$this->logger->debug('Paperflow EPC: ' . $e->getMessage(), ['app' => 'paperflow']);
				}
			}
			if (!empty($d['dupOf'])) {
				$o = $this->store->getDoc($uid, (int)$d['dupOf']);
				// never name a document the caller cannot open
				if ($o !== null && $uid !== $me && $o['spaceId'] !== $d['spaceId']) {
					$o = null;
				}
				$out['duplicate'] = $o === null ? null : ['id' => $o['id'], 'name' => $o['name'], 'path' => $o['path']];
				if ($o === null) {
					$out['dupOf'] = null;
				}
			}
			$out['history'] = $this->store->logs($uid, $id, 30);
			$out['fileUrl'] = $this->urls->linkToRoute('files.View.showFile', ['fileid' => $d['fileId']]);
			$path = $d['path'];
			if ($uid !== $me) {
				$path = $this->spaces->pathFor($me, (int)$d['fileId']) ?? '';
				$out['path'] = $path;
				$out['shared'] = true;
				$out['history'] = array_map(static fn (array $l): array => ['entries' => []] + $l, $out['history']);
				unset($out['fields']['duplicate'], $out['fields']['retiredFrom']);
				try {
					$this->spaces->actor($me, $id, true);
				} catch (NotFoundException) {
					$out['readOnly'] = true;
					$out['epc'] = null;
				}
			}
			$out['davUrl'] = $path === '' ? null : $this->urls->linkTo('', 'remote.php') . '/dav/files/' . rawurlencode($me) . implode('/', array_map('rawurlencode', explode('/', $path)));
			return $out;
		});
	}

	#[NoAdminRequired]
	public function update(int $id): Response {
		return $this->badSubcategory() ?? $this->guard(fn (string $uid) => $this->processor->update($this->spaces->actor($uid, $id, true), $id, $this->body()));
	}

	#[NoAdminRequired]
	public function accept(int $id): Response {
		return $this->badSubcategory() ?? $this->guard(fn (string $uid) => $this->processor->accept($this->spaces->actor($uid, $id, true), $id, $this->body()));
	}

	#[NoAdminRequired]
	public function ignore(int $id): Response {
		return $this->guard(fn (string $uid) => $this->processor->ignore($this->spaces->actor($uid, $id, true), $id));
	}

	#[NoAdminRequired]
	public function reprocess(int $id): Response {
		return $this->guard(fn (string $uid) => $this->processor->reprocess($this->spaces->actor($uid, $id, true), $id));
	}

	#[NoAdminRequired]
	public function pdfEvidence(int $id, bool $browser = false): Response {
		return $this->guard(function (string $me) use ($id, $browser) {
			$uid = $this->spaces->actor($me, $id);
			$file = $this->processor->documentFile($uid, $id) ?? throw new NotFoundException();
			if ($file->getMimetype() !== 'application/pdf') {
				throw new \InvalidArgumentException('pdf');
			}
			$revision = Processor::pdfRevision($file);
			$available = $this->modules->enabled($me, 'browser_ocr');
			$data = $browser ? ['revision' => $revision] : $this->processor->pdfEvidence($id, $file, $revision);
			return new JSONResponse($data + ['browser' => ['available' => $available, 'language' => $this->settings->browserOcrLanguage()] + $this->settings->ocrLimits(true)], 200, ['Cache-Control' => 'no-store']);
		});
	}

	#[NoAdminRequired]
	public function savePdfEvidence(int $id, string $revision = '', array $pages = [], bool $partial = false): Response {
		return $this->guard(function (string $me) use ($id, $revision, $pages, $partial) {
			$uid = $this->spaces->actor($me, $id, true);
			if (!$this->modules->enabled($me, 'browser_ocr')) {
				return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
			}
			$file = $this->processor->documentFile($uid, $id) ?? throw new NotFoundException();
			if ($file->getMimetype() !== 'application/pdf' || !hash_equals(Processor::pdfRevision($file), $revision)) {
				return new JSONResponse(['error' => 'file_changed'], Http::STATUS_CONFLICT);
			}
			$data = $this->processor->savePdfEvidence($id, $file, $revision, $pages, $partial);
			return new JSONResponse($data, 200, ['Cache-Control' => 'no-store']);
		});
	}

	/** bookings of a bank statement and the bills they pay (proposals, already matched) */
	#[NoAdminRequired]
	public function statement(int $id): Response {
		return $this->guard(fn (string $uid) => $this->processor->matchStatement($uid, $id, false));
	}

	/** accept one proposal: booking number $tx of statement $id pays document $docId */
	#[NoAdminRequired]
	public function confirmPayment(int $id, int $docId = 0, int $tx = -1): Response {
		return $this->guard(function (string $uid) use ($id, $docId, $tx) {
			$r = $this->processor->matchStatement($uid, $id, false);
			$t = $r['transactions'][$tx] ?? null;
			if ($t === null || $docId <= 0 || ($t['amount'] ?? 0) >= 0) {
				throw new \InvalidArgumentException('tx');
			}
			return $this->processor->confirmPayment($uid, $docId, $t, $id, 'match');
		});
	}

	#[NoAdminRequired]
	public function notDuplicate(int $id): Response {
		return $this->guard(function (string $me) use ($id) {
			$uid = $this->spaces->actor($me, $id, true);
			$d = $this->store->getDoc($uid, $id) ?? throw new NotFoundException();
			$this->store->updateDoc($uid, $id, ['dupOf' => null]);
			$this->store->addLog($uid, $id, 'edit', [['op' => 'fields', 'before' => ['dupOf' => $d['dupOf']], 'after' => ['dupOf' => null]]], $this->time->getTime());
			return $this->processor->present($this->store->getDoc($uid, $id));
		});
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function thumb(int $id): Response {
		$uid = $this->uid();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new Response(Http::STATUS_FORBIDDEN);
		}
		try {
			$jpeg = $this->processor->thumb($this->spaces->actor($uid, $id), $id);
		} catch (NotFoundException) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		if ($jpeg === null) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		$r = new DataDisplayResponse($jpeg, Http::STATUS_OK, ['Content-Type' => 'image/jpeg']);
		$r->cacheFor(86400, false, true);
		return $r;
	}

	/** the original file, shown inline in the viewer of the app (own documents only; works without any server side preview tool) */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function file(int $id, string $revision = ''): Response {
		$uid = $this->uid();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new Response(Http::STATUS_FORBIDDEN);
		}
		try {
			$f = $this->processor->documentFile($this->spaces->actor($uid, $id), $id);
		} catch (NotFoundException) {
			$f = null;
		}
		if ($f === null) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		if ($revision !== '' && !hash_equals(Processor::pdfRevision($f), $revision)) {
			return new Response(Http::STATUS_CONFLICT);
		}
		$h = $f->fopen('r');
		if (!is_resource($h)) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		$mime = $f->getMimetype();
		$inline = $mime === 'application/pdf' || str_starts_with($mime, 'image/');
		$name = str_replace(['"', "\r", "\n", '\\'], '', $f->getName());
		$r = new StreamResponse($h);
		$r->addHeader('Content-Type', $inline ? $mime : 'application/octet-stream');
		$r->addHeader('Content-Disposition', ($inline ? 'inline' : 'attachment') . '; filename="' . $name . '"');
		$r->addHeader('X-Content-Type-Options', 'nosniff');
		if ($revision === '') {
			$r->cacheFor(300, false, true);
		} else {
			$r->addHeader('Cache-Control', 'no-store');
		}
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedObjectDomain("'self'");
		$csp->addAllowedFrameAncestorDomain("'self'");
		$r->setContentSecurityPolicy($csp);
		return $r;
	}

	/**
	 * "Viewer check" (Settings > Scanning): a tiny generated PDF served exactly like a document, so the browser can show whether
	 * embedding works behind this proxy (X-Frame-Options, Content-Security-Policy). No document data is involved.
	 */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function viewerTest(): Response {
		$uid = $this->uid();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new Response(Http::STATUS_FORBIDDEN);
		}
		$pdf = MiniPdf::render('Paperflow viewer check', [['b', 'If you can read this, embedded PDFs work.'], ['', 'Served by the app itself, inline, same headers as your documents.']]);
		$r = new DataDisplayResponse($pdf, Http::STATUS_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'inline; filename="paperflow-viewer-check.pdf"', 'X-Content-Type-Options' => 'nosniff']);
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedObjectDomain("'self'");
		$csp->addAllowedFrameAncestorDomain("'self'");
		$r->setContentSecurityPolicy($csp);
		return $r;
	}

	#[NoAdminRequired]
	public function undo(int $logId): Response {
		return $this->guard(fn (string $uid) => $this->processor->undo($this->spaces->logActor($uid, $logId), $logId));
	}

	#[NoAdminRequired]
	public function history(): Response {
		return $this->guard(function (string $uid) {
			$logs = array_values(array_filter($this->store->logs($uid, null, 90), fn ($l) => $l['kind'] !== 'expense_del'));
			// the per-document entries of a batch are shown (and undone) as one line
			$grouped = [];
			foreach ($logs as $l) {
				if ($l['kind'] === 'bulk') {
					foreach ($l['entries'] as $e) {
						foreach ((array)($e['logIds'] ?? []) as $i) {
							$grouped[(int)$i] = true;
						}
					}
				}
			}
			$logs = array_slice(array_values(array_filter($logs, fn ($l) => !isset($grouped[$l['id']]))), 0, 60);
			$ids = array_values(array_unique(array_column($logs, 'docId')));
			$docs = [];
			foreach ($this->store->docs($uid, ['ids' => $ids, 'status' => ['filed', 'review', 'ignored', 'error', 'processing']], 200) as $d) {
				$docs[$d['id']] = ['name' => $d['name'], 'type' => $d['type'], 'correspondent' => $d['correspondent']];
			}
			foreach ($logs as &$l) {
				$l['doc'] = $docs[$l['docId']] ?? null;
			}
			return ['history' => $logs];
		});
	}

	#[NoAdminRequired]
	public function overview(): Response {
		return $this->guard(function (string $uid) {
			$f = ['status' => ['filed', 'review']];
			$docs = array_values(array_filter($this->spaces->withShared($uid, $this->store->docs($uid, $f, 5000), $f, 5000), fn ($d) => empty($d['dupOf'])));
			$s = Stats::overview($docs, $this->today(), 12, CustomTypes::spendingTypes($this->settings->customTypes($uid)));
			$s['subcategories'] = CustomTypes::suggestions($docs);
			$tags = [];
			$corrs = [];
			foreach ($docs as $d) {
				foreach ($d['tags'] as $t) {
					$tags[$t] = ($tags[$t] ?? 0) + 1;
				}
				if ($d['correspondent'] !== null) {
					$corrs[$d['correspondent']] = ($corrs[$d['correspondent']] ?? 0) + 1;
				}
			}
			arsort($tags);
			arsort($corrs);
			$s['tags'] = $tags;
			$s['correspondents'] = $corrs;
			// the dated to-dos of open cases join the deadlines of the documents
			try {
				$extra = $this->cases->radar($uid);
				if ($extra !== []) {
					$all = array_merge($s['deadlines'], $extra);
					usort($all, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
					$s['deadlines'] = array_slice($all, 0, 60);
				}
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow overview cases: ' . get_class($e), ['app' => 'paperflow']);
			}
			return $s;
		});
	}

	#[NoAdminRequired]
	public function rules(): Response {
		return $this->guard(fn (string $uid) => ['rules' => $this->store->rules($uid), 'fields' => Rules::FIELDS, 'ops' => Rules::OPS, 'actions' => Rules::ACTIONS, 'types' => $this->settings->typeKeys($uid)]);
	}

	#[NoAdminRequired]
	public function saveRule(): Response {
		return $this->guard(function (string $uid) {
			$r = Rules::sanitize($this->body(), $this->settings->customTypes($uid));
			if ($r === null) {
				throw new \InvalidArgumentException('rule');
			}
			$r['position'] = (int)($this->request->getParam('position', 0));
			$id = $this->store->saveRule($uid, $r);
			return ['id' => $id, 'rules' => $this->store->rules($uid)];
		});
	}

	#[NoAdminRequired]
	public function deleteRule(int $id): Response {
		return $this->guard(function (string $uid) use ($id) {
			$this->store->deleteRule($uid, $id);
			return ['rules' => $this->store->rules($uid)];
		});
	}

	/** runs the autopilot over the review queue now (rules, and with full=true also filing everything readable); one undo takes the whole run back */
	#[NoAdminRequired]
	public function autopilot(): Response {
		return $this->guard(fn (string $uid) => $this->processor->autopilot($uid, !empty($this->body()['full'])));
	}

	/** how many existing documents a rule would match (live preview in the editor) */
	#[NoAdminRequired]
	public function testRule(): Response {
		return $this->guard(function (string $uid) {
			$r = Rules::sanitize($this->body() + ['actions' => [['action' => 'review']]], $this->settings->customTypes($uid));
			if ($r === null) {
				return ['count' => 0, 'sample' => []];
			}
			$hits = [];
			foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 3000) as $d) {
				$view = $d + ['text' => in_array('text', array_column($r['conditions'], 'field'), true) ? $this->store->getText($uid, $d['id']) : '', 'title' => $d['fields']['title'] ?? ''];
				if (Rules::matches($r, $view)) {
					$hits[] = $d['name'];
				}
			}
			return ['count' => count($hits), 'sample' => array_slice($hits, 0, 5)];
		});
	}

	// ---- the user's own document types -----------------------------------------------------------------------------

	private function typesPayload(string $uid): array {
		return ['types' => $this->settings->customTypes($uid), 'max' => CustomTypes::MAX_TYPES, 'palette' => CustomTypes::PALETTE, 'maxLabel' => CustomTypes::MAX_LABEL, 'maxFolder' => CustomTypes::MAX_FOLDER, 'maxKeywords' => CustomTypes::MAX_KEYWORDS];
	}

	#[NoAdminRequired]
	public function types(): Response {
		return $this->guard(fn (string $uid) => $this->typesPayload($uid));
	}

	/** add a type (no key) or edit one (key = c1, c2 ...): {key?, label, color, keywords, spending, baseType?, folder?} */
	#[NoAdminRequired]
	public function saveType(): Response {
		return $this->guard(function (string $uid) {
			$in = $this->body();
			$key = isset($in['key']) && is_string($in['key']) && $in['key'] !== '' ? $in['key'] : null;
			if (array_key_exists('key', $in) && $key === null && $in['key'] !== null && $in['key'] !== '') {
				throw new \InvalidArgumentException('key');
			}
			[$entry, $bad] = $this->settings->saveCustomType($uid, $in, $key);
			if ($entry === null) {
				if ($bad === ['limit']) {
					return new JSONResponse(['error' => 'limit', 'max' => CustomTypes::MAX_TYPES], Http::STATUS_BAD_REQUEST);
				}
				throw new \InvalidArgumentException(implode(',', $bad));
			}
			return ['type' => $entry] + $this->typesPayload($uid);
		});
	}

	/** how many documents and rules use one of the user's types (the confirmation before deleting it) */
	#[NoAdminRequired]
	public function typeUsage(string $key): Response {
		return $this->guard(function (string $uid) use ($key) {
			if (CustomTypes::find($this->settings->customTypes($uid), $key) === null) {
				throw new NotFoundException();
			}
			$p = CustomTypes::purgeRules($this->store->rules($uid), $key);
			return ['key' => $key, 'docs' => $this->store->countType($uid, $key), 'rules' => count($p['delete']) + count($p['update'])];
		});
	}

	/** deletes one of the user's types: its documents go back to "other", the rules that need it are removed (or lose that action) */
	#[NoAdminRequired]
	public function deleteType(string $key): Response {
		return $this->guard(function (string $uid) use ($key) {
			if (CustomTypes::find($this->settings->customTypes($uid), $key) === null) {
				throw new NotFoundException();
			}
			$docs = $this->store->reassignType($uid, $key, 'other');
			$p = CustomTypes::purgeRules($this->store->rules($uid), $key);
			foreach ($p['delete'] as $rid) {
				$this->store->deleteRule($uid, $rid);
			}
			foreach ($p['update'] as $r) {
				$this->store->saveRule($uid, $r);
			}
			$this->settings->removeCustomType($uid, $key);
			return ['deleted' => $key, 'docs' => $docs, 'rulesRemoved' => count($p['delete']), 'rulesChanged' => count($p['update'])] + $this->typesPayload($uid);
		});
	}

	#[NoAdminRequired]
	public function settings(): Response {
		return $this->guard(fn (string $uid) => $this->settings->forUser($uid) + ['placeholders' => Pattern::PLACEHOLDERS]);
	}

	#[NoAdminRequired]
	public function saveSettings(): Response {
		return $this->guard(function (string $uid) {
			$bad = $this->settings->saveUser($uid, $this->body());
			if ($bad !== []) {
				throw new \InvalidArgumentException(implode(',', $bad));
			}
			$this->processor->ensureInbox($uid);
			$this->processor->ensureWatchFolders($uid);
			return $this->settings->forUser($uid);
		});
	}
}
