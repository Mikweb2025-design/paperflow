<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Binder;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Tests\TestCase;

class BinderTest extends TestCase {
	private const TODAY = '2026-12-17';
	private int $n = 0;

	private function doc(array $o): array {
		return $o + ['id' => ++$this->n, 'type' => 'letter', 'correspondent' => 'Muster GmbH', 'name' => 'x.pdf', 'title' => null, 'date' => '2026-10-01', 'amount' => null, 'currency' => 'EUR',
			'due' => null, 'dueKind' => null, 'paid' => false, 'text' => '', 'subcategory' => null, 'iban' => null];
	}

	private function run(array $docs, array $own = [], array $notes = []): array {
		return Binder::compute($docs, Recurrence::analyze($docs, self::TODAY), $own, $notes, self::TODAY);
	}

	private function ess(array $r, string $key): array {
		foreach ($r['essentials'] as $e) {
			if ($e['key'] === $key) {
				return $e;
			}
		}
		$this->fail('no essential ' . $key);
	}

	public function testEmptyArchiveScoresZeroAndEverythingIsMissing(): void {
		$r = $this->run([]);
		$this->assertSame(0, $r['score']);
		$this->assertSame(0, $r['coreFound']);
		$this->assertSame(7, $r['coreTotal']);
		foreach ($r['essentials'] as $e) {
			$this->assertSame('missing', $e['status'], $e['key']);
		}
		$this->assertSame([], $r['insurances']);
	}

	public function testHealthInsuranceFoundBySenderAndLiabilityBySubject(): void {
		$r = $this->run([
			$this->doc(['type' => 'insurance', 'correspondent' => 'Techniker Krankenkasse', 'amount' => 41200]),
			$this->doc(['type' => 'insurance', 'correspondent' => 'HUK', 'text' => 'Ihre Privathaftpflichtversicherung, Versicherungsschein-Nr. 12-345678-X']),
		]);
		$this->assertSame('found', $this->ess($r, 'health')['status']);
		$this->assertSame('found', $this->ess($r, 'liability')['status']);
		$this->assertSame('missing', $this->ess($r, 'household')['status']);
		$huk = array_values(array_filter($r['insurances'], fn ($i) => $i['name'] === 'HUK'))[0];
		$this->assertSame('12-345678-X', $huk['ref']);
		$this->assertSame(['liability'], $huk['kinds']);
	}

	public function testCarLiabilityIsNotPersonalLiability(): void {
		$r = $this->run([$this->doc(['type' => 'insurance', 'correspondent' => 'Allianz', 'text' => 'Kfz-Haftpflichtversicherung für Ihr Fahrzeug'])]);
		$this->assertSame('missing', $this->ess($r, 'liability')['status']);
		$this->assertSame('found', $this->ess($r, 'car')['status']);
	}

	public function testShortWordsNeedWholeWords(): void {
		$this->assertTrue(Binder::hasWord('stadtwerke gas ag', ['gas']));
		$this->assertFalse(Binder::hasWord('hauptstraße 3, gasse 7', ['gas']));
		$this->assertTrue(Binder::hasWord('krankenversicherungsbeitrag', ['krankenversicherung']));
	}

	public function testByTypeCountsAndAgingIsFlagged(): void {
		$r = $this->run([
			$this->doc(['type' => 'tax', 'correspondent' => 'Finanzamt', 'date' => '2020-05-01']),
			$this->doc(['type' => 'invoice', 'correspondent' => 'Stadtwerke Nord', 'text' => 'Strom', 'date' => '2023-01-10']),
			$this->doc(['type' => 'bank', 'correspondent' => 'Sparkasse', 'iban' => 'DE02120300000000202051', 'date' => '2026-11-30']),
		]);
		$this->assertSame('found', $this->ess($r, 'tax')['status'], 'a tax notice never ages');
		$this->assertSame('check', $this->ess($r, 'energy')['status'], 'a utility bill from 2023 is old');
		$this->assertSame('found', $this->ess($r, 'bank')['status']);
		$this->assertSame('DE02 1203 0000 0000 2020 51', $r['accounts'][0]['iban']);
	}

	public function testOwnIbanAloneMakesTheBankFound(): void {
		$r = $this->run([], ['DE02120300000000202051']);
		$this->assertSame('found', $this->ess($r, 'bank')['status']);
		$this->assertSame('DE02 1203 0000 0000 2020 51', $r['accounts'][0]['iban']);
	}

	public function testLegalDocumentsAreFoundInTheText(): void {
		$r = $this->run([$this->doc(['type' => 'other', 'correspondent' => 'Notar Dr. Weber', 'text' => 'Vorsorgevollmacht und Patientenverfügung'])]);
		$this->assertSame('found', $this->ess($r, 'legal')['status']);
	}

