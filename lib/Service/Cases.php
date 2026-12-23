<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\CaseStore;
use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CaseDossier;
use OCA\Paperflow\Domain\CaseRules;
use OCA\Paperflow\Domain\CaseScoring;
use OCA\Paperflow\Domain\CaseTemplates;
use OCA\Paperflow\Domain\CaseTimeline;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\Deadlines;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\File;
use OCP\Files\NotFoundException;
use OCP\IURLGenerator;
use Psr\Log\LoggerInterface;

/**
 * Cases (Vorgänge, pratiche): documents (references only, the files never move), a smart checklist, deadlines, notes and a dossier export.
 * Everything is scoped to the user: ids of other users are indistinguishable from ids that do not exist (NotFoundException).
 */
class Cases {
	public const FOLDER = 'Paperflow/Cases';
	private const UNDO_TTL = 6 * 3600;

	public function __construct(
		private CaseStore $cases,
		private Store $store,
		private SpaceStore $spaceStore,
		private Settings $settings,
		private Insights $insights,
		private Processor $processor,
		private Calendar $calendar,
		private Shares $shares,
		private ToolBox $tools,
		private ITimeFactory $time,
		private IURLGenerator $urls,
		private LoggerInterface $logger,
	) {
	}

	private function now(): int {
		return $this->time->getTime();
	}

	private function today(): string {
		return date('Y-m-d', $this->now());
	}

	private function row(string $uid, int $id): array {
		return $this->cases->getCase($uid, $id) ?? throw new NotFoundException('case');
	}

	private function touch(string $uid, int $id): void {
		$this->cases->updateCase($uid, $id, ['updated' => $this->now()]);
	}

	/** the tools that can merge PDFs on this server (no hard dependency: without them the dossier is a ZIP only) */
	public function mergeTool(): ?string {
		foreach (['pdfunite', 'qpdf'] as $t) {
			if ($this->tools->has($t)) {
				return $t;
			}
		}
		return null;
	}

	// ---- summaries ---------------------------------------------------------------------------------------------------------

	/** a document as the case pages show it */
	private function docOut(array $d, string $lang, array $custom): array {
		$thumb = !empty($d['fields']['thumb']) ? $this->urls->linkToRoute('paperflow.api.thumb', ['id' => $d['id']]) . '?v=' . $d['updated'] : null;
		return ['id' => $d['id'], 'name' => $d['name'], 'title' => (string)($d['fields']['title'] ?? ''), 'correspondent' => $d['correspondent'], 'type' => $d['type'], 'typeLabel' => CustomTypes::label((string)$d['type'], $custom, $lang),
			'date' => $d['date'], 'amount' => $d['amount'], 'currency' => $d['currency'], 'status' => $d['status'], 'thumbUrl' => $thumb, 'pages' => (int)$d['pages'],
			'spaceId' => $d['spaceId'] ?? null, 'shared' => !empty($d['shared']), 'readOnly' => !empty($d['readOnly'])];
	}

	/**
	 * documents by id for this user: their own plus the shared ones of spaces they belong to (phase 3), marked shared/readOnly.
	 * Ids of documents the user may not see simply do not come back.
	 * @param list<int> $ids @return array<int,array> id => document row (shared rows carry the owner's uid)
	 */
	private function docsByIds(string $uid, array $ids): array {
		if ($ids === []) {
			return [];
		}
		$byId = [];
		foreach ($this->store->docs($uid, ['ids' => $ids], count($ids) + 1) as $d) {
			$byId[(int)$d['id']] = $d;
		}
		$missing = array_values(array_diff(array_map('intval', $ids), array_keys($byId)));
		if ($missing !== []) {
			$roles = !$this->settings->spacesEnabled() ? [] : $this->spaceStore->memberships($uid);
			if ($roles !== []) {
				foreach ($this->store->spaceDocs($uid, array_keys($roles), ['ids' => $missing], count($missing) + 1) as $d) {
					$d['shared'] = true;
					$d['readOnly'] = ($roles[$d['spaceId']] ?? '') !== 'editor';
					$d['uid'] = $this->store->docOwner((int)$d['id'])['uid'] ?? $uid;
					$byId[(int)$d['id']] = $d;
				}
			}
		}
		return $byId;
	}

	private function summary(array $case, array $items, int $docs): array {
		[$done, $total] = CaseRules::progress($items);
		$missing = [];
		foreach ($items as $i) {
			if ($i['kind'] === 'document' && !$i['done'] && $i['docId'] === null) {
				$missing[] = ['id' => $i['id'], 'label' => $i['label'], 'type' => $i['type']];
			}
		}
		$dl = CaseRules::deadlines($case, array_map(fn ($i) => $i + ['id' => $i['id']], $items));
		return ['id' => $case['id'], 'title' => $case['title'], 'status' => $case['status'], 'color' => $case['color'], 'icon' => $case['icon'], 'template' => $case['template'], 'start' => $case['start'],
			'created' => $case['created'], 'updated' => $case['updated'], 'closed' => $case['closed'], 'progress' => ['done' => $done, 'total' => $total], 'docs' => $docs,
			'missing' => array_slice($missing, 0, 4), 'missingCount' => count($missing), 'next' => $dl === [] ? null : ['date' => $dl[0]['date'], 'label' => $dl[0]['label']], 'exported' => !empty($case['dossier'])];
	}

