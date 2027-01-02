<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Db\CaseStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\Asn;
use OCA\Paperflow\Domain\Autopilot;
use OCA\Paperflow\Domain\BankStatement;
use OCA\Paperflow\Domain\Deadlines;
use OCA\Paperflow\Domain\Duplicates;
use OCA\Paperflow\Domain\EInvoice;
use OCA\Paperflow\Domain\PaymentMatcher;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Highlights;
use OCA\Paperflow\Domain\Identifiers;
use OCA\Paperflow\Domain\Learner;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\PdfEvidence;
use OCA\Paperflow\Domain\Products;
use OCA\Paperflow\Domain\Reset;
use OCA\Paperflow\Domain\TaxPackage;
use OCA\Paperflow\Domain\Warranty;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Domain\ScopeLearn;
use OCA\Paperflow\Domain\SpaceRules;
use OCA\Paperflow\Domain\StackSplit;
use OCA\Paperflow\Domain\UndoPlanner;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\DB\Exception as DbException;
use OCP\Files\AppData\IAppDataFactory;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IAppData;
use OCP\Files\IRootFolder;
use OCP\Files\Node;
use OCP\Files\NotFoundException;
use OCP\IURLGenerator;
use Psr\Log\LoggerInterface;

/**
 * The pipeline: inbox -> text -> understanding -> rules -> file (rename, move, tag, calendar) or review.
 * Every automatic or manual change is written to the undo log as one batch.
 */
class Processor {
	private const STALE_PROCESSING_SECONDS = 900;

	private IAppData $appData;

	public function __construct(
		private IRootFolder $root,
		private Store $store,
		private CaseStore $caseStore,
		private Settings $settings,
		private Extractor $extractor,
		private Tags $tags,
		private Calendar $calendar,
		private Ai $ai,
		private Stacks $stacks,
		private ITimeFactory $time,
		private IURLGenerator $urls,
		private LoggerInterface $logger,
		IAppDataFactory $appDataFactory,
	) {
		$this->appData = $appDataFactory->get(Application::APP_ID);
	}

	private function now(): int {
		return $this->time->getTime();
	}

	private function today(): string {
		return date('Y-m-d', $this->now());
	}

	public function userFolder(string $uid): Folder {
		return $this->root->getUserFolder($uid);
	}

	/** creates the folder path below the user's root; returns it and the paths that were created (for undo) */
	public function ensureFolder(string $uid, string $rel, array &$created = []): Folder {
		$cur = $this->userFolder($uid);
		$path = '';
		foreach (array_filter(explode('/', $rel), fn ($s) => $s !== '') as $part) {
			$path .= '/' . $part;
			try {
				$n = $cur->get($part);
				if (!$n instanceof Folder) {
					throw new \RuntimeException('not_a_folder: ' . $path);
				}
				$cur = $n;
			} catch (NotFoundException) {
				$cur = $cur->newFolder($part);
				$created[] = $path;
			}
		}
		return $cur;
	}

	/** writes a new file below the user's root (never overwrites: "name (2).pdf") @return array{path:string,fileId:int,name:string} */
	public function writeFile(string $uid, string $folder, string $name, string $content): array {
		$dir = $this->ensureFolder($uid, Settings::cleanPath($folder));
		$name = Pattern::segment($name) ?: 'Paperflow.pdf';
		$base = (string)preg_replace('/(\.[a-z0-9]{1,5})$/i', '', $name);
		$ext = substr($name, strlen($base));
		for ($i = 2; $dir->nodeExists($name) && $i < 100; $i++) {
			$name = $base . ' (' . $i . ')' . $ext;
		}
		$f = $dir->newFile($name, $content);
		return ['path' => $this->rel($uid, $f), 'fileId' => (int)$f->getId(), 'name' => $name];
	}

