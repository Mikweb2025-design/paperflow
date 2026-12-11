<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\BackgroundJob;
use OCA\Paperflow\Service\OcrImports;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;
class OcrCleanupJob extends TimedJob {
	public function __construct(ITimeFactory $time, private OcrImports $imports) { parent::__construct($time); $this->setInterval(300); }
	protected function run($argument): void { $this->imports->cleanup(); }
}
