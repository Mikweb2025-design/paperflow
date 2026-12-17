<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/** Pure sliding-window rate limit checks over recorded run timestamps. */
final class RateLimit {
	public const CHECK_NOW = ['minute' => 1, 'hour' => 10];
	public const TEST = ['minute' => 6, 'hour' => 40];
	public const PREVIEW = ['minute' => 4, 'hour' => 30];

	/**
	 * @param list<int> $timestamps recorded attempts (unix seconds)
	 * @param array{minute:int,hour:int} $limits
	 * @return array{allowed:bool,retryAfter:int,usedMinute:int,usedHour:int}
	 */
	public static function check(array $timestamps, int $now, array $limits): array {
		$minute = array_filter($timestamps, fn ($t) => $t > $now - 60 && $t <= $now);
		$hour = array_filter($timestamps, fn ($t) => $t > $now - 3600 && $t <= $now);
		$usedM = count($minute);
		$usedH = count($hour);
		if ($usedM >= (int)$limits['minute']) {
			$oldest = min($minute);
			return ['allowed' => false, 'retryAfter' => max(1, $oldest + 60 - $now), 'usedMinute' => $usedM, 'usedHour' => $usedH];
		}
		if ($usedH >= (int)$limits['hour']) {
			$oldest = min($hour);
			return ['allowed' => false, 'retryAfter' => max(1, $oldest + 3600 - $now), 'usedMinute' => $usedM, 'usedHour' => $usedH];
		}
		return ['allowed' => true, 'retryAfter' => 0, 'usedMinute' => $usedM, 'usedHour' => $usedH];
	}
}
