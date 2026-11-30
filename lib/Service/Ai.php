<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\AiReply;
use OCA\Paperflow\Domain\DocTypes;
use OCP\Http\Client\IClientService;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

/**
 * Optional help from AI providers:
 *  - an external OpenAI-compatible endpoint (IONOS AI Model Hub or any other) that classifies every document,
 *    and can read a photo with a vision model when no local OCR tool is installed;
 *  - the providers configured in this Nextcloud (TaskProcessing) as fallback.
 * Only the extracted text (or the image) goes to the provider chosen by the administrator.
 */
class Ai {
	private const MANAGER = 'OCP\\TaskProcessing\\IManager';
	private const TASK = 'OCP\\TaskProcessing\\Task';

	public function __construct(
		private ContainerInterface $c,
		private Settings $settings,
		private IClientService $clientService,
		private LoggerInterface $logger,
	) {
	}

	private function manager(): ?object {
		try {
			return interface_exists(self::MANAGER) ? $this->c->get(self::MANAGER) : null;
		} catch (\Throwable) {
			return null;
		}
	}

	/** @return list<string> */
	public function taskTypes(): array {
		$m = $this->manager();
		if ($m === null) {
			return [];
		}
		try {
			return array_keys($m->getAvailableTaskTypes());
		} catch (\Throwable) {
			return [];
		}
	}

	public function ocrType(): ?string {
		$types = $this->taskTypes();
		foreach ($types as $t) {
			if (preg_match('/ocr|image2text|imagetotext/i', $t) === 1) {
				return $t;
			}
		}
		return in_array('core:analyze-images', $types, true) ? 'core:analyze-images' : null;
	}

	public function status(): array {
		$types = $this->taskTypes();
		return ['ocr' => $this->ocrType(), 'text' => in_array('core:text2text', $types, true)];
	}

	// ---- external OpenAI-compatible provider (IONOS AI Model Hub, OpenAI, Ollama, …) --------------------------

	/** the endpoint settings when complete; $needToggle false lets the admin "test" button work before enabling */
	private function external(bool $needToggle = true): ?array {
		if ($needToggle && !$this->settings->adminBool('ai_classify')) {
			return null;
		}
		$base = rtrim(trim($this->settings->admin('ai_base')), '/');
		$key = trim($this->settings->admin('ai_key'));
		$model = trim($this->settings->admin('ai_model'));
		if ($base === '' || $key === '' || $model === '' || preg_match('#^https?://#i', $base) !== 1) {
			return null;
		}
		return ['base' => $base, 'key' => $key, 'model' => $model, 'ocr' => trim($this->settings->admin('ai_ocr_model'))];
	}

	/** true when the administrator enabled automatic classification and the endpoint is complete */
	public function externalEnabled(): bool {
		return $this->external() !== null;
	}

	/** what the admin page shows, without ever returning the key */
	public function externalStatus(): array {
		$e = $this->external(false);
		return ['enabled' => $this->settings->adminBool('ai_classify'), 'configured' => $e !== null,
			'base' => $e['base'] ?? '', 'model' => $e['model'] ?? '', 'ocrModel' => $e['ocr'] ?? ''];
	}

