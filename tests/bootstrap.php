<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Test bootstrap without Nextcloud: domain and service helpers which do not require OCP.
 */

if (!interface_exists('OCP\\AppFramework\\Utility\\ITimeFactory')) {
	eval('namespace OCP\\AppFramework\\Utility; interface ITimeFactory { public function getTime(): int; }');
}
if (!interface_exists('Psr\\Log\\LoggerInterface')) {
	eval('namespace Psr\\Log; interface LoggerInterface { public function emergency(string|\\Stringable $message, array $context = []): void; public function alert(string|\\Stringable $message, array $context = []): void; public function critical(string|\\Stringable $message, array $context = []): void; public function error(string|\\Stringable $message, array $context = []): void; public function warning(string|\\Stringable $message, array $context = []): void; public function notice(string|\\Stringable $message, array $context = []): void; public function info(string|\\Stringable $message, array $context = []): void; public function debug(string|\\Stringable $message, array $context = []): void; }');
}
if (!interface_exists('OCP\\Notification\\IManager')) {
	eval('namespace OCP\\Notification; interface IManager { public function createNotification(); public function markProcessed($n); public function notify($n); }');
}

if (!interface_exists('OCP\\Files\\Node')) {
	// marker interfaces: the fakes of the tests implement them, the code under test only checks instanceof
	eval('namespace OCP\\Files; interface Node {} interface File extends Node {} interface Folder extends Node {} class NotFoundException extends \\Exception {}');
}

spl_autoload_register(static function (string $class): void {
	$map = ['OCA\\Paperflow\\Tests\\' => __DIR__ . '/', 'OCA\\Paperflow\\' => dirname(__DIR__) . '/lib/'];
	foreach ($map as $prefix => $dir) {
		if (str_starts_with($class, $prefix)) {
			$file = $dir . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
			if (is_file($file)) {
				require $file;
			}
			return;
		}
	}
});