	public function overview(string $uid): array {
		$list = $this->cases->cases($uid);
		$items = $this->cases->allItems($uid);
		$counts = $this->cases->docCounts($uid);
		$out = array_map(fn ($c) => $this->summary($c, $items[$c['id']] ?? [], $counts[$c['id']] ?? 0), $list);
		$lang = $this->settings->lang($uid);
		return ['cases' => $out, 'templates' => CaseTemplates::all($lang), 'colors' => CaseRules::colors(), 'icons' => CaseRules::icons(), 'today' => $this->today(), 'tools' => ['merge' => $this->mergeTool() !== null],
			'limits' => ['title' => CaseRules::MAX_TITLE, 'note' => CaseRules::MAX_NOTE, 'label' => CaseRules::MAX_LABEL, 'event' => CaseRules::MAX_EVENT, 'items' => CaseRules::MAX_ITEMS, 'files' => CaseDossier::MAX_FILES, 'bytes' => CaseDossier::MAX_BYTES]];
	}

	/** the cases a document belongs to (for the document view) */
	public function ofDoc(string $uid, int $docId): array {
		if ($this->store->getDoc($uid, $docId) === null) {
			throw new NotFoundException('doc');
		}
		$out = [];
		foreach ($this->cases->casesOfDoc($uid, $docId) as $cid) {
			$c = $this->cases->getCase($uid, $cid);
			if ($c !== null) {
				$out[] = ['id' => $c['id'], 'title' => $c['title'], 'color' => $c['color'], 'icon' => $c['icon'], 'status' => $c['status']];
			}
		}
		return ['cases' => $out];
	}

	// ---- one case ----------------------------------------------------------------------------------------------------------

	public function get(string $uid, int $id): array {
		$case = $this->row($uid, $id);
		$lang = $this->settings->lang($uid);
		$custom = $this->settings->customTypes($uid);
		$items = $this->cases->items($uid, $id);
		$links = $this->cases->caseDocs($uid, $id);
		$ids = array_values(array_unique(array_merge(array_column($links, 'docId'), array_filter(array_column($items, 'docId')))));
		$docs = [];
		foreach ($this->docsByIds($uid, $ids) as $d) {
			$docs[$d['id']] = $this->docOut($d, $lang, $custom);
		}
		$slotOf = [];
		foreach ($items as $i) {
			if ($i['docId'] !== null) {
				$slotOf[$i['docId']] = $i['id'];
			}
		}
		$docList = [];
		foreach ($links as $l) {
			if (isset($docs[$l['docId']])) {
				$docList[] = $docs[$l['docId']] + ['addedAt' => $l['addedAt'], 'slotId' => $slotOf[$l['docId']] ?? null];
			}
		}
		$itemsOut = array_map(fn ($i) => $i + ['doc' => $i['docId'] !== null ? ($docs[$i['docId']] ?? null) : null], $items);
		$events = $this->cases->events($uid, $id);
		$timeline = CaseTimeline::build($docList, $items, $events);
		[$done, $total] = CaseRules::progress($items);
		$dossier = $case['dossier'];
		unset($case['dossier']);
		return ['case' => $case, 'items' => $itemsOut, 'docs' => $docList, 'timeline' => $timeline, 'progress' => ['done' => $done, 'total' => $total], 'today' => $this->today(),
			'dossier' => $dossier === null ? null : ['created' => (int)($dossier['created'] ?? 0), 'count' => (int)($dossier['count'] ?? 0), 'bytes' => (int)($dossier['bytes'] ?? 0), 'missing' => (int)($dossier['missing'] ?? 0),
				'zip' => isset($dossier['files']['zip']) ? ['name' => $dossier['files']['zip']['name'], 'size' => (int)($dossier['files']['zip']['size'] ?? 0), 'path' => $dossier['files']['zip']['path'] ?? ''] : null,
				'pdf' => isset($dossier['files']['pdf']) ? ['name' => $dossier['files']['pdf']['name'], 'size' => (int)($dossier['files']['pdf']['size'] ?? 0), 'path' => $dossier['files']['pdf']['path'] ?? ''] : null],
			'tools' => ['merge' => $this->mergeTool() !== null], 'undo' => $this->undoInfo($uid, $id), 'shares' => $this->caseShares($uid, $case['title'])];
	}

	private function caseShares(string $uid, string $title): array {
		$out = [];
		foreach ($this->settings->json($uid, 'shares', []) as $s) {
			if (($s['case'] ?? null) === $title && count($out) < 5) {
				$out[] = ['token' => $s['token'] ?? '', 'url' => $s['url'] ?? '', 'created' => $s['created'] ?? 0, 'expires' => $s['expires'] ?? null, 'password' => !empty($s['password'])];
			}
		}
		return $out;
	}

	public function create(string $uid, array $in): array {
		$clean = CaseRules::caseInput($in, true);
		$tpl = $in['template'] ?? 'empty';
		if (!is_string($tpl) || !CaseTemplates::exists($tpl)) {
			throw new \InvalidArgumentException('template');
		}
		if ($this->cases->countCases($uid) >= CaseRules::MAX_CASES) {
			throw new \InvalidArgumentException('limit');
		}
		$lang = $this->settings->lang($uid);
		$start = array_key_exists('start_date', $clean) && $clean['start_date'] !== null ? $clean['start_date'] : $this->today();
		$now = $this->now();
		$id = $this->cases->insertCase($uid, ['title' => $clean['title'], 'note' => $clean['note'] ?? '', 'status' => 'open', 'color' => $clean['color'] ?? CaseTemplates::color($tpl), 'icon' => $clean['icon'] ?? CaseTemplates::icon($tpl),
			'template' => $tpl, 'start_date' => $start, 'created' => $now, 'updated' => $now, 'closed' => null]);
		$types = $this->settings->typeKeys($uid);
		foreach (CaseTemplates::build($tpl, $lang, $start) as $pos => $it) {
			$this->cases->insertItem($uid, $id, ['kind' => $it['kind'], 'label' => $it['label'], 'type_key' => $it['type'] !== null && in_array($it['type'], $types, true) ? $it['type'] : null, 'keywords' => $it['keywords'],
				'amount' => null, 'due_date' => $it['due'], 'done' => 0, 'position' => $pos, 'created' => $now, 'updated' => $now]);
		}
		$this->cases->addEvent($uid, $id, 'system', 'created', $this->today(), $now);
		$this->syncCalendar($uid, $id);
		return $this->get($uid, $id);
	}

