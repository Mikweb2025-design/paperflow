<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Trusted, bundled module metadata. Never constructed from request parameters. */
final class ModuleDefinition {
	/** @param list<string> $capabilities */
	public function __construct(
		public readonly string $id,
		public readonly string $labelKey,
		public readonly string $descriptionKey,
		public readonly string $clientScript,
		public readonly string $icon = 'grid',
		public readonly array $capabilities = [],
		public readonly bool $defaultEnabled = true,
		public readonly bool $userConfigurable = true,
	) {
		if (preg_match('/^[a-z][a-z0-9_]{0,39}$/D', $id) !== 1 || preg_match('/^pf-[a-z0-9-]+$/D', $clientScript) !== 1) {
			throw new \InvalidArgumentException('module_definition');
		}
	}
}
