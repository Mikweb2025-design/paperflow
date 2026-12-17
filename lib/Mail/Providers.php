<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

/** Mail provider presets for the setup wizard: connection defaults and honest notes about app passwords / OAuth. */
final class Providers {
	/**
	 * @return list<array{key:string,label:string,host:string,port:int,security:string,monogram:string,color:string,appPassword:bool,local:bool,note:string}>
	 */
	public static function all(): array {
		return [
			['key' => 'gmail', 'label' => 'Gmail', 'host' => 'imap.gmail.com', 'port' => 993, 'security' => 'tls', 'monogram' => 'G', 'color' => '#c5221f', 'appPassword' => true, 'local' => false, 'note' => 'gmail'],
			['key' => 'outlook', 'label' => 'Outlook / Microsoft 365', 'host' => 'outlook.office365.com', 'port' => 993, 'security' => 'tls', 'monogram' => 'O', 'color' => '#0f6cbd', 'appPassword' => true, 'local' => false, 'note' => 'outlook'],
			['key' => 'icloud', 'label' => 'iCloud', 'host' => 'imap.mail.me.com', 'port' => 993, 'security' => 'tls', 'monogram' => '', 'color' => '#4b8bf5', 'appPassword' => true, 'local' => false, 'note' => 'icloud'],
			['key' => 'gmx', 'label' => 'GMX', 'host' => 'imap.gmx.net', 'port' => 993, 'security' => 'tls', 'monogram' => 'G', 'color' => '#1c4b9c', 'appPassword' => false, 'local' => false, 'note' => 'gmx'],
			['key' => 'webde', 'label' => 'web.de', 'host' => 'imap.web.de', 'port' => 993, 'security' => 'tls', 'monogram' => 'W', 'color' => '#a41e22', 'appPassword' => false, 'local' => false, 'note' => 'webde'],
			['key' => 'ionos', 'label' => 'IONOS', 'host' => 'imap.ionos.de', 'port' => 993, 'security' => 'tls', 'monogram' => 'I', 'color' => '#003d8f', 'appPassword' => false, 'local' => false, 'note' => 'ionos'],
			['key' => 'strato', 'label' => 'Strato', 'host' => 'imap.strato.de', 'port' => 993, 'security' => 'tls', 'monogram' => 'S', 'color' => '#e2001a', 'appPassword' => false, 'local' => false, 'note' => 'strato'],
			['key' => 'fastmail', 'label' => 'Fastmail', 'host' => 'imap.fastmail.com', 'port' => 993, 'security' => 'tls', 'monogram' => 'F', 'color' => '#1b6ac9', 'appPassword' => true, 'local' => false, 'note' => 'fastmail'],
			['key' => 'posteo', 'label' => 'Posteo', 'host' => 'posteo.de', 'port' => 993, 'security' => 'tls', 'monogram' => 'P', 'color' => '#0a7a4b', 'appPassword' => false, 'local' => false, 'note' => 'posteo'],
			['key' => 'mailboxorg', 'label' => 'mailbox.org', 'host' => 'imap.mailbox.org', 'port' => 993, 'security' => 'tls', 'monogram' => 'M', 'color' => '#0069b4', 'appPassword' => false, 'local' => false, 'note' => 'mailboxorg'],
			['key' => 'libero', 'label' => 'Libero', 'host' => 'imap.libero.it', 'port' => 993, 'security' => 'tls', 'monogram' => 'L', 'color' => '#0072bc', 'appPassword' => false, 'local' => false, 'note' => 'libero'],
			['key' => 'aruba', 'label' => 'Aruba', 'host' => 'imap.aruba.it', 'port' => 993, 'security' => 'tls', 'monogram' => 'A', 'color' => '#f07d00', 'appPassword' => false, 'local' => false, 'note' => 'aruba'],
			['key' => 'proton', 'label' => 'Proton Bridge', 'host' => '127.0.0.1', 'port' => 1143, 'security' => 'starttls', 'monogram' => 'P', 'color' => '#6d4aff', 'appPassword' => true, 'local' => true, 'note' => 'proton'],
			['key' => 'custom', 'label' => 'Custom', 'host' => '', 'port' => 993, 'security' => 'tls', 'monogram' => '', 'color' => '#5a6577', 'appPassword' => false, 'local' => false, 'note' => 'custom'],
		];
	}

	public static function find(string $key): ?array {
		foreach (self::all() as $p) {
			if ($p['key'] === $key) {
				return $p;
			}
		}
		return null;
	}
}
