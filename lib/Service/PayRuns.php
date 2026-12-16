<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\PayRun;
use OCA\Paperflow\Domain\CustomTypes;
use OCP\AppFramework\Utility\ITimeFactory;

/** Pay run: open bills -> one SEPA file for the online banking. Paperflow never moves money. */
class PayRuns {
	private const LABEL = ['de' => 'Rechnung', 'it' => 'Fattura', 'en' => 'Invoice'];

	public function __construct(private Store $store, private Settings $settings, private Processor $processor, private Insights $insights, private ITimeFactory $time) {
	}

	private function payer(string $uid): array {
		$p = $this->settings->json($uid, 'payrun_payer', []);
		return ['name' => (string)($p['name'] ?? ''), 'iban' => (string)($p['iban'] ?? ''), 'bic' => (string)($p['bic'] ?? '')];
	}

	/** document id => date of the newest file it was in */
	private function exported(string $uid): array {
		$out = [];
		foreach ($this->settings->json($uid, 'payrun_runs', []) as $run) {
			foreach ((array)($run['ids'] ?? []) as $id) {
				$out[(int)$id] = max($out[(int)$id] ?? '', (string)($run['date'] ?? ''));
			}
		}
		return $out;
	}

	private function allDocs(string $uid): array {
		$types = $this->settings->customTypes($uid);
		return array_map(fn ($doc) => CustomTypes::annotate($doc, $types), $this->store->docs($uid, ['status' => ['filed', 'review']], 5000));
	}

	private function own(string $uid, array $payer): array {
		$own = (array)($this->processor->memory($uid)['ownIbans'] ?? []);
		if ($payer['iban'] !== '') {
			$own[] = $payer['iban'];
		}
		return $own;
	}

	public function overview(string $uid): array {
		$today = $this->insights->today();
		$payer = $this->payer($uid);
		$cand = PayRun::candidates($this->allDocs($uid), $today, $this->exported($uid), $this->own($uid, $payer));
		$runs = array_map(fn ($r) => ['id' => $r['id'], 'date' => $r['date'], 'count' => $r['count'], 'totalCents' => $r['totalCents'], 'execDate' => $r['execDate'] ?? null, 'paid' => (bool)($r['paid'] ?? false)],
			array_slice(array_reverse($this->settings->json($uid, 'payrun_runs', [])), 0, 8));
		return $cand + ['today' => $today, 'payer' => $payer, 'payerOk' => PayRun::checkPayer($payer)['ok'], 'runs' => $runs, 'currency' => 'EUR'];
	}

	public function savePayer(string $uid, array $in): array {
		$chk = PayRun::checkPayer($in);
		if (!$chk['ok']) {
			throw new \InvalidArgumentException(implode(',', $chk['errors']));
		}
		$this->settings->setJson($uid, 'payrun_payer', $chk['fields']);
		return $chk['fields'];
	}

	/** @return array{filename:string,xml:string,count:int,totalCents:int,execDate:string,runId:string} */
	public function create(string $uid, array $ids, string $execDate): array {
		$payer = $this->payer($uid);
		$today = $this->insights->today();
		$exported = $this->exported($uid);
		$cand = PayRun::candidates($this->allDocs($uid), $today, $exported, $this->own($uid, $payer));
		$want = array_flip(array_map('intval', $ids));
		$items = array_values(array_filter($cand['items'], fn ($i) => isset($want[$i['id']])));
		if ($items === []) {
			throw new \InvalidArgumentException('items');
		}
		$now = date('Y-m-d H:i:s', $this->time->getTime());
		$r = PayRun::sctXml($payer, $items, $execDate, $now, self::LABEL[$this->settings->lang($uid)] ?? 'Invoice');
		$runs = $this->settings->json($uid, 'payrun_runs', []);
		$runs[] = ['id' => $r['msgId'], 'date' => substr($now, 0, 10), 'ids' => array_column($items, 'id'), 'count' => $r['count'], 'totalCents' => $r['totalCents'], 'execDate' => $r['execDate'], 'paid' => false];
		$this->settings->setJson($uid, 'payrun_runs', array_slice($runs, -40));
		return ['filename' => 'paperflow-zahlungslauf-' . str_replace('-', '', substr($now, 0, 10)) . '.xml', 'xml' => $r['xml'], 'count' => $r['count'], 'totalCents' => $r['totalCents'], 'execDate' => $r['execDate'], 'runId' => $r['msgId']];
	}

	/** after the bank signed the transfers: every bill of that file becomes "paid" (each one can be undone in the document history) */
	public function markPaid(string $uid, string $runId): array {
		$runs = $this->settings->json($uid, 'payrun_runs', []);
		$n = 0;
		foreach ($runs as &$run) {
			if (($run['id'] ?? '') !== $runId) {
				continue;
			}
			foreach ((array)$run['ids'] as $id) {
				$d = $this->store->getDoc($uid, (int)$id);
				if ($d !== null && !$d['paid']) {
					$this->processor->update($uid, (int)$id, ['paid' => true]);
					$n++;
				}
			}
			$run['paid'] = true;
		}
		unset($run);
		$this->settings->setJson($uid, 'payrun_runs', $runs);
		return ['marked' => $n];
	}
}
