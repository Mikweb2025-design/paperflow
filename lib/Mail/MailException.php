<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/**
 * Everything that can go wrong while talking to a mail server. $kind is a short stable code (never server text):
 * blocked (host not allowed), host (cannot resolve), net (connect/read failure), timeout, budget, tls, cert (pin mismatch / untrusted),
 * starttls (not offered), auth, protocol (the server said something invalid), limit (a size or count limit), mime.
 */
final class MailException extends \RuntimeException {
	/** kinds that will not fix themselves: the account is switched off until the user looks at it */
	public const PERSISTENT = ['auth', 'cert', 'blocked'];

	public function __construct(public readonly string $kind, string $message = '') {
		parent::__construct($message !== '' ? $message : $kind);
	}

	public function persistent(): bool {
		return in_array($this->kind, self::PERSISTENT, true);
	}
}
