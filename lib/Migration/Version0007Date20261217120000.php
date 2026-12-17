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

/** cases (Vorgänge, pratiche): a case bundles documents (references only), a checklist, notes and a timeline */
class Version0007Date20261217120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if (!$schema->hasTable('pf_cases')) {
			$t = $schema->createTable('pf_cases');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('title', Types::STRING, ['length' => 255, 'notnull' => true]);
			$t->addColumn('note', Types::TEXT, ['notnull' => false]);
			$t->addColumn('status', Types::STRING, ['length' => 8, 'notnull' => true, 'default' => 'open']);
			$t->addColumn('color', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'violet']);
			$t->addColumn('icon', Types::STRING, ['length' => 24, 'notnull' => true, 'default' => 'folder']);
			$t->addColumn('template', Types::STRING, ['length' => 24, 'notnull' => false]);
			$t->addColumn('start_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('dossier', Types::TEXT, ['notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('closed', Types::INTEGER, ['notnull' => false]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid', 'updated'], 'pf_cases_uid');
		}
		if (!$schema->hasTable('pf_case_docs')) {
			$t = $schema->createTable('pf_case_docs');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('case_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('slot_id', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('added_at', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['case_id', 'doc_id'], 'pf_case_docs_u');
			$t->addIndex(['uid', 'doc_id'], 'pf_case_docs_doc');
		}
		if (!$schema->hasTable('pf_case_items')) {
			$t = $schema->createTable('pf_case_items');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('case_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('position', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('kind', Types::STRING, ['length' => 12, 'notnull' => true, 'default' => 'document']);
			$t->addColumn('label', Types::STRING, ['length' => 255, 'notnull' => true]);
			$t->addColumn('type_key', Types::STRING, ['length' => 16, 'notnull' => false]);
			$t->addColumn('keywords', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('amount', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('due_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('done', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => false]);
			$t->addColumn('cal_uri', Types::STRING, ['length' => 80, 'notnull' => false]);
			$t->addColumn('reminded', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['case_id', 'position'], 'pf_case_items_c');
			$t->addIndex(['uid', 'due_date'], 'pf_case_items_due');
		}
		if (!$schema->hasTable('pf_case_events')) {
			$t = $schema->createTable('pf_case_events');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('case_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('kind', Types::STRING, ['length' => 12, 'notnull' => true, 'default' => 'note']);
			$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			$t->addColumn('event_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['case_id', 'created'], 'pf_case_events_c');
		}
		return $schema;
	}
}
