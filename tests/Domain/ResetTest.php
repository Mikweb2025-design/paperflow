<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Reset;
use OCA\Paperflow\Tests\TestCase;

class ResetTest extends TestCase {
	public function testOptionsKeepEverythingUnlessTheUserSaysNo(): void {
		$o = Reset::options([]);
		$this->assertTrue($o['keepSettings']);
		$this->assertTrue($o['keepFiles']);
		$this->assertFalse($o['confirmed']);
		$o = Reset::options(['keepSettings' => false, 'keepFiles' => 'false', 'confirm' => 'RESET']);
		$this->assertFalse($o['keepSettings']);
		$this->assertFalse($o['keepFiles']);
		$this->assertTrue($o['confirmed']);
		foreach (['0', 'no', 'off', 0, false] as $no) {
			$this->assertFalse(Reset::options(['keepFiles' => $no])['keepFiles'], 'value ' . var_export($no, true));
		}
		foreach (['1', 'yes', true, 1, 'garbage', null, []] as $yes) {
			$this->assertTrue(Reset::options(['keepFiles' => $yes])['keepFiles'], 'value ' . var_export($yes, true));
		}
	}

	public function testTheConfirmationWordIsRequired(): void {
		foreach ([[], ['confirm' => ''], ['confirm' => 'yes'], ['confirm' => 'RESETT'], ['confirm' => true], ['confirm' => ['RESET']], ['confirm' => 'RE SET']] as $in) {
			$this->assertFalse(Reset::options($in)['confirmed'], json_encode($in));
		}
		// case and surrounding blanks do not matter
		$this->assertTrue(Reset::options(['confirm' => '  reset '])['confirmed']);
	}

	public function testKeepingTheSettingsLeavesRulesAndMailAccounts(): void {
		$keep = Reset::tables(true);
		$this->assertContains('pf_docs', $keep);
		$this->assertContains('pf_cases', $keep);
		$this->assertContains('pf_memory', $keep);
		$this->assertNotContains('pf_rules', $keep);
		$this->assertNotContains('pf_mail_accounts', $keep);
		// the read position of a mail account stays, or old mails would be fetched again
		$this->assertNotContains('pf_mail_cursors', $keep);
		$this->assertNotContains('pf_mail_hashes', $keep);
		$all = Reset::tables(false);
		foreach (Reset::SETTING_TABLES as $t) {
			$this->assertContains($t, $all);
		}
		$this->assertCount(count(Reset::DATA_TABLES) + count(Reset::SETTING_TABLES), $all);
	}

	public function testUserValuesAreSplitIntoLearnedDataAndSettings(): void {
		$present = ['lang', 'inbox', 'name_pattern', 'autopilot', 'binder_notes', 'views', 'custom_types', 'savings', 'shares', 'cancellations', 'expenses', 'holds', 'brand_new_setting'];
		$dropKeep = Reset::keys($present, true);
		$this->assertSame(['savings', 'shares', 'cancellations', 'expenses', 'holds'], $dropKeep);
		foreach (['lang', 'inbox', 'name_pattern', 'autopilot', 'binder_notes', 'views', 'custom_types', 'brand_new_setting'] as $k) {
			$this->assertNotContains($k, $dropKeep, $k . ' is a setting and stays');
		}
		$this->assertSame($present, Reset::keys($present, false), 'without keeping the settings every value goes');
		$this->assertSame([], Reset::keys([], false));
	}

	public function testSharedSpacesSurviveAReset(): void {
		foreach (Reset::KEPT_TABLES as $t) {
			$this->assertFalse(Reset::allowedTable($t), $t);
		}
		$this->assertSame(['lang'], Reset::keys(['lang', 'space_folders'], false), 'the shared folders stay watched');
	}

	public function testOnlyTheTablesOfTheResetCanBeEmptied(): void {
		foreach (array_merge(Reset::DATA_TABLES, Reset::SETTING_TABLES) as $t) {
			$this->assertTrue(Reset::allowedTable($t), $t);
		}
		foreach (['oc_users', 'oc_filecache', 'pf_docs; drop table x', '', 'PF_DOCS', 'oc_pf_docs'] as $t) {
			$this->assertFalse(Reset::allowedTable($t), $t);
		}
	}

	public function testSummaryIsClampedAndKnowsWhenThereIsNothingToReset(): void {
		$this->assertTrue(Reset::summary([])['empty']);
		$s = Reset::summary(['docs' => 12, 'files' => -3, 'rules' => '4']);
		$this->assertSame(12, $s['docs']);
		$this->assertSame(0, $s['files']);
		$this->assertSame(4, $s['rules']);
		$this->assertFalse($s['empty']);
		$this->assertFalse(Reset::summary(['mailAccounts' => 1])['empty']);
	}

	public function testEveryTableThatTheAppCreatesIsCoveredByTheReset(): void {
		$tables = [];
		foreach (glob(dirname(__DIR__, 2) . '/lib/Migration/*.php') as $f) {
			if (preg_match_all("/createTable\('(pf_[a-z_]+)'\)/", (string)file_get_contents($f), $m)) {
				array_push($tables, ...$m[1]);
			}
		}
		$this->assertTrue(count($tables) >= 15, 'the migrations were read');
		foreach (array_unique($tables) as $t) {
			$this->assertTrue(Reset::allowedTable($t) || in_array($t, Reset::KEPT_TABLES, true), $t . ' is a table of the app: add it to Domain\\Reset, or the reset leaves data behind');
		}
	}

	/** issue #35: only folders Paperflow made, deepest first, never inboxes or shared spaces */
	public function testFoldersThatMayGo(): void {
		$made = ['/Paperflow/Archive', '/Paperflow/Archive/2026', '/Paperflow/Archive/2026/Rechnung', '/Paperflow/Inbox', '/Scans', '/Familie/Archiv', '/Familie2/x', '/', '/a/../b', '/Paperflow/Archive/2026'];
		$this->assertSame(['Paperflow/Archive/2026/Rechnung', 'Paperflow/Archive/2026', 'Familie2/x', 'Paperflow/Archive'], Reset::folders($made, ['Paperflow/Inbox', 'Scans', 'Familie/Inbox'], ['Familie']));
		$this->assertSame([], Reset::folders([], [], []));
	}

	public function testArchiveFoldersOfTheDocuments(): void {
		$p = ['/Paperflow/Archive/2026/Rechnung/a.pdf', '/Paperflow/Archive/b.pdf', '/Paperflow/Inbox/c.pdf', '/Paperflow/Archive2/x/d.pdf', ''];
		$this->assertSame(['Paperflow/Archive/2026/Rechnung', 'Paperflow/Archive/2026'], Reset::archiveFolders($p, 'Paperflow/Archive/{year}/{type}'));
		$this->assertSame([], Reset::archiveFolders($p, '{year}/{type}'), 'no fixed part: too close to the own folders of the user');
		$this->assertSame([], Reset::archiveFolders($p, 'Paperflow/Archive/2026/Rechnung'));
	}
}
