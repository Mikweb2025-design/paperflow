<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** The rules of shared spaces (issue #30) that need no Nextcloud: who may do what, and where a document lies. */
final class SpaceRules {
	public const EDITOR = 'editor';
	public const VIEWER = 'viewer';
	public const MAX_MEMBERS = 5;
	public const MAX_SPACES = 5;

	/**
	 * Whose data a request for a document works on: the user's own, or the owner of the space the document is in.
	 * null = the user may not see or change it (answered like a missing document).
	 *
	 * @param array{uid:string,spaceId:?int}|null $doc
	 * @param array{owner:string}|null $space the space of the document
	 * @param string|null $role the user's role in that space
	 */
	public static function actor(string $me, ?array $doc, ?array $space, ?string $role, bool $write): ?string {
		if ($doc === null || $me === '') {
			return null;
		}
		if ($doc['uid'] === $me) {
			return $me;
		}
		if (empty($doc['spaceId']) || $space === null || $space['owner'] !== $doc['uid']) {
			return null;
		}
		if ($role === self::EDITOR || ($role === self::VIEWER && !$write)) {
			return $doc['uid'];
		}
		return null;
	}

	/** the space (id) whose folder holds this path ("/Paperflow/Spaces/Home/Inbox/a.pdf"), or null @param array<int|string,string> $folders */
	public static function spaceOfPath(string $path, array $folders): ?int {
		$path = '/' . ltrim($path, '/');
		foreach ($folders as $id => $folder) {
			if ($folder !== '' && str_starts_with($path, '/' . trim($folder, '/') . '/')) {
				return (int)$id;
			}
		}
		return null;
	}

	/**
	 * The folder pattern of a document in a space: the same structure, below "<space folder>/Archive" instead of the personal archive
	 * root (the part of the user's pattern before the first placeholder). A rule or "move to folder" can never leave the space.
	 */
	public static function folderPattern(string $pattern, string $personalPattern, string $spaceFolder): string {
		$root = [];
		foreach (explode('/', trim($personalPattern, '/')) as $seg) {
			if (str_contains($seg, '{')) {
				break;
			}
			$root[] = $seg;
		}
		$root = implode('/', $root);
		$rest = trim($pattern, '/');
		if ($root !== '' && ($rest === $root || str_starts_with($rest, $root . '/'))) {
			$rest = ltrim(substr($rest, strlen($root)), '/');
		}
		$rest = implode('/', array_filter(explode('/', $rest), static fn (string $s): bool => $s !== '' && $s !== '.' && $s !== '..'));
		return trim($spaceFolder, '/') . '/Archive' . ($rest !== '' ? '/' . $rest : '');
	}
}
