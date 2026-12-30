<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\SafeCopy;
use OCP\Files\File;
use OCP\Files\NotFoundException;

/**
 * Safe copies of one user: the finished PDF goes to /Paperflow/Outbox, the register ("who got which copy") is the user value
 * safe_copies. A copy can be made of every document the user may read (own or shared); it is always written to the user's
 * own files and the original is never touched.
 */
class SafeCopies {
	private const KEY = 'safe_copies';
	/** how many register entries are checked for "is the file still there" */
	private const CHECK = 60;

	public function __construct(private Store $store, private Spaces $spaces, private Settings $settings, private Processor $processor, private Insights $insights) {
	}

	private function register(string $uid): array {
		return SafeCopy::clean($this->settings->json($uid, self::KEY, []));
	}

	/** @return array{items:list<array>,total:int} newest first; with a docId only the copies of that document */
	public function all(string $uid, int $docId = 0): array {
		$items = $this->register($uid);
		if ($docId > 0) {
			$items = array_values(array_filter($items, static fn ($e) => (int)($e['docId'] ?? 0) === $docId));
		}
		$total = count($items);
		foreach ($items as $i => &$e) {
			$e['kept'] = $i >= self::CHECK ? null : $this->processor->nodeById($uid, (int)($e['fileId'] ?? 0)) instanceof File;
		}
		unset($e);
		return ['items' => $items, 'total' => $total];
	}

	public function create(string $uid, int $docId, array $in, string $pdf): array {
		$owner = $this->spaces->actor($uid, $docId);
		$doc = $this->store->getDoc($owner, $docId) ?? throw new NotFoundException();
		$entry = SafeCopy::input($in);
		if (!SafeCopy::imageOnlyPdf($pdf)) {
			throw new \InvalidArgumentException('not_flat');
		}
		$list = $this->register($uid);
		if (SafeCopy::has($list, $entry['code'])) {
			throw new \InvalidArgumentException('code_used');
		}
		// the name carries only the code and the recipient: nothing from the original that was just blacked out
		$word = ['de' => 'Sichere Kopie', 'it' => 'Copia sicura'][$this->settings->lang($uid)] ?? 'Safe copy';
		$file = $this->processor->writeFile($uid, Cancellations::OUTBOX, $word . ' ' . $entry['code'] . ' - ' . mb_substr($entry['recipient'], 0, 40) . '.pdf', $pdf);
		$entry += [
			'docId' => $docId,
			'title' => mb_substr((string)(($doc['title'] ?? '') ?: ($doc['correspondent'] ?? '') ?: ($doc['name'] ?? '')), 0, 100),
			'date' => $this->insights->today(),
			'fileId' => $file['fileId'],
			'path' => $file['path'],
			'sha256' => hash('sha256', $pdf),
		];
		$this->settings->setJson($uid, self::KEY, SafeCopy::add($list, $entry));
		return ['entry' => $entry + ['kept' => true], 'file' => $file];
	}

	/** takes one entry off the register; the saved PDF stays in Files */
	public function forget(string $uid, string $code): array {
		$this->settings->setJson($uid, self::KEY, SafeCopy::without($this->register($uid), $code));
		return $this->all($uid);
	}
}
