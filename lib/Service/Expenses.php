<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\BankStatement;
use OCA\Paperflow\Domain\Duplicates;
use OCA\Paperflow\Domain\ExpenseReport;
use OCA\Paperflow\Domain\PaymentMatcher;
use OCA\Paperflow\Domain\ReportPdf;
use OCA\Paperflow\Domain\Stats;
use OCA\Paperflow\Domain\TaxPackage;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\File;
use OCP\Files\NotFoundException;
use OCP\IUserManager;
use Psr\Log\LoggerInterface;

/**
 * Expense reports: the Nextcloud side of lib/Domain/ExpenseReport + ReportPdf. Reports live in the table pf_reports (lines and settings
 * as JSON). A receipt belongs to one report at a time. Outputs (PDF, CSV, ZIP) are written to /Paperflow/Reports/<year>/.
 */
class Expenses {
	public const FOLDER = 'Paperflow/Reports';
	private const MAX_IMAGE_BYTES = 70 * 1024 * 1024;
	private const MAX_FILE_BYTES = 40 * 1024 * 1024;

	public function __construct(
		private Store $store,
		private \OCA\Paperflow\Db\SpaceStore $spaceStore,
		private Settings $settings,
		private Insights $insights,
		private Processor $processor,
		private Shares $shares,
		private ToolBox $tools,
		private ITimeFactory $time,
		private IUserManager $users,
		private LoggerInterface $logger,
	) {
	}

	private function now(): int {
		return $this->time->getTime();
	}

	private function prefs(string $uid): array {
		return $this->settings->json($uid, 'expenses', []);
	}

	private function savePrefs(string $uid, array $p): void {
		$this->settings->setJson($uid, 'expenses', $p);
	}

	// ---- defaults and overview ---------------------------------------------------------------------------------------

	public function defaults(string $uid): array {
		$p = $this->prefs($uid);
		$country = $this->settings->country($uid);
		$name = trim((string)($this->users->get($uid)?->getDisplayName() ?? ''));
		$records = $this->insights->records($uid, false);
		$tags = [];
		foreach ($records as $d) {
			foreach ((array)$d['tags'] as $tg) {
				$tags[$tg] = ($tags[$tg] ?? 0) + 1;
			}
		}
		arsort($tags);
		$currency = $country === 'CH' ? 'CHF' : (Stats::mainCurrency($records) ?: 'EUR');
		$today = $this->insights->today();
		return [
			'person' => (string)($p['person'] ?? '') !== '' ? (string)$p['person'] : ($name !== '' ? $name : $uid),
			'billableTo' => (string)($p['billableTo'] ?? ''), 'employer' => (string)($p['employer'] ?? ''),
			'country' => $country, 'lang' => $this->settings->lang($uid), 'currency' => $currency, 'today' => $today,
			'vatPresets' => ExpenseReport::presets($country), 'mileageMil' => (int)($p['mileageMil'] ?? (ExpenseReport::MILEAGE_MIL[$country] ?? 300)), 'mileageCustom' => isset($p['mileageMil']),
			'perDiem' => ExpenseReport::PERDIEM['DE'], 'perDiemGuidance' => $country === 'DE', 'rates' => (object)($p['rates'] ?? []),
			'categories' => ExpenseReport::CATEGORIES, 'receiptCategories' => ExpenseReport::RECEIPT_CATEGORIES,
			'tags' => array_slice(array_map('strval', array_keys($tags)), 0, 60), 'images' => $this->tools->has('pdftoppm'), 'gd' => function_exists('imagecreatefromstring'),
		];
	}

	/** summary row of a stored report */
	private function summary(array $row): array {
		$d = $row['data'];
		$c = ExpenseReport::compute(['currency' => $row['currency'], 'lines' => $d['lines'] ?? [], 'rates' => $d['rates'] ?? []]);
		return ['id' => $row['id'], 'number' => $row['number'], 'status' => $row['status'], 'title' => $row['title'], 'currency' => $row['currency'], 'from' => $row['from'], 'to' => $row['to'],
			'count' => $c['totals']['count'], 'gross' => $c['totals']['gross'], 'vat' => $c['totals']['vat'], 'reimbursable' => $c['totals']['reimbursable'], 'created' => $row['created'], 'updated' => $row['updated'],
			'submittedOn' => $d['submittedOn'] ?? null, 'reimbursedOn' => $d['reimbursedOn'] ?? null, 'billableTo' => $d['billableTo'] ?? '', 'person' => $d['person'] ?? '', 'exported' => !empty($d['files']),
			'totals' => $c['totals']];
	}

	public function overview(string $uid): array {
		$rows = $this->store->reports($uid);
		$list = array_map(fn ($r) => $this->summary($r), $rows);
		$tot = ['open' => 0, 'submitted' => 0, 'reimbursed' => 0];
		foreach ($list as $r) {
			if ($r['status'] === 'submitted') {
				$tot['submitted'] += $r['reimbursable'];
			} elseif ($r['status'] === 'reimbursed') {
				$tot['reimbursed'] += $r['reimbursable'];
			} else {
				$tot['open'] += $r['reimbursable'];
			}
		}
		return ['reports' => $list, 'defaults' => $this->defaults($uid), 'suggestions' => $this->suggestions($uid, $rows), 'totals' => $tot];
	}

	// ---- selecting receipts -------------------------------------------------------------------------------------------

