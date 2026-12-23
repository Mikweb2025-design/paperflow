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

/** mail import rules: subject filter and "ignore image attachments" (issue #32) */
class Version0012Date20261223120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('pf_mail_accounts');
		if (!$t->hasColumn('subject_filter')) {
			$t->addColumn('subject_filter', Types::STRING, ['length' => 500, 'notnull' => false]);
		}
		if (!$t->hasColumn('skip_images')) {
			$t->addColumn('skip_images', Types::SMALLINT, ['notnull' => true, 'default' => 0]);
		}
		return $schema;
	}
}