	public function update(string $uid, int $id, array $in): array {
		$this->row($uid, $id);
		$clean = CaseRules::caseInput($in, false);
		if ($clean !== []) {
			$this->cases->updateCase($uid, $id, $clean + ['updated' => $this->now()]);
		}
		return $this->get($uid, $id);
	}

	public function setStatus(string $uid, int $id, array $in): array {
		$case = $this->row($uid, $id);
		$to = $in['status'] ?? '';
		if (!is_string($to) || !in_array($to, CaseRules::STATUS, true)) {
			throw new \InvalidArgumentException('status');
		}
		if ($case['status'] !== $to) {
			$now = $this->now();
			$this->cases->updateCase($uid, $id, ['status' => $to, 'closed' => $to === 'done' ? $now : null, 'updated' => $now]);
			$this->cases->addEvent($uid, $id, 'system', $to === 'done' ? 'closed' : 'reopened', $this->today(), $now);
			$this->syncCalendar($uid, $id);
		}
		return $this->get($uid, $id);
	}

	/** deletes the case, its checklist, notes and references; never a document or a file */
	public function delete(string $uid, int $id): array {
		$this->row($uid, $id);
		foreach ($this->cases->itemsWithCalendar($uid, $id) as $i) {
			$this->calendar->delete($uid, (string)$i['calUri']);
		}
		$this->cases->deleteCase($uid, $id);
		$u = $this->settings->json($uid, 'case_undo', []);
		unset($u[(string)$id]);
		$this->settings->setJson($uid, 'case_undo', $u);
		return ['ok' => true];
	}

	// ---- checklist ---------------------------------------------------------------------------------------------------------

	public function addItem(string $uid, int $caseId, array $in): array {
		$this->row($uid, $caseId);
		$items = $this->cases->items($uid, $caseId);
		if (count($items) >= CaseRules::MAX_ITEMS) {
			throw new \InvalidArgumentException('limit');
		}
		$c = CaseRules::itemInput($in, true, $this->settings->typeKeys($uid));
		$now = $this->now();
		$pos = $items === [] ? 0 : max(array_column($items, 'position')) + 1;
		$this->cases->insertItem($uid, $caseId, ['kind' => $c['kind'], 'label' => $c['label'], 'type_key' => $c['type_key'] ?? null, 'keywords' => $c['keywords'] ?? '', 'amount' => $c['amount'] ?? null,
			'due_date' => $c['due_date'] ?? null, 'done' => (int)($c['done'] ?? 0), 'position' => $pos, 'created' => $now, 'updated' => $now]);
		$this->touch($uid, $caseId);
		$this->syncCalendar($uid, $caseId);
		return $this->get($uid, $caseId);
	}

	public function updateItem(string $uid, int $caseId, int $itemId, array $in): array {
		$item = $this->cases->getItem($uid, $caseId, $itemId) ?? throw new NotFoundException('item');
		$c = CaseRules::itemInput($in, false, $this->settings->typeKeys($uid));
		// "take the document out of the slot": the document stays in the case, the slot is open again
		if (array_key_exists('docId', $in) && $in['docId'] === null && $item['docId'] !== null) {
			$this->cases->setDocSlot($uid, $caseId, $item['docId'], null);
			$c['doc_id'] = null;
		}
		if (($c['kind'] ?? $item['kind']) === 'task' && $item['docId'] !== null) {
			$this->cases->removeDoc($uid, $caseId, $item['docId']);
		}
		// a changed due date is a new date to remind about
		if (array_key_exists('due_date', $c) && $c['due_date'] !== $item['due']) {
			$c['reminded'] = null;
		}
		if ($c !== []) {
			$this->cases->updateItem($uid, $caseId, $itemId, $c + ['updated' => $this->now()]);
			$this->touch($uid, $caseId);
			$this->syncCalendar($uid, $caseId);
		}
		return $this->get($uid, $caseId);
	}

	public function deleteItem(string $uid, int $caseId, int $itemId): array {
		$item = $this->cases->getItem($uid, $caseId, $itemId) ?? throw new NotFoundException('item');
		if ($item['calUri'] !== null) {
			$this->calendar->delete($uid, $item['calUri']);
		}
		$this->cases->deleteItem($uid, $caseId, $itemId);
		$this->touch($uid, $caseId);
		return $this->get($uid, $caseId);
	}

	// ---- notes ---------------------------------------------------------------------------------------------------------------

	public function addEvent(string $uid, int $caseId, array $in): array {
		$this->row($uid, $caseId);
		if ($this->cases->countEvents($uid, $caseId) >= CaseRules::MAX_EVENTS) {
			throw new \InvalidArgumentException('limit');
		}
		$e = CaseRules::eventInput($in);
		$this->cases->addEvent($uid, $caseId, 'note', $e['body'], $e['event_date'] ?? $this->today(), $this->now());
		$this->touch($uid, $caseId);
		return $this->get($uid, $caseId);
	}

	public function deleteEvent(string $uid, int $caseId, int $eventId): array {
		$this->row($uid, $caseId);
		$this->cases->deleteEvent($uid, $caseId, $eventId);
		return $this->get($uid, $caseId);
	}

