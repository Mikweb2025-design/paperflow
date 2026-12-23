<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\AppInfo\Application;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\PdfText;
use OCA\Paperflow\Mail\HostGuard;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IGroupManager;
use OCP\IUserManager;

/** Per-user preferences (user values) and app-wide administrator values (app config). */
class Settings {
	public const MAX_OCR_PAGES = 20;
	public const BROWSER_OCR_LANGUAGES = ['deu', 'eng'];

	public const ADMIN_DEFAULTS = [
		'ocr_import_mode' => 'browser', // centrally managed normal path for interactive uploads
		'ocr_browser_language' => 'deu+eng',
		'module_browser_ocr' => '1', // availability of bundled browser OCR; independent of server OCR
		'ocr' => '1',                 // use local OCR tools when installed
		'tp_ocr' => '0',              // Nextcloud TaskProcessing as OCR fallback
		'ai_refine' => '0',           // TaskProcessing text generation to refine uncertain fields
		'ai_answer' => '0',           // TaskProcessing text generation phrases "ask your documents" answers (aggregates only)
		'ai_classify' => '0',         // external OpenAI-compatible provider classifies every document (off = local rules only)
		'ai_base' => '',              // base URL, e.g. https://openai.inference.de-txl.ionos.com/v1
		'ai_key' => '',               // API key of that provider
		'ai_model' => '',             // text model, e.g. meta-llama/Llama-3.3-70B-Instruct
		'ai_ocr_model' => '',         // optional vision/OCR model, e.g. lightonai/LightOnOCR-2-1B
		'warranty_months' => '24',
		'langs' => 'deu+ita+eng',
		'max_mb' => '40',
		'upload_max_mb' => '40',
		'upload_max_pages' => '20',
		'max_pages' => '20',
		'groups' => '',               // comma separated; empty = everybody
		'default_name' => Pattern::DEFAULT_NAME,
		'default_folder' => Pattern::DEFAULT_FOLDER,
		'default_inbox' => 'Paperflow/Inbox',
		'default_threshold' => '65',
		'mail_in' => '1',             // Mail-in feature switch
		'spaces_enabled' => '1',      // shared spaces (issue #30) feature switch; off hides spaces and their documents from members
		'mail_allow_local' => '0',    // allow local/private IMAP servers (default off)
		'mail_allowed_ports' => '993,143',
		'mail_allowed_hosts' => '',   // comma separated; empty = any public host
		'mail_max_accounts' => '3',   // per user
		'mail_max_mb' => '25',        // max attachment size in MB
		'mail_max_mails' => '50',     // max mails per run per account
		'mail_max_bytes_mb' => '60',  // max bytes fetched per run per account
		'mail_run_seconds' => '45',   // time budget per run
		'path_pdftotext' => '', 'path_pdftoppm' => '', 'path_ocrmypdf' => '', 'path_tesseract' => '', 'path_pdfseparate' => '', 'path_pdfunite' => '', 'path_qpdf' => '',
	];

	public const USER_DEFAULTS = [
		'modules' => '{}', 'scan_auto' => '1',
		'inbox' => '', 'watch' => '[]', 'instant' => '1', 'name_pattern' => '', 'folder_pattern' => '', 'threshold' => '', 'autofile' => '1', 'autopilot' => 'off', 'remind_days' => '7', 'calendar' => '0', 'type_tag' => '1',
		'notify_review' => '1', 'notify_year' => '1', 'onboarded' => '0', 'lang' => '', 'country' => '', 'cancellations' => '[]', 'sender' => '',
		'ui' => '{}', 'views' => '[]', 'stack_auto' => '1', 'stack_mode' => 'conservative', 'savings' => '{}', 'holds' => '[]', 'retention' => '{}', 'story_year' => '', 'shares' => '[]', 'corr_notes' => '{}', 'alerts_seen' => '[]', 'expenses' => '{}', 'custom_types' => '[]', 'custom_types_seq' => '0',
	];

	public function __construct(
		private IConfig $config,
		private IAppConfig $appConfig,
		private IGroupManager $groups,
		private IUserManager $users,
	) {
	}

	public function admin(string $key): string {
		return $this->appConfig->getValueString(Application::APP_ID, $key, self::ADMIN_DEFAULTS[$key] ?? '');
	}

	public function adminBool(string $key): bool {
		return $this->admin($key) === '1';
	}

