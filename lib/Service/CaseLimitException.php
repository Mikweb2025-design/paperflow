<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

/** a dossier would be larger than the export limits: carries what the user needs for a clear message */
class CaseLimitException extends \InvalidArgumentException {
	public function __construct(public readonly string $reason, public readonly int $limit, public readonly int $actual) {
		parent::__construct('too_big');
	}
}
