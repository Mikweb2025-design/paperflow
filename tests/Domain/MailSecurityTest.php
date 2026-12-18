<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Mail\MailService;
use OCA\Paperflow\Mail\MailStore;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

/** In-memory account store with the same public shapes and uid scoping as MailStore. */
class FakeMailStore extends MailStore {
	public array $rows = [];
	private int $seq = 1;
	public function __construct(private string $secret = 'CIPHERTEXT-SECRET-123') {}
	public array $cursors = [];
	public function cursor(string $uid, int $accountId): ?array {
		return $this->cursors[$uid . ':' . $accountId] ?? null;
	}
	public function saveCursor(string $uid, int $accountId, int $uidvalidity, int $lastUid, int $now): void {
		$this->cursors[$uid . ':' . $accountId] = ['uidvalidity' => $uidvalidity, 'lastUid' => $lastUid];
	}
	public function accounts(string $uid): array {
		$out = [];
		foreach ($this->rows as $r) {
			if ($r['uid'] === $uid) {
				$out[] = self::publicAccount($r);
			}
		}
		return $out;
	}
	public function account(string $uid, int $id): ?array {
		foreach ($this->rows as $r) {
			if ($r['uid'] === $uid && (int)$r['id'] === $id) {
				return $r;
			}
		}
		return null;
	}
	public function createAccount(string $uid, array $data, string $password, int $now): int {
		$id = $this->seq++;
		$row = ['id' => $id, 'uid' => $uid, 'password' => $this->secret, 'status' => 'new', 'status_detail' => null, 'fail_count' => 0,
			'next_check' => null, 'last_check' => null, 'last_summary' => null, 'notify_at' => null, 'notify_kind' => null, 'created' => $now, 'updated' => $now];
		foreach (['label', 'provider', 'host', 'port', 'security', 'username', 'pin', 'folder', 'ruleMode', 'allowedSenders', 'tagAddress', 'sinceDate',
			'unreadOnly', 'maxPerRun', 'markRead', 'moveFolder', 'deleteAfter', 'textPdf', 'enabled'] as $k) {
			if (!array_key_exists($k, $data)) {
				continue;
			}
			$col = strtolower(preg_replace('/[A-Z]/', '_$0', $k));
			$row[$col] = is_array($data[$k]) ? json_encode($data[$k]) : $data[$k];
		}
		$this->rows[] = $row;
		return $id;
	}
	public function updateAccount(string $uid, int $id, array $data, ?string $password, int $now): void {
		foreach ($this->rows as &$r) {
			if ($r['uid'] === $uid && (int)$r['id'] === $id) {
				foreach ($data as $k => $v) {
					$r[strtolower(preg_replace('/[A-Z]/', '_$0', $k))] = is_array($v) ? json_encode($v) : $v;
				}
				if ($password !== null) {
					$r['password'] = $this->secret;
				}
				$r['updated'] = $now;
			}
		}
	}
	public function setStatus(string $uid, int $id, array $s): void {
		foreach ($this->rows as &$r) {
			if ($r['uid'] === $uid && (int)$r['id'] === $id) {
				$r = array_merge($r, $s);
			}
		}
	}
	public function deleteAccount(string $uid, int $id): void {
		$this->rows = array_values(array_filter($this->rows, fn ($r) => !($r['uid'] === $uid && (int)$r['id'] === $id)));
	}
	public function decryptPassword(array $account): string {
		return 'mail-password';
	}
	public function runTimes(string $uid, string $kind, ?int $accountId, int $since): array {
		$out = [];
		foreach ($this->rows as $r) {
			if (($r['_run_uid'] ?? '') === $uid && ($r['_run_kind'] ?? '') === $kind && (int)($r['_run_at'] ?? 0) >= $since) {
				$out[] = (int)$r['_run_at'];
			}
		}
		return $out;
	}
	public function addRun(string $uid, ?int $accountId, string $kind, bool $ok, int $mails, int $docs, int $skipped, string $summary, int $now): int {
		$this->rows[] = ['uid' => '__run', '_run_uid' => $uid, '_run_kind' => $kind, '_run_at' => $now];
		return 1;
	}
	public function recentRuns(string $uid, int $limit = 10): array {
		return [];
	}
	public function knownHashes(string $uid, array $hashes): array {
		return [];
	}
	public function messageSeen(string $uid, string $hash): bool {
		return false;
	}
}

