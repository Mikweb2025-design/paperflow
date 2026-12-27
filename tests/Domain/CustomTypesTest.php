<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\BulkPlan;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Domain\SavedView;
use OCA\Paperflow\Domain\Stats;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Tests\TestCase;

class CustomTypesTest extends TestCase {
	private function add(array $list, array $in, int $seq = 0): array {
		[$e, $bad] = CustomTypes::build($in, $list, null, $seq);
		$this->assertSame([], $bad, json_encode($in));
		return CustomTypes::replace($list, $e);
	}

	public function testBuiltInTypesAreUnchanged(): void {
		$this->assertCount(11, DocTypes::ALL);
		$this->assertTrue(DocTypes::valid('invoice'));
		$this->assertFalse(DocTypes::valid('c1'));
	}

	public function testAddValidatesAndSanitizes(): void {
		[$e, $bad] = CustomTypes::build(['label' => "  <b>Identität</b> <script>alert(1)</script>\n und Familie  ", 'color' => '#2563EB', 'keywords' => ' Geburtsurkunde, HEIRATSURKUNDE ,geburtsurkunde, ,Meldebescheinigung'], [], null, 0);
		$this->assertSame([], $bad);
		$this->assertSame('c1', $e['key']);
		$this->assertFalse(str_contains($e['label'], '<') || str_contains($e['label'], '>'), $e['label']);
		$this->assertSame('#2563eb', $e['color']);
		$this->assertSame(['geburtsurkunde', 'heiratsurkunde', 'meldebescheinigung'], $e['keywords'], 'lowercase, unique');
		$this->assertFalse($e['spending']);
		foreach ([['label' => ''], ['label' => '   '], ['label' => '<i></i>'], ['label' => str_repeat('x', 41)], ['label' => ['a']], ['label' => 'Ok', 'color' => '#ff0000'], ['label' => 'Ok', 'color' => 'red'],
			['label' => 'Ok', 'keywords' => [['x']]], ['label' => 'Ok', 'keywords' => implode(',', array_map(fn ($i) => 'kw' . $i, range(1, 25)))], ['label' => 'Ok', 'keywords' => 'a'], ['label' => 'Ok', 'keywords' => str_repeat('k', 41)], ['label' => 'Ok', 'spending' => 'maybe']] as $in) {
			$this->assertNull(CustomTypes::build($in, [], null, 0)[0], json_encode($in));
		}
		$this->assertSame(40, mb_strlen(CustomTypes::build(['label' => str_repeat('é', 40)], [], null)[0]['label']));
		$this->assertSame('label', CustomTypes::build(['label' => str_repeat('é', 41)], [])[1][0]);
	}

	public function testLabelsMustBeUnique(): void {
		$list = $this->add([], ['label' => 'Abitazione']);
		$this->assertSame(['label_taken'], CustomTypes::build(['label' => ' abitazione '], $list)[1]);
		foreach (['Rechnung', 'fattura', 'Invoices', 'Other', 'Sonstiges', 'Estratto conto'] as $builtin) {
			$this->assertSame(['label_taken'], CustomTypes::build(['label' => $builtin], [])[1], $builtin);
		}
		// editing keeps its own label
		$this->assertSame([], CustomTypes::build(['label' => 'Abitazione', 'color' => CustomTypes::PALETTE[2]], $list, 'c1')[1]);
	}

	public function testKeysAreProgressiveAndNeverReused(): void {
		$list = $this->add([], ['label' => 'A']);
		$list = $this->add($list, ['label' => 'B']);
		$this->assertSame(['c1', 'c2'], CustomTypes::keys($list));
		$list = CustomTypes::remove($list, 'c2');
		// the caller keeps the counter: c2 was handed out, so the next one is c3
		$this->assertSame('c3', CustomTypes::build(['label' => 'C'], $list, null, 2)[0]['key']);
		$this->assertSame('c2', CustomTypes::build(['label' => 'C'], $list, null, 0)[0]['key'], 'without a counter the next free number is used');
		$this->assertTrue(strlen('c999999') <= 16);
		$this->assertTrue(CustomTypes::keyShape('c12') && !CustomTypes::keyShape('c0') && !CustomTypes::keyShape('c') && !CustomTypes::keyShape('c1x') && !CustomTypes::keyShape('invoice') && !CustomTypes::keyShape('c01'));
	}

