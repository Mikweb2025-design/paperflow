<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\MiniPdf;
use OCA\Paperflow\Domain\TaxPackage;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Constants;
use OCP\Files\File;
use OCP\Files\NotFoundException;
use OCP\IURLGenerator;
use OCP\Mail\IMailer;
use OCP\Share\Exceptions\ShareNotFound;
use OCP\Share\IManager;
use OCP\Share\IShare;
use Psr\Log\LoggerInterface;

/**
 * "Send to accountant": a ZIP with a cover sheet (selected documents or a tax year) is written to /Paperflow/Shared
 * and shared as a read-only public link with an expiry and an optional password. What was shared is logged per user.
 */
class Shares {
	public const FOLDER = 'Paperflow/Shared';
	public const MAX_DOCS = 300;
	public const MAX_BYTES = 200 * 1024 * 1024;

	public function __construct(
		private Store $store,
		private Settings $settings,
		private Processor $processor,
		private Insights $insights,
		private IManager $shares,
		private IURLGenerator $urls,
		private IMailer $mailer,
		private ITimeFactory $time,
		private LoggerInterface $logger,
	) {
	}

	private function today(): string {
		return date('Y-m-d', $this->time->getTime());
	}

	private function content(string $uid, int $docId): ?string {
		$d = $this->store->getDoc($uid, $docId);
		$n = $d === null ? null : $this->processor->nodeById($uid, $d['fileId']);
		return $n instanceof File && $n->getSize() < 60 * 1024 * 1024 ? $n->getContent() : null;
	}

	/** @param array{docIds?:list<int>,year?:int,name?:string,note?:string,days?:int,password?:string,email?:string} $in */
	public function create(string $uid, array $in): array {
		if (!$this->shares->shareApiAllowLinks()) {
			throw new \InvalidArgumentException('links_disabled');
		}
		$lang = $this->settings->lang($uid);
		$days = max(1, min(365, (int)($in['days'] ?? 14)));
		$password = trim((string)($in['password'] ?? ''));
		$email = trim((string)($in['email'] ?? ''));
		if ($email !== '' && !$this->mailer->validateMailAddress($email)) {
			throw new \InvalidArgumentException('email');
		}
		$note = mb_substr(trim((string)($in['note'] ?? '')), 0, 500);
		$year = (int)($in['year'] ?? 0);
		$ids = array_values(array_unique(array_map('intval', (array)($in['docIds'] ?? []))));
		if ($year === 0 && $ids === []) {
			throw new \InvalidArgumentException('docs');
		}
		if (count($ids) > self::MAX_DOCS) {
			throw new \InvalidArgumentException('too_many');
		}
		$label = trim((string)($in['name'] ?? ''));
		if ($year > 0) {
			$z = $this->insights->taxZip($uid, $year, fn (int $id) => $this->content($uid, $id));
			$zipName = $z['name'];
			$data = (string)file_get_contents($z['path']);
			@unlink($z['path']);
			$count = count(array_filter($this->insights->tax($uid, $year)['files'], fn ($f) => $f['id'] !== null));
		} else {
			[$data, $count, $zipName] = $this->selectionZip($uid, $ids, $label, $note, $lang);
		}
		return $this->publish($uid, $data, $zipName, $label, $count, $year, $days, $password, $email, $note, $lang);
	}

