<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Mail;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\File;
use OCP\Notification\IManager;
use Psr\Log\LoggerInterface;

/**
 * Mail-in orchestration: account CRUD, connection test, preview, import runs, backoff and notifications.
 * Credentials are decrypted only in memory for a connection and never leave this class; nothing sensitive is logged.
 */
class MailService {
	public function __construct(
		private MailStore $mail,
		private Settings $settings,
		private Processor $processor,
		private Store $store,
		private ITimeFactory $time,
		private IManager $notifications,
		private LoggerInterface $logger,
	) {
	}

	private function now(): int {
		return $this->time->getTime();
	}

	private function limits(): array {
		return $this->settings->mailLimits();
	}

	private function enabled(): bool {
		return $this->settings->mailIn();
	}

	/** @return list<array<string,mixed>> */
	public function accounts(string $uid): array {
		return $this->mail->accounts($uid);
	}

	public function status(string $uid): array {
		$accounts = $this->mail->accounts($uid);
		$lastCheck = null;
		$nextCheck = null;
		$enabled = 0;
		foreach ($accounts as $a) {
			if ($a['lastCheck'] !== null && ($lastCheck === null || $a['lastCheck'] > $lastCheck)) {
				$lastCheck = $a['lastCheck'];
			}
			if ($a['enabled']) {
				$enabled++;
				if ($a['nextCheck'] !== null && ($nextCheck === null || $a['nextCheck'] < $nextCheck)) {
					$nextCheck = $a['nextCheck'];
				}
			}
		}
		$lastRun = $this->mail->recentRuns($uid, 1)[0] ?? null;
		return [
			'enabled' => $this->enabled(), 'accounts' => $accounts, 'activeAccounts' => $enabled,
			'lastCheck' => $lastCheck, 'nextCheck' => $nextCheck, 'recentRuns' => $this->mail->recentRuns($uid, 8),
			'lastSummary' => $lastRun['summary'] ?? null, 'limits' => ['maxAccounts' => $this->limits()['maxAccounts']],
			'providers' => Providers::all(),
		];
	}

	public function saveAccount(string $uid, ?int $id, array $in): array {
		if (!$this->enabled()) {
			throw new \InvalidArgumentException('disabled');
		}
		$limits = $this->limits();
		$existing = null;
		if ($id !== null) {
			$existing = $this->mail->account($uid, $id);
			if ($existing === null) {
				throw new \InvalidArgumentException('id');
			}
		} else {
			if (count($this->mail->accounts($uid)) >= $limits['maxAccounts']) {
				throw new \InvalidArgumentException('limit');
			}
		}
		$res = AccountInput::validate($in, $existing, $limits, $id === null);
		if ($res['bad'] !== []) {
			throw new \InvalidArgumentException(implode(',', $res['bad']));
		}
		$now = $this->now();
		$data = $res['data'];
		if ($id === null) {
			$id = $this->mail->createAccount($uid, $data, (string)$res['password'], $now);
			$this->mail->setStatus($uid, $id, ['status' => 'new', 'status_detail' => null, 'fail_count' => 0, 'next_check' => null, 'last_check' => null, 'last_summary' => null, 'notify_at' => null, 'notify_kind' => null, 'enabled' => $data['enabled'] ? 1 : 0, 'updated' => $now]);
		} else {
			$this->mail->updateAccount($uid, $id, $data, $res['password'], $now);
			$this->rescanIfRulesChanged($uid, $id, $existing ?? [], $now);
			$changed = $res['password'] !== null || ($existing['host'] ?? '') !== ($data['host'] ?? '') || ($existing['username'] ?? '') !== ($data['username'] ?? '');
			if ($changed || ($data['enabled'] && !(int)($existing['enabled'] ?? 0))) {
				$this->mail->setStatus($uid, $id, ['status' => 'new', 'status_detail' => null, 'fail_count' => 0, 'next_check' => null, 'notify_at' => null, 'notify_kind' => null, 'enabled' => $data['enabled'] ? 1 : 0, 'updated' => $now]);
			}
		}
		return MailStore::publicAccount($this->mail->account($uid, $id) ?? []);
	}

	public function deleteAccount(string $uid, int $id): void {
		if ($this->mail->account($uid, $id) === null) {
			throw new \InvalidArgumentException('id');
		}
		$this->mail->deleteAccount($uid, $id);
	}

	/** the import rules decide which mails are eligible: when they change, mails rejected earlier must be looked at again (issue #28).
	 * The saved IMAP cursor goes back to 0; the message-ID and attachment-hash records still stop anything already imported from being imported twice. */
	private function rescanIfRulesChanged(string $uid, int $id, array $before, int $now): void {
		$after = $this->mail->account($uid, $id);
		if ($after === null) {
			return;
		}
		foreach (['folder', 'rule_mode', 'allowed_senders', 'tag_address', 'since_date', 'unread_only', 'text_pdf', 'subject_filter', 'skip_images'] as $col) {
			if ((string)($before[$col] ?? '') !== (string)($after[$col] ?? '')) {
				$cur = $this->mail->cursor($uid, $id);
				if ($cur !== null && $cur['lastUid'] > 0) {
					$this->mail->saveCursor($uid, $id, $cur['uidvalidity'], 0, $now);
				}
				return;
			}
		}
	}