	public function testAtMostTwentyTypes(): void {
		$list = [];
		for ($i = 1; $i <= 20; $i++) {
			$list = $this->add($list, ['label' => 'Tipo ' . $i]);
		}
		$this->assertCount(20, $list);
		$this->assertSame(['limit'], CustomTypes::build(['label' => 'Uno di troppo'], $list)[1]);
		// editing is still possible at the limit
		$this->assertSame([], CustomTypes::build(['label' => 'Tipo 1 bis'], $list, 'c1')[1]);
		$this->assertSame(['key'], CustomTypes::build(['label' => 'X'], $list, 'c99')[1]);
		$many = [];
		for ($i = 1; $i <= 30; $i++) {
			$many[] = ['key' => 'c' . $i, 'label' => 'T' . $i, 'color' => CustomTypes::PALETTE[0], 'keywords' => []];
		}
		$this->assertCount(20, CustomTypes::normalize($many), 'stored data is capped too');
	}

	public function testNormalizeDropsGarbageFromTheStoredSetting(): void {
		$n = CustomTypes::normalize([['key' => 'c1', 'label' => '<u>Casa</u>', 'color' => 'url(x)', 'keywords' => ['Affitto', 5], 'spending' => 'yes'], ['key' => 'invoice', 'label' => 'x'], ['key' => 'c1', 'label' => 'dup'], 'junk', ['key' => 'c2', 'label' => ''], ['key' => 'c3', 'label' => 'Ok']]);
		$this->assertSame(['c1', 'c3'], CustomTypes::keys($n));
		$this->assertSame('Casa', $n[0]['label']);
		$this->assertSame(CustomTypes::PALETTE[0], $n[0]['color']);
		$this->assertFalse($n[0]['spending'], 'only a real true counts');
		$this->assertSame([], CustomTypes::normalize('nonsense'));
	}

	public function testResolveLabelAndColorOfUnknownTypes(): void {
		$list = $this->add([], ['label' => 'Abitazione', 'color' => '#0f766e']);
		$this->assertTrue(CustomTypes::valid('c1', $list));
		$this->assertFalse(CustomTypes::valid('c2', $list));
		$this->assertSame('c1', CustomTypes::resolve('c1', $list));
		$this->assertSame('other', CustomTypes::resolve('c2', $list), 'a deleted type behaves like other');
		$this->assertSame('other', CustomTypes::resolve('c1', []), 'another user has no c1');
		$this->assertSame('Abitazione', CustomTypes::label('c1', $list, 'de'));
		$this->assertSame('Abitazione', CustomTypes::label('c1', $list, 'en', true));
		$this->assertSame('Dokument', CustomTypes::label('c1', [], 'de'));
		$this->assertSame('Rechnung', CustomTypes::label('invoice', $list, 'de'));
		$this->assertSame('#0f766e', CustomTypes::color('c1', $list));
		$this->assertSame(DocTypes::COLORS['other'], CustomTypes::color('c9', $list));
		$this->assertSame(DocTypes::COLORS['invoice'], CustomTypes::color('invoice', $list));
		$this->assertCount(12, CustomTypes::all($list));
	}

	public function testSpendingOnlyWhenTheBoxIsTicked(): void {
		$list = $this->add([], ['label' => 'Affitto']);
		$this->assertSame(DocTypes::SPENDING, CustomTypes::spendingTypes($list));
		$list = $this->add($list, ['label' => 'Spese', 'spending' => true]);
		$this->assertSame(array_merge(DocTypes::SPENDING, ['c2']), CustomTypes::spendingTypes($list));
		$docs = [['id' => 1, 'type' => 'c1', 'amount' => 1000, 'currency' => 'EUR', 'date' => '2026-12-01', 'status' => 'filed', 'correspondent' => 'A'],
			['id' => 2, 'type' => 'c2', 'amount' => 2500, 'currency' => 'EUR', 'date' => '2026-12-02', 'status' => 'filed', 'correspondent' => 'A']];
		$this->assertSame(0, Stats::overview($docs, '2026-12-15')['totals']['spentYear']);
		$this->assertSame(2500, Stats::overview($docs, '2026-12-15', 12, CustomTypes::spendingTypes($list))['totals']['spentYear']);
	}

