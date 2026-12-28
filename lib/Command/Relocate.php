<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Command;

use OCA\Paperflow\Service\Processor;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/** Moves one user's filed documents into the current folder structure (the button in Settings, for big archives). Without --yes it only shows what would move. */
class Relocate extends Command {
	public function __construct(private Processor $processor) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('paperflow:relocate')
			->setDescription('Move filed documents into the current folder structure')
			->addArgument('user', InputArgument::REQUIRED, 'user id')
			->addOption('yes', null, InputOption::VALUE_NONE, 'really do it');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$uid = (string)$input->getArgument('user');
		$p = $this->processor->relocatePreview($uid);
		$output->writeln(sprintf('%s: %d documents are not where the folder pattern puts them', $uid, $p['count']));
		foreach ($p['sample'] as $s) {
			$output->writeln('  ' . $s['from'] . ' -> ' . $s['to']);
		}
		if (!$input->getOption('yes')) {
			$output->writeln('Nothing was changed. Add --yes to do it.');
			return Command::SUCCESS;
		}
		$moved = 0;
		do {
			$r = $this->processor->relocate($uid);
			$moved += $r['moved'];
		} while ($r['left'] > 0 && $r['moved'] > 0);
		$output->writeln(sprintf('Done: %d moved, %d failed.', $moved, $r['failed']));
		return $r['failed'] > 0 ? Command::FAILURE : Command::SUCCESS;
	}
}
