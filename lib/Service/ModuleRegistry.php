<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\ModuleDefinition;
use OCA\Paperflow\Module\BrowserOcr;

/** Small registry of bundled features, not a third-party plugin loader. */
class ModuleRegistry {
	/** @var array<string,ModuleDefinition> */
	private array $definitions = [];

	public function __construct(private Settings $settings) {
		$this->register(BrowserOcr::definition());
	}

	/** Registration is performed by trusted application code only. */
	public function register(ModuleDefinition $definition): void {
		if (isset($this->definitions[$definition->id])) {
			throw new \InvalidArgumentException('duplicate_module');
		}
		$this->definitions[$definition->id] = $definition;
	}

	public function enabled(string $uid, string $id): bool {
		return $this->descriptor($uid, $id)['enabled'];
	}

	public function descriptor(string $uid, string $id): array {
		$d = $this->definitions[$id] ?? throw new \InvalidArgumentException('unknown_module');
		$available = $this->settings->allowed($uid) && $this->settings->admin('module_' . $id) !== '0';
		$preferences = $d->userConfigurable ? $this->settings->json($uid, 'modules', []) : [];
		$selected = is_bool($preferences[$id] ?? null) ? $preferences[$id] : $d->defaultEnabled;
		return ['id' => $id, 'labelKey' => $d->labelKey, 'descriptionKey' => $d->descriptionKey, 'icon' => $d->icon,
			'capabilities' => $d->capabilities, 'route' => 'modules/' . $id, 'available' => $available,
			'selected' => $selected, 'enabled' => $available && $selected];
	}

	/** @return list<array> */
	public function all(string $uid): array {
		return array_values(array_map(fn ($d) => $this->descriptor($uid, $d->id), $this->definitions));
	}

	/** Does not accept a uid from the client; the controller supplies the authenticated owner. */
	public function setEnabled(string $uid, string $id, bool $enabled): array {
		$current = $this->descriptor($uid, $id);
		if (!$current['available'] || !$this->definitions[$id]->userConfigurable) {
			throw new \DomainException('module_unavailable');
		}
		$preferences = $this->settings->json($uid, 'modules', []);
		$preferences[$id] = $enabled;
		$this->settings->setJson($uid, 'modules', $preferences);
		return $this->descriptor($uid, $id);
	}

	/** Only fixed script identifiers from the bundled definitions, never URLs from user settings. */
	public function clientScripts(): array {
		return array_values(array_unique(array_map(fn ($d) => $d->clientScript, $this->definitions)));
	}
}