	/** document id => the report that holds it @return array<int,array{id:int,number:string,status:string}> */
	public function claimed(string $uid, ?array $rows = null): array {
		$out = [];
		foreach ($rows ?? $this->store->reports($uid) as $r) {
			foreach ((array)($r['data']['lines'] ?? []) as $l) {
				if (is_array($l) && !empty($l['docId'])) {
					$out[(int)$l['docId']] = ['id' => $r['id'], 'number' => $r['number'], 'status' => $r['status']];
				}
			}
		}
		return $out;
	}

	/** @param array{from?:string,to?:string,tag?:string,correspondent?:string,q?:string,reportId?:int} $in */
	public function candidates(string $uid, array $in): array {
		$country = $this->settings->country($uid);
		$records = $this->insights->records($uid, true);
		$claimed = $this->claimed($uid);
		$r = ExpenseReport::candidates($records, $claimed, ['from' => (string)($in['from'] ?? ''), 'to' => (string)($in['to'] ?? ''), 'tag' => (string)($in['tag'] ?? ''),
			'correspondent' => (string)($in['correspondent'] ?? ''), 'q' => (string)($in['q'] ?? ''), 'reportId' => (int)($in['reportId'] ?? 0), 'country' => $country]);
		// the same receipt scanned twice (not flagged as a copy): the duplicate detector on the proposed ones
		$byId = [];
		foreach ($records as $d) {
			$byId[$d['id']] = $d;
		}
		$set = array_map(fn ($i) => ['id' => $i['docId'], 'correspondent' => $i['vendor'], 'invoiceNo' => $i['invoiceNo'], 'amount' => $i['amount'], 'date' => $i['date'], 'text' => (string)($byId[$i['docId']]['text'] ?? '')], $r['items']);
		$dups = [];
		try {
			foreach (Duplicates::groups($set, 0.8) as $g) {
				$all = array_merge([$g['original']], $g['copies']);
				foreach ($all as $id) {
					$dups[(int)$id] = array_values(array_map('intval', array_diff($all, [$id])));
				}
			}
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow expenses: duplicates: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
		foreach ($r['items'] as &$i) {
			$i['dup'] = $dups[$i['docId']] ?? [];
			$doc = $byId[$i['docId']] ?? null;
			$i['thumb'] = $doc !== null && !empty($doc['thumb']);
			$i['name'] = $doc['name'] ?? '';
			$i['tags'] = $doc['tags'] ?? [];
		}
		unset($i);
		$tags = [];
		foreach ($records as $d) {
			foreach ((array)$d['tags'] as $t) {
				$tags[$t] = ($tags[$t] ?? 0) + 1;
			}
		}
		arsort($tags);
		$r['tags'] = array_slice(array_keys($tags), 0, 40);
		return $r;
	}

	// ---- reading and saving --------------------------------------------------------------------------------------------

	public function preview(string $uid, array $in): array {
		$cur = strtoupper((string)($in['currency'] ?? 'EUR'));
		$c = ExpenseReport::compute(['currency' => $cur, 'lines' => (array)($in['lines'] ?? []), 'rates' => (array)($in['rates'] ?? [])]);
		return ['computed' => $c, 'problems' => ExpenseReport::problems($c)];
	}

	private function present(string $uid, array $row): array {
		$d = $row['data'];
		$c = ExpenseReport::compute(['currency' => $row['currency'], 'lines' => $d['lines'] ?? [], 'rates' => $d['rates'] ?? []]);
		$ids = array_values(array_filter(array_map(fn ($l) => (int)($l['docId'] ?? 0), (array)($d['lines'] ?? []))));
		$docs = [];
		if ($ids !== []) {
			$status = ['filed', 'review', 'ignored', 'error', 'processing'];
			$rows = $this->store->docs($uid, ['ids' => $ids, 'status' => $status], 400);
			$found = array_column($rows, 'id');
			$missing = array_values(array_diff($ids, array_map('intval', $found)));
			if ($missing !== []) {
				// phase 3: a shared receipt the user may see belongs on a report too (marked shared)
				$roles = !$this->settings->spacesEnabled() ? [] : $this->spaceStore->memberships($uid);
				if ($roles !== []) {
					foreach ($this->store->spaceDocs($uid, array_keys($roles), ['ids' => $missing, 'status' => $status], 400) as $doc) {
						$doc['shared'] = true;
						$doc['readOnly'] = ($roles[$doc['spaceId']] ?? '') !== 'editor';
						$rows[] = $doc;
					}
				}
			}
			foreach ($rows as $doc) {
				$p = $this->processor->present($doc);
				$docs[$doc['id']] = ['id' => $doc['id'], 'name' => $doc['name'], 'type' => $doc['type'], 'thumbUrl' => $p['thumbUrl'], 'viewUrl' => $p['viewUrl'], 'mime' => $doc['mime'],
					'spaceId' => $doc['spaceId'] ?? null, 'shared' => !empty($doc['shared']), 'readOnly' => !empty($doc['readOnly'])];
			}
		}
		return ['id' => $row['id'], 'number' => $row['number'], 'status' => $row['status'], 'title' => $row['title'], 'currency' => $row['currency'], 'person' => $d['person'] ?? '',
			'billableTo' => $d['billableTo'] ?? '', 'employer' => $d['employer'] ?? '', 'country' => $d['country'] ?? 'DE', 'lang' => $d['lang'] ?? 'en',
			'period' => ['from' => $row['from'], 'to' => $row['to'], 'kind' => $d['period']['kind'] ?? 'custom'], 'filters' => (object)($d['filters'] ?? []), 'rates' => (object)($d['rates'] ?? []),
			'lines' => $d['lines'] ?? [], 'computed' => $c, 'problems' => ExpenseReport::problems($c), 'created' => $row['created'], 'updated' => $row['updated'], 'submittedOn' => $d['submittedOn'] ?? null,
			'reimbursedOn' => $d['reimbursedOn'] ?? null, 'reimbursedNote' => $d['reimbursedNote'] ?? '', 'paidTx' => $d['paidTx'] ?? null, 'history' => $d['history'] ?? [], 'files' => $d['files'] ?? (object)[],
			'shares' => $d['shares'] ?? [], 'locked' => $row['status'] !== 'draft', 'docs' => (object)$docs, 'note' => $d['note'] ?? ''];
	}

	public function get(string $uid, int $id): array {
		return $this->present($uid, $this->row($uid, $id));
	}

	private function row(string $uid, int $id): array {
		return $this->store->getReport($uid, $id) ?? throw new NotFoundException('report');
	}

	private static function str(mixed $v, int $max): string {
		return mb_substr(trim((string)$v), 0, $max);
	}

	private static function intOrNull(mixed $v): ?int {
		return $v === null || $v === '' || !is_numeric($v) ? null : (int)$v;
	}

	/** keeps only known fields of a line and checks that a receipt is the user's own and not in another report */
	private function cleanLines(string $uid, array $lines, int $reportId, array $claimed): array {
		$out = [];
		$seen = [];
		foreach (array_slice(array_values($lines), 0, ExpenseReport::MAX_LINES) as $in) {
			if (!is_array($in)) {
				continue;
			}
			$kind = in_array($in['kind'] ?? '', ExpenseReport::KINDS, true) ? (string)$in['kind'] : (!empty($in['docId']) ? 'receipt' : 'manual');
			$id = preg_match('/^[A-Za-z0-9_-]{1,24}$/', (string)($in['id'] ?? '')) === 1 && !isset($seen[$in['id']]) ? (string)$in['id'] : 'l' . bin2hex(random_bytes(4));
			$seen[$id] = true;
			$l = ['id' => $id, 'kind' => $kind, 'date' => self::str($in['date'] ?? '', 10), 'vendor' => self::str($in['vendor'] ?? '', 190), 'description' => self::str($in['description'] ?? '', 250),
				'category' => self::str($in['category'] ?? 'other', 20), 'currency' => strtoupper(self::str($in['currency'] ?? '', 3)), 'payment' => ($in['payment'] ?? 'private') === 'company' ? 'company' : 'private',
				'billable' => self::str($in['billable'] ?? '', 120), 'note' => self::str($in['note'] ?? '', 300)];
			if ($kind === 'mileage') {
				$l += ['km' => self::str($in['km'] ?? '', 12), 'rateMil' => (int)($in['rateMil'] ?? 0)];
			} elseif ($kind === 'perdiem') {
				$l += ['qty' => (int)($in['qty'] ?? 0), 'unit' => (int)($in['unit'] ?? 0)];
			} else {
				$l += ['amount' => is_numeric($in['amount'] ?? null) ? (int)$in['amount'] : 0, 'vatBp' => self::intOrNull($in['vatBp'] ?? null), 'vatCents' => self::intOrNull($in['vatCents'] ?? null),
					'vatSource' => in_array($in['vatSource'] ?? '', ['document', 'text', 'default', 'manual'], true) ? (string)$in['vatSource'] : 'manual'];
			}
			if ($kind === 'receipt') {
				$docId = (int)($in['docId'] ?? 0);
				$doc = $docId > 0 ? $this->store->getDoc($uid, $docId) : null;
				if ($doc === null || !in_array($doc['status'], ['filed', 'review'], true)) {
					throw new \InvalidArgumentException('doc');
				}
				if (isset($claimed[$docId]) && (int)$claimed[$docId]['id'] !== $reportId) {
					throw new \InvalidArgumentException('claimed');
				}
				$l['docId'] = $docId;
				$l['ext'] = strtolower(pathinfo((string)$doc['name'], PATHINFO_EXTENSION)) ?: 'pdf';
			}
			$out[] = $l;
		}
		$docIds = array_values(array_filter(array_column($out, 'docId')));
		if (count($docIds) !== count(array_unique($docIds))) {
			throw new \InvalidArgumentException('claimed');
		}
		return $out;
	}

	private function event(array &$data, string $event, string $note = ''): void {
		$data['history'] = array_slice(array_merge((array)($data['history'] ?? []), [['ts' => $this->now(), 'event' => $event, 'note' => $note]]), -60);
	}

	/** marks receipts as "in report #N" (display only: the truth is the report) and clears the mark of removed ones */
	private function syncMarks(string $uid, array $row, array $before, array $after): void {
		$beforeIds = array_values(array_filter(array_map(fn ($l) => (int)($l['docId'] ?? 0), $before)));
		$afterIds = array_values(array_filter(array_map(fn ($l) => (int)($l['docId'] ?? 0), $after)));
		foreach (array_diff($beforeIds, $afterIds) as $id) {
			$this->mark($uid, (int)$id, null);
		}
		foreach ($afterIds as $id) {
			$this->mark($uid, (int)$id, ['id' => $row['id'], 'number' => $row['number']]);
		}
	}

	private function mark(string $uid, int $docId, ?array $report): void {
		try {
			$d = $this->store->getDoc($uid, $docId);
			if ($d === null) {
				return;
			}
			$f = $d['fields'];
			if ($report === null) {
				if (!isset($f['report'])) {
					return;
				}
				unset($f['report']);
			} else {
				if (($f['report']['id'] ?? null) === $report['id'] && ($f['report']['number'] ?? null) === $report['number']) {
					return;
				}
				$f['report'] = $report;
			}
			$this->store->updateDoc($uid, $docId, ['fields' => $f]);
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow expenses: mark: ' . $e->getMessage(), ['app' => 'paperflow']);
		}
	}

	/** create (id null) or change a draft @param array<string,mixed> $in */
	public function save(string $uid, ?int $id, array $in): array {
		$row = $id !== null ? $this->row($uid, $id) : null;
		if ($row !== null && $row['status'] !== 'draft') {
			throw new \InvalidArgumentException('locked');
		}
		$def = $this->defaults($uid);
		$data = $row['data'] ?? [];
		$lang = in_array($in['lang'] ?? '', ['de', 'it', 'en'], true) ? (string)$in['lang'] : (string)($data['lang'] ?? $def['lang']);
		$cur = strtoupper(self::str($in['currency'] ?? ($row['currency'] ?? $def['currency']), 3));
		if (preg_match('/^[A-Z]{3}$/', $cur) !== 1) {
			throw new \InvalidArgumentException('currency');
		}
		$per = (array)($in['period'] ?? []);
		$flt = (array)($in['filters'] ?? []);
		$from = (string)($per['from'] ?? ($row['from'] ?? ''));
		$to = (string)($per['to'] ?? ($row['to'] ?? ''));
		foreach ([$from, $to] as $d) {
			if ($d !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) !== 1) {
				throw new \InvalidArgumentException('period');
			}
		}
		if ($from !== '' && $to !== '' && $from > $to) {
			throw new \InvalidArgumentException('period');
		}
		$rates = [];
		foreach ((array)($in['rates'] ?? $data['rates'] ?? []) as $k => $r) {
			$k = strtoupper((string)$k);
			if (preg_match('/^[A-Z]{3}$/', $k) === 1 && $k !== $cur && is_array($r)) {
				$rates[$k] = ['rate' => self::str($r['rate'] ?? '', 16), 'note' => self::str($r['note'] ?? '', 120)];
			}
		}
		$claimed = $this->claimed($uid);
		$lines = $this->cleanLines($uid, (array)($in['lines'] ?? $data['lines'] ?? []), $row['id'] ?? 0, $claimed);
		$person = self::str($in['person'] ?? ($data['person'] ?? $def['person']), 120);
		$title = self::str($in['title'] ?? '', 200);
		if ($title === '') {
			$title = ExpenseReport::title($lang, $person, $from, $to);
		}
		$data = array_merge($data, [
			'person' => $person, 'billableTo' => self::str($in['billableTo'] ?? ($data['billableTo'] ?? ''), 120), 'employer' => self::str($in['employer'] ?? ($data['employer'] ?? ''), 120),
			'country' => in_array($in['country'] ?? '', ['DE', 'AT', 'CH', 'IT', 'EN'], true) ? (string)$in['country'] : (string)($data['country'] ?? $def['country']), 'lang' => $lang,
			'period' => ['kind' => in_array($per['kind'] ?? '', ['month', 'quarter', 'year', 'custom'], true) ? (string)$per['kind'] : (string)($data['period']['kind'] ?? 'custom')],
			'filters' => ['tag' => self::str($flt['tag'] ?? ($data['filters']['tag'] ?? ''), 80), 'correspondent' => self::str($flt['correspondent'] ?? ($data['filters']['correspondent'] ?? ''), 120)],
			'rates' => $rates, 'lines' => $lines, 'note' => self::str($in['note'] ?? ($data['note'] ?? ''), 500),
		]);
		$c = ExpenseReport::compute(['currency' => $cur, 'lines' => $lines, 'rates' => $rates]);
		$base = ['title' => $title, 'currency' => $cur, 'total' => $c['totals']['gross'], 'items' => $c['totals']['count'], 'from_date' => $from ?: null, 'to_date' => $to ?: null, 'updated' => $this->now()];
		$before = (array)($row['data']['lines'] ?? []);
		if ($row === null) {
			$year = (int)substr($to ?: $this->insights->today(), 0, 4);
			$p = $this->prefs($uid);
			$counters = (array)($p['counters'] ?? []);
			$seq = ExpenseReport::nextSequence(array_column($this->store->reports($uid), 'number'), $year, (int)($counters[$year] ?? 0));
			$counters[$year] = $seq;
			$p['counters'] = $counters;
			$this->savePrefs($uid, $p);
			$number = ExpenseReport::number($year, $seq);
			$this->event($data, 'created');
			$newId = $this->store->insertReport($uid, $base + ['number' => $number, 'status' => 'draft', 'data' => $data, 'created' => $this->now()]);
			$row = $this->row($uid, $newId);
		} else {
			$this->store->updateReport($uid, $row['id'], $base + ['data' => $data]);
			$row = $this->row($uid, $row['id']);
		}
		$this->syncMarks($uid, $row, $before, $lines);
		// remember what the user typed for the next report
		$p = $this->prefs($uid);
		$p['person'] = $person;
		$p['billableTo'] = $data['billableTo'];
		$p['employer'] = $data['employer'];
		$p['rates'] = array_merge((array)($p['rates'] ?? []), $rates);
		foreach ($lines as $l) {
			if ($l['kind'] === 'mileage' && (int)$l['rateMil'] > 0) {
				$p['mileageMil'] = (int)$l['rateMil'];
			}
		}
		$this->savePrefs($uid, $p);
		return $this->present($uid, $row);
	}