	public function testScoreWeightsCoreEssentialsDouble(): void {
		$core = $this->run([$this->doc(['type' => 'tax', 'correspondent' => 'Finanzamt'])]);
		$opt = $this->run([$this->doc(['type' => 'insurance', 'correspondent' => 'Allianz', 'text' => 'Hausratversicherung'])]);
		$this->assertTrue($core['score'] > $opt['score']);
		$this->assertSame((int)round(100 * 2 / 21), $core['score']);
		$this->assertSame((int)round(100 * 1 / 21), $opt['score']);
	}

	public function testAllCoreOnFileGivesCoreCountSeven(): void {
		$d = [
			$this->doc(['type' => 'insurance', 'correspondent' => 'TK', 'text' => 'Krankenversicherung']),
			$this->doc(['type' => 'insurance', 'correspondent' => 'HUK', 'text' => 'Privathaftpflicht']),
			$this->doc(['type' => 'contract', 'correspondent' => 'Vermieter', 'text' => 'Mietvertrag']),
			$this->doc(['type' => 'bank', 'correspondent' => 'Bank']),
			$this->doc(['type' => 'invoice', 'correspondent' => 'Stadtwerke', 'text' => '']),
			$this->doc(['type' => 'tax', 'correspondent' => 'Finanzamt']),
			$this->doc(['type' => 'letter', 'correspondent' => 'Notar', 'text' => 'Testament']),
		];
		$r = $this->run($d);
		$this->assertSame(7, $r['coreFound']);
	}

	public function testDeadlinesOnlyOpenAndNear(): void {
		$r = $this->run([
			$this->doc(['type' => 'invoice', 'due' => '2026-12-20', 'amount' => 5000]),
			$this->doc(['type' => 'invoice', 'due' => '2026-12-10', 'amount' => 700, 'paid' => true]),
			$this->doc(['type' => 'invoice', 'due' => '2027-09-01']),
			$this->doc(['type' => 'invoice', 'due' => '2026-12-01']),
		]);
		$this->assertSame(2, count($r['deadlines']));
		$this->assertSame('2026-12-01', $r['deadlines'][0]['due']);
		$this->assertTrue($r['deadlines'][0]['overdue']);
		$this->assertFalse($r['deadlines'][1]['overdue']);
	}

	public function testRecurringPaymentsAndMonthlyTotal(): void {
		$docs = [];
		foreach (['2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'] as $d) {
			$docs[] = $this->doc(['type' => 'invoice', 'correspondent' => 'Vodafone', 'date' => $d, 'amount' => 3999]);
		}
		$r = $this->run($docs);
		$this->assertSame('Vodafone', $r['recurring'][0]['name']);
		$this->assertSame(3999, $r['recurring'][0]['monthly']);
		$this->assertSame(3999, $r['monthlyCents']);
	}

	public function testNotesAreTrimmedCappedAndUnknownKeysDropped(): void {
		$n = Binder::cleanNotes(['trusted' => "  Anna \x07 Rossi  ", 'wishes' => str_repeat('x', 3000), 'password' => 'hunter2', 'owner' => ['a']]);
		$this->assertSame('Anna  Rossi', $n['trusted']);
		$this->assertSame(1500, mb_strlen($n['wishes']));
		$this->assertSame('', $n['owner']);
		$this->assertFalse(isset($n['password']));
	}

	public function testReferenceNeedsADigit(): void {
		$this->assertSame('AB-123456', Binder::reference('Kundennummer: AB-123456 bitte angeben'));
		$this->assertSame(null, Binder::reference('Kundennummer: ABCDEFG'));
		$this->assertSame(null, Binder::reference('nothing here'));
	}

	public function testPdfIsAValidMultiLanguageDocument(): void {
		$docs = [$this->doc(['type' => 'insurance', 'correspondent' => 'Techniker Krankenkasse', 'amount' => 41200])];
		foreach (['en', 'de', 'it'] as $lang) {
			$pdf = Binder::pdf($this->run($docs, ['DE02120300000000202051'], ['trusted' => 'Anna', 'trustedPhone' => '+49 170 000']), $lang, self::TODAY);
			$this->assertTrue(str_starts_with($pdf, '%PDF-1.4'), $lang);
			$this->assertTrue(str_ends_with($pdf, "%%EOF\n"), $lang);
			$this->assertTrue(str_contains($pdf, 'DE02 1203 0000 0000 2020 51'), $lang);
			$this->assertTrue(str_contains($pdf, 'Anna'), $lang);
		}
		$de = Binder::pdf($this->run([]), 'de', self::TODAY);
		$this->assertTrue(str_contains($de, 'Notfallmappe'));
	}

	public function testPdfSpansPagesWhenLong(): void {
		$docs = [];
		for ($i = 0; $i < 40; $i++) {
			$docs[] = $this->doc(['type' => 'insurance', 'correspondent' => 'Versicherer ' . chr(65 + $i % 26) . $i, 'text' => 'Krankenversicherung']);
		}
		$pdf = Binder::pdf($this->run($docs), 'en', self::TODAY);
		$this->assertTrue(substr_count($pdf, '/Type /Page ') >= 2);
	}
}
