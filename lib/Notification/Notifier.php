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
			'review_msg' => 'Paperflow was not sure enough to file them on its own.', 'warranty_s' => 'The warranty of %s ends on %s (in %d days)', 'warranty_m' => 'Check the device now: repairs are free until then.',
			'no_reply' => '%s has not confirmed your cancellation yet', 'billed_after' => '%s keeps billing after the end of the contract', 'cancel_m' => 'Sent on %s. Open the subscriptions radar.',
			'case_due' => 'To do by %2$s: %1$s', 'case_m' => 'Case: %s',
			'mail_auth' => 'Mail-in stopped for %s: sign-in failed', 'mail_auth_m' => 'Open Settings → Mail-in to reconnect %s and enter a new password.',
			'mail_error' => 'Mail-in cannot reach %s right now', 'mail_error_m' => 'Paperflow keeps retrying quietly. Open Settings → Mail-in for details.'],
		'de' => ['payment' => '%s bis %s bezahlen', 'cancellation' => '%s bis %s kündigen', 'end' => '%s endet am %s', 'warranty' => 'Garantie von %s endet am %s',
			'overdue' => 'überfällig', 'msg' => 'Dokument in Paperflow öffnen.', 'review' => '%d Dokumente brauchen einen Blick in Paperflow', 'review1' => 'Ein Dokument braucht einen Blick in Paperflow',
			'review_msg' => 'Paperflow war sich nicht sicher genug, um sie selbst abzulegen.', 'warranty_s' => 'Die Garantie für %s endet am %s (in %d Tagen)', 'warranty_m' => 'Jetzt das Gerät prüfen: bis dahin sind Reparaturen kostenlos.',
			'no_reply' => '%s hat Ihre Kündigung noch nicht bestätigt', 'billed_after' => '%s stellt nach Vertragsende weiter Rechnungen', 'cancel_m' => 'Gesendet am %s. Abo-Radar öffnen.',
			'case_due' => 'Zu erledigen bis %2$s: %1$s', 'case_m' => 'Vorgang: %s',
			'mail_auth' => 'Mail-in für %s gestoppt: Anmeldung fehlgeschlagen', 'mail_auth_m' => 'Einstellungen → Mail-in öffnen, %s neu verbinden und ein neues Passwort eingeben.',
			'mail_error' => 'Mail-in kann %s gerade nicht erreichen', 'mail_error_m' => 'Paperflow versucht es still weiter. Details unter Einstellungen → Mail-in.'],
		'it' => ['payment' => 'Pagare %s entro il %s', 'cancellation' => 'Disdire %s entro il %s', 'end' => '%s scade il %s', 'warranty' => 'La garanzia di %s scade il %s',
			'overdue' => 'scaduto', 'msg' => 'Apri il documento in Paperflow.', 'review' => '%d documenti da controllare in Paperflow', 'review1' => 'Un documento da controllare in Paperflow',
			'review_msg' => 'Paperflow non era abbastanza sicuro per archiviarli da solo.', 'warranty_s' => 'La garanzia di %s scade il %s (tra %d giorni)', 'warranty_m' => 'Controlla ora il prodotto: fino ad allora le riparazioni sono gratuite.',
			'no_reply' => '%s non ha ancora confermato la tua disdetta', 'billed_after' => '%s continua a fatturare dopo la fine del contratto', 'cancel_m' => 'Inviata il %s. Apri il radar abbonamenti.',
			'case_due' => 'Da fare entro il %2$s: %1$s', 'case_m' => 'Pratica: %s',
			'mail_auth' => 'Mail-in fermato per %s: accesso non riuscito', 'mail_auth_m' => 'Apri Impostazioni → Mail-in, ricollega %s e inserisci una nuova password.',
			'mail_error' => 'Mail-in non riesce a raggiungere %s', 'mail_error_m' => 'Paperflow riprova in silenzio. Dettagli in Impostazioni → Mail-in.'],
	];

	private const YEAR = [
		'en' => ['Your Paperwork Year %d is ready', 'See what Paperflow filed, found and saved for you.'],
		'de' => ['Dein Papierkram-Jahr %d ist fertig', 'Sieh, was Paperflow für dich abgelegt, gefunden und gespart hat.'],
		'it' => ['Il tuo anno di documenti %d è pronto', 'Scopri cosa Paperflow ha archiviato, trovato e risparmiato per te.'],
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
		if ($notification->getSubject() === 'year') {
			$y = self::YEAR[$lang];
			$notification->setParsedSubject(sprintf($y[0], (int)($p['year'] ?? 0)))->setParsedMessage($y[1])->setLink($base . '#insights/year')->setIcon($icon);
			return $notification;
		}
		if ($notification->getSubject() === 'warranty') {
			$notification->setParsedSubject(sprintf($t['warranty_s'], (string)($p['product'] ?? ''), self::date((string)$p['end'], $lang), (int)($p['days'] ?? 0)))
				->setParsedMessage($t['warranty_m'])->setLink($base . '#doc/' . $notification->getObjectId())->setIcon($icon);
			return $notification;
		}
		if ($notification->getSubject() === 'mail_auth' || $notification->getSubject() === 'mail_error') {
			$auth = $notification->getSubject() === 'mail_auth';
			$notification->setParsedSubject(sprintf($t[$auth ? 'mail_auth' : 'mail_error'], (string)($p['label'] ?? '')))
				->setParsedMessage(sprintf($t[$auth ? 'mail_auth_m' : 'mail_error_m'], (string)($p['label'] ?? '')))->setLink($base . '#settings/mailin')->setIcon($icon);
			return $notification;
		}
		if ($notification->getSubject() === 'case_due') {
			$notification->setParsedSubject(sprintf($t['case_due'], (string)($p['label'] ?? ''), self::date((string)($p['due'] ?? '2000-01-01'), $lang)))->setParsedMessage(sprintf($t['case_m'], (string)($p['case'] ?? '')))
				->setLink($base . '#case/' . (int)($p['caseId'] ?? 0))->setIcon($icon);
			return $notification;
		}
		if ($notification->getSubject() === 'cancel') {
			$st = (string)($p['status'] ?? 'no_reply');
			$notification->setParsedSubject(sprintf($t[$st === 'billed_after' ? 'billed_after' : 'no_reply'], (string)($p['correspondent'] ?? '')))
				->setParsedMessage(sprintf($t['cancel_m'], self::date((string)($p['sentAt'] ?? '2000-01-01'), $lang)))->setLink($base . '#subscriptions')->setIcon($icon);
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
