<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Notification;

use OCA\Paperflow\Domain\Amounts;
use OCA\Paperflow\Domain\DocTypes;
use OCP\IURLGenerator;
use OCP\Notification\INotification;
use OCP\Notification\INotifier;
use OCP\Notification\UnknownNotificationException;

class Notifier implements INotifier {
	public function __construct(private IURLGenerator $urls) {
	}

	public function getID(): string {
		return 'paperflow';
	}

	public function getName(): string {
		return 'Paperflow';
	}

	private const T = [
		'en' => ['payment' => 'Pay %s by %s', 'cancellation' => 'Cancel %s by %s', 'end' => '%s ends on %s', 'warranty' => 'Warranty of %s ends on %s',
			'overdue' => 'overdue', 'msg' => 'Open the document in Paperflow.', 'review' => '%d documents need a look in Paperflow', 'review1' => 'A document needs a look in Paperflow',
			'review_msg' => 'Paperflow was not sure enough to file them on its own.'],
		'de' => ['payment' => '%s bis %s bezahlen', 'cancellation' => '%s bis %s kündigen', 'end' => '%s endet am %s', 'warranty' => 'Garantie von %s endet am %s',
			'overdue' => 'überfällig', 'msg' => 'Dokument in Paperflow öffnen.', 'review' => '%d Dokumente brauchen einen Blick in Paperflow', 'review1' => 'Ein Dokument braucht einen Blick in Paperflow',
			'review_msg' => 'Paperflow war sich nicht sicher genug, um sie selbst abzulegen.'],
		'it' => ['payment' => 'Pagare %s entro il %s', 'cancellation' => 'Disdire %s entro il %s', 'end' => '%s scade il %s', 'warranty' => 'La garanzia di %s scade il %s',
			'overdue' => 'scaduto', 'msg' => 'Apri il documento in Paperflow.', 'review' => '%d documenti da controllare in Paperflow', 'review1' => 'Un documento da controllare in Paperflow',
			'review_msg' => 'Paperflow non era abbastanza sicuro per archiviarli da solo.'],
	];

	public static function date(string $d, string $lang): string {
		$t = strtotime($d . ' 12:00 UTC');
		return $lang === 'en' ? gmdate('j M Y', $t) : gmdate($lang === 'de' ? 'd.m.Y' : 'd/m/Y', $t);
	}

	public function prepare(INotification $notification, string $languageCode): INotification {
		if ($notification->getApp() !== 'paperflow') {
			throw new UnknownNotificationException();
		}
		$lang = substr($languageCode, 0, 2);
		$lang = isset(self::T[$lang]) ? $lang : 'en';
		$t = self::T[$lang];
		$p = $notification->getSubjectParameters();
		$base = $this->urls->linkToRouteAbsolute('paperflow.page.index');
		$icon = $this->urls->getAbsoluteURL($this->urls->imagePath('paperflow', 'app-dark.svg'));
		if ($notification->getSubject() === 'review') {
			$n = (int)($p['n'] ?? 1);
			$notification->setParsedSubject($n === 1 ? $t['review1'] : sprintf($t['review'], $n))->setParsedMessage($t['review_msg'])->setLink($base . '#review')->setIcon($icon);
			return $notification;
		}
		if ($notification->getSubject() === 'due') {
			$kind = (string)($p['kind'] ?? 'payment');
			$who = (string)($p['correspondent'] ?? '') ?: DocTypes::label((string)($p['type'] ?? 'other'), $lang);
			if ($kind === 'payment' && isset($p['amount']) && $p['amount'] !== null) {
				$who .= ' (' . Amounts::format((int)$p['amount'], $lang) . ' ' . ($p['currency'] ?? '') . ')';
			}
			$subject = sprintf($t[$kind] ?? $t['payment'], $who, self::date((string)$p['due'], $lang));
			$notification->setParsedSubject($subject)->setParsedMessage((string)($p['name'] ?? '') . ' · ' . $t['msg'])
				->setLink($base . '#doc/' . $notification->getObjectId())->setIcon($icon);
			return $notification;
		}
		throw new UnknownNotificationException();
	}
}
