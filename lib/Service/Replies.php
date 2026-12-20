<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Cancellation;
use OCA\Paperflow\Domain\MiniPdf;
use OCA\Paperflow\Domain\Reply;

/**
 * The reply assistant for one user: a letter answering a document in the archive - recipient and references read
 * from the document itself, your own address from the profile (or the last letter), four tones, your words editable.
 * The PDF lands in /Paperflow/Outbox like a cancellation letter; sending it stays your job.
 */
class Replies {
	public function __construct(private Insights $insights, private Settings $settings, private Processor $processor, private Cancellations $cancellations) {
	}

	private static function lines(mixed $v, int $max = 4): array {
		$l = is_array($v) ? $v : preg_split('/\r?\n/', (string)$v);
		return array_slice(array_values(array_filter(array_map(fn ($x) => mb_substr(trim((string)$x), 0, 80), $l ?: []), fn ($x) => $x !== '')), 0, $max);
	}

	private static function paragraphs(mixed $v): array {
		$p = is_array($v) ? $v : preg_split('/\n\s*\n/', (string)$v);
		return array_slice(array_values(array_filter(array_map(fn ($x) => mb_substr(trim((string)$x), 0, 2000), $p ?: []), fn ($x) => $x !== '')), 0, 12);
	}

	/** the form values with the sender filled from the last letter or the profile, capped and cleaned */
	private function normalize(string $uid, array $in, array $base = []): array {
		$sender = $this->cancellations->sender($uid);
		$x = [
			'lang' => $this->settings->lang($uid),
			'today' => $this->insights->today(),
			'tone' => 'accept',
			'subject' => '',
			'place' => (string)($sender['place'] ?? ''),
			'sender' => ['name' => (string)($sender['name'] ?? ''), 'lines' => $sender['lines'] ?? []],
			'recipient' => ['name' => '', 'lines' => []],
			'refs' => [],
			'body' => [],
		];
		foreach ($base as $k => $v) {
			$x[$k] = $v;
		}
		if (isset($in['sender']) && is_array($in['sender'])) {
			$x['sender'] = ['name' => mb_substr(trim((string)($in['sender']['name'] ?? $x['sender']['name'])), 0, 80), 'lines' => self::lines($in['sender']['lines'] ?? $x['sender']['lines'])];
		}
		if (isset($in['recipient']) && is_array($in['recipient'])) {
			$x['recipient'] = ['name' => mb_substr(trim((string)($in['recipient']['name'] ?? '')), 0, 120), 'lines' => self::lines($in['recipient']['lines'] ?? [])];
		}
		if (isset($in['refs']) && is_array($in['refs'])) {
			foreach (['customer', 'contract', 'policy', 'phone', 'meter'] as $k) {
				$v = trim((string)($in['refs'][$k] ?? ''));
				if ($v !== '') {
					$x['refs'][$k] = mb_substr($v, 0, 60);
				}
			}
		}
		if (isset($in['tone'])) {
			$x['tone'] = Reply::tone((string)$in['tone']);
		}
		if (isset($in['subject'])) {
			$x['subject'] = mb_substr(trim((string)$in['subject']), 0, 120);
		}
		if (isset($in['lang']) && in_array($in['lang'], ['de', 'it', 'en'], true)) {
			$x['lang'] = (string)$in['lang'];
		}
		if (isset($in['place'])) {
			$x['place'] = mb_substr(trim((string)$in['place']), 0, 60);
		}
		if (isset($in['body'])) {
			$x['body'] = self::paragraphs($in['body']);
		}
		return $x;
	}

	/** a reply draft for one document of the archive, with the letter preview */
	public function draft(string $uid, int $docId): ?array {
		$doc = null;
		foreach ($this->insights->records($uid) as $r) {
			if ((int)$r['id'] === $docId) {
				$doc = $r;
				break;
			}
		}
		if ($doc === null) {
			return null;
		}
		$base = [
			'recipient' => ['name' => (string)($doc['correspondent'] ?? ''), 'lines' => Cancellation::address((string)$doc['text'], (string)($doc['correspondent'] ?? ''))],
			'refs' => Cancellation::references((string)$doc['text']),
		];
		$x = $this->normalize($uid, [], $base);
		if ($x['sender']['lines'] === [] && $x['sender']['name'] !== '') {
			$all = $this->insights->records($uid);
			usort($all, fn ($a, $b) => strcmp((string)$b['date'], (string)$a['date']));
			foreach (array_slice($all, 0, 60) as $r) {
				$own = Cancellation::address((string)$r['text'], $x['sender']['name']);
				if ($own !== []) {
					$x['sender']['lines'] = $own;
					break;
				}
			}
		}
		return [
			'doc' => ['id' => $doc['id'], 'title' => $doc['title'] ?? null, 'correspondent' => $doc['correspondent'], 'date' => $doc['date'], 'type' => $doc['type']],
			'input' => $x,
			'letter' => Reply::letter($x),
		];
	}

	/** the letter preview for the current form values (the wizard asks on every change) */
	public function preview(string $uid, array $in): array {
		return ['letter' => Reply::letter($this->normalize($uid, $in))];
	}

	/** the letter PDF in the outbox; the sender is remembered for the next letter */
	public function create(string $uid, array $in): array {
		$x = $this->normalize($uid, $in);
		if ($x['sender']['name'] === '' || $x['recipient']['name'] === '') {
			throw new \InvalidArgumentException('name_missing');
		}
		$letter = Reply::letter($x);
		$file = $this->processor->writeFile($uid, Cancellations::OUTBOX, $letter['filename'], MiniPdf::letter($letter));
		$this->settings->set($uid, 'sender', (string)json_encode(['name' => $x['sender']['name'], 'lines' => $x['sender']['lines'], 'place' => $x['place']], JSON_UNESCAPED_UNICODE));
		return ['file' => $file, 'letter' => $letter];
	}
}
