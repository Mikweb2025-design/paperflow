<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CaseScoring;
use OCA\Paperflow\Domain\CaseTemplates;
use OCA\Paperflow\Tests\TestCase;

class CaseScoringTest extends TestCase {
	private function doc(int $id, string $type, string $who, string $date, string $title = '', string $text = '', ?int $amount = null): array {
		return ['id' => $id, 'type' => $type, 'baseType' => $type, 'correspondent' => $who, 'date' => $date, 'title' => $title, 'name' => $title . '.pdf', 'text' => $text, 'amount' => $amount, 'tags' => []];
	}

	private function items(): array {
		$items = [];
		foreach (CaseTemplates::build('moving', 'de', '2027-03-01') as $n => $i) {
			$items[] = ['id' => 100 + $n, 'kind' => $i['kind'], 'label' => $i['label'], 'type' => $i['type'], 'keywords' => $i['keywords'], 'amount' => null, 'docId' => null];
		}
		return $items;
	}

	public function testTypeKeywordAndDateScoreHigh(): void {
		$item = ['label' => 'Miet- oder Kaufvertrag der neuen Wohnung', 'type' => 'contract', 'keywords' => 'mietvertrag,kaufvertrag,lease'];
		$lease = $this->doc(1, 'contract', 'Hausverwaltung Mertens', '2027-02-10', 'Mietvertrag Seestrasse 4');
		$s = CaseScoring::score($item, $lease, ['start' => '2027-03-01']);
		$this->assertTrue($s['score'] >= CaseScoring::HIGH, 'score ' . $s['score']);
		$this->assertTrue(in_array('type', $s['reasons'], true) && in_array('keyword', $s['reasons'], true) && in_array('date', $s['reasons'], true));
		$this->assertSame('high', CaseScoring::confidence($s['score']));
	}

	public function testWrongTypeWithoutKeywordsIsNeverProposed(): void {
		$item = ['label' => 'Insurance policy', 'type' => 'insurance', 'keywords' => 'police,policy'];
		$d = $this->doc(2, 'invoice', 'Bauhaus', '2027-03-02', 'Rechnung Farbe');
		$this->assertSame(0, CaseScoring::score($item, $d, ['start' => '2027-03-01'])['score']);
		// a sender that is known in the case is no evidence on its own
		$this->assertSame(0, CaseScoring::score($item, $d, ['start' => '2027-03-01', 'senders' => ['Bauhaus']])['score']);
	}

	public function testDatesOutsideTheWindowLowerTheScore(): void {
		$item = ['label' => 'Repair invoice', 'type' => 'invoice', 'keywords' => 'reparatur,repair'];
		$near = CaseScoring::score($item, $this->doc(3, 'invoice', 'Werkstatt', '2027-02-01', 'Reparatur'), ['start' => '2027-03-01']);
		$far = CaseScoring::score($item, $this->doc(4, 'invoice', 'Werkstatt', '2022-02-01', 'Reparatur'), ['start' => '2027-03-01']);
		$none = CaseScoring::score($item, $this->doc(5, 'invoice', 'Werkstatt', '2027-02-01', 'Reparatur'), []);
		$this->assertTrue($near['score'] > $far['score'] + 20, $near['score'] . ' vs ' . $far['score']);
		$this->assertTrue($near['score'] > $none['score']);
		$this->assertTrue($far['score'] < CaseScoring::MIN + 25);
	}

	public function testExpectedAmount(): void {
		$item = ['label' => 'Deposit', 'type' => 'bank', 'keywords' => 'kaution', 'amount' => 150000];
		$exact = CaseScoring::score($item, $this->doc(6, 'bank', 'Sparkasse', '2027-03-01', 'Kaution', '', 150000), ['start' => '2027-03-01']);
		$close = CaseScoring::score($item, $this->doc(7, 'bank', 'Sparkasse', '2027-03-01', 'Kaution', '', 160000), ['start' => '2027-03-01']);
		$other = CaseScoring::score($item, $this->doc(8, 'bank', 'Sparkasse', '2027-03-01', 'Kaution', '', 9900), ['start' => '2027-03-01']);
		$this->assertTrue($exact['score'] > $close['score'] && $close['score'] > $other['score']);
		$this->assertTrue(in_array('amount', $exact['reasons'], true) && !in_array('amount', $other['reasons'], true));
		// the amount alone is evidence enough to propose
		$byAmount = CaseScoring::score(['label' => 'x', 'type' => 'receipt', 'keywords' => '', 'amount' => 4200], $this->doc(9, 'invoice', 'Foo', '2027-03-01', 'zzz', '', 4200), ['start' => '2027-03-01']);
		$this->assertTrue($byAmount['score'] > 0);
	}

