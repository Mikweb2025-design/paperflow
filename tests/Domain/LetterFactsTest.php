<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\LetterFacts;
use OCA\Paperflow\Tests\TestCase;

class LetterFactsTest extends TestCase {
	private const IBAN = 'DE02120300000000202051';
	private const OTHER = 'DE75512108001245126199';

	private function insurance(string $date, string $premium, string $retention, string $from, string $iban = 'DE02 1203 0000 0000 2020 51'): string {
		return "Nordstern Versicherung AG\nHafenweg 2, 20095 Hamburg\n\nDatum: $date\nPolicennummer: HR-445512\n\nIhre Hausratversicherung\nSehr geehrte Frau Beispiel,\n"
			. "anbei erhalten Sie die Beitragsrechnung für das neue Versicherungsjahr.\nIhr Jahresbeitrag beträgt $premium EUR inklusive 19 % Versicherungssteuer.\n"
			. "Selbstbeteiligung je Schadenfall: $retention EUR\nDer Beitrag gilt ab $from.\nBitte überweisen Sie auf unser Konto IBAN $iban.\nMit freundlichen Grüßen\nSeite 1 von 2";
	}

	private function by(array $r, string $kind): array {
		return array_values(array_filter($r['facts'], fn ($f) => $f['kind'] === $kind));
	}

	public function testInsurancePremium(): void {
		$r = LetterFacts::compare($this->insurance('12.11.2025', '412,80', '150,00', '01.01.2026'), $this->insurance('14.11.2026', '447,10', '300,00', '01.01.2027'),
			['date' => '2025-11-12', 'amount' => 41280, 'currency' => 'EUR'], ['date' => '2026-11-14', 'amount' => 44710, 'currency' => 'EUR']);
		$a = $this->by($r, 'amount');
		$this->assertCount(2, $a);
		$this->assertSame([41280, 44710, 3430, 8.3, true], [$a[0]['old'], $a[0]['new'], $a[0]['delta'], $a[0]['pct'], $a[0]['main']]);
		$this->assertSame(['cents' => 3430, 'period' => 'yearly', 'basis' => 'stated', 'bills' => 0], $a[0]['yearly'], 'Jahresbeitrag names its period');
		$this->assertStringContainsString('412,80 EUR', $a[0]['oldSentence']);
		$this->assertStringContainsString('447,10 EUR', $a[0]['newSentence']);
		$this->assertSame([15000, 30000], [$a[1]['old'], $a[1]['new']]);
		$this->assertStringContainsString('Selbstbeteiligung', (string)$a[1]['label']);
		$this->assertNull($a[1]['yearly'], 'no period, no effect per year');
		$this->assertCount(0, $this->by($r, 'percent'), '19 % stayed');
		$this->assertCount(0, $this->by($r, 'iban'));
		$d = $this->by($r, 'date');
		$this->assertCount(1, $d, 'the date of the letter is no change, the validity is');
		$this->assertTrue($d[0]['rolled'], 'one year later');
	}

	public function testUnitPricesOfATariff(): void {
		$old = "Stromtarif Nord Basis\nArbeitspreis 31,20 ct/kWh\nGrundpreis 12,50 €/Monat\nIhr Abschlag: 86,00 € monatlich\n";
		$new = "Stromtarif Nord Basis\nArbeitspreis 34,85 ct/kWh\nGrundpreis 13,90 €/Monat\nIhr Abschlag: 95,00 € monatlich\n";
		$r = LetterFacts::compare($old, $new);
		$rate = $this->by($r, 'rate');
		$this->assertCount(1, $rate);
		$this->assertSame([312000, 348500, 'kWh', 11.7], [$rate[0]['old'], $rate[0]['new'], $rate[0]['unit'], $rate[0]['pct']]);
		$this->assertNull($rate[0]['yearly'], 'the consumption is unknown');
		$a = $this->by($r, 'amount');
		$this->assertCount(2, $a);
		$y = array_column($a, null, 'label');
		$this->assertSame(1680, $y['Grundpreis']['yearly']['cents']);
		$this->assertSame(10800, $y['Ihr Abschlag']['yearly']['cents']);
	}

