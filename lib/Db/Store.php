<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Db;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;

/** All database access of the app. Every query is filtered by the user id: no cross-user reads. */
class Store {
	private const COLS = ['file_id', 'name', 'path', 'original', 'mime', 'size', 'status', 'type', 'correspondent', 'doc_date', 'amount', 'currency', 'invoice_no', 'iban',
		'due_date', 'due_kind', 'paid', 'tags', 'fields', 'learned', 'confidence', 'engine', 'pages', 'created', 'updated', 'filed_at', 'reminded', 'cal_uri', 'error',
		'warranty_end', 'product', 'tax_cat', 'period', 'dup_of', 'paid_at', 'paid_ref', 'w_reminded', 'paid_tx', 'minhash', 'file_hash', 'asn',
		'mail_sender', 'mail_domain', 'mail_date', 'mail_subject', 'mail_account', 'space_id'];
	private const INTS = ['file_id', 'size', 'amount', 'paid', 'confidence', 'pages', 'created', 'updated', 'filed_at', 'dup_of', 'w_reminded', 'asn', 'mail_account', 'space_id'];

	public function __construct(private IDBConnection $db) {
	}

	/** DB row -> API shape */
	public static function doc(array $r): array {
		$fields = json_decode((string)($r['fields'] ?? ''), true) ?: [];
		return [
			'id' => (int)$r['id'], 'spaceId' => empty($r['space_id']) ? null : (int)$r['space_id'], 'fileId' => (int)$r['file_id'], 'name' => (string)$r['name'], 'path' => (string)$r['path'], 'original' => (string)$r['original'],
			'mime' => (string)$r['mime'], 'size' => (int)$r['size'], 'status' => (string)$r['status'], 'type' => (string)$r['type'],
			'correspondent' => $r['correspondent'] === null ? null : (string)$r['correspondent'], 'date' => $r['doc_date'] === null ? null : (string)$r['doc_date'],
			'amount' => $r['amount'] === null ? null : (int)$r['amount'], 'currency' => $r['currency'] === null ? null : (string)$r['currency'],
			'invoiceNo' => $r['invoice_no'] === null ? null : (string)$r['invoice_no'], 'iban' => $r['iban'] === null ? null : (string)$r['iban'],
			'due' => $r['due_date'] === null ? null : (string)$r['due_date'], 'dueKind' => $r['due_kind'] === null ? null : (string)$r['due_kind'], 'paid' => (int)$r['paid'] === 1,
			'tags' => json_decode((string)($r['tags'] ?? '[]'), true) ?: [], 'fields' => $fields, 'confidence' => round((int)$r['confidence'] / 1000, 3),
			'engine' => (string)$r['engine'], 'pages' => (int)$r['pages'], 'created' => (int)$r['created'], 'updated' => (int)$r['updated'],
			'filedAt' => $r['filed_at'] === null ? null : (int)$r['filed_at'], 'reminded' => $r['reminded'], 'calUri' => $r['cal_uri'], 'error' => $r['error'],
			'learned' => json_decode((string)($r['learned'] ?? ''), true) ?: null,
			'warrantyEnd' => $r['warranty_end'] ?? null, 'product' => $r['product'] ?? null, 'taxCat' => $r['tax_cat'] ?? null, 'period' => $r['period'] ?? null,
			'dupOf' => isset($r['dup_of']) ? (int)$r['dup_of'] : null, 'paidAt' => $r['paid_at'] ?? null, 'paidRef' => $r['paid_ref'] ?? null, 'wReminded' => isset($r['w_reminded']) ? (int)$r['w_reminded'] : null,
			'paidTx' => json_decode((string)($r['paid_tx'] ?? ''), true) ?: null, 'minhash' => $r['minhash'] ?? null, 'fileHash' => $r['file_hash'] ?? null, 'asn' => isset($r['asn']) ? (int)$r['asn'] : null,
			'mailSender' => $r['mail_sender'] ?? null, 'mailDomain' => $r['mail_domain'] ?? null, 'mailDate' => $r['mail_date'] ?? null, 'mailSubject' => $r['mail_subject'] ?? null,
			'mailAccount' => isset($r['mail_account']) ? (int)$r['mail_account'] : null,
			// free text below the type; lives in fields.subcategory (no column), updateDoc() keeps both in step
			'subcategory' => isset($fields['subcategory']) && is_string($fields['subcategory']) && $fields['subcategory'] !== '' ? $fields['subcategory'] : null,
		];
	}

