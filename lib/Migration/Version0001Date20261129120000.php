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

class Version0001Date20261129120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();

		if (!$schema->hasTable('pf_docs')) {
			$t = $schema->createTable('pf_docs');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('file_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('name', Types::STRING, ['length' => 255, 'notnull' => true, 'default' => '']);
			$t->addColumn('path', Types::STRING, ['length' => 1000, 'notnull' => true, 'default' => '']);
			$t->addColumn('original', Types::STRING, ['length' => 255, 'notnull' => true, 'default' => '']);
			$t->addColumn('mime', Types::STRING, ['length' => 100, 'notnull' => true, 'default' => '']);
			$t->addColumn('size', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('status', Types::STRING, ['length' => 12, 'notnull' => true, 'default' => 'processing']);
			$t->addColumn('type', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'other']);
			$t->addColumn('correspondent', Types::STRING, ['length' => 190, 'notnull' => false]);
			$t->addColumn('doc_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('amount', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('currency', Types::STRING, ['length' => 3, 'notnull' => false]);
			$t->addColumn('invoice_no', Types::STRING, ['length' => 64, 'notnull' => false]);
			$t->addColumn('iban', Types::STRING, ['length' => 34, 'notnull' => false]);
			$t->addColumn('due_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('due_kind', Types::STRING, ['length' => 16, 'notnull' => false]);
			$t->addColumn('paid', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('tags', Types::TEXT, ['notnull' => false]);
			$t->addColumn('fields', Types::TEXT, ['notnull' => false]);
			$t->addColumn('learned', Types::TEXT, ['notnull' => false]);
			$t->addColumn('confidence', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('engine', Types::STRING, ['length' => 32, 'notnull' => true, 'default' => '']);
			$t->addColumn('pages', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('filed_at', Types::INTEGER, ['notnull' => false]);
			$t->addColumn('reminded', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('cal_uri', Types::STRING, ['length' => 80, 'notnull' => false]);
			$t->addColumn('error', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['uid', 'file_id'], 'pf_docs_uid_file');
			$t->addIndex(['uid', 'status'], 'pf_docs_uid_status');
			$t->addIndex(['uid', 'due_date'], 'pf_docs_uid_due');
			$t->addIndex(['file_id'], 'pf_docs_file');
		}
		if (!$schema->hasTable('pf_text')) {
			$t = $schema->createTable('pf_text');
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('content', Types::TEXT, ['notnull' => false]);
			$t->setPrimaryKey(['doc_id']);
			$t->addIndex(['uid'], 'pf_text_uid');
		}
		if (!$schema->hasTable('pf_log')) {
			$t = $schema->createTable('pf_log');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('kind', Types::STRING, ['length' => 16, 'notnull' => true]);
			$t->addColumn('entries', Types::TEXT, ['notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('undone', Types::INTEGER, ['notnull' => false]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid', 'created'], 'pf_log_uid');
			$t->addIndex(['doc_id'], 'pf_log_doc');
		}
		if (!$schema->hasTable('pf_rules')) {
			$t = $schema->createTable('pf_rules');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('position', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('data', Types::TEXT, ['notnull' => false]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid'], 'pf_rules_uid');
		}
		if (!$schema->hasTable('pf_memory')) {
			$t = $schema->createTable('pf_memory');
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('data', Types::TEXT, ['notnull' => false]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->setPrimaryKey(['uid']);
		}
		return $schema;
	}
}