	public function allowSender(string $uid, int $id, string $sender): array {
		$row = $this->mail->account($uid, $id);
		if ($row === null) {
			throw new \InvalidArgumentException('id');
		}
		$add = Rules::cleanSenders([$sender]);
		if ($add === []) {
			throw new \InvalidArgumentException('sender');
		}
		$cur = json_decode((string)($row['allowed_senders'] ?? '[]'), true);
		$list = Rules::cleanSenders(array_merge(is_array($cur) ? $cur : [], $add));
		$now = $this->now();
		$this->mail->updateAccount($uid, $id, ['allowedSenders' => $list], null, $now);
		$this->rescanIfRulesChanged($uid, $id, $row, $now);
		return MailStore::publicAccount($this->mail->account($uid, $id) ?? []);
	}

	/** @return array{host:string,port:int,security:string,username:string,password:string,pin:string,row:?array<string,mixed>,accountId:?int} */
	private function configFromInput(string $uid, array $in): array {
		$id = isset($in['accountId']) ? (int)$in['accountId'] : (isset($in['id']) ? (int)$in['id'] : 0);
		$row = $id > 0 ? $this->mail->account($uid, $id) : null;
		if ($id > 0 && $row === null) {
			throw new MailException('blocked', 'account not found');
		}
		$hostRaw = trim((string)($in['host'] ?? ($row['host'] ?? '')));
		$port = (int)($in['port'] ?? ($row['port'] ?? 993));
		$security = strtolower(trim((string)($in['security'] ?? ($row['security'] ?? 'tls'))));
		if (in_array($security, ['ssl', 'imaps'], true)) {
			$security = 'tls';
		}
		$username = trim((string)($in['username'] ?? ($row['username'] ?? '')));
		$password = array_key_exists('password', $in) ? (string)$in['password'] : '';
		if ($password === '' && $row !== null && $hostRaw === (string)$row['host'] && $username === (string)$row['username']) {
			$password = $this->mail->decryptPassword($row);
		}
		if ($password === '') {
			throw new MailException('auth', 'password required');
		}
		$pin = strtolower(str_replace([':', ' ', '-'], '', trim((string)($in['pin'] ?? ($row['pin'] ?? '')))));
		if ($pin !== '' && preg_match('/^[0-9a-f]{64}$/', $pin) !== 1) {
			throw new MailException('cert', 'invalid fingerprint');
		}
		$limits = $this->limits();
		$host = HostGuard::validate($hostRaw, $port, $security, $limits['allowPrivate'], $limits['allowedHosts'], $limits['allowedPorts']);
		return ['host' => $host, 'port' => $port, 'security' => $security, 'username' => $username, 'password' => $password, 'pin' => $pin, 'row' => $row, 'accountId' => $id > 0 ? $id : null];
	}

	/** @return array<string,mixed> */
	private function clientOptions(array $extra = []): array {
		$l = $this->limits();
		return $extra + [
			'allowPrivate' => $l['allowPrivate'], 'allowedHosts' => $l['allowedHosts'], 'allowedPorts' => $l['allowedPorts'],
			'maxBytes' => $l['maxBytes'], 'maxLiteral' => max($l['maxBytes'], $l['maxAttachment'] + 2 * 1024 * 1024),
			'connectTimeout' => 8.0, 'readTimeout' => 12.0, 'seconds' => (float)$l['seconds'],
		];
	}

	private function rateCheck(string $uid, string $kind, ?int $accountId, array $limits): array {
		$now = $this->now();
		$times = $this->mail->runTimes($uid, $kind, $accountId, $now - 3600);
		return RateLimit::check($times, $now, $limits);
	}