	/** API-ish values -> DB columns */
	public static function row(array $d): array {
		$map = ['fileId' => 'file_id', 'date' => 'doc_date', 'invoiceNo' => 'invoice_no', 'due' => 'due_date', 'dueKind' => 'due_kind', 'filedAt' => 'filed_at', 'calUri' => 'cal_uri',
			'warrantyEnd' => 'warranty_end', 'taxCat' => 'tax_cat', 'dupOf' => 'dup_of', 'paidAt' => 'paid_at', 'paidRef' => 'paid_ref', 'wReminded' => 'w_reminded', 'paidTx' => 'paid_tx', 'fileHash' => 'file_hash',
			'mailSender' => 'mail_sender', 'mailDomain' => 'mail_domain', 'mailDate' => 'mail_date', 'mailSubject' => 'mail_subject', 'mailAccount' => 'mail_account', 'spaceId' => 'space_id'];
		$out = [];
		foreach ($d as $k => $v) {
			$col = $map[$k] ?? $k;
			if (!in_array($col, self::COLS, true)) {
				continue;
			}
			if (in_array($col, ['tags', 'fields', 'learned', 'paid_tx'], true) && is_array($v)) {
				$v = json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			}
			if ($col === 'confidence' && is_float($v)) {
				$v = (int)round($v * 1000);
			}
			if ($col === 'paid') {
				$v = $v ? 1 : 0;
			}
			if (is_string($v) && in_array($col, ['name', 'original', 'correspondent', 'error', 'product', 'paid_ref', 'mail_sender', 'mail_domain', 'mail_subject'], true)) {
				$cap = match ($col) {
					'mail_subject' => 120,
					'mail_sender', 'mail_domain' => 190,
					'correspondent', 'product' => 190,
					default => 255,
				};
				$v = mb_substr($v, 0, $cap);
			}
			$out[$col] = $v;
		}
		return $out;
	}

	private function bind(IQueryBuilder $q, string $col, mixed $v): mixed {
		if ($v === null) {
			return $q->createNamedParameter(null, IQueryBuilder::PARAM_NULL);
		}
		return $q->createNamedParameter($v, in_array($col, self::INTS, true) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR);
	}

