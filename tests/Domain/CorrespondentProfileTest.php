<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CorrespondentProfile as P;
use OCA\Paperflow\Tests\TestCase;

/** all companies are fictional */
class CorrespondentProfileTest extends TestCase {
	private const TODAY = '2026-11-29';

	private function doc(int $id, string $date, int $amount, array $x = []): array {
		return $x + ['id' => $id, 'type' => 'invoice', 'correspondent' => 'Nordstrom Strom GmbH', 'date' => $date, 'amount' => $amount, 'currency' => 'EUR', 'iban' => null, 'due' => null, 'paid' => false, 'paidAt' => null];
	}

	private function docs(): array {
		return [
			$this->doc(1, '2025-09-03', 5000, ['due' => '2025-09-17', 'paid' => true, 'paidAt' => '2025-09-15', 'iban' => 'DE02 1203 0000 0000 2020 51']),
			$this->doc(2, '2025-10-03', 5000, ['due' => '2025-10-17', 'paid' => true, 'paidAt' => '2025-10-20', 'iban' => 'DE02120300000000202051']),
			$this->doc(3, '2025-11-03', 5000, ['due' => '2025-11-17', 'paid' => true, 'paidAt' => '2025-11-17', 'iban' => 'DE02120300000000202051']),
			$this->doc(4, '2026-01-03', 6200, ['due' => '2026-01-17', 'paid' => true, 'paidAt' => '2026-01-27', 'iban' => 'DE89370400440532013000']),
			$this->doc(5, '2026-02-03', 6200, ['due' => '2026-02-17', 'paid' => true, 'paidAt' => '2026-02-17']),
			$this->doc(6, '2026-10-03', 6200, ['due' => '2026-10-17']),
			$this->doc(7, '2026-11-03', 6200, ['due' => '2026-12-17']),
			$this->doc(8, '2026-03-01', 0, ['type' => 'letter', 'amount' => null]),
			['id' => 9, 'type' => 'invoice', 'correspondent' => 'Anderer GmbH', 'date' => '2026-01-01', 'amount' => 99999, 'currency' => 'EUR'],
		];
	}

	public function testIdentityLegalForms(): void {
		$cases = [
			['Müller GmbH', 'mueller', 'GmbH'], ['Mueller GmbH & Co. KG', 'mueller', 'GmbH & Co. KG'], ['ACME  Ltd.', 'acme', 'Ltd'], ['Rossi S.r.l.', 'rossi', 'S.r.l.'], ['Rossi s.r.l.s.', 'rossi', 'S.r.l.s.'],
			['Enel Energia S.p.A.', 'enel energia', 'S.p.A.'], ['Bianchi & Figli S.a.s.', 'bianchi figli', 'S.a.S.'], ['Verde S.n.c.', 'verde', 'S.n.c.'], ['Sportverein Nord e.V.', 'sportverein nord', 'e.V.'],
			['Dutch Mill B.V.', 'dutch mill', 'B.V.'], ['Delta Inc.', 'delta', 'Inc'], ['Orion LLC', 'orion', 'LLC'], ['Stadtwerke Süd AG', 'stadtwerke sued', 'AG'], ['Beispiel UG (haftungsbeschränkt)', 'beispiel', 'UG'],
			['Café Zürich', 'cafe zuerich', null], ['Dr. Æsop', 'dr aesop', null], ['AG', 'ag', null],
		];
		foreach ($cases as [$in, $key, $legal]) {
			$id = P::identity($in);
			$this->assertSame($key, $id['key'], $in);
			$this->assertSame($legal, $id['legalForm'], $in);
		}
		$this->assertSame('Telekom Shop', P::identity('Telekom   Shop')['display'], 'display collapses spaces');
		$this->assertSame('co verlag', P::identity('Co Verlag')['key'], 'a legal word at the start is a name');
	}