	// ---- documents -----------------------------------------------------------------------------------------------------------

	/** the ids that really are documents this user may use in a case (own or shared); any other id is "not found" (no hint whether it exists for someone else) */
	private function ownedDocs(string $uid, array $ids): array {
		$byId = $this->docsByIds($uid, array_map('intval', $ids));
		foreach ($ids as $id) {
			if (!isset($byId[(int)$id])) {
				throw new NotFoundException('doc');
			}
		}
		return $byId;
	}

	/**
	 * puts documents into the case, optionally each into a slot, and remembers what changed for ONE undo
	 * @param list<array{itemId:?int,docId:int}> $pairs
	 */
	private function apply(string $uid, int $caseId, array $pairs): array {
		$items = [];
		foreach ($this->cases->items($uid, $caseId) as $i) {
			$items[$i['id']] = $i;
		}
		$existing = array_column($this->cases->caseDocs($uid, $caseId), 'docId');
		$newDocs = array_diff(array_unique(array_column($pairs, 'docId')), $existing);
		if (count($existing) + count($newDocs) > CaseRules::MAX_DOCS) {
			throw new \InvalidArgumentException('limit');
		}
		$now = $this->now();
		$op = ['at' => $now, 'added' => [], 'slots' => []];
		foreach ($pairs as $p) {
			$docId = $p['docId'];
			$slot = $p['itemId'];
			if (!in_array($docId, $existing, true)) {
				$this->cases->addDoc($uid, $caseId, $docId, $slot, $now);
				$existing[] = $docId;
				$op['added'][] = $docId;
			}
			if ($slot === null) {
				continue;
			}
			// a document fills one slot at a time: it leaves the slot it had
			foreach ($items as $k => $other) {
				if ($other['docId'] === $docId && $other['id'] !== $slot) {
					$op['slots'][] = ['itemId' => $other['id'], 'prev' => $docId];
					$this->cases->updateItem($uid, $caseId, $other['id'], ['doc_id' => null, 'updated' => $now]);
					$items[$k]['docId'] = null;
				}
			}
			$op['slots'][] = ['itemId' => $slot, 'prev' => $items[$slot]['docId']];
			$this->cases->updateItem($uid, $caseId, $slot, ['doc_id' => $docId, 'done' => 0, 'updated' => $now]);
			$this->cases->setDocSlot($uid, $caseId, $docId, $slot);
			$items[$slot]['docId'] = $docId;
		}
		$this->touch($uid, $caseId);
		$this->syncCalendar($uid, $caseId);
		$u = $this->settings->json($uid, 'case_undo', []);
		$u[(string)$caseId] = $op;
		$this->settings->setJson($uid, 'case_undo', array_slice($u, -20, null, true));
		return $op;
	}

	/** @return array{docIds:list<int>,slot:?int} */
	private function attachInput(string $uid, int $caseId, array $in): array {
		$ids = CaseRules::ids($in['docIds'] ?? (isset($in['docId']) ? [$in['docId']] : []));
		if ($ids === []) {
			throw new \InvalidArgumentException('docs');
		}
		$slot = null;
		if (isset($in['itemId']) && $in['itemId'] !== null && $in['itemId'] !== '') {
			if (!is_int($in['itemId']) && !(is_string($in['itemId']) && ctype_digit($in['itemId']))) {
				throw new \InvalidArgumentException('itemId');
			}
			$item = $this->cases->getItem($uid, $caseId, (int)$in['itemId']) ?? throw new NotFoundException('item');
			if ($item['kind'] !== 'document' || count($ids) !== 1) {
				throw new \InvalidArgumentException('itemId');
			}
			$slot = $item['id'];
		}
		$this->ownedDocs($uid, $ids);
		return ['docIds' => $ids, 'slot' => $slot];
	}

	public function attach(string $uid, int $caseId, array $in): array {
		$this->row($uid, $caseId);
		$a = $this->attachInput($uid, $caseId, $in);
		$this->apply($uid, $caseId, array_map(fn ($d) => ['itemId' => $a['slot'], 'docId' => $d], $a['docIds']));
		return $this->get($uid, $caseId) + ['added' => count($a['docIds'])];
	}

	public function detach(string $uid, int $caseId, int $docId): array {
		$this->row($uid, $caseId);
		$this->cases->removeDoc($uid, $caseId, $docId);
		$this->touch($uid, $caseId);
		$this->syncCalendar($uid, $caseId);
		return $this->get($uid, $caseId);
	}

	/** the user confirmed proposals (one or all): every pair is checked again on the server */
	public function fill(string $uid, int $caseId, array $in): array {
		$this->row($uid, $caseId);
		$raw = $in['pairs'] ?? null;
		if (!is_array($raw) || $raw === [] || count($raw) > CaseRules::MAX_ITEMS) {
			throw new \InvalidArgumentException('pairs');
		}
		$items = [];
		foreach ($this->cases->items($uid, $caseId) as $i) {
			$items[$i['id']] = $i;
		}
		$pairs = [];
		$seenItem = [];
		$seenDoc = [];
		foreach ($raw as $p) {
			if (!is_array($p) || !isset($p['itemId'], $p['docId'])) {
				throw new \InvalidArgumentException('pairs');
			}
			$a = CaseRules::ids([$p['itemId']], 1);
			$b = CaseRules::ids([$p['docId']], 1);
			if ($a === [] || $b === []) {
				throw new \InvalidArgumentException('pairs');
			}
			[$itemId, $docId] = [$a[0], $b[0]];
			$it = $items[$itemId] ?? throw new NotFoundException('item');
			if ($it['kind'] !== 'document' || $it['docId'] !== null || isset($seenItem[$itemId]) || isset($seenDoc[$docId])) {
				throw new \InvalidArgumentException('pairs');
			}
			$seenItem[$itemId] = $seenDoc[$docId] = true;
			$pairs[] = ['itemId' => $itemId, 'docId' => $docId];
		}
		$this->ownedDocs($uid, array_column($pairs, 'docId'));
		$this->apply($uid, $caseId, $pairs);
		return $this->get($uid, $caseId) + ['filled' => count($pairs)];
	}