class FakeMailSettings extends Settings {
	public bool $enabled = true;
	public bool $allowPrivate = false;
	public array $limitsOverride = [];
	public function __construct() {}
	public function mailIn(): bool { return $this->enabled; }
	public function mailLimits(): array {
		return $this->limitsOverride + ['allowPrivate' => $this->allowPrivate, 'allowedHosts' => [], 'allowedPorts' => [993, 143],
			'maxAccounts' => 3, 'maxAttachment' => 25 * 1024 * 1024, 'maxMails' => 50, 'maxBytes' => 60 * 1024 * 1024, 'seconds' => 45];
	}
	public function lang(string $uid): string { return 'en'; }
	public function inbox(string $uid): string { return 'Paperflow/Inbox'; }
	public function allowed(string $uid): bool { return true; }
	public function activeUsers(): array { return []; }
}

class FakeMailProc extends Processor {
	public function __construct() {}
}

class FakeMailDbStore extends Store {
	public function __construct() {}
}

class FakeMailTime implements \OCP\AppFramework\Utility\ITimeFactory {
	public function __construct(public int $now = 1800000000) {}
	public function getTime(): int { return $this->now; }
}

class FakeMailNotify implements \OCP\Notification\IManager {
	public array $sent = [];
	public function createNotification() { return new class { public function setApp($a) { return $this; } public function setUser($u) { return $this; } public function setObject($t, $i) { return $this; } public function setDateTime($d) { return $this; } public function setSubject($s, $p = []) { return $this; } }; }
	public function markProcessed($n) {}
	public function notify($n) { $this->sent[] = $n; }
}