	public function testBuildTotalsAndTrend(): void {
		$r = P::build('Nordstrom Strom GmbH', $this->docs(), ['today' => self::TODAY]);
		$this->assertSame(8, $r['docCount'], 'the other correspondent is ignored');
		$this->assertSame('2025-09-03', $r['first']);
		$this->assertSame('2026-11-03', $r['last']);
		$this->assertSame(['invoice' => 7, 'letter' => 1], $r['byType']);
		$this->assertSame(['2025' => 15000, '2026' => 24800], $r['spend']['byYear']);
		$this->assertSame(39800, $r['spend']['total']);
		$this->assertSame(6200, $r['spend']['byMonth']['2026-11']);
		$this->assertSame('EUR', $r['spend']['currency']);
		$this->assertCount(12, $r['spend']['trend']);
		$this->assertSame('2025-12', $r['spend']['trend'][0]['month']);
		$this->assertSame(['month' => '2026-11', 'total' => 6200, 'count' => 1], $r['spend']['trend'][11]);
		$this->assertSame(['month' => '2026-04', 'total' => 0, 'count' => 0], $r['spend']['trend'][4]);
		$this->assertSame(['year' => 2026, 'total' => 24800, 'previous' => 15000, 'pct' => 65.3], $r['spend']['yearOverYear']);
		$this->assertTrue(in_array($r['spend']['direction'], ['up', 'down', 'flat'], true));
	}

	public function testPaymentDelay(): void {
		$p = P::build('Nordstrom Strom GmbH', $this->docs(), ['today' => self::TODAY])['payment'];
		$this->assertSame(5, $p['samples']);
		$this->assertNear(2.2, $p['avgDelayDays'], 0.001, '(-2 +3 0 +10 0) / 5');
		$this->assertNear(0.0, $p['medianDelayDays']);
		$this->assertSame(2, $p['lateCount']);
		$this->assertNear(0.6, $p['onTimeRate']);
		$this->assertSame(10, $p['maxDelayDays']);
		$none = P::build('X', [['correspondent' => 'X', 'type' => 'invoice']], ['today' => self::TODAY])['payment'];
		$this->assertNull($none['avgDelayDays']);
	}

	public function testIbansDeadlinesAndInvoices(): void {
		$r = P::build('Nordstrom Strom GmbH', $this->docs(), ['today' => self::TODAY]);
		$this->assertSame([['iban' => 'DE02120300000000202051', 'count' => 3, 'last' => '2025-11-03'], ['iban' => 'DE89370400440532013000', 'count' => 1, 'last' => '2026-01-03']], $r['ibans'], 'spacing is ignored');
		$this->assertSame(['date' => '2026-10-17', 'docId' => 6, 'amount' => 6200, 'paid' => false], $r['deadlines']['last']);
		$this->assertSame(18, $r['deadlines']['next']['daysLeft']);
		$this->assertSame(7, $r['deadlines']['next']['docId']);
		$this->assertSame(43, $r['deadlines']['overdue'][0]['daysOverdue']);
		$inv = $r['invoices'];
		$this->assertSame(7, $inv['count']);
		$this->assertSame(5686, $inv['avgAmount']);
		$this->assertSame(6200, $inv['medianAmount']);
		$this->assertSame(5000, $inv['min']);
		$this->assertSame(['from' => 5000, 'to' => 6200, 'deltaCents' => 1200, 'pct' => 24.0, 'since' => '2026-01-03', 'docsAtNewLevel' => 4], $inv['priceChange']);
	}

	public function testPriceChangeNeedsAStableHistory(): void {
		$mk = fn (array $a) => array_map(fn ($i) => $this->doc($i + 1, '2026-0' . ($i + 1) . '-01', $a[$i]), array_keys($a));
		$steady = P::build('Nordstrom Strom GmbH', $mk([5000, 5010, 4990, 5005]), ['today' => self::TODAY])['invoices'];
		$this->assertNull($steady['priceChange'], 'noise below the threshold');
		$oneOff = P::build('Nordstrom Strom GmbH', $mk([5000, 5000, 5000, 9000, 5000, 5000]), ['today' => self::TODAY])['invoices'];
		$this->assertNull($oneOff['priceChange'], 'a one-off spike that went back is no price change');
		$varying = P::build('Nordstrom Strom GmbH', $mk([3000, 5000, 4000, 7000]), ['today' => self::TODAY])['invoices'];
		$this->assertNull($varying['priceChange'], 'an unstable history is not a price list');
		$up = P::build('Nordstrom Strom GmbH', $mk([5000, 5000, 5000, 5500]), ['today' => self::TODAY])['invoices'];
		$this->assertSame(10.0, $up['priceChange']['pct']);
		$this->assertSame(1, $up['priceChange']['docsAtNewLevel']);
		$down = P::build('Nordstrom Strom GmbH', $mk([5000, 5000, 5000, 4000, 4000]), ['today' => self::TODAY])['invoices'];
		$this->assertSame(-1000, $down['priceChange']['deltaCents']);
	}