	public function adminAll(): array {
		$out = [];
		foreach (array_keys(self::ADMIN_DEFAULTS) as $k) {
			$out[$k] = $this->admin($k);
		}
		return $out;
	}

	/** @return list<string> invalid keys */
	public function saveAdmin(array $in): array {
		$bad = [];
		foreach ($in as $k => $v) {
			if (!array_key_exists($k, self::ADMIN_DEFAULTS)) {
				continue;
			}
			if ($k === 'ocr_import_mode' || $k === 'ocr_browser_language') {
				$choices = $k === 'ocr_import_mode' ? ['none', 'browser', 'server'] : ['deu+eng', 'deu', 'eng'];
				if (!is_string($v) || !in_array($v, $choices, true)) { $bad[] = $k; continue; }
				$this->appConfig->setValueString(Application::APP_ID, $k, $v);
				continue;
			}
			$v = trim((string)$v);
			$ok = match (true) {
				in_array($k, ['ocr', 'tp_ocr', 'ai_refine', 'ai_answer', 'ai_classify', 'module_browser_ocr', 'mail_in', 'mail_allow_local', 'spaces_enabled'], true) => in_array($v, ['0', '1'], true),
				$k === 'mail_allowed_ports' => preg_match('/^\s*\d{1,5}(\s*,\s*\d{1,5})*\s*$/', $v) === 1 && count(HostGuard::parsePorts($v)) > 0,
				$k === 'mail_allowed_hosts' => mb_strlen($v) < 2000 && preg_match('/^[a-zA-Z0-9.\-,\s*]*$/', $v) === 1,
				in_array($k, ['mail_max_accounts', 'mail_max_mb', 'mail_max_mails', 'mail_max_bytes_mb', 'mail_run_seconds'], true) => ctype_digit($v) && (int)$v >= 1 && (int)$v <= ($k === 'mail_max_accounts' ? 20 : ($k === 'mail_max_mb' ? 200 : ($k === 'mail_max_mails' ? 500 : ($k === 'mail_max_bytes_mb' ? 1000 : 300)))),
				$k === 'langs' => preg_match('/^[a-z]{3}(_[a-z]+)?(\+[a-z]{3}(_[a-z]+)?)*$/', $v) === 1,
				$k === 'ai_base' => $v === '' || (preg_match('#^https?://[^\s]+$#i', $v) === 1 && mb_strlen($v) < 300),
				$k === 'ai_key' => $v === '' || (mb_strlen($v) >= 8 && mb_strlen($v) < 500 && preg_match('/^[\x21-\x7E]+$/', $v) === 1),
				in_array($k, ['ai_model', 'ai_ocr_model'], true) => $v === '' || (preg_match('#^[\w.\-]+(/[\w.\-]+)*$#', $v) === 1 && mb_strlen($v) < 200),
				$k === 'upload_max_mb' => ctype_digit($v) && (int)$v >= 1 && (int)$v <= intdiv(PdfText::MAX_BYTES, 1024 * 1024),
				$k === 'upload_max_pages' => ctype_digit($v) && (int)$v >= 1 && (int)$v <= self::MAX_OCR_PAGES,
				in_array($k, ['max_mb', 'max_pages', 'default_threshold', 'warranty_months'], true) => ctype_digit($v) && (int)$v >= 1 && (int)$v <= ($k === 'default_threshold' ? 100 : 500),
				str_starts_with($k, 'path_') => $v === '' || (str_starts_with($v, '/') && preg_match('/^[\w\/.\-]+$/', $v) === 1),
				$k === 'groups' => mb_strlen($v) < 1000,
				default => mb_strlen($v) > 0 && mb_strlen($v) < 300 && Pattern::unknown($v) === [],
			};
			if (!$ok) {
				$bad[] = $k;
				continue;
			}
			$this->appConfig->setValueString(Application::APP_ID, $k, $v);
		}
		return $bad;
	}

	public function get(string $uid, string $key): string {
		return (string)$this->config->getUserValue($uid, Application::APP_ID, $key, self::USER_DEFAULTS[$key] ?? '');
	}

	public function set(string $uid, string $key, string $value): void {
		$this->config->setUserValue($uid, Application::APP_ID, $key, $value);
	}

	/** a JSON value stored in a user setting */
	public function json(string $uid, string $key, array $default): array {
		$v = json_decode($this->get($uid, $key), true);
		return is_array($v) ? $v : $default;
	}