	private function text(string $body): string {
		return "Hausverwaltung Muster GmbH\nNebenkostenabrechnung 2025\n" . $body . "\nBitte prüfen Sie die Abrechnung der Betriebskosten für Ihre Wohnung.";
	}

	public function testOwnKeywordsClassifyAndStayWithTheirOwner(): void {
		$alice = $this->add([], ['label' => 'Abitazione', 'keywords' => 'nebenkostenabrechnung, hausverwaltung']);
		$bob = $this->add([], ['label' => 'Auto', 'keywords' => 'kfz-steuer, tüv']);
		$t = $this->text('Anteil Heizkosten 320,00 EUR');
		$a = Analyzer::analyze($t, 'scan.pdf', ['customTypes' => $alice, 'today' => '2026-12-01']);
		$this->assertSame('c1', $a['type']);
		$this->assertTrue($a['typeConfidence'] > 0.5, (string)$a['typeConfidence']);
		$b = Analyzer::analyze($t, 'scan.pdf', ['customTypes' => $bob, 'today' => '2026-12-01']);
		$this->assertSame('other', $b['type'], 'the keywords of another user do not apply');
		$none = Analyzer::analyze($t, 'scan.pdf', ['today' => '2026-12-01']);
		$this->assertTrue($none['type'] !== 'c1');
		$tuv = Analyzer::analyze("TÜV Süd Prüfbericht\nKFZ-Steuer Bescheid zur Hauptuntersuchung des Fahrzeugs, TÜV Plakette gültig bis 2027", 'x.pdf', ['customTypes' => $bob, 'today' => '2026-12-01']);
		$this->assertSame('c1', $tuv['type'], 'ids are per user: Bob has c1 = Auto');
	}

	public function testBuiltInKeywordsStillWinWhenTheyAreStronger(): void {
		$list = $this->add([], ['label' => 'Fatture amiche', 'keywords' => 'amico']);
		$a = Analyzer::analyze("Rechnung\nRechnungsnummer 2026-77\nRechnungsdatum 01.12.2026\nBetrag 99,00 EUR\nZahlbar bis 15.12.2026 mit freundlichen Grüßen Ihr Amico", 'r.pdf', ['customTypes' => $list, 'today' => '2026-12-01']);
		$this->assertSame('invoice', $a['type']);
	}

	public function testDeletedTypeInTheLearnedModelIsIgnored(): void {
		$list = $this->add([], ['label' => 'Abitazione', 'keywords' => 'hausverwaltung']);
		$t = $this->text('x');
		$model = ['v' => 1, 'labels' => ['c1' => ['docs' => 5, 'total' => 20, 'tokens' => ['hausverwaltung' => 5, 'betriebskosten' => 5, 'wohnung' => 5]], 'invoice' => ['docs' => 5, 'total' => 20, 'tokens' => ['rechnung' => 9]]]];
		$withIt = Analyzer::analyze($t, 'a.pdf', ['customTypes' => $list, 'typeModel' => $model, 'today' => '2026-12-01']);
		$this->assertSame('c1', $withIt['type']);
		$gone = Analyzer::analyze($t, 'a.pdf', ['typeModel' => $model, 'today' => '2026-12-01']);
		$this->assertTrue($gone['type'] !== 'c1', 'the type was deleted: the model cannot bring it back');
		$this->assertTrue(CustomTypes::valid($gone['type'], []));
	}

	public function testSubcategoryValidation(): void {
		foreach ([['Persona o evento', 'Persona o evento'], ['  Anno   2026 ', 'Anno 2026'], [str_repeat('é', 60), str_repeat('é', 60)], ['Apartment 3B (2026)', 'Apartment 3B (2026)'], ['KFZ & Co.', 'KFZ & Co.']] as [$in, $out]) {
			$this->assertSame([$out, true], CustomTypes::cleanSubcategory($in), $in);
		}
		foreach ([null, '', '   '] as $empty) {
			$this->assertSame([null, true], CustomTypes::cleanSubcategory($empty));
		}
		foreach ([str_repeat('x', 61), 'a/b', '../x', 'a\\b', "a\nb", "a\x00b", '<b>x</b>', '...', '.', ['a'], true, 1.5, "tab\there", "x\u{2028}y"] as $bad) {
			$this->assertSame([null, false], CustomTypes::cleanSubcategory($bad), json_encode($bad));
		}
		$this->assertSame(['2026', true], CustomTypes::cleanSubcategory(2026));
	}

