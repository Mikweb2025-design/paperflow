<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** Mail-in: accounts (password encrypted via ICrypto), cursors, dedupe keys, runs, and provenance columns on documents */
class Version0008Date20261218120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if (!$schema->hasTable('pf_mail_accounts')) {
			$t = $schema->createTable('pf_mail_accounts');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('label', Types::STRING, ['length' => 120, 'notnull' => true]);
			$t->addColumn('provider', Types::STRING, ['length' => 32, 'notnull' => false]);
			$t->addColumn('host', Types::STRING, ['length' => 255, 'notnull' => true]);
			$t->addColumn('port', Types::INTEGER, ['notnull' => true, 'default' => 993]);
			$t->addColumn('security', Types::STRING, ['length' => 8, 'notnull' => true, 'default' => 'ssl']);
			$t->addColumn('username', Types::STRING, ['length' => 255, 'notnull' => true]);
			$t->addColumn('password', Types::TEXT, ['notnull' => true]);
			$t->addColumn('pin', Types::STRING, ['length' => 128, 'notnull' => false]);
			$t->addColumn('folder', Types::STRING, ['length' => 255, 'notnull' => true, 'default' => 'INBOX']);
			$t->addColumn('rule_mode', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'senders']);
			$t->addColumn('allowed_senders', Types::TEXT, ['notnull' => false]);
			$t->addColumn('tag_address', Types::STRING, ['length' => 190, 'notnull' => false]);
			$t->addColumn('since_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('unread_only', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('max_per_run', Types::INTEGER, ['notnull' => true, 'default' => 50]);
			$t->addColumn('mark_read', Types::SMALLINT, ['notnull' => true, 'default' => 1]);
			$t->addColumn('move_folder', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('delete_after', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('text_pdf', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('enabled', Types::SMALLINT, ['notnull' => true, 'default' => 1]);
			$t->addColumn('status', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'new']);
			$t->addColumn('status_detail', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('fail_count', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('next_check', Types::INTEGER, ['notnull' => false]);
			$t->addColumn('last_check', Types::INTEGER, ['notnull' => false]);
			$t->addColumn('last_summary', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('notify_at', Types::INTEGER, ['notnull' => false]);
			$t->addColumn('notify_kind', Types::STRING, ['length' => 16, 'notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid'], 'pf_mail_acc_uid');
		}
		if (!$schema->hasTable('pf_mail_cursors')) {
			$t = $schema->createTable('pf_mail_cursors');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('account_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('uidvalidity', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('last_uid', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['account_id'], 'pf_mail_cur_acc');
			$t->addIndex(['uid'], 'pf_mail_cur_uid');
		}
		if (!$schema->hasTable('pf_mail_seen')) {
			$t = $schema->createTable('pf_mail_seen');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('account_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('msg_hash', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['uid', 'msg_hash'], 'pf_mail_seen_u');
		}
		if (!$schema->hasTable('pf_mail_hashes')) {
			$t = $schema->createTable('pf_mail_hashes');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('account_id', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('sha256', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['uid', 'sha256'], 'pf_mail_hash_u');
		}
		if (!$schema->hasTable('pf_mail_runs')) {
			$t = $schema->createTable('pf_mail_runs');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('account_id', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('kind', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'run']);
			$t->addColumn('ok', Types::SMALLINT, ['notnull' => true, 'default' => 1]);
			$t->addColumn('mails', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('docs', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('skipped', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('summary', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid', 'kind', 'created'], 'pf_mail_runs_uk');
		}
		if ($schema->hasTable('pf_docs')) {
			$t = $schema->getTable('pf_docs');
			foreach (['mail_sender' => 190, 'mail_domain' => 190, 'mail_subject' => 120, 'mail_date' => 10] as $col => $len) {
				if (!$t->hasColumn($col)) {
					$t->addColumn($col, Types::STRING, ['length' => $len, 'notnull' => false]);
				}
			}
			if (!$t->hasColumn('mail_account')) {
				$t->addColumn('mail_account', Types::BIGINT, ['notnull' => false]);
			}
		}
		return $schema;
	}
}
