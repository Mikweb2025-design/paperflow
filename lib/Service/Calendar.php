<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Amounts;
use OCA\Paperflow\Domain\DocTypes;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

/**
 * Private calendar "Paperflow" of the user (not shared) with one all-day event per deadline and an alarm
 * the configured number of days before. Built on the DAV app's CalDavBackend.
 */
class Calendar {
	private const BACKEND = 'OCA\\DAV\\CalDAV\\CalDavBackend';
	public const URI = 'paperflow-deadlines';

	public function __construct(private ContainerInterface $container, private LoggerInterface $logger) {
	}

	private function backend(): object {
		return $this->container->get(self::BACKEND);
	}

	private static function principal(string $uid): string {
		return 'principals/users/' . $uid;
	}

	private function find(string $uid): ?array {
		foreach ($this->backend()->getCalendarsForUser(self::principal($uid)) as $c) {
			if (($c['uri'] ?? '') === self::URI) {
				return $c;
			}
		}
		return null;
	}

	private function ensure(string $uid): array {
		$c = $this->find($uid);
		if ($c !== null) {
			return $c;
		}
		$this->backend()->createCalendar(self::principal($uid), self::URI, ['{DAV:}displayname' => 'Paperflow', '{http://apple.com/ns/ical/}calendar-color' => '#6D5BF4']);
		$c = $this->find($uid);
		if ($c === null) {
			throw new \RuntimeException('calendar_not_created');
		}
		return $c;
	}

	private static function esc(string $s): string {
		return str_replace(["\\", ';', ',', "\n"], ["\\\\", '\;', '\\,', '\\n'], $s);
	}

	public static function ics(array $doc, string $lang, int $alarmDays, string $link): string {
		$kind = ['payment' => ['en' => 'Pay', 'de' => 'Zahlen', 'it' => 'Pagare'], 'cancellation' => ['en' => 'Cancel by', 'de' => 'Kündigen bis', 'it' => 'Disdire entro'],
			'end' => ['en' => 'Ends', 'de' => 'Endet', 'it' => 'Scade'], 'warranty' => ['en' => 'Warranty ends', 'de' => 'Garantie endet', 'it' => 'Fine garanzia']][$doc['dueKind'] ?? 'payment'] ?? ['en' => 'Deadline', 'de' => 'Frist', 'it' => 'Scadenza'];
		$title = ($kind[$lang] ?? $kind['en']) . ': ' . ($doc['correspondent'] ?: DocTypes::label((string)$doc['type'], $lang));
		if (($doc['amount'] ?? null) !== null && ($doc['dueKind'] ?? '') === 'payment') {
			$title .= ' ' . Amounts::format((int)$doc['amount'], $lang) . ' ' . ($doc['currency'] ?? '');
		}
		$d = str_replace('-', '', (string)$doc['due']);
		$next = gmdate('Ymd', strtotime($doc['due'] . ' 12:00 UTC') + 86400);
		$lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paperflow//Nextcloud//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
			'UID:paperflow-' . $doc['id'] . '@paperflow', 'DTSTAMP:' . gmdate('Ymd\THis\Z'), 'DTSTART;VALUE=DATE:' . $d, 'DTEND;VALUE=DATE:' . $next,
			'SUMMARY:' . self::esc(trim($title)), 'DESCRIPTION:' . self::esc($doc['name'] . "\n" . $link), 'URL:' . $link, 'TRANSP:TRANSPARENT'];
		if ($alarmDays > 0) {
			$lines = array_merge($lines, ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' . self::esc(trim($title)), 'TRIGGER:-P' . $alarmDays . 'D', 'END:VALARM']);
		}
		$lines = array_merge($lines, ['END:VEVENT', 'END:VCALENDAR']);
		return implode("\r\n", $lines) . "\r\n";
	}

	/** an all-day event for a to-do of a case (same calendar, alarm and escaping as a document deadline) */
	public static function icsCase(int $itemId, string $title, string $caseTitle, string $date, int $alarmDays, string $link): string {
		$d = str_replace('-', '', $date);
		$next = gmdate('Ymd', strtotime($date . ' 12:00 UTC') + 86400);
		$lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paperflow//Nextcloud//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
			'UID:paperflow-case-' . $itemId . '@paperflow', 'DTSTAMP:' . gmdate('Ymd\THis\Z'), 'DTSTART;VALUE=DATE:' . $d, 'DTEND;VALUE=DATE:' . $next,
			'SUMMARY:' . self::esc(trim($title)), 'DESCRIPTION:' . self::esc($caseTitle . "\n" . $link), 'URL:' . $link, 'TRANSP:TRANSPARENT'];
		if ($alarmDays > 0) {
			$lines = array_merge($lines, ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' . self::esc(trim($title)), 'TRIGGER:-P' . $alarmDays . 'D', 'END:VALARM']);
		}
		$lines = array_merge($lines, ['END:VEVENT', 'END:VCALENDAR']);
		return implode("\r\n", $lines) . "\r\n";
	}

	/** creates or replaces the calendar event of a case to-do, returns its object URI */
	public function putCaseItem(string $uid, int $itemId, string $title, string $caseTitle, string $date, int $alarmDays, string $link): ?string {
		try {
			$cal = $this->ensure($uid);
			$uri = 'paperflow-case-' . $itemId . '.ics';
			$b = $this->backend();
			$ics = self::icsCase($itemId, $title, $caseTitle, $date, $alarmDays, $link);
			if ($b->getCalendarObject((int)$cal['id'], $uri) !== null) {
				$b->updateCalendarObject((int)$cal['id'], $uri, $ics);
			} else {
				$b->createCalendarObject((int)$cal['id'], $uri, $ics);
			}
			return $uri;
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow calendar: ' . $e->getMessage(), ['app' => 'paperflow']);
			return null;
		}
	}

	/** creates or replaces the event of a document, returns its object URI */
	public function put(string $uid, array $doc, string $lang, int $alarmDays, string $link): ?string {
		if (empty($doc['due'])) {
			return null;
		}
		try {
			$cal = $this->ensure($uid);
			$uri = 'paperflow-' . $doc['id'] . '.ics';
			$b = $this->backend();
			$ics = self::ics($doc, $lang, $alarmDays, $link);
			if ($b->getCalendarObject((int)$cal['id'], $uri) !== null) {
				$b->updateCalendarObject((int)$cal['id'], $uri, $ics);
			} else {
				$b->createCalendarObject((int)$cal['id'], $uri, $ics);
			}
			return $uri;
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow calendar: ' . $e->getMessage(), ['app' => 'paperflow']);
			return null;
		}
	}

	public function delete(string $uid, string $uri): void {
		try {
			$cal = $this->find($uid);
			if ($cal !== null && $this->backend()->getCalendarObject((int)$cal['id'], $uri) !== null) {
				$this->backend()->deleteCalendarObject((int)$cal['id'], $uri);
			}
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow calendar delete: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
	}
}