	/**
	 * writes a ready ZIP to /Paperflow/Shared and shares it as a read-only link with an expiry (and an optional password and e-mail)
	 * @param array $extra more fields for the share log entry (e.g. the expense report it belongs to)
	 */
	public function publish(string $uid, string $data, string $zipName, string $label, int $count, int $year, int $days, string $password, string $email, string $note, string $lang, array $extra = []): array {
		if (!$this->shares->shareApiAllowLinks()) {
			throw new \InvalidArgumentException('links_disabled');
		}
		$label = $label !== '' ? $label : $zipName;
		if (strlen($data) > self::MAX_BYTES) {
			throw new \InvalidArgumentException('too_big');
		}
		$file = $this->processor->writeFile($uid, self::FOLDER, TaxPackage::safeName($this->today() . ' ' . pathinfo($zipName, PATHINFO_FILENAME), 80) . '.zip', $data);
		$node = $this->processor->nodeById($uid, $file['fileId']) ?? throw new NotFoundException('zip');
		$share = $this->shares->newShare();
		$share->setNode($node)->setShareType(IShare::TYPE_LINK)->setSharedBy($uid)->setPermissions(Constants::PERMISSION_READ)
			->setLabel(mb_substr('Paperflow: ' . $label, 0, 250));
		$exp = new \DateTime('@' . ($this->time->getTime() + $days * 86400));
		$exp->setTimezone(new \DateTimeZone(date_default_timezone_get()));
		$share->setExpirationDate($exp);
		if ($password !== '') {
			$share->setPassword($password);
		}
		try {
			$share = $this->shares->createShare($share);
		} catch (\OCP\HintException $e) {
			$this->logger->info('Paperflow share refused: ' . $e->getMessage(), ['app' => 'paperflow']);
			// the password policy of the server (length, common passwords)
			throw new \InvalidArgumentException($password !== '' ? 'password' : 'share');
		}
		$url = $this->urls->linkToRouteAbsolute('files_sharing.sharecontroller.showShare', ['token' => $share->getToken()]);
		$mailed = false;
		if ($email !== '') {
			$mailed = $this->mail($uid, $email, $url, $label, $note, $days, $password !== '', $lang);
		}
		$entry = [
			'token' => $share->getToken(), 'shareId' => $share->getFullId(), 'name' => $label, 'file' => $file['path'], 'fileId' => $file['fileId'], 'count' => $count, 'year' => $year ?: null,
			'created' => $this->time->getTime(), 'expires' => $share->getExpirationDate()?->getTimestamp(), 'password' => $password !== '', 'email' => $email !== '' ? $email : null, 'mailed' => $mailed, 'url' => $url,
		] + $extra;
		$log = $this->settings->json($uid, 'shares', []);
		array_unshift($log, $entry);
		$this->settings->setJson($uid, 'shares', array_slice($log, 0, 100));
		return $entry + ['revoked' => false];
	}

	/** @return array{0:string,1:int,2:string} zip bytes, number of documents, suggested name */
	private function selectionZip(string $uid, array $ids, string $label, string $note, string $lang): array {
		$docs = $this->store->docs($uid, ['ids' => $ids, 'status' => ['filed', 'review']], self::MAX_DOCS + 1);
		if ($docs === []) {
			throw new \InvalidArgumentException('docs');
		}
		usort($docs, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']) ?: $a['id'] <=> $b['id']);
		$L = [
			'de' => ['Unterlagen', 'Übersicht', 'Datum', 'Absender', 'Betrag', 'Datei', 'Erstellt am', 'Anzahl', 'Notiz', 'Gesamt'],
			'it' => ['Documenti', 'Riepilogo', 'Data', 'Mittente', 'Importo', 'File', 'Creato il', 'Numero', 'Nota', 'Totale'],
			'en' => ['Documents', 'Overview', 'Date', 'Sender', 'Amount', 'File', 'Created on', 'Count', 'Note', 'Total'],
		][$lang] ?? ['Documents', 'Overview', 'Date', 'Sender', 'Amount', 'File', 'Created on', 'Count', 'Note', 'Total'];
		$name = $label !== '' ? TaxPackage::safeName($label, 60) : $L[0] . ' ' . $this->today();
		$zipPath = (string)tempnam(sys_get_temp_dir(), 'pfsel');
		$zip = new \ZipArchive();
		if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
			throw new \RuntimeException('zip');
		}
		$sep = $lang === 'en' ? ',' : ';';
		$csv = implode($sep, [$L[2], $L[3], $L[4], 'Currency', $L[5]]) . "\r\n";
		$lines = [];
		$used = [];
		$n = 0;
		$total = [];
		foreach ($docs as $d) {
			$c = $this->content($uid, $d['id']);
			if ($c === null) {
				continue;
			}
			$n++;
			$ext = strtolower(pathinfo($d['name'], PATHINFO_EXTENSION) ?: 'pdf');
			$base = ($d['date'] ?: 'undated') . '_' . TaxPackage::safeName((string)($d['correspondent'] ?? 'unknown')) . ($d['amount'] !== null ? '_' . number_format($d['amount'] / 100, 2, '.', '') : '');
			$path = $base . '.' . $ext;
			for ($i = 2; isset($used[$path]); $i++) {
				$path = $base . '_' . $i . '.' . $ext;
			}
			$used[$path] = true;
			$zip->addFromString($name . '/' . $path, $c);
			$amt = $d['amount'] === null ? '' : \OCA\Paperflow\Domain\Amounts::format((int)$d['amount'], $lang);
			$csv .= implode($sep, [(string)$d['date'], '"' . str_replace('"', '""', (string)$d['correspondent']) . '"', $amt, (string)$d['currency'], $path]) . "\r\n";
			$lines[] = ['', ($d['date'] ?: '          ') . '   ' . mb_substr((string)$d['correspondent'], 0, 44) . ($amt !== '' ? '   ' . $amt . ' ' . $d['currency'] : '')];
			if ($d['amount'] !== null) {
				$total[(string)$d['currency']] = ($total[(string)$d['currency']] ?? 0) + (int)$d['amount'];
			}
		}
		if ($n === 0) {
			$zip->close();
			@unlink($zipPath);
			throw new \InvalidArgumentException('docs');
		}
		$head = [['b', $name], ['', $L[7] . ': ' . $n]];
		foreach ($total as $cur => $sum) {
			$head[] = ['', $L[9] . ': ' . \OCA\Paperflow\Domain\Amounts::format($sum, $lang) . ' ' . $cur];
		}
		if ($note !== '') {
			$head[] = ['', $L[8] . ': ' . $note];
		}
		$head[] = ['', $L[6] . ' ' . $this->today() . ' - Paperflow'];
		$head[] = ['', ''];
		$zip->addFromString($name . '/00 ' . $L[1] . '.pdf', MiniPdf::render($name, array_merge($head, $lines)));
		$zip->addFromString($name . '/' . $L[0] . '.csv', "\xEF\xBB\xBF" . $csv);
		$zip->close();
		$data = (string)file_get_contents($zipPath);
		@unlink($zipPath);
		return [$data, $n, $name . '.zip'];
	}

