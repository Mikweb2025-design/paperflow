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

/** archive serial number (ASN): the number on the sticker of the paper original */
class Version0006Date20261212120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('pf_docs');
		if (!$t->hasColumn('asn')) {
			$t->addColumn('asn', Types::INTEGER, ['notnull' => false]);
		}
		if (!$t->hasIndex('pf_docs_asn')) {
			$t->addIndex(['uid', 'asn'], 'pf_docs_asn');
		}
		return $schema;
	}
}