	public function insertDoc(string $uid, array $d): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_docs')->setValue('uid', $q->createNamedParameter($uid));
		foreach (self::row($d) as $c => $v) {
			$q->setValue($c, $this->bind($q, $c, $v));
		}
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	/** the document that carries an archive number, if any */
	public function asnOwner(string $uid, int $asn): ?int {
		$q = $this->db->getQueryBuilder();
		$q->select('id')->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('asn', $q->createNamedParameter($asn, IQueryBuilder::PARAM_INT)))->setMaxResults(1);
		$r = $q->executeQuery()->fetchOne();
		return $r === false ? null : (int)$r;
	}

	public function maxAsn(string $uid): int {
		$q = $this->db->getQueryBuilder();
		$q->select($q->func()->max('asn'))->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetchOne();
		return $r === false || $r === null ? 0 : (int)$r;
	}

	public function updateDoc(string $uid, int $id, array $d): void {
		// the subcategory is stored inside the JSON `fields`: merged here so callers (edit, undo, bulk, rules) use it like a column
		if (array_key_exists('subcategory', $d)) {
			$sub = $d['subcategory'];
			if (isset($d['fields']) && is_array($d['fields'])) {
				$fields = $d['fields'];
			} else {
				$q0 = $this->db->getQueryBuilder();
				$q0->select('fields')->from('pf_docs')->where($q0->expr()->eq('id', $q0->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
					->andWhere($q0->expr()->eq('uid', $q0->createNamedParameter($uid)));
				$cur = $q0->executeQuery()->fetchOne();
				$fields = $cur === false ? [] : (json_decode((string)$cur, true) ?: []);
			}
			if (is_string($sub) && $sub !== '') {
				$fields['subcategory'] = $sub;
			} else {
				unset($fields['subcategory']);
			}
			$d['fields'] = $fields;
			unset($d['subcategory']);
		}
		$row = self::row($d);
		if ($row === []) {
			return;
		}
		$q = $this->db->getQueryBuilder();
		$q->update('pf_docs');
		foreach ($row as $c => $v) {
			$q->set($c, $this->bind($q, $c, $v));
		}
		$q->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->executeStatement();
	}

	public function getDoc(string $uid, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_docs')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::doc($r);
	}

	public function byFileId(string $uid, int $fileId): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_docs')->where($q->expr()->eq('file_id', $q->createNamedParameter($fileId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::doc($r);
	}

	/** documents of any user for a file id (file events do not always know the owner) @return list<array> */
	public function allByFileId(int $fileId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('id', 'uid', 'file_id', 'path', 'name')->from('pf_docs')->where($q->expr()->eq('file_id', $q->createNamedParameter($fileId, IQueryBuilder::PARAM_INT)));
		return $q->executeQuery()->fetchAll();
	}

	public function deleteDoc(string $uid, int $id): void {
		foreach (['pf_docs' => 'id', 'pf_text' => 'doc_id', 'pf_log' => 'doc_id', 'pf_case_docs' => 'doc_id'] as $t => $col) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq($col, $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
				->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
		// a document that is gone also leaves the checklist slots it filled (the cases stay)
		$q = $this->db->getQueryBuilder();
		$q->update('pf_case_items')->set('doc_id', $q->createNamedParameter(null, IQueryBuilder::PARAM_INT))->where($q->expr()->eq('doc_id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	/**
	 * @param array{status?:string|list<string>,type?:string,correspondent?:string,correspondents?:list<string>,year?:string,min?:int,max?:int,q?:string,ids?:list<int>,tag?:string,dueFrom?:string,dueTo?:string} $f
	 * @return list<array>
	 */
	public function docs(string $uid, array $f = [], int $limit = 1000): array {
		$q = $this->db->getQueryBuilder();
		$q->select('d.*')->from('pf_docs', 'd')->where($q->expr()->eq('d.uid', $q->createNamedParameter($uid)));
		return $this->filtered($q, $f, $limit);
	}

	/**
	 * the documents of other users that lie in shared spaces the caller is a member of. The caller passes the space ids
	 * from the membership table; nothing else is readable across users. @param list<int> $spaceIds @return list<array>
	 */
	public function spaceDocs(string $me, array $spaceIds, array $f = [], int $limit = 1000): array {
		if ($spaceIds === []) {
			return [];
		}
		$q = $this->db->getQueryBuilder();
		$q->select('d.*')->from('pf_docs', 'd')->where($q->expr()->in('d.space_id', $q->createNamedParameter(array_map('intval', $spaceIds), IQueryBuilder::PARAM_INT_ARRAY)))
			->andWhere($q->expr()->neq('d.uid', $q->createNamedParameter($me)));
		return $this->filtered($q, $f, $limit);
	}

	/** only who owns a document and which space it is in, to decide access @return array{uid:string,spaceId:?int}|null */
	public function docOwner(int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('uid', 'space_id')->from('pf_docs')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : ['uid' => (string)$r['uid'], 'spaceId' => empty($r['space_id']) ? null : (int)$r['space_id']];
	}

	/** the document a log entry belongs to, to decide access (0 = a batch) */
	public function logDocId(int $logId): ?int {
		$q = $this->db->getQueryBuilder();
		$q->select('doc_id')->from('pf_log')->where($q->expr()->eq('id', $q->createNamedParameter($logId, IQueryBuilder::PARAM_INT)));
		$r = $q->executeQuery()->fetchOne();
		return $r === false ? null : (int)$r;
	}

	/** a document changed between personal and shared: its old history (with the old paths) goes */
	public function deleteLogs(string $uid, int $docId): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_log')->where($q->expr()->eq('doc_id', $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	private function filtered(IQueryBuilder $q, array $f, int $limit): array {
		if (isset($f['status'])) {
			$st = (array)$f['status'];
			$q->andWhere($q->expr()->in('d.status', $q->createNamedParameter($st, IQueryBuilder::PARAM_STR_ARRAY)));
		}
		if (!empty($f['type'])) {
			$q->andWhere($q->expr()->eq('d.type', $q->createNamedParameter($f['type'])));
		}
		if (!empty($f['correspondent'])) {
			$q->andWhere($q->expr()->eq('d.correspondent', $q->createNamedParameter($f['correspondent'])));
		}
		if (isset($f['correspondents'])) {
			$q->andWhere($q->expr()->in('d.correspondent', $q->createNamedParameter(array_map('strval', $f['correspondents']) ?: [''], IQueryBuilder::PARAM_STR_ARRAY)));
		}
		if (!empty($f['subcategory'])) {
			// coarse match in SQL (the JSON text), exact (case-insensitive) check below
			$q->andWhere($q->expr()->iLike('d.fields', $q->createNamedParameter('%"subcategory":%' . $this->db->escapeLikeParameter(trim((string)json_encode(mb_strtolower((string)$f['subcategory']), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), '"')) . '%')));
		}
		if (!empty($f['year'])) {
			$q->andWhere($q->expr()->like('d.doc_date', $q->createNamedParameter($this->db->escapeLikeParameter((string)$f['year']) . '%')));
		}
		if (isset($f['min'])) {
			$q->andWhere($q->expr()->gte('d.amount', $q->createNamedParameter((int)$f['min'], IQueryBuilder::PARAM_INT)));
		}
		if (isset($f['max'])) {
			$q->andWhere($q->expr()->lte('d.amount', $q->createNamedParameter((int)$f['max'], IQueryBuilder::PARAM_INT)));
		}
		if (!empty($f['dueFrom'])) {
			$q->andWhere($q->expr()->gte('d.due_date', $q->createNamedParameter($f['dueFrom'])));
		}
		if (!empty($f['dueTo'])) {
			$q->andWhere($q->expr()->lte('d.due_date', $q->createNamedParameter($f['dueTo'])));
		}
		if (!empty($f['tag'])) {
			$q->andWhere($q->expr()->like('d.tags', $q->createNamedParameter('%' . $this->db->escapeLikeParameter(json_encode((string)$f['tag'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) . '%')));
		}
		if (isset($f['ids'])) {
			$q->andWhere($q->expr()->in('d.id', $q->createNamedParameter(array_map('intval', $f['ids']) ?: [0], IQueryBuilder::PARAM_INT_ARRAY)));
		}
		if (!empty($f['q'])) {
			$term = '%' . $this->db->escapeLikeParameter(trim((string)$f['q'])) . '%';
			$q->leftJoin('d', 'pf_text', 't', $q->expr()->eq('t.doc_id', 'd.id'));
			$q->andWhere($q->expr()->orX(
				$q->expr()->iLike('t.content', $q->createNamedParameter($term)),
				$q->expr()->iLike('d.name', $q->createNamedParameter($term)),
				$q->expr()->iLike('d.correspondent', $q->createNamedParameter($term)),
				$q->expr()->iLike('d.invoice_no', $q->createNamedParameter($term)),
				$q->expr()->iLike('d.tags', $q->createNamedParameter($term)),
			));
		}
		$q->orderBy('d.doc_date', 'DESC')->addOrderBy('d.id', 'DESC')->setMaxResults($limit);
		$docs = array_map([self::class, 'doc'], $q->executeQuery()->fetchAll());
		if (!empty($f['subcategory'])) {
			$want = mb_strtolower((string)$f['subcategory']);
			$docs = array_values(array_filter($docs, static fn ($d) => mb_strtolower((string)($d['subcategory'] ?? '')) === $want));
		}
		return $docs;
	}

	/** every spelling of a sender the user's documents carry @return list<string> */
	public function correspondentNames(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->selectDistinct('correspondent')->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->andWhere($q->expr()->isNotNull('correspondent'));
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[] = (string)$r['correspondent'];
		}
		return $out;
	}

	/** how many documents of the user have this type */
	public function countType(string $uid, string $type): int {
		$q = $this->db->getQueryBuilder();
		$q->select($q->func()->count('*'))->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('type', $q->createNamedParameter($type)));
		return (int)$q->executeQuery()->fetchOne();
	}

	/** every document of the user with type $from gets type $to (a deleted custom type goes back to "other"); returns the number of documents */
	public function reassignType(string $uid, string $from, string $to): int {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_docs')->set('type', $q->createNamedParameter($to))->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('type', $q->createNamedParameter($from)));
		return $q->executeStatement();
	}

	public function setText(string $uid, int $docId, string $text): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_text')->where($q->expr()->eq('doc_id', $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT)))->executeStatement();
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_text')->values(['doc_id' => $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT), 'uid' => $q->createNamedParameter($uid), 'content' => $q->createNamedParameter($text)])->executeStatement();
	}

	public function getText(string $uid, int $docId): string {
		$q = $this->db->getQueryBuilder();
		$q->select('content')->from('pf_text')->where($q->expr()->eq('doc_id', $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? '' : (string)$r['content'];
	}

	/** texts of many documents at once (capped) @return array<int,string> */
	public function texts(string $uid, array $ids, int $cap = 6000): array {
		$out = [];
		foreach (array_chunk(array_values(array_unique(array_map('intval', $ids))), 500) as $chunk) {
			$q = $this->db->getQueryBuilder();
			$q->select('doc_id', 'content')->from('pf_text')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
				->andWhere($q->expr()->in('doc_id', $q->createNamedParameter($chunk, IQueryBuilder::PARAM_INT_ARRAY)));
			foreach ($q->executeQuery()->fetchAll() as $r) {
				$out[(int)$r['doc_id']] = mb_substr((string)$r['content'], 0, $cap);
			}
		}
		return $out;
	}

	/** warranties ending between from and to, all users @return list<array> */
	public function warrantiesEnding(string $from, string $to): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_docs')->where($q->expr()->gte('warranty_end', $q->createNamedParameter($from)))
			->andWhere($q->expr()->lte('warranty_end', $q->createNamedParameter($to)))
			->andWhere($q->expr()->eq('status', $q->createNamedParameter('filed')))->setMaxResults(2000);
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$d = self::doc($r);
			$d['uid'] = (string)$r['uid'];
			$out[] = $d;
		}
		return $out;
	}

	/** search snippets for the unified search: matching documents with the text around the hit @return list<array> */
	public function search(string $uid, string $term, int $limit, int $offset): array {
		$docs = $this->docs($uid, ['q' => $term, 'status' => ['filed', 'review']], $limit + $offset);
		return array_slice($docs, $offset, $limit);
	}

	// ---- undo log ----------------------------------------------------------------------------------------------

	public function addLog(string $uid, int $docId, string $kind, array $entries, int $now, ?string $actor = null): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_log')->values([
			'uid' => $q->createNamedParameter($uid), 'doc_id' => $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT), 'kind' => $q->createNamedParameter($kind),
			'entries' => $q->createNamedParameter(json_encode($entries, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)), 'created' => $q->createNamedParameter($now, IQueryBuilder::PARAM_INT),
			// who acted when it differs from the owner of the data (shared space): null when unknown (jobs, older rows)
			'actor' => $actor === null ? $q->createNamedParameter(null, IQueryBuilder::PARAM_NULL) : $q->createNamedParameter($actor),
		])->executeStatement();
		return $q->getLastInsertId();
	}

	private static function log(array $r): array {
		return ['id' => (int)$r['id'], 'docId' => (int)$r['doc_id'], 'kind' => (string)$r['kind'], 'entries' => json_decode((string)$r['entries'], true) ?: [],
			'created' => (int)$r['created'], 'undone' => $r['undone'] === null ? null : (int)$r['undone'], 'actor' => $r['actor'] ?? null];
	}

	public function getLog(string $uid, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_log')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::log($r);
	}

	/** @return list<array> newest first */
	public function logs(string $uid, ?int $docId = null, int $limit = 50): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_log')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		if ($docId !== null) {
			$q->andWhere($q->expr()->eq('doc_id', $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT)));
		}
		$q->orderBy('id', 'DESC')->setMaxResults($limit);
		return array_map([self::class, 'log'], $q->executeQuery()->fetchAll());
	}

	public function markUndone(string $uid, int $id, int $now): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_log')->set('undone', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))
			->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	// ---- rules -------------------------------------------------------------------------------------------------

	/** @return list<array> in order */
	public function rules(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_rules')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('position')->addOrderBy('id');
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$d = json_decode((string)$r['data'], true) ?: [];
			$d['id'] = (int)$r['id'];
			$d['position'] = (int)$r['position'];
			$out[] = $d;
		}
		return $out;
	}

	public function saveRule(string $uid, array $rule): int {
		$data = json_encode(array_diff_key($rule, ['id' => 1, 'position' => 1]), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
		$pos = (int)($rule['position'] ?? 0);
		if (!empty($rule['id'])) {
			$q = $this->db->getQueryBuilder();
			$q->update('pf_rules')->set('data', $q->createNamedParameter($data))->set('position', $q->createNamedParameter($pos, IQueryBuilder::PARAM_INT))
				->where($q->expr()->eq('id', $q->createNamedParameter((int)$rule['id'], IQueryBuilder::PARAM_INT)))
				->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
			return (int)$rule['id'];
		}
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_rules')->values(['uid' => $q->createNamedParameter($uid), 'position' => $q->createNamedParameter($pos, IQueryBuilder::PARAM_INT), 'data' => $q->createNamedParameter($data)])->executeStatement();
		return $q->getLastInsertId();
	}

	public function deleteRule(string $uid, int $id): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_rules')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	// ---- learned memory ----------------------------------------------------------------------------------------

	/** the learned memory of one scope: $spaceId null/0 = personal, otherwise the memory of that shared space */
	public function memory(string $uid, ?int $spaceId = null): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('data')->from($spaceId ? 'pf_space_memory' : 'pf_memory')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		if ($spaceId) {
			$q->andWhere($q->expr()->eq('space_id', $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT)));
		}
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : (json_decode((string)$r['data'], true) ?: null);
	}

	public function saveMemory(string $uid, array $mem, int $now, ?int $spaceId = null): void {
		$table = $spaceId ? 'pf_space_memory' : 'pf_memory';
		$data = json_encode($mem, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
		$q = $this->db->getQueryBuilder();
		$q->update($table)->set('data', $q->createNamedParameter($data))->set('updated', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))
			->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		if ($spaceId) {
			$q->andWhere($q->expr()->eq('space_id', $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT)));
		}
		if ($q->executeStatement() === 0) {
			$row = ['uid' => $uid, 'data' => $data];
			$q = $this->db->getQueryBuilder();
			$values = array_map(static fn ($v) => $q->createNamedParameter($v), $row) + ['updated' => $q->createNamedParameter($now, IQueryBuilder::PARAM_INT)];
			if ($spaceId) {
				$values['space_id'] = $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT);
			}
			$q->insert($table)->values($values)->executeStatement();
		}
	}

	// ---- reminder recipients (shared documents) -------------------------------------------------------------------

	/** did this user already get the reminder of this kind for this document and date/bucket? */
	public function reminderSent(int $docId, string $kind, string $uid, string $due, int $bucket = 0): bool {
		$q = $this->db->getQueryBuilder();
		$q->select('id')->from('pf_reminder_sent')->where($q->expr()->eq('doc_id', $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('kind', $q->createNamedParameter($kind)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('due', $q->createNamedParameter($due)))->andWhere($q->expr()->eq('bucket', $q->createNamedParameter($bucket, IQueryBuilder::PARAM_INT)));
		return $q->executeQuery()->fetch() !== false;
	}

	public function markReminderSent(int $docId, string $kind, string $uid, string $due, int $bucket, int $now): void {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_reminder_sent')->values(['doc_id' => $q->createNamedParameter($docId, IQueryBuilder::PARAM_INT), 'kind' => $q->createNamedParameter($kind),
			'uid' => $q->createNamedParameter($uid), 'due' => $q->createNamedParameter($due), 'bucket' => $q->createNamedParameter($bucket, IQueryBuilder::PARAM_INT),
			'sent_at' => $q->createNamedParameter($now, IQueryBuilder::PARAM_INT)])->executeStatement();
	}

	// ---- expense reports ---------------------------------------------------------------------------------------

	private const REPORT_COLS = ['number', 'status', 'title', 'currency', 'total', 'items', 'from_date', 'to_date', 'data', 'created', 'updated'];
	private const REPORT_INTS = ['total', 'items', 'created', 'updated'];

	public static function report(array $r): array {
		$d = json_decode((string)($r['data'] ?? ''), true);
		return ['id' => (int)$r['id'], 'number' => (string)$r['number'], 'status' => (string)$r['status'], 'title' => (string)$r['title'], 'currency' => (string)$r['currency'],
			'total' => (int)$r['total'], 'items' => (int)$r['items'], 'from' => $r['from_date'], 'to' => $r['to_date'], 'created' => (int)$r['created'], 'updated' => (int)$r['updated'], 'data' => is_array($d) ? $d : []];
	}

	/** @return list<array> newest first, with the stored data */
	public function reports(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_reports')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('created', 'DESC')->addOrderBy('id', 'DESC')->setMaxResults(500);
		return array_map([self::class, 'report'], $q->executeQuery()->fetchAll());
	}

	public function getReport(string $uid, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_reports')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::report($r);
	}

	/** @param array{number:string,status:string,title:string,currency:string,total:int,items:int,from_date:?string,to_date:?string,data:array,created:int,updated:int} $r */
	public function insertReport(string $uid, array $r): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_reports')->setValue('uid', $q->createNamedParameter($uid));
		foreach (self::REPORT_COLS as $c) {
			$v = $r[$c] ?? null;
			if ($c === 'data') {
				$v = json_encode($v ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			}
			$q->setValue($c, $q->createNamedParameter($v, in_array($c, self::REPORT_INTS, true) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR));
		}
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	public function updateReport(string $uid, int $id, array $r): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_reports');
		$n = 0;
		foreach (self::REPORT_COLS as $c) {
			if (!array_key_exists($c, $r)) {
				continue;
			}
			$v = $r[$c];
			if ($c === 'data') {
				$v = json_encode($v ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			}
			$q->set($c, $q->createNamedParameter($v, in_array($c, self::REPORT_INTS, true) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR));
			$n++;
		}
		if ($n === 0) {
			return;
		}
		$q->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	public function deleteReport(string $uid, int $id): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_reports')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	/** the ids of every document of a user, without the usual limit (for the clean-up when the account is deleted) @return list<int> */
	public function docIds(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('id')->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$ids = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$ids[] = (int)$r['id'];
		}
		return $ids;
	}

	/** every document of a user with what lies outside the database (file, calendar entry), without the usual limit (factory reset) @return list<array{id:int,fileId:int,calUri:?string,path:string}> */
	public function fileRefs(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('id', 'file_id', 'cal_uri', 'path')->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[] = ['id' => (int)$r['id'], 'fileId' => (int)$r['file_id'], 'calUri' => ($r['cal_uri'] ?? '') !== '' ? (string)$r['cal_uri'] : null, 'path' => (string)($r['path'] ?? '')];
		}
		return $out;
	}

	/** every folder Paperflow made for a user, from its log (factory reset) @return list<string> */
	public function madeFolders(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('entries')->from('pf_log')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->like('entries', $q->createNamedParameter('%"op":"mkdir"%')));
		$out = [];
		$r = $q->executeQuery();
		while ($row = $r->fetch()) {
			foreach (json_decode((string)$row['entries'], true) ?: [] as $e) {
				if (($e['op'] ?? '') === 'mkdir' && is_string($e['path'] ?? null)) {
					$out[$e['path']] = true;
				}
			}
		}
		$r->closeCursor();
		return array_map('strval', array_keys($out));
	}

	/** empties the named tables for one user; only the tables of the factory reset are accepted @param list<string> $tables */
	public function wipe(string $uid, array $tables): void {
		foreach ($tables as $t) {
			if (!\OCA\Paperflow\Domain\Reset::allowedTable($t)) {
				throw new \InvalidArgumentException('table');
			}
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
	}

		/** removes everything of a user (account deleted) */
	public function purgeUser(string $uid): void {
		foreach (['pf_docs', 'pf_text', 'pf_log', 'pf_rules', 'pf_memory', 'pf_reports', 'pf_case_events', 'pf_case_items', 'pf_case_docs', 'pf_cases',
			'pf_mail_runs', 'pf_mail_seen', 'pf_mail_hashes', 'pf_mail_cursors', 'pf_mail_accounts', 'pf_reminder_sent', 'pf_space_memory'] as $t) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
	}

	/** documents with a due date between from and to that have not been reminded for that date, all users @return list<array> */
	public function dueForReminder(string $from, string $to): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_docs')->where($q->expr()->gte('due_date', $q->createNamedParameter($from)))
			->andWhere($q->expr()->lte('due_date', $q->createNamedParameter($to)))
			->andWhere($q->expr()->eq('paid', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->in('status', $q->createNamedParameter(['filed', 'review'], IQueryBuilder::PARAM_STR_ARRAY)))
			->setMaxResults(2000);
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$d = self::doc($r);
			$d['uid'] = (string)$r['uid'];
			$out[] = $d;
		}
		return $out;
	}
}
