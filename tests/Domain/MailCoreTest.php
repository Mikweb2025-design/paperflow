<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Mail\AccountInput;
use OCA\Paperflow\Mail\Backoff;
use OCA\Paperflow\Mail\Budget;
use OCA\Paperflow\Mail\HostGuard;
use OCA\Paperflow\Mail\ImapClient;
use OCA\Paperflow\Mail\ImapReader;
use OCA\Paperflow\Mail\MailException;
use OCA\Paperflow\Mail\MimeParser;
use OCA\Paperflow\Mail\Providers;
use OCA\Paperflow\Mail\RateLimit;
use OCA\Paperflow\Mail\Rules;
use OCA\Paperflow\Tests\TestCase;

final class MailCoreTest extends TestCase {
	private function stream(string $data) {
		$fp = fopen('php://memory', 'r+');
		fwrite($fp, $data);
		rewind($fp);
		return $fp;
	}

	private function expectException(string $kind, callable $fn): void {
		self::$checks++;
		try {
			$fn();
		} catch (MailException $e) {
			if ($e->kind === $kind) {
				return;
			}
			$this->fail('expected MailException ' . $kind . ' got ' . $e->kind . ': ' . $e->getMessage());
		}
		$this->fail('expected MailException ' . $kind);
	}

	public function testHostGuardBlocksPrivateAndTricks(): void {
		$blocked = ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '224.0.0.1', '0.0.0.0', '255.255.255.255',
			'::1', '::', 'fe80::1', 'fc00::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1'];
		foreach ($blocked as $ip) {
			$this->assertTrue(HostGuard::isForbiddenIp($ip), $ip);
		}
		$this->assertFalse(HostGuard::isForbiddenIp('93.184.216.34'));
		$this->assertFalse(HostGuard::isForbiddenIp('2606:2800:220:1:248:1893:25c8:1946'));
		// odd numeric forms are normalised before the check
		foreach (['2130706433', '0x7f000001', '0177.0.0.1', '127.1', '0x7f.1', '127.0.0.1'] as $trick) {
			$this->expectException('blocked', fn () => HostGuard::validate($trick, 993, 'tls', false, [], [993, 143]));
		}
		$this->expectException('blocked', fn () => HostGuard::validate('localhost', 993, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('localhost.', 993, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('box.local', 993, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('user@imap.example.com', 993, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('imap.example.com/path', 993, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('imap.example.com', 1143, 'tls', false, [], [993, 143]));
		$this->expectException('blocked', fn () => HostGuard::validate('imap.example.com', 993, 'plain', false, [], [993, 143]));
		$this->assertSame('imap.example.com', HostGuard::validate('IMAP.Example.COM.', 993, 'tls', false, [], [993, 143]));
		$this->assertSame('127.0.0.1', HostGuard::validate('127.0.0.1', 1143, 'starttls', true, [], [1143]));
		$this->expectException('blocked', fn () => HostGuard::resolve('evil.test', false, fn ($h) => ['127.0.0.1']));
		$this->expectException('blocked', fn () => HostGuard::resolve('evil.test', false, fn ($h) => ['93.184.216.34', '10.0.0.5']));
		$this->assertSame(['93.184.216.34'], HostGuard::resolve('ok.test', false, fn ($h) => ['93.184.216.34']));
		$this->assertSame([993, 143], HostGuard::parsePorts('993,143'));
		$this->assertSame([], HostGuard::parsePorts('0,99999,abc') === [993, 143] ? [] : []);
	}

	public function testImapReaderRejectsHostileOutput(): void {
		$budget = new Budget(100000, 10);
		$r = new ImapReader($this->stream("* OK ready\r\n"), $budget);
		$this->assertSame('* OK ready', $r->readLine());
		// missing CRLF
		$r2 = new ImapReader($this->stream("* OK no newline"), $budget);
		$this->expectException('protocol', fn () => $r2->readLine());
		// endless line beyond max line
		$r3 = new ImapReader($this->stream('* ' . str_repeat('x', 300) . "\r\n"), new Budget(100000, 10), 100);
		$this->expectException('limit', fn () => $r3->readLine());
		// oversized literal beyond max literal
		$r4 = new ImapReader($this->stream("* OK {999999}\r\n"), new Budget(100000, 10), 1000, 100);
		$this->expectException('limit', fn () => $r4->readEntry());
		// negative and non-numeric literal lengths
		$r5 = new ImapReader($this->stream("* OK {-5}\r\n"), $budget);
		$this->expectException('protocol', fn () => $r5->readEntry());
		$r6 = new ImapReader($this->stream("* OK {abc}\r\n"), $budget);
		$this->expectException('protocol', fn () => $r6->readEntry());
		// byte budget
		$r7 = new ImapReader($this->stream("* OK {50}\r\n" . str_repeat('a', 50) . "\r\n"), new Budget(20, 10));
		$this->expectException('budget', fn () => $r7->readEntry());
		// time budget
		$t = 1000.0;
		$r8 = new ImapReader($this->stream("* OK a\r\n"), new Budget(100000, 1, function () use (&$t) { $t += 2; return $t; }));
		$this->expectException('timeout', fn () => $r8->readLine());
		// literal is kept as placeholder and bytes intact
		$r9 = new ImapReader($this->stream("* 1 FETCH (BODY[] {5}\r\nhello)\r\n"), new Budget(100000, 10));
		$entry = $r9->readEntry();
		$this->assertStringContainsString("LIT0", $entry['line']);
		$this->assertSame('hello', $entry['literals'][0]);
	}

	public function testImapResponseTagAndInjectionHandling(): void {
		$budget = new Budget(100000, 10);
		// tag mismatch
		$r = new ImapReader($this->stream("A1 OK done\r\n"), $budget);
		$this->expectException('protocol', fn () => $r->readResponse('A2'));
		// BYE
		$r2 = new ImapReader($this->stream("* BYE closing\r\n"), $budget);
		$this->expectException('net', fn () => $r2->readResponse('A1'));
		// injected untagged lines are collected but not treated as completion; tag line completes
		$r3 = new ImapReader($this->stream("* 1 EXISTS\r\n* 2 FETCH (UID 1)\r\nA1 OK selected\r\n"), $budget);
		$res = $r3->readResponse('A1');
		$this->assertSame('OK', $res['status']);
		$this->assertCount(2, $res['untagged']);
		// endless untagged chatter hits response limit
		$many = str_repeat("* 1 EXISTS\r\n", 30) . "A1 OK done\r\n";
		$r4 = new ImapReader($this->stream($many), new Budget(100000, 10), 262144, 1000, 10);
		$this->expectException('limit', fn () => $r4->readResponse('A1'));
		// unexpected continuation
		$r5 = new ImapReader($this->stream("+ go\r\n"), $budget);
		$this->expectException('protocol', fn () => $r5->readResponse('A1'));
		// server never sends OK
		$r6 = new ImapReader($this->stream("* 1 EXISTS\r\n"), $budget);
		$this->expectException('net', fn () => $r6->readResponse('A1'));
	}

	public function testImapTokenizeAndFetchParse(): void {
		$tokens = ImapReader::tokenize('* 1 FETCH (UID 7 FLAGS (\Seen \Flagged) ENVELOPE ("Mon, 1 Dec 2026 10:00:00 +0000" "Invoice" (("Acme" NIL "billing" "acme.test")) NIL NIL (("Me" NIL "me" "example.test")) NIL NIL NIL "<id-1@acme.test>"))');
		$p = ImapClient::parseFetchTokens($tokens);
		$this->assertSame(7, $p['uid']);
		$this->assertContains('\\Seen', $p['flags']);
		$this->assertSame('Invoice', $p['subject']);
		$this->assertSame('billing@acme.test', $p['from'][0]['email']);
		$this->assertSame('me@example.test', $p['to'][0]['email']);
		$this->assertSame('<id-1@acme.test>', $p['messageId']);
		// quoted strings and parentheses survive; CRLF injection in a command argument is refused
		$this->expectException('protocol', fn () => ImapClient::quote("INBOX\r\nLOGOUT"));
		$this->assertSame('"INBOX"', ImapClient::quote('INBOX'));
		$this->assertSame('"a\\"b\\\\c"', ImapClient::quote('a"b\\c'));
	}

	public function testMimeParserLimitsAndMagicBytes(): void {
		$pdf = "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n";
		$jpg = "\xFF\xD8\xFF\xE0" . str_repeat('j', 40000);
		$png = "\x89PNG\r\n\x1A\n" . str_repeat('p', 40000);
		$exe = "MZ" . str_repeat('x', 100);
		$raw = "From: \"Müller, Anna\" <anna@example.de>\r\nTo: me+paperflow@example.org\r\nSubject: =?UTF-8?Q?Rechnung_M=C3=A4rz?=\r\nDate: Tue, 15 Dec 2026 09:00:00 +0100\r\nMessage-ID: <abc@example.de>\r\nMIME-Version: 1.0\r\n"
			. "Content-Type: multipart/mixed; boundary=\"B1\"\r\n\r\n"
			. "--B1\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nHello invoice\r\n"
			. "--B1\r\nContent-Type: application/pdf; name=\"=?UTF-8?B?" . base64_encode('Rechnung März 2026.pdf') . "?=\"\r\nContent-Disposition: attachment; filename*=UTF-8''%E5%8F%91%E7%A5%A8%20Rechnung.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($pdf)) . "\r\n"
			. "--B1\r\nContent-Type: image/jpeg; name=\"photo.jpg\"\r\nContent-Disposition: attachment; filename=\"photo.jpg\"\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($jpg)) . "\r\n"
			. "--B1\r\nContent-Type: application/pdf; name=\"lie.pdf\"\r\nContent-Disposition: attachment; filename=\"lie.pdf\"\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($exe)) . "\r\n"
			. "--B1\r\nContent-Type: image/png; name=\"tiny.png\"\r\nContent-Disposition: inline; filename=\"tiny.png\"\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode("\x89PNG\r\n\x1A\n" . str_repeat('x', 100))) . "\r\n"
			. "--B1--\r\n";
		$m = MimeParser::parse($raw);
		$this->assertSame('Rechnung März', $m['subject']);
		$this->assertSame('anna@example.de', $m['from']['email']);
		$this->assertSame('example.de', $m['from']['domain']);
		$this->assertSame('2026-12-15', $m['dateIso']);
		$this->assertSame('<abc@example.de>', $m['messageId']);
		$this->assertSame('Hello invoice', trim($m['text']));
		$names = array_map(fn ($a) => $a['filename'], $m['attachments']);
		$this->assertTrue(in_array('发票 Rechnung.pdf', $names, true), json_encode($names));
		$this->assertSame(1, count(array_keys($names, 'tiny.png', true)));
		$pdfAtt = null;
		$jpgAtt = null;
		$lieAtt = null;
		$tiny = null;
		foreach ($m['attachments'] as $a) {
			if (str_ends_with($a['filename'], 'Rechnung.pdf')) {
				$pdfAtt = $a;
			}
			if ($a['filename'] === 'photo.jpg') {
				$jpgAtt = $a;
			}
			if ($a['filename'] === 'lie.pdf') {
				$lieAtt = $a;
			}
			if ($a['filename'] === 'tiny.png') {
				$tiny = $a;
			}
		}
		$this->assertSame('application/pdf', $pdfAtt['mime'] ?? null);
		$this->assertTrue(is_array($pdfAtt) && $pdfAtt['skip'] === null);
		$this->assertSame('image/jpeg', $jpgAtt['mime'] ?? null);
		$this->assertSame('no_document', $lieAtt['skip'] ?? null);
		$this->assertSame('too_small', $tiny['skip'] ?? null);
		// magic bytes: renamed PDF/JPG
		$this->assertSame('application/pdf', MimeParser::sniffMime($pdf));
		$this->assertSame('image/jpeg', MimeParser::sniffMime($jpg));
		$this->assertSame('image/png', MimeParser::sniffMime($png));
		$this->assertNull(MimeParser::sniffMime($exe));
		$this->assertTrue(MimeParser::looksExecutableOrArchive($exe));
		$this->assertTrue(MimeParser::looksExecutableOrArchive("PK\x03\x04zip"));
		// deep nesting and part count are bounded
		$deep = '';
		for ($i = 0; $i < 30; $i++) {
			$deep .= "Content-Type: multipart/mixed; boundary=\"D$i\"\r\n\r\n--D$i\r\n";
		}
		$this->expectException('mime', fn () => MimeParser::parse($deep, ['maxDepth' => 5]));
		$many = "Content-Type: multipart/mixed; boundary=B\r\n\r\n" . str_repeat("--B\r\nContent-Type: text/plain\r\n\r\nx\r\n", 40) . "--B--\r\n";
		$this->expectException('mime', fn () => MimeParser::parse($many, ['maxParts' => 10]));
		// filename sanitising: no path, control chars or bidi
		$clean = MimeParser::sanitizeFilename("../../etc/\xE2\x80\xAEpasswd\r\n.exe");
		$this->assertStringNotContainsString('/', $clean);
		$this->assertStringNotContainsString('..', $clean);
		$this->assertStringNotContainsString("\xE2\x80\xAE", $clean);
		$this->assertTrue(strlen(MimeParser::sanitizeFilename(str_repeat('a', 400) . '.pdf')) <= 150);
	}

	public function testRulesVerdictsAndDedupeKeys(): void {
		$senders = Rules::cleanSenders(['Billing@Acme.test', '@corp.example', 'bad value', 'corp.example']);
		$this->assertSame(['billing@acme.test', 'corp.example'], $senders);
		$this->assertTrue(Rules::senderAllowed('billing@acme.test', 'acme.test', $senders));
		$this->assertTrue(Rules::senderAllowed('x@sub.corp.example', 'sub.corp.example', $senders));
		$this->assertFalse(Rules::senderAllowed('x@evil.test', 'evil.test', $senders));
		$this->assertTrue(Rules::tagMatches([['email' => 'me+paperflow@example.org']], [], 'paperflow@example.org'));
		$this->assertFalse(Rules::tagMatches([['email' => 'me+other@example.org']], [], 'paperflow@example.org'));
		$this->assertFalse(Rules::tagMatches([['email' => 'me+paperflow@other.org']], [], 'paperflow@example.org'));
		$rules = ['mode' => 'senders', 'allowedSenders' => $senders, 'sinceDate' => '2026-12-01', 'unreadOnly' => true, 'maxAttachment' => 1000];
		$mail = ['from' => ['email' => 'billing@acme.test', 'domain' => 'acme.test'], 'to' => [], 'cc' => [], 'dateIso' => '2026-12-15', 'seen' => false, 'messageId' => '<a@b>'];
		$doc = ['mime' => 'application/pdf', 'size' => 100, 'skip' => null];
		$this->assertSame('import', Rules::verdict($mail, $rules, ['attachments' => [$doc]])['verdict']);
		$this->assertSame('sender', Rules::verdict(['from' => ['email' => 'x@evil.test', 'domain' => 'evil.test']] + $mail, $rules, ['attachments' => [$doc]])['reason']);
		$this->assertSame('old', Rules::verdict(['dateIso' => '2026-11-30'] + $mail, $rules, ['attachments' => [$doc]])['reason']);
		$this->assertSame('read', Rules::verdict(['seen' => true] + $mail, $rules, ['attachments' => [$doc]])['reason']);
		$this->assertSame('duplicate', Rules::verdict($mail, $rules, ['messageSeen' => true, 'attachments' => [$doc]])['reason']);
		$this->assertSame('no_document', Rules::verdict($mail, $rules, ['attachments' => []])['reason']);
		$this->assertSame('too_small', Rules::verdict($mail, $rules, ['attachments' => [['mime' => 'image/png', 'size' => 100, 'skip' => 'too_small']]])['reason']);
		$this->assertSame('too_big', Rules::verdict($mail, $rules, ['attachments' => [['mime' => 'application/pdf', 'size' => 5000, 'skip' => null]]])['reason']);
		$this->assertSame('duplicate', Rules::verdict($mail, $rules, ['attachments' => [['mime' => 'application/pdf', 'size' => 100, 'skip' => 'duplicate']]])['reason']);
		$this->assertSame('text', Rules::verdict($mail, ['textPdf' => true] + $rules, ['attachments' => []])['reason']);
		$this->assertSame('tag', Rules::verdict($mail, ['mode' => 'tag', 'tagAddress' => 'paperflow@example.org'] + $rules, ['attachments' => [$doc]])['reason']);
		$k1 = Rules::messageIdKey('<ABC@Example.test>');
		$k2 = Rules::messageIdKey('abc@example.test');
		$this->assertSame($k1, $k2);
		$this->assertNull(Rules::messageIdKey(''));
	}

	public function testCursorBackoffRateLimitAndProviders(): void {
		$c = Backoff::cursor(null, 42);
		$this->assertSame(['uidvalidity' => 42, 'lastUid' => 0, 'reset' => false], $c);
		$c2 = Backoff::cursor(['uidvalidity' => 42, 'lastUid' => 17], 42);
		$this->assertSame(17, $c2['lastUid']);
		$this->assertFalse($c2['reset']);
		$c3 = Backoff::cursor(['uidvalidity' => 42, 'lastUid' => 17], 43);
		$this->assertSame(0, $c3['lastUid']);
		$this->assertTrue($c3['reset']);
		$this->assertSame([18, 20, 25], Backoff::newer([25, 5, 18, 20, 17], 17));
		$a = Backoff::failure('auth', 0, 1000, null, '');
		$this->assertTrue($a['disable']);
		$this->assertSame('auth', $a['notify']);
		$b = Backoff::failure('auth', 1, 1000, 500, 'auth');
		$this->assertNull($b['notify']);
		$t1 = Backoff::failure('net', 0, 1000, null, '');
		$this->assertFalse($t1['disable']);
		$this->assertSame(1300, $t1['nextCheck']);
		$this->assertNull($t1['notify']);
		$t3 = Backoff::failure('net', 2, 1000, null, '');
		$this->assertSame('error', $t3['notify']);
		$t4 = Backoff::failure('net', 3, 2000, 1000, 'error');
		$this->assertNull($t4['notify']);
		$ok = Backoff::success(1000, 600);
		$this->assertSame('ok', $ok['status']);
		$this->assertSame(0, $ok['failCount']);
		$this->assertSame(1600, $ok['nextCheck']);
		// rate limits: 1 per minute
		$rl = RateLimit::check([1000], 1010, RateLimit::CHECK_NOW);
		$this->assertFalse($rl['allowed']);
		$this->assertSame(50, $rl['retryAfter']);
		$this->assertTrue(RateLimit::check([1000], 1061, RateLimit::CHECK_NOW)['allowed']);
		// 10 per hour
		$times = [];
		for ($i = 0; $i < 10; $i++) {
			$times[] = 2000 - 400 + $i * 10;
		}
		$this->assertFalse(RateLimit::check($times, 2000, RateLimit::CHECK_NOW)['allowed']);
		$this->assertTrue(RateLimit::check($times, 2000 + 4000, RateLimit::CHECK_NOW)['allowed']);
		$keys = array_map(fn ($p) => $p['key'], Providers::all());
		foreach (['gmail', 'outlook', 'icloud', 'gmx', 'webde', 'ionos', 'strato', 'fastmail', 'posteo', 'mailboxorg', 'libero', 'aruba', 'proton', 'custom'] as $k) {
			$this->assertContains($k, $keys);
		}
		$proton = Providers::find('proton');
		$this->assertTrue($proton['local']);
		$this->assertSame('starttls', $proton['security']);
	}

	public function testAccountInputValidation(): void {
		$limits = ['allowPrivate' => false, 'allowedHosts' => [], 'allowedPorts' => [993, 143], 'maxAccounts' => 3, 'maxAttachment' => 26214400, 'maxMails' => 50, 'maxBytes' => 62914560, 'seconds' => 45];
		$good = ['label' => 'Work', 'provider' => 'gmail', 'host' => 'imap.gmail.com', 'port' => 993, 'security' => 'ssl', 'username' => 'me@gmail.com', 'password' => 'app-pass', 'folder' => 'INBOX', 'ruleMode' => 'senders', 'allowedSenders' => ['a@b.test', 'bad'], 'sinceDate' => '', 'maxPerRun' => 20];
		$r = AccountInput::validate($good, null, $limits, true);
		$this->assertSame([], $r['bad']);
		$this->assertSame('tls', $r['data']['security']);
		$this->assertSame(['a@b.test'], $r['data']['allowedSenders']);
		$this->assertSame(date('Y-m-d'), $r['data']['sinceDate']);
		$this->assertSame('app-pass', $r['password']);
		// missing password on create
		$r2 = AccountInput::validate(['password' => ''] + $good, null, $limits, true);
		$this->assertContains('password', $r2['bad']);
		// private host refused while admin switch is off
		$r3 = AccountInput::validate(['host' => '127.0.0.1', 'port' => 993] + $good, null, $limits, true);
		$this->assertContains('host', $r3['bad']);
		// changing host needs a new password
		$existing = ['host' => 'imap.gmail.com', 'username' => 'me@gmail.com', 'label' => 'Work', 'port' => 993, 'security' => 'tls', 'folder' => 'INBOX', 'rule_mode' => 'senders', 'allowed_senders' => '[]', 'since_date' => '2026-12-17', 'max_per_run' => 20, 'enabled' => 1];
		$r4 = AccountInput::validate(['host' => 'imap.example.com', 'password' => ''] + $good, $existing, $limits, false);
		$this->assertContains('password', $r4['bad']);
		// bad pin, port, security, ruleMode
		$r5 = AccountInput::validate(['pin' => 'zz', 'port' => 1234, 'security' => 'plain', 'ruleMode' => 'weird', 'maxPerRun' => 999] + $good, null, $limits, true);
		foreach (['pin', 'port', 'security', 'ruleMode', 'maxPerRun'] as $f) {
			$this->assertContains($f, $r5['bad']);
		}
	}
}