	/** live connection test with step-by-step checklist */
	public function testConnection(string $uid, array $in): array {
		if (!$this->enabled()) {
			return ['ok' => false, 'error' => 'disabled', 'steps' => []];
		}
		$rl = $this->rateCheck($uid, 'test', null, RateLimit::TEST);
		if (!$rl['allowed']) {
			return ['ok' => false, 'rateLimited' => true, 'retryAfter' => $rl['retryAfter'], 'error' => 'rate_limited'];
		}
		$now = $this->now();
		$steps = [
			['key' => 'server', 'ok' => false, 'resolvedIp' => null],
			['key' => 'tls', 'ok' => false, 'version' => '', 'cipher' => '', 'issuer' => '', 'validFrom' => null, 'validTo' => null, 'fingerprint' => '', 'pinned' => false],
			['key' => 'login', 'ok' => false],
			['key' => 'folder', 'ok' => false, 'name' => trim((string)($in['folder'] ?? ($in['row']['folder'] ?? 'INBOX'))) ?: 'INBOX', 'exists' => false, 'count' => 0],
		];
		$err = null;
		$msg = null;
		$client = null;
		try {
			$cfg = $this->configFromInput($uid, $in);
			$steps[3]['name'] = trim((string)($in['folder'] ?? ($cfg['row']['folder'] ?? 'INBOX'))) ?: 'INBOX';
			$client = new ImapClient(['host' => $cfg['host'], 'port' => $cfg['port'], 'security' => $cfg['security'], 'username' => $cfg['username'], 'password' => $cfg['password'], 'pin' => $cfg['pin']], $this->clientOptions(['seconds' => 20.0]));
			$client->connect();
			$info = $client->info();
			$steps[0] = ['key' => 'server', 'ok' => true, 'resolvedIp' => $info['resolvedIp'] ?? null];
			$tls = $info['tls'] ?? [];
			$steps[1] = ['key' => 'tls', 'ok' => true, 'version' => (string)($tls['version'] ?? ''), 'cipher' => (string)($tls['cipher'] ?? ''), 'issuer' => (string)($tls['issuer'] ?? ''),
				'validFrom' => $tls['validFrom'] ?? null, 'validTo' => $tls['validTo'] ?? null, 'fingerprint' => (string)($tls['fingerprint'] ?? ''), 'pinned' => (bool)($tls['pinned'] ?? false)];
			$steps[2] = ['key' => 'login', 'ok' => true];
			$folder = $steps[3]['name'];
			try {
				$box = $client->select($folder, true);
				$steps[3] = ['key' => 'folder', 'ok' => true, 'name' => $folder, 'exists' => true, 'count' => (int)$box['exists']];
			} catch (MailException) {
				$steps[3] = ['key' => 'folder', 'ok' => false, 'name' => $folder, 'exists' => false, 'count' => 0];
				$err = 'folder';
				$msg = 'folder not found';
			}
			$client->logout();
		} catch (MailException $e) {
			$err = $e->kind;
			$msg = $e->getMessage();
			if ($client !== null) {
				try {
					$info = $client->info();
					if (!empty($info['resolvedIp'])) {
						$steps[0] = ['key' => 'server', 'ok' => true, 'resolvedIp' => $info['resolvedIp']];
					}
					$tls = $info['tls'] ?? [];
					if ($tls !== []) {
						$steps[1] = ['key' => 'tls', 'ok' => !in_array($e->kind, ['tls', 'cert', 'starttls'], true), 'version' => (string)($tls['version'] ?? ''), 'cipher' => (string)($tls['cipher'] ?? ''),
							'issuer' => (string)($tls['issuer'] ?? ''), 'validFrom' => $tls['validFrom'] ?? null, 'validTo' => $tls['validTo'] ?? null, 'fingerprint' => (string)($tls['fingerprint'] ?? ''), 'pinned' => (bool)($tls['pinned'] ?? false)];
					}
				} catch (\Throwable) {
				}
			}
			if (!in_array($err, ['host', 'net', 'blocked'], true)) {
				$steps[0]['ok'] = true;
			}
			if (!in_array($err, ['tls', 'cert', 'starttls'], true) && $steps[0]['ok']) {
				$steps[1]['ok'] = true;
			}
			if (!in_array($err, ['auth'], true) && $steps[1]['ok']) {
				$steps[2]['ok'] = true;
			}
		} catch (\InvalidArgumentException $e) {
			$err = 'invalid';
			$msg = 'invalid input';
		}
		$ok = $err === null;
		$runAccountId = isset($in['accountId']) && is_numeric($in['accountId']) ? (int)$in['accountId'] : (isset($in['id']) && is_numeric($in['id']) ? (int)$in['id'] : null);
		$this->mail->addRun($uid, $runAccountId, 'test', $ok, 0, 0, 0, $ok ? 'ok' : (string)$err, $now);
		return ['ok' => $ok, 'steps' => $steps, 'error' => $err, 'message' => $msg];
	}

