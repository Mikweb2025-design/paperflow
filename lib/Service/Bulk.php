<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\BulkPlan;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\NotFoundException;

/**
 * One batch endpoint for the archive: the same operation for many documents, a result per document and a single
 * undo entry that groups the per-document log entries.
 */
class Bulk {
	/** the API's short names -> the operation names of the planner */
	public const OPS = ['tag_add' => 'tag_add', 'tag_remove' => 'tag_remove', 'type' => 'set_type', 'subcategory' => 'set_subcategory', 'correspondent' => 'set_correspondent', 'paid' => 'mark_paid', 'unpaid' => 'mark_unpaid',
		'folder' => 'move', 'reprocess' => 'reprocess', 'delete' => 'delete'];
	private const VALUE_KEY = ['tag_add' => 'tag', 'tag_remove' => 'tag', 'type' => 'type', 'subcategory' => 'subcategory', 'correspondent' => 'correspondent', 'folder' => 'folder'];
	public const MAX = 500;

	public function __construct(private Store $store, private Processor $processor, private Settings $settings, private ITimeFactory $time) {
	}

	/** the part of the folder pattern before the first placeholder is the archive root ("Paperflow/Archive") */
	public function archiveRoot(string $uid): string {
		$keep = [];
		foreach (explode('/', Settings::cleanPath($this->settings->folderPattern($uid))) as $seg) {
			if (str_contains($seg, '{')) {
				break;
			}
			$keep[] = $seg;
		}
		return implode('/', $keep) ?: 'Paperflow/Archive';
	}

	/** @return array{op:string,ids:list<int>,plan:array{op:string}} @throws \InvalidArgumentException with the error code */
	public static function operation(array $in): array {
		$short = (string)($in['op'] ?? '');
		if (!isset(self::OPS[$short])) {
			throw new \InvalidArgumentException('op');
		}
		$ids = array_values(array_unique(array_filter(array_map('intval', (array)($in['ids'] ?? [])), fn ($i) => $i > 0)));
		if ($ids === [] || count($ids) > self::MAX) {
			throw new \InvalidArgumentException('ids');
		}
		$op = ['op' => self::OPS[$short], 'ids' => $ids];
		if (isset(self::VALUE_KEY[$short])) {
			$op[self::VALUE_KEY[$short]] = (string)($in['value'] ?? '');
		}
		if ($short === 'delete') {
			$op['confirm'] = true;
		}
		return ['op' => $short, 'ids' => $ids, 'plan' => $op];
	}

	/**
	 * the same for a selection that may contain documents of shared spaces: they are grouped by whose data they are, each
	 * group runs as its owner. @return array{op:string,results:list<array>,ok:int,failed:int,logId:?int,logIds:list<int>}
	 */
	public function runShared(string $me, array $in, Spaces $spaces): array {
		$o = self::operation($in);
		$groups = [];
		$results = [];
		foreach ($o['ids'] as $id) {
			try {
				$groups[$spaces->actor($me, $id, true)][] = $id;
			} catch (\OCP\Files\NotFoundException) {
				$results[] = ['id' => $id, 'ok' => false, 'error' => 'not_found'];
			}
		}
		$out = ['op' => $o['op'], 'results' => $results, 'ok' => 0, 'failed' => count($results), 'logId' => null, 'logIds' => [], 'summary' => []];
		foreach ($groups as $uid => $ids) {
			$r = $this->run((string)$uid, ['ids' => $ids] + $in);
			$out['results'] = array_merge($out['results'], $r['results']);
			$out['ok'] += $r['ok'];
			$out['failed'] += $r['failed'];
			if ($r['logId'] !== null) {
				$out['logIds'][] = $r['logId'];
			}
			if ($out['summary'] === [] || $uid === $me) {
				$out['summary'] = $r['summary'];
			}
		}
		$out['logId'] = $out['logIds'][0] ?? null;
		return $out;
	}