	private function undoInfo(string $uid, int $caseId): ?array {
		$op = $this->settings->json($uid, 'case_undo', [])[(string)$caseId] ?? null;
		if (!is_array($op) || ($op['at'] ?? 0) < $this->now() - self::UNDO_TTL) {
			return null;
		}
		return ['at' => (int)$op['at'], 'docs' => count((array)($op['added'] ?? [])), 'slots' => count((array)($op['slots'] ?? []))];
	}

	/** reverts the last attach or fill of this case, all of it at once */
	public function undo(string $uid, int $caseId): array {
		$this->row($uid, $caseId);
		$u = $this->settings->json($uid, 'case_undo', []);
		$op = $u[(string)$caseId] ?? null;
		if (!is_array($op) || ($op['at'] ?? 0) < $this->now() - self::UNDO_TTL) {
			throw new NotFoundException('undo');
		}
		$now = $this->now();
		$items = [];
		foreach ($this->cases->items($uid, $caseId) as $i) {
			$items[$i['id']] = $i;
		}
		foreach (array_reverse((array)($op['slots'] ?? [])) as $s) {
			$itemId = (int)($s['itemId'] ?? 0);
			if (!isset($items[$itemId])) {
				continue;
			}
			$prev = isset($s['prev']) && $s['prev'] !== null ? (int)$s['prev'] : null;
			$stillThere = $prev === null || $this->store->getDoc($uid, $prev) !== null;
			$this->cases->updateItem($uid, $caseId, $itemId, ['doc_id' => $stillThere ? $prev : null, 'updated' => $now]);
			if ($prev !== null && $stillThere && $this->cases->hasDoc($uid, $caseId, $prev)) {
				$this->cases->setDocSlot($uid, $caseId, $prev, $itemId);
			}
		}
		foreach ((array)($op['added'] ?? []) as $docId) {
			$this->cases->removeDoc($uid, $caseId, (int)$docId);
		}
		unset($u[(string)$caseId]);
		$this->settings->setJson($uid, 'case_undo', $u);
		$this->touch($uid, $caseId);
		$this->syncCalendar($uid, $caseId);
		return $this->get($uid, $caseId);
	}

	// ---- auto-fill ------------------------------------------------------------------------------------------------------------

	/** @return array{start:?string,senders:list<string>,caseText:string,exclude:list<int>} */
	private function scoringContext(string $uid, array $case, array $items, array $records): array {
		$inCase = array_column($this->cases->caseDocs($uid, $case['id']), 'docId');
		$byId = [];
		foreach ($records as $r) {
			$byId[$r['id']] = $r;
		}
		$senders = [];
		foreach ($inCase as $id) {
			if (!empty($byId[$id]['correspondent'])) {
				$senders[] = (string)$byId[$id]['correspondent'];
			}
		}
		return ['start' => $case['start'], 'senders' => array_values(array_unique($senders)), 'caseText' => $case['title'] . ' ' . $case['note'],
			'exclude' => array_values(array_filter(array_column($items, 'docId'), fn ($x) => $x !== null))];
	}

	/** one-tap proposals for every open document slot (nothing is attached) */
	public function suggestions(string $uid, int $caseId): array {
		$case = $this->row($uid, $caseId);
		$items = $this->cases->items($uid, $caseId);
		$open = array_filter($items, fn ($i) => $i['kind'] === 'document' && $i['docId'] === null && !$i['done']);
		if ($open === []) {
			[$done, $total] = CaseRules::progress($items);
			return ['proposals' => [], 'open' => 0, 'found' => 0, 'filled' => $total, 'total' => $total];
		}
		$records = $this->insights->records($uid, true);
		$res = CaseScoring::propose(array_map(fn ($i) => ['id' => $i['id'], 'kind' => $i['kind'], 'label' => $i['label'], 'type' => $i['type'], 'keywords' => $i['keywords'], 'amount' => $i['amount'],
			'docId' => $i['done'] ? -1 : $i['docId']], $items), $records, $this->scoringContext($uid, $case, $items, $records));
		$ids = [];
		foreach ($res['proposals'] as $p) {
			$ids[$p['docId']] = true;
			foreach ($p['alternatives'] as $a) {
				$ids[$a['docId']] = true;
			}
		}
		$lang = $this->settings->lang($uid);
		$custom = $this->settings->customTypes($uid);
		$docs = [];
		foreach ($this->docsByIds($uid, array_keys($ids)) as $d) {
			$docs[$d['id']] = $this->docOut($d, $lang, $custom);
		}
		$proposals = [];
		foreach ($res['proposals'] as $p) {
			if (!isset($docs[$p['docId']])) {
				continue;
			}
			$p['doc'] = $docs[$p['docId']];
			$p['alternatives'] = array_values(array_filter(array_map(function ($a) use ($docs) {
				return isset($docs[$a['docId']]) ? $a + ['doc' => $docs[$a['docId']]] : null;
			}, $p['alternatives'])));
			$proposals[] = $p;
		}
		return ['proposals' => $proposals, 'open' => $res['open'], 'found' => count($proposals), 'filled' => $res['filled'], 'total' => $res['total']];
	}

