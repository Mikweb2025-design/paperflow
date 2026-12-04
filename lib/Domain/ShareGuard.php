<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** Which share-target requests may be accepted without a CSRF token: only those the browser itself marks as not cross-site. */
final class ShareGuard {
	public static function trustedSite(string $secFetchSite): bool {
		return in_array(strtolower(trim($secFetchSite)), ['same-origin', 'same-site', 'none'], true);
	}
}
