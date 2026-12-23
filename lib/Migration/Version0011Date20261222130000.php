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

/**
 * Shared spaces, phases 2-3 (issue #30): a shared space has its own learned memory
 * (pf_space_memory), the undo log remembers who acted (actor), and pf_reminder_sent tracks which user already got a
 * reminder for a shared document (the per-document "reminded" column only works for a single recipient).
 */
class Version0011Date20261222130000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		// pf_memory keeps one row per user (primary key uid): the memory of a shared space gets its own table
		if (!$schema->hasTable('pf_space_memory')) {
			$t = $schema->createTable('pf_space_memory');
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]); // the owner of the space
			$t->addColumn('space_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('data', Types::TEXT, ['notnull' => false]);
			$t->addColumn('updated', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->setPrimaryKey(['uid', 'space_id'], 'pf_space_mem_pk');
		}
		$log = $schema->getTable('pf_log');
		if (!$log->hasColumn('actor')) {
			$log->addColumn('actor', Types::STRING, ['length' => 64, 'notnull' => false]);
		}
		if (!$schema->hasTable('pf_reminder_sent')) {
			$t = $schema->createTable('pf_reminder_sent');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('doc_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('kind', Types::STRING, ['length' => 16, 'notnull' => true]); // due | warranty
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]); // the recipient
			$t->addColumn('due', Types::STRING, ['length' => 16, 'notnull' => true]); // the due date (or warranty end) it was sent for
			$t->addColumn('bucket', Types::BIGINT, ['notnull' => true, 'default' => 0]); // warranty: 90/30/7, due: 0
			$t->addColumn('sent_at', Types::BIGINT, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['doc_id', 'kind', 'uid', 'due', 'bucket'], 'pf_reminder_one');
		}
		return $schema;
	}
}