	public function testSenderOfTheCaseHelps(): void {
		$item = ['label' => 'Policy of the insurer', 'type' => 'insurance', 'keywords' => 'regulierung'];
		$d = $this->doc(10, 'insurance', 'Allianz Versicherung', '2027-03-05', 'Schreiben');
		$base = CaseScoring::score($item, $d, ['start' => '2027-03-01']);
		$known = CaseScoring::score($item, $d, ['start' => '2027-03-01', 'senders' => ['Allianz Versicherung']]);
		$titled = CaseScoring::score($item, $d, ['start' => '2027-03-01', 'caseText' => 'Schaden Allianz Hausrat']);
		$this->assertTrue($known['score'] > $base['score'] && $titled['score'] > $base['score']);
	}

	public function testCustomTypeMatchesByItsBaseType(): void {
		$item = ['label' => 'Policy', 'type' => 'insurance', 'keywords' => ''];
		$d = $this->doc(11, 'c3', 'Allianz', '2027-03-05', 'Police');
		$d['baseType'] = 'insurance';
		$this->assertTrue(in_array('type', CaseScoring::score($item, $d, ['start' => '2027-03-01'])['reasons'], true));
	}

	public function testProposeAssignsEachDocumentOnce(): void {
		$docs = [
			$this->doc(1, 'contract', 'Hausverwaltung Mertens', '2027-02-10', 'Mietvertrag Seestrasse'),
			$this->doc(2, 'letter', 'Vermieter', '2027-02-20', 'Kündigungsbestätigung alte Wohnung'),
			$this->doc(3, 'contract', 'Stadtwerke Nordhafen', '2027-03-03', 'Stromvertrag neue Adresse', 'Strom Vertrag Energie'),
			$this->doc(4, 'invoice', 'Bauhaus', '2027-03-02', 'Rechnung Farbe'),
			$this->doc(5, 'receipt', 'Umzug Express', '2027-03-01', 'Quittung Umzugskosten', 'Umzug Trasloco Spedition'),
		];
		$r = CaseScoring::propose($this->items(), $docs, ['start' => '2027-03-01']);
		$byDoc = [];
		foreach ($r['proposals'] as $p) {
			$this->assertFalse(isset($byDoc[$p['docId']]), 'a document is proposed once');
			$byDoc[$p['docId']] = $p['itemId'];
		}
		$this->assertTrue(isset($byDoc[1]) && isset($byDoc[2]) && isset($byDoc[3]) && isset($byDoc[5]));
		$this->assertFalse(isset($byDoc[4]), 'the paint invoice fits no slot');
		$this->assertSame(6, $r['total'], 'six document slots in the moving checklist');
		$this->assertSame($r['filled'] + $r['open'], $r['total']);
		$this->assertSame(4, $r['found']);
	}

	public function testProposeSkipsFilledSlotsAndExcludedDocuments(): void {
		$items = $this->items();
		$items[0]['docId'] = 1;
		$docs = [$this->doc(1, 'contract', 'H', '2027-02-10', 'Mietvertrag'), $this->doc(2, 'contract', 'H2', '2027-02-11', 'Mietvertrag Zweitschrift')];
		$r = CaseScoring::propose($items, $docs, ['start' => '2027-03-01', 'exclude' => [1]]);
		foreach ($r['proposals'] as $p) {
			$this->assertTrue($p['itemId'] !== $items[0]['id'], 'a filled slot gets no proposal');
			$this->assertTrue($p['docId'] !== 1, 'an excluded document is not proposed');
		}
		$this->assertSame(1, $r['filled']);
	}

