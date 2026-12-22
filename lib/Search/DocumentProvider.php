<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Search;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Amounts;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\Spaces;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\Search\IProvider;
use OCP\Search\ISearchQuery;
use OCP\Search\SearchResult;
use OCP\Search\SearchResultEntry;

/** Full text of the documents (also OCR text of scans) in the Nextcloud unified search. */
class DocumentProvider implements IProvider {
	public function __construct(private Store $store, private Settings $settings, private IURLGenerator $urls, private Spaces $spaces) {
	}

	public function getId(): string {
		return 'paperflow';
	}

	public function getName(): string {
		return 'Paperflow';
	}

	public function getOrder(string $route, array $routeParameters): ?int {
		return str_starts_with($route, 'paperflow.') ? -1 : 35;
	}

	public function search(IUser $user, ISearchQuery $query): SearchResult {
		$uid = $user->getUID();
		$term = trim($query->getTerm());
		if (mb_strlen($term) < 2 || !$this->settings->allowed($uid)) {
			return SearchResult::complete($this->getName(), []);
		}
		$offset = (int)($query->getCursor() ?? 0);
		$limit = max(1, $query->getLimit());
		$lang = $this->settings->lang($uid);
		$custom = $this->settings->customTypes($uid);
		$entries = [];
		$filter = ['q' => $term, 'status' => ['filed', 'review']];
		$found = $this->spaces->withShared($uid, $this->store->docs($uid, $filter, $limit + $offset), $filter, $limit + $offset);
		foreach (array_slice($found, $offset, $limit) as $d) {
			$text = $this->store->getText(empty($d['shared']) ? $uid : $this->spaces->actor($uid, $d['id']), $d['id']);
			$sub = array_filter([CustomTypes::label($d['type'], $custom, $lang), $d['correspondent'], $d['date'],
				$d['amount'] === null ? null : Amounts::format($d['amount'], $lang) . ' ' . $d['currency'], self::snippet($text, $term)]);
			$thumb = !empty($d['fields']['thumb']) ? $this->urls->linkToRouteAbsolute('paperflow.api.thumb', ['id' => $d['id']]) : $this->urls->getAbsoluteURL($this->urls->imagePath('paperflow', 'app-dark.svg'));
			$entries[] = new SearchResultEntry($thumb, $d['name'], implode(' · ', $sub), $this->urls->linkToRouteAbsolute('paperflow.page.index') . '#doc/' . $d['id'], 'icon-file', false);
		}
		return SearchResult::paginated($this->getName(), $entries, $offset + count($entries));
	}

	/** "… text around the hit …" */
	public static function snippet(string $text, string $term, int $around = 40): string {
		$flat = trim((string)preg_replace('/\s+/u', ' ', $text));
		$p = mb_stripos($flat, $term);
		if ($p === false) {
			return '';
		}
		$start = max(0, $p - $around);
		$s = mb_substr($flat, $start, mb_strlen($term) + 2 * $around);
		return ($start > 0 ? '…' : '') . $s . ($start + mb_strlen($s) < mb_strlen($flat) ? '…' : '');
	}
}
