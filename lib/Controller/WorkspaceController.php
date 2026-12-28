<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CorrespondentProfile;
use OCA\Paperflow\Domain\SavedView;
use OCA\Paperflow\Service\Alerts;
use OCA\Paperflow\Service\Bulk;
use OCA\Paperflow\Service\Insights;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\Shares;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IUserSession;
use Psr\Log\LoggerInterface;

/** The workspace around the documents: top bar data (prefs, alerts, search index), bulk actions, saved views, correspondents, sharing. */
class WorkspaceController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $session,
		private Settings $settings,
		private Store $store,
		private Alerts $alerts,
		private Bulk $bulk,
		private \OCA\Paperflow\Service\Spaces $spaces,
		private Shares $shares,
		private Insights $insights,
		private Processor $processor,
		private LoggerInterface $logger,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function run(callable $fn): Response {
		$uid = (string)$this->session->getUser()?->getUID();
		if ($uid === '' || !$this->settings->allowed($uid)) {
			return new JSONResponse(['error' => 'forbidden'], Http::STATUS_FORBIDDEN);
		}
		$this->processor->setActor($uid);
		try {
			$r = $fn($uid);
			return $r instanceof Response ? $r : new JSONResponse($r);
		} catch (NotFoundException) {
			return new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['error' => 'invalid', 'fields' => explode(',', $e->getMessage())], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow workspace: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	private function body(): array {
		$p = $this->request->getParams();
		unset($p['_route']);
		return $p;
	}

	// ---- interface preferences ----------------------------------------------------------------------------------

	public const THEMES = ['auto', 'light', 'dark'];
	public const DENSITIES = ['comfortable', 'compact'];

	#[NoAdminRequired]
	public function prefs(): Response {
		return $this->run(function (string $uid) {
			$in = $this->body();
			$ui = $this->settings->json($uid, 'ui', []) + ['theme' => 'auto', 'density' => 'comfortable'];
			if (isset($in['theme']) && in_array($in['theme'], self::THEMES, true)) {
				$ui['theme'] = $in['theme'];
			}
			if (isset($in['density']) && in_array($in['density'], self::DENSITIES, true)) {
				$ui['density'] = $in['density'];
			}
			if (isset($in['recent']) && is_array($in['recent'])) {
				$ui['recent'] = array_slice(array_values(array_filter(array_map(fn ($x) => is_string($x) ? mb_substr($x, 0, 80) : null, $in['recent']))), 0, 8);
			}
			$this->settings->setJson($uid, 'ui', $ui);
			return $ui;
		});
	}

	// ---- bell ---------------------------------------------------------------------------------------------------

	#[NoAdminRequired]
	public function alerts(): Response {
		return $this->run(fn (string $uid) => $this->alerts->forUser($uid));
	}

	#[NoAdminRequired]
	public function alertsSeen(): Response {
		return $this->run(function (string $uid) {
			$keys = $this->body()['keys'] ?? [];
			$this->alerts->markSeen($uid, is_array($keys) ? $keys : []);
			return $this->alerts->forUser($uid);
		});
	}

	// ---- slim document index for suggestions and the command palette ---------------------------------------------

	#[NoAdminRequired]
	public function index(): Response {
		return $this->run(function (string $uid) {
			$docs = [];
			$filter = ['status' => ['filed', 'review']];
			foreach ($this->spaces->withShared($uid, $this->store->docs($uid, $filter, 5000), $filter, 5000) as $d) {
				$docs[] = ['id' => $d['id'], 'name' => $d['name'], 'type' => $d['type'], 'correspondent' => $d['correspondent'], 'date' => $d['date'], 'amount' => $d['amount'], 'currency' => $d['currency'],
					'invoiceNo' => $d['invoiceNo'], 'status' => $d['status'], 'tags' => $d['tags'], 'paid' => $d['paid'], 'due' => $d['due'], 'asn' => $d['asn'],
					'createdAt' => $d['created'], 'filedAt' => $d['filedAt'], 'spaceId' => $d['spaceId']];
			}
			return ['docs' => $docs];
		});
	}

	// ---- bulk ---------------------------------------------------------------------------------------------------

	#[NoAdminRequired]
	public function bulk(): Response {
		return $this->run(fn (string $uid) => $this->bulk->runShared($uid, $this->body(), $this->spaces));
	}

	// ---- moving filed documents into a changed folder structure --------------------------------------------------

	#[NoAdminRequired]
	public function relocatePreview(): Response {
		return $this->run(fn (string $uid) => $this->processor->relocatePreview($uid));
	}

	#[NoAdminRequired]
	public function relocate(): Response {
		return $this->run(fn (string $uid) => $this->processor->relocate($uid));
	}

	// ---- sharing with the accountant ----------------------------------------------------------------------------

	#[NoAdminRequired]
	public function shares(): Response {
		return $this->run(fn (string $uid) => ['shares' => $this->shares->all($uid)]);
	}

	#[NoAdminRequired]
	public function createShare(): Response {
		return $this->run(function (string $uid) {
			try {
				return $this->shares->create($uid, $this->body());
			} catch (\InvalidArgumentException $e) {
				return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
		});
	}

	#[NoAdminRequired]
	public function revokeShare(string $token): Response {
		return $this->run(fn (string $uid) => $this->shares->revoke($uid, $token) ? ['shares' => $this->shares->all($uid)] : new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	// ---- saved views (per user) ---------------------------------------------------------------------------------

	#[NoAdminRequired]
	public function views(): Response {
		return $this->run(fn (string $uid) => ['views' => $this->settings->json($uid, 'views', [])]);
	}

	#[NoAdminRequired]
	public function saveView(): Response {
		return $this->run(function (string $uid) {
			$in = $this->body();
			$r = SavedView::normalize($in);
			if (!$r['ok']) {
				return new JSONResponse(['error' => 'invalid', 'fields' => array_column($r['errors'], 'path'), 'errors' => $r['errors']], Http::STATUS_BAD_REQUEST);
			}
			$view = $r['view'];
			$list = $this->settings->json($uid, 'views', []);
			$at = null;
			foreach ($list as $i => $v) {
				if (isset($view['id']) && ($v['id'] ?? '') === $view['id']) {
					$at = $i;
				}
			}
			if ($at === null) {
				$view['id'] = bin2hex(random_bytes(4));
				$list[] = $view;
			} else {
				$list[$at] = $view;
			}
			$n = SavedView::normalizeList($list);
			if ($n['errors'] !== []) {
				return new JSONResponse(['error' => 'invalid', 'fields' => array_unique(array_column($n['errors'], 'path')), 'errors' => $n['errors']], Http::STATUS_BAD_REQUEST);
			}
			// normalizeList keeps the ids (they were validated above)
			$this->settings->setJson($uid, 'views', $n['views']);
			return ['views' => $n['views'], 'saved' => $view, 'warnings' => $r['warnings']];
		});
	}

	#[NoAdminRequired]
	public function deleteView(string $id): Response {
		return $this->run(function (string $uid) use ($id) {
			$list = array_values(array_filter($this->settings->json($uid, 'views', []), fn ($v) => ($v['id'] ?? '') !== $id));
			$this->settings->setJson($uid, 'views', $list);
			return ['views' => $list];
		});
	}

	// ---- correspondents ------------------------------------------------------------------------------------------

	/** @return list<array> documents without copies, personal ones plus the shared ones the user may see (phase 3) */
	private function realDocs(string $uid): array {
		$f = ['status' => ['filed', 'review']];
		return array_values(array_filter($this->spaces->withShared($uid, $this->store->docs($uid, $f, 5000), $f, 5000), fn ($d) => empty($d['dupOf'])));
	}

	#[NoAdminRequired]
	public function correspondent(string $name = ''): Response {
		return $this->run(function (string $uid) use ($name) {
			$name = trim($name);
			if ($name === '') {
				throw new \InvalidArgumentException('name');
			}
			$today = date('Y-m-d');
			$docs = $this->realDocs($uid);
			$p = CorrespondentProfile::build($name, $docs, ['today' => $today, 'months' => 12, 'customTypes' => $this->settings->customTypes($uid)]);
			$key = $p['identity']['key'];
			$mine = array_values(array_filter($docs, fn ($d) => $d['correspondent'] !== null && CorrespondentProfile::identity($d['correspondent'])['key'] === $key));
			usort($mine, fn ($a, $b) => strcmp((string)$b['date'], (string)$a['date']) ?: $b['id'] <=> $a['id']);
			$subs = [];
			if ($mine !== []) {
				foreach ($this->insights->subscriptions($uid)['items'] ?? [] as $it) {
					if (CorrespondentProfile::identity((string)$it['correspondent'])['key'] === $key) {
						$subs[] = ['id' => $it['id'], 'type' => $it['type'], 'currency' => $it['currency'] ?? $p['spend']['currency'], 'monthly' => $it['monthly'] ?? null, 'yearly' => $it['yearly'] ?? null, 'next' => $it['next'] ?? null, 'period' => $it['period'] ?? null];
					}
				}
			}
			$counts = [];
			foreach ($docs as $d) {
				if ($d['correspondent'] !== null) {
					$counts[$d['correspondent']] = ($counts[$d['correspondent']] ?? 0) + 1;
				}
			}
			$similar = [];
			foreach ($p['aliases'] as $a) {
				if ($a !== $name && !isset($similar[$a])) {
					$similar[$a] = ['name' => $a, 'count' => $counts[$a] ?? 0, 'reason' => 'same_name', 'confidence' => 1.0];
				}
			}
			foreach (CorrespondentProfile::mergeCandidates(array_keys($counts), $counts, ['min' => 0.8]) as $c) {
				$ka = CorrespondentProfile::identity($c['a'])['key'];
				$kb = CorrespondentProfile::identity($c['b'])['key'];
				if ($ka !== $key && $kb !== $key) {
					continue;
				}
				$o = $ka === $key ? $c['b'] : $c['a'];
				if (CorrespondentProfile::identity($o)['key'] !== $key && !isset($similar[$o])) {
					$similar[$o] = ['name' => $o, 'count' => $counts[$o] ?? 0, 'reason' => $c['reason'], 'confidence' => $c['confidence']];
				}
			}
			$notes = $this->settings->json($uid, 'corr_notes', []);
			$sp = $p['spend'];
			$thisYear = $sp['byYear'][substr($today, 0, 4)] ?? null;
			$nMonths = max(1, count(array_filter($sp['trend'], fn ($m) => $m['total'] > 0)));
			return [
				'name' => $p['name'], 'aliases' => $p['aliases'], 'docCount' => $p['docCount'], 'currency' => $sp['currency'] ?? 'EUR', 'total' => $sp['total'], 'thisYear' => $thisYear,
				'firstDate' => $p['first'], 'lastDate' => $p['last'], 'trend' => $sp['trend'], 'direction' => $sp['direction'], 'yearOverYear' => $sp['yearOverYear'],
				'avgMonthly' => $sp['total'] > 0 ? (int)round(array_sum(array_column($sp['trend'], 'total')) / $nMonths) : null,
				'avgDelay' => $p['payment']['avgDelayDays'], 'onTimePct' => $p['payment']['onTimeRate'] === null ? null : $p['payment']['onTimeRate'] * 100, 'delaySamples' => $p['payment']['samples'],
				'ibans' => $p['ibans'], 'nextDeadline' => $p['deadlines']['next'] ? $this->dl($p['deadlines']['next'], $mine) : null, 'lastDeadline' => $p['deadlines']['last'] ? $this->dl($p['deadlines']['last'], $mine) : null,
				'overdue' => $p['deadlines']['overdue'], 'priceChange' => $p['invoices']['priceChange'] ?? null,
				'subscriptions' => $subs, 'similar' => array_values($similar), 'notes' => (string)($notes[$key] ?? ''),
				'docs' => array_map([$this->processor, 'present'], array_slice($mine, 0, 80)), 'byType' => $p['byType'],
			];
		});
	}

	/** a deadline of the profile with its kind (payment, cancellation ...) taken from the document */
	private function dl(array $e, array $docs): array {
		$kind = 'payment';
		foreach ($docs as $d) {
			if ($d['id'] === ($e['docId'] ?? null)) {
				$kind = $d['dueKind'] ?? 'payment';
			}
		}
		return ['date' => $e['date'], 'docId' => $e['docId'], 'kind' => $kind, 'amount' => $e['amount'] ?? null];
	}

	#[NoAdminRequired]
	public function correspondentNotes(): Response {
		return $this->run(function (string $uid) {
			$in = $this->body();
			$name = trim((string)($in['name'] ?? ''));
			if ($name === '') {
				throw new \InvalidArgumentException('name');
			}
			$key = CorrespondentProfile::identity($name)['key'];
			$all = $this->settings->json($uid, 'corr_notes', []);
			$text = mb_substr(trim((string)($in['notes'] ?? '')), 0, 2000);
			if ($text === '') {
				unset($all[$key]);
			} else {
				$all[$key] = $text;
			}
			$this->settings->setJson($uid, 'corr_notes', array_slice($all, -300, null, true));
			return ['ok' => true];
		});
	}

	/** preview (preview=true) or merge of several sender names into one; the merge is one undoable batch */
	#[NoAdminRequired]
	public function mergeCorrespondents(): Response {
		return $this->run(function (string $uid) {
			$in = $this->body();
			$names = array_values(array_unique(array_filter(array_map(fn ($n) => mb_substr(trim((string)$n), 0, 190), (array)($in['names'] ?? [])), fn ($n) => $n !== '')));
			if (count($names) < 2 || count($names) > 12) {
				throw new \InvalidArgumentException('names');
			}
			$to = mb_substr(trim((string)($in['to'] ?? '')), 0, 190);
			if ($to === '') {
				$to = $names[0];
			}
			$docs = array_values(array_filter($this->realDocs($uid), fn ($d) => in_array($d['correspondent'], $names, true)));
			$changes = [];
			foreach ($docs as $d) {
				if ($d['correspondent'] !== $to) {
					$changes[] = ['id' => $d['id'], 'from' => $d['correspondent'], 'name' => $d['name'], 'date' => $d['date']];
				}
			}
			if (!empty($in['preview'])) {
				return ['to' => $to, 'candidates' => array_values(array_unique(array_merge($names, [$to]))), 'affected' => count($changes), 'changes' => $changes, 'total' => count($docs)];
			}
			if ($changes === []) {
				return ['ok' => 0, 'failed' => 0, 'logId' => null, 'results' => []];
			}
			return $this->bulk->run($uid, ['op' => 'correspondent', 'value' => $to, 'ids' => array_column($changes, 'id')]);
		});
	}
}