	/** @return array{op:string,results:list<array>,ok:int,failed:int,logId:?int} */
	public function run(string $uid, array $in): array {
		$o = self::operation($in);
		$short = $o['op'];
		$docs = $this->store->docs($uid, ['ids' => $o['ids'], 'status' => ['filed', 'review', 'error', 'ignored']], self::MAX + 1);
		$root = $this->archiveRoot($uid);
		$plan = BulkPlan::plan([$o['plan']], $docs, ['archiveRoot' => '/' . $root, 'today' => date('Y-m-d', $this->time->getTime()), 'customTypes' => $this->settings->typeKeys($uid)]);
		if (!$plan['ok'] || $plan['opErrors'] !== []) {
			throw new \InvalidArgumentException((string)($plan['opErrors'][0]['code'] ?? $plan['error']['code'] ?? 'op'));
		}
		$value = isset(self::VALUE_KEY[$short]) ? $o['plan'][self::VALUE_KEY[$short]] : null;
		$arg = $short === 'folder' ? $root . '/' . $value : $value;
		$byId = [];
		foreach ($docs as $d) {
			$byId[$d['id']] = $d;
		}
		$results = [];
		$logIds = [];
		$docIds = [];
		foreach ($plan['items'] as $item) {
			$id = $item['docId'];
			if (isset($item['error'])) {
				$results[] = ['id' => $id, 'ok' => false, 'error' => $item['error']['code']];
				continue;
			}
			if ($item['noop']) {
				$results[] = ['id' => $id, 'ok' => true, 'changed' => false];
				continue;
			}
			$doc = $byId[$id];
			$before = $this->processor->lastLogId($uid, $id);
			try {
				$changed = $this->apply($uid, $doc, $short, $short === 'tag_remove' ? ($item['changes'][0]['tag'] ?? $arg) : $arg);
				$after = $this->processor->lastLogId($uid, $id);
				if ($after > $before && $short !== 'reprocess') {
					$logIds[] = $after;
					$docIds[] = $id;
				}
				$results[] = ['id' => $id, 'ok' => true, 'changed' => $changed];
			} catch (NotFoundException) {
				$results[] = ['id' => $id, 'ok' => false, 'error' => 'not_found'];
			} catch (\InvalidArgumentException $e) {
				$results[] = ['id' => $id, 'ok' => false, 'error' => $e->getMessage()];
			} catch (\Throwable) {
				$results[] = ['id' => $id, 'ok' => false, 'error' => 'server'];
			}
		}
		$logId = null;
		if ($logIds !== []) {
			$logId = $this->store->addLog($uid, 0, 'bulk', [['op' => 'batch', 'what' => $short, 'value' => $value, 'logIds' => $logIds, 'docIds' => $docIds, 'summary' => $plan['summary']]], $this->time->getTime());
		}
		$ok = count(array_filter($results, fn ($r) => $r['ok']));
		return ['op' => $short, 'results' => $results, 'ok' => $ok, 'failed' => count($results) - $ok, 'logId' => $logId, 'summary' => $plan['summary']];
	}

	/** @return bool whether the document changed */
	private function apply(string $uid, array $doc, string $op, mixed $v): bool {
		$id = $doc['id'];
		switch ($op) {
			case 'tag_add':
				if (in_array($v, $doc['tags'], true)) {
					return false;
				}
				$this->processor->update($uid, $id, ['tags' => array_merge($doc['tags'], [$v])]);
				return true;
			case 'tag_remove':
				if (!in_array($v, $doc['tags'], true)) {
					return false;
				}
				$this->processor->update($uid, $id, ['tags' => array_values(array_diff($doc['tags'], [$v]))]);
				return true;
			case 'subcategory':
				if ((string)($doc['subcategory'] ?? '') === (string)$v) {
					return false;
				}
				$this->processor->update($uid, $id, ['subcategory' => $v === '' ? null : $v]);
				return true;
			case 'type':
			case 'correspondent':
				if ($doc[$op] === $v) {
					return false;
				}
				$this->processor->update($uid, $id, [$op => $v]);
				return true;
			case 'paid':
			case 'unpaid':
				$want = $op === 'paid';
				if ($doc['paid'] === $want) {
					return false;
				}
				$this->processor->update($uid, $id, ['paid' => $want]);
				return true;
			case 'folder':
				if ($doc['status'] !== 'filed') {
					throw new \InvalidArgumentException('not_filed');
				}
				$this->processor->moveTo($uid, $id, (string)$v);
				return true;
			case 'reprocess':
				$this->processor->reprocess($uid, $id);
				return true;
			case 'delete':
				if ($doc['status'] === 'ignored') {
					return false;
				}
				$this->processor->ignore($uid, $id);
				return true;
		}
		return false;
	}
}
