<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/** A byte and time budget for one run against one server: whatever the server sends, the run ends when it is used up. */
final class Budget {
	private int $used = 0;
	private float $deadline;
	/** @var callable():float */
	private $clock;

	public function __construct(private int $maxBytes, float $seconds, ?callable $clock = null) {
		$this->clock = $clock ?? static fn (): float => microtime(true);
		$this->deadline = ($this->clock)() + max(0.1, $seconds);
	}

	public function charge(int $bytes): void {
		$this->used += $bytes;
		if ($this->used > $this->maxBytes) {
			throw new MailException('budget', 'byte budget used up');
		}
	}

	public function remainingBytes(): int {
		return max(0, $this->maxBytes - $this->used);
	}

	public function usedBytes(): int {
		return $this->used;
	}

	public function remainingSeconds(): float {
		return $this->deadline - ($this->clock)();
	}

	public function checkTime(): void {
		if ($this->remainingSeconds() <= 0) {
			throw new MailException('timeout', 'time budget used up');
		}
	}
}