	private function mail(string $uid, string $to, string $url, string $label, string $note, int $days, bool $pw, string $lang): bool {
		try {
			$t = [
				'de' => ['Unterlagen: %s', "Ihnen wurden Unterlagen bereitgestellt: %s\n\nLink: %s\nGültig für %d Tage.%s\n%s", "\nDas Passwort erhalten Sie separat."],
				'it' => ['Documenti: %s', "Ti sono stati messi a disposizione dei documenti: %s\n\nLink: %s\nValido per %d giorni.%s\n%s", "\nLa password ti verrà comunicata a parte."],
				'en' => ['Documents: %s', "Documents were shared with you: %s\n\nLink: %s\nValid for %d days.%s\n%s", "\nThe password is sent separately."],
			][$lang] ?? null;
			$t ??= ['Documents: %s', "Documents were shared with you: %s\n\nLink: %s\nValid for %d days.%s\n%s", "\nThe password is sent separately."];
			$msg = $this->mailer->createMessage();
			$msg->setTo([$to]);
			$msg->setSubject(sprintf($t[0], $label));
			$msg->setPlainBody(sprintf($t[1], $label, $url, $days, $pw ? $t[2] : '', $note));
			return $this->mailer->send($msg) === [];
		} catch (\Throwable $e) {
			$this->logger->warning('Paperflow share mail: ' . $e->getMessage(), ['app' => 'paperflow']);
			return false;
		}
	}

	/** the log, each entry checked against the real share (revoked when it is gone or expired) */
	public function all(string $uid): array {
		$out = [];
		$now = $this->time->getTime();
		foreach ($this->settings->json($uid, 'shares', []) as $e) {
			$gone = false;
			try {
				$this->shares->getShareByToken((string)$e['token']);
			} catch (ShareNotFound) {
				$gone = true;
			} catch (\Throwable) {
			}
			$e['revoked'] = $gone;
			$e['expired'] = !$gone && ($e['expires'] ?? null) !== null && $e['expires'] < $now;
			$out[] = $e;
		}
		return $out;
	}

	public function revoke(string $uid, string $token): bool {
		$log = $this->settings->json($uid, 'shares', []);
		$found = false;
		foreach ($log as $e) {
			if (($e['token'] ?? '') === $token) {
				$found = true;
			}
		}
		if (!$found) {
			return false;
		}
		try {
			$s = $this->shares->getShareByToken($token);
			if ($s->getSharedBy() === $uid) {
				$this->shares->deleteShare($s);
			}
		} catch (ShareNotFound) {
		}
		return true;
	}
}
