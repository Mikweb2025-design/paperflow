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

/** warranty wallet, tax package, subscriptions radar, duplicates and paid-matching */
class Version0002Date20261129200000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('pf_docs');
		$cols = [
			'warranty_end' => [Types::STRING, ['length' => 10, 'notnull' => false]],
			'product' => [Types::STRING, ['length' => 190, 'notnull' => false]],
			'tax_cat' => [Types::STRING, ['length' => 32, 'notnull' => false]],
			'period' => [Types::STRING, ['length' => 12, 'notnull' => false]],
			'dup_of' => [Types::BIGINT, ['notnull' => false]],
			'paid_at' => [Types::STRING, ['length' => 10, 'notnull' => false]],
			'paid_ref' => [Types::STRING, ['length' => 255, 'notnull' => false]],
		];
		foreach ($cols as $name => [$type, $opt]) {
			if (!$t->hasColumn($name)) {
				$t->addColumn($name, $type, $opt);
			}
		}
		if (!$t->hasIndex('pf_docs_uid_warranty')) {
			$t->addIndex(['uid', 'warranty_end'], 'pf_docs_uid_warranty');
		}
		return $schema;
	}
}