	/** preview of the last N mails with per-mail verdicts */
	public function preview(string $uid, array $in): array {
		if (!$this->enabled()) {
			return ['ok' => false, 'error' => 'disabled', 'mails' => []];
		}
		$rl = $this->rateCheck($uid, 'preview', null, RateLimit::PREVIEW);
		if (!$rl['allowed']) {
			return ['ok' => false, 'rateLimited' => true, 'retryAfter' => $rl['retryAfter'], 'error' => 'rate_limited', 'mails' => []];
		}
		$now = $this->now();
		$client = null;
		$mails = [];
		$err = null;
		$msg = null;
		$cfg = null;
		$row = null;
		$limit = max(1, min(12, (int)($in['count'] ?? 10)));
		try {
			$cfg = $this->configFromInput($uid, $in);
			$row = $cfg['row'];
			$folder = trim((string)($in['folder'] ?? ($row['folder'] ?? 'INBOX'))) ?: 'INBOX';
			$client = new ImapClient(['host' => $cfg['host'], 'port' => $cfg['port'], 'security' => $cfg['security'], 'username' => $cfg['username'], 'password' => $cfg['password'], 'pin' => $cfg['pin']], $this->clientOptions(['seconds' => 25.0]));
			$client->connect();
			$client->select($folder, true);
			$uids = $client->uidSearch('ALL');
			sort($uids);
			$uids = array_slice($uids, -$limit);
			$rules = $this->rulesFromInput($in, $row);
			$limits = $this->limits();
			$lang = $this->settings->lang($uid);
			foreach ($uids as $uidMail) {
				$meta = $client->fetchMeta($uidMail);
				$raw = $client->fetchMessage($uidMail);
				if ($raw === null) {
					continue;
				}
				try {
					$parsed = MimeParser::parse($raw, ['maxBytes' => max($limits['maxBytes'], 2 * 1024 * 1024), 'maxParts' => 300, 'maxDepth' => 15]);
				} catch (MailException $e) {
					$mails[] = ['uid' => $uidMail, 'from' => '', 'email' => '', 'domain' => '', 'subject' => '', 'date' => null, 'verdict' => 'skip', 'reason' => 'error', 'docs' => 0, 'skipped' => 0, 'attachments' => [], 'allowSender' => null];
					continue;
				}
				$from = $parsed['from'];
				$mail = ['subject' => (string)($parsed['subject'] ?? ''), 'from' => $from, 'to' => $parsed['to'], 'cc' => $parsed['cc'], 'dateIso' => $parsed['dateIso'], 'messageId' => $parsed['messageId'] ?? ($meta['messageId'] ?? null), 'seen' => $meta !== null && in_array('\\Seen', (array)($meta['flags'] ?? []), true)];
				$msgHash = Rules::messageIdKey($mail['messageId']);
				$atts = $parsed['attachments'];
				$hashes = [];
				foreach ($atts as $a) {
					if (!empty($a['sha256'])) {
						$hashes[] = $a['sha256'];
					}
				}
				$known = $this->mail->knownHashes($uid, $hashes);
				$outAtts = [];
				$adj = [];
				$localSeen = [];
				foreach ($atts as $a) {
					$reason = Rules::attachmentReason($a, $limits['maxAttachment'], $known);
					if ($reason === null && isset($a['sha256']) && isset($localSeen[$a['sha256']])) {
						$reason = 'duplicate';
					}
					if (isset($a['sha256'])) {
						$localSeen[$a['sha256']] = true;
					}
					$outAtts[] = ['name' => (string)($a['filename'] ?? ''), 'size' => (int)($a['size'] ?? 0), 'mime' => (string)($a['mime'] ?? ''), 'reason' => $reason];
					$b = $a;
					if ($reason !== null) {
						$b['skip'] = $reason;
					}
					$adj[] = $b;
				}
				$verdict = Rules::verdict($mail, $rules, ['messageSeen' => $msgHash !== null && $this->mail->messageSeen($uid, $msgHash), 'attachments' => $adj]);
				$mails[] = [
					'uid' => $uidMail, 'from' => (string)($from['name'] ?? ''), 'email' => (string)($from['email'] ?? ''), 'domain' => (string)($from['domain'] ?? ''),
					'subject' => mb_substr((string)($parsed['subject'] ?? ''), 0, 120), 'date' => $parsed['dateIso'],
					'verdict' => $verdict['verdict'], 'reason' => $verdict['reason'], 'docs' => $verdict['docs'], 'skipped' => $verdict['skipped'],
					'attachments' => $outAtts, 'allowSender' => (string)($from['email'] ?? '') ?: (string)($from['domain'] ?? ''),
				];
			}
			$client->logout();
		} catch (MailException $e) {
			$err = $e->kind;
			$msg = $e->getMessage();
		} catch (\InvalidArgumentException $e) {
			$err = 'invalid';
			$msg = 'invalid input';
		}
		$this->mail->addRun($uid, $cfg['accountId'] ?? null, 'preview', $err === null, 0, 0, 0, $err === null ? 'ok' : (string)$err, $now);
		return ['ok' => $err === null, 'error' => $err, 'message' => $msg, 'mails' => $mails, 'folder' => $cfg['row']['folder'] ?? ($in['folder'] ?? 'INBOX')];
	}

	/** @return array{mode:string,allowedSenders:list<string>,tagAddress:string,sinceDate:?string,unreadOnly:bool,textPdf:bool,subjectFilter:string,skipImages:bool,maxAttachment:int} */
	private function rulesFromInput(array $in, ?array $row): array {
		$mode = (string)($in['ruleMode'] ?? ($row['rule_mode'] ?? Rules::MODE_SENDERS));
		if (!in_array($mode, Rules::MODES, true)) {
			$mode = Rules::MODE_SENDERS;
		}
		$senders = $in['allowedSenders'] ?? ($row['allowed_senders'] ?? '[]');
		if (is_string($senders)) {
			$decoded = json_decode($senders, true);
			$senders = is_array($decoded) ? $decoded : $senders;
		}
		$since = $in['sinceDate'] ?? ($row['since_date'] ?? null);
		if ($since === '') {
			$since = null;
		}
		return [
			'mode' => $mode, 'allowedSenders' => Rules::cleanSenders($senders),
			'tagAddress' => (string)($in['tagAddress'] ?? ($row['tag_address'] ?? '')),
			'sinceDate' => $since === null ? null : (string)$since,
			'unreadOnly' => array_key_exists('unreadOnly', $in) ? (bool)$in['unreadOnly'] : (bool)($row['unread_only'] ?? false),
			'textPdf' => array_key_exists('textPdf', $in) ? (bool)$in['textPdf'] : (bool)($row['text_pdf'] ?? false),
			'subjectFilter' => (string)($in['subjectFilter'] ?? ($row['subject_filter'] ?? '')),
			'skipImages' => array_key_exists('skipImages', $in) ? (bool)$in['skipImages'] : (bool)($row['skip_images'] ?? false),
			'maxAttachment' => $this->limits()['maxAttachment'],
		];
	}

