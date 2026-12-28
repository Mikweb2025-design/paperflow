<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Db;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;

/** Shared spaces and their members. */
class SpaceStore {
	public function __construct(private IDBConnection $db) {
	}

	private static function space(array $r): array {
		return ['id' => (int)$r['id'], 'owner' => (string)$r['uid'], 'name' => (string)$r['name'], 'folder' => (string)$r['folder'], 'created' => (int)$r['created']];
	}

	public function get(int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_spaces')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : self::space($r);
	}

	/** @return list<array> every space of the instance (repair steps) */
	public function all(): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_spaces')->orderBy('id');
		return array_map([self::class, 'space'], $q->executeQuery()->fetchAll());
	}

	/** @return list<array> the spaces this user owns */
	public function owned(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_spaces')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('id');
		return array_map([self::class, 'space'], $q->executeQuery()->fetchAll());
	}

	public function add(string $owner, string $name, string $folder, int $now): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_spaces')->values(['uid' => $q->createNamedParameter($owner), 'name' => $q->createNamedParameter($name),
			'folder' => $q->createNamedParameter($folder), 'created' => $q->createNamedParameter($now, IQueryBuilder::PARAM_INT)])->executeStatement();
		return $q->getLastInsertId();
	}

	public function delete(int $id): void {
		foreach (['pf_space_members' => 'space_id', 'pf_spaces' => 'id'] as $t => $col) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq($col, $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))->executeStatement();
		}
	}

	/** @return list<array{uid:string,role:string}> */
	public function members(int $spaceId): array {
		$q = $this->db->getQueryBuilder();
		$q->select('uid', 'role')->from('pf_space_members')->where($q->expr()->eq('space_id', $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT)))->orderBy('id');
		return array_map(static fn (array $r): array => ['uid' => (string)$r['uid'], 'role' => (string)$r['role']], $q->executeQuery()->fetchAll());
	}

	/** @return array<int,string> space id => role, for the spaces this user was invited to */
	public function memberships(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('space_id', 'role')->from('pf_space_members')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[(int)$r['space_id']] = (string)$r['role'];
		}
		return $out;
	}

	public function setMember(int $spaceId, string $uid, string $role, int $now): void {
		$this->removeMember($spaceId, $uid);
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_space_members')->values(['space_id' => $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT), 'uid' => $q->createNamedParameter($uid),
			'role' => $q->createNamedParameter($role), 'added' => $q->createNamedParameter($now, IQueryBuilder::PARAM_INT)])->executeStatement();
	}

	public function removeMember(int $spaceId, string $uid): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_space_members')->where($q->expr()->eq('space_id', $q->createNamedParameter($spaceId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	/** the account is deleted: its memberships and its own spaces go */
	public function purgeUser(string $uid): void {
		foreach ($this->owned($uid) as $s) {
			$this->delete($s['id']);
		}
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_space_members')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}
}
