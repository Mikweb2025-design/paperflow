<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Db;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;

/** Database access for cases, their documents (references), checklist items and timeline entries. Every query is filtered by the user id. */
class CaseStore {
	public const TABLES = ['pf_case_events', 'pf_case_items', 'pf_case_docs', 'pf_cases'];

	public function __construct(private IDBConnection $db) {
	}

	private function int(IQueryBuilder $q, int $v): string {
		return $q->createNamedParameter($v, IQueryBuilder::PARAM_INT);
	}

	// ---- cases ---------------------------------------------------------------------------------------------------------

	public static function case(array $r): array {
		$d = json_decode((string)($r['dossier'] ?? ''), true);
		return ['id' => (int)$r['id'], 'title' => (string)$r['title'], 'note' => (string)($r['note'] ?? ''), 'status' => (string)$r['status'], 'color' => (string)$r['color'], 'icon' => (string)$r['icon'],
			'template' => $r['template'] === null ? null : (string)$r['template'], 'start' => $r['start_date'] === null ? null : (string)$r['start_date'], 'dossier' => is_array($d) ? $d : null,
			'created' => (int)$r['created'], 'updated' => (int)$r['updated'], 'closed' => $r['closed'] === null ? null : (int)$r['closed']];
	}

	/** @return list<array> most recently touched first */
	public function cases(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_cases')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('updated', 'DESC')->addOrderBy('id', 'DESC')->setMaxResults(500);
		return array_map([self::class, 'case'], $q->executeQuery()->fetchAll());
	}

	public function getCase(string $uid, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_cases')->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::case($r);
	}

	public function countCases(string $uid): int {
		$q = $this->db->getQueryBuilder();
		$q->select($q->func()->count('*', 'n'))->from('pf_cases')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		return (int)$q->executeQuery()->fetchOne();
	}

	/** @param array{title:string,note:?string,status:string,color:string,icon:string,template:?string,start_date:?string,created:int,updated:int,closed:?int} $c */
	public function insertCase(string $uid, array $c): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_cases')->setValue('uid', $q->createNamedParameter($uid));
		foreach (['title', 'note', 'status', 'color', 'icon', 'template', 'start_date'] as $k) {
			$q->setValue($k, $q->createNamedParameter($c[$k] ?? null));
		}
		foreach (['created', 'updated'] as $k) {
			$q->setValue($k, $this->int($q, (int)$c[$k]));
		}
		$q->setValue('closed', $q->createNamedParameter($c['closed'] ?? null, IQueryBuilder::PARAM_INT));
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	/** @param array<string,mixed> $c title, note, status, color, icon, start_date, dossier (array), updated, closed */
	public function updateCase(string $uid, int $id, array $c): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_cases');
		$n = 0;
		foreach ($c as $k => $v) {
			if (!in_array($k, ['title', 'note', 'status', 'color', 'icon', 'start_date', 'dossier', 'updated', 'closed'], true)) {
				continue;
			}
			if ($k === 'dossier') {
				$v = $v === null ? null : json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			}
			$q->set($k, $q->createNamedParameter($v, in_array($k, ['updated', 'closed'], true) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR));
			$n++;
		}
		if ($n > 0) {
			$q->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
	}