	/** one chat completion; returns the raw answer or '' on any failure */
	private function chat(array $messages, string $model, int $maxTokens = 400, int $timeout = 60): string {
		$e = $this->external(false);
		if ($e === null) {
			return '';
		}
		try {
			$body = json_encode(['model' => $model, 'temperature' => 0, 'max_tokens' => $maxTokens, 'messages' => $messages], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			if (!is_string($body)) {
				return '';
			}
			$res = $this->clientService->newClient()->post($e['base'] . '/chat/completions', [
				'headers' => ['Authorization' => 'Bearer ' . $e['key'], 'Content-Type' => 'application/json', 'Accept' => 'application/json'],
				'body' => $body,
				'timeout' => $timeout,
				'connect_timeout' => 10,
			]);
			$data = json_decode($res->getBody(), true);
			$content = $data['choices'][0]['message']['content'] ?? '';
			return is_string($content) ? trim($content) : '';
		} catch (\Throwable $e2) {
			$this->logger->info('Paperflow AI request failed: ' . $e2->getMessage(), ['app' => 'paperflow']);
			return '';
		}
	}

	private function classifyPrompt(string $text): string {
		return 'Classify this document. It is German, Italian or English. Answer with a JSON object only, no prose, with these keys: '
			. 'type (one of ' . implode(', ', DocTypes::ALL) . '), correspondent (the sender or company, as printed), '
			. 'date (the document date as YYYY-MM-DD), amount (the total to pay as a number with a dot, null if there is none), '
			. 'currency (ISO code such as EUR), due (payment or cancellation deadline as YYYY-MM-DD or null), title (a short description).'
			. "\n\n---\n" . mb_substr($text, 0, 8000);
	}

	/** classifies a document with the external provider; returns [] when disabled or on failure */
	public function classify(string $uid, string $text): array {
		$e = $this->external();
		if ($e === null || trim($text) === '') {
			return [];
		}
		$raw = $this->chat([
			['role' => 'system', 'content' => 'You are a precise document classifier for invoices, receipts, contracts, insurance, tax notices, bank statements, payslips and letters.'],
			['role' => 'user', 'content' => $this->classifyPrompt($text)],
		], $e['model'], 350);
		return AiReply::parse($raw);
	}

	/** runs one classification on a fixed sample, for the admin "test" button */
	public function test(): array {
		$e = $this->external(false);
		if ($e === null) {
			return ['ok' => false, 'error' => 'not-configured'];
		}
		$sample = "Stadtwerke Nordhafen GmbH\nHafenstraße 12, 24103 Nordhafen\nRechnung Nr. SW-2026-0815\nDatum: 03.09.2026\nBetrag: 58,90 EUR\nZahlbar bis 17.09.2026";
		$raw = $this->chat([
			['role' => 'system', 'content' => 'You are a precise document classifier.'],
			['role' => 'user', 'content' => $this->classifyPrompt($sample)],
		], $e['model'], 350);
		$r = AiReply::parse($raw);
		return ['ok' => $r !== [], 'result' => $r, 'raw' => mb_substr($raw, 0, 400)];
	}

	/** reads a photo with the external vision model (when configured); returns '' otherwise */
	public function ocrExternal(string $path, string $mime): string {
		$e = $this->external();
		if ($e === null || $e['ocr'] === '' || !is_file($path) || filesize($path) > 12 * 1024 * 1024) {
			return '';
		}
		$data = @file_get_contents($path);
		if (!is_string($data) || $data === '') {
			return '';
		}
		if (preg_match('#^image/#', $mime) !== 1) {
			$mime = 'image/jpeg';
		}
		$raw = $this->chat([
			['role' => 'system', 'content' => 'You transcribe documents exactly.'],
			['role' => 'user', 'content' => [
				['type' => 'text', 'text' => 'Transcribe all text of this document exactly as written, line by line, keeping numbers. Output only the text.'],
				['type' => 'image_url', 'image_url' => ['url' => 'data:' . $mime . ';base64,' . base64_encode($data)]],
			]],
		], $e['ocr'], 2000, 120);
		return $raw;
	}

	// ---- Nextcloud TaskProcessing (fallback) ----------------------------------------------------------------

	private function runTask(string $type, array $input, string $uid): ?array {
		$m = $this->manager();
		if ($m === null || !class_exists(self::TASK)) {
			return null;
		}
		try {
			$cls = self::TASK;
			$task = new $cls($type, $input, 'paperflow', $uid);
			$done = $m->runTask($task);
			return $done->getOutput();
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow AI task ' . $type . ' failed: ' . $e->getMessage(), ['app' => 'paperflow']);
			return null;
		}
	}

	public function ocr(string $uid, int $fileId): string {
		if (!$this->settings->adminBool('tp_ocr') || ($type = $this->ocrType()) === null) {
			return '';
		}
		$input = $type === 'core:analyze-images'
			? ['images' => [$fileId], 'input' => 'Transcribe all text of this document exactly as written, line by line. Output only the text.']
			: ['input' => $fileId];
		$out = $this->runTask($type, $input, $uid);
		return is_array($out) ? trim((string)($out['output'] ?? '')) : '';
	}

	/** asks the text model for the fields; returns only values that look valid */
	public function refine(string $uid, string $text): array {
		if (!$this->settings->adminBool('ai_refine') || !in_array('core:text2text', $this->taskTypes(), true)) {
			return [];
		}
		$prompt = "Extract from this document (German, Italian or English) a JSON object with the keys: type (one of " . implode(', ', DocTypes::ALL)
			. "), correspondent (sender organisation), date (YYYY-MM-DD, document date), amount (total as number), currency (ISO code), due (YYYY-MM-DD payment or cancellation deadline or null). "
			. "Answer with the JSON only.\n\n---\n" . mb_substr($text, 0, 6000);
		$out = $this->runTask('core:text2text', ['input' => $prompt], $uid);
		return AiReply::parse(is_array($out) ? (string)($out['output'] ?? '') : '');
	}

	/** rephrases a computed answer (only the question and the computed sentence are sent) */
	public function phrase(string $uid, string $question, string $facts): string {
		if (!in_array('core:text2text', $this->taskTypes(), true)) {
			return '';
		}
		$prompt = "Answer the user's question in one or two friendly sentences, in the language of the question, using only these facts. Do not invent numbers.\n"
			. 'Question: ' . mb_substr($question, 0, 300) . "\nFacts: " . mb_substr($facts, 0, 600);
		$out = $this->runTask('core:text2text', ['input' => $prompt], $uid);
		return is_array($out) ? trim(mb_substr((string)($out['output'] ?? ''), 0, 600)) : '';
	}
}
