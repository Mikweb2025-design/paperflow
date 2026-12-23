<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;
use OCP\Security\ICrypto;

/**
 * Database access for Mail-in. Every query is filtered by uid.
 * Passwords are encrypted with ICrypto before they touch the database and are never part of a public shape.
 */
class MailStore {
	public function __construct(private IDBConnection $db, private ICrypto $crypto) {
	}

	/** @return list<array<string,mixed>> */
	public function accounts(string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_mail_accounts')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))->orderBy('id', 'ASC');
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[] = self::publicAccount($r);
		}
		return $out;
	}

	public function account(string $uid, int $id): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_mail_accounts')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : $r;
	}

	/** public shape: never includes password or ciphertext */
	public static function publicAccount(array $r): array {
		$senders = json_decode((string)($r['allowed_senders'] ?? '[]'), true);
		return [
			'id' => (int)$r['id'], 'label' => (string)$r['label'], 'provider' => $r['provider'] ?? null,
			'host' => (string)$r['host'], 'port' => (int)$r['port'], 'security' => (string)$r['security'], 'username' => (string)$r['username'],
			'hasPin' => !empty($r['pin']), 'pin' => $r['pin'] !== null && $r['pin'] !== '' ? (string)$r['pin'] : null,
			'hasPassword' => (string)($r['password'] ?? '') !== '',
			'folder' => (string)$r['folder'], 'ruleMode' => (string)$r['rule_mode'], 'allowedSenders' => is_array($senders) ? array_values($senders) : [],
			'tagAddress' => $r['tag_address'] ?? '', 'sinceDate' => $r['since_date'] ?? null, 'unreadOnly' => (int)$r['unread_only'] === 1,
			'maxPerRun' => (int)$r['max_per_run'], 'markRead' => (int)$r['mark_read'] === 1, 'moveFolder' => $r['move_folder'] ?? '',
			'deleteAfter' => (int)$r['delete_after'] === 1, 'textPdf' => (int)$r['text_pdf'] === 1, 'subjectFilter' => (string)($r['subject_filter'] ?? ''), 'skipImages' => (int)($r['skip_images'] ?? 0) === 1, 'enabled' => (int)$r['enabled'] === 1,
			'status' => (string)$r['status'], 'statusDetail' => $r['status_detail'] ?? null, 'failCount' => (int)$r['fail_count'],
			'nextCheck' => $r['next_check'] === null ? null : (int)$r['next_check'], 'lastCheck' => $r['last_check'] === null ? null : (int)$r['last_check'],
			'lastSummary' => $r['last_summary'] ?? null, 'created' => (int)$r['created'], 'updated' => (int)$r['updated'],
		];
	}

	public function createAccount(string $uid, array $data, string $password, int $now): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_mail_accounts')->setValue('uid', $q->createNamedParameter($uid));
		foreach ($this->accountRow($data, $now, true) as $c => $v) {
			$q->setValue($c, $this->bind($q, $c, $v));
		}
		$q->setValue('password', $q->createNamedParameter($this->crypto->encrypt($password)));
		$q->setValue('created', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT));
		$q->setValue('updated', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT));
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	public function updateAccount(string $uid, int $id, array $data, ?string $password, int $now): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_mail_accounts');
		foreach ($this->accountRow($data, $now, false) as $c => $v) {
			$q->set($c, $this->bind($q, $c, $v));
		}
		if ($password !== null) {
			$q->set('password', $q->createNamedParameter($this->crypto->encrypt($password)));
		}
		$q->set('updated', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT));
		$q->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	private function accountRow(array $d, int $now, bool $insert): array {
		$map = [
			'label' => 'label', 'provider' => 'provider', 'host' => 'host', 'port' => 'port', 'security' => 'security', 'username' => 'username',
			'pin' => 'pin', 'folder' => 'folder', 'ruleMode' => 'rule_mode', 'allowedSenders' => 'allowed_senders', 'tagAddress' => 'tag_address',
			'sinceDate' => 'since_date', 'unreadOnly' => 'unread_only', 'maxPerRun' => 'max_per_run', 'markRead' => 'mark_read',
			'moveFolder' => 'move_folder', 'deleteAfter' => 'delete_after', 'textPdf' => 'text_pdf', 'enabled' => 'enabled', 'subjectFilter' => 'subject_filter', 'skipImages' => 'skip_images',
		];
		$out = [];
		foreach ($map as $in => $col) {
			if (!array_key_exists($in, $d)) {
				continue;
			}
			$v = $d[$in];
			if (in_array($col, ['allowed_senders'], true)) {
				$v = is_array($v) ? (string)json_encode(array_values($v), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : (string)$v;
			}
			if (in_array($col, ['unread_only', 'mark_read', 'delete_after', 'text_pdf', 'enabled', 'skip_images'], true)) {
				$v = $v ? 1 : 0;
			}
			$out[$col] = $v;
		}
		return $out;
	}

	/** status fields are written by the service/backoff, not by user input */
	public function setStatus(string $uid, int $id, array $s): void {
		$q = $this->db->getQueryBuilder();
		$q->update('pf_mail_accounts');
		foreach (['status', 'status_detail', 'fail_count', 'next_check', 'last_check', 'last_summary', 'notify_at', 'notify_kind', 'enabled'] as $col) {
			if (array_key_exists($col, $s)) {
				$q->set($col, $this->bind($q, $col, $s[$col]));
			}
		}
		$q->set('updated', $q->createNamedParameter((int)($s['updated'] ?? time()), IQueryBuilder::PARAM_INT));
		$q->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	public function deleteAccount(string $uid, int $id): void {
		foreach (['pf_mail_cursors' => 'account_id', 'pf_mail_seen' => 'account_id', 'pf_mail_hashes' => 'account_id'] as $t => $col) {
			$q = $this->db->getQueryBuilder();
			$q->delete($t)->where($q->expr()->eq($col, $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
				->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
		}
		$q = $this->db->getQueryBuilder();
		$q->delete('pf_mail_accounts')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	private function bind(IQueryBuilder $q, string $col, mixed $v): mixed {
		if ($v === null) {
			return $q->createNamedParameter(null, IQueryBuilder::PARAM_NULL);
		}
		if (in_array($col, ['port', 'max_per_run', 'fail_count', 'next_check', 'last_check', 'notify_at', 'uidvalidity', 'last_uid', 'account_id', 'doc_id', 'mails', 'docs', 'skipped', 'ok', 'created', 'updated', 'enabled', 'unread_only', 'mark_read', 'delete_after', 'text_pdf'], true)) {
			return $q->createNamedParameter((int)$v, IQueryBuilder::PARAM_INT);
		}
		return $q->createNamedParameter((string)$v);
	}

	public function decryptPassword(array $account): string {
		try {
			return $this->crypto->decrypt((string)$account['password']);
		} catch (\Throwable) {
			throw new MailException('auth', 'password cannot be decrypted');
		}
	}

	public function cursor(string $uid, int $accountId): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('pf_mail_cursors')->where($q->expr()->eq('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)));
		$r = $q->executeQuery()->fetch();
		return $r === false ? null : ['uidvalidity' => (int)$r['uidvalidity'], 'lastUid' => (int)$r['last_uid']];
	}

	public function saveCursor(string $uid, int $accountId, int $uidvalidity, int $lastUid, int $now): void {
		$cur = $this->cursor($uid, $accountId);
		$q = $this->db->getQueryBuilder();
		if ($cur === null) {
			$q->insert('pf_mail_cursors')->setValue('uid', $q->createNamedParameter($uid))->setValue('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT))
				->setValue('uidvalidity', $q->createNamedParameter($uidvalidity, IQueryBuilder::PARAM_INT))->setValue('last_uid', $q->createNamedParameter($lastUid, IQueryBuilder::PARAM_INT))
				->setValue('updated', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))->executeStatement();
			return;
		}
		$q->update('pf_mail_cursors')->set('uidvalidity', $q->createNamedParameter($uidvalidity, IQueryBuilder::PARAM_INT))
			->set('last_uid', $q->createNamedParameter($lastUid, IQueryBuilder::PARAM_INT))->set('updated', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))
			->where($q->expr()->eq('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('uid', $q->createNamedParameter($uid)))->executeStatement();
	}

	public function messageSeen(string $uid, string $hash): bool {
		$q = $this->db->getQueryBuilder();
		$q->select('id')->from('pf_mail_seen')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('msg_hash', $q->createNamedParameter($hash)))->setMaxResults(1);
		return $q->executeQuery()->fetchOne() !== false;
	}

	public function markMessage(string $uid, int $accountId, string $hash, int $now): void {
		if ($this->messageSeen($uid, $hash)) {
			return;
		}
		try {
			$q = $this->db->getQueryBuilder();
			$q->insert('pf_mail_seen')->setValue('uid', $q->createNamedParameter($uid))->setValue('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT))
				->setValue('msg_hash', $q->createNamedParameter($hash))->setValue('created', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))->executeStatement();
		} catch (\Throwable) {
		}
	}

	/** @return array<string,bool> existing sha256 hashes for this user (attachment hashes and archive file hashes) */
	public function knownHashes(string $uid, array $hashes): array {
		$out = [];
		$hashes = array_values(array_unique(array_filter($hashes, fn ($h) => is_string($h) && strlen($h) === 64)));
		if ($hashes === []) {
			return $out;
		}
		$q = $this->db->getQueryBuilder();
		$q->select('sha256')->from('pf_mail_hashes')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->in('sha256', $q->createNamedParameter($hashes, IQueryBuilder::PARAM_STR_ARRAY)));
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[(string)$r['sha256']] = true;
		}
		$q = $this->db->getQueryBuilder();
		$q->select('file_hash')->from('pf_docs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->in('file_hash', $q->createNamedParameter($hashes, IQueryBuilder::PARAM_STR_ARRAY)));
		foreach ($q->executeQuery()->fetchAll() as $r) {
			if (!empty($r['file_hash'])) {
				$out[(string)$r['file_hash']] = true;
			}
		}
		return $out;
	}

	public function addHash(string $uid, int $accountId, string $sha256, ?int $docId, int $now): void {
		try {
			$q = $this->db->getQueryBuilder();
			$q->insert('pf_mail_hashes')->setValue('uid', $q->createNamedParameter($uid))->setValue('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT))
				->setValue('doc_id', $q->createNamedParameter($docId, $docId === null ? IQueryBuilder::PARAM_NULL : IQueryBuilder::PARAM_INT))
				->setValue('sha256', $q->createNamedParameter($sha256))->setValue('created', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))->executeStatement();
		} catch (\Throwable) {
		}
	}

	/** @return list<int> */
	public function runTimes(string $uid, string $kind, ?int $accountId, int $since): array {
		$q = $this->db->getQueryBuilder();
		$q->select('created')->from('pf_mail_runs')->where($q->expr()->eq('uid', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('kind', $q->createNamedParameter($kind)))
			->andWhere($q->expr()->gte('created', $q->createNamedParameter($since, IQueryBuilder::PARAM_INT)));
		if ($accountId !== null) {
			$q->andWhere($q->expr()->eq('account_id', $q->createNamedParameter($accountId, IQueryBuilder::PARAM_INT)));
		}
		return array_map(fn ($r) => (int)$r['created'], $q->executeQuery()->fetchAll());
	}

	public function addRun(string $uid, ?int $accountId, string $kind, bool $ok, int $mails, int $docs, int $skipped, string $summary, int $now): int {
		$q = $this->db->getQueryBuilder();
		$q->insert('pf_mail_runs')->setValue('uid', $q->createNamedParameter($uid))
			->setValue('account_id', $q->createNamedParameter($accountId, $accountId === null ? IQueryBuilder::PARAM_NULL : IQueryBuilder::PARAM_INT))
			->setValue('kind', $q->createNamedParameter($kind))->setValue('ok', $q->createNamedParameter($ok ? 1 : 0, IQueryBuilder::PARAM_INT))
			->setValue('mails', $q->createNamedParameter($mails, IQueryBuilder::PARAM_INT))->setValue('docs', $q->createNamedParameter($docs, IQueryBuilder::PARAM_INT))
			->setValue('skipped', $q->createNamedParameter($skipped, IQueryBuilder::PARAM_INT))->setValue('summary', $q->createNamedParameter($summary))
			->setValue('created', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT))->executeStatement();
		return $q->getLastInsertId();
	}

	/** @return list<array<string,mixed>> recent imports/runs for the Inbox strip and Settings log */
	public function recentRuns(string $uid, int $limit = 10): array {
		$q = $this->db->getQueryBuilder();
		$q->select('r.*', 'a.label')->from('pf_mail_runs', 'r')->leftJoin('r', 'pf_mail_accounts', 'a', $q->expr()->eq('r.account_id', 'a.id'))
			->where($q->expr()->eq('r.uid', $q->createNamedParameter($uid)))->andWhere($q->expr()->eq('r.kind', $q->createNamedParameter('run')))
			->orderBy('r.created', 'DESC')->setMaxResults($limit);
		$out = [];
		foreach ($q->executeQuery()->fetchAll() as $r) {
			$out[] = ['id' => (int)$r['id'], 'accountId' => $r['account_id'] === null ? null : (int)$r['account_id'], 'label' => $r['label'] ?? null,
				'ok' => (int)$r['ok'] === 1, 'mails' => (int)$r['mails'], 'docs' => (int)$r['docs'], 'skipped' => (int)$r['skipped'],
				'summary' => (string)($r['summary'] ?? ''), 'created' => (int)$r['created']];
		}
		return $out;
	}
}