	/** the extra watched folders exist in the Files app (so they can be picked there) */
	public function ensureWatchFolders(string $uid): void {
		foreach ($this->settings->watchFolders($uid) as $path) {
			try {
				$this->ensureFolder($uid, $path);
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow: watched folder ' . $path . ' not created: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
	}

	public function ensureInbox(string $uid): Folder {
		$this->adoptLegacyFolders($uid);
		return $this->ensureFolder($uid, $this->settings->inbox($uid));
	}

	/** dismissed and retired files: recoverable until the user empties it */
	public const REMOVED = 'Paperflow/Removed';

	/** where the OCR import keeps its short-lived staging file: hidden, inside the Paperflow folder (issue #23) */
	public const IMPORTS = 'Paperflow/.imports';

	/**
	 * Versions up to 0.14.2 created two folders next to "Paperflow" in the root of the user's files:
	 * "Paperflow Originals" and ".paperflow-imports". Everything now lives inside "Paperflow"
	 * (Paperflow/Originals and Paperflow/.imports). Existing files are moved (same file ids, so
	 * receipts and references keep working); a file is never overwritten, and a legacy folder is only
	 * removed once it is empty.
	 */
	public function adoptLegacyFolders(string $uid): void {
		$root = $this->userFolder($uid);
		foreach (['Paperflow Originals' => Stacks::ORIGINALS, '.paperflow-imports' => self::IMPORTS] as $legacy => $target) {
			try {
				if (!$root->nodeExists($legacy)) { continue; }
				$old = $root->get($legacy);
				if (!$old instanceof Folder) { continue; }
				$dest = $this->ensureFolder($uid, $target);
				foreach ($old->getDirectoryListing() as $child) {
					if ($dest->nodeExists($child->getName())) { continue; }
					$child->move($dest->getPath() . '/' . $child->getName());
				}
				if ($old->getDirectoryListing() === []) { $old->delete(); }
			} catch (\Throwable $e) {
				$this->logger->warning('Paperflow could not move the legacy folder ' . $legacy . ': ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
	}

	private function rel(string $uid, Node $n): string {
		return (string)$this->userFolder($uid)->getRelativePath($n->getPath());
	}

	public function nodeById(string $uid, int $fileId): ?Node {
		$f = $this->userFolder($uid);
		try {
			if (method_exists($f, 'getFirstNodeById')) {
				return $f->getFirstNodeById($fileId);
			}
			return $f->getById($fileId)[0] ?? null;
		} catch (\Throwable) {
			return null;
		}
	}

	/** files waiting in the inbox and in the extra watched folders (not yet known, or known with an error and changed since) @return list<File> */
	public function pendingFiles(string $uid): array {
		$out = [];
		$seen = [];
		$maxBytes = (int)$this->settings->admin('max_mb') * 1024 * 1024;
		foreach ($this->settings->inboxes($uid) as $path) {
			try {
				$inbox = $this->userFolder($uid)->get($path);
			} catch (NotFoundException) {
				continue;
			}
			if (!$inbox instanceof Folder) {
				continue;
			}
			foreach ($inbox->getDirectoryListing() as $n) {
				if (!$n instanceof File || isset($seen[$n->getId()]) || str_starts_with($n->getName(), '.') || !Extractor::supported($n->getMimetype(), $n->getName()) || $n->getSize() > $maxBytes) {
					continue;
				}
				$seen[$n->getId()] = true;
				$doc = $this->store->byFileId($uid, (int)$n->getId());
				if ($doc === null || ($doc['status'] === 'error' && $n->getMTime() > $doc['updated']) || $this->staleProcessing($doc)) {
					$out[] = $n;
				}
			}
		}
		usort($out, fn (File $a, File $b) => $a->getMTime() <=> $b->getMTime() ?: strcmp($a->getName(), $b->getName()));
		return $out;
	}

	/** known with an error and changed since, or stuck in "processing": worth another try (the other branch of pendingFiles) */
	private function pendingFileStillWaits(string $uid, File $f): bool {
		$doc = $this->store->byFileId($uid, (int)$f->getId());
		return $doc !== null && (($doc['status'] === 'error' && $f->getMTime() > $doc['updated']) || $this->staleProcessing($doc));
	}

	/** a document is marked "processing" while it is read. If the request dies in the middle (time limit, memory, restart) it would stay like that forever and never show up again */
	private function staleProcessing(array $doc): bool {
		return $doc['status'] === 'processing' && (int)$doc['updated'] < $this->now() - self::STALE_PROCESSING_SECONDS;
	}

	public function pendingInfo(string $uid): array {
		return array_map(fn (File $f) => ['fileId' => (int)$f->getId(), 'name' => $f->getName(), 'size' => $f->getSize(), 'mtime' => $f->getMTime(), 'mime' => $f->getMimetype()], $this->pendingFiles($uid));
	}

	/** the acting user for the audit trail (phase 3): set by the controllers from the session before a change */
	private ?string $logActor = null;

	public function setActor(?string $uid): void {
		$this->logActor = $uid;
	}

	private function addLog(string $uid, int $docId, string $kind, array $entries, int $now): int {
		return $this->store->addLog($uid, $docId, $kind, $entries, $now, $this->logActor);
	}

	/** the learned memory of one scope (null = personal; a space's memory is shared by its members through the owner) */
	public function memory(string $uid, ?int $spaceId = null): array {
		return $this->store->memory($uid, $spaceId) ?? Learner::empty();
	}

	/**
	 * Phase 2 scope learning: keeps the per-sender/type personal-vs-space counts (in the owner's personal memory)
	 * in step with what was confirmed. Snapshots from before 0.30 carry no spaceId and never counted: skipped.
	 */
	private function scopeAdjust(string $uid, ?array $snap, int $sign): void {
		if ($snap === null || !array_key_exists('spaceId', $snap)) {
			return;
		}
		$mem = $this->memory($uid);
		$mem['scopeStats'] = ScopeLearn::record($mem['scopeStats'] ?? ScopeLearn::empty(), $snap['correspondent'] ?? null, (string)($snap['type'] ?? ''), $snap['spaceId'] === null ? null : (int)$snap['spaceId'], $sign);
		$this->store->saveMemory($uid, $mem, $this->now());
	}

	/** IBANs on the user's own bank statements and payslips: never a sender */
	private function ownIbans(array $mem): array {
		return array_slice($mem['ownIbans'] ?? [], 0, 10);
	}

	/**
	 * processes up to $limit waiting files
	 * @return array{docs:list<array>,remaining:int}
	 */
	public function processPending(string $uid, int $limit = 20, bool $interactive = false): array {
		$this->settings->activate($uid);
		$this->ensureInbox($uid);
		$this->sweepDismissed($uid);
		$files = $this->pendingFiles($uid);
		$docs = [];
		$deadline = microtime(true) + ($interactive ? 50 : 240);
		foreach ($files as $i => $f) {
			if ($i >= $limit || microtime(true) > $deadline) {
				break;
			}
			// the instant pickup after an upload and the caller of this method can meet on the same file: one of them takes it
			$locks = \OCP\Server::get(\OCP\Lock\ILockingProvider::class);
			$key = 'paperflow/file/' . $f->getId();
			try {
				$locks->acquireLock($key, \OCP\Lock\ILockingProvider::LOCK_EXCLUSIVE, 'Paperflow file ' . $f->getId());
			} catch (\OCP\Lock\LockedException) {
				continue;
			}
			try {
				$d = $this->store->byFileId($uid, (int)$f->getId()) === null || $this->pendingFileStillWaits($uid, $f) ? $this->processFile($uid, $f) : null;
				if ($d !== null) {
					$docs[] = $d;
				}
			} finally {
				try {
					$locks->releaseLock($key, \OCP\Lock\ILockingProvider::LOCK_EXCLUSIVE);
				} catch (\Throwable) {
				}
			}
		}
		$remaining = count($this->pendingFiles($uid));
		// bills that arrived after their bank statement: match again once the batch is done
		if ($docs !== [] && $remaining === 0) {
			foreach ($this->store->docs($uid, ['status' => ['filed', 'review'], 'type' => 'bank'], 20) as $st) {
				if ($st['created'] >= $this->now() - 60 * 86400) {
					try {
						$this->matchStatement($uid, $st['id'], true);
					} catch (\Throwable $e) {
						$this->logger->info('Paperflow: statement matching failed: ' . $e->getMessage(), ['app' => 'paperflow']);
					}
				}
			}
		}
		// "full" autopilot: what this pickup left in review is filed on its own, all of it undoable with one click
		if ($docs !== [] && $remaining === 0 && $this->settings->get($uid, 'autopilot') === 'full') {
			try {
				$this->autopilot($uid, true, array_map(fn ($d) => (int)$d['id'], $docs));
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow: autopilot failed: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		return ['docs' => $docs, 'remaining' => $remaining];
	}

	private function importedOriginalName(string $uid, array $import): ?string {
		if (is_string($import['originalName'] ?? null) && $import['originalName'] !== '') {
			return $import['originalName'];
		}
		// Older receipts stored only the ID of the separately retained original.
		if (empty($import['import']) || empty($import['originalFileId'])) {
			return null;
		}
		$backup = $this->nodeById($uid, (int)$import['originalFileId']);
		$prefix = $import['import'] . '-';
		$name = $backup instanceof File ? $backup->getName() : '';
		return str_starts_with($name, $prefix) ? (substr($name, strlen($prefix)) ?: null) : null;
	}

	public function processFile(string $uid, File $file, ?array $existing = null): ?array {
		$now = $this->now();
		$fileId = (int)$file->getId();
		if ($existing === null) {
			$existing = $this->store->byFileId($uid, $fileId);
		}
		$spaceId0 = $existing['spaceId'] ?? null;
		try {
			if ($existing === null) {
				$path = $this->rel($uid, $file);
				$spaceId0 = SpaceRules::spaceOfPath($path, $this->settings->spaceFolders($uid));
				$id = $this->store->insertDoc($uid, ['fileId' => $fileId, 'name' => $file->getName(), 'original' => $file->getName(), 'path' => $path,
					'spaceId' => $spaceId0,
					'mime' => $file->getMimetype(), 'size' => $file->getSize(), 'status' => 'processing', 'created' => $now, 'updated' => $now]);
			} else {
				$id = $existing['id'];
				$this->store->updateDoc($uid, $id, ['status' => 'processing', 'updated' => $now, 'error' => null]);
			}
		} catch (DbException $e) {
			if ($e->getReason() === DbException::REASON_UNIQUE_CONSTRAINT_VIOLATION) {
				return null; // another process took this file
			}
			throw $e;
		}
		$tmp = null;
		try {
			$local = $file->getStorage()->getLocalFile($file->getInternalPath());
			if (!is_string($local) || !is_file($local)) {
				$tmp = tempnam(sys_get_temp_dir(), 'pfsrc');
				file_put_contents($tmp, $file->fopen('r'));
				$local = $tmp;
			}
			$ocrImport = $this->settings->json($uid, 'ocr_receipts', [])[(string)$fileId] ?? null;
			if (!is_array($ocrImport) || !is_string($ocrImport['outputSha256'] ?? null) || !hash_equals($ocrImport['outputSha256'], hash_file('sha256', $local))) { $ocrImport = null; }
			$originalName = $this->importedOriginalName($uid, $ocrImport ?? []) ?? $existing['original'] ?? $file->getName();
			// structured e-invoices: an XML file (XRechnung, Peppol UBL, CII) or the XML inside a ZUGFeRD / Factur-X PDF
			$inv = null;
			$invFile = null;
			$isXml = Extractor::isXml($file->getMimetype(), $file->getName());
			if ($isXml || $file->getMimetype() === 'application/pdf' || preg_match('/\.pdf$/i', $file->getName()) === 1) {
				$bytes = $file->getSize() <= EInvoice::MAX_XML * ($isXml ? 1 : 6) ? (string)@file_get_contents($local) : '';
				if ($isXml) {
					$inv = EInvoice::parse($bytes);
					$invFile = $file->getName();
				} else {
					$embedded = EInvoice::fromPdf($bytes);
					if ($embedded === null && isset($ocrImport['originalFileId']) && is_string($ocrImport['inputSha256'] ?? null)) {
						// Full-page OCR can remove attachments. Read a structured invoice from the
						// unchanged, hash-verified original when the replacement no longer has it.
						$source = $this->userFolder($uid)->getById((int)$ocrImport['originalFileId'])[0] ?? null;
						if ($source instanceof File && $source->getSize() <= EInvoice::MAX_XML * 6) {
							$originalBytes = $source->getContent();
							if (hash_equals($ocrImport['inputSha256'], hash('sha256', $originalBytes))) {
								$embedded = EInvoice::fromPdf($originalBytes);
							}
							unset($originalBytes);
						}
					}
					if ($embedded !== null) {
						$inv = EInvoice::parse($embedded['xml']);
						$invFile = $embedded['name'];
					}
				}
				if ($isXml) {
					$plain = $inv !== null ? EInvoice::text($inv, $this->settings->lang($uid)) : trim((string)preg_replace('/\s+/u', ' ', strip_tags((string)preg_replace('/<!\[CDATA\[|\]\]>/', ' ', mb_substr($bytes, 0, 400000)))));
					$ex = ['text' => $plain, 'engine' => $inv !== null ? 'e-invoice' : 'xml', 'pages' => 1, 'words' => [], 'thumb' => null, 'searchable' => null, 'ocr' => false];
				}
				unset($bytes);
			}

			if (!$isXml) {
				// A selected candidate must reach classification unchanged; do not silently OCR it again.
				$ex = $this->extractor->extract($local, $file->getMimetype(), $file->getName(), $ocrImport !== null);
				if ($ocrImport !== null) {
					$ex['reviewRequired'] = !empty($ocrImport['reviewRequired']);
					$ex['engine'] = $ocrImport['engine']; $ex['ocr'] = $ocrImport['engine'] !== 'existing-text';
					$ex['ocrDetails'] = ['status' => $ocrImport['status'], 'warnings' => $ocrImport['warnings'], 'accepted' => true];
				}
			}
			if ($inv !== null && !$isXml && $ex['text'] === '') {
				$ex['text'] = EInvoice::text($inv, $this->settings->lang($uid));
			}
			if (!$isXml && $ex['text'] === '' && !in_array($file->getMimetype(), ['application/pdf'], true)) {
				$t = $this->ai->ocrExternal($local, $file->getMimetype());
				if ($t !== '') {
					$ex['text'] = $t;
					$ex['engine'] = 'ai-vision';
					$ex['ocr'] = true;
				} else {
					$t = $this->ai->ocr($uid, $fileId);
					if ($t !== '') {
						$ex['text'] = $t;
						$ex['engine'] = 'nextcloud-ai';
						$ex['ocr'] = true;
					}
				}
			}
			$entries = [];
			if ($ex['searchable'] !== null) {
				try {
					if ($file->getMimetype() === 'application/pdf' && trim($ex['text']) !== '') {
						$this->adoptLegacyFolders($uid);
						$originals = $this->ensureFolder($uid, Stacks::ORIGINALS);
						$hash = hash_file('sha256', $local);
						if ($hash === false) { throw new \RuntimeException('ocr_original_unreadable'); }
						$backup = 'server-ocr-' . $fileId . '-' . $hash . '.pdf';
						if ($originals->nodeExists($backup)) {
							$original = $originals->get($backup);
						} else {
							$source = fopen($local, 'rb');
							if ($source === false) { throw new \RuntimeException('ocr_original_unreadable'); }
							try { $original = $originals->newFile($backup, $source); } finally { if (is_resource($source)) { fclose($source); } }
						}
						if (!$original instanceof File || !hash_equals($hash, (string)$original->hash('sha256'))) {
							throw new \RuntimeException('ocr_original_backup_mismatch');
						}
						$output = fopen($ex['searchable'], 'rb');
						if ($output === false) { throw new \RuntimeException('ocr_output_unreadable'); }
						try { $file->putContent($output); } finally { if (is_resource($output)) { fclose($output); } }
						$entries[] = ['op' => 'ocr', 'note' => 'searchable_pdf'];
					}
				} finally {
					@unlink($ex['searchable']);
				}
			}
			$this->store->setText($uid, $id, $ex['text']);
			if ($ex['thumb'] !== null) {
				$this->saveThumb($id, $ex['thumb']);
			}
			$mem = $this->memory($uid, $spaceId0);
			$customTypes = $this->settings->customTypes($uid);
			$a = Analyzer::analyze($ex['text'], $ocrImport !== null ? $originalName : $file->getName(), $mem + ['today' => $this->today(), 'ownIbans' => $this->ownIbans($mem), 'customTypes' => $customTypes]);
			if ($inv !== null) {
				$a = EInvoice::overlay($a, $inv, $this->today()); // exact values: no AI, no guessing
			} elseif ($ex['text'] !== '' && $this->ai->externalEnabled()) {
				$a = $this->classifyWithAi($uid, $ex['text'], $a);
			} elseif ($a['confidence'] < 0.6 && $ex['text'] !== '') {
				$a = $this->refineWithAi($uid, $ex['text'], $a);
			}
			$doc = $this->store->getDoc($uid, $id);
			$fields = [
				'conf' => ['type' => $a['typeConfidence'], 'correspondent' => $a['correspondentConfidence'], 'date' => $a['dateConfidence'], 'amount' => $a['amountConfidence']],
				'sources' => ['type' => $a['typeSource'], 'correspondent' => $a['correspondentSource']],
				'deadlines' => $a['deadlines'], 'highlights' => $a['highlights'], 'boxes' => Highlights::locate($ex['words'], $a['highlights']),
				'title' => $a['title'], 'subject' => $a['subject'] ?? null, 'vat' => $a['vat'], 'typeScores' => $a['typeScores'], 'thumb' => $ex['thumb'] !== null, 'ocr' => $ex['ocr'],
				'ocrAssessment' => $ex['ocrDetails'] ?? null,
				'ocrImport' => $ocrImport,
				'suggestion' => ['type' => $a['type'], 'correspondent' => $a['correspondent'], 'tags' => $a['tags']], 'ai' => $a['ai'] ?? false,
			];
			if ($inv !== null) {
				$fields['einvoice'] = EInvoice::summary($inv, $invFile);
			}
			$view = ['type' => $a['type'], 'correspondent' => $a['correspondent'], 'date' => $a['date'], 'amount' => $a['amount'], 'currency' => $a['currency'],
				'invoiceNo' => $a['invoiceNo'], 'iban' => $a['iban'], 'title' => $a['title'], 'original' => $originalName, 'text' => $ex['text'], 'subcategory' => $existing['subcategory'] ?? ''];
			// rules belong to a scope (phase 2): personal rules never touch a space document and vice versa
			$rules = Rules::apply(Rules::forScope($this->store->rules($uid), $spaceId0), $view);
			// the subcategory is the user's data: a rule may set it, a reprocess keeps what is there
			$sub = $rules['subcategory'] ?? ($existing['subcategory'] ?? null);
			if ($sub !== null && $sub !== '') {
				$fields['subcategory'] = $sub;
			}
			$fields['rules'] = $rules['matched'];
			$fields['ruleFolder'] = $rules['folder'];
			$fields['ruleName'] = $rules['name'];
			$tags = array_values(array_unique(array_merge($a['tags'], $rules['tags'])));
			$upd = [
				'type' => CustomTypes::resolve((string)($rules['type'] ?? $a['type']), $customTypes), 'correspondent' => $rules['correspondent'] ?? $a['correspondent'], 'date' => $a['date'], 'amount' => $a['amount'],
				'currency' => $a['currency'], 'invoiceNo' => $a['invoiceNo'] === null ? null : mb_substr($a['invoiceNo'], 0, 64), 'iban' => $a['iban'], 'due' => $a['due'], 'dueKind' => $a['dueKind'],
				'tags' => $tags, 'fields' => $fields, 'confidence' => (float)$a['confidence'], 'engine' => $ex['engine'], 'pages' => $ex['pages'], 'updated' => $this->now(),
				'name' => $file->getName(), 'original' => $originalName, 'path' => $this->rel($uid, $file), 'size' => $file->getSize(),
			];
			// what was bought (warranty wallet), how often it is billed (subscriptions), tax category (tax package)
			$upd += $this->insights($uid, $upd + ['id' => $id, 'title' => $a['title']], $ex['text']);
			// bank statements and payslips name the user's own account: remember it, it never identifies a sender
			if (in_array($upd['type'], ['bank', 'payslip'], true)) {
				$own = array_column(Identifiers::ibans($ex['text']), 'iban');
				if ($own !== []) {
					$mem['ownIbans'] = array_values(array_unique(array_merge($mem['ownIbans'] ?? [], $own)));
					$this->store->saveMemory($uid, $mem, $this->now(), $spaceId0);
				}
				$upd['iban'] = null;
				if ($upd['type'] === 'bank') {
					$upd['amount'] = null; // a balance is not something you paid
				}
			}
			// phase 2: where does this document belong? A rule may say so ("move to space"); otherwise the learned
			// personal-vs-shared counts do: confident walks straight into the space (own spaces only - a member's
			// personal document cannot change ownership), unsure waits in review with a suggestion on it.
			$targetSpace = $spaceId0;
			if ($spaceId0 === null && $this->settings->spacesEnabled()) {
				$owned = $this->settings->spaceFolders($uid);
				$want = null;
				$suggest = null;
				if (($rules['space'] ?? null) !== null) {
					if ((int)$rules['space'] > 0 && isset($owned[(int)$rules['space']])) {
						$want = (int)$rules['space'];
					}
				} else {
					$suggest = ScopeLearn::suggest($this->memory($uid)['scopeStats'] ?? [], $upd['correspondent'], (string)$upd['type']);
					if (ScopeLearn::routes($suggest) && isset($owned[$suggest['spaceId']])) {
						$want = $suggest['spaceId'];
					}
				}
				if ($want !== null) {
					$dir = $this->ensureFolder($uid, $owned[$want] . '/Inbox');
					$name = Pattern::unique($file->getName(), fn ($n) => $dir->nodeExists($n));
					if ($file->getParent()->getId() !== $dir->getId() || $name !== $file->getName()) {
						$from = $this->rel($uid, $file);
						$file = $file->move($dir->getPath() . '/' . $name);
						$entries[] = ['op' => 'move', 'from' => $from, 'to' => $this->rel($uid, $file), 'fileId' => $fileId];
					}
					$targetSpace = $want;
					$upd['spaceId'] = $want;
					$upd['name'] = $file->getName();
					$upd['path'] = $this->rel($uid, $file);
					$upd['size'] = $file->getSize();
				} elseif ($suggest !== null && $suggest['spaceId'] !== null && isset($owned[$suggest['spaceId']])) {
					$fields['scopeSuggestion'] = ['spaceId' => $suggest['spaceId']];
					$upd['fields'] = $fields;
				}
			}
			// duplicates: same file, same invoice, same amount+date, or nearly the same text as an earlier document
			$upd['minhash'] = Duplicates::signature($ex['text']) ?: null;
			$upd['fileHash'] = @hash_file('sha256', $local) ?: null;
			$dup = $this->findDuplicate($uid, $id, $upd + ['text' => $ex['text'], 'spaceId' => $targetSpace]);
			if ($dup !== null) {
				$upd['dupOf'] = (int)$dup['id'];
				$fields['duplicate'] = $dup;
				$upd['fields'] = $fields;
			}
			// a scan of several documents in one PDF (Stack Splitter): separator sheets cut right away, other findings wait for the user's cut lines
			$stack = null;
			if ($existing === null || empty($existing['fields']['stackKept'])) {
				try {
					$stack = !$isXml && ($ex['pages'] ?? 0) > 1 && preg_match('/\.pdf$/i', $file->getName()) === 1 ? $this->stacks->analyze($local, $uid) : null;
				} catch (\Throwable $e) {
					$this->logger->info('Paperflow: stack analysis failed: ' . $e->getMessage(), ['app' => 'paperflow']);
				}
			}
			if ($stack !== null && count($stack['documents']) > 1 && $stack['explicit'] && $stack['uncertain'] === [] && $this->settings->get($uid, 'stack_auto') === '1') {
				$ranges = array_map(fn ($d) => ['from' => (int)$d['from'], 'to' => (int)$d['to']], $stack['documents']);
				$res = $this->splitStack($uid, $id, $ranges, true);
				if ($res !== null) {
					return null;
				}
			}
			if ($stack !== null) {
				$fields['stack'] = ['pages' => $stack['pages'], 'documents' => array_map(fn ($d) => ['from' => (int)$d['from'], 'to' => (int)$d['to'], 'confidence' => $d['confidence'] ?? null], $stack['documents']),
					'separators' => $stack['separators'], 'codePages' => array_values(array_map('intval', $stack['codePages'] ?? [])), 'uncertain' => $stack['uncertain'], 'boundaries' => $stack['boundaries'], 'duplex' => $stack['duplex']];
				$upd['fields'] = $fields;
			}
			$autofile = ($dup !== null || $stack !== null || !empty($ex['reviewRequired']) || !empty($fields['scopeSuggestion'])) ? false : ($rules['autofile'] ?? ($this->settings->get($uid, 'autofile') === '1' && $a['confidence'] >= $this->settings->threshold($uid) && $upd['type'] !== 'other' && $ex['text'] !== ''));
			$upd['status'] = 'review';
			$this->store->updateDoc($uid, $id, $upd);
			if ($entries !== []) {
				$this->addLog($uid, $id, 'ocr', $entries, $this->now());
			}
			// the user's own rules may assign the document to a case or add a task (and file it): that happens right here, undoable
			if (($rules['caseId'] !== null || $rules['task'] !== null) && empty($ex['reviewRequired'])) {
				try {
					$this->autopilot($uid, false, [$id]);
				} catch (\Throwable $e) {
					$this->logger->info('Paperflow: rule actions failed: ' . $e->getMessage(), ['app' => 'paperflow']);
				}
			}
			if ($autofile && ($this->store->getDoc($uid, $id)['status'] ?? '') === 'review') {
				$this->file($uid, $id, 'auto');
			}
			if ($upd['type'] === 'bank') {
				try {
					$this->matchStatement($uid, $id, true);
				} catch (\Throwable $e) {
					$this->logger->info('Paperflow: statement matching failed: ' . $e->getMessage(), ['app' => 'paperflow']);
				}
			}
			return $this->present($this->store->getDoc($uid, $id));
		} catch (\Throwable $e) {
			$this->logger->warning('Paperflow: processing ' . $file->getName() . ' failed: ' . $e->getMessage(), ['app' => 'paperflow', 'exception' => $e]);
			$this->store->updateDoc($uid, $id, ['status' => 'error', 'error' => mb_substr($e->getMessage(), 0, 250), 'updated' => $this->now()]);
			return $this->present($this->store->getDoc($uid, $id));
		} finally {
			if ($tmp !== null) {
				@unlink($tmp);
			}
		}
	}
	/**
	 * Autopilot: runs the user's rules over the documents waiting in review (all of them, or only $onlyIds) and does what Domain\Autopilot allows:
	 * assign to a case, add a task, file. Every step is logged per document and the run as a whole is one "bulk" entry, so a single undo takes it back.
	 * @param list<int>|null $onlyIds
	 * @return array{processed:int,filed:int,cases:int,tasks:int,skipped:int,logId:?int}
	 */
	public function autopilot(string $uid, bool $full = false, ?array $onlyIds = null): array {
		$out = ['processed' => 0, 'filed' => 0, 'cases' => 0, 'tasks' => 0, 'skipped' => 0, 'logId' => null];
		$rules = array_values(array_filter($this->store->rules($uid), fn ($r) => ($r['enabled'] ?? true) !== false));
		if ($rules === [] && !$full) {
			return $out;
		}
		$needText = $full;
		foreach ($rules as $r) {
			foreach ($r['conditions'] as $c) {
				$needText = $needText || $c['field'] === 'text';
			}
		}
		$caseIds = array_map(fn ($c) => (int)$c['id'], $this->caseStore->cases($uid));
		$openTasks = [];
		foreach ($this->caseStore->allItems($uid) as $cid => $list) {
			foreach ($list as $it) {
				if ($it['kind'] === 'task' && !$it['done']) {
					$openTasks[(int)$cid][] = mb_strtolower($it['label']);
				}
			}
		}
		$now = $this->now();
		$logIds = [];
		$docIds = [];
		$rulesByScope = [];
		foreach ($this->store->docs($uid, ['status' => ['review']], 2000) as $d) {
			$id = (int)$d['id'];
			if ($onlyIds !== null && !in_array($id, $onlyIds, true)) {
				continue;
			}
			try {
				$text = $needText ? $this->store->getText($uid, $id) : '';
				// each document is judged by the rules of its own scope only (personal rules stay out of spaces)
				$scopeKey = (string)($d['spaceId'] ?? 0);
				$res = Rules::apply($rulesByScope[$scopeKey] ??= Rules::forScope($rules, $d['spaceId'] ?? null), $d + ['text' => $text, 'title' => (string)($d['fields']['title'] ?? '')]);
				// a rule may send the document to a space (phase 2); the move itself is the owner's setSpace
				if (($res['space'] ?? null) !== null && (int)$res['space'] > 0 && empty($d['spaceId']) && $this->settings->spacesEnabled() && isset($this->settings->spaceFolders($uid)[(int)$res['space']])) {
					$this->setSpace($uid, $id, (int)$res['space']);
					$d = $this->store->getDoc($uid, $id) ?? $d;
				}
				$plan = Autopilot::plan($d, $res, $full, $caseIds, $openTasks, $text !== '');
				$out['skipped'] += count($plan['skipped']);
				if ($plan['file'] && !empty($d['fields']['scopeSuggestion'])) {
					// a suggested scope is a human question, not an autopilot moment
					$plan['file'] = false;
					$out['skipped']++;
				}
				if (!Autopilot::acts($plan)) {
					continue;
				}
				$entries = [];
				if ($plan['case'] !== null) {
					$had = $this->caseStore->hasDoc($uid, $plan['case'], $id);
					if (!$had) {
						$this->caseStore->addDoc($uid, $plan['case'], $id, null, $now);
					}
					$entries[] = ['op' => 'case_assign', 'caseId' => $plan['case'], 'docId' => $id, 'addedDoc' => !$had, 'itemId' => null];
					$out['cases']++;
				}
				if ($plan['task'] !== null) {
					$itemId = $this->caseStore->insertItem($uid, $plan['case'], ['kind' => 'task', 'label' => $plan['task']['label'], 'due_date' => $plan['task']['due'], 'position' => 0, 'created' => $now, 'updated' => $now]);
					$entries[] = ['op' => 'case_assign', 'caseId' => $plan['case'], 'docId' => $id, 'addedDoc' => false, 'itemId' => $itemId];
					$openTasks[$plan['case']][] = mb_strtolower($plan['task']['label']);
					$out['tasks']++;
				}
				if ($entries !== []) {
					$logIds[] = $this->addLog($uid, $id, 'autopilot', $entries, $now);
				}
				if ($plan['file']) {
					$this->file($uid, $id, 'auto');
					$logIds[] = $this->lastLogId($uid, $id);
					$out['filed']++;
				}
				$docIds[] = $id;
				$out['processed']++;
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow: autopilot skipped document ' . $id . ': ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		if ($logIds !== []) {
			$out['logId'] = $this->addLog($uid, 0, 'bulk', [['op' => 'batch', 'what' => 'autopilot', 'value' => null, 'logIds' => array_values(array_filter($logIds)), 'docIds' => $docIds,
				'summary' => ['count' => $out['processed'], 'filed' => $out['filed'], 'cases' => $out['cases'], 'tasks' => $out['tasks']]]], $now);
		}
		return $out;
	}

	/** the earlier document this one duplicates (score >= 0.85), or null */
	private function findDuplicate(string $uid, int $id, array $doc, ?int $onlyBefore = null): ?array {
		$others = [];
		foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 5000) as $o) {
			// phase 3: a personal document is compared with all of the owner's documents; a shared one only inside its
			// space, because its members must never learn the name of a document they cannot open
			if ($o['id'] === $id || ($onlyBefore !== null && $o['id'] > $onlyBefore)
				|| (($doc['spaceId'] ?? null) !== null && ($o['spaceId'] ?? null) !== $doc['spaceId'])) {
				continue;
			}
			$others[] = ['id' => $o['id'], 'created' => $o['created'], 'correspondent' => $o['correspondent'], 'invoiceNo' => $o['invoiceNo'], 'amount' => $o['amount'],
				'date' => $o['date'], 'hash' => $o['fileHash'], 'signature' => $o['minhash']];
		}
		$me = ['id' => $id, 'created' => $this->now(), 'correspondent' => $doc['correspondent'] ?? null, 'invoiceNo' => $doc['invoiceNo'] ?? null, 'amount' => $doc['amount'] ?? null,
			'date' => $doc['date'] ?? null, 'hash' => $doc['fileHash'] ?? null, 'signature' => $doc['minhash'] ?? null, 'text' => $doc['text'] ?? ''];
		$found = Duplicates::find($me, $others, 0.8);
		return ($found[0]['score'] ?? 0) >= 0.85 ? $found[0] : null;
	}

	/**
	 * Checks a document that is marked as a copy again with the current rules (the text of the saved document is not read again:
	 * its signature and hash are stored). A mark that no longer holds is removed, a different original is taken over.
	 * Returns true when the mark changed.
	 */
	public function recheckDuplicate(string $uid, int $id): bool {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		if (empty($doc['dupOf'])) {
			return false;
		}
		$found = $this->findDuplicate($uid, $id, $doc + ['text' => ''], $id);
		$new = $found === null ? null : (int)$found['id'];
		if ($new === (int)$doc['dupOf']) {
			return false;
		}
		$fields = $doc['fields'];
		if ($found === null) {
			unset($fields['duplicate']);
		} else {
			$fields['duplicate'] = $found;
		}
		$this->store->updateDoc($uid, $id, ['dupOf' => $new, 'fields' => $fields]);
		$this->addLog($uid, $id, 'edit', [['op' => 'fields', 'before' => ['dupOf' => $doc['dupOf']], 'after' => ['dupOf' => $new]]], $this->now());
		return true;
	}

	/** open bills a booking can pay */
	private function openInvoices(string $uid): array {
		$out = [];
		$types = $this->settings->customTypes($uid);
		foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 5000) as $d) {
			if (!$d['paid'] && ($d['amount'] ?? 0) > 0 && in_array(DocTypes::baseType(CustomTypes::annotate($d, $types)), ['invoice', 'tax', 'medical', 'insurance', 'other'], true) && empty($d['dupOf'])) {
				$out[] = ['id' => $d['id'], 'amount' => $d['amount'], 'currency' => $d['currency'] ?? 'EUR', 'invoiceNo' => $d['invoiceNo'], 'correspondent' => $d['correspondent'],
					'iban' => $d['iban'], 'due' => $d['due'], 'date' => $d['date'], 'direction' => 'payable'];
			}
		}
		return $out;
	}

	/**
	 * reads the bookings of a bank statement and matches them with open bills; with $auto the certain ones are marked paid
	 * @return array{bank:?string,iban:?string,transactions:list<array>,matches:list<array>,ambiguous:list<array>,paid:list<array>}
	 */
	public function matchStatement(string $uid, int $statementId, bool $auto = false): array {
		$st = $this->store->getDoc($uid, $statementId) ?? throw new NotFoundException('doc');
		$parsed = BankStatement::parse($this->store->getText($uid, $statementId), $st['date']);
		$r = PaymentMatcher::match($parsed['transactions'], $this->openInvoices($uid));
		$confirmed = [];
		foreach ($r['matches'] as $i => $m) {
			if ($auto && $m['confidence'] === 'high') {
				$this->confirmPayment($uid, (int)$m['invoiceId'], $m['transaction'], $statementId, 'match');
				$confirmed[] = (int)$m['invoiceId'];
				unset($r['matches'][$i]);
			}
		}
		// what this statement paid before (shown as already in place)
		$paid = [];
		foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 5000) as $d) {
			if ($d['paid'] && (int)($d['paidTx']['statementId'] ?? 0) === $statementId) {
				$paid[] = ['invoiceId' => $d['id'], 'transaction' => $d['paidTx'], 'doc' => $this->present($d)];
			}
		}
		$docs = [];
		foreach (array_merge(array_column($r['matches'], 'invoiceId'), ...array_map(fn ($a) => $a['candidates'], $r['ambiguous'])) as $iid) {
			$docs[$iid] = $this->present($this->store->getDoc($uid, (int)$iid));
		}
		$f = $st['fields'];
		$f['statement'] = ['bank' => $parsed['bank'] ?? null, 'iban' => $parsed['iban'] ?? null, 'transactions' => count($parsed['transactions']), 'autoPaid' => $confirmed];
		$this->store->updateDoc($uid, $statementId, ['fields' => $f]);
		return ['bank' => $parsed['bank'] ?? null, 'iban' => $parsed['iban'] ?? null, 'transactions' => $parsed['transactions'], 'matches' => array_values($r['matches']),
			'ambiguous' => $r['ambiguous'], 'paid' => $paid, 'docs' => $docs, 'autoPaid' => $confirmed];
	}

	/** marks a bill as paid by a booking (undoable) */
	public function confirmPayment(string $uid, int $docId, array $tx, int $statementId, string $kind = 'match'): array {
		$d = $this->store->getDoc($uid, $docId) ?? throw new NotFoundException('doc');
		$ref = trim(implode(' · ', array_filter([(string)($tx['reference'] ?? ''), (string)($tx['counterparty'] ?? '')])));
		$set = ['paid' => true, 'paidAt' => (string)($tx['date'] ?? $this->today()), 'paidRef' => mb_substr($ref !== '' ? $ref : (string)($tx['text'] ?? ''), 0, 250),
			'paidTx' => ['date' => $tx['date'] ?? null, 'amount' => $tx['amount'] ?? null, 'counterparty' => $tx['counterparty'] ?? null, 'reference' => $tx['reference'] ?? null,
				'text' => mb_substr((string)($tx['text'] ?? ''), 0, 300), 'statementId' => $statementId], 'reminded' => null];
		$before = ['paid' => $d['paid'], 'paidAt' => $d['paidAt'], 'paidRef' => $d['paidRef'], 'paidTx' => $d['paidTx']];
		$this->store->updateDoc($uid, $docId, $set + ['updated' => $this->now()]);
		$this->addLog($uid, $docId, $kind, [['op' => 'fields', 'before' => $before, 'after' => array_intersect_key($set, $before)]], $this->now());
		return $this->present($this->store->getDoc($uid, $docId));
	}

	/**
	 * keeps the payments the user confirmed in "Paid?" (undoable): dates and amounts only. A part payment leaves the paid mark as it is,
	 * an empty list takes everything back. @param array{state:string,paid:bool,paidAt:?string} $s result of PaidCheck::settle
	 */
	public function recordPayments(string $uid, int $docId, array $s, array $payments, bool $ok): void {
		$d = $this->store->getDoc($uid, $docId) ?? throw new NotFoundException('doc');
		$set = ['paidTx' => $payments === [] ? null : ['payments' => $payments, 'state' => $s['state'], 'ok' => $ok], 'reminded' => null];
		if ($s['state'] !== 'short') {
			$set += ['paid' => $s['paid'], 'paidAt' => $s['paidAt'], 'paidRef' => null];
		}
		$before = array_intersect_key($d, $set);
		unset($before['reminded']);
		$this->store->updateDoc($uid, $docId, $set + ['updated' => $this->now()]);
		$this->addLog($uid, $docId, 'match', [['op' => 'fields', 'before' => $before, 'after' => array_intersect_key($set, $before)]], $this->now());
	}

	/** product, billing period, warranty end and tax category of a document */
	public function insights(string $uid, array $doc, string $text): array {
		$doc = CustomTypes::annotate($doc, $this->settings->customTypes($uid));
		$product = Products::product($text, DocTypes::baseType($doc));
		$rec = $doc + ['product' => $product, 'text' => $text];
		$out = ['product' => $product === null ? null : mb_substr($product, 0, 190), 'period' => Products::period($text), 'warrantyEnd' => null, 'taxCat' => null];
		try {
			$w = Warranty::item($rec, $this->today(), ['legalMonths' => (int)$this->settings->admin('warranty_months')]);
			$out['warrantyEnd'] = $w['end'] ?? null;
		} catch (\Throwable $e) {
			$this->logger->debug('Paperflow warranty: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
		try {
			$t = TaxPackage::categorize($rec, $this->settings->country($uid));
			$out['taxCat'] = $t['key'] ?? null;
		} catch (\Throwable $e) {
			$this->logger->debug('Paperflow tax: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
		return $out;
	}

	/** external AI classification: its fields win over the local guess, rules still override them afterwards */
	private function classifyWithAi(string $uid, string $text, array $a): array {
		$r = $this->ai->classify($uid, $text);
		if ($r === []) {
			return $a;
		}
		$a['ai'] = true;
		if (isset($r['type'])) {
			$a['type'] = $r['type'];
			$a['typeConfidence'] = 0.9;
			$a['typeSource'] = 'ai';
		}
		if (isset($r['correspondent'])) {
			$a['correspondent'] = $r['correspondent'];
			$a['correspondentConfidence'] = 0.9;
			$a['correspondentSource'] = 'ai';
		}
		if (isset($r['date'])) {
			$a['date'] = $r['date'];
			$a['dateConfidence'] = 0.9;
		}
		if (isset($r['amount'])) {
			$a['amount'] = $r['amount'];
			$a['amountConfidence'] = 0.9;
		}
		if (isset($r['currency'])) {
			$a['currency'] = $r['currency'];
		}
		if (isset($r['title']) && ($a['title'] ?? null) === null) {
			$a['title'] = $r['title'];
		}
		if (isset($r['due'])) {
			$kind = in_array($a['type'], ['contract', 'insurance'], true) ? 'cancellation' : 'payment';
			$a['due'] = $r['due'];
			$a['dueKind'] = $kind;
			$a['deadlines'] = array_values(array_filter($a['deadlines'], fn ($d) => ($d['kind'] ?? '') !== $kind));
			$a['deadlines'][] = ['kind' => $kind, 'date' => $r['due'], 'source' => 'ai'];
			usort($a['deadlines'], fn ($x, $y) => strcmp($x['date'], $y['date']));
		}
		$a['confidence'] = round(0.45 * $a['typeConfidence'] + 0.35 * $a['correspondentConfidence'] + 0.2 * ($a['date'] === null ? 0.3 : 0.85), 3);
		return $a;
	}

	private function refineWithAi(string $uid, string $text, array $a): array {
		$r = $this->ai->refine($uid, $text);
		if ($r === []) {
			return $a;
		}
		$a['ai'] = true;
		if (isset($r['type']) && $a['typeConfidence'] < 0.6) {
			$a['type'] = $r['type'];
			$a['typeConfidence'] = 0.7;
			$a['typeSource'] = 'ai';
		}
		if (isset($r['correspondent']) && $a['correspondentConfidence'] < 0.6) {
			$a['correspondent'] = $r['correspondent'];
			$a['correspondentConfidence'] = 0.7;
			$a['correspondentSource'] = 'ai';
		}
		foreach (['date' => 'date', 'amount' => 'amount', 'currency' => 'currency', 'due' => 'due'] as $k => $f) {
			if (($a[$f] ?? null) === null && isset($r[$k])) {
				$a[$f] = $r[$k];
			}
		}
		if ($a['due'] !== null && $a['dueKind'] === null) {
			$a['dueKind'] = 'payment';
		}
		$a['confidence'] = round(0.45 * $a['typeConfidence'] + 0.35 * $a['correspondentConfidence'] + 0.2 * ($a['date'] === null ? 0.3 : 0.85), 3);
		return $a;
	}

	// ---- filing ------------------------------------------------------------------------------------------------

	private function filingYear(array $doc): string {
		return date('Y', $doc['created'] ?: $this->now());
	}

	/**
	 * renames, moves, tags and schedules a document according to the patterns (or the folder/name of a rule).
	 * $kind: auto | accept | refile
	 */
	public function file(string $uid, int $id, string $kind = 'accept', array $entries = []): array {
		$doc = $this->store->getDoc($uid, $id);
		if ($doc === null) {
			throw new NotFoundException('doc');
		}
		$node = $this->nodeById($uid, $doc['fileId']);
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		$lang = $this->settings->lang($uid);
		$before = $this->snapshot($doc);
		$f = $doc['fields'];
		$namePattern = !empty($f['ruleName']) ? $f['ruleName'] : $this->settings->namePattern($uid);
		[$folderRel, $pdoc] = $this->filingFolder($uid, $doc, $lang);
		$customTypes = $this->settings->customTypes($uid);
		$ext = pathinfo($node->getName(), PATHINFO_EXTENSION);
		$name = Pattern::fileName($namePattern, $pdoc, $lang, $ext);
		$created = [];
		$target = $this->ensureFolder($uid, $folderRel, $created);
		foreach ($created as $p) {
			$entries[] = ['op' => 'mkdir', 'path' => $p];
		}
		$from = $this->rel($uid, $node);
		$same = $node->getParent()->getId() === $target->getId() && $node->getName() === $name;
		if (!$same) {
			$name = Pattern::unique($name, fn ($n) => $target->nodeExists($n) && !($node->getParent()->getId() === $target->getId() && $n === $node->getName()));
			$node = $node->move($target->getPath() . '/' . $name);
			$entries[] = ['op' => 'move', 'from' => $from, 'to' => $this->rel($uid, $node), 'fileId' => $doc['fileId']];
		}
		$tagNames = $doc['tags'];
		if ($this->settings->get($uid, 'type_tag') === '1' && $doc['type'] !== 'other') {
			$tagNames[] = CustomTypes::label($doc['type'], $customTypes, $lang);
		}
		foreach (array_unique($tagNames) as $t) {
			$tid = $this->tags->assign($doc['fileId'], $t);
			if ($tid !== null) {
				$entries[] = ['op' => 'tag', 'tag' => $t, 'tagId' => $tid];
			}
		}
		$upd = ['status' => 'filed', 'name' => $node->getName(), 'path' => $this->rel($uid, $node), 'filedAt' => $this->now(), 'updated' => $this->now()];
		if (!empty($doc['due']) && $this->settings->get($uid, 'calendar') === '1') {
			$uri = $this->calendar->put($uid, $doc, $lang, (int)$this->settings->get($uid, 'remind_days'), $this->link($id));
			if ($uri !== null) {
				$upd['calUri'] = $uri;
				if ($doc['calUri'] !== $uri) {
					$entries[] = ['op' => 'calendar', 'uri' => $uri];
				}
			}
		}
		$entries[] = ['op' => 'status', 'before' => $doc['status'], 'after' => 'filed'];
		$this->store->updateDoc($uid, $id, $upd);
		// learn from the confirmed document (into the memory of its scope; the scope counts always live in the personal one)
		$text = $this->store->getText($uid, $id);
		$mem = $this->memory($uid, $doc['spaceId'] ?? null);
		$train = $kind !== 'auto' || ($doc['learned']['trained'] ?? false) === true;
		$snap = $before + ['trained' => $train];
		$after = $snap + ['detectedCorrespondent' => $doc['fields']['suggestion']['correspondent'] ?? null];
		$mem = Learner::learn($mem, $text, $doc['learned'], $after, $this->ownIbans($mem), $train);
		$this->store->saveMemory($uid, $mem, $this->now(), $doc['spaceId'] ?? null);
		$this->scopeAdjust($uid, $doc['learned'], -1);
		$this->scopeAdjust($uid, $snap, 1);
		$this->store->updateDoc($uid, $id, ['learned' => $snap]);
		$entries[] = ['op' => 'learn', 'before' => $doc['learned'], 'after' => $snap];
		$this->addLog($uid, $id, $kind === 'auto' ? 'file' : $kind, $entries, $this->now());
		return $this->present($this->store->getDoc($uid, $id));
	}

	/** @return array{0:string,1:array} the folder a document belongs to today, and the values the patterns are filled with */
	private function filingFolder(string $uid, array $doc, string $lang): array {
		$f = $doc['fields'];
		$folderPattern = !empty($f['ruleFolder']) ? $f['ruleFolder'] : $this->settings->folderPattern($uid);
		// subject: shortened subject line found at analysis; paid: marked paid/done right now (the name is computed once, at filing); subcategory: set by the user or the type settings
		$pdoc = $doc + ['title' => $f['title'] ?? null, 'subject' => $f['subject'] ?? null, 'subcategory' => $doc['subcategory'] ?? ($f['subcategory'] ?? ''), 'fallbackYear' => $this->filingYear($doc)];
		$customTypes = $this->settings->customTypes($uid);
		$pdoc['typeLabel'] = CustomTypes::label($doc['type'], $customTypes, $lang, false); // the name of one of the user's own types
		$pdoc['typeFolder'] = CustomTypes::folderName($doc['type'], $customTypes); // its optional folder name (folder patterns only; '' = use the label)
		$spaceFolder = empty($doc['spaceId']) ? null : ($this->settings->spaceFolders($uid)[$doc['spaceId']] ?? null);
		if ($spaceFolder !== null) {
			$folderPattern = SpaceRules::folderPattern($folderPattern, $this->settings->folderPattern($uid), $spaceFolder);
		}
		return [Pattern::folder($folderPattern, $pdoc, $lang), $pdoc];
	}

	/**
	 * Issue #37: the folder pattern was changed, the documents already filed still lie in the old structure. Lists the filed
	 * documents whose file is not in the folder the pattern gives today. Only the folder changes, never the file name.
	 * @return list<array{id:int,from:string,to:string,node:File,doc:array}>
	 */
	private function misplaced(string $uid): array {
		$lang = $this->settings->lang($uid);
		$out = [];
		foreach ($this->store->docs($uid, ['status' => ['filed']], 20000) as $doc) {
			$node = $this->nodeById($uid, $doc['fileId']);
			if (!$node instanceof File) {
				continue;
			}
			$from = $this->rel($uid, $node);
			[$folder] = $this->filingFolder($uid, $doc, $lang);
			$to = '/' . trim($folder, '/');
			if ($to !== '/' && dirname($from) !== $to) {
				$out[] = ['id' => $doc['id'], 'from' => $from, 'to' => $to . '/' . basename($from), 'node' => $node, 'doc' => $doc];
			}
		}
		return $out;
	}

	/** @return array{count:int,sample:list<array{from:string,to:string}>} */
	public function relocatePreview(string $uid): array {
		$all = $this->misplaced($uid);
		return ['count' => count($all), 'sample' => array_map(fn ($m) => ['from' => $m['from'], 'to' => $m['to']], array_slice($all, 0, 6))];
	}

	/**
	 * moves up to $limit of them, removes the folders that became empty, one undo entry for the batch
	 * @return array{moved:int,failed:int,left:int,logId:?int}
	 */
	public function relocate(string $uid, int $limit = 200): array {
		$all = $this->misplaced($uid);
		$batch = array_slice($all, 0, max(1, $limit));
		$logIds = [];
		$docIds = [];
		$old = [];
		$failed = 0;
		foreach ($batch as $m) {
			try {
				$entries = [];
				$created = [];
				$target = $this->ensureFolder($uid, ltrim(dirname($m['to']), '/'), $created);
				foreach ($created as $p) {
					$entries[] = ['op' => 'mkdir', 'path' => $p];
				}
				$name = Pattern::unique(basename($m['from']), fn ($n) => $target->nodeExists($n));
				$node = $m['node']->move($target->getPath() . '/' . $name);
				$path = $this->rel($uid, $node);
				$entries[] = ['op' => 'move', 'from' => $m['from'], 'to' => $path, 'fileId' => $m['doc']['fileId']];
				$this->store->updateDoc($uid, $m['id'], ['name' => $node->getName(), 'path' => $path, 'updated' => $this->now()]);
				$logIds[] = $this->addLog($uid, $m['id'], 'refile', $entries, $this->now());
				$docIds[] = $m['id'];
				$old[dirname($m['from'])] = true;
			} catch (\Throwable $e) {
				$failed++;
				$this->logger->warning('Paperflow: document ' . $m['id'] . ' could not be moved: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		$this->removeEmptied($uid, array_keys($old));
		$logId = $logIds === [] ? null : $this->addLog($uid, 0, 'bulk', [['op' => 'batch', 'what' => 'relocate', 'logIds' => $logIds, 'docIds' => $docIds]], $this->now());
		return ['moved' => count($logIds), 'failed' => $failed, 'left' => count($all) - count($batch), 'logId' => $logId];
	}

	/** the old folders of the moved files, and their parents, as far as they are empty now; a top-level folder or an inbox stays */
	private function removeEmptied(string $uid, array $paths): void {
		$home = $this->userFolder($uid);
		$keep = array_map(fn ($p) => trim((string)$p, '/'), array_merge($this->settings->inboxes($uid), array_values($this->settings->spaceFolders($uid))));
		foreach ($paths as $path) {
			$path = trim((string)$path, '/');
			while (str_contains($path, '/') && !in_array($path, $keep, true)) {
				try {
					$dir = $home->get($path);
					if (!$dir instanceof Folder || $dir->getDirectoryListing() !== []) {
						break;
					}
					$dir->delete();
				} catch (NotFoundException) {
					// already gone, its parent may be empty too
				} catch (\Throwable $e) {
					$this->logger->warning('Paperflow: an empty folder could not be removed: ' . $e->getMessage(), ['app' => 'paperflow']);
					break;
				}
				$path = dirname($path);
			}
		}
	}

	private function snapshot(array $doc): array {
		return ['type' => $doc['type'], 'correspondent' => $doc['correspondent'], 'tags' => $doc['tags'], 'spaceId' => $doc['spaceId'] ?? null];
	}

	public const EDITABLE = ['type', 'correspondent', 'date', 'amount', 'currency', 'invoiceNo', 'iban', 'due', 'dueKind', 'tags', 'paid', 'taxCat', 'product', 'warrantyEnd', 'asn', 'subcategory'];

	/**
	 * validates user input for the editable fields
	 * @param list<string> $customKeys keys of the user's own types (accepted next to the built-in ones)
	 * @return array{0:array,1:list<string>} [values, invalid keys]
	 */
	public static function cleanFields(array $in, array $customKeys = []): array {
		$out = [];
		$bad = [];
		foreach (self::EDITABLE as $k) {
			if (!array_key_exists($k, $in)) {
				continue;
			}
			$v = $in[$k];
			switch ($k) {
				case 'type':
					is_string($v) && (DocTypes::valid($v) || in_array($v, $customKeys, true)) ? $out[$k] = $v : $bad[] = $k;
					break;
				case 'subcategory':
					[$sv, $sok] = CustomTypes::cleanSubcategory($v);
					$sok ? $out[$k] = $sv : $bad[] = $k;
					break;
				case 'taxCat':
					$v === null || $v === '' ? $out[$k] = null : (preg_match('/^[a-z0-9_]{2,32}$/', (string)$v) === 1 ? $out[$k] = (string)$v : $bad[] = $k);
					break;
				case 'date':
				case 'due':
				case 'warrantyEnd':
					if ($v === null || $v === '') {
						$out[$k] = null;
					} elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$v) === 1 && checkdate((int)substr($v, 5, 2), (int)substr($v, 8, 2), (int)substr($v, 0, 4))) {
						$out[$k] = (string)$v;
					} else {
						$bad[] = $k;
					}
					break;
				case 'amount':
					if ($v === null || $v === '') {
						$out[$k] = null;
					} elseif (is_int($v) || (is_string($v) && preg_match('/^-?\d+$/', $v) === 1)) {
						$out[$k] = (int)$v;
					} else {
						$bad[] = $k;
					}
					break;
				case 'currency':
					$v === null || $v === '' ? $out[$k] = null : (preg_match('/^[A-Z]{3}$/', (string)$v) === 1 ? $out[$k] = (string)$v : $bad[] = $k);
					break;
				case 'iban':
					$c = strtoupper((string)preg_replace('/\s+/', '', (string)$v));
					$c === '' ? $out[$k] = null : (Identifiers::ibanValid($c) ? $out[$k] = $c : $bad[] = $k);
					break;
				case 'dueKind':
					$v === null || $v === '' ? $out[$k] = null : (in_array($v, ['payment', 'cancellation', 'end', 'warranty'], true) ? $out[$k] = $v : $bad[] = $k);
					break;
				case 'tags':
					$out[$k] = is_array($v) ? array_values(array_unique(array_filter(array_map(fn ($t) => Tags::clean((string)$t), $v)))) : [];
					break;
				case 'paid':
					$out[$k] = (bool)$v;
					break;
				case 'asn':
					try {
						$out[$k] = Asn::parse($v);
					} catch (\InvalidArgumentException) {
						$bad[] = $k;
					}
					break;
				default:
					$s = trim((string)$v);
					$out[$k] = $s === '' ? null : mb_substr($s, 0, $k === 'invoiceNo' ? 64 : 190);
					if ($k === 'product' && $s === '') {
						$out[$k] = null;
					}
			}
		}
		if (isset($out['due']) && $out['due'] !== null && !isset($out['dueKind']) && !array_key_exists('dueKind', $out)) {
			$out['dueKind'] = 'payment';
		}
		return [$out, $bad];
	}

	/** user edit of the fields; a filed document is renamed/moved again when the name parts changed */
	public function update(string $uid, int $id, array $in): array {
		$doc = $this->store->getDoc($uid, $id);
		if ($doc === null) {
			throw new NotFoundException('doc');
		}
		[$vals, $bad] = self::cleanFields($in, CustomTypes::keys($this->settings->customTypes($uid)));
		if ($bad !== []) {
			throw new \InvalidArgumentException(implode(',', $bad));
		}
		if (($vals['asn'] ?? null) !== null) {
			$owner = $this->store->asnOwner($uid, $vals['asn']);
			if ($owner !== null && $owner !== $id) {
				throw new \InvalidArgumentException('asn_taken');
			}
		}
		$before = [];
		foreach ($vals as $k => $v) {
			$before[$k] = $doc[$k];
		}
		$changed = array_filter($vals, fn ($v, $k) => $doc[$k] !== $v, ARRAY_FILTER_USE_BOTH);
		if (array_key_exists('paid', $changed)) {
			$before['paidAt'] = $doc['paidAt'];
			$before['paidRef'] = $doc['paidRef'];
			$changed['paidAt'] = $changed['paid'] ? $this->today() : null;
			$changed['paidRef'] = $changed['paid'] ? 'manual' : null;
			if (!$changed['paid'] && $doc['paidTx'] !== null) {
				// "not paid" by hand also takes back the booking it was based on
				$before['paidTx'] = $doc['paidTx'];
				$changed['paidTx'] = null;
			}
		}
		if ($changed === []) {
			return $this->present($doc);
		}
		$this->store->updateDoc($uid, $id, $changed + ['updated' => $this->now()]);
		$entries = [['op' => 'fields', 'before' => array_intersect_key($before, $changed), 'after' => $changed]];
		if ($doc['status'] === 'filed') {
			// tags on the file follow the edit
			if (isset($changed['tags'])) {
				foreach (array_diff($changed['tags'], $doc['tags']) as $t) {
					if (($tid = $this->tags->assign($doc['fileId'], $t)) !== null) {
						$entries[] = ['op' => 'tag', 'tag' => $t, 'tagId' => $tid];
					}
				}
				foreach (array_diff($doc['tags'], $changed['tags']) as $t) {
					if ($this->tags->unassign($doc['fileId'], null, $t)) {
						$entries[] = ['op' => 'untag', 'tag' => $t];
					}
				}
			}
			if (array_key_exists('due', $changed) || array_key_exists('paid', $changed)) {
				$this->store->updateDoc($uid, $id, ['reminded' => null]);
			}
		}
		$learnKeys = array_intersect(array_keys($changed), ['type', 'correspondent', 'tags']);
		if ($doc['status'] === 'filed') {
			$parts = array_intersect(array_keys($changed), ['type', 'correspondent', 'date', 'amount', 'currency', 'invoiceNo', 'tags', 'subcategory']);
			if ($parts !== []) {
				// one batch: the edit and the new name/folder are undone together
				return $this->file($uid, $id, 'edit', $entries);
			}
		}
		$this->addLog($uid, $id, 'edit', $entries, $this->now());
		if ($doc['status'] === 'filed' && $learnKeys !== []) {
			$this->relearn($uid, $id);
		}
		return $this->present($this->store->getDoc($uid, $id));
	}

	private function relearn(string $uid, int $id): void {
		$doc = $this->store->getDoc($uid, $id);
		$snap = $this->snapshot($doc) + ['trained' => true];
		$mem = Learner::learn($this->memory($uid, $doc['spaceId'] ?? null), $this->store->getText($uid, $id), $doc['learned'], $snap);
		$this->store->saveMemory($uid, $mem, $this->now(), $doc['spaceId'] ?? null);
		$this->scopeAdjust($uid, $doc['learned'], -1);
		$this->scopeAdjust($uid, $snap, 1);
		$this->store->updateDoc($uid, $id, ['learned' => $snap]);
	}

	public function accept(string $uid, int $id, array $in): array {
		if ($in !== []) {
			$this->update($uid, $id, $in);
		}
		return $this->file($uid, $id, 'accept');
	}

	/**
	 * "No document": Paperflow lets go of it. A file that still waits in an inbox moves to Paperflow/Removed, so the inbox is
	 * empty afterwards (issue #31); files in the archive or in watched folders stay where they are. Undo brings it back.
	 */
	public function ignore(string $uid, int $id): array {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		$logId = $this->dismiss($uid, $doc, $doc['status']);
		return $this->present($this->store->getDoc($uid, $id)) + ['logId' => $logId];
	}

	/** dismissed documents that older versions left lying in the inbox are moved out once @return int how many */
	public function sweepDismissed(string $uid): int {
		$dirs = $this->ownInboxes($uid);
		$n = 0;
		foreach ($this->store->docs($uid, ['status' => ['ignored']], 5000) as $d) {
			if (!in_array(ltrim(dirname('/' . ltrim($d['path'], '/')), '/'), $dirs, true)) {
				continue;
			}
			try {
				$this->dismiss($uid, $d, 'review');
				$n++;
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow: a dismissed file stays in the inbox: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		return $n;
	}

	/** the inboxes that are Paperflow's own (not the user's watched folders) @return list<string> */
	private function ownInboxes(string $uid): array {
		return array_merge([$this->settings->inbox($uid)], array_map(fn (string $f) => $f . '/Inbox', array_values($this->settings->spaceFolders($uid))));
	}

	/** @return int the log id */
	private function dismiss(string $uid, array $doc, string $before): int {
		$entries = [];
		$upd = ['status' => 'ignored', 'updated' => $this->now()];
		$node = $this->nodeById($uid, $doc['fileId']);
		if ($node instanceof File && in_array(ltrim(dirname($this->rel($uid, $node)), '/'), $this->ownInboxes($uid), true)) {
			$created = [];
			$dir = $this->ensureFolder($uid, self::REMOVED, $created);
			foreach ($created as $p) {
				$entries[] = ['op' => 'mkdir', 'path' => $p];
			}
			$from = $this->rel($uid, $node);
			$name = Pattern::unique($node->getName(), fn ($n) => $dir->nodeExists($n));
			$node = $node->move($dir->getPath() . '/' . $name);
			$entries[] = ['op' => 'move', 'from' => $from, 'to' => $this->rel($uid, $node), 'fileId' => $doc['fileId']];
			$upd['name'] = $node->getName();
			$upd['path'] = $this->rel($uid, $node);
			$upd['fields'] = $doc['fields'] + ['retiredFrom' => $from];
			$entries[] = ['op' => 'fields', 'before' => ['fields' => $doc['fields']], 'after' => ['fields' => $upd['fields']]];
		}
		$entries[] = ['op' => 'status', 'before' => $before, 'after' => 'ignored'];
		$this->store->updateDoc($uid, $doc['id'], $upd);
		return $this->addLog($uid, $doc['id'], 'ignore', $entries, $this->now());
	}

	/**
	 * Moves an own document into a shared space (or back, with null). The file follows, and the old history goes: it holds
	 * the old paths and undoing it would take the file out of its new place again.
	 */
	public function setSpace(string $uid, int $id, ?int $spaceId): array {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		$folders = $this->settings->spaceFolders($uid);
		if ($spaceId !== null && !isset($folders[$spaceId])) {
			throw new NotFoundException('space');
		}
		if ($doc['spaceId'] === $spaceId) {
			return $this->present($doc);
		}
		$node = $this->nodeById($uid, $doc['fileId']);
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		$fields = $doc['fields'];
		unset($fields['duplicate']);
		$this->store->updateDoc($uid, $id, ['spaceId' => $spaceId, 'dupOf' => null, 'fields' => $fields, 'updated' => $this->now()]);
		try {
			if ($doc['status'] === 'filed') {
				$this->file($uid, $id, 'refile');
			} elseif (in_array($doc['status'], ['review', 'error'], true)) {
				$dir = $this->ensureFolder($uid, $spaceId === null ? $this->settings->inbox($uid) : $folders[$spaceId] . '/Inbox');
				if ($node->getParent()->getId() !== $dir->getId()) {
					$name = Pattern::unique($node->getName(), fn ($n) => $dir->nodeExists($n));
					$node = $node->move($dir->getPath() . '/' . $name);
					$this->store->updateDoc($uid, $id, ['name' => $node->getName(), 'path' => $this->rel($uid, $node)]);
				}
			}
		} catch (\Throwable $e) {
			$this->store->updateDoc($uid, $id, ['spaceId' => $doc['spaceId']]);
			throw $e;
		}
		if ($doc['status'] !== 'filed' && $doc['learned'] !== null) {
			// a manual move is the strongest signal where a sender belongs; filed documents relearn inside file() above
			$this->scopeAdjust($uid, $doc['learned'], -1);
			$learned = $doc['learned'] + ['spaceId' => $spaceId];
			$this->store->updateDoc($uid, $id, ['learned' => $learned]);
			$this->scopeAdjust($uid, $learned, 1);
		}
		$this->store->deleteLogs($uid, $id);
		// copies that stayed behind in the old scope must not keep naming a document that left it
		foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 5000) as $o) {
			if (($o['dupOf'] ?? null) === $id && ($o['spaceId'] ?? null) !== null && $o['spaceId'] !== $spaceId) {
				$fields = $o['fields'];
				unset($fields['duplicate']);
				$this->store->updateDoc($uid, $o['id'], ['dupOf' => null, 'fields' => $fields]);
			}
		}
		return $this->present($this->store->getDoc($uid, $id));
	}

	public function reprocess(string $uid, int $id): ?array {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		$node = $this->nodeById($uid, $doc['fileId']);
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		if ($doc['learned'] !== null) {
			$mem = Learner::forget($this->memory($uid, $doc['spaceId'] ?? null), $this->store->getText($uid, $id), $doc['learned']);
			$this->store->saveMemory($uid, $mem, $this->now(), $doc['spaceId'] ?? null);
			$this->scopeAdjust($uid, $doc['learned'], -1);
			$this->store->updateDoc($uid, $id, ['learned' => null]);
		}
		$doc['learned'] = null;
		return $this->processFile($uid, $node, $doc);
	}

	// ---- undo --------------------------------------------------------------------------------------------------

	/** @return array{doc:?array,problems:list<array>,steps:int} */
	public function undo(string $uid, int $logId): array {
		$log = $this->store->getLog($uid, $logId);
		if ($log === null || $log['undone'] !== null) {
			throw new NotFoundException('log');
		}
		if ($log['kind'] === 'bulk') {
			return $this->undoBulk($uid, $log);
		}
		$doc = $this->store->getDoc($uid, $log['docId']);
		$home = $this->userFolder($uid);
		$partProblems = [];
		foreach ($log['entries'] as $e) {
			if (($e['op'] ?? '') !== 'split_parts') {
				continue;
			}
			foreach ((array)$e['fileIds'] as $fid) {
				try {
					$pd = $this->store->byFileId($uid, (int)$fid);
					$pn = $this->nodeById($uid, (int)$fid);
					if ($pn instanceof File) {
						$pn->delete();
					}
					if ($pd !== null) {
						$this->store->deleteDoc($uid, $pd['id']);
						$this->deleteThumb($pd['id']);
					}
				} catch (\Throwable $x) {
					$partProblems[] = ['op' => 'split_parts', 'reason' => $x->getMessage()];
				}
			}
		}
		$caseSteps = 0;
		foreach ($log['entries'] as $e) {
			if (($e['op'] ?? '') !== 'case_assign') {
				continue;
			}
			try {
				if (!empty($e['itemId'])) {
					$this->caseStore->deleteItem($uid, (int)$e['caseId'], (int)$e['itemId']);
				}
				if (!empty($e['addedDoc'])) {
					$this->caseStore->removeDoc($uid, (int)$e['caseId'], (int)$e['docId']);
				}
				$caseSteps++;
			} catch (\Throwable $x) {
				$partProblems[] = ['op' => 'case_assign', 'reason' => $x->getMessage()];
			}
		}
		$plan = UndoPlanner::plan($log['entries'], fn (string $p) => $home->nodeExists(ltrim($p, '/')));
		$upd = [];
		foreach ($plan['steps'] as $s) {
			try {
				switch ($s['op']) {
					case 'move':
						$n = $home->get(ltrim($s['from'], '/'));
						$parent = dirname($s['to']);
						$dest = $this->ensureFolder($uid, ltrim($parent, '/'));
						$n = $n->move($dest->getPath() . '/' . basename($s['to']));
						$upd['name'] = $n->getName();
						$upd['path'] = $this->rel($uid, $n);
						break;
					case 'untag':
						$this->tags->unassign((int)$doc['fileId'], $s['tagId'] ?? null, (string)$s['tag']);
						break;
					case 'tag':
						$this->tags->assign((int)$doc['fileId'], (string)$s['tag']);
						break;
					case 'fields':
						foreach ($s['set'] as $k => $v) {
							$upd[$k] = $v;
						}
						break;
					case 'status':
						$upd['status'] = $s['set'] === 'filed' ? 'filed' : ($s['set'] === 'processing' ? 'review' : $s['set']);
						if ($upd['status'] !== 'filed') {
							$upd['filedAt'] = null;
						}
						break;
					case 'rmdir':
						$n = $home->get(ltrim($s['path'], '/'));
						if ($n instanceof Folder && $n->getDirectoryListing() === []) {
							$n->delete();
						}
						break;
					case 'calendar_delete':
						$this->calendar->delete($uid, (string)$s['uri']);
						$upd['calUri'] = null;
						break;
				}
			} catch (\Throwable $e) {
				$plan['problems'][] = ['op' => $s['op'], 'reason' => $e->getMessage()];
			}
		}
		// what was learned with this batch is forgotten again
		foreach ($log['entries'] as $e) {
			if (($e['op'] ?? '') === 'learn' && $doc !== null) {
				$text = $this->store->getText($uid, $doc['id']);
				$mem = $this->memory($uid, $doc['spaceId'] ?? null);
				if (!empty($e['after'])) {
					$mem = Learner::forget($mem, $text, $e['after']);
				}
				if (!empty($e['before'])) {
					$mem = Learner::learn($mem, $text, null, $e['before'], [], ($e['before']['trained'] ?? true) === true);
				}
				$this->store->saveMemory($uid, $mem, $this->now(), $doc['spaceId'] ?? null);
				$this->scopeAdjust($uid, $e['after'] ?? null, -1);
				$this->scopeAdjust($uid, $e['before'] ?? null, 1);
				$upd['learned'] = $e['before'];
			}
		}
		if ($doc !== null && $upd !== []) {
			$upd['updated'] = $this->now();
			$this->store->updateDoc($uid, $doc['id'], $upd);
		}
		$plan['problems'] = array_merge($plan['problems'], $partProblems);
		$this->store->markUndone($uid, $logId, $this->now());
		return ['doc' => $doc === null ? null : $this->present($this->store->getDoc($uid, $doc['id'])), 'problems' => $plan['problems'], 'steps' => count($plan['steps']) + $caseSteps];
	}

	/** one entry that undoes a whole batch: every per-document log it was made of, newest first */
	private function undoBulk(string $uid, array $log): array {
		$ids = [];
		foreach ($log['entries'] as $e) {
			foreach ((array)($e['logIds'] ?? []) as $i) {
				$ids[] = (int)$i;
			}
		}
		$problems = [];
		$steps = 0;
		$done = 0;
		foreach (array_reverse($ids) as $i) {
			try {
				$r = $this->undo($uid, $i);
				$steps += $r['steps'];
				$done++;
				$problems = array_merge($problems, $r['problems']);
			} catch (NotFoundException) {
				// already undone one by one, or gone
			}
		}
		$this->store->markUndone($uid, (int)$log['id'], $this->now());
		return ['doc' => null, 'problems' => $problems, 'steps' => $steps, 'bulk' => true, 'undone' => $done, 'total' => count($ids)];
	}

	/**
	 * Stack Splitter: cuts the PDF of a document into parts that land in the inbox (and are processed one by one); the original moves
	 * to "Paperflow/Originals" and the whole step is one undoable log entry.
	 * @param list<array{from:int,to:int}> $ranges page ranges (1-based, inclusive); pages outside the ranges (separator sheets) are dropped
	 * @return array{parts:list<string>,logId:int}|null null when the file cannot be cut
	 */
	public function splitStack(string $uid, int $docId, array $ranges, bool $auto = false): ?array {
		$doc = $this->store->getDoc($uid, $docId) ?? throw new NotFoundException('doc');
		$node = $this->nodeById($uid, $doc['fileId']);
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		$tmp = null;
		$parts = [];
		try {
			$local = $node->getStorage()->getLocalFile($node->getInternalPath());
			if (!is_string($local) || !is_file($local)) {
				$tmp = tempnam(sys_get_temp_dir(), 'pfsrc');
				file_put_contents($tmp, $node->fopen('r'));
				$local = $tmp;
			}
			$pages = $this->stacks->pages($local);
			if ($pages === null || !Stacks::validRanges($ranges, count($pages))) {
				if ($auto) {
					return null;
				}
				throw new \InvalidArgumentException('ranges');
			}
			$plan = StackSplit::plan(['documents' => $ranges], $node->getName());
			$files = $this->stacks->cut($local, $ranges);
			// the parts of a shared scan stay shared
			$shared = empty($doc['spaceId']) ? null : ($this->settings->spaceFolders($uid)[$doc['spaceId']] ?? null);
			$inbox = $shared !== null ? $this->ensureFolder($uid, $shared . '/Inbox') : $this->ensureInbox($uid);
			$entries = [];
			$ids = [];
			$names = [];
			foreach ($files as $i => $f) {
				$name = Pattern::unique($plan['parts'][$i]['name'] . ($plan['ext'] !== '' ? $plan['ext'] : '.pdf'), fn ($n) => $inbox->nodeExists($n));
				$nf = $inbox->newFile($name, (string)file_get_contents($f));
				@unlink($f);
				$ids[] = (int)$nf->getId();
				$names[] = $name;
			}
			$created = [];
			$orig = $this->ensureFolder($uid, Stacks::ORIGINALS, $created);
			foreach ($created as $p) {
				$entries[] = ['op' => 'mkdir', 'path' => $p];
			}
			$from = $this->rel($uid, $node);
			$oname = Pattern::unique($node->getName(), fn ($n) => $orig->nodeExists($n));
			$node = $node->move($orig->getPath() . '/' . $oname);
			$entries[] = ['op' => 'move', 'from' => $from, 'to' => $this->rel($uid, $node), 'fileId' => $doc['fileId']];
			$entries[] = ['op' => 'split_parts', 'fileIds' => $ids, 'names' => $names];
			$entries[] = ['op' => 'status', 'before' => $doc['status'] === 'processing' ? 'review' : $doc['status'], 'after' => 'ignored'];
			$old = $doc['fields'];
			$new = $old;
			unset($new['stack']);
			$new['splitInto'] = $ids;
			$this->store->updateDoc($uid, $docId, ['status' => 'ignored', 'name' => $node->getName(), 'path' => $this->rel($uid, $node), 'fields' => $new, 'updated' => $this->now()]);
			$entries[] = ['op' => 'fields', 'before' => ['fields' => $old], 'after' => ['fields' => $new]];
			$logId = $this->addLog($uid, $docId, 'split', $entries, $this->now());
			return ['parts' => $names, 'logId' => $logId, 'count' => count($names)];
		} finally {
			if ($tmp !== null) {
				@unlink($tmp);
			}
		}
	}

	/** the user wants this PDF kept as one document: the proposal is not made again */
	public function keepTogether(string $uid, int $docId): array {
		$doc = $this->store->getDoc($uid, $docId) ?? throw new NotFoundException('doc');
		$f = $doc['fields'];
		unset($f['stack']);
		$f['stackKept'] = true;
		$this->store->updateDoc($uid, $docId, ['fields' => $f]);
		return $this->present($this->store->getDoc($uid, $docId));
	}

	/**
	 * A document that may leave the archive (Retention Advisor): its file moves to a "Removed" folder, which keeps it recoverable;
	 * the undo of the logged batch moves it back. Nothing is deleted here: emptyRemoved() sends the files to the Nextcloud trash.
	 * @return array{id:int,path:string,logId:int}
	 */
	public function retire(string $uid, int $id, string $folder): array {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		$node = $this->nodeById($uid, $doc['fileId']);
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		$entries = [];
		$created = [];
		$dir = $this->ensureFolder($uid, Settings::cleanPath($folder), $created);
		foreach ($created as $p) {
			$entries[] = ['op' => 'mkdir', 'path' => $p];
		}
		$from = $this->rel($uid, $node);
		$name = Pattern::unique($node->getName(), fn ($n) => $dir->nodeExists($n));
		$node = $node->move($dir->getPath() . '/' . $name);
		$entries[] = ['op' => 'move', 'from' => $from, 'to' => $this->rel($uid, $node), 'fileId' => $doc['fileId']];
		$old = $doc['fields'];
		$new = $old;
		$new['retiredFrom'] = $from;
		$entries[] = ['op' => 'fields', 'before' => ['fields' => $old], 'after' => ['fields' => $new]];
		$entries[] = ['op' => 'status', 'before' => $doc['status'], 'after' => 'ignored'];
		$this->store->updateDoc($uid, $id, ['status' => 'ignored', 'name' => $node->getName(), 'path' => $this->rel($uid, $node), 'fields' => $new, 'updated' => $this->now()]);
		$logId = $this->addLog($uid, $id, 'remove', $entries, $this->now());
		return ['id' => $id, 'path' => $this->rel($uid, $node), 'logId' => $logId];
	}

	/** the files in the "Removed" folder go to the Nextcloud trash and leave Paperflow for good @return int how many */
	public function emptyRemoved(string $uid): int {
		$n = 0;
		foreach ($this->store->docs($uid, ['status' => ['ignored']], 5000) as $d) {
			if (empty($d['fields']['retiredFrom'])) {
				continue;
			}
			$node = $this->nodeById($uid, $d['fileId']);
			try {
				if ($node instanceof File) {
					$node->delete();
				}
				$this->store->deleteDoc($uid, $d['id']);
				$this->deleteThumb($d['id']);
				$n++;
			} catch (\Throwable $e) {
				$this->logger->warning('Paperflow: could not remove ' . $d['id'] . ': ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		return $n;
	}

	/** moves a filed document into a folder of the user's choice (kept for later edits) */
	public function moveTo(string $uid, int $id, string $folder): array {
		$doc = $this->store->getDoc($uid, $id) ?? throw new NotFoundException('doc');
		$clean = Settings::cleanPath($folder);
		if ($clean === '') {
			throw new \InvalidArgumentException('folder');
		}
		$oldFields = $doc['fields'];
		$newFields = $oldFields;
		$newFields['ruleFolder'] = $clean;
		$this->store->updateDoc($uid, $id, ['fields' => $newFields]);
		$r = $this->file($uid, $id, 'refile', [['op' => 'fields', 'before' => ['fields' => $oldFields], 'after' => ['fields' => $newFields]]]);
		return $r;
	}

	/** the file of a document is no longer needed in Paperflow (the file itself stays where it is) */
	public function lastLogId(string $uid, int $docId): int {
		return (int)($this->store->logs($uid, $docId, 1)[0]['id'] ?? 0);
	}

	// ---- presentation ------------------------------------------------------------------------------------------

	public function link(int $id): string {
		return $this->urls->linkToRouteAbsolute('paperflow.page.index') . '#doc/' . $id;
	}

	public function present(?array $doc): ?array {
		if ($doc === null) {
			return null;
		}
		unset($doc['learned'], $doc['minhash']);
		$f = $doc['fields'];
		$doc['thumbUrl'] = !empty($f['thumb']) ? $this->urls->linkToRoute('paperflow.api.thumb', ['id' => $doc['id']]) . '?v=' . $doc['updated'] : null;
		$doc['viewUrl'] = $this->urls->linkToRoute('paperflow.api.file', ['id' => $doc['id']]);
		$doc['deadlines'] = $f['deadlines'] ?? [];
		$doc['urgency'] = !empty($doc['due']) ? Deadlines::urgency($doc['due'], $this->today()) : null;
		unset($doc['fields']['typeScores']);
		if ($doc['status'] === 'review') {
			$doc['fallbackYear'] = $this->filingYear($doc);
		} else {
			unset($doc['fields']['ruleFolder'], $doc['fields']['ruleName']);
		}
		return $doc;
	}

	private function thumbFolder(): \OCP\Files\SimpleFS\ISimpleFolder {
		try {
			return $this->appData->getFolder('thumbs');
		} catch (NotFoundException) {
			return $this->appData->newFolder('thumbs');
		}
	}

	private function saveThumb(int $id, string $jpeg): void {
		try {
			$this->thumbFolder()->newFile($id . '.jpg', $jpeg);
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow: thumbnail not stored: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
	}

	public function thumb(string $uid, int $id): ?string {
		if ($this->store->getDoc($uid, $id) === null) {
			return null;
		}
		try {
			return $this->thumbFolder()->getFile($id . '.jpg')->getContent();
		} catch (\Throwable) {
			return null;
		}
	}

	/** the stored file of a document of this user, for the in-app viewer (null if the document or file is gone) */
	public function documentFile(string $uid, int $id): ?File {
		$d = $this->store->getDoc($uid, $id);
		if ($d === null || empty($d['fileId'])) {
			return null;
		}
		$n = $this->nodeById($uid, (int)$d['fileId']);
		return $n instanceof File ? $n : null;
	}

	public static function pdfRevision(File $file): string {
		return hash('sha256', $file->getId() . ':' . $file->getEtag());
	}

	public function pdfEvidence(int $id, File $file, string $revision): array {
		try {
			$stored = json_decode($this->thumbFolder()->getFile($id . '-pdf-evidence.json')->getContent(), true, 512, JSON_THROW_ON_ERROR);
			if (($stored['revision'] ?? null) === $revision) {
				return $stored;
			}
		} catch (NotFoundException | \JsonException) {
		}
		$pages = [];
		if ($file->getSize() <= (int)$this->settings->admin('max_mb') * 1024 * 1024) {
			$tmp = tempnam(sys_get_temp_dir(), 'pf-evidence-');
			if ($tmp === false) {
				throw new \RuntimeException('evidence_temp');
			}
			$stream = $file->fopen('r');
			try {
				if (is_resource($stream) && file_put_contents($tmp, $stream) === $file->getSize()) {
					$pages = $this->extractor->pdfEvidence($tmp, max(1, (int)$this->settings->admin('max_pages')));
				}
			} finally {
				if (is_resource($stream)) {
					fclose($stream);
				}
				unlink($tmp);
			}
		}
		return ['revision' => $revision, 'source' => 'server', 'pages' => $pages];
	}

	public function savePdfEvidence(int $id, File $file, string $revision, array $pages, bool $partial): array {
		$limits = $this->settings->ocrLimits(true);
		if ($file->getSize() > $limits['maxBytes']) {
			throw new \InvalidArgumentException('size');
		}
		$pages = PdfEvidence::browserPages($pages, $limits['maxPages']);
		$data = ['revision' => $revision, 'source' => 'browser', 'pages' => $pages, 'partial' => $partial];
		$folder = $this->thumbFolder();
		$name = $id . '-pdf-evidence.json';
		$json = json_encode($data, JSON_THROW_ON_ERROR);
		try {
			$folder->getFile($name)->putContent($json);
		} catch (NotFoundException) {
			$folder->newFile($name, $json);
		}
		return $data;
	}

	/** moves the file of a document to the Nextcloud trash (factory reset); 'trashed', 'missing' (already gone) or 'failed' */
	public function trashFile(string $uid, int $fileId): string {
		$node = $this->nodeById($uid, $fileId);
		if ($node === null) {
			return 'missing';
		}
		try {
			$node->delete();
			return 'trashed';
		} catch (\Throwable $e) {
			$this->logger->warning('Paperflow: a file could not be removed: ' . $e->getMessage(), ['app' => 'paperflow']);
			return 'failed';
		}
	}

	/** removes the folders Paperflow made that are empty now (factory reset, issue #35) @param list<string> $made from the log @param list<string> $paths of the documents @return int how many */
	public function clearFolders(string $uid, array $made, array $paths = []): int {
		$home = $this->userFolder($uid);
		$n = 0;
		foreach (Reset::folders(array_merge($made, Reset::archiveFolders($paths, $this->settings->folderPattern($uid))), $this->settings->inboxes($uid), array_values($this->settings->spaceFolders($uid))) as $path) {
			try {
				$dir = $home->get($path);
				if ($dir instanceof Folder && $dir->getDirectoryListing() === []) {
					$dir->delete();
					$n++;
				}
			} catch (NotFoundException) {
				// already gone
			} catch (\Throwable $e) {
				$this->logger->warning('Paperflow: an empty folder could not be removed: ' . $e->getMessage(), ['app' => 'paperflow']);
			}
		}
		return $n;
	}

	public function deleteThumb(int $id): void {
		foreach ([$id . '.jpg', $id . '-pdf-evidence.json'] as $name) {
			try {
				$this->thumbFolder()->getFile($name)->delete();
			} catch (\Throwable) {
			}
		}
	}
}
