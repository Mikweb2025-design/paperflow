<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\OcrResult;
use OCP\IConfig;
use OCP\BackgroundJob\IJobList;
use OCP\Files\IRootFolder;

/** Owns staging/attempts and the one-way, idempotent transfer into the inbox. */
class OcrImports {
	private OcrWorkspace $workspace;
	public function __construct(IConfig $config, private Settings $settings, private ModuleRegistry $modules, private ServerOcr $server, private ToolBox $tools, private IJobList $jobs, private IRootFolder $files, private Processor $processor) {
		$this->workspace = new OcrWorkspace($config->getSystemValue('datadirectory') . '/appdata_' . $config->getSystemValue('instanceid') . '/paperflow_ocr', function (array $d): void {
			// Recover an interrupted commit without touching a candidate already moved into filing.
			if (($d['status'] ?? '') !== 'committing' || empty($d['owner'])) { return; }
			$folder = $this->files->getUserFolder($d['owner']);
			// the staging folder moved inside "Paperflow" in 0.14.3: look in both places
			foreach ([Processor::IMPORTS, '.paperflow-imports'] as $stagingDir) {
				$pending = $stagingDir . '/' . $d['id'] . '.pending';
				if (!$folder->nodeExists($pending)) { continue; }
				$node = $folder->get($pending);
				if (isset($d['fileId']) && $node->getId() !== $d['fileId']) { throw new \RuntimeException('staging_identity'); }
				foreach ([Stacks::ORIGINALS, 'Paperflow Originals'] as $originalsDir) {
					$source = $originalsDir . '/' . $d['id'] . '-' . $d['name'];
					if ($folder->nodeExists($source)) { $folder->get($source)->delete(); }
				}
				$node->delete();
			}
		});
	}
	public function capabilities(string $uid, string $language, bool $direct = false): array {
		if (!in_array($language, ['deu', 'eng'], true)) { throw new \InvalidArgumentException('language'); }
		$mode = $this->settings->ocrImportMode();
		$browserLanguage = $this->settings->browserOcrLanguage();
		$serverLanguage = $direct ? $this->tools->langArg() : $language;
		return ['server' => $this->server->capabilities($serverLanguage, upload: true), 'browser' => ['available' => $this->modules->enabled($uid, 'browser_ocr'), 'language' => $browserLanguage] + $this->settings->ocrLimits(true), 'preferred' => $mode, 'importMode' => $mode];
	}
	public function cleanup(): void { $this->workspace->cleanup(); }
	public function create(string $uid, string $path, string $name, string $language, bool $direct = false): array {
		$cap = $this->capabilities($uid, $language, $direct);
		$mode = $direct ? $cap['importMode'] : '';
		if ($direct && $mode === 'none') { throw new \DomainException('ocr_disabled'); }
		if ($direct) { $language = $mode === 'server' ? $this->tools->langArg() : $cap['browser']['language']; }
		if (!preg_match('/\.(pdf|jpe?g|png)$/i', $name) || preg_match('/[\/\\\\\x00-\x1f]/', $name) || strlen($name) > 180 || !is_file($path) || filesize($path) > $cap['browser']['maxBytes'] || filesize($path) < 1) { throw new \InvalidArgumentException('file'); }
		$pdf = preg_match('/\.pdf$/i', $name) === 1;
		if (!$pdf && !@getimagesize($path)) { throw new \InvalidArgumentException('image'); }
		$before = $pdf ? PdfTextLayer::inspect($path, $cap['browser']['maxPages']) : ['pages' => 1, 'pageResults' => [['page' => 1, 'text' => '', 'needsOcr' => true]]];
		if ($before['pages'] > $cap['browser']['maxPages']) { throw new \InvalidArgumentException('too_many'); }
		$data = $this->workspace->create($uid, ['name' => $name, 'mime' => $pdf ? 'application/pdf' : (getimagesize($path)['mime']), 'language' => $language, 'directMode' => $mode, 'inputSha256' => hash_file('sha256', $path), 'before' => $before]);
		if (!copy($path, $this->workspace->path($uid, $data['id']) . '/original')) { throw new \RuntimeException('staging_write'); }
		return $this->view($uid, $data['id']);
	}
	public function view(string $uid, string $id): array {
		$data = $this->workspace->get($uid, $id);
		foreach ($data['attempts'] as $a) {
			if ($a['status'] === 'running' && ($a['started'] ?? time()) < time() - 700) {
				$data = $this->workspace->update($uid, $id, function (&$d) use ($a): void { if (($d['attempts'][$a['id']]['status'] ?? '') === 'running') { $d['attempts'][$a['id']]['status'] = 'failed'; $d['attempts'][$a['id']]['error'] = 'worker_lost'; } });
			}
		}
		return $data;
	}
	private function checkOpen(array $data): void { if ($data['status'] !== 'open') { throw new \DomainException('import_closed'); } }
	private function checkDirectMode(array $data, string $source): void {
		$mode = $data['directMode'] ?? '';
		if ($mode === '') { return; }
		if ($mode !== $source || $mode !== $this->settings->ocrImportMode() || $data['attempts'] !== []) {
			throw new \DomainException('upload_method_changed');
		}
	}
	public function start(string $uid, string $id, bool $force): array {
		$data = $this->workspace->update($uid, $id, function (&$data) use ($uid, $force): void {
			$this->checkOpen($data);
			$this->checkDirectMode($data, 'server');
			$cap = $this->server->capabilities($data['language'], upload: true);
			if (!$cap[$data['mime'] === 'application/pdf' ? 'pdf' : 'image']) { throw new \DomainException('server_unavailable'); }
			foreach ($data['attempts'] as $attempt) { if (in_array($attempt['status'], ['queued', 'running'], true)) { throw new \DomainException('busy'); } }
			if (count($data['attempts']) >= 8) { throw new \DomainException('attempt_limit'); }
			$key = bin2hex(random_bytes(8)); $data['latest'] = $key;
			$data['attempts'][$key] = ['id' => $key, 'source' => 'server', 'status' => 'queued', 'force' => $force || ($data['directMode'] ?? '') === 'server', 'started' => null, 'inputSha256' => $data['inputSha256']];
		});
		$this->jobs->add(\OCA\Paperflow\BackgroundJob\OcrAttemptJob::class, ['uid' => $uid, 'id' => $id, 'attempt' => $data['latest']]); return $data;
	}
	public function execute(string $uid, string $id, string $attempt): void {
		$dir = $this->workspace->path($uid, $id); $lock = @fopen($dir . '/worker.lock', 'c');
		if (!$lock) { return; }
		if (!flock($lock, LOCK_EX | LOCK_NB)) { fclose($lock); return; }
		$began = microtime(true);
		try {
			$data = $this->workspace->get($uid, $id);
			if ($data['status'] !== 'open' || ($data['attempts'][$attempt]['status'] ?? '') !== 'queued') { return; }
			$this->workspace->update($uid, $id, function (&$d) use ($attempt): void { $d['attempts'][$attempt]['status'] = 'running'; $d['attempts'][$attempt]['started'] = time(); });
			$cancel = function () use ($uid, $id): bool { try { return $this->workspace->get($uid, $id)['status'] !== 'open'; } catch (\Throwable) { return true; } };
			$result = $this->server->process($dir . '/original', $data['mime'], $data['language'], $data['attempts'][$attempt]['force'], $dir, $cancel, upload: true);
			if ($cancel()) { return; }
			if (!copy($result['output'], $dir . '/' . $attempt . '.pdf')) { throw new \RuntimeException('staging_write'); }
			unset($result['output']); $result['durationMs'] = (int)((microtime(true) - $began) * 1000);
			$result['fields'] = Analyzer::analyze($result['text'], $data['name']); $result['inputSha256'] = $data['inputSha256'];
			$this->workspace->update($uid, $id, function (&$d) use ($attempt, $result): void { if ($d['status'] === 'open') { $d['attempts'][$attempt] = ['id' => $attempt] + $result; } });
		} catch (\Throwable $e) {
			try { $this->workspace->update($uid, $id, function (&$d) use ($attempt, $e, $began): void { if ($d['status'] === 'open') { $d['attempts'][$attempt] = ['id' => $attempt, 'source' => 'server', 'status' => 'failed', 'error' => $e->getMessage(), 'durationMs' => (int)((microtime(true) - $began) * 1000), 'inputSha256' => $d['inputSha256']]; } }); } catch (\Throwable) {}
		} finally { flock($lock, LOCK_UN); fclose($lock); }
	}
	public function browser(string $uid, string $id, string $path, string $inputSha, array $blankPages, int $duration): array {
		$data = $this->workspace->get($uid, $id); $this->checkOpen($data);
		$this->checkDirectMode($data, 'browser');
		if (!$this->modules->enabled($uid, 'browser_ocr')) { throw new \DomainException('browser_disabled'); }
		if ($inputSha !== $data['inputSha256']) { throw new \InvalidArgumentException('input_mismatch'); }
		$limits = $this->settings->ocrLimits(true);
		if (filesize($path) > $limits['maxBytes']) { throw new \DomainException('admin_size_limit'); }
		$read = PdfTextLayer::inspect($path, $limits['maxPages']);
		if ($read['pages'] !== $data['before']['pages'] || $read['pages'] > $limits['maxPages']) { throw new \InvalidArgumentException('pages'); }
		if (array_filter($blankPages, fn ($page) => $page > $read['pages']) !== []) { throw new \InvalidArgumentException('blank_pages'); }
		$targets = []; foreach ($data['before']['pageResults'] as $p) { if ($p['needsOcr'] || (($data['directMode'] ?? '') === 'browser' && empty($p['blank']))) { $targets[] = $p['page']; } }
		foreach ($read['pageResults'] as &$page) { $page['blank'] = in_array($page['page'], $blankPages, true); $page['status'] = $page['blank'] ? 'blank_unverified' : (trim($page['text']) !== '' ? 'recognized' : 'failed'); } unset($page);
		// Browser-provided blank flags cannot establish server-verifiable success; selection stays explicit.
		$result = ['source' => 'browser', 'engine' => 'tesseract.js', 'text' => $read['text'], 'pages' => $read['pageResults'], 'targets' => $targets, 'ocrApplied' => true, 'searchablePdf' => true, 'durationMs' => max(0, $duration), 'inputSha256' => $inputSha, 'fields' => Analyzer::analyze($read['text'], $data['name'])] + OcrResult::assess($data['before']['pageResults'], $read['pageResults'], $targets);
		$result['autoAccept'] = false;
		if ($blankPages !== []) { $result['status'] = 'needs_review'; $result['warnings'][] = 'browser_blank_unverified'; }
		$key = bin2hex(random_bytes(8));
		$this->workspace->update($uid, $id, function (&$d) use ($uid, $id, $path, $key, $result): void { $this->checkOpen($d); $this->checkDirectMode($d, 'browser'); if (count($d['attempts']) >= 8) { throw new \DomainException('attempt_limit'); } if (!copy($path, $this->workspace->path($uid, $id) . '/' . $key . '.pdf')) { throw new \RuntimeException('staging_write'); } $d['attempts'][$key] = ['id' => $key] + $result; $d['latest'] = $key; });
		return $this->view($uid, $id);
	}
	public function cancel(string $uid, string $id): array {
		return $this->workspace->update($uid, $id, function (&$d): void { if ($d['status'] === 'open') { $d['status'] = 'cancelled'; foreach ($d['attempts'] as &$a) { if (in_array($a['status'], ['queued', 'running'], true)) { $a['status'] = 'cancelled'; } } unset($a); } });
	}
	public function browserFailure(string $uid, string $id, string $error): array {
		if (!preg_match('/^[a-z_]{1,60}$/D', $error)) { throw new \InvalidArgumentException('error'); }
		return $this->workspace->update($uid, $id, function (&$d) use ($error): void {
			$this->checkOpen($d); if (count($d['attempts']) >= 8) { throw new \DomainException('attempt_limit'); }
			$key = bin2hex(random_bytes(8)); $d['latest'] = $key;
			$d['attempts'][$key] = ['id' => $key, 'source' => 'browser', 'engine' => 'tesseract.js', 'status' => 'failed', 'error' => $error, 'pages' => [], 'inputSha256' => $d['inputSha256']];
		});
	}
	public function candidate(string $uid, string $id, string $attempt): string {
		$d = $this->workspace->get($uid, $id);
		if (!preg_match('/^[a-f0-9]{16}$/D', $attempt) || !in_array($d['attempts'][$attempt]['status'] ?? '', ['succeeded', 'needs_review'], true)) { throw new \OutOfBoundsException('candidate'); }
		return $this->workspace->path($uid, $id) . '/' . $attempt . '.pdf';
	}
	public function accept(string $uid, string $id, string $attempt, bool $confirmed, bool $reviewRequired = false): array {
		$data = $this->workspace->update($uid, $id, function (&$d) use ($uid, $id, $attempt, $confirmed, $reviewRequired): void {
			if ($d['status'] === 'accepted' || $d['status'] === 'committing') { if (($d['selected'] ?? '') !== $attempt) { throw new \DomainException('already_selected'); } }
			else {
				$this->checkOpen($d); $a = $d['attempts'][$attempt] ?? throw new \OutOfBoundsException('candidate');
				if (!in_array($a['status'], ['succeeded', 'needs_review'], true)) { throw new \DomainException('incomplete'); }
				if ($a['source'] === 'browser' && !$this->modules->enabled($uid, 'browser_ocr')) { throw new \DomainException('browser_disabled'); }
				if ($a['source'] === 'server' && !$this->settings->adminBool('ocr')) { throw new \DomainException('server_disabled'); }
				$mode = $d['directMode'] ?? '';
				$direct = $mode !== '' && $mode === $a['source'] && $mode === $this->settings->ocrImportMode() && count($d['attempts']) === 1;
				if ($mode !== '' && !$direct) { throw new \DomainException('upload_method_changed'); }
				if (!$confirmed && !$direct && ($a['source'] !== 'server' || !$a['autoAccept'] || count($d['attempts']) !== 1)) { throw new \DomainException('confirmation_required'); }
				$d['confirmed'] = $confirmed; $d['reviewRequired'] = $reviewRequired || ($direct && $a['status'] === 'needs_review'); $d['selected'] = $attempt; $d['status'] = 'committing';
			}
			if ($d['status'] === 'accepted') { return; }
			$this->processor->adoptLegacyFolders($uid);
			$staging = $this->processor->ensureFolder($uid, Processor::IMPORTS);
			// This hidden user folder contains only the selected final candidate; source stays in private appdata.
			$temp = $id . '.pending';
			if (empty($d['fileId'])) {
				$node = $staging->nodeExists($temp) ? $staging->get($temp) : $staging->newFile($temp, fopen($this->candidate($uid, $id, $attempt), 'r'));
				$d['fileId'] = $node->getId();
			}
		});
		if ($data['status'] === 'accepted') { return $data['receipt']; }
		// Persist file identity before rename: retry finds it even after Paperflow moves it to the archive.
		return $this->workspace->withUserLock($uid, fn () => $this->finishAccept($uid, $id));
	}
	private function finishAccept(string $uid, string $id): array {
		$data = $this->workspace->update($uid, $id, function (&$d) use ($uid, $id): void {
			if ($d['status'] === 'accepted') { return; }
			$folder = $this->files->getUserFolder($uid); $found = $folder->getById($d['fileId']); $node = $found[0] ?? throw new \RuntimeException('selected_file_missing');
			$this->processor->adoptLegacyFolders($uid);
			$originals = $this->processor->ensureFolder($uid, Stacks::ORIGINALS);
			$sourceName = $id . '-' . $d['name'];
			if (!$originals->nodeExists($sourceName)) { $originals->newFile($sourceName, fopen($this->workspace->path($uid, $id) . '/original', 'r')); }
			$inbox = $this->processor->ensureInbox($uid);
			$name = preg_replace('/\.[^.]*$/', '', $d['name']) . '-ocr-' . substr($id, 0, 8) . '.pdf';
			$provenance = ['reviewRequired' => $d['reviewRequired'] ?? false, 'outputSha256' => hash_file('sha256', $this->candidate($uid, $id, $d['selected'])), 'status' => $d['attempts'][$d['selected']]['status'], 'warnings' => $d['attempts'][$d['selected']]['warnings'], 'confirmed' => $d['confirmed'], 'import' => $id, 'source' => $d['attempts'][$d['selected']]['source'], 'engine' => $d['attempts'][$d['selected']]['engine'], 'inputSha256' => $d['inputSha256'], 'originalName' => $d['name'], 'originalFileId' => $originals->get($sourceName)->getId()];
			$receiptMap = $this->settings->json($uid, 'ocr_receipts', []); $receiptMap[(string)$node->getId()] = $provenance;
			$this->settings->setJson($uid, 'ocr_receipts', $receiptMap);
			if (in_array($node->getParent()->getName(), ['.imports', '.paperflow-imports'], true)) {
				if ($inbox->nodeExists($name)) { throw new \DomainException('destination_collision'); }
				$node->move($inbox->getPath() . '/' . $name);
			}
			$d['status'] = 'accepted'; $d['receipt'] = ['reviewRequired' => $provenance['reviewRequired'], 'name' => $node->getName(), 'fileId' => $node->getId(), 'originalFileId' => $provenance['originalFileId'], 'selected' => $d['selected']];
		});
		$this->workspace->removeBlobs($uid, $id); return $data['receipt'];
	}
}