	public function testRateInEuroEqualsCents(): void {
		$r = LetterFacts::compare('Arbeitspreis 0,3120 €/kWh', 'Arbeitspreis 34,85 Cent pro kWh');
		$this->assertSame([312000, 348500], [$r['facts'][0]['old'], $r['facts'][0]['new']]);
	}

	public function testNoticePeriodAndTerm(): void {
		$r = LetterFacts::compare('Die Kündigungsfrist beträgt drei Monate zum Vertragsende. Die Mindestlaufzeit beträgt 24 Monate.', 'Die Kündigungsfrist beträgt einen Monat zum Vertragsende. Die Mindestlaufzeit beträgt 12 Monate.');
		$k = array_column($r['facts'], null, 'kind');
		$this->assertSame(['3m', '1m'], [$k['notice']['old'], $k['notice']['new']]);
		$this->assertStringContainsString('drei Monate', $k['notice']['oldSentence']);
		$this->assertSame(['24m', '12m'], [$k['term']['old'], $k['term']['new']]);
		$it = LetterFacts::compare('Disdetta con preavviso di 30 giorni.', 'Disdetta con preavviso di 60 giorni.');
		$this->assertSame(['30d', '60d'], [$it['facts'][0]['old'], $it['facts'][0]['new']]);
		$this->assertCount(0, LetterFacts::compare('Notice period: 3 months.', 'Notice period: 90 days.')['facts'], 'the same time in other words');
	}

	public function testChangedIban(): void {
		$old = $this->insurance('12.11.2025', '412,80', '150,00', '01.01.2026');
		$new = $this->insurance('14.11.2026', '412,80', '150,00', '01.01.2026', 'DE75 5121 0800 1245 1261 99');
		$r = LetterFacts::compare($old, $new);
		$this->assertSame(['warn', self::IBAN, self::OTHER, false], [$r['iban']['level'], $r['iban']['old'], $r['iban']['new'], $r['iban']['added']]);
		$this->assertSame('iban', $r['facts'][0]['kind'], 'first in the list');
		$this->assertSame('known', LetterFacts::compare($old, $new, [], [], ['knownIbans' => [self::OTHER]])['iban']['level']);
		$this->assertNull(LetterFacts::compare($old, $new, [], [], ['ownIbans' => [self::OTHER]])['iban'], 'your own account is no payee');
		$this->assertNull(LetterFacts::compare('Guten Tag 1', $new)['iban'], 'no account before, nothing changed');
		// the old account stays in the footer and another one appears in the text
		$both = LetterFacts::compare($old, $new . "\nBankverbindung: DE02 1203 0000 0000 2020 51");
		$this->assertSame(['warn', true], [$both['iban']['level'], $both['iban']['added']]);
		$debit = LetterFacts::compare('Lastschrift von Ihrem Konto DE02 1203 0000 0000 2020 51', 'Lastschrift von Ihrem Konto DE75 5121 0800 1245 1261 99');
		$this->assertSame('debit', $debit['iban']['level']);
	}

	public function testNothingIsGuessed(): void {
		$this->assertSame([], LetterFacts::compare('', '')['facts']);
		$this->assertSame([], LetterFacts::compare('Betrag 10,00 EUR', '')['facts']);
		$this->assertSame([], LetterFacts::compare('10,00 €', '12,00 €')['facts'], 'numbers without words');
		$this->assertSame([], LetterFacts::compare('Porto 5,00 €', 'Verwaltungskosten 9,00 €')['facts'], 'other words, other fact');
		$rows = LetterFacts::compare("Position Gebühr 5,00 €\nPosition Gebühr 7,00 €", "Position Gebühr 6,00 €\nPosition Gebühr 7,00 €\nPosition Gebühr 9,00 €");
		$this->assertSame([], $rows['facts'], 'two rows here, three there: no pairing');
		$this->assertSame([], LetterFacts::compare('Betrag 2025', 'Betrag 2026')['facts'], 'a year is no money');
		$cur = LetterFacts::compare('Gebühr 10,00 EUR', 'Gebühr 12,00 CHF', ['amount' => 1000, 'currency' => 'EUR'], ['amount' => 1200, 'currency' => 'CHF']);
		$this->assertSame([], $cur['facts'], 'two currencies cannot be compared');
	}

