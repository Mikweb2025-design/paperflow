<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Command;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Service\Processor;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * Reads the date of already filed payslips again from the text that was saved at the first scan: a payslip is dated by the month it
 * is for (last day of that month), not by the "Datum:" of the payroll export, which is the day it was uploaded. A changed date moves
 * and renames the filed document like any edit does (and can be undone from the document's history). A date that was set by hand is kept.
 */
class Redate extends Command {
	public function __construct(private Store $store, private Processor $processor) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('paperflow:redate')
			->setDescription('Read the date of payslips again from the saved text (the month they are for), fix the filed documents and drop false copy marks')
			->addArgument('user', InputArgument::REQUIRED, 'user id')
			->addOption('dry-run', null, InputOption::VALUE_NONE, 'only show what would change')
			->addOption('force', null, InputOption::VALUE_NONE, 'also replace dates that were set by hand');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$uid = (string)$input->getArgument('user');
		$dry = (bool)$input->getOption('dry-run');
		$force = (bool)$input->getOption('force');
		$today = gmdate('Y-m-d');
		$changed = $same = $kept = $none = $failed = 0;
		foreach ($this->store->docs($uid, ['type' => 'payslip', 'status' => ['filed', 'review']], 5000) as $d) {
			$text = $this->store->getText($uid, (int)$d['id']);
			$p = Dates::payPeriod($text, $today);
			if ($p === null) {
				$none++;
				$output->writeln(sprintf('#%d  %s: no pay period found, date stays %s', $d['id'], $d['original'], $d['date'] ?? '–'));
				continue;
			}
			if ($d['date'] === $p['date']) {
				$same++;
				continue;
			}
			// what the scan itself would have chosen or the upload day: automatic values; anything else was typed by the user
			$auto = [Dates::documentDate($text, $today), date('Y-m-d', (int)$d['created']), null];
			if (!$force && !in_array($d['date'], $auto, true)) {
				$kept++;
				$output->writeln(sprintf('#%d  %s: %s was set by hand, kept (use --force to replace it with %s)', $d['id'], $d['original'], $d['date'], $p['date']));
				continue;
			}
			$output->writeln(sprintf('#%d  %s: %s -> %s  (%s)', $d['id'], $d['original'], $d['date'] ?? '–', $p['date'], $p['raw']));
			if ($dry) {
				$changed++;
				continue;
			}
			try {
				$r = $this->processor->update($uid, (int)$d['id'], ['date' => $p['date']]);
				$changed++;
				$output->writeln('      ' . ($r['path'] ?? ''));
			} catch (\Throwable $e) {
				$failed++;
				$output->writeln('<error>      ' . $e->getMessage() . '</error>');
			}
		}
		// payslips of two months share their template: with their own dates they are no copies of each other
		$freed = 0;
		$marked = array_filter($this->store->docs($uid, ['type' => 'payslip', 'status' => ['filed', 'review']], 5000), fn ($d) => !empty($d['dupOf']));
		usort($marked, fn ($a, $b) => $a['id'] <=> $b['id']);
		foreach ($marked as $d) {
			if ($dry) {
				$output->writeln(sprintf('#%d  %s: marked as a copy of #%d, would be checked again', $d['id'], $d['original'], $d['dupOf']));
				continue;
			}
			try {
				if ($this->processor->recheckDuplicate($uid, (int)$d['id'])) {
					$freed++;
					$output->writeln(sprintf('#%d  %s: no longer marked as a copy of #%d', $d['id'], $d['original'], $d['dupOf']));
				}
			} catch (\Throwable $e) {
				$failed++;
				$output->writeln('<error>      ' . $e->getMessage() . '</error>');
			}
		}
		$output->writeln(sprintf('%s: %d %s, %d already right, %d kept (set by hand), %d without a pay period, %d freed from a false copy mark, %d failed', $uid, $changed, $dry ? 'would change' : 'changed', $same, $kept, $none, $freed, $failed));
		return $failed > 0 ? 1 : 0;
	}
}
