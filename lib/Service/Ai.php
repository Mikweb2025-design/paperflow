<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\DocTypes;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

/**
 * Optional help from the AI providers configured in this Nextcloud (TaskProcessing):
 * OCR of images (an OCR/image-to-text task type, else "analyze images" with a transcription question) and the refinement
 * of uncertain fields with text generation. Only the extracted text (or the image) goes to the instance's own provider.
 */
class Ai {
	private const MANAGER = 'OCP\\TaskProcessing\\IManager';
	private const TASK = 'OCP\\TaskProcessing\\Task';

	public function __construct(private ContainerInterface $c, private Settings $settings, private LoggerInterface $logger) {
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
		$raw = is_array($out) ? (string)($out['output'] ?? '') : '';
		if (preg_match('/\{.*\}/s', $raw, $m) !== 1) {
			return [];
		}
		$j = json_decode($m[0], true);
		if (!is_array($j)) {
			return [];
		}
		$r = [];
		if (isset($j['type']) && DocTypes::valid((string)$j['type'])) {
			$r['type'] = (string)$j['type'];
		}
		if (!empty($j['correspondent']) && is_string($j['correspondent']) && mb_strlen($j['correspondent']) < 120) {
			$r['correspondent'] = trim($j['correspondent']);
		}
		foreach (['date', 'due'] as $k) {
			if (!empty($j[$k]) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$j[$k]) === 1) {
				$r[$k] = (string)$j[$k];
			}
		}
		if (isset($j['amount']) && is_numeric($j['amount'])) {
			$r['amount'] = (int)round((float)$j['amount'] * 100);
		}
		if (!empty($j['currency']) && preg_match('/^[A-Z]{3}$/', (string)$j['currency']) === 1) {
			$r['currency'] = (string)$j['currency'];
		}
		return $r;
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
