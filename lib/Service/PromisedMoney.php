<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\BankStatement;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Promises;
use Psr\Log\LoggerInterface;

/**
 * "Promised money": computed on request from the documents the user may see (own and shared). Only the user's own marks
 * are kept (user value promise_marks: "docId:cents" => got | drop | no).
 */
class PromisedMoney {
	private const DOCS = 3000;
	private const TEXT = 8000;
	private const STATEMENTS = 36;
	private const STATEMENT_TEXT = 120000;
	private const SHOW = 60;
	private const MARKS = 600;

	public function __construct(private Store $store, private SpaceStore $spaces, private Spaces $access, private Settings $settings, private Insights $insights, private LoggerInterface $logger) {
	}

	/** @return array<string,string> */
	private function marks(string $uid): array {
		$out = [];
		foreach ($this->settings->json($uid, 'promise_marks', []) as $k => $v) {
			$out[(string)$k] = (string)$v;
		}
		return $out;
	}

	/** texts of documents by the owner who stores them; the ids are already checked against the user's access */
	private function texts(string $me, array $docs, int $cap): array {
		$owners = [];
		$byOwner = [];
		foreach ($docs as $d) {
			$owner = $me;
			if (!empty($d['shared'])) {
				$owner = $owners[$d['spaceId']] ??= (string)($this->spaces->get($d['spaceId'])['owner'] ?? '');
			}
			$byOwner[$owner][] = $d['id'];
		}
		$texts = [];
		foreach ($byOwner as $owner => $ids) {
			$texts += $owner === '' ? [] : $this->store->texts((string)$owner, $ids, $cap);
		}
		return $texts;
	}

	/** @return array{docs:list<array>,bookings:list<array>,statements:int,all:int} */
	private function input(string $me): array {
		$filter = ['status' => ['filed', 'review']];
		$docs = $this->access->withShared($me, $this->store->docs($me, $filter, self::DOCS), $filter, self::DOCS);
		$types = $this->settings->customTypes($me);
		$dates = array_column($docs, 'date', 'id');
		$letters = [];
		$statements = [];
		foreach ($docs as $d) {
			// a copy of the same letter counts once
			$orig = empty($d['dupOf']) ? null : ($dates[$d['dupOf']] ?? null);
			if ($orig !== null && $d['date'] !== null && abs(Dates::diffDays($orig, $d['date'])) < 6) {
				continue;
			}
			$d = CustomTypes::annotate($d, $types);
			$d['base'] = DocTypes::baseType($d);
			if ($d['base'] === 'bank') {
				$statements[] = $d;
			} else {
				$letters[] = $d;
			}
		}
		usort($statements, static fn ($a, $b) => ($b['date'] ?? '') <=> ($a['date'] ?? ''));
		$statements = array_slice($statements, 0, self::STATEMENTS);

		$bookings = [];
		$from = [];
		$full = $this->texts($me, $statements, self::STATEMENT_TEXT);
		foreach ($statements as $st) {
			try {
				$parsed = BankStatement::parse($full[$st['id']] ?? '', $st['date']);
			} catch (\Throwable $e) {
				$this->logger->info('Paperflow promises: statement ' . $st['id'] . ': ' . $e->getMessage(), ['app' => 'paperflow']);
				continue;
			}
			foreach ($parsed['transactions'] as $t) {
				// debits too: they show how far the statements reach
				// the same booking in two overlapping exports counts once
				$key = ($t['date'] ?? '') . '|' . $t['amount'] . '|' . ($t['counterparty'] ?? '') . '|' . ($t['reference'] ?? '');
				if (isset($from[$key]) && $from[$key] !== $st['id']) {
					continue;
				}
				$from[$key] = $st['id'];
				$bookings[] = $t + ['statementId' => $st['id'], 'statementName' => $st['name']];
			}
		}

		$texts = $this->texts($me, $letters, self::TEXT);
		$out = [];
		foreach ($letters as $d) {
			$out[] = ['id' => $d['id'], 'name' => $d['name'], 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'base' => $d['base'], 'date' => $d['date'], 'amount' => $d['amount'],
				'currency' => $d['currency'], 'invoiceNo' => $d['invoiceNo'], 'shared' => !empty($d['shared']), 'text' => $texts[$d['id']] ?? ''];
		}
		return ['docs' => $out, 'bookings' => $bookings, 'statements' => count($statements), 'all' => count($docs)];
	}

	private function compute(string $me): array {
		$in = $this->input($me);
		$r = Promises::build($in['docs'], $in['bookings'], $this->marks($me), $this->insights->today());
		return $r + ['statements' => $in['statements'], 'docs' => $in['all'], 'partial' => $in['all'] >= self::DOCS, 'today' => $this->insights->today()];
	}

	public function overview(string $me): array {
		$r = $this->compute($me);
		$r['total'] = count($r['items']);
		$r['items'] = array_slice($r['items'], 0, self::SHOW);
		$r['dropped'] = array_slice($r['dropped'], 0, self::SHOW);
		return $r;
	}

	/** what one document promises; the caller has checked that the user may see it */
	public function forDoc(string $me, int $id): array {
		$r = $this->compute($me);
		$mine = array_filter($r['items'], static fn ($p) => $p['docId'] === $id || in_array($id, array_column($p['also'], 'id'), true));
		return ['items' => array_values($mine), 'today' => $r['today']];
	}

	/** the user's own mark; an empty mark takes it back. The caller has checked that the user may see the document */
	public function mark(string $me, int $id, int $cents, string $mark): bool {
		if ($cents <= 0 || !in_array($mark, ['', 'got', 'drop', 'no'], true)) {
			return false;
		}
		$m = $this->marks($me);
		unset($m[$id . ':' . $cents]);
		if ($mark !== '') {
			$m[$id . ':' . $cents] = $mark;
		}
		$this->settings->setJson($me, 'promise_marks', array_slice($m, -self::MARKS, null, true));
		return true;
	}
}
