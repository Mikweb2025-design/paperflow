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

/** expense reports (Spesenabrechnung): one row per report, the lines and settings as JSON */
class Version0005Date20261209120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if (!$schema->hasTable('pf_reports')) {
			$t = $schema->createTable('pf_reports');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('uid', Types::STRING, ['length' => 64, 'notnull' => true]);
			$t->addColumn('number', Types::STRING, ['length' => 32, 'notnull' => true]);
			$t->addColumn('status', Types::STRING, ['length' => 16, 'notnull' => true, 'default' => 'draft']);
			$t->addColumn('title', Types::STRING, ['length' => 255, 'notnull' => false]);
			$t->addColumn('currency', Types::STRING, ['length' => 3, 'notnull' => true, 'default' => 'EUR']);
			$t->addColumn('total', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('items', Types::INTEGER, ['notnull' => true, 'default' => 0]);
			$t->addColumn('from_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('to_date', Types::STRING, ['length' => 10, 'notnull' => false]);
			$t->addColumn('data', Types::TEXT, ['notnull' => false]);
			$t->addColumn('created', Types::INTEGER, ['notnull' => true]);
			$t->addColumn('updated', Types::INTEGER, ['notnull' => true]);
			$t->setPrimaryKey(['id']);
			$t->addIndex(['uid', 'created'], 'pf_reports_uid');
		}
		return $schema;
	}
}