	/** deletes the case and everything that belongs to it (never a document) */
	public function deleteCase(string $uid, int $id): void {
		foreach (['pf_case_events', 'pf_case_items', 'pf_case_docs'] as $t) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq('case_id', $this->int($q, $id)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_cases')->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	// ---- documents of a case --------------------------------------------------------------------------------------------

	/** @return list<array{id:int,caseId:int,docId:int,slotId:?int,addedAt:int}> */
	public function caseDocs(string $uid, int $caseId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_case_docs')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('added_at')->addOrderBy('id')->setMaxResults(1000);
		return array_map(fn ($r) => ['id' => (int)$r['id'], 'caseId' => (int)$r['case_id'], 'docId' => (int)$r['doc_id'], 'slotId' => $r['slot_id'] === null ? null : (int)$r['slot_id'], 'addedAt' => (int)$r['added_at']], $q->executeQuery()->fetchAll());
	}

	/** the cases a document belongs to: [caseId, ...] */
	public function casesOfDoc(string $uid, int $docId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('case_id')->from('pf_case_docs')->where($q->expr()->eq('doc_id', $this->int($q, $docId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		return array_map(fn ($r) => (int)$r['case_id'], $q->executeQuery()->fetchAll());
	}

	/** document id => number of cases (for the cards of the archive) @return array<int,int> */
	public function caseCountsByDoc(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('doc_id', $q->func()->count('*', 'n'))->from('pf_case_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->groupBy('doc_id');
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[(int)$r['doc_id']] = (int)$r['n'];
		}
		return $out;
	}

	public function hasDoc(string $uid, int $caseId, int $docId): bool {
		$q = $this->db->getQueryBuilder();
		$q->select('id')->from('pf_case_docs')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('doc_id', $this->int($q, $docId)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->setMaxResults(1);
		return $q->executeQuery()->fetch() !== false;
	}

	public function addDoc(string $uid, int $caseId, int $docId, ?int $slotId, int $now): void {
		if ($this->hasDoc($uid, $caseId, $docId)) {
			return;
		}
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_case_docs')->setValue('uid', $q->createNamedParameter($uid))->setValue('case_id', $this->int($q, $caseId))->setValue('doc_id', $this->int($q, $docId))
			->setValue('slot_id', $q->createNamedParameter($slotId, IQueryBuilder::PARAM_INT))->setValue('added_at', $this->int($q, $now))->executeStatement();
	}

	public function setDocSlot(string $uid, int $caseId, int $docId, ?int $slotId): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_docs')->set('slot_id', $q->createNamedParameter($slotId, IQueryBuilder::PARAM_INT))->where($q->expr()->eq('case_id', $this->int($q, $caseId)))
			->andWhere($q->expr()->eq('doc_id', $this->int($q, $docId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	public function removeDoc(string $uid, int $caseId, int $docId): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_case_docs')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('doc_id', $this->int($q, $docId)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_items')->set('doc_id', $q->createNamedParameter(null, IQueryBuilder::PARAM_INT))->where($q->expr()->eq('case_id', $this->int($q, $caseId)))
			->andWhere($q->expr()->eq('doc_id', $this->int($q, $docId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	// ---- items -----------------------------------------------------------------------------------------------------------

	public static function item(array $r): array {
		return ['id' => (int)$r['id'], 'caseId' => (int)$r['case_id'], 'position' => (int)$r['position'], 'kind' => (string)$r['kind'], 'label' => (string)$r['label'],
			'type' => $r['type_key'] === null ? null : (string)$r['type_key'], 'keywords' => (string)($r['keywords'] ?? ''), 'amount' => $r['amount'] === null ? null : (int)$r['amount'],
			'due' => $r['due_date'] === null ? null : (string)$r['due_date'], 'done' => (int)$r['done'] === 1, 'docId' => $r['doc_id'] === null ? null : (int)$r['doc_id'],
			'calUri' => $r['cal_uri'] === null ? null : (string)$r['cal_uri'], 'reminded' => $r['reminded'] === null ? null : (string)$r['reminded']];
	}

	/** @return list<array> */
	public function items(string $uid, int $caseId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_case_items')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('position')->addOrderBy('id')->setMaxResults(200);
		return array_map([self::class, 'item'], $q->executeQuery()->fetchAll());
	}

	/** the checklist items of all cases of a user: case id => items @return array<int,list<array>> */
	public function allItems(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_case_items')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('case_id')->addOrderBy('position')->addOrderBy('id')->setMaxResults(30000);
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[(int)$r['case_id']][] = self::item($r);
		}
		return $out;
	}

	/** case id => number of documents @return array<int,int> */
	public function docCounts(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('case_id', $q->func()->count('*', 'n'))->from('pf_case_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->groupBy('case_id');
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[(int)$r['case_id']] = (int)$r['n'];
		}
		return $out;
	}

	public function getItem(string $uid, int $caseId, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_case_items')->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::item($r);
	}

	/** @param array{kind:string,label:string,type_key:?string,keywords:?string,amount:?int,due_date:?string,done?:int,doc_id?:?int,position:int,created:int,updated:int} $i */
	public function insertItem(string $uid, int $caseId, array $i): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_case_items')->setValue('uid', $q->createNamedParameter($uid))->setValue('case_id', $this->int($q, $caseId));
		foreach (['kind', 'label', 'type_key', 'keywords', 'due_date'] as $k) {
			$q->setValue($k, $q->createNamedParameter($i[$k] ?? null));
		}
		$q->setValue('amount', $q->createNamedParameter($i['amount'] ?? null, IQueryBuilder::PARAM_INT));
		$q->setValue('doc_id', $q->createNamedParameter($i['doc_id'] ?? null, IQueryBuilder::PARAM_INT));
		foreach (['position', 'done', 'created', 'updated'] as $k) {
			$q->setValue($k, $this->int($q, (int)($i[$k] ?? 0)));
		}
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	/** @param array<string,mixed> $i label, kind, type_key, keywords, amount, due_date, done, doc_id, cal_uri, reminded, position, updated */
	public function updateItem(string $uid, int $caseId, int $id, array $i): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_items');
		$n = 0;
		$ints = ['amount' => 1, 'doc_id' => 1, 'done' => 1, 'position' => 1, 'updated' => 1];
		foreach ($i as $k => $v) {
			if (!in_array($k, ['kind', 'label', 'type_key', 'keywords', 'amount', 'due_date', 'done', 'doc_id', 'cal_uri', 'reminded', 'position', 'updated'], true)) {
				continue;
			}
			$q->set($k, $q->createNamedParameter($v, isset($ints[$k]) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR));
			$n++;
		}
		if ($n > 0) {
			$q->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
	}

	public function deleteItem(string $uid, int $caseId, int $id): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_case_items')->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_docs')->set('slot_id', $q->createNamedParameter(null, IQueryBuilder::PARAM_INT))->where($q->expr()->eq('slot_id', $this->int($q, $id)))->andWhere($q->expr()->eq('case_id', $this->int($q, $caseId)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	/** open items with a due date of open cases of this user (radar, calendar) @return list<array> items with the case */
	public function openDueItems(string $uid): array {
		return $this->dueItems($uid);
	}

	/** open items with a due date between two dates for all users, or one user (reminders) @return list<array> */
	public function dueItems(?string $uid = null, ?string $from = null, ?string $to = null): array {
		$q = $this->db->getQueryBuilder();
		$q->select('i.*', 'c.title AS case_title', 'c.status AS case_status', 'i.uid AS owner')->from('pf_case_items', 'i')->innerJoin('i', 'pf_cases', 'c', $q->expr()->eq('c.id', 'i.case_id'))
			->where($q->expr()->isNotNull('i.due_date'))->andWhere($q->expr()->eq('c.status', $q->createNamedParameter('open')))->andWhere($q->expr()->eq('i.done', $this->int($q, 0)));
		if ($uid !== null) {
			$q->andWhere($q->expr()->eq('i.uid', $q->createNamedParameter($uid)));
		}
		if ($from !== null) {
			$q->andWhere($q->expr()->gte('i.due_date', $q->createNamedParameter($from)));
		}
		if ($to !== null) {
			$q->andWhere($q->expr()->lte('i.due_date', $q->createNamedParameter($to)));
		}
		$q->orderBy('i.due_date')->setMaxResults(3000);
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[] = self::item($r) + ['caseTitle' => (string)$r['case_title'], 'uid' => (string)$r['owner']];
		}
		return $out;
	}

	/** items of a case with a calendar entry (to clean up) */
	public function itemsWithCalendar(string $uid, int $caseId): array {
		return array_values(array_filter($this->items($uid, $caseId), fn ($i) => $i['calUri'] !== null));
	}

	// ---- timeline --------------------------------------------------------------------------------------------------------

	public function events(string $uid, int $caseId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_case_events')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('created')->addOrderBy('id')->setMaxResults(1000);
		return array_map(fn ($r) => ['id' => (int)$r['id'], 'kind' => (string)$r['kind'], 'text' => (string)($r['body'] ?? ''), 'date' => $r['event_date'] === null ? null : (string)$r['event_date'], 'created' => (int)$r['created']], $q->executeQuery()->fetchAll());
	}

	public function countEvents(string $uid, int $caseId): int {
		$q = $this->db->getQueryBuilder();
		$q->select($q->func()->count('*', 'n'))->from('pf_case_events')->where($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		return (int)$q->executeQuery()->fetchOne();
	}

	public function addEvent(string $uid, int $caseId, string $kind, string $body, ?string $date, int $now): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_case_events')->setValue('uid', $q->createNamedParameter($uid))->setValue('case_id', $this->int($q, $caseId))->setValue('kind', $q->createNamedParameter($kind))
			->setValue('body', $q->createNamedParameter($body))->setValue('event_date', $q->createNamedParameter($date))->setValue('created', $this->int($q, $now))->executeStatement();
		return $q->getLastInsertId();
	}

	public function deleteEvent(string $uid, int $caseId, int $id): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_case_events')->where($q->expr()->eq('id', $this->int($q, $id)))->andWhere($q->expr()->eq('case_id', $this->int($q, $caseId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('kind', $q->createNamedParameter('note')))->executeStatement();
	}

	// ---- cascades --------------------------------------------------------------------------------------------------------

	/** a document is gone: references and matches disappear, cases stay. Returns the case ids that were touched. */
	public function forgetDoc(string $uid, int $docId): array {
		$cases = $this->casesOfDoc($uid, $docId);
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_case_docs')->where($q->expr()->eq('doc_id', $this->int($q, $docId)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_items')->set('doc_id', $q->createNamedParameter(null, IQueryBuilder::PARAM_INT))->where($q->expr()->eq('doc_id', $this->int($q, $docId)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		return $cases;
	}

	public function purgeUser(string $uid): void {
		foreach (self::TABLES as $t) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
	}
}