	public function testBuildMatchesLegalFormVariantsAndAliases(): void {
		$docs = [$this->doc(1, '2026-01-01', 1000, ['correspondent' => 'Müller GmbH']), $this->doc(2, '2026-02-01', 1000, ['correspondent' => 'Mueller GmbH']), $this->doc(3, '2026-03-01', 1000, ['correspondent' => 'Müller GmbH'])];
		$r = P::build('Müller GmbH', $docs, ['today' => self::TODAY]);
		$this->assertSame(3, $r['docCount']);
		$this->assertSame(['Müller GmbH', 'Mueller GmbH'], $r['aliases']);
		$this->assertSame(2, P::build('Müller GmbH', $docs, ['today' => self::TODAY, 'strict' => true])['docCount']);
	}

	public function testOtherCurrenciesAreNotSummed(): void {
		$docs = [$this->doc(1, '2026-01-01', 1000), $this->doc(2, '2026-02-01', 1000), $this->doc(3, '2026-03-01', 500, ['currency' => 'CHF'])];
		$s = P::build('Nordstrom Strom GmbH', $docs, ['today' => self::TODAY])['spend'];
		$this->assertSame(2000, $s['total']);
		$this->assertSame(1, $s['otherCurrencies']);
	}

	public function testEmptyProfile(): void {
		$r = P::build('Niemand AG', [], ['today' => self::TODAY]);
		$this->assertSame(0, $r['docCount']);
		$this->assertNull($r['first']);
		$this->assertSame('none', $r['spend']['direction']);
		$this->assertNull($r['invoices']['priceChange']);
		$this->assertNull($r['deadlines']['next']);
	}

	private function pair(array $c, string $a, string $b): ?array {
		foreach ($c as $x) {
			if (($x['a'] === $a && $x['b'] === $b) || ($x['a'] === $b && $x['b'] === $a)) {
				return $x;
			}
		}
		return null;
	}

	public function testMergeCandidatesObviousDuplicates(): void {
		$names = ['Rossi S.r.l.', 'Rossi Srl', 'Anna Rossi', 'Rossi Anna', 'Vodafone GmbH', 'Vodafon GmbH', 'Enel Energia S.p.A.', 'Enel Energia', 'Acme Ltd', 'ACME Ltd.'];
		$c = P::mergeCandidates($names, ['Rossi S.r.l.' => 4, 'Rossi Srl' => 9, 'Enel Energia' => 5]);
		$p = $this->pair($c, 'Rossi S.r.l.', 'Rossi Srl');
		$this->assertSame(0.99, $p['confidence']);
		$this->assertSame('high', $p['level']);
		$this->assertSame('Rossi Srl', $p['canonical'], 'most used wins');
		$this->assertSame('Rossi S.r.l.', $p['other']);
		$this->assertSame('same_words_reordered', $this->pair($c, 'Anna Rossi', 'Rossi Anna')['reason']);
		$this->assertSame('similar_spelling', $this->pair($c, 'Vodafone GmbH', 'Vodafon GmbH')['reason']);
		$e = $this->pair($c, 'Enel Energia S.p.A.', 'Enel Energia');
		$this->assertSame('legal_form_missing', $e['reason']);
		$this->assertSame('Enel Energia', $e['canonical'], 'counts first');
		$this->assertSame(0.99, $this->pair($c, 'Acme Ltd', 'ACME Ltd.')['confidence']);
		$conf = array_column($c, 'confidence');
		$sorted = $conf;
		rsort($sorted);
		$this->assertSame($sorted, $conf, 'most likely first');
	}