	/**
	 * documents that arrived (were filed) since a moment, for the "Scan / Upload" shortcut of a slot: offered for the slot the user came from
	 * (or the best open slot); the user still confirms
	 */
	public function arrivals(string $uid, int $caseId, int $since, ?int $slotId): array {
		$case = $this->row($uid, $caseId);
		$since = max($since, $this->now() - 86400);
		$items = $this->cases->items($uid, $caseId);
		$inCase = array_flip(array_column($this->cases->caseDocs($uid, $caseId), 'docId'));
		$slot = null;
		if ($slotId !== null) {
			$slot = $this->cases->getItem($uid, $caseId, $slotId) ?? throw new NotFoundException('item');
			if ($slot['kind'] !== 'document' || $slot['docId'] !== null) {
				$slot = null;
			}
		}
		$records = $this->insights->records($uid, true);
		$fresh = array_values(array_filter($records, fn ($r) => $r['created'] >= $since && !isset($inCase[$r['id']]) && in_array($r['status'], ['filed', 'review'], true)));
		if ($fresh === []) {
			return ['arrivals' => []];
		}
		usort($fresh, fn ($a, $b) => $b['created'] <=> $a['created'] ?: $b['id'] <=> $a['id']);
		$ctx = $this->scoringContext($uid, $case, $items, $records);
		$openItems = array_values(array_filter($items, fn ($i) => $i['kind'] === 'document' && $i['docId'] === null && !$i['done']));
		$lang = $this->settings->lang($uid);
		$custom = $this->settings->customTypes($uid);
		$out = [];
		foreach (array_slice($fresh, 0, 3) as $r) {
			$best = null;
			$bestScore = -1;
			foreach ($openItems as $it) {
				$s = CaseScoring::score(['label' => $it['label'], 'type' => $it['type'], 'keywords' => $it['keywords'], 'amount' => $it['amount']], $r, $ctx)['score'];
				if ($s > $bestScore) {
					$best = $it;
					$bestScore = $s;
				}
			}
			$target = $slot ?? ($bestScore >= CaseScoring::MIN ? $best : null);
			if ($target === null) {
				continue;
			}
			$d = $this->store->getDoc($uid, $r['id']);
			if ($d === null) {
				continue;
			}
			$out[] = ['doc' => $this->docOut($d, $lang, $custom), 'itemId' => $target['id'], 'label' => $target['label']];
		}
		return ['arrivals' => $out];
	}

	// ---- deadlines: radar, calendar -------------------------------------------------------------------------------------------

	/** open to-dos with a due date as radar entries (same shape as the deadlines of documents) */
	public function radar(string $uid): array {
		$today = $this->today();
		$out = [];
		foreach ($this->cases->dueItems($uid) as $i) {
			if ($i['kind'] === 'document' && $i['docId'] !== null) {
				continue;
			}
			$age = Dates::diffDays((string)$i['due'], $today);
			$u = Deadlines::urgency((string)$i['due'], $today);
			if ($u === 'overdue' && $age > 60) {
				continue;
			}
			$out[] = ['id' => null, 'caseId' => $i['caseId'], 'itemId' => $i['id'], 'date' => $i['due'], 'kind' => 'case', 'correspondent' => $i['caseTitle'], 'label' => $i['label'], 'type' => 'other',
				'amount' => null, 'currency' => null, 'urgency' => $u, 'days' => Dates::diffDays($today, (string)$i['due'])];
		}
		return $out;
	}

	/** one calendar event per open to-do with a date (when the user uses the calendar), gone when done, closed or without date; never twice */
	public function syncCalendar(string $uid, int $caseId): void {
		try {
			$case = $this->cases->getCase($uid, $caseId);
			if ($case === null) {
				return;
			}
			$on = $this->settings->get($uid, 'calendar') === '1';
			$alarm = (int)$this->settings->get($uid, 'remind_days');
			$link = $this->urls->linkToRouteAbsolute('paperflow.page.index') . '#case/' . $caseId;
			foreach ($this->cases->items($uid, $caseId) as $i) {
				$open = $case['status'] === 'open' && !$i['done'] && $i['due'] !== null && !($i['kind'] === 'document' && $i['docId'] !== null);
				if (!$open || !$on) {
					if ($i['calUri'] !== null) {
						$this->calendar->delete($uid, $i['calUri']);
						$this->cases->updateItem($uid, $caseId, $i['id'], ['cal_uri' => null]);
					}
					continue;
				}
				$uri = $this->calendar->putCaseItem($uid, $i['id'], $i['label'], $case['title'], (string)$i['due'], $alarm, $link);
				if ($uri !== null && $uri !== $i['calUri']) {
					$this->cases->updateItem($uid, $caseId, $i['id'], ['cal_uri' => $uri]);
				}
			}
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow cases calendar: ' . get_class($e), ['app' => 'paperflow']);
		}
	}

	// ---- dossier ---------------------------------------------------------------------------------------------------------------

	private static function sysText(string $code, string $lang): string {
		return ['en' => ['created' => 'Case created', 'closed' => 'Case closed', 'reopened' => 'Case reopened', 'dossier' => 'Dossier created'],
			'de' => ['created' => 'Vorgang angelegt', 'closed' => 'Vorgang abgeschlossen', 'reopened' => 'Vorgang wieder geöffnet', 'dossier' => 'Mappe erstellt'],
			'it' => ['created' => 'Pratica creata', 'closed' => 'Pratica chiusa', 'reopened' => 'Pratica riaperta', 'dossier' => 'Fascicolo creato']][$lang][$code] ?? $code;
	}

