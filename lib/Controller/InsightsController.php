<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Controller;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Cancellations;
use OCA\Paperflow\Service\Changes;
use OCA\Paperflow\Service\Insights;
use OCA\Paperflow\Service\PaidChecks;
use OCA\Paperflow\Service\Replies;
use OCA\Paperflow\Service\SafeCopies;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Spaces;
use OCA\Paperflow\Service\Threads;
use OCA\Paperflow\Service\Pieces;
use OCA\Paperflow\Service\PromisedMoney;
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
		private Store $store, private Cancellations $cancellations, private Replies $replies, private Changes $changes, private Threads $threads, private Pieces $pieces, private PromisedMoney $promised, private Spaces $spaces, private SafeCopies $safe, private PaidChecks $paid, private LoggerInterface $logger) {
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
		} catch (\OCP\Files\NotFoundException) {
			return new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
		} catch (\Throwable $e) {
			$this->logger->error('Paperflow insights: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			return new JSONResponse(['error' => 'server'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/** "Paid?": the bills the browser compares with a bank export (the export itself is never sent here) */
	#[NoAdminRequired]
	public function paidBills(): Response {
		return $this->run(fn (string $uid) => $this->paid->overview($uid));
	}

	/** keeps confirmed payments (date and amount) on the bills */
	#[NoAdminRequired]
	public function paidSave(array $items = []): Response {
		return $this->run(function (string $uid) use ($items) {
			try {
				return $this->paid->save($uid, $items);
			} catch (\InvalidArgumentException $e) {
				return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
		});
	}

	#[NoAdminRequired]
	public function paidForget(int $docId): Response {
		return $this->run(fn (string $uid) => $this->paid->forget($uid, $docId));
	}

	/** "Safe copy": the register of handed out copies */
	#[NoAdminRequired]
	public function safeCopies(int $docId = 0): Response {
		return $this->run(fn (string $uid) => $this->safe->all($uid, $docId) + ['today' => $this->insights->today()]);
	}

	/** stores one finished safe copy (multipart: "file" is the PDF made in the browser) */
	#[NoAdminRequired]
	public function safeCopyCreate(int $docId = 0, string $code = '', string $recipient = '', string $purpose = '', int $pages = 0, string $hidden = '{}'): Response {
		return $this->run(function (string $uid) use ($docId, $code, $recipient, $purpose, $pages, $hidden) {
			$f = $this->request->getUploadedFile('file');
			if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'] ?? '')) {
				return new JSONResponse(['error' => 'upload'], Http::STATUS_BAD_REQUEST);
			}
			if ((int)filesize($f['tmp_name']) > (int)$this->settings->admin('max_mb') * 1024 * 1024) {
				return new JSONResponse(['error' => 'size'], Http::STATUS_REQUEST_ENTITY_TOO_LARGE);
			}
			try {
				return $this->safe->create($uid, $docId, ['code' => $code, 'recipient' => $recipient, 'purpose' => $purpose, 'pages' => $pages, 'hidden' => json_decode($hidden, true)], (string)file_get_contents($f['tmp_name']));
			} catch (\InvalidArgumentException $e) {
				return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
		});
	}

	#[NoAdminRequired]
	public function safeCopyForget(string $code = ''): Response {
		return $this->run(fn (string $uid) => $this->safe->forget($uid, $code));
	}

	#[NoAdminRequired]
	public function subscriptions(): Response {
		return $this->run(function (string $uid) {
			$c = [];
			foreach ($this->cancellations->all($uid) as $x) {
				unset($x['billsAfter']);
				$c[$x['id']] = $x;
			}
			return $this->insights->subscriptions($uid) + ['today' => $this->insights->today(), 'cancellations' => (object)$c];
		});
	}

	#[NoAdminRequired]
	public function warranties(): Response {
		return $this->run(fn (string $uid) => $this->insights->warranties($uid) + ['today' => $this->insights->today()]);
	}

	#[NoAdminRequired]
	public function expiries(): Response {
		return $this->run(fn (string $uid) => $this->insights->expiries($uid) + ['today' => $this->insights->today()]);
	}

	/** "Red thread": the correspondences behind the reference numbers, and whose turn it is */
	#[NoAdminRequired]
	public function threads(string $q = ''): Response {
		return $this->run(fn (string $uid) => $this->threads->overview($uid, $q));
	}

	#[NoAdminRequired]
	public function docThreads(int $docId): Response {
		return $this->run(function (string $uid) use ($docId) {
			$this->spaces->actor($uid, $docId);
			return $this->threads->forDoc($uid, $docId);
		});
	}

	/** "I have answered this": the user's own mark, also on a shared document */
	#[NoAdminRequired]
	public function answered(int $docId, bool $on = true): Response {
		return $this->run(function (string $uid) use ($docId, $on) {
			$this->spaces->actor($uid, $docId);
			$this->threads->mark($uid, $docId, $on);
			return ['ok' => true];
		});
	}

	/** "Missing pieces": regular paperwork and the months that are not there */
	#[NoAdminRequired]
	public function pieces(): Response {
		return $this->run(fn (string $uid) => $this->pieces->overview($uid));
	}

	/** "I do not need this": the user's own mark, for one month or a whole series */
	#[NoAdminRequired]
	public function skipPiece(string $series = '', string $ym = '', bool $on = true): Response {
		return $this->run(fn (string $uid) => $this->pieces->mark($uid, $series, $ym, $on) ? ['ok' => true] : new JSONResponse(['error' => 'bad_request'], Http::STATUS_BAD_REQUEST));
	}

	/** "Promised money": refunds and credits announced in letters, checked against the bank statements */
	#[NoAdminRequired]
	public function promises(): Response {
		return $this->run(fn (string $uid) => $this->promised->overview($uid));
	}

	#[NoAdminRequired]
	public function docPromises(int $docId): Response {
		return $this->run(function (string $uid) use ($docId) {
			$this->spaces->actor($uid, $docId);
			return $this->promised->forDoc($uid, $docId);
		});
	}

	/** "it arrived", "not money for me", "not that booking": the user's own mark, also on a shared document */
	#[NoAdminRequired]
	public function markPromise(int $docId, int $cents = 0, string $mark = ''): Response {
		return $this->run(function (string $uid) use ($docId, $cents, $mark) {
			$this->spaces->actor($uid, $docId);
			return $this->promised->mark($uid, $docId, $cents, $mark) ? ['ok' => true] : new JSONResponse(['error' => 'bad_request'], Http::STATUS_BAD_REQUEST);
		});
	}

	/** "What changed?": the newest change of every letter that comes again */
	#[NoAdminRequired]
	public function changes(): Response {
		return $this->run(fn (string $uid) => $this->changes->overview($uid));
	}

	#[NoAdminRequired]
	public function docChanges(int $docId, bool $brief = false): Response {
		return $this->run(fn (string $uid) => $this->changes->forDoc($uid, $docId, $brief) ?? new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	/** predecessor picked by hand: a document id, 0 for "none", null for the automatic one */
	#[NoAdminRequired]
	public function pickPrevious(int $docId, ?int $prev = null): Response {
		return $this->run(fn (string $uid) => $this->changes->pick($uid, $docId, $prev) ? $this->changes->forDoc($uid, $docId) : new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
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
	public function cashflow(int $days = 90): Response {
		return $this->run(fn (string $uid) => $this->insights->cashflow($uid, max(14, min(366, $days)), $this->cancellations->ended($uid)) + ['cancellations' => $this->cancellations->all($uid)]);
	}

	#[NoAdminRequired]
	public function cancelDraft(string $item): Response {
		return $this->run(fn (string $uid) => $this->cancellations->draft($uid, $item) ?? new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	#[NoAdminRequired]
	public function cancelCreate(string $item, array $sender = [], array $recipient = [], array $refs = [], ?string $effective = null, ?string $lang = null,
		?string $place = null, ?bool $priceUp = null, ?string $product = null): Response {
		return $this->run(function (string $uid) use ($item, $sender, $recipient, $refs, $effective, $lang, $place, $priceUp, $product) {
			$in = ['sender' => $sender, 'recipient' => $recipient, 'refs' => $refs];
			foreach (['effective' => $effective, 'lang' => $lang, 'place' => $place, 'priceUp' => $priceUp, 'product' => $product] as $k => $v) {
				if ($v !== null) {
					$in[$k] = $v;
				}
			}
			try {
				return $this->cancellations->create($uid, $item, $in) ?? new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND);
			} catch (\InvalidArgumentException $e) {
				return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
		});
	}

	#[NoAdminRequired]
	public function cancelConfirm(string $item, bool $confirmed = true): Response {
		return $this->run(fn (string $uid) => $this->cancellations->update($uid, $item, $confirmed ? $this->insights->today() : null)
			? ['tracking' => $this->cancellations->find($uid, $item)] : new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	#[NoAdminRequired]
	public function cancelDelete(string $item): Response {
		return $this->run(fn (string $uid) => $this->cancellations->update($uid, $item, null, true) ? ['ok' => true] : new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	/** a reply to a document of the archive: draft prefilled from the document, preview per form state, PDF on save */
	#[NoAdminRequired]
	public function replyDraft(int $docId): Response {
		return $this->run(fn (string $uid) => $this->replies->draft($uid, $docId) ?? new JSONResponse(['error' => 'not_found'], Http::STATUS_NOT_FOUND));
	}

	#[NoAdminRequired]
	public function replyPreview(array $sender = [], array $recipient = [], array $refs = [], ?string $tone = null, ?string $subject = null, ?string $lang = null, ?string $place = null, array $body = []): Response {
		return $this->run(function (string $uid) use ($sender, $recipient, $refs, $tone, $subject, $lang, $place, $body) {
			$in = ['sender' => $sender, 'recipient' => $recipient, 'refs' => $refs, 'body' => $body];
			foreach (['tone' => $tone, 'subject' => $subject, 'lang' => $lang, 'place' => $place] as $k => $v) {
				if ($v !== null) {
					$in[$k] = $v;
				}
			}
			return $this->replies->preview($uid, $in);
		});
	}

	#[NoAdminRequired]
	public function replyCreate(array $sender = [], array $recipient = [], array $refs = [], ?string $tone = null, ?string $subject = null, ?string $lang = null, ?string $place = null, array $body = []): Response {
		return $this->run(function (string $uid) use ($sender, $recipient, $refs, $tone, $subject, $lang, $place, $body) {
			$in = ['sender' => $sender, 'recipient' => $recipient, 'refs' => $refs, 'body' => $body];
			foreach (['tone' => $tone, 'subject' => $subject, 'lang' => $lang, 'place' => $place] as $k => $v) {
				if ($v !== null) {
					$in[$k] = $v;
				}
			}
			try {
				return $this->replies->create($uid, $in);
			} catch (\InvalidArgumentException $e) {
				return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
		});
	}

	#[NoAdminRequired]
	public function ask(string $q = ''): Response {
		return $this->run(fn (string $uid) => trim($q) === '' ? ['ok' => false, 'text' => ''] : $this->insights->ask($uid, $q));
	}
}
