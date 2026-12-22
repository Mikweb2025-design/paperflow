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

/** Shared spaces (issue #30): a space belongs to one user, others are members; a document may belong to a space. */
class Version0010Date20261222120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if (!$schema->hasTable('pf_spaces')) {
			$t = $schema->createTable('pf_spaces');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]); // the owner
			$t->addColumn('name', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('folder', Types::STRING, ['length' => 255, 'notnull' => true]);
			$t->addColumn('created', Types::BIGINT, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid'], 'pf_spaces_uid');
		}
		if (!$schema->hasTable('pf_space_members')) {
			$t = $schema->createTable('pf_space_members');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('space_id', Types::BIGINT, ['notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]); // the member
			$t->addColumn('role', Types::STRING, ['length' => 8, 'notnull' => true]);
			$t->addColumn('added', Types::BIGINT, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addUniqueIndex(['space_id', 'uid'], 'pf_space_member_one');
			$t->addIndex(['uid'], 'pf_space_member_uid');
		}
		$docs = $schema->getTable('pf_docs');
		if (!$docs->hasColumn('space_id')) {
			$docs->addColumn('space_id', Types::BIGINT, ['notnull' => false]);
			$docs->addIndex(['space_id'], 'pf_docs_space');
		}
		return $schema;
	}
}