	/** manual "Check now": rate limited 1/min, 10/h */
	public function checkNow(string $uid, ?int $accountId = null): array {
		if (!$this->enabled()) {
			return ['ok' => false, 'error' => 'disabled'];
		}
		$rl = $this->rateCheck($uid, 'check', null, RateLimit::CHECK_NOW);
		if (!$rl['allowed']) {
			return ['ok' => false, 'rateLimited' => true, 'retryAfter' => $rl['retryAfter'], 'error' => 'rate_limited'];
		}
		$now = $this->now();
		$this->mail->addRun($uid, $accountId, 'check', true, 0, 0, 0, 'manual', $now);
		$accounts = $this->mail->accounts($uid);
		$results = [];
		$ok = true;
		foreach ($accounts as $a) {
			if ($accountId !== null && $a['id'] !== $accountId) {
				continue;
			}
			if (!$a['enabled']) {
				$results[] = ['id' => $a['id'], 'label' => $a['label'], 'ok' => false, 'error' => 'disabled'];
				continue;
			}
			$r = $this->runAccount($uid, (int)$a['id'], 'check');
			$results[] = $r;
			$ok = $ok && ($r['ok'] ?? false);
		}
		return ['ok' => $ok, 'results' => $results, 'status' => $this->status($uid)];
	}

	/** background job: each active user, accounts whose next_check is due */
	public function runJob(): void {
		if (!$this->enabled()) {
			return;
		}
		foreach ($this->settings->activeUsers() as $uid) {
			try {
				$this->runUser($uid, 'job');
			} catch (\Throwable $e) {
				$this->logger->error('Paperflow mail job failed: ' . get_class($e), ['app' => 'paperflow']);
			}
		}
	}

	public function runUser(string $uid, string $kind = 'job'): array {
		if (!$this->enabled()) {
			return [];
		}
		$now = $this->now();
		$out = [];
		foreach ($this->mail->accounts($uid) as $a) {
			if (!$a['enabled']) {
				continue;
			}
			if ($kind === 'job' && $a['nextCheck'] !== null && $a['nextCheck'] > $now) {
				continue;
			}
			$out[] = $this->runAccount($uid, (int)$a['id'], $kind);
		}
		return $out;
	}