	public function testMergeNeverAutoMerges(): void {
		$names = ['Müller GmbH', 'Mueller KG', 'Müller', 'Telekom Shop Berlin', 'Telekom Deutschland GmbH', 'Hotel 1', 'Hotel 2', 'Schmidt GmbH', 'Weber GmbH'];
		$c = P::mergeCandidates($names);
		foreach ($c as $x) {
			$this->assertFalse($x['autoMerge']);
		}
		$m = $this->pair($c, 'Müller GmbH', 'Mueller KG');
		$this->assertSame('legal_form_differs', $m['reason']);
		$this->assertTrue($m['legalFormConflict']);
		$this->assertSame('low', $m['level'], 'same surname, different legal form: low');
		$t = $this->pair($c, 'Telekom Shop Berlin', 'Telekom Deutschland GmbH');
		$this->assertTrue($t !== null, 'a candidate ...');
		$this->assertSame('low', $t['level'], '... but only a low one');
		$this->assertTrue($t['confidence'] < P::LEVELS['medium']);
		$this->assertNull($this->pair($c, 'Hotel 1', 'Hotel 2'), 'different numbers are different places');
		$this->assertNull($this->pair($c, 'Schmidt GmbH', 'Weber GmbH'));
		$this->assertNull($this->pair($c, 'Schmidt GmbH', 'Müller GmbH'));
	}

	public function testMergeCanonicalRules(): void {
		$c = P::mergeCandidates(['Enel Energia', 'Enel Energia S.p.A.']);
		$this->assertSame('Enel Energia S.p.A.', $c[0]['canonical'], 'without counts the official form wins');
		$c = P::mergeCandidates(['Amazon', 'Amazon EU S.a.r.l.'], ['Amazon' => 30, 'Amazon EU S.a.r.l.' => 2]);
		$this->assertSame('Amazon', $c[0]['canonical']);
		$c = P::mergeCandidates(['Rossi Srl', 'Rossi S.r.l.']);
		$this->assertSame('Rossi S.r.l.', $c[0]['canonical'], 'longer spelling on a tie');
	}

	public function testMergeOptionsAndGermanItalianEnglish(): void {
		$names = ['Stadtwerke Süd GmbH', 'Stadtwerke Sued GmbH', 'Società Rossi S.r.l.', 'Societa Rossi Srl', 'Blue Sky Ltd', 'Blue Sky Limited', 'Pizzeria Da Mario', 'Pizzeria da Mario Roma'];
		$c = P::mergeCandidates($names, [], ['min' => 0.9]);
		$this->assertTrue($this->pair($c, 'Stadtwerke Süd GmbH', 'Stadtwerke Sued GmbH') !== null);
		$this->assertTrue($this->pair($c, 'Società Rossi S.r.l.', 'Societa Rossi Srl') !== null);
		$this->assertSame(0.99, $this->pair($c, 'Blue Sky Ltd', 'Blue Sky Limited')['confidence']);
		$this->assertNull($this->pair($c, 'Pizzeria Da Mario', 'Pizzeria da Mario Roma'), 'filtered by min');
		$this->assertTrue($this->pair(P::mergeCandidates($names), 'Pizzeria Da Mario', 'Pizzeria da Mario Roma') !== null);
		$this->assertCount(1, P::mergeCandidates($names, [], ['limit' => 1]));
		$this->assertSame([], P::mergeCandidates(['', '  ', 'Solo']));
	}

	public function testJaroWinkler(): void {
		$this->assertNear(0.961, P::jaroWinkler('martha', 'marhta'), 0.001);
		$this->assertNear(0.813, P::jaroWinkler('dixon', 'dicksonx'), 0.001);
		$this->assertSame(1.0, P::jaroWinkler('abc', 'abc'));
		$this->assertSame(0.0, P::jaroWinkler('abc', 'xyz'));
		$this->assertSame(0.0, P::jaroWinkler('', 'a'));
	}
}
