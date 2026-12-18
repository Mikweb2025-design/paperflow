<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\IDBConnection;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** Mail-in (issue #28): the IMAP cursor advanced past mails that the sender/tag rules had rejected. Go back to 0 once, so those mails are looked at again;
 * the message-ID and attachment-hash records keep anything already imported from being imported twice. */
class Version0009Date20261218180000 extends SimpleMigrationStep {
	public function __construct(private IDBConnection $db) {
	}

	public function postSchemaChange(IOutput $output, Closure $schemaClosure, array $options): void {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if (!$schema->hasTable('pf_mail_cursors')) {
			return;
		}
		$q = $this->db->getQueryBuilder();
		$q->update('pf_mail_cursors')->set('last_uid', $q->createNamedParameter(0, \OCP\DB\QueryBuilder\IQueryBuilder::PARAM_INT))->executeStatement();
	}
}
