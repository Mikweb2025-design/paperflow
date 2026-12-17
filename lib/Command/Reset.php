<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Command;

use OCA\Paperflow\Domain\Reset as ResetRules;
use OCA\Paperflow\Service\Resets;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/** Factory reset of one user from the command line (the same code as the button in Settings). Without --yes it only shows what would go. */
class Reset extends Command {
	public function __construct(private Resets $resets) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('paperflow:reset')
			->setDescription('Start over for one user: forget everything Paperflow learned (optionally also settings and files)')
			->addArgument('user', InputArgument::REQUIRED, 'user id')
			->addOption('no-keep-settings', null, InputOption::VALUE_NONE, 'also delete settings, rules and mail accounts')
			->addOption('no-keep-files', null, InputOption::VALUE_NONE, 'also move the documents Paperflow knows of to the Nextcloud trash')
			->addOption('yes', null, InputOption::VALUE_NONE, 'really do it');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$uid = (string)$input->getArgument('user');
		$p = $this->resets->preview($uid);
		$output->writeln(sprintf('%s: %d documents (%d files), %d cases, %d rules, %d mail accounts, %d open links, %d calendar entries', $uid, $p['docs'], $p['files'], $p['cases'], $p['rules'], $p['mailAccounts'], $p['links'], $p['events']));
		if (!$input->getOption('yes')) {
			$output->writeln('Nothing was changed. Add --yes to do it.');
			return Command::SUCCESS;
		}
		$r = $this->resets->run($uid, [
			'keepSettings' => !$input->getOption('no-keep-settings'),
			'keepFiles' => !$input->getOption('no-keep-files'),
			'confirm' => ResetRules::TOKEN,
		]);
		$output->writeln(sprintf('Done: %d documents forgotten, files in the trash %d (missing %d, failed %d), settings %s.', $r['docs'], $r['files']['trashed'], $r['files']['missing'], $r['files']['failed'], $r['keepSettings'] ? 'kept' : 'deleted'));
		return Command::SUCCESS;
	}
}