	public function testPeriodIsOnlyTakenFromItsOwnWords(): void {
		$this->assertSame('monthly', LetterFacts::statedPeriod('Grundpreis 12,50 €/Monat'));
		$this->assertSame('monthly', LetterFacts::statedPeriod('Canone mensile 9,99 €'));
		$this->assertSame('yearly', LetterFacts::statedPeriod('premio annuo'));
		$this->assertSame('quarterly', LetterFacts::statedPeriod('per quarter'));
		$this->assertNull(LetterFacts::statedPeriod('monatlich 10 €, jährlich 120 €'), 'two periods');
		$this->assertNull(LetterFacts::statedPeriod('Gesamtbetrag'));
		$r = LetterFacts::compare('Jahresbeitrag 400,00 €, Rate 33,00 €', 'Jahresbeitrag 480,00 €, Rate 40,00 €');
		$k = array_column($r['facts'], null, 'new');
		$this->assertSame(8000, $k[48000]['yearly']['cents']);
		$this->assertNull($k[4000]['yearly'], 'the instalment does not inherit the year');
	}

	public function testTotalWithRhythm(): void {
		$a = ['amount' => 3999, 'currency' => 'EUR'];
		$b = ['amount' => 4499, 'currency' => 'EUR'];
		$r = LetterFacts::compare('Rechnungsbetrag 39,99 €', 'Rechnungsbetrag 44,99 €', $a, $b, ['rhythm' => ['period' => 'monthly', 'bills' => 7]]);
		$this->assertCount(1, $r['facts'], 'the total is not listed twice');
		$this->assertSame(['cents' => 6000, 'period' => 'monthly', 'basis' => 'rhythm', 'bills' => 7], $r['facts'][0]['yearly']);
		$this->assertNull(LetterFacts::compare('Rechnungsbetrag 39,99 €', 'Rechnungsbetrag 44,99 €', $a, $b)['facts'][0]['yearly']);
		// an amount the user corrected by hand is not in the text: shown without a sentence
		$m = LetterFacts::compare('Guten Tag', 'Guten Tag', $a, $b)['facts'][0];
		$this->assertSame([true, '', ''], [$m['main'], $m['oldSentence'], $m['newSentence']]);
	}

	public function testTotalsOfDifferentThings(): void {
		$r = LetterFacts::compare("Kontoführung 4,90 € monatlich\nDebitkarte 6,00 € jährlich", "Kontoführung 6,90 € monatlich\nDebitkarte 6,00 € jährlich", ['amount' => 600, 'currency' => 'EUR'], ['amount' => 690, 'currency' => 'EUR']);
		$this->assertCount(1, $r['facts'], 'card fee and account fee are not one amount that rose');
		$this->assertSame([490, 690, false], [$r['facts'][0]['old'], $r['facts'][0]['new'], $r['facts'][0]['main']]);
	}

	public function testPeriodsAndLeapYear(): void {
		$r = LetterFacts::compare('Abrechnungszeitraum 01.01. - 31.12.2025', 'Abrechnungszeitraum 01.01.2026 bis 31.12.2026');
		$this->assertSame(['period', '2025-01-01/2025-12-31', '2026-01-01/2026-12-31', true], [$r['facts'][0]['kind'], $r['facts'][0]['old'], $r['facts'][0]['new'], $r['facts'][0]['rolled']]);
		$l = LetterFacts::compare('Gültig bis 28.02.2027', 'Gültig bis 29.02.2028');
		$this->assertTrue($l['facts'][0]['rolled']);
		$s = LetterFacts::compare('Zahlbar bis 15.01.2026', 'Zahlbar bis 01.12.2026');
		$this->assertFalse($s['facts'][0]['rolled']);
		$due = LetterFacts::compare('Zahlbar bis 16.12.2025', 'Zahlbar bis 21.12.2026', ['date' => '2025-12-02'], ['date' => '2026-12-07']);
		$this->assertTrue($due['facts'][0]['rolled'], 'two weeks after the bill, as always');
	}

	public function testUnchangedLetter(): void {
		$t = $this->insurance('12.11.2025', '412,80', '150,00', '01.01.2026');
		$r = LetterFacts::compare($t, $t, ['date' => '2025-11-12'], ['date' => '2025-11-12']);
		$this->assertSame([], $r['facts']);
		$this->assertTrue($r['unchanged'] >= 3);
	}
}
