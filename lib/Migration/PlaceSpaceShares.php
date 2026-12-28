<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Migration;

use OCA\Paperflow\Service\Spaces;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/** Issue #39: spaces shared before 0.35.1 lie in the member's root; move them to "Paperflow/Spaces" once. */
class PlaceSpaceShares implements IRepairStep {
	public function __construct(private Spaces $spaces) {
	}

	public function getName(): string {
		return 'Move shared spaces to Paperflow/Spaces for their members';
	}

	public function run(IOutput $output): void {
		$output->info(sprintf('%d shared spaces moved', $this->spaces->placeAll()));
	}
}