class FakeMailLogger implements \Psr\Log\LoggerInterface {
	public array $lines = [];
	public function emergency(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function alert(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function critical(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function error(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function warning(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function notice(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function info(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
	public function debug(string|\Stringable $message, array $context = []): void { $this->lines[] = (string)$message; }
}

/** API and service security: isolation between users, no credential leaks, CSRF attributes, rate limits, SSRF refusal, hostile input. */
class MailSecurityTest extends TestCase {
	private function service(?FakeMailStore $store = null, ?FakeMailSettings $settings = null, ?FakeMailTime $time = null): array {
		$store ??= new FakeMailStore();
		$settings ??= new FakeMailSettings();
		$time ??= new FakeMailTime();
		$svc = new MailService($store, $settings, new FakeMailProc(), new FakeMailDbStore(), $time, new FakeMailNotify(), new FakeMailLogger());
		return [$svc, $store, $settings, $time];
	}

	private function account(array $over = []): array {
		return $over + ['label' => 'Work mail', 'provider' => 'gmail', 'host' => 'imap.gmail.com', 'port' => 993, 'security' => 'tls',
			'username' => 'a@example.test', 'password' => 'mail-password', 'folder' => 'INBOX', 'ruleMode' => 'senders', 'allowedSenders' => ['billing@example.test'],
			'sinceDate' => '2026-12-17', 'maxPerRun' => 10];
	}

	public function testControllerRequiresCsrfOnEveryWriteAndNeverExposesSecrets(): void {
		$src = (string)file_get_contents(dirname(__DIR__, 2) . '/lib/Controller/MailController.php');
		foreach (['save', 'delete', 'test', 'preview', 'allowSender', 'check'] as $method) {
			$this->assertSame(1, preg_match('/#\[[^\]]*\]\s*public function ' . $method . '\(/', $src, $m), 'method exists ' . $method);
			$this->assertStringNotContainsString('NoCSRFRequired', $m[0], 'CSRF required on ' . $method);
		}
		$this->assertSame(1, preg_match('/#\[[^\]]*\]\s*#\[[^\]]*\]\s*public function status\(/', $src, $m), 'status attributes');
		$this->assertStringContainsString('NoCSRFRequired', $m[0], 'status is a read-only GET');
		$this->assertStringContainsString('$this->guard(', $src);
		$this->assertStringContainsString('$uid = $this->uid()', $src);
		$routes = require dirname(__DIR__, 2) . '/appinfo/routes.php';
		$urls = array_map(fn ($r) => $r['url'] . ' ' . $r['verb'], array_values(array_filter($routes['routes'], fn ($r) => str_starts_with((string)$r['name'], 'mail#'))));
		foreach (['/api/mail/status GET', '/api/mail/accounts POST', '/api/mail/accounts/{id} DELETE', '/api/mail/accounts/{id}/allow POST', '/api/mail/test POST', '/api/mail/preview POST', '/api/mail/check POST'] as $u) {
			$this->assertContains($u, $urls);
		}
	}

	public function testPublicShapeNeverContainsPasswordOrCiphertext(): void {
		$row = ['id' => 7, 'label' => 'X', 'provider' => 'custom', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u@example.test',
			'password' => 'CIPHERTEXT-SECRET-123', 'pin' => str_repeat('a', 64), 'folder' => 'INBOX', 'rule_mode' => 'senders', 'allowed_senders' => '["a@b.test"]',
			'tag_address' => '', 'since_date' => '2026-12-17', 'unread_only' => 0, 'max_per_run' => 50, 'mark_read' => 1, 'move_folder' => '', 'delete_after' => 0,
			'text_pdf' => 0, 'enabled' => 1, 'status' => 'ok', 'status_detail' => null, 'fail_count' => 0, 'next_check' => null, 'last_check' => null,
			'last_summary' => null, 'created' => 1, 'updated' => 1];
		$pub = MailStore::publicAccount($row);
		$json = (string)json_encode($pub);
		$this->assertStringNotContainsString('CIPHERTEXT-SECRET-123', $json);
		$this->assertStringNotContainsString('"password"', strtolower($json));
		$this->assertFalse(array_key_exists('password', $pub));
		$this->assertTrue($pub['hasPassword']);
		$this->assertTrue($pub['hasPin']);
		$this->assertSame('a@b.test', $pub['allowedSenders'][0]);
	}

	public function testTwoUsersAreStrictlyIsolatedAndSecretsStayIn(): void {
		[$svc, $store, $settings] = $this->service();
		$saved = $svc->saveAccount('alice', null, $this->account());
		$id = $saved['id'];
		$json = (string)json_encode($svc->status('alice'));
		$this->assertStringNotContainsString('CIPHERTEXT-SECRET-123', $json);
		$this->assertStringNotContainsString('mail-password', $json);
		$this->assertStringNotContainsString('"password"', $json);
		$this->assertCount(1, $svc->status('alice')['accounts']);
		$this->assertCount(0, $svc->status('bob')['accounts']);
		foreach (['deleteAccount' => ['bob', $id], 'allowSender' => ['bob', $id, 'evil@example.test']] as $fn => $args) {
			try {
				$svc->$fn(...$args);
				$this->fail('bob must not reach alice account via ' . $fn);
			} catch (\InvalidArgumentException $e) {
				$this->assertSame('id', $e->getMessage());
			}
		}
		$t = $svc->testConnection('bob', ['accountId' => $id]);
		$this->assertSame('blocked', $t['error'], 'bob cannot test alice account');
		$p = $svc->preview('bob', ['accountId' => $id]);
		$this->assertSame('blocked', $p['error'], 'bob cannot preview alice account');
		$this->assertSame(0, count($store->accounts('bob')));
		$svc->deleteAccount('alice', $id);
		$this->assertCount(0, $store->accounts('alice'));
	}

	public function testLocalHostsRefusedWhenAdminSwitchOff(): void {
		[$svc, , $settings] = $this->service();
		$hosts = ['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '[::1]', '::ffff:127.0.0.1', 'localhost', 'localhost.', '2130706433', '0177.0.0.1', '0x7f.0.0.1', 'user@127.0.0.1', '127.0.0.1@imap.example.test'];
		foreach ($hosts as $i => $host) {
			$r = $svc->testConnection('u' . $i, ['label' => 'L', 'host' => $host, 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p']);
			$this->assertFalse($r['ok'], 'refused ' . $host);
			$this->assertTrue(in_array($r['error'], ['blocked', 'host', 'invalid'], true), 'blocked kind for ' . $host . ': ' . json_encode($r['error']));
			// a fresh user per host keeps the rate limit out of the way
		}
		$this->assertSame('blocked', $svc->testConnection('alice', ['host' => '127.0.0.1', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'])['error']);
		$this->assertSame('blocked', $svc->preview('alice', ['host' => '127.0.0.1', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'])['error']);
		// saveAccount rejects private hosts too
		try {
			$svc->saveAccount('alice', null, $this->account(['host' => '192.168.0.10']));
			$this->fail('private host must not be saved with switch off');
		} catch (\InvalidArgumentException $e) {
			$this->assertStringContainsString('host', $e->getMessage());
		}
		$settings->enabled = false;
		$this->assertFalse($svc->testConnection('alice', ['host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'])['ok']);
		$this->assertSame('disabled', $svc->testConnection('alice', [])['error']);
	}

	public function testTestPreviewAndCheckAreRateLimited(): void {
		[$svc, , , $time] = $this->service();
		$in = ['host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'];
		// block resolution/connect quickly with a non-routable host? use localhost which is refused before network and still counts
		$local = ['host' => '127.0.0.1', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'];
		for ($i = 0; $i < 6; $i++) {
			$r = $svc->testConnection('alice', $local);
			$this->assertFalse(!empty($r['rateLimited']), 'test call ' . $i . ' allowed');
		}
		$r = $svc->testConnection('alice', $local);
		$this->assertTrue(!empty($r['rateLimited']));
		$this->assertSame('rate_limited', $r['error']);
		$this->assertTrue($r['retryAfter'] >= 1);
		// another user is unaffected
		$r = $svc->testConnection('bob', $local);
		$this->assertFalse(!empty($r['rateLimited']));
		// preview: 4 per minute
		for ($i = 0; $i < 4; $i++) {
			$r = $svc->preview('carol', $local);
			$this->assertFalse(!empty($r['rateLimited']));
		}
		$r = $svc->preview('carol', $local);
		$this->assertTrue(!empty($r['rateLimited']));
		// check now: 1 per minute
		$r = $svc->checkNow('dave');
		$this->assertFalse(!empty($r['rateLimited']));
		$r = $svc->checkNow('dave');
		$this->assertTrue(!empty($r['rateLimited']));
		$this->assertSame('rate_limited', $r['error']);
		// after the window passes it works again
		$time->now += 61;
		$r = $svc->checkNow('dave');
		$this->assertFalse(!empty($r['rateLimited']));
	}

	public function testAccountLimitAndHostileInput(): void {
		[$svc, , $settings] = $this->service();
		$settings->limitsOverride = ['maxAccounts' => 2];
		$svc->saveAccount('alice', null, $this->account());
		$svc->saveAccount('alice', null, $this->account(['label' => 'Second']));
		try {
			$svc->saveAccount('alice', null, $this->account(['label' => 'Third']));
			$this->fail('max accounts enforced');
		} catch (\InvalidArgumentException $e) {
			$this->assertStringContainsString('limit', $e->getMessage());
		}
		$bad = [
			['label' => str_repeat('x', 121), 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'],
			['label' => "bad\x00name", 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 25, 'security' => 'tls', 'username' => 'u', 'password' => 'p'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'plain', 'username' => 'u', 'password' => 'p'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => "u\r\nX", 'password' => 'p'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p', 'pin' => 'nothex'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p', 'ruleMode' => 'everything'],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p', 'maxPerRun' => 0],
			['label' => 'Ok', 'host' => 'imap.example.test', 'port' => 993, 'security' => 'tls', 'username' => 'u', 'password' => 'p', 'moveFolder' => "INBOX\r\nLOGOUT"],
		];
		foreach ($bad as $i => $in) {
			try {
				$svc->saveAccount('mallory', null, $in);
				$this->fail('hostile input accepted: ' . $i);
			} catch (\InvalidArgumentException $e) {
				$this->assertTrue($e->getMessage() !== '', 'rejected ' . $i);
			}
		}
		// XSS-ish label is stored as data (escaped by the UI), 4-byte unicode survives validation
		$ok = $svc->saveAccount('mallory', null, $this->account(['label' => '<img src=x onerror=alert(1)> 😀']));
		$this->assertSame('<img src=x onerror=alert(1)> 😀', $ok['label']);
		// editing host without a new password is rejected
		try {
			$svc->saveAccount('mallory', $ok['id'], ['host' => 'imap.other.test', 'username' => 'a@example.test']);
			$this->fail('host change without password must fail');
		} catch (\InvalidArgumentException $e) {
			$this->assertStringContainsString('password', $e->getMessage());
		}
	}

	public function testAllowSenderAppendsCleanAndDeduplicates(): void {
		[$svc] = $this->service();
		$acc = $svc->saveAccount('alice', null, $this->account());
		$r = $svc->allowSender('alice', $acc['id'], 'New.Sender@Example.TEST');
		$this->assertContains('new.sender@example.test', $r['allowedSenders']);
		$r = $svc->allowSender('alice', $acc['id'], 'new.sender@example.test');
		$this->assertCount(2, $r['allowedSenders']);
		try {
			$svc->allowSender('alice', $acc['id'], 'bad sender <>');
			$this->fail('invalid sender rejected');
		} catch (\InvalidArgumentException $e) {
			$this->assertSame('sender', $e->getMessage());
		}
	}

	public function testRuleChangeRewindsTheCursorSoRejectedMailsAreSeenAgain(): void {
		[$svc, $store] = $this->service();
		$acc = $svc->saveAccount('alice', null, $this->account(['allowedSenders' => []]));
		$store->saveCursor('alice', $acc['id'], 7, 42, 1);
		// a change that is not a rule (label) keeps the cursor
		$svc->saveAccount('alice', $acc['id'], ['label' => 'Renamed']);
		$this->assertSame(42, $store->cursor('alice', $acc['id'])['lastUid']);
		// allowing a sender (quick action) rewinds it; the UIDVALIDITY stays
		$svc->allowSender('alice', $acc['id'], 'billing@example.test');
		$this->assertSame(0, $store->cursor('alice', $acc['id'])['lastUid']);
		$this->assertSame(7, $store->cursor('alice', $acc['id'])['uidvalidity']);
		// editing the allowlist in the account form does the same
		$store->saveCursor('alice', $acc['id'], 7, 42, 1);
		$svc->saveAccount('alice', $acc['id'], ['allowedSenders' => ['other@example.test']]);
		$this->assertSame(0, $store->cursor('alice', $acc['id'])['lastUid']);
		// saving the same rules again does not
		$store->saveCursor('alice', $acc['id'], 7, 42, 1);
		$svc->saveAccount('alice', $acc['id'], ['allowedSenders' => ['other@example.test']]);
		$this->assertSame(42, $store->cursor('alice', $acc['id'])['lastUid']);
	}

	public function testAccountRemovalDeletesScopedRowsAndUserPurgeCoversMailTables(): void {
		$purge = (string)file_get_contents(dirname(__DIR__, 2) . '/lib/Db/Store.php');
		foreach (['pf_mail_accounts', 'pf_mail_cursors', 'pf_mail_seen', 'pf_mail_hashes', 'pf_mail_runs'] as $t) {
			$this->assertStringContainsString($t, $purge, 'purgeUser cleans ' . $t);
		}
		$src = (string)file_get_contents(dirname(__DIR__, 2) . '/lib/Mail/MailStore.php');
		foreach (['pf_mail_cursors', 'pf_mail_seen', 'pf_mail_hashes', 'pf_mail_accounts'] as $t) {
			$this->assertStringContainsString($t, $src);
		}
		$this->assertStringContainsString('->andWhere($q->expr()->eq(\'uid\'', $src, 'queries are uid scoped');
		$svcSrc = (string)file_get_contents(dirname(__DIR__, 2) . '/lib/Mail/MailService.php');
		preg_match_all('/\$this->logger->\w+\([^;]+;/', $svcSrc, $logCalls);
		$this->assertTrue(count($logCalls[0]) >= 2, 'logger calls exist');
		foreach ($logCalls[0] as $call) {
			$this->assertStringNotContainsString('password', strtolower($call));
			$this->assertStringNotContainsString('subject', strtolower($call));
			$this->assertStringNotContainsString('content', strtolower($call));
		}
		$this->assertStringNotContainsString('var_dump', $svcSrc);
		$this->assertStringNotContainsString('error_log', $svcSrc);
	}
}
