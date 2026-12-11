<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\BackgroundJob;

use OCA\Paperflow\Service\OcrImports;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\QueuedJob;

class OcrAttemptJob extends QueuedJob {
	public function __construct(ITimeFactory $time, private OcrImports $imports) { parent::__construct($time); }
	protected function run($argument): void { $this->imports->execute((string)($argument['uid'] ?? ''), (string)($argument['id'] ?? ''), (string)($argument['attempt'] ?? '')); }
}
