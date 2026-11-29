<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Every automatic action is logged as a batch of entries (move, tag, untag, fields, status, mkdir, calendar).
 * The planner turns a batch into the inverse steps, newest first, and checks them against the current files:
 * a file the user moved away since is reported as "missing", an occupied original name gets a free variant.
 */
final class UndoPlanner {
	/**
	 * @param list<array> $entries in the order they were done
	 * @param callable(string):bool $exists file or folder exists at path
	 * @return array{steps:list<array>,problems:list<array>}
	 */
	public static function plan(array $entries, callable $exists): array {
		$steps = [];
		$problems = [];
		$taken = [];
		$isTaken = fn (string $p) => isset($taken[$p]) || $exists($p);
		foreach (array_reverse($entries) as $e) {
			switch ($e['op'] ?? '') {
				case 'move':
					$from = (string)$e['to'];
					$to = (string)$e['from'];
					if (!$exists($from)) {
						$problems[] = ['op' => 'move', 'path' => $from, 'reason' => 'missing'];
						break;
					}
					if ($isTaken($to)) {
						$dir = dirname($to);
						$name = Pattern::unique(basename($to), fn ($n) => $isTaken(($dir === '/' ? '' : $dir) . '/' . $n));
						$to = ($dir === '/' ? '' : $dir) . '/' . $name;
					}
					$taken[$to] = true;
					$steps[] = ['op' => 'move', 'from' => $from, 'to' => $to, 'fileId' => $e['fileId'] ?? null];
					break;
				case 'tag':
					$steps[] = ['op' => 'untag', 'tag' => $e['tag'], 'tagId' => $e['tagId'] ?? null];
					break;
				case 'untag':
					$steps[] = ['op' => 'tag', 'tag' => $e['tag'], 'tagId' => $e['tagId'] ?? null];
					break;
				case 'fields':
					$steps[] = ['op' => 'fields', 'set' => $e['before'] ?? []];
					break;
				case 'status':
					$steps[] = ['op' => 'status', 'set' => $e['before'] ?? 'inbox'];
					break;
				case 'mkdir':
					$steps[] = ['op' => 'rmdir', 'path' => $e['path'], 'onlyIfEmpty' => true];
					break;
				case 'calendar':
					$steps[] = ['op' => 'calendar_delete', 'uri' => $e['uri']];
					break;
				default:
					// unknown or informational entries (ocr, learn) have nothing to undo
			}
		}
		return ['steps' => $steps, 'problems' => $problems];
	}

	/** a one-line summary for the history list */
	public static function summary(array $entries): array {
		$c = ['move' => 0, 'tag' => 0, 'fields' => 0];
		foreach ($entries as $e) {
			$op = $e['op'] ?? '';
			if (isset($c[$op])) {
				$c[$op]++;
			}
		}
		return $c;
	}
}
