<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\AskParser;
use OCA\Paperflow\Domain\Cashflow;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Expiry;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\TaxPackage;
use OCA\Paperflow\Domain\Warranty;
use OCP\AppFramework\Utility\ITimeFactory;

/**
 * Feeds the user's documents (fields + text) into the pure insight modules: subscriptions & contracts radar,
 * warranty wallet, tax package and "ask your documents".
 */
class Insights {
	public function __construct(private Store $store, private Settings $settings, private ITimeFactory $time, private Ai $ai) {
	}

	public function today(): string {
		return date('Y-m-d', $this->time->getTime());
	}

	/** records with the extracted text (capped) for the analysers @return list<array> */
	public function records(string $uid, bool $withText = true, array $status = ['filed', 'review']): array {
		$docs = $this->store->docs($uid, ['status' => $status], 5000);
		$texts = $withText ? $this->store->texts($uid, array_column($docs, 'id')) : [];
		$out = [];
		$types = $this->settings->customTypes($uid);
		foreach ($docs as $d) {
			$d = CustomTypes::annotate($d, $types);
			if (!empty($d['dupOf'])) {
				continue; // a copy must not count twice
			}
			$tags = $d['tags'];
			if (!empty($d['taxCat'])) {
				$tags[] = 'tax:' . $d['taxCat'];
			}
			$out[] = [
				'id' => $d['id'], 'type' => $d['type'], 'baseType' => $d['baseType'], 'countsAsSpending' => $d['countsAsSpending'] ?? null, 'correspondent' => $d['correspondent'], 'date' => $d['date'], 'amount' => $d['amount'], 'currency' => $d['currency'],
				'tags' => $tags, 'text' => $texts[$d['id']] ?? '', 'due' => $d['due'], 'dueKind' => $d['dueKind'], 'paid' => $d['paid'], 'product' => $d['product'],
				'title' => $d['fields']['title'] ?? null, 'name' => $d['name'], 'filename' => $d['name'], 'path' => $d['path'], 'fileId' => $d['fileId'], 'status' => $d['status'], 'invoiceNo' => $d['invoiceNo'],
				'warrantyEnd' => $d['warrantyEnd'], 'period' => $d['period'], 'pages' => max(1, (int)$d['pages']), 'size' => $d['size'], 'paidAt' => $d['paidAt'], 'category' => $d['taxCat'] ?? null,
				'einvoiceTaxes' => $d['fields']['einvoice']['taxes'] ?? null, 'legalHold' => !empty($d['fields']['hold']), 'taxRelevant' => !empty($d['taxCat']), 'created' => $d['created'], 'thumb' => !empty($d['fields']['thumb']), 'updated' => $d['updated'],
			];
		}
		return $out;
	}

	public function subscriptions(string $uid): array {
		return Recurrence::analyze($this->records($uid), $this->today());
	}

	/** cash flow history and forecast; $ended: subscription id => end date of a sent cancellation */
	public function cashflow(string $uid, int $days = 90, array $ended = []): array {
		$records = $this->records($uid);
		$today = $this->today();
		return Cashflow::build($records, Recurrence::analyze($records, $today), $today, ['days' => $days, 'ended' => $ended]);
	}

	public function warranties(string $uid): array {
		return Warranty::analyze($this->records($uid), $this->today(), ['legalMonths' => (int)$this->settings->admin('warranty_months')]);
	}

	/** expiry wallet: identity documents, vehicle papers and policies with their written expiry date */
	public function expiries(string $uid): array {
		return Expiry::analyze($this->records($uid), $this->today());
	}

	public function tax(string $uid, int $year): array {
		$country = $this->settings->country($uid);
		return TaxPackage::build($this->records($uid), $year, $country, ['lang' => $this->settings->lang($uid)]);
	}

	/** tax years that have documents @return list<int> */
	public function taxYears(string $uid): array {
		$years = [];
		foreach ($this->store->docs($uid, ['status' => ['filed', 'review']], 5000) as $d) {
			if (!empty($d['date'])) {
				$years[(int)substr($d['date'], 0, 4)] = true;
			}
		}
		krsort($years);
		return array_keys($years);
	}

	public function ask(string $uid, string $question): array {
		$records = $this->records($uid);
		$r = AskParser::answer(mb_substr($question, 0, 300), $records, $this->today(), ['lang' => $this->settings->lang($uid)]);
		if (($r['ok'] ?? false) && $this->settings->adminBool('ai_answer')) {
			// only the computed facts go to the instance's own text model, never documents
			$p = $this->ai->phrase($uid, $question, (string)$r['text']);
			if ($p !== '') {
				$r['aiText'] = $p;
			}
		}
		foreach ($r['items'] as &$it) {
			unset($it['text']);
		}
		return $r;
	}

	/** the tax package as a ZIP file: the documents by category, the CSV and a PDF summary @return array{path:string,name:string} */
	public function taxZip(string $uid, int $year, callable $contentOf): array {
		$p = $this->tax($uid, $year);
		$zipPath = (string)tempnam(sys_get_temp_dir(), 'pftax');
		$zip = new \ZipArchive();
		if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
			throw new \RuntimeException('zip');
		}
		$s = $p['summary'];
		foreach ($p['files'] as $f) {
			if (($f['generated'] ?? null) === 'csv') {
				$zip->addFromString($f['path'], "\xEF\xBB\xBF" . $p['csv']);
			} elseif (($f['generated'] ?? null) === 'summary') {
				$lines = [];
				foreach ($s['rows'] as $r) {
					$lines[] = ['b', $r['label'] . '   ' . $r['totalText'] . '   (' . $r['count'] . ')'];
					foreach ($p['files'] as $x) {
						if (($x['category'] ?? null) === $r['key']) {
							$lines[] = ['', $x['date'] . '   ' . mb_substr($x['correspondent'], 0, 50) . ($x['amount'] !== null ? '   ' . \OCA\Paperflow\Domain\Amounts::format((int)$x['amount'], $p['lang']) . ' ' . $x['currency'] : '')];
						}
					}
					if (!empty($r['note'])) {
						$lines[] = ['', '  ' . $r['note']];
					}
					$lines[] = ['', ''];
				}
				$lines[] = ['b', $s['totalLabel'] . ': ' . $s['totalText']];
				$lines[] = ['', $s['createdLabel'] . ' ' . $this->today() . ' · Paperflow'];
				$zip->addFromString($f['path'], \OCA\Paperflow\Domain\MiniPdf::render($s['title'], $lines));
			} elseif ($f['id'] !== null) {
				$c = $contentOf((int)$f['id']);
				if ($c !== null) {
					$zip->addFromString($f['path'], $c);
				}
			}
		}
		$zip->close();
		return ['path' => $zipPath, 'name' => $p['root'] . '.zip'];
	}
}