	// ---- lifecycle ----------------------------------------------------------------------------------------------------

	/** @param array{status?:string,date?:string,note?:string,tx?:array} $in */
	public function setStatus(string $uid, int $id, array $in): array {
		$row = $this->row($uid, $id);
		$to = (string)($in['status'] ?? '');
		if (!ExpenseReport::canMove($row['status'], $to)) {
			throw new \InvalidArgumentException('status');
		}
		$data = $row['data'];
		$date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['date'] ?? '')) === 1 ? (string)$in['date'] : $this->insights->today();
		if ($to === 'submitted' && $row['status'] === 'draft') {
			$c = ExpenseReport::compute(['currency' => $row['currency'], 'lines' => $data['lines'] ?? [], 'rates' => $data['rates'] ?? []]);
			$problems = ExpenseReport::problems($c);
			if ($problems !== []) {
				throw new \InvalidArgumentException(implode(',', $problems));
			}
		}
		if ($to === 'submitted') {
			$data['submittedOn'] ??= $date;
			unset($data['reimbursedOn'], $data['paidTx'], $data['reimbursedNote']);
			$this->event($data, $row['status'] === 'reimbursed' ? 'unreimbursed' : 'submitted');
		} elseif ($to === 'reimbursed') {
			$data['submittedOn'] ??= $date;
			$data['reimbursedOn'] = $date;
			$data['reimbursedNote'] = self::str($in['note'] ?? '', 300);
			$tx = (array)($in['tx'] ?? []);
			if ($tx !== []) {
				$data['paidTx'] = ['date' => $tx['date'] ?? null, 'amount' => isset($tx['amount']) ? (int)$tx['amount'] : null, 'counterparty' => self::str($tx['counterparty'] ?? '', 120),
					'reference' => self::str($tx['reference'] ?? '', 200), 'statementId' => (int)($tx['statementId'] ?? 0)];
			}
			$this->event($data, 'reimbursed', $data['reimbursedNote']);
		} else {
			unset($data['submittedOn']);
			$this->event($data, 'reopened');
		}
		$this->store->updateReport($uid, $id, ['status' => $to, 'data' => $data, 'updated' => $this->now()]);
		return $this->get($uid, $id);
	}

	/** removes a report (undoable); its receipts are free again, the exported files stay in the folder @return array{deleted:bool,logId:int,number:string} */
	public function delete(string $uid, int $id): array {
		$row = $this->row($uid, $id);
		$logId = $this->store->addLog($uid, 0, 'expense_del', [['op' => 'report', 'report' => $row]], $this->now());
		foreach ((array)($row['data']['lines'] ?? []) as $l) {
			if (!empty($l['docId'])) {
				$this->mark($uid, (int)$l['docId'], null);
			}
		}
		$this->store->deleteReport($uid, $id);
		return ['deleted' => true, 'logId' => $logId, 'number' => $row['number']];
	}

	/** puts a deleted report back (receipts that went into another report in the meantime are left out) @return array{report:array,dropped:int} */
	public function undoDelete(string $uid, int $logId): array {
		$log = $this->store->getLog($uid, $logId);
		if ($log === null || $log['undone'] !== null || $log['kind'] !== 'expense_del') {
			throw new NotFoundException('log');
		}
		$row = $log['entries'][0]['report'] ?? null;
		if (!is_array($row)) {
			throw new NotFoundException('log');
		}
		$claimed = $this->claimed($uid);
		$data = (array)($row['data'] ?? []);
		$keep = [];
		$dropped = 0;
		foreach ((array)($data['lines'] ?? []) as $l) {
			if (!empty($l['docId']) && (isset($claimed[(int)$l['docId']]) || $this->store->getDoc($uid, (int)$l['docId']) === null)) {
				$dropped++;
				continue;
			}
			$keep[] = $l;
		}
		$data['lines'] = $keep;
		$this->event($data, 'restored');
		$number = (string)$row['number'];
		foreach ($this->store->reports($uid) as $r) {
			if ($r['number'] === $number) {
				$year = (int)substr($number, 3, 4);
				$number = ExpenseReport::number($year ?: (int)date('Y'), ExpenseReport::nextSequence(array_column($this->store->reports($uid), 'number'), $year ?: (int)date('Y')));
			}
		}
		$newId = $this->store->insertReport($uid, ['number' => $number, 'status' => (string)$row['status'], 'title' => (string)$row['title'], 'currency' => (string)$row['currency'], 'total' => (int)$row['total'],
			'items' => count($keep), 'from_date' => $row['from'] ?? null, 'to_date' => $row['to'] ?? null, 'data' => $data, 'created' => (int)$row['created'], 'updated' => $this->now()]);
		$new = $this->row($uid, $newId);
		$this->syncMarks($uid, $new, [], $keep);
		$this->store->markUndone($uid, $logId, $this->now());
		return ['report' => $this->present($uid, $new), 'dropped' => $dropped];
	}

	// ---- outputs ------------------------------------------------------------------------------------------------------

	/** the pages of a receipt as JPEGs for the PDF: a JPEG as it is, other images and PDFs converted when the tools are there @return list<array> */
	private function receiptImages(File $node): array {
		try {
			$mime = $node->getMimeType();
			if ($node->getSize() > self::MAX_FILE_BYTES) {
				return [];
			}
			if ($mime === 'application/pdf') {
				if (!$this->tools->has('pdftoppm')) {
					return [];
				}
				$tmp = (string)tempnam(sys_get_temp_dir(), 'pfr');
				$pdf = $tmp . '.pdf';
				file_put_contents($pdf, $node->getContent());
				$r = $this->tools->run('pdftoppm', ['-jpeg', '-r', '100', '-f', '1', '-l', '4', $pdf, $tmp . 'p'], 90);
				$out = [];
				if ($r['code'] === 0) {
					$files = glob($tmp . 'p-*.jpg') ?: [];
					natsort($files);
					foreach ($files as $f) {
						$info = ReportPdf::jpegInfo((string)file_get_contents($f));
						if ($info !== null) {
							$out[] = $info;
						}
					}
				}
				foreach (array_merge(glob($tmp . 'p-*.jpg') ?: [], [$pdf, $tmp]) as $f) {
					@unlink($f);
				}
				return $out;
			}
			if (!str_starts_with($mime, 'image/')) {
				return [];
			}
			$data = $node->getContent();
			$gd = function_exists('imagecreatefromstring');
			if ($mime === 'image/jpeg') {
				$orient = 1;
				if ($gd && function_exists('exif_read_data')) {
					$ex = @exif_read_data('data://image/jpeg;base64,' . base64_encode(substr($data, 0, 65536)));
					$orient = (int)($ex['Orientation'] ?? 1);
				}
				if ($orient === 1 || !$gd) {
					$i = ReportPdf::jpegInfo($data);
					return $i === null ? [] : [$i];
				}
			}
			if (!$gd) {
				return [];
			}
			$im = @imagecreatefromstring($data);
			if ($im === false) {
				return [];
			}
			$w = imagesx($im);
			$h = imagesy($im);
			$scale = min(1.0, 2400 / max($w, $h));
			$flat = imagecreatetruecolor((int)max(1, round($w * $scale)), (int)max(1, round($h * $scale)));
			imagefill($flat, 0, 0, (int)imagecolorallocate($flat, 255, 255, 255));
			imagecopyresampled($flat, $im, 0, 0, 0, 0, imagesx($flat), imagesy($flat), $w, $h);
			if (isset($orient) && in_array($orient, [3, 6, 8], true)) {
				$angle = [3 => 180, 6 => -90, 8 => 90][$orient];
				$flat = imagerotate($flat, $angle, (int)imagecolorallocate($flat, 255, 255, 255)) ?: $flat;
			}
			ob_start();
			imagejpeg($flat, null, 82);
			$i = ReportPdf::jpegInfo((string)ob_get_clean());
			return $i === null ? [] : [$i];
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow expenses: image: ' . $e->getMessage(), ['app' => 'paperflow']);
			return [];
		}
	}

	/** a short, safe base name for the output files: "ER-2026-001_Spesenabrechnung_Max_Muster_November_2026" */
	private function baseName(array $row): string {
		return TaxPackage::safeName($row['number'] . ' ' . $row['title'], 90);
	}

	/**
	 * builds the files of a report
	 * @param array{pdf?:bool,csv?:bool,zip?:bool} $want
	 * @return array{pdf:?string,csv:?string,zip:?string,names:array<string,string>,computed:array,base:string,missing:list<int>}
	 */
	public function build(string $uid, array $row, array $want = ['pdf' => true, 'csv' => true, 'zip' => true]): array {
		$d = $row['data'];
		$lang = (string)($d['lang'] ?? 'en');
		$c = ExpenseReport::compute(['currency' => $row['currency'], 'lines' => $d['lines'] ?? [], 'rates' => $d['rates'] ?? []]);
		$width = ExpenseReport::width(count($c['lines']));
		$names = [];
		$nodes = [];
		$missing = [];
		foreach ($c['lines'] as $l) {
			if (!$l['ok'] || $l['docId'] === null) {
				continue;
			}
			$doc = $this->store->getDoc($uid, $l['docId']);
			$node = $doc === null ? null : $this->processor->documentFile($uid, $l['docId']);
			if (!$node instanceof File) {
				$missing[] = $l['docId'];
				continue;
			}
			$ext = strtolower(pathinfo($node->getName(), PATHINFO_EXTENSION)) ?: 'pdf';
			$names[$l['id']] = ExpenseReport::fileName($l, $ext, $width);
			$nodes[$l['id']] = $node;
		}
		$out = ['pdf' => null, 'csv' => null, 'zip' => null, 'names' => $names, 'computed' => $c, 'base' => $this->baseName($row), 'missing' => $missing];
		if (!empty($want['csv'])) {
			$out['csv'] = ExpenseReport::csv($c, ['lang' => $lang, 'files' => $names]);
		}
		if (!empty($want['pdf'])) {
			$images = [];
			$bytes = 0;
			foreach ($nodes as $lid => $node) {
				if ($bytes > self::MAX_IMAGE_BYTES) {
					break;
				}
				$im = $this->receiptImages($node);
				foreach ($im as $x) {
					$bytes += strlen($x['data']);
				}
				if ($im !== []) {
					$images[$lid] = $im;
				}
			}
			$out['pdf'] = ReportPdf::render($c, ['lang' => $lang, 'title' => $row['title'], 'number' => $row['number'], 'person' => $d['person'] ?? '', 'from' => (string)$row['from'], 'to' => (string)$row['to'],
				'status' => $row['status'], 'billableTo' => $d['billableTo'] ?? '', 'created' => date('Y-m-d', $row['created']), 'rates' => $d['rates'] ?? [], 'files' => $names], $images);
		}
		if (!empty($want['zip'])) {
			$zipPath = (string)tempnam(sys_get_temp_dir(), 'pfexp');
			$zip = new \ZipArchive();
			if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
				throw new \RuntimeException('zip');
			}
			foreach ($nodes as $lid => $node) {
				$zip->addFromString($names[$lid], $node->getContent());
			}
			if ($nodes === []) {
				$zip->addFromString('README.txt', "No receipt files in this report.\n");
			}
			$zip->close();
			$out['zip'] = (string)file_get_contents($zipPath);
			@unlink($zipPath);
		}
		return $out;
	}

	private function putFile(string $uid, string $folder, string $name, string $data, ?array $prev): array {
		if ($prev !== null && !empty($prev['fileId'])) {
			$n = $this->processor->nodeById($uid, (int)$prev['fileId']);
			if ($n instanceof File) {
				$n->putContent($data);
				return ['path' => (string)$this->processor->userFolder($uid)->getRelativePath($n->getPath()), 'fileId' => (int)$n->getId(), 'name' => $n->getName(), 'size' => strlen($data)];
			}
		}
		return $this->processor->writeFile($uid, $folder, $name, $data) + ['size' => strlen($data)];
	}

	/** writes the PDF, CSV and ZIP to /Paperflow/Reports/<year>/ (replacing the files of an earlier export) */
	public function export(string $uid, int $id): array {
		$row = $this->row($uid, $id);
		$c = ExpenseReport::compute(['currency' => $row['currency'], 'lines' => $row['data']['lines'] ?? [], 'rates' => $row['data']['rates'] ?? []]);
		if ($c['totals']['count'] === 0 && $c['errors'] !== []) {
			throw new \InvalidArgumentException(implode(',', ExpenseReport::problems($c)));
		}
		$b = $this->build($uid, $row);
		$year = substr((string)($row['to'] ?: $this->insights->today()), 0, 4);
		$folder = self::FOLDER . '/' . $year;
		$tag = ['de' => 'Belege', 'it' => 'Giustificativi'][(string)($row['data']['lang'] ?? 'en')] ?? 'receipts';
		$data = $row['data'];
		$prev = (array)($data['files'] ?? []);
		$files = [];
		$files['pdf'] = $this->putFile($uid, $folder, $b['base'] . '.pdf', (string)$b['pdf'], $prev['pdf'] ?? null);
		$files['csv'] = $this->putFile($uid, $folder, $b['base'] . '.csv', (string)$b['csv'], $prev['csv'] ?? null);
		$files['zip'] = $this->putFile($uid, $folder, $b['base'] . '_' . $tag . '.zip', (string)$b['zip'], $prev['zip'] ?? null);
		$data['files'] = $files;
		$data['exportedAt'] = $this->now();
		$this->event($data, 'exported');
		$this->store->updateReport($uid, $id, ['data' => $data, 'updated' => $this->now()]);
		return $this->get($uid, $id) + ['missing' => $b['missing']];
	}

	/** @return array{name:string,mime:string,data:string} */
	public function download(string $uid, int $id, string $kind): array {
		if (!in_array($kind, ['pdf', 'csv', 'zip'], true)) {
			throw new NotFoundException('kind');
		}
		$row = $this->row($uid, $id);
		$b = $this->build($uid, $row, [$kind => true]);
		$tag = ['de' => 'Belege', 'it' => 'Giustificativi'][(string)($row['data']['lang'] ?? 'en')] ?? 'receipts';
		return ['name' => $b['base'] . ($kind === 'zip' ? '_' . $tag : '') . '.' . $kind, 'mime' => ['pdf' => 'application/pdf', 'csv' => 'text/csv; charset=utf-8', 'zip' => 'application/zip'][$kind], 'data' => (string)$b[$kind]];
	}

	/** a read-only link (expiry, optional password) to a ZIP with the report PDF, the CSV and the receipts */
	public function share(string $uid, int $id, array $in): array {
		$row = $this->row($uid, $id);
		$b = $this->build($uid, $row);
		$lang = (string)($row['data']['lang'] ?? 'en');
		$folder = $b['base'];
		$zipPath = (string)tempnam(sys_get_temp_dir(), 'pfexs');
		$zip = new \ZipArchive();
		if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
			throw new \RuntimeException('zip');
		}
		$zip->addFromString($folder . '/' . $b['base'] . '.pdf', (string)$b['pdf']);
		$zip->addFromString($folder . '/' . $b['base'] . '.csv', (string)$b['csv']);
		$src = new \ZipArchive();
		$tmpZip = (string)tempnam(sys_get_temp_dir(), 'pfexr');
		file_put_contents($tmpZip, (string)$b['zip']);
		if ($src->open($tmpZip) === true) {
			for ($i = 0; $i < $src->numFiles; $i++) {
				$n = (string)$src->getNameIndex($i);
				if ($n !== 'README.txt') {
					$zip->addFromString($folder . '/' . (['de' => 'Belege', 'it' => 'Giustificativi'][$lang] ?? 'Receipts') . '/' . $n, (string)$src->getFromIndex($i));
				}
			}
			$src->close();
		}
		@unlink($tmpZip);
		$zip->close();
		$data = (string)file_get_contents($zipPath);
		@unlink($zipPath);
		$days = max(1, min(365, (int)($in['days'] ?? 14)));
		$entry = $this->shares->publish($uid, $data, $b['base'] . '.zip', $row['number'] . ' ' . $row['title'], $b['computed']['totals']['count'], 0, $days, trim((string)($in['password'] ?? '')),
			trim((string)($in['email'] ?? '')), self::str($in['note'] ?? '', 500), $lang, ['report' => $row['number']]);
		$d = $row['data'];
		$d['shares'] = array_slice(array_merge([['token' => $entry['token'], 'url' => $entry['url'], 'created' => $entry['created'], 'expires' => $entry['expires']]], (array)($d['shares'] ?? [])), 0, 10);
		$this->event($d, 'shared');
		$this->store->updateReport($uid, $id, ['data' => $d, 'updated' => $this->now()]);
		return ['share' => $entry, 'report' => $this->get($uid, $id)];
	}

	// ---- reimbursement on the bank statement ----------------------------------------------------------------------------

	/** bookings that look like the reimbursement of a submitted report: PaymentMatcher with the report as an invoice owed to the user */
	public function suggestions(string $uid, ?array $rows = null): array {
		$rows ??= $this->store->reports($uid);
		$reports = [];
		foreach ($rows as $r) {
			if ($r['status'] !== 'submitted') {
				continue;
			}
			$d = $r['data'];
			$c = ExpenseReport::compute(['currency' => $r['currency'], 'lines' => $d['lines'] ?? [], 'rates' => $d['rates'] ?? []]);
			$reports[] = ['id' => $r['id'], 'number' => $r['number'], 'status' => 'submitted', 'currency' => $r['currency'], 'totals' => $c['totals'], 'employer' => $d['employer'] ?? '', 'billableTo' => $d['billableTo'] ?? '',
				'submittedOn' => $d['submittedOn'] ?? '', 'period' => ['to' => $r['to']]];
		}
		$rec = ExpenseReport::receivables($reports);
		if ($rec === []) {
			return [];
		}
		$dismissed = (array)($this->prefs($uid)['dismissed'] ?? []);
		$txs = [];
		$stNames = [];
		try {
			foreach ($this->store->docs($uid, ['type' => 'bank', 'status' => ['filed', 'review']], 12) as $st) {
				$stNames[$st['id']] = $st['correspondent'] ?: $st['name'];
				$parsed = BankStatement::parse($this->store->getText($uid, $st['id']), $st['date']);
				foreach ($parsed['transactions'] as $t) {
					if ((int)($t['amount'] ?? 0) > 0) {
						$txs[] = $t + ['statementId' => $st['id']];
					}
				}
			}
		} catch (\Throwable $e) {
			$this->logger->info('Paperflow expenses: statements: ' . $e->getMessage(), ['app' => 'paperflow']);
			return [];
		}
		if ($txs === []) {
			return [];
		}
		$byId = array_column($reports, null, 'id');
		$out = [];
		foreach (PaymentMatcher::match($txs, $rec)['matches'] as $m) {
			if (!in_array($m['confidence'], ['high', 'medium'], true)) {
				continue;
			}
			$tx = $m['transaction'];
			$key = $m['invoiceId'] . ':' . $tx['statementId'] . ':' . ($tx['date'] ?? '') . ':' . ($tx['amount'] ?? '');
			if (in_array($key, $dismissed, true)) {
				continue;
			}
			$out[] = ['key' => $key, 'reportId' => (int)$m['invoiceId'], 'number' => $byId[$m['invoiceId']]['number'] ?? '', 'statementId' => $tx['statementId'], 'statement' => $stNames[$tx['statementId']] ?? '',
				'confidence' => $m['confidence'], 'score' => $m['score'], 'tx' => ['date' => $tx['date'] ?? null, 'amount' => (int)$tx['amount'], 'counterparty' => (string)($tx['counterparty'] ?? ''), 'reference' => (string)($tx['reference'] ?? ''), 'statementId' => $tx['statementId']]];
		}
		return $out;
	}

	public function dismissSuggestion(string $uid, string $key): void {
		if (mb_strlen($key) > 120) {
			throw new \InvalidArgumentException('key');
		}
		$p = $this->prefs($uid);
		$p['dismissed'] = array_slice(array_values(array_unique(array_merge((array)($p['dismissed'] ?? []), [$key]))), -200);
		$this->savePrefs($uid, $p);
	}
}
