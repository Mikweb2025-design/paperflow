<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Autopilot: decides, for one document waiting in the review queue, what may happen on its own. Pure; Service\Processor does the work and
 * logs every step so that one "Undo" takes the whole run back. What the autopilot never does: touch a duplicate, an uncut stack, a failed
 * document, or file a document whose type it could not tell.
 *
 * Two levels: "rules" (only what the user's own rules say: assign to a case, add a task, file / keep in review) and "full"
 * (additionally files every readable document of a known type, even below the confidence threshold).
 */
final class Autopilot {
	public const LEVELS = ['off', 'full'];

	/**
	 * @param array $doc document record (status, type, error, dupOf, fields)
	 * @param array $res Rules::apply() result
	 * @param list<int> $caseIds ids of the user's cases (a rule may point at one that was deleted)
	 * @param array<int,list<string>> $openTasks case id => lowercase labels of the tasks already open there
	 * @return array{case:?int,task:?array{label:string,due:?string},file:bool,skipped:list<string>}
	 */
	public static function plan(array $doc, array $res, bool $full, array $caseIds, array $openTasks, bool $hasText): array {
		$out = ['case' => null, 'task' => null, 'file' => false, 'skipped' => []];
		if (($doc['status'] ?? '') !== 'review' || !empty($doc['error'])) {
			return $out;
		}
		$case = $res['caseId'] ?? null;
		if ($case !== null) {
			if (in_array((int)$case, $caseIds, true)) {
				$out['case'] = (int)$case;
			} else {
				$out['skipped'][] = 'case_missing';
			}
		}
		$task = $res['task'] ?? null;
		if ($task !== null) {
			if ($out['case'] === null) {
				$out['skipped'][] = 'task_without_case';
			} elseif (in_array(mb_strtolower((string)$task['label']), $openTasks[$out['case']] ?? [], true)) {
				$out['skipped'][] = 'task_exists';
			} else {
				$out['task'] = ['label' => (string)$task['label'], 'due' => $task['due'] ?? null];
			}
		}
		$blocked = !empty($doc['dupOf']) || !empty($doc['fields']['stack']) || !empty($doc['fields']['duplicate']);
		$auto = $res['autofile'] ?? null;
		if ($blocked) {
			if ($auto === true || $full) {
				$out['skipped'][] = 'blocked';
			}
			return $out;
		}
		$out['file'] = $auto === true || ($auto === null && $full && $hasText && ($doc['type'] ?? 'other') !== 'other');
		return $out;
	}

	/** is there anything to do */
	public static function acts(array $plan): bool {
		return $plan['case'] !== null || $plan['task'] !== null || $plan['file'];
	}
}