	public function testAlternativesAreListed(): void {
		$items = [['id' => 1, 'kind' => 'document', 'label' => 'Insurance policy', 'type' => 'insurance', 'keywords' => 'police', 'amount' => null, 'docId' => null]];
		$docs = [$this->doc(1, 'insurance', 'A', '2027-03-01', 'Police alt'), $this->doc(2, 'insurance', 'B', '2027-03-02', 'Police neu'), $this->doc(3, 'insurance', 'C', '2020-01-01', 'Police uralt')];
		$r = CaseScoring::propose($items, $docs, ['start' => '2027-03-01']);
		$this->assertSame(1, count($r['proposals']));
		$p = $r['proposals'][0];
		$this->assertTrue(count($p['alternatives']) >= 1 && count($p['alternatives']) <= CaseScoring::ALTERNATIVES);
		$this->assertTrue($p['score'] >= $p['alternatives'][0]['score']);
	}

	public function testNoStartDateStillWorksAndTaskItemsAreIgnored(): void {
		$items = [['id' => 1, 'kind' => 'task', 'label' => 'Register address', 'type' => null, 'keywords' => '', 'amount' => null, 'docId' => null],
			['id' => 2, 'kind' => 'document', 'label' => 'Lease', 'type' => 'contract', 'keywords' => 'mietvertrag', 'amount' => null, 'docId' => null]];
		$r = CaseScoring::propose($items, [$this->doc(1, 'contract', 'H', '2020-01-01', 'Mietvertrag')], []);
		$this->assertSame(1, $r['total']);
		$this->assertSame(2, $r['proposals'][0]['itemId']);
	}

	public function testTermsAreNormalised(): void {
		$t = CaseScoring::terms(['label' => 'Strom-, Gas- oder Internetvertrag der neuen Adresse', 'keywords' => 'Strom,GAS']);
		$this->assertTrue(in_array('strom', $t, true) && in_array('gas', $t, true) && in_array('internetvertrag', $t, true) && in_array('adresse', $t, true));
		$this->assertFalse(in_array('der', $t, true) || in_array('neuen', $t, true));
	}

	public function testWordsThatOnlyNameTheTypeAreNoEvidence(): void {
		// the label says "contract": a contract of another kind must not score as a keyword hit just because its file name says "Contract"
		$item = ['label' => 'Lease or purchase contract of the new home', 'type' => 'contract', 'keywords' => 'mietvertrag,lease'];
		$power = $this->doc(1, 'contract', 'Stadtwerke', '2027-03-02', 'Stadtwerke Contract');
		$lease = $this->doc(2, 'contract', 'Hausverwaltung', '2027-03-02', 'Mietvertrag');
		$this->assertTrue(CaseScoring::score($item, $lease, ['start' => '2027-03-01'])['score'] > CaseScoring::score($item, $power, ['start' => '2027-03-01'])['score'] + 20);
		$this->assertFalse(in_array('keyword', CaseScoring::score($item, $power, ['start' => '2027-03-01'])['reasons'], true));
		$this->assertFalse(in_array('contract', CaseScoring::terms($item), true));
	}

	public function testGenericTypesNeedAKeyword(): void {
		$item = ['label' => 'Handover protocol', 'type' => 'letter', 'keywords' => 'uebergabeprotokoll,handover'];
		$tuev = $this->doc(1, 'letter', 'TUEV Nord', '2027-03-02', 'Pruefbericht');
		$this->assertSame(0, CaseScoring::score($item, $tuev, ['start' => '2027-03-01'])['score'], 'a letter is not a handover protocol just because it is a letter');
		$proto = $this->doc(2, 'letter', 'Vermieter', '2027-03-02', 'Uebergabeprotokoll');
		$this->assertTrue(CaseScoring::score($item, $proto, ['start' => '2027-03-01'])['score'] >= CaseScoring::HIGH);
	}

	public function testWordsOfTheCaseBreakTies(): void {
		$item = ['label' => 'Lease', 'type' => 'contract', 'keywords' => 'vertrag'];
		$a = $this->doc(1, 'contract', 'X', '2027-03-02', 'Vertrag', 'Wohnung Seestrasse 4');
		$b = $this->doc(2, 'contract', 'Y', '2027-03-02', 'Vertrag', 'Fahrzeug Kompaktwagen');
		$ctx = ['start' => '2027-03-01', 'caseText' => 'Umzug Seestraße 4'];
		$sa = CaseScoring::score($item, $a, $ctx); $sb = CaseScoring::score($item, $b, $ctx);
		$this->assertTrue($sa['score'] > $sb['score'] && in_array('case', $sa['reasons'], true) && !in_array('case', $sb['reasons'], true));
	}
}
