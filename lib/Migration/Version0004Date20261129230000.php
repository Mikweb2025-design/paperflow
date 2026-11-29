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

/** paid-matching (the matched booking) and duplicate detection (text signature, file hash) */
class Version0004Date20261129230000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('pf_docs');
		if (!$t->hasColumn('paid_tx')) {
			$t->addColumn('paid_tx', Types::TEXT, ['notnull' => false]);
		}
		if (!$t->hasColumn('minhash')) {
			$t->addColumn('minhash', Types::STRING, ['length' => 700, 'notnull' => false]);
		}
		if (!$t->hasColumn('file_hash')) {
			$t->addColumn('file_hash', Types::STRING, ['length' => 64, 'notnull' => false]);
		}
		return $schema;
	}
}
