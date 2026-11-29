<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Command;

use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Reminders;
use OCA\Paperflow\Service\ReviewNotifier;
use OCA\Paperflow\Service\Settings;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

class Process extends Command {
	public function __construct(private Processor $processor, private Settings $settings, private ReviewNotifier $review, private Reminders $reminders) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('paperflow:process')
			->setDescription('Process the Paperflow inbox now (one user or all users of the app) and send due reminders')
			->addArgument('user', InputArgument::OPTIONAL, 'user id (default: all active users)')
			->addOption('limit', 'l', InputOption::VALUE_REQUIRED, 'max documents per user', '100')
			->addOption('remind', null, InputOption::VALUE_NONE, 'also send the deadline reminders that are due');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$uid = $input->getArgument('user');
		$users = $uid !== null ? [(string)$uid] : $this->settings->activeUsers();
		foreach ($users as $u) {
			if (!$this->settings->allowed($u)) {
				$output->writeln("<comment>$u: not allowed to use Paperflow</comment>");
				continue;
			}
			$r = $this->processor->processPending($u, (int)$input->getOption('limit'));
			$this->review->afterRun($u, $r['docs']);
			foreach ($r['docs'] as $d) {
				$output->writeln(sprintf('%s: %-7s %-10s %3d%%  %s  <- %s', $u, $d['status'], $d['type'], (int)round($d['confidence'] * 100), $d['path'], $d['original']));
			}
			$output->writeln(sprintf('%s: %d processed, %d waiting', $u, count($r['docs']), $r['remaining']));
		}
		if ($input->getOption('remind')) {
			$output->writeln('reminders sent: ' . $this->reminders->run());
		}
		return 0;
	}
}