	public function testSubcategorySuggestionsPerTypeByFrequency(): void {
		$docs = [];
		foreach (['Haftpflicht', 'haftpflicht', 'Kasko', 'Haftpflicht', 'Rechtsschutz', 'Kasko', 'Haftpflicht'] as $s) {
			$docs[] = ['type' => 'insurance', 'subcategory' => $s];
		}
		$docs[] = ['type' => 'bank', 'fields' => ['subcategory' => 'Giro']];
		$docs[] = ['type' => 'bank', 'subcategory' => null];
		$docs[] = ['type' => 'bank', 'subcategory' => ''];
		$sug = CustomTypes::suggestions($docs);
		$this->assertSame(['Haftpflicht', 'Kasko', 'Rechtsschutz'], $sug['insurance']);
		$this->assertSame(['Giro'], $sug['bank']);
		$many = [];
		for ($i = 0; $i < 80; $i++) {
			$many[] = ['type' => 'letter', 'subcategory' => 'S' . $i];
		}
		$this->assertCount(50, CustomTypes::suggestions($many)['letter']);
	}

	public function testRulesAcceptOwnTypesAndSubcategory(): void {
		$list = $this->add([], ['label' => 'Abitazione']);
		$rule = ['conditions' => [['field' => 'correspondent', 'op' => 'contains', 'value' => 'Hausverwaltung']], 'actions' => [['action' => 'type', 'value' => 'c1'], ['action' => 'subcategory', 'value' => ' Appartamento 2026 ']]];
		$r = Rules::sanitize($rule, $list);
		$this->assertSame([['action' => 'type', 'value' => 'c1'], ['action' => 'subcategory', 'value' => 'Appartamento 2026']], $r['actions']);
		$only = Rules::sanitize(['conditions' => $rule['conditions'], 'actions' => [['action' => 'type', 'value' => 'c1']]], []);
		$this->assertNull($only, 'c1 is not a type of this user');
		$r2 = Rules::sanitize($rule);
		$this->assertSame([['action' => 'subcategory', 'value' => 'Appartamento 2026']], $r2['actions']);
		$bad = Rules::sanitize(['conditions' => $rule['conditions'], 'actions' => [['action' => 'subcategory', 'value' => 'a/b'], ['action' => 'subcategory', 'value' => ''], ['action' => 'subcategory', 'value' => str_repeat('x', 61)]]], $list);
		$this->assertNull($bad);
		$out = Rules::apply([$r + ['id' => 7]], ['correspondent' => 'Hausverwaltung Muster', 'type' => 'other']);
		$this->assertSame('c1', $out['type']);
		$this->assertSame('Appartamento 2026', $out['subcategory']);
		$this->assertNull(Rules::apply([], [])['subcategory']);
		// a condition on the subcategory sees what an earlier rule set
		$second = Rules::sanitize(['conditions' => [['field' => 'subcategory', 'op' => 'is', 'value' => 'Appartamento 2026']], 'actions' => [['action' => 'tag', 'value' => 'Casa']]], $list);
		$this->assertSame(['Casa'], Rules::apply([$r + ['id' => 1], $second + ['id' => 2]], ['correspondent' => 'Hausverwaltung Muster'])['tags']);
		$cond = Rules::sanitize(['conditions' => [['field' => 'type', 'op' => 'is', 'value' => 'c1']], 'actions' => [['action' => 'review']]], $list);
		$this->assertTrue(Rules::matches($cond, ['type' => 'c1']));
		$this->assertFalse(Rules::matches($cond, ['type' => 'invoice']));
	}

