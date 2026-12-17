<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** The timeline of a case: documents by their own date, deadlines of the checklist, notes and case events, oldest first. */
final class CaseTimeline {
	/**
	 * @param list<array> $docs {id,date,correspondent,name,typeLabel,addedAt}
	 * @param list<array> $items checklist items {id,label,due,done,kind,docId}
	 * @param list<array> $events {id,kind,text,date,created}
	 * @return list<array{date:?string,kind:string,text:string,docId?:int,itemId?:int,eventId?:int,done?:bool,sub?:string}>
	 */
	public static function build(array $docs, array $items, array $events): array {
		$out = [];
		foreach ($docs as $d) {
			$date = (string)($d['date'] ?? '') !== '' ? (string)$d['date'] : (isset($d['addedAt']) ? gmdate('Y-m-d', (int)$d['addedAt']) : null);
			$out[] = ['date' => $date, 'kind' => 'doc', 'text' => (string)(($d['correspondent'] ?? '') !== '' ? $d['correspondent'] : $d['name']), 'sub' => (string)($d['typeLabel'] ?? ''), 'docId' => (int)$d['id']];
		}
		foreach ($items as $i) {
			if (!empty($i['due'])) {
				$out[] = ['date' => (string)$i['due'], 'kind' => 'deadline', 'text' => (string)$i['label'], 'itemId' => (int)$i['id'], 'done' => !empty($i['done']) || (($i['kind'] ?? '') === 'document' && !empty($i['docId']))];
			}
		}
		foreach ($events as $e) {
			$date = (string)($e['date'] ?? '') !== '' ? (string)$e['date'] : gmdate('Y-m-d', (int)$e['created']);
			$out[] = ['date' => $date, 'kind' => $e['kind'] === 'system' ? 'system' : 'note', 'text' => (string)$e['text'], 'eventId' => (int)$e['id']];
		}
		$rank = ['system' => 0, 'doc' => 1, 'deadline' => 2, 'note' => 3];
		usort($out, fn ($a, $b) => strcmp((string)($a['date'] ?? '9999'), (string)($b['date'] ?? '9999')) ?: $rank[$a['kind']] <=> $rank[$b['kind']] ?: strcmp($a['text'], $b['text']));
		return $out;
	}
}