	public function setJson(string $uid, string $key, array $value): void {
		$this->set($uid, $key, (string)json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	}

	/** the document types this user added (never anybody else's) @return list<array{key:string,label:string,color:string,keywords:list<string>,spending:bool}> */
	public function customTypes(string $uid): array {
		return CustomTypes::normalize($this->json($uid, 'custom_types', []));
	}

	/** every type key this user can use: the built-in ones and their own */
	public function typeKeys(string $uid): array {
		return CustomTypes::all($this->customTypes($uid));
	}

	/**
	 * adds ($key null) or edits a custom type of the user
	 * @return array{0:?array,1:list<string>} [the saved type, invalid fields]
	 */
	public function saveCustomType(string $uid, array $in, ?string $key = null): array {
		$list = $this->customTypes($uid);
		$seq = (int)$this->get($uid, 'custom_types_seq');
		[$entry, $bad] = CustomTypes::build($in, $list, $key, $seq);
		if ($entry === null) {
			return [null, $bad];
		}
		if ($key === null) {
			$this->set($uid, 'custom_types_seq', (string)CustomTypes::seqOf($entry['key'])); // keys of deleted types are never handed out again
		}
		$this->setJson($uid, 'custom_types', CustomTypes::replace($list, $entry));
		return [$entry, []];
	}

	public function removeCustomType(string $uid, string $key): void {
		$list = $this->customTypes($uid);
		$cur = CustomTypes::find($list, $key);
		if ($cur !== null) {
			// the counter keeps the highest number ever used
			$this->set($uid, 'custom_types_seq', (string)max((int)$this->get($uid, 'custom_types_seq'), CustomTypes::seqOf($key)));
			$this->setJson($uid, 'custom_types', CustomTypes::remove($list, $key));
		}
	}

	public function activate(string $uid): void {
		if ($this->config->getUserValue($uid, Application::APP_ID, 'active', '') !== '1') {
			$this->config->setUserValue($uid, Application::APP_ID, 'active', '1');
		}
	}

	/** @return list<string> */
	public function activeUsers(): array {
		$all = array_map('strval', $this->config->getUsersForUserValue(Application::APP_ID, 'active', '1'));
		return array_values(array_filter($all, fn ($u) => $this->allowed($u)));
	}

	public function phoneScanUrl(): ?string { return \OCA\Paperflow\Domain\ScanAccess::url((string)$this->config->getSystemValue('paperflow_phone_scan_url', '')); }

	public function allowed(string $uid): bool {
		$user = $this->users->get($uid);
		if ($user === null || !$user->isEnabled()) {
			return false;
		}
		$groups = array_filter(array_map('trim', explode(',', $this->admin('groups'))));
		if ($groups === []) {
			return true;
		}
		foreach ($groups as $g) {
			if ($this->groups->isInGroup($uid, $g)) {
				return true;
			}
		}
		return $this->groups->isAdmin($uid);
	}

	public function lang(string $uid): string {
		$own = $this->get($uid, 'lang');
		if (in_array($own, ['en', 'de', 'it'], true)) {
			return $own;
		}
		$core = strtolower(substr((string)$this->config->getUserValue($uid, 'core', 'lang', (string)$this->config->getSystemValue('default_language', 'en')), 0, 2));
		return in_array($core, ['de', 'it'], true) ? $core : 'en';
	}

	public static function cleanPath(string $p): string {
		$parts = array_filter(array_map([Pattern::class, 'segment'], explode('/', $p)), fn ($s) => $s !== '' && $s !== '..' && $s !== '.');
		return implode('/', $parts);
	}

	/** country for the tax categories: own setting, else from the language (de -> DE, it -> IT, en -> EN) */
	public function country(string $uid): string {
		$c = strtoupper($this->get($uid, 'country'));
		if (in_array($c, ['DE', 'AT', 'IT', 'CH', 'EN'], true)) {
			return $c;
		}
		return ['de' => 'DE', 'it' => 'IT'][$this->lang($uid)] ?? 'EN';
	}

	public function inbox(string $uid): string {
		$p = self::cleanPath($this->get($uid, 'inbox'));
		return $p !== '' ? $p : (self::cleanPath($this->admin('default_inbox')) ?: 'Paperflow/Inbox');
	}

	/** extra folders watched like the inbox (a file landing in one of them is read and filed on its own) @return list<string> */
	public function watchFolders(string $uid): array {
		return self::cleanFolders($this->json($uid, 'watch', []), $this->inbox($uid));
	}

	/** the inbox first, then the extra watched folders @return list<string> */
	public function inboxes(string $uid): array {
		return array_merge([$this->inbox($uid)], $this->watchFolders($uid), array_map(static fn (string $f): string => $f . '/Inbox', array_values($this->spaceFolders($uid))));
	}

	/** the folders of the shared spaces this user owns (space id => path); written by Service\Spaces @return array<int,string> */
	public function spaceFolders(string $uid): array {
		$out = [];
		foreach ($this->json($uid, 'space_folders', []) as $id => $f) {
			$c = self::cleanPath((string)$f);
			if ($c !== '') {
				$out[(int)$id] = $c;
			}
		}
		return $out;
	}

	/** @param mixed $list array or text with one folder per line @return list<string> unique, clean, never the main inbox, at most 20 */
	public static function cleanFolders(mixed $list, string $main = ''): array {
		if (is_string($list)) {
			$list = preg_split('/[\r\n]+/', $list) ?: [];
		}
		$out = [];
		foreach (is_array($list) ? $list : [] as $p) {
			$c = self::cleanPath((string)$p);
			if ($c !== '' && $c !== $main && !in_array($c, $out, true)) {
				$out[] = $c;
			}
		}
		return array_slice($out, 0, 20);
	}

	public function namePattern(string $uid): string {
		return $this->get($uid, 'name_pattern') ?: $this->admin('default_name');
	}

	public function folderPattern(string $uid): string {
		return $this->get($uid, 'folder_pattern') ?: $this->admin('default_folder');
	}

	public function threshold(string $uid): float {
		$t = $this->get($uid, 'threshold');
		$v = $t !== '' && ctype_digit($t) ? (int)$t : (int)$this->admin('default_threshold');
		return max(0, min(100, $v)) / 100;
	}

	/** Upload routing is centrally configured; existing OCR availability switches stay independent. */
	public function ocrImportMode(): string {
		$mode = $this->admin('ocr_import_mode');
		return in_array($mode, ['none', 'browser', 'server'], true) ? $mode : 'none';
	}

	/** Bounds for the per-page OCR engine, whose PDF parser has its own hard limits. */
	public function ocrLimits(bool $upload): array {
		$prefix = $upload ? 'upload_' : '';
		return [
			'maxBytes' => min(PdfText::MAX_BYTES, (int)$this->admin($prefix . 'max_mb') * 1024 * 1024),
			'maxPages' => min(self::MAX_OCR_PAGES, (int)$this->admin($prefix . 'max_pages')),
		];
	}

	public function browserOcrLanguage(): string {
		$language = $this->admin('ocr_browser_language');
		return in_array($language, self::BROWSER_OCR_LANGUAGES, true) ? $language : 'deu+eng';
	}

	public function forUser(string $uid): array {
		return [
			'inbox' => $this->inbox($uid),
			'watchFolders' => $this->watchFolders($uid),
			'instant' => $this->get($uid, 'instant') !== '0',
			'scanAuto' => $this->get($uid, 'scan_auto') !== '0',
			'namePattern' => $this->namePattern($uid),
			'folderPattern' => $this->folderPattern($uid),
			'threshold' => (int)round($this->threshold($uid) * 100),
			'autofile' => $this->get($uid, 'autofile') === '1',
			'autopilot' => $this->get($uid, 'autopilot') === 'full',
			'remindDays' => (int)$this->get($uid, 'remind_days'),
			'calendar' => $this->get($uid, 'calendar') === '1',
			'typeTag' => $this->get($uid, 'type_tag') === '1',
			'notifyReview' => $this->get($uid, 'notify_review') === '1',
			'notifyYear' => $this->get($uid, 'notify_year') === '1',
			'onboarded' => $this->get($uid, 'onboarded') === '1',
			'ui' => $this->json($uid, 'ui', []) + ['theme' => 'auto', 'density' => 'comfortable'],
			'customTypes' => $this->customTypes($uid),
			'lang' => $this->lang($uid),
			'country' => $this->country($uid),
			'ocrImportMode' => $this->ocrImportMode(),
			'ocrUploadLimits' => $this->ocrLimits(true),
			'ocrBrowserLanguage' => $this->browserOcrLanguage(),
			'mailIn' => $this->mailIn(),
		];
	}

	public function mailIn(): bool {
		return $this->admin('mail_in') !== '0';
	}

	/** shared spaces (issue #30): admins can switch the whole feature off; existing spaces and documents stay untouched */
	public function spacesEnabled(): bool {
		return $this->admin('spaces_enabled') !== '0';
	}

	/** @return array{allowPrivate:bool,allowedHosts:list<string>,allowedPorts:list<int>,maxAccounts:int,maxAttachment:int,maxMails:int,maxBytes:int,seconds:int} */
	public function mailLimits(): array {
		$rawHosts = array_filter(array_map('trim', explode(',', $this->admin('mail_allowed_hosts'))), fn ($h) => $h !== '');
		$hosts = array_values(array_map(fn ($h) => HostGuard::normalizeHost($h), $rawHosts));
		return [
			'allowPrivate' => $this->adminBool('mail_allow_local'),
			'allowedHosts' => $hosts,
			'allowedPorts' => HostGuard::parsePorts($this->admin('mail_allowed_ports')) ?: [993, 143],
			'maxAccounts' => max(1, (int)$this->admin('mail_max_accounts')),
			'maxAttachment' => max(1, (int)$this->admin('mail_max_mb')) * 1024 * 1024,
			'maxMails' => max(1, (int)$this->admin('mail_max_mails')),
			'maxBytes' => max(1, (int)$this->admin('mail_max_bytes_mb')) * 1024 * 1024,
			'seconds' => max(5, (int)$this->admin('mail_run_seconds')),
		];
	}

	/** @return list<string> invalid fields */
	public function saveUser(string $uid, array $in): array {
		$bad = [];
		if (array_key_exists('scanAuto', $in)) {
			if (is_bool($in['scanAuto'])) { $this->set($uid, 'scan_auto', $in['scanAuto'] ? '1' : '0'); }
			else { $bad[] = 'scanAuto'; }
		}
		if (array_key_exists('ocrImportMode', $in)) { $bad[] = 'ocrImportMode'; } // administrator managed, never a user preference
		$map = ['inbox' => 'inbox', 'namePattern' => 'name_pattern', 'folderPattern' => 'folder_pattern', 'threshold' => 'threshold', 'autofile' => 'autofile', 'autopilot' => 'autopilot',
			'remindDays' => 'remind_days', 'calendar' => 'calendar', 'typeTag' => 'type_tag', 'notifyReview' => 'notify_review', 'notifyYear' => 'notify_year', 'onboarded' => 'onboarded', 'country' => 'country', 'instant' => 'instant'];
		if (array_key_exists('watchFolders', $in)) {
			if (is_array($in['watchFolders']) || is_string($in['watchFolders'])) {
				$this->setJson($uid, 'watch', self::cleanFolders($in['watchFolders'], $this->inbox($uid)));
			} else {
				$bad[] = 'watchFolders';
			}
		}
		foreach ($map as $k => $key) {
			if (!array_key_exists($k, $in)) {
				continue;
			}
			$v = $in[$k];
			if (is_bool($v)) {
				$this->set($uid, $key, $k === 'autopilot' ? ($v ? 'full' : 'off') : ($v ? '1' : '0'));
				continue;
			}
			$v = trim((string)$v);
			switch ($k) {
				case 'inbox':
					$v = self::cleanPath($v);
					$v === '' ? $bad[] = $k : $this->set($uid, $key, $v);
					break;
				case 'namePattern':
				case 'folderPattern':
					(mb_strlen($v) > 200 || Pattern::unknown($v) !== []) ? $bad[] = $k : $this->set($uid, $key, $v);
					break;
				case 'autopilot':
					$this->set($uid, $key, in_array($v, ['1', 'true', 'full'], true) ? 'full' : 'off');
					break;
				case 'country':
					in_array(strtoupper($v), ['DE', 'AT', 'IT', 'CH', 'EN', ''], true) ? $this->set($uid, $key, strtoupper($v)) : $bad[] = $k;
					break;
				case 'threshold':
				case 'remindDays':
					(!ctype_digit($v) || (int)$v > ($k === 'threshold' ? 100 : 90)) ? $bad[] = $k : $this->set($uid, $key, (string)(int)$v);
					break;
				default:
					$this->set($uid, $key, in_array($v, ['1', 'true'], true) ? '1' : '0');
			}
		}
		return $bad;
	}
}
