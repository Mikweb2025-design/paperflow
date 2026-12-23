<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Domain\Asn;
use OCA\Paperflow\Domain\SeparatorSheet;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Mega;
use OCA\Paperflow\Service\Binders;
use OCA\Paperflow\Service\PayRuns;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\Stacks;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataDownloadResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** Savings Finder, Retention Advisor, year story and the Stack Splitter. */
class MegaController extends Controller {
	public function __construct(IRequest $request, private IUserSession $session, private Settings $settings, private Mega $mega, private Stacks $stacks, private PayRuns $payRuns, private Binders $binders, private Processor $processor, private Store $store, private IURLGenerator $urls, private LoggerInterface $logger) {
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
			$this->logger->error('Paperflow mega: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	private function body(): array {
		$p = $this->request->getParams();
		unset($p['_route']);
		return $p;
	}

	#[NoAdminRequired]
	public function payRun(): Response {
		return $this->run(fn (string $uid) => $this->payRuns->overview($uid));
	}

	#[NoAdminRequired]
	public function payRunPayer(): Response {
		return $this->run(fn (string $uid) => $this->payRuns->savePayer($uid, $this->body()));
	}

	#[NoAdminRequired]
	public function payRunCreate(): Response {
		return $this->run(function (string $uid) {
			$b = $this->body();
			return $this->payRuns->create($uid, array_values(array_filter((array)($b['ids'] ?? []), 'is_numeric')), (string)($b['date'] ?? ''));
		});
	}

	#[NoAdminRequired]
	public function payRunPaid(): Response {
		return $this->run(fn (string $uid) => $this->payRuns->markPaid($uid, (string)($this->body()['runId'] ?? '')));
	}

	// ---- archive serial numbers ---------------------------------------------------------------------------------

	#[NoAdminRequired]
	public function asnInfo(): Response {
		return $this->run(fn (string $uid) => ['next' => $this->store->maxAsn($uid) + 1, 'layouts' => array_map(fn ($l) => ['perSheet' => $l[0] * $l[1]], Asn::LAYOUTS), 'maxLabels' => Asn::MAX_LABELS]);
	}

	#[NoAdminRequired]
	public function asnLookup(int $n): Response {
		return $this->run(function (string $uid) use ($n) {
			$id = $this->store->asnOwner($uid, $n) ?? throw new NotFoundException('asn');
			return ['id' => $id, 'asn' => $n];
		});
	}

	/** gives a document the next free number, or the given one */
	#[NoAdminRequired]
	public function asnAssign(): Response {
		return $this->run(function (string $uid) {
			$b = $this->body();
			$id = (int)($b['id'] ?? 0);
			$n = Asn::parse($b['asn'] ?? null) ?? ($this->store->maxAsn($uid) + 1);
			return $this->processor->update($uid, $id, ['asn' => $n]);
		});
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function asnLabels(): Response {
		return $this->run(function (string $uid) {
			$p = $this->request->getParams();
			$from = (int)($p['from'] ?? 0) ?: ($this->store->maxAsn($uid) + 1);
			$layout = isset(Asn::LAYOUTS[(string)($p['layout'] ?? '')]) ? (string)$p['layout'] : 'l24';
			$app = $this->urls->getAbsoluteURL($this->urls->linkToRoute('paperflow.page.index'));
			$pdf = Asn::labelsPdf($app, $from, max(1, min(Asn::MAX_LABELS, (int)($p['count'] ?? 24))), max(0, (int)($p['skip'] ?? 0)), $layout, !empty($p['guides']));
			return new DataDownloadResponse($pdf, 'Paperflow-labels-' . Asn::format($from) . '.pdf', 'application/pdf');
		});
	}

	#[NoAdminRequired]
	public function savings(): Response {
		return $this->run(fn (string $uid) => $this->mega->savings($uid));
	}

	#[NoAdminRequired]
	public function savingsAction(): Response {
		return $this->run(function (string $uid) {
			$b = $this->body();
			return $this->mega->savingsAction($uid, (string)($b['action'] ?? ''), (string)($b['id'] ?? ''), (int)($b['cents'] ?? 0), (int)($b['days'] ?? 30));
		});
	}

	#[NoAdminRequired]
	public function retention(): Response {
		return $this->run(fn (string $uid) => $this->mega->retention($uid));
	}

	#[NoAdminRequired]
	public function retentionSettings(): Response {
		return $this->run(function (string $uid) {
			$this->mega->saveRetentionSettings($uid, $this->body());
			return $this->mega->retention($uid);
		});
	}

	#[NoAdminRequired]
	public function retentionHold(): Response {
		return $this->run(function (string $uid) {
			$b = $this->body();
			$n = $this->mega->hold($uid, (array)($b['ids'] ?? []), !empty($b['hold']));
			return ['changed' => $n] + $this->mega->retention($uid);
		});
	}

	#[NoAdminRequired]
	public function retentionRemove(): Response {
		return $this->run(function (string $uid) {
			$ids = (array)($this->body()['ids'] ?? []);
			if ($ids === []) {
				throw new \InvalidArgumentException('ids');
			}
			return $this->mega->remove($uid, $ids);
		});
	}

	#[NoAdminRequired]
	public function retentionEmpty(): Response {
		return $this->run(fn (string $uid) => ['deleted' => $this->processor->emptyRemoved($uid)]);
	}

	#[NoAdminRequired]
	public function year(int $year = 0): Response {
		return $this->run(function (string $uid) use ($year) {
			$years = $this->mega->years($uid);
			$y = $year >= 2000 && $year <= 2100 ? $year : (int)($years[0] ?? date('Y'));
			return $this->mega->story($uid, $y);
		});
	}

	#[NoAdminRequired]
	public function yearLatest(): Response {
		return $this->year(0);
	}

	#[NoAdminRequired]
	public function yearShare(int $year, string $ticks = ''): Response {
		return $this->run(fn (string $uid) => $this->mega->shareable($uid, $year, array_filter(explode(',', $ticks))));
	}

	// ---- Stack Splitter ------------------------------------------------------------------------------------------

	#[NoAdminRequired]
	public function stacks(): Response {
		return $this->run(fn (string $uid) => $this->stacks->status($uid));
	}

	#[NoAdminRequired]
	public function stackSettings(): Response {
		return $this->run(function (string $uid) {
			$b = $this->body();
			if (isset($b['auto'])) {
				$this->settings->set($uid, 'stack_auto', !empty($b['auto']) && $b['auto'] !== 'false' ? '1' : '0');
			}
			if (isset($b['mode']) && in_array($b['mode'], ['conservative', 'balanced', 'aggressive'], true)) {
				$this->settings->set($uid, 'stack_mode', (string)$b['mode']);
			}
			return $this->stacks->status($uid);
		});
	}

	#[NoAdminRequired]
	public function split(int $id): Response {
		return $this->run(function (string $uid) use ($id) {
			$docs = (array)($this->body()['documents'] ?? []);
			$ranges = array_map(fn ($d) => ['from' => (int)($d['from'] ?? 0), 'to' => (int)($d['to'] ?? 0)], array_values(array_filter($docs, 'is_array')));
			$r = $this->processor->splitStack($uid, $id, $ranges);
			return $r ?? new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		});
	}

	#[NoAdminRequired]
	public function keepTogether(int $id): Response {
		return $this->run(fn (string $uid) => $this->processor->keepTogether($uid, $id));
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function separator(): Response {
		return $this->run(function (string $uid) {
			return new DataDownloadResponse(SeparatorSheet::pdf($this->settings->lang($uid)), 'Paperflow-separator.pdf', 'application/pdf');
		});
	}

	#[NoAdminRequired]
	public function binder(): Response {
		return $this->run(fn (string $uid) => $this->binders->overview($uid));
	}

	#[NoAdminRequired]
	public function binderNotes(): Response {
		return $this->run(fn (string $uid) => $this->binders->saveNotes($uid, $this->body()));
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function binderPdf(string $lang = 'en'): Response {
		return $this->run(function (string $uid) use ($lang) {
			$f = $this->binders->pdf($uid, $lang);
			return new DataDownloadResponse($f['data'], $f['name'], $f['mime']);
		});
	}
}