	public function testDeletingATypeRemovesOrTrimsItsRules(): void {
		$rules = [
			['id' => 1, 'conditions' => [['field' => 'type', 'op' => 'is', 'value' => 'c1']], 'actions' => [['action' => 'tag', 'value' => 'X']]],
			['id' => 2, 'conditions' => [['field' => 'text', 'op' => 'contains', 'value' => 'a']], 'actions' => [['action' => 'type', 'value' => 'c1']]],
			['id' => 3, 'conditions' => [['field' => 'text', 'op' => 'contains', 'value' => 'a']], 'actions' => [['action' => 'type', 'value' => 'c1'], ['action' => 'tag', 'value' => 'Y']]],
			['id' => 4, 'conditions' => [['field' => 'text', 'op' => 'contains', 'value' => 'a']], 'actions' => [['action' => 'type', 'value' => 'c2']]],
		];
		$p = CustomTypes::purgeRules($rules, 'c1');
		$this->assertSame([1, 2], $p['delete']);
		$this->assertCount(1, $p['update']);
		$this->assertSame(3, $p['update'][0]['id']);
		$this->assertSame([['action' => 'tag', 'value' => 'Y']], $p['update'][0]['actions']);
	}

	public function testBulkPlanSetTypeAndSubcategory(): void {
		$docs = [['id' => 1, 'fileId' => 1, 'name' => 'a.pdf', 'path' => '/Archive/a.pdf', 'status' => 'filed', 'type' => 'other', 'subcategory' => null, 'tags' => []],
			['id' => 2, 'fileId' => 2, 'name' => 'b.pdf', 'path' => '/Archive/b.pdf', 'status' => 'filed', 'type' => 'c1', 'subcategory' => 'Haus', 'tags' => []]];
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'c1', 'ids' => [1]]], $docs, ['customTypes' => ['c1']]);
		$this->assertSame('c1', $p['items'][0]['changes'][0]['after']);
		$p = BulkPlan::plan([['op' => 'set_type', 'type' => 'c1', 'ids' => [1]]], $docs);
		$this->assertSame('invalid_type', $p['opErrors'][0]['code'], 'someone else’s key is not valid for this user');
		$p = BulkPlan::plan([['op' => 'set_subcategory', 'subcategory' => ' Wohnung 2026 ']], $docs);
		$this->assertTrue($p['ok'] && $p['opErrors'] === []);
		$this->assertSame(['op' => 'set_subcategory', 'before' => null, 'after' => 'Wohnung 2026'], $p['items'][0]['changes'][0]);
		$this->assertSame(['op' => 'set_subcategory', 'before' => 'Haus', 'after' => 'Wohnung 2026'], $p['items'][1]['changes'][0]);
		$this->assertSame(['op' => 'fields', 'docId' => 1, 'before' => ['subcategory' => null], 'after' => ['subcategory' => 'Wohnung 2026']], $p['undo']['entries'][0]);
		$sim = BulkPlan::simulate($docs, $p['items']);
		$this->assertSame('Wohnung 2026', $sim[0]['subcategory']);
		$back = BulkPlan::applySteps($sim, BulkPlan::inverse($p['undo'], fn () => true)['steps']);
		$this->assertNull($back[0]['subcategory']);
		$this->assertSame('Haus', $back[1]['subcategory']);
		// clearing
		$p = BulkPlan::plan([['op' => 'set_subcategory', 'subcategory' => '']], $docs);
		$this->assertTrue($p['items'][0]['noop']);
		$this->assertSame(['op' => 'set_subcategory', 'before' => 'Haus', 'after' => null], $p['items'][1]['changes'][0]);
		foreach (['a/b', str_repeat('x', 61), '<i>', "a\nb"] as $bad) {
			$p = BulkPlan::plan([['op' => 'set_subcategory', 'subcategory' => $bad]], $docs);
			$this->assertSame('invalid_subcategory', $p['opErrors'][0]['code'], json_encode($bad));
		}
	}

	public function testFolderNameOptionalAndValidated(): void {
		// not set / empty / blank: no key stored, old behaviour
		$a = CustomTypes::build(['label' => 'Anleitung'], [])[0];
		$this->assertFalse(array_key_exists('folder', $a));
		foreach (['', '   ', null, '<i></i>'] as $empty) {
			[$e, $bad] = CustomTypes::build(['label' => 'Anleitung', 'folder' => $empty], []);
			$this->assertSame([], $bad, json_encode($empty));
			$this->assertFalse(array_key_exists('folder', $e));
		}
		// set: cleaned like the label
		[$e, $bad] = CustomTypes::build(['label' => 'Anleitung', 'folder' => "  <b>Anleitungen</b>\n  neu "], []);
		$this->assertSame([], $bad);
		$this->assertSame('Anleitungen neu', $e['folder']);
		$this->assertSame(40, mb_strlen(CustomTypes::build(['label' => 'A', 'folder' => str_repeat('é', 40)], [])[0]['folder']));
		// invalid: too long, slashes, traversal, only dots, wrong type
		foreach ([str_repeat('x', 41), 'a/b', 'a\\b', '..', '.', '...', '../..', '../../etc', ['x'], 5] as $badFolder) {
			$this->assertSame(['folder'], CustomTypes::build(['label' => 'Anleitung', 'folder' => $badFolder], [])[1], json_encode($badFolder));
		}
		// edit: keeps the folder when the field is absent, changes and clears it
		$list = CustomTypes::replace([], $e);
		$this->assertSame('Anleitungen neu', CustomTypes::build(['label' => 'Anleitung'], $list, 'c1')[0]['folder']);
		$this->assertSame('Manuals', CustomTypes::build(['label' => 'Anleitung', 'folder' => 'Manuals'], $list, 'c1')[0]['folder']);
		$this->assertFalse(array_key_exists('folder', CustomTypes::build(['label' => 'Anleitung', 'folder' => ''], $list, 'c1')[0]));
		// stored data: types saved before the field exists keep working, bad stored folders are dropped
		$n = CustomTypes::normalize([['key' => 'c1', 'label' => 'Alt', 'color' => '#2563eb', 'keywords' => []], ['key' => 'c2', 'label' => 'Neu', 'folder' => 'Neue', 'color' => '#2563eb'], ['key' => 'c3', 'label' => 'Evil', 'folder' => '../../x'], ['key' => 'c4', 'label' => 'Num', 'folder' => 7]]);
		$this->assertFalse(array_key_exists('folder', $n[0]));
		$this->assertSame('Neue', $n[1]['folder']);
		$this->assertFalse(array_key_exists('folder', $n[2]));
		$this->assertFalse(array_key_exists('folder', $n[3]));
		$this->assertSame('Alt', CustomTypes::folderName('c1', $n), 'no folder name: the label');
		$this->assertSame('Neue', CustomTypes::folderName('c2', $n));
		$this->assertSame('', CustomTypes::folderName('invoice', $n), 'built-in type: Pattern uses its plural');
		$this->assertSame('', CustomTypes::folderName('c9', $n));
	}

	/** the same expected values are asserted by tests/frontend/types.test.js for PF.pattern */
	public function testFolderNameInPatterns(): void {
		$base = ['type' => 'c1', 'typeLabel' => 'Anleitung', 'date' => '2026-03-04', 'correspondent' => 'Youtube'];
		$with = $base + ['typeFolder' => 'Anleitungen'];
		$this->assertSame('Archiv/2026/Anleitung', Pattern::folder('Archiv/{year}/{type}', $base, 'de'), 'without a folder name: the label (as before)');
		$this->assertSame('Archiv/2026/Anleitungen', Pattern::folder('Archiv/{year}/{type}', $with, 'de'));
		$this->assertSame('2026-03-04 Youtube Anleitung.pdf', Pattern::fileName('{date} {correspondent} {type}', $with, 'de', 'pdf'), 'file names keep the singular name, like the built-in types');
		$this->assertSame('Paperflow/Archive/2026/Anleitungen', Pattern::folder(Pattern::DEFAULT_FOLDER, $with, 'en'));
		$evil = ['typeFolder' => '../../etc', 'typeLabel' => 'X'] + $base;
		$this->assertSame('Archiv/2026/etc', Pattern::folder('Archiv/{year}/{type}', $evil, 'de'), 'a folder name can never climb out');
		// a built-in type has one name, in folders too (issue #36)
		$this->assertSame('Archiv/2026/Rechnung', Pattern::folder('Archiv/{year}/{type}', ['type' => 'invoice', 'date' => '2026-03-04'], 'de'));
	}

	public function testChangingTheFolderNameBreaksNothing(): void {
		$list = $this->add([], ['label' => 'Anleitung', 'folder' => 'Anleitungen']);
		$changed = CustomTypes::build(['label' => 'Anleitung', 'folder' => 'Manuals'], $list, 'c1')[0];
		$this->assertSame('c1', $changed['key'], 'same key: documents keep their type');
		$list = CustomTypes::replace($list, $changed);
		$this->assertCount(1, $list);
		$this->assertSame('Manuals', CustomTypes::folderName('c1', $list));
		$this->assertSame('Anleitung', CustomTypes::label('c1', $list, 'de'), 'the label stays for display');
	}

	public function testFilingNameAndFolderUseTheOwnTypeName(): void {
		$doc = ['type' => 'c1', 'typeLabel' => 'Abitazione', 'date' => '2026-03-04', 'correspondent' => 'Hausverwaltung', 'subcategory' => 'Appartamento 2026', 'original' => 'scan.pdf'];
		$this->assertSame('Paperflow/Archive/2026/Abitazione', Pattern::folder(Pattern::DEFAULT_FOLDER, $doc, 'it'));
		$this->assertSame('2026-03-04 Hausverwaltung Abitazione.pdf', Pattern::fileName(Pattern::DEFAULT_NAME, $doc, 'de', 'pdf'));
		$evil = ['type' => 'c1', 'typeLabel' => '../../etc/passwd', 'date' => '2026-03-04'];
		$this->assertSame('Paperflow/Archive/2026/etc passwd', Pattern::folder(Pattern::DEFAULT_FOLDER, $evil, 'it'), 'the label can never leave the archive');
		$orphan = ['type' => 'c1', 'date' => '2026-03-04'];
		$this->assertSame('Paperflow/Archive/2026/Documento', Pattern::folder(Pattern::DEFAULT_FOLDER, $orphan, 'it'), 'a type without a label is other');
	}

	public function testDocumentFieldsAcceptOwnTypesAndSubcategory(): void {
		[$v, $bad] = Processor::cleanFields(['type' => 'c3', 'subcategory' => '  Persona  o evento '], ['c3']);
		$this->assertSame([], $bad);
		$this->assertSame(['type' => 'c3', 'subcategory' => 'Persona o evento'], $v);
		[$v, $bad] = Processor::cleanFields(['type' => 'c3']);
		$this->assertSame(['type'], $bad, 'unknown for this user');
		[$v, $bad] = Processor::cleanFields(['subcategory' => 'a/b', 'type' => 'invoice']);
		$this->assertSame(['subcategory'], $bad);
		[$v] = Processor::cleanFields(['subcategory' => '']);
		$this->assertSame(['subcategory' => null], $v);
		$this->assertSame(['subcategory'], Processor::cleanFields(['subcategory' => ['x']])[1]);
		$this->assertSame(['type'], Processor::cleanFields(['type' => ['c3']], ['c3'])[1]);
	}

	public function testSubcategoryIsStoredInTheJsonFields(): void {
		$row = ['id' => 5, 'file_id' => 9, 'name' => 'a.pdf', 'path' => '/a.pdf', 'original' => 'a.pdf', 'mime' => 'application/pdf', 'size' => 1, 'status' => 'filed', 'type' => 'c1', 'correspondent' => null, 'doc_date' => null,
			'amount' => null, 'currency' => null, 'invoice_no' => null, 'iban' => null, 'due_date' => null, 'due_kind' => null, 'paid' => 0, 'tags' => '[]', 'fields' => '{"title":"x","subcategory":"Haus"}',
			'confidence' => 0, 'engine' => '', 'pages' => 1, 'created' => 1, 'updated' => 1, 'filed_at' => null, 'reminded' => null, 'cal_uri' => null, 'error' => null];
		$this->assertSame('Haus', Store::doc($row)['subcategory']);
		$row['fields'] = '{"title":"x"}';
		$this->assertNull(Store::doc($row)['subcategory']);
		$this->assertSame('c1', Store::doc($row)['type']);
	}

	public function testSavedViewsKeepOwnTypesAndSubcategories(): void {
		$r = SavedView::normalize(['name' => 'Casa', 'filters' => ['types' => ['c3', 'invoice', 'weird'], 'subcategories' => [' Appartamento ', 'a/b']]]);
		$f = $r['view']['filters'];
		$this->assertSame(['c3', 'invoice'], $f['types']);
		$this->assertSame(['Appartamento'], $f['subcategories']);
		$this->assertSame('Appartamento', SavedView::toQuery($r['view'])['subcategory']);
	}
}
