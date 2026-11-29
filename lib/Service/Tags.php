<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCP\SystemTag\ISystemTagManager;
use OCP\SystemTag\ISystemTagObjectMapper;
use OCP\SystemTag\TagNotFoundException;
use Psr\Log\LoggerInterface;

/** Nextcloud collaborative tags (system tags) on the filed files. Tags are created visible and assignable. */
class Tags {
	public function __construct(private ISystemTagManager $manager, private ISystemTagObjectMapper $mapper, private LoggerInterface $logger) {
	}

	public static function clean(string $t): string {
		return mb_substr(trim((string)preg_replace('/[\x00-\x1F]+|\s+/u', ' ', $t)), 0, 60);
	}

	public function tagId(string $name, bool $create = true): ?string {
		$name = self::clean($name);
		if ($name === '') {
			return null;
		}
		try {
			return (string)$this->manager->getTag($name, true, true)->getId();
		} catch (TagNotFoundException) {
			if (!$create) {
				return null;
			}
			try {
				return (string)$this->manager->createTag($name, true, true)->getId();
			} catch (\Throwable) {
				try {
					return (string)$this->manager->getTag($name, true, true)->getId();
				} catch (\Throwable $e) {
					$this->logger->info('Paperflow: cannot create tag ' . $name . ': ' . $e->getMessage(), ['app' => 'paperflow']);
					return null;
				}
			}
		}
	}

	/** @return ?string tag id when it was newly assigned */
	public function assign(int $fileId, string $name): ?string {
		$id = $this->tagId($name);
		if ($id === null) {
			return null;
		}
		try {
			if ($this->mapper->haveTag([(string)$fileId], 'files', $id)) {
				return null;
			}
			$this->mapper->assignTags((string)$fileId, 'files', [$id]);
			return $id;
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow: cannot tag file ' . $fileId . ': ' . $e->getMessage(), ['app' => 'paperflow']);
			return null;
		}
	}

	public function unassign(int $fileId, ?string $tagId, string $name): bool {
		$id = $tagId ?? $this->tagId($name, false);
		if ($id === null) {
			return false;
		}
		try {
			$this->mapper->unassignTags((string)$fileId, 'files', [$id]);
			return true;
		} catch (\Throwable) {
			return false;
		}
	}

	/** names of the tags on a file @return list<string> */
	public function names(int $fileId): array {
		try {
			$ids = $this->mapper->getTagIdsForObjects([(string)$fileId], 'files')[(string)$fileId] ?? [];
			if ($ids === []) {
				return [];
			}
			return array_values(array_map(fn ($t) => $t->getName(), $this->manager->getTagsByIds($ids)));
		} catch (\Throwable) {
			return [];
		}
	}
}