	private function putStream(string $uid, string $folder, string $name, string $path, ?array $prev): array {
		$h = fopen($path, 'rb');
		if ($h === false) {
			throw new \RuntimeException('read');
		}
		try {
			if ($prev !== null && !empty($prev['fileId'])) {
				$n = $this->processor->nodeById($uid, (int)$prev['fileId']);
				if ($n instanceof File) {
					$n->putContent($h);
					return ['path' => (string)$this->processor->userFolder($uid)->getRelativePath($n->getPath()), 'fileId' => (int)$n->getId(), 'name' => $n->getName(), 'size' => (int)filesize($path)];
				}
			}
			$dir = $this->processor->ensureFolder($uid, Settings::cleanPath($folder));
			$base = (string)preg_replace('/(\.[a-z0-9]{1,5})$/i', '', $name);
			$ext = substr($name, strlen($base));
			$final = $name;
			for ($i = 2; $dir->nodeExists($final) && $i < 100; $i++) {
				$final = $base . ' (' . $i . ')' . $ext;
			}
			$f = $dir->newFile($final, $h);
			return ['path' => (string)$this->processor->userFolder($uid)->getRelativePath($f->getPath()), 'fileId' => (int)$f->getId(), 'name' => $final, 'size' => (int)filesize($path)];
		} finally {
			if (is_resource($h)) {
				fclose($h);
			}
		}
	}

