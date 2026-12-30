<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Factory reset of one user (issue #26): which stored values and tables go, which stay. Pure, so it is tested without Nextcloud.
 *
 * Two choices, both default to "keep":
 *  - keepSettings: preferences, rules, custom types, saved views, the mail accounts (with their read position, so old mails are
 *    not imported again) and what the user typed by hand stay;
 *  - keepFiles: the documents in the Nextcloud files stay where they are. Without it every file Paperflow knows (filed or waiting
 *    in Review) moves to the Nextcloud trash.
 * What Paperflow learned and derived (the document records, recognised text, history, cases, learned senders, reports, savings,
 * cancellations, the share log, ...) always goes: that is the point of starting over. Nothing of other users is touched.
 */
final class Reset {
	/** the word the user has to type */
	public const TOKEN = 'RESET';

	/** tables that are always emptied for the user */
	public const DATA_TABLES = ['pf_docs', 'pf_text', 'pf_log', 'pf_memory', 'pf_reports', 'pf_case_events', 'pf_case_items', 'pf_case_docs', 'pf_cases', 'pf_mail_runs', 'pf_reminder_sent', 'pf_space_memory'];

	/** tables that belong to the settings: they only go when the settings go too */
	public const SETTING_TABLES = ['pf_rules', 'pf_mail_accounts', 'pf_mail_cursors', 'pf_mail_seen', 'pf_mail_hashes'];

	/** shared spaces are sharing, not data about documents: a reset leaves them, their members and their folders alone */
	public const KEPT_TABLES = ['pf_spaces', 'pf_space_members'];
	public const KEPT_KEYS = ['space_folders'];

	/** user values that are learned or derived from the documents; everything else a user value holds is a setting */
	public const DATA_KEYS = ['alerts_seen', 'binder_meta', 'cancellations', 'case_undo', 'change_pairs', 'corr_notes', 'expenses', 'holds', 'ocr_receipts', 'payrun_runs', 'safe_copies', 'savings', 'shares', 'story_year'];

	/** @param array<string,mixed> $in request values @return array{keepSettings:bool,keepFiles:bool,confirmed:bool} */
	public static function options(array $in): array {
		return [
			'keepSettings' => self::flag($in['keepSettings'] ?? true),
			'keepFiles' => self::flag($in['keepFiles'] ?? true),
			'confirmed' => is_string($in['confirm'] ?? null) && strtoupper(trim($in['confirm'])) === self::TOKEN,
		];
	}

	/** only an explicit "no" turns a keep option off: a missing or odd value keeps the data */
	private static function flag(mixed $v): bool {
		if (is_string($v)) {
			return !in_array(strtolower(trim($v)), ['0', 'false', 'no', 'off'], true);
		}
		return $v !== false && $v !== 0;
	}

	/** @return list<string> */
	public static function tables(bool $keepSettings): array {
		return $keepSettings ? self::DATA_TABLES : array_merge(self::DATA_TABLES, self::SETTING_TABLES);
	}

	/** @param list<string> $present the user values of the app @return list<string> the ones to delete */
	public static function keys(array $present, bool $keepSettings): array {
		$out = [];
		foreach ($present as $k) {
			if (!in_array($k, self::KEPT_KEYS, true) && (!$keepSettings || in_array($k, self::DATA_KEYS, true))) {
				$out[] = $k;
			}
		}
		return $out;
	}

	/**
	 * The folders below the fixed part of the archive pattern ("Paperflow/Archive/{year}/{type}": below Paperflow/Archive) that hold these
	 * documents. For documents filed before an earlier reset: their log, and so the "mkdir" entries, are gone.
	 * A pattern without a fixed part gives none: those folders lie next to the user's own.
	 * @param list<string> $paths @return list<string>
	 */
	public static function archiveFolders(array $paths, string $pattern): array {
		$fixed = [];
		foreach (explode('/', trim($pattern, '/')) as $seg) {
			if (str_contains($seg, '{')) {
				break;
			}
			$fixed[] = $seg;
		}
		$root = trim(implode('/', $fixed), '/');
		$out = [];
		foreach ($root === '' ? [] : $paths as $p) {
			for ($d = dirname(trim($p, '/')); str_starts_with($d, $root . '/'); $d = dirname($d)) {
				$out[$d] = true;
			}
		}
		return array_map('strval', array_keys($out));
	}

	/**
	 * The folders the reset may clear away when the files go too (issue #35): only ones Paperflow made itself (the "mkdir" entries of
	 * its log, and archiveFolders()), the deepest first, never an inbox, a watched folder or anything in a shared space. The caller removes them only when empty.
	 * @param list<string> $made @param list<string> $inboxes @param list<string> $spaces @return list<string> without a leading slash
	 */
	public static function folders(array $made, array $inboxes, array $spaces): array {
		$out = [];
		foreach ($made as $p) {
			$p = trim($p, '/');
			if ($p === '' || in_array('..', explode('/', $p), true) || in_array($p, $inboxes, true)) {
				continue;
			}
			foreach ($spaces as $s) {
				if ($p === $s || str_starts_with($p, $s . '/')) {
					continue 2;
				}
			}
			$out[$p] = true;
		}
		$out = array_map('strval', array_keys($out));
		usort($out, static fn (string $a, string $b): int => [substr_count($b, '/'), $a] <=> [substr_count($a, '/'), $b]);
		return $out;
	}

	/** a table name that may be emptied by the reset (the Store checks it before it builds a query) */
	public static function allowedTable(string $t): bool {
		return in_array($t, self::DATA_TABLES, true) || in_array($t, self::SETTING_TABLES, true);
	}

	/** what the reset reports back and the warning shows, from plain counts @param array<string,int> $c */
	public static function summary(array $c): array {
		$n = static fn (string $k): int => max(0, (int)($c[$k] ?? 0));
		return [
			'docs' => $n('docs'), 'files' => $n('files'), 'cases' => $n('cases'), 'rules' => $n('rules'), 'mailAccounts' => $n('mailAccounts'),
			'links' => $n('links'), 'events' => $n('events'),
			'empty' => $n('docs') + $n('cases') + $n('rules') + $n('mailAccounts') + $n('links') + $n('events') === 0,
		];
	}
}
