<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Command;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Service\Ai;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Service\ToolBox;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

class Status extends Command {
	public function __construct(private ToolBox $tools, private Ai $ai, private Store $store, private Settings $settings) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('paperflow:status')->setDescription('Show the OCR tools Paperflow found and the documents of a user')
			->addArgument('user', InputArgument::OPTIONAL, 'user id');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$s = $this->tools->status();
		$output->writeln('level: ' . $s['level'] . ($s['canRun'] ? '' : ' (proc_open disabled)'));
		foreach ($s['tools'] as $n => $t) {
			$output->writeln(sprintf('  %-13s %s', $n, $t['path'] === null ? 'missing' : $t['path'] . ' ' . ($t['version'] ?? '')));
		}
		$output->writeln('  tesseract languages: ' . ($s['langs'] === [] ? '-' : implode(' ', $s['langs'])));
		$ai = $this->ai->status();
		$output->writeln('  Nextcloud AI: ocr=' . ($ai['ocr'] ?? '-') . ' text=' . ($ai['text'] ? 'yes' : 'no'));
		$uid = $input->getArgument('user');
		if ($uid !== null) {
			$docs = $this->store->docs((string)$uid, [], 5000);
			$by = [];
			foreach ($docs as $d) {
				$by[$d['status']] = ($by[$d['status']] ?? 0) + 1;
			}
			$output->writeln($uid . ': ' . count($docs) . ' documents ' . json_encode($by) . ', inbox ' . $this->settings->inbox((string)$uid));
		}
		return 0;
	}
}
