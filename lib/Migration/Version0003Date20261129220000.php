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

/** warranty reminders (last reminder bucket in days before the end) */
class Version0003Date20261129220000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('pf_docs');
		if (!$t->hasColumn('w_reminded')) {
			$t->addColumn('w_reminded', Types::INTEGER, ['notnull' => false]);
		}
		return $schema;
	}
}