	/**
	 * builds the dossier: a ZIP with numbered originals and index.pdf (and one merged PDF when pdfunite or qpdf exist) in /Paperflow/Cases/<name>/.
	 * Files are streamed one by one through a private temp folder: memory stays small however large the dossier is (limits: CaseDossier).
	 */
	public function dossier(string $uid, int $id): array {
		$case = $this->row($uid, $id);
		$lang = $this->settings->lang($uid);
		$custom = $this->settings->customTypes($uid);
		$items = $this->cases->items($uid, $id);
		$links = $this->cases->caseDocs($uid, $id);
		$docIds = array_values(array_unique(array_column($links, 'docId')));
		$docs = array_values($this->docsByIds($uid, $docIds));
		$nodes = [];
		$src = [];
		foreach ($docs as $d) {
			$node = $this->processor->documentFile((string)($d['uid'] ?? $uid), $d['id']);
			if ($node instanceof File) {
				$nodes[$d['id']] = $node;
			}
			$src[] = ['id' => $d['id'], 'date' => $d['date'], 'correspondent' => (string)$d['correspondent'], 'type' => $d['type'], 'typeLabel' => CustomTypes::label((string)$d['type'], $custom, $lang), 'amount' => $d['amount'],
				'currency' => (string)$d['currency'], 'name' => $node instanceof File ? $node->getName() : $d['name'], 'size' => $node instanceof File ? (int)$node->getSize() : 0, 'missing' => !$node instanceof File];
		}
		$plan = CaseDossier::plan($src);
		if ($plan['error'] !== null) {
			throw new CaseLimitException($plan['error'], $plan['limit'], $plan['error'] === 'count' ? $plan['files'] : $plan['bytes']);
		}
		@set_time_limit(300);
		$tmp = sys_get_temp_dir() . '/pfcase' . bin2hex(random_bytes(8));
		if (!@mkdir($tmp, 0700)) {
			throw new \RuntimeException('tmp');
		}
		$made = [];
		try {
			$folder = CaseDossier::folderName($case['title']);
			$entries = $plan['entries'];
			$total = 0;
			foreach ($entries as $e) {
				if ($e['missing']) {
					continue;
				}
				$in = $nodes[$e['docId']]->fopen('r');
				$out = fopen($tmp . '/' . $e['file'], 'wb');
				if (!is_resource($in) || $out === false) {
					throw new \RuntimeException('copy');
				}
				$made[] = $tmp . '/' . $e['file'];
				$copied = (int)stream_copy_to_stream($in, $out, CaseDossier::MAX_FILE_BYTES + 1);
				fclose($in);
				fclose($out);
				$total += $copied;
				if ($copied > CaseDossier::MAX_FILE_BYTES || $total > CaseDossier::MAX_BYTES) {
					throw new CaseLimitException($copied > CaseDossier::MAX_FILE_BYTES ? 'file' : 'size', $copied > CaseDossier::MAX_FILE_BYTES ? CaseDossier::MAX_FILE_BYTES : CaseDossier::MAX_BYTES, $total);
				}
			}
			// index.pdf
			$docNo = [];
			foreach ($entries as $e) {
				$docNo[$e['docId']] = $e['n'];
			}
			$byId = [];
			foreach ($docs as $d) {
				$byId[$d['id']] = $d;
			}
			$list = [];
			foreach ($items as $i) {
				$list[] = ['label' => $i['label'], 'kind' => $i['kind'], 'due' => $i['due'], 'done' => $i['done'] || ($i['kind'] === 'document' && $i['docId'] !== null), 'docNo' => $i['docId'] !== null ? ($docNo[$i['docId']] ?? null) : null];
			}
			$tdocs = array_map(fn ($d) => ['id' => $d['id'], 'date' => $d['date'], 'correspondent' => $d['correspondent'], 'name' => $d['name'], 'typeLabel' => CustomTypes::label((string)$d['type'], $custom, $lang)], $docs);
			$tl = [];
			foreach (CaseTimeline::build($tdocs, $items, $this->cases->events($uid, $id)) as $ev) {
				$text = $ev['kind'] === 'system' ? self::sysText($ev['text'], $lang) : $ev['text'];
				if ($ev['kind'] === 'doc') {
					$text = '#' . sprintf('%02d', $docNo[$ev['docId']] ?? 0) . ' ' . $text . ($ev['sub'] !== '' ? ' (' . $ev['sub'] . ')' : '');
				}
				$tl[] = ['date' => $ev['date'], 'kind' => $ev['kind'], 'text' => $text];
			}
			$mergeTool = $this->mergeTool();
			$mergeable = CaseDossier::mergeable($entries);
			$wantMerge = $mergeTool !== null && $mergeable !== [];
			$indexData = CaseDossier::indexPdf(['title' => $case['title'], 'note' => $case['note'], 'status' => $case['status'], 'start' => $case['start'], 'created' => $case['created'], 'closed' => $case['closed']],
				$entries, $list, $tl, $lang, $this->today(), $wantMerge && count($mergeable) < count(array_filter($entries, fn ($e) => !$e['missing'])));
			file_put_contents($tmp . '/index.pdf', $indexData);
			unset($indexData);
			$made[] = $tmp . '/index.pdf';
			// ZIP
			$zipPath = $tmp . '/dossier.zip';
			$made[] = $zipPath;
			$zip = new \ZipArchive();
			if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
				throw new \RuntimeException('zip');
			}
			$zip->addFile($tmp . '/index.pdf', $folder . '/index.pdf');
			foreach ($entries as $e) {
				if ($e['missing']) {
					continue;
				}
				$entry = $folder . '/' . CaseDossier::entryName($e['file']);
				$zip->addFile($tmp . '/' . $e['file'], $entry);
				if (in_array($e['ext'], ['pdf', 'jpg', 'jpeg', 'png', 'zip', 'heic', 'webp'], true)) {
					$zip->setCompressionName($entry, \ZipArchive::CM_STORE);
				}
			}
			if (!$zip->close()) {
				throw new \RuntimeException('zip_close');
			}
			// one merged PDF (silently skipped without a tool, or when the tool refuses a file)
			$mergedPath = null;
			if ($wantMerge) {
				$mergedPath = $tmp . '/merged.pdf';
				$made[] = $mergedPath;
				$inputs = array_merge([$tmp . '/index.pdf'], array_map(fn ($e) => $tmp . '/' . $e['file'], $mergeable));
				$args = $mergeTool === 'pdfunite' ? array_merge($inputs, [$mergedPath]) : array_merge(['--empty', '--pages'], $inputs, ['--', $mergedPath]);
				$r = $this->tools->run((string)$mergeTool, $args, 120);
				if ($r['code'] !== 0 || !is_file($mergedPath) || filesize($mergedPath) < 100) {
					$this->logger->info('Paperflow cases: merge skipped (' . $mergeTool . ' exit ' . $r['code'] . ')', ['app' => 'paperflow']);
					$mergedPath = null;
				}
			}
			$prev = (array)($case['dossier']['files'] ?? []);
			$dir = self::FOLDER . '/' . $folder;
			$files = ['zip' => $this->putStream($uid, $dir, $folder . '.zip', $zipPath, $prev['zip'] ?? null)];
			if ($mergedPath !== null) {
				$files['pdf'] = $this->putStream($uid, $dir, $folder . '_merged.pdf', $mergedPath, $prev['pdf'] ?? null);
			}
			$now = $this->now();
			$this->cases->updateCase($uid, $id, ['dossier' => ['created' => $now, 'count' => $plan['files'], 'bytes' => $plan['bytes'], 'missing' => count($entries) - $plan['files'], 'files' => $files], 'updated' => $now]);
			$this->cases->addEvent($uid, $id, 'system', 'dossier', $this->today(), $now);
		} finally {
			foreach (array_unique($made) as $f) {
				@unlink($f);
			}
			@rmdir($tmp);
		}
		return $this->get($uid, $id);
	}

	/** the stored dossier file of a case (zip or merged pdf) @return array{node:File,name:string,mime:string} */
	public function dossierFile(string $uid, int $id, string $kind): array {
		$case = $this->row($uid, $id);
		if (!in_array($kind, ['zip', 'pdf'], true)) {
			throw new NotFoundException('kind');
		}
		$f = $case['dossier']['files'][$kind] ?? null;
		$node = is_array($f) && !empty($f['fileId']) ? $this->processor->nodeById($uid, (int)$f['fileId']) : null;
		if (!$node instanceof File) {
			throw new NotFoundException('file');
		}
		return ['node' => $node, 'name' => CaseDossier::entryName($node->getName()), 'mime' => $kind === 'zip' ? 'application/zip' : 'application/pdf'];
	}

	/** a read-only link with an expiry (and an optional password) to the dossier ZIP: reuses the share mechanism of the accountant package */
	public function share(string $uid, int $id, array $in): array {
		$case = $this->row($uid, $id);
		$f = $this->dossierFile($uid, $id, 'zip');
		if ($f['node']->getSize() > CaseDossier::MAX_SHARE_BYTES) {
			throw new CaseLimitException('share', CaseDossier::MAX_SHARE_BYTES, (int)$f['node']->getSize());
		}
		$days = max(1, min(365, (int)($in['days'] ?? 14)));
		$lang = $this->settings->lang($uid);
		$entry = $this->shares->publish($uid, $f['node']->getContent(), $f['name'], $case['title'], (int)($case['dossier']['count'] ?? 0), 0, $days, CaseRules::text($in['password'] ?? '', 200),
			CaseRules::text($in['email'] ?? '', 200), CaseRules::text($in['note'] ?? '', 500), $lang, ['case' => $case['title']]);
		return ['share' => $entry] + $this->get($uid, $id);
	}
}
