<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Gaps;

/**
 * "Missing pieces": computed on request from the documents the user may see (own and shared). Only the "I do not need
 * this" marks are kept (user value gaps_skip: series or series:month), one set per user.
 */
class Pieces {
	private const DOCS = 3000;
	private const TEXT = 6000;
	private const SHOW = 40;
	private const MARKS = 600;

	public function __construct(private Store $store, private SpaceStore $spaces, private Spaces $access, private Settings $settings, private Insights $insights) {
	}

	/** @return array<string,bool> */
	private function marks(string $uid): array {
		$out = [];
		foreach ($this->settings->json($uid, 'gaps_skip', []) as $k) {
			$out[(string)$k] = true;
		}
		return $out;
	}

	/** the documents this user may see; text only where a period or a number can be in it @return list<array> */
	private function documents(string $me): array {
		$filter = ['status' => ['filed', 'review']];
		$docs = $this->access->withShared($me, $this->store->docs($me, $filter, self::DOCS), $filter, self::DOCS);
		$types = $this->settings->customTypes($me);
		$owners = [];
		$byOwner = [];
		$out = [];
		$dates = array_column($docs, 'date', 'id');
		foreach ($docs as $d) {
			// a copy of the same letter counts once; next month's letter with alike text is not a copy
			$orig = empty($d['dupOf']) ? null : ($dates[$d['dupOf']] ?? null);
			if ($orig !== null && $d['date'] !== null && abs(Dates::diffDays($orig, $d['date'])) < 6) {
				continue;
			}
			$d = CustomTypes::annotate($d, $types);
			$base = DocTypes::baseType($d);
			if ($base === 'payslip' || $base === 'bank') {
				$owner = $me;
				if (!empty($d['shared'])) {
					$owner = $owners[$d['spaceId']] ??= (string)($this->spaces->get($d['spaceId'])['owner'] ?? '');
				}
				$byOwner[$owner][] = $d['id'];
			}
			$out[] = ['id' => $d['id'], 'name' => $d['name'], 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'base' => $base, 'date' => $d['date'], 'amount' => $d['amount'],
				'currency' => $d['currency'], 'iban' => $d['iban'], 'spaceId' => $d['spaceId'], 'shared' => !empty($d['shared']), 'text' => ''];
		}
		$texts = [];
		foreach ($byOwner as $owner => $ids) {
			$texts += $owner === '' ? [] : $this->store->texts((string)$owner, $ids, self::TEXT);
		}
		foreach ($out as &$d) {
			$d['text'] = $texts[$d['id']] ?? '';
		}
		return $out;
	}

	public function overview(string $me): array {
		$today = $this->insights->today();
		$docs = $this->documents($me);
		$series = Gaps::build($docs, $this->marks($me), $today);
		return ['series' => array_slice($series, 0, self::SHOW), 'total' => count($series), 'docs' => count($docs), 'partial' => count($docs) >= self::DOCS, 'today' => $today];
	}

	/** "not needed" for one month of a series, or for the whole series (empty month); false takes it back */
	public function mark(string $me, string $series, string $ym, bool $on): bool {
		if (preg_match('/^[0-9a-f]{12}$/', $series) !== 1 || ($ym !== '' && preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $ym) !== 1)) {
			return false;
		}
		$key = $ym === '' ? $series : $series . ':' . $ym;
		$marks = $this->marks($me);
		unset($marks[$key]);
		if ($on) {
			$marks[$key] = true;
		}
		$this->settings->setJson($me, 'gaps_skip', array_slice(array_keys($marks), -self::MARKS));
		return true;
	}
}