	/** imports new mails of one account */
	public function runAccount(string $uid, int $accountId, string $kind = 'job'): array {
		$row = $this->mail->account($uid, $accountId);
		if ($row === null) {
			return ['id' => $accountId, 'ok' => false, 'error' => 'not_found'];
		}
		$label = (string)$row['label'];
		if (!$this->enabled()) {
			return ['id' => $accountId, 'label' => $label, 'ok' => false, 'error' => 'disabled'];
		}
		$limits = $this->limits();
		$lang = $this->settings->lang($uid);
		$now = $this->now();
		$client = null;
		$cursor = ['uidvalidity' => 0, 'lastUid' => 0, 'reset' => false];
		$lastUid = 0;
		$uidvalidity = 0;
		$summary = '';
		$counts = ['mails' => 0, 'docs' => 0, 'skipped' => 0, 'reasons' => []];
		try {
			$cfg = [
				'host' => (string)$row['host'], 'port' => (int)$row['port'], 'security' => (string)$row['security'], 'username' => (string)$row['username'],
				'password' => $this->mail->decryptPassword($row), 'pin' => (string)($row['pin'] ?? ''),
			];
			$client = new ImapClient($cfg, $this->clientOptions());
			$client->connect();
			$folder = (string)$row['folder'] ?: 'INBOX';
			$box = $client->select($folder, false);
			$uidvalidity = (int)$box['uidvalidity'];
			$cursor = Backoff::cursor($this->mail->cursor($uid, $accountId), $uidvalidity);
			$lastUid = $cursor['lastUid'];
			$uids = Backoff::newer($client->uidSearch('ALL'), $lastUid);
			$maxMails = min((int)$row['max_per_run'], $limits['maxMails']);
			$rules = $this->rulesFromInput([], $row);
			$inbox = $this->settings->inbox($uid);
			$moveFolder = trim((string)($row['move_folder'] ?? ''));
			$movedExists = false;
			$processed = 0;
			foreach ($uids as $uidMail) {
				if ($processed >= $maxMails) {
					break;
				}
				$processed++;
				$meta = $client->fetchMeta($uidMail);
				if ($meta === null) {
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				$fromMeta = is_array($meta['from'] ?? null) && isset($meta['from'][0]) && is_array($meta['from'][0]) ? $meta['from'][0] : ['name' => '', 'email' => ''];
				$fromEmail = strtolower(trim((string)($fromMeta['email'] ?? '')));
				$fromDomain = str_contains($fromEmail, '@') ? substr($fromEmail, strrpos($fromEmail, '@') + 1) : '';
				$metaDate = $this->parseDate((string)($meta['date'] ?? ''));
				$seen = in_array('\\Seen', (array)($meta['flags'] ?? []), true);
				$mailMeta = [
					'from' => ['email' => $fromEmail, 'domain' => $fromDomain, 'name' => (string)($fromMeta['name'] ?? '')],
					'to' => $meta['to'] ?? [], 'cc' => $meta['cc'] ?? [], 'dateIso' => $metaDate,
					'messageId' => $meta['messageId'] ?? null, 'seen' => $seen,
				];
				$pre = Rules::verdict($mailMeta, $rules, ['attachments' => [['mime' => 'application/pdf', 'size' => 0]]]);
				if ($pre['verdict'] !== 'import') {
					$reason = (string)($pre['reason'] ?? 'skip');
					if (in_array($reason, ['sender', 'tag', 'old', 'read'], true)) {
						$counts['reasons'][$reason] = ($counts['reasons'][$reason] ?? 0) + 1;
						$counts['skipped']++;
						$lastUid = max($lastUid, $uidMail);
						continue;
					}
				}
				$msgHash = Rules::messageIdKey($meta['messageId'] ?? null);
				if ($msgHash !== null && $this->mail->messageSeen($uid, $msgHash)) {
					$counts['reasons']['duplicate'] = ($counts['reasons']['duplicate'] ?? 0) + 1;
					$counts['skipped']++;
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				$raw = $client->fetchMessage($uidMail);
				if ($raw === null) {
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				try {
					$parsed = MimeParser::parse($raw, ['maxBytes' => max($limits['maxBytes'], 2 * 1024 * 1024), 'maxParts' => 400, 'maxDepth' => 18]);
				} catch (MailException) {
					$counts['reasons']['error'] = ($counts['reasons']['error'] ?? 0) + 1;
					$counts['skipped']++;
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				$from = $parsed['from'];
				$mailDate = $parsed['dateIso'] ?? $metaDate;
				$mail = [
					'subject' => (string)($parsed['subject'] ?? ''), 'from' => $from, 'to' => $parsed['to'], 'cc' => $parsed['cc'], 'dateIso' => $mailDate,
					'messageId' => $parsed['messageId'] ?? ($meta['messageId'] ?? null), 'seen' => $seen,
				];
				if ($msgHash === null) {
					$msgHash = Rules::messageIdKey($mail['messageId']);
				}
				if ($msgHash !== null && $this->mail->messageSeen($uid, $msgHash)) {
					$counts['reasons']['duplicate'] = ($counts['reasons']['duplicate'] ?? 0) + 1;
					$counts['skipped']++;
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				$atts = $parsed['attachments'];
				$hashes = [];
				foreach ($atts as $a) {
					if (!empty($a['sha256'])) {
						$hashes[] = (string)$a['sha256'];
					}
				}
				$known = $this->mail->knownHashes($uid, $hashes);
				$adj = [];
				$localSeen = [];
				foreach ($atts as $a) {
					$reason = Rules::attachmentReason($a, $limits['maxAttachment'], $known);
					if ($reason === null && isset($a['sha256']) && isset($localSeen[$a['sha256']])) {
						$reason = 'duplicate';
					}
					if (isset($a['sha256'])) {
						$localSeen[$a['sha256']] = true;
					}
					$b = $a;
					if ($reason !== null) {
						$b['skip'] = $reason;
					}
					$adj[] = $b;
				}
				$verdict = Rules::verdict($mail, $rules, ['messageSeen' => false, 'attachments' => $adj]);
				$imported = 0;
				$mailSkipped = 0;
				$toImport = [];
				if ($verdict['verdict'] === 'import' && $verdict['reason'] === 'text') {
					try {
						$pdf = MimeParser::textPdf(['subject' => $parsed['subject'], 'from' => $from, 'date' => $mailDate, 'text' => $parsed['text']], $lang);
						$toImport[] = ['filename' => 'mail-text.pdf', 'mime' => 'application/pdf', 'data' => $pdf, 'sha256' => hash('sha256', $pdf)];
					} catch (\Throwable) {
						$verdict = ['verdict' => 'skip', 'reason' => 'error', 'docs' => 0, 'skipped' => 1];
					}
				} elseif ($verdict['verdict'] === 'import') {
					foreach ($adj as $a) {
						if (($a['skip'] ?? null) === null && !($rules['skipImages'] && Rules::isImage($a)) && in_array((string)($a['mime'] ?? ''), MimeParser::DOC_MIMES, true) && (int)($a['size'] ?? 0) <= $limits['maxAttachment'] && !isset($known[$a['sha256'] ?? ''])) {
							$toImport[] = $a;
						} else {
							$r = (string)($a['skip'] ?? ($rules['skipImages'] && Rules::isImage($a) ? 'image' : 'unsupported'));
							$counts['reasons'][$r] = ($counts['reasons'][$r] ?? 0) + 1;
							$counts['skipped']++;
						}
					}
					// guard against duplicates inside the same mail
					$seenLocal = [];
					$uniq = [];
					foreach ($toImport as $a) {
						if (isset($seenLocal[$a['sha256']])) {
							$counts['reasons']['duplicate'] = ($counts['reasons']['duplicate'] ?? 0) + 1;
							$counts['skipped']++;
							continue;
						}
						$seenLocal[$a['sha256']] = true;
						$uniq[] = $a;
					}
					$toImport = $uniq;
				} else {
					$reason = (string)($verdict['reason'] ?? 'skip');
					$counts['reasons'][$reason] = ($counts['reasons'][$reason] ?? 0) + 1;
					$counts['skipped']++;
					$lastUid = max($lastUid, $uidMail);
					continue;
				}
				foreach ($toImport as $a) {
					$data = (string)($a['data'] ?? '');
					if ($data === '') {
						continue;
					}
					$name = $this->safeDocName((string)($a['filename'] ?? 'document'), (string)($a['mime'] ?? 'application/pdf'));
					try {
						$written = $this->processor->writeFile($uid, $inbox, $name, $data);
						$node = $this->processor->nodeById($uid, (int)$written['fileId']);
						if (!$node instanceof File) {
							continue;
						}
						$doc = $this->processor->processFile($uid, $node, null);
						if ($doc !== null) {
							$docId = (int)$doc['id'];
							$sender = trim((string)($from['name'] ?? '')) !== '' ? trim((string)$from['name']) : (string)($from['email'] ?? '');
							$prov = ['mailSender' => mb_substr($sender, 0, 190), 'mailDomain' => mb_substr((string)($from['domain'] ?? ''), 0, 190), 'mailDate' => $mailDate, 'mailSubject' => mb_substr((string)($parsed['subject'] ?? ''), 0, 120), 'mailAccount' => $accountId];
							if (empty($doc['date']) && $mailDate !== null) {
								$prov['date'] = $mailDate;
							}
							$this->store->updateDoc($uid, $docId, $prov);
						}
						$imported++;
						$counts['docs']++;
						if (!empty($a['sha256'])) {
							$this->mail->addHash($uid, $accountId, (string)$a['sha256'], $doc['id'] ?? null, $now);
							$known[(string)$a['sha256']] = true;
						}
					} catch (\Throwable $e) {
						$this->logger->info('Paperflow mail import failed: ' . get_class($e), ['app' => 'paperflow']);
						$mailSkipped++;
						$counts['skipped']++;
						$counts['reasons']['error'] = ($counts['reasons']['error'] ?? 0) + 1;
					}
				}
				if ($imported > 0) {
					$counts['mails']++;
					if ($msgHash !== null) {
						$this->mail->markMessage($uid, $accountId, $msgHash, $now);
					}
					if ((int)$row['mark_read'] === 1) {
						try {
							$client->storeFlag($uidMail, '\\Seen', true);
						} catch (MailException) {
						}
					}
					if ((int)$row['delete_after'] === 1) {
						try {
							$client->delete($uidMail);
						} catch (MailException) {
						}
					} elseif ($moveFolder !== '') {
						try {
							if (!$movedExists) {
								try {
									$client->createFolder($moveFolder);
								} catch (MailException) {
								}
								$movedExists = true;
							}
							$client->move($uidMail, $moveFolder);
						} catch (MailException) {
						}
					}
				} else {
					$counts['skipped'] += max(1, $mailSkipped);
				}
				$lastUid = max($lastUid, $uidMail);
				$this->mail->saveCursor($uid, $accountId, $uidvalidity, $lastUid, $now);
			}
			$client->logout();
			$this->mail->saveCursor($uid, $accountId, $uidvalidity, $lastUid, $now);
			$summary = $this->summary($counts, $lang);
			$next = $now + 600 + (crc32($uid . ':' . $accountId) % 180);
			$b = Backoff::success($now, 600);
			$this->mail->setStatus($uid, $accountId, [
				'status' => 'ok', 'status_detail' => null, 'fail_count' => 0, 'next_check' => $next, 'last_check' => $now,
				'last_summary' => mb_substr($summary, 0, 255), 'notify_at' => null, 'notify_kind' => null, 'updated' => $now,
			]);
			$this->mail->addRun($uid, $accountId, 'run', true, $counts['mails'], $counts['docs'], $counts['skipped'], $summary, $now);
			return ['id' => $accountId, 'label' => $label, 'ok' => true, 'mails' => $counts['mails'], 'docs' => $counts['docs'], 'skipped' => $counts['skipped'], 'reasons' => $counts['reasons'], 'summary' => $summary, 'uidvalidityReset' => $cursor['reset']];
		} catch (\Throwable $e) {
			$kindErr = $e instanceof MailException ? $e->kind : 'net';
			$detail = $e instanceof MailException ? $e->getMessage() : 'unexpected error';
			if ($uidvalidity > 0) {
				try {
					$this->mail->saveCursor($uid, $accountId, $uidvalidity, $lastUid, $now);
				} catch (\Throwable) {
				}
			}
			$b = Backoff::failure($kindErr, (int)$row['fail_count'], $now, $row['notify_at'] === null ? null : (int)$row['notify_at'], (string)($row['notify_kind'] ?? ''));
			$status = [
				'status' => $b['status'], 'status_detail' => mb_substr($detail, 0, 255), 'fail_count' => $b['failCount'], 'next_check' => $b['nextCheck'],
				'last_check' => $now, 'last_summary' => mb_substr($detail, 0, 255),
				'notify_at' => $b['notifyAt'], 'notify_kind' => $b['notify'] !== null ? ($b['notify'] === 'error' ? 'error' : $b['notify']) : (string)($row['notify_kind'] ?? ''),
				'updated' => $now,
			];
			if ($b['disable']) {
				$status['enabled'] = 0;
			}
			$this->mail->setStatus($uid, $accountId, $status);
			$summary = $this->summary($counts, $lang);
			$this->mail->addRun($uid, $accountId, 'run', false, $counts['mails'], $counts['docs'], $counts['skipped'], $detail, $now);
			if ($b['notify'] !== null) {
				$subj = $b['notify'] === 'error' ? 'mail_error' : 'mail_auth';
				$this->notify($uid, $subj, (string)$accountId, ['label' => $label, 'host' => (string)$row['host'], 'kind' => $kindErr, 'message' => $detail]);
			}
			return ['id' => $accountId, 'label' => $label, 'ok' => false, 'error' => $kindErr, 'message' => $detail, 'summary' => $summary, 'disabled' => $b['disable'], 'backoff' => $b['nextCheck'] > 0 ? max(0, $b['nextCheck'] - $now) : 0];
		}
	}

	private function notify(string $uid, string $subject, string $objectId, array $params): void {
		try {
			$n = $this->notifications->createNotification();
			$n->setApp('paperflow')->setUser($uid)->setObject($subject, $objectId);
			$this->notifications->markProcessed($n);
			$n->setDateTime(new \DateTime('@' . $this->now()))->setSubject($subject, $params);
			$this->notifications->notify($n);
		} catch (\Throwable) {
		}
	}

	private function parseDate(string $raw): ?string {
		$raw = trim($raw);
		if ($raw === '') {
			return null;
		}
		$t = strtotime($raw);
		if ($t === false || $t < 0) {
			return null;
		}
		return date('Y-m-d', $t);
	}

	private function safeDocName(string $name, string $mime): string {
		$ext = match ($mime) {
			'application/pdf' => '.pdf', 'image/jpeg' => '.jpg', 'image/png' => '.png', 'image/tiff' => '.tif', 'image/webp' => '.webp', 'image/heic' => '.heic', default => ''
		};
		$name = MimeParser::sanitizeFilename($name);
		$name = (string)preg_replace('/\.[A-Za-z0-9]{1,6}$/', '', $name);
		$name = trim($name) === '' ? 'document' : $name;
		return mb_substr($name, 0, 120) . $ext;
	}

	/** @param array{mails:int,docs:int,skipped:int,reasons:array<string,int>} $c */
	public function summary(array $c, string $lang = 'en'): string {
		$labels = [
			'en' => ['mail' => '%d mail', 'mails' => '%d mails', 'doc' => '%d document', 'docs' => '%d documents', 'skip' => '%d skipped', 'reasons' => ['too_small' => 'too small', 'too_big' => 'too big', 'duplicate' => 'duplicate', 'subject' => 'subject does not match', 'image' => 'image ignored', 'no_document' => 'no document', 'unsupported' => 'unsupported', 'invite' => 'calendar invite', 'sender' => 'sender not allowed', 'tag' => 'tag missing', 'old' => 'older than setup date', 'read' => 'already read', 'error' => 'error']],
			'de' => ['mail' => '%d Mail', 'mails' => '%d Mails', 'doc' => '%d Dokument', 'docs' => '%d Dokumente', 'skip' => '%d übersprungen', 'reasons' => ['too_small' => 'zu klein', 'too_big' => 'zu groß', 'duplicate' => 'Duplikat', 'subject' => 'Betreff passt nicht', 'image' => 'Bild ignoriert', 'no_document' => 'kein Dokument', 'unsupported' => 'nicht unterstützt', 'invite' => 'Kalendereinladung', 'sender' => 'Absender nicht erlaubt', 'tag' => 'Tag fehlt', 'old' => 'älter als Einrichtungsdatum', 'read' => 'schon gelesen', 'error' => 'Fehler']],
			'it' => ['mail' => '%d mail', 'mails' => '%d mail', 'doc' => '%d documento', 'docs' => '%d documenti', 'skip' => '%d saltati', 'reasons' => ['too_small' => 'troppo piccolo', 'too_big' => 'troppo grande', 'duplicate' => 'duplicato', 'subject' => 'oggetto non corrispondente', 'image' => 'immagine ignorata', 'no_document' => 'nessun documento', 'unsupported' => 'non supportato', 'invite' => 'invito calendario', 'sender' => 'mittente non consentito', 'tag' => 'tag mancante', 'old' => 'precedente alla data di configurazione', 'read' => 'già letto', 'error' => 'errore']],
		];
		$l = $labels[$lang] ?? $labels['en'];
		$parts = [
			sprintf($c['mails'] === 1 ? $l['mail'] : $l['mails'], $c['mails']),
			sprintf($c['docs'] === 1 ? $l['doc'] : $l['docs'], $c['docs']),
		];
		if ($c['skipped'] > 0) {
			$top = '';
			arsort($c['reasons']);
			$topKey = array_key_first($c['reasons']);
			if ($topKey !== null) {
				$top = $l['reasons'][$topKey] ?? (string)$topKey;
			}
			$parts[] = sprintf($l['skip'], $c['skipped']) . ($top !== '' ? ': ' . $top : '');
		}
		return implode(', ', $parts);
	}
}
