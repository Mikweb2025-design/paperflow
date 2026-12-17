<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Pure cursor and failure-backoff rules.
 * Cursor: UIDVALIDITY change resets the last UID; new mails are those with UID > last UID.
 * Backoff: auth/cert/blocked failures disable the account and notify once; other failures retry with growing delay
 * and notify at most once a day after repeated failures.
 */
final class Backoff {
	public const TRANSIENT_BASE = 300;      // 5 min
	public const TRANSIENT_MAX = 6 * 3600;  // 6 h
	public const NOTIFY_AFTER = 3;
	public const NOTIFY_EVERY = 86400;

	/** @return array{uidvalidity:int,lastUid:int,reset:bool} */
	public static function cursor(?array $stored, int $uidvalidity): array {
		$oldVal = $stored === null ? 0 : (int)($stored['uidvalidity'] ?? 0);
		$oldLast = $stored === null ? 0 : (int)($stored['lastUid'] ?? 0);
		if ($stored === null || $oldVal !== $uidvalidity) {
			return ['uidvalidity' => $uidvalidity, 'lastUid' => 0, 'reset' => $stored !== null && $oldVal !== $uidvalidity];
		}
		return ['uidvalidity' => $uidvalidity, 'lastUid' => max(0, $oldLast), 'reset' => false];
	}

	/** @param list<int> $uids @return list<int> */
	public static function newer(array $uids, int $lastUid): array {
		$out = array_values(array_filter($uids, fn ($u) => $u > $lastUid));
		sort($out);
		return $out;
	}

	/** @return array{disable:bool,status:string,failCount:int,nextCheck:int,notify:?string,notifyAt:?int,resetFail:bool} */
	public static function failure(string $kind, int $failCount, int $now, ?int $notifyAt, string $notifyKind): array {
		$persistent = in_array($kind, MailException::PERSISTENT, true);
		if ($persistent) {
			return [
				'disable' => true,
				'status' => $kind === 'auth' ? 'auth' : ($kind === 'cert' ? 'cert' : 'blocked'),
				'failCount' => $failCount + 1,
				'nextCheck' => 0,
				'notify' => $notifyKind !== $kind ? $kind : null,
				'notifyAt' => $notifyAt,
				'resetFail' => false,
			];
		}
		$n = $failCount + 1;
		$delay = min(self::TRANSIENT_MAX, self::TRANSIENT_BASE * (2 ** min(10, $n - 1)));
		$notify = null;
		$newNotifyAt = $notifyAt;
		if ($n >= self::NOTIFY_AFTER && ($notifyAt === null || $now - $notifyAt >= self::NOTIFY_EVERY)) {
			$notify = 'error';
			$newNotifyAt = $now;
		}
		return [
			'disable' => false,
			'status' => 'error',
			'failCount' => $n,
			'nextCheck' => $now + $delay,
			'notify' => $notify,
			'notifyAt' => $newNotifyAt,
			'resetFail' => false,
		];
	}

	/** @return array{disable:bool,status:string,failCount:int,nextCheck:int,notify:?string,notifyAt:?int,resetFail:bool} */
	public static function success(int $now, int $interval): array {
		return ['disable' => false, 'status' => 'ok', 'failCount' => 0, 'nextCheck' => $now + $interval, 'notify' => null, 'notifyAt' => null, 'resetFail' => true];
	}
}
