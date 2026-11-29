<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\AskParser;
use OCA\Paperflow\Tests\TestCase;

class AskParserTest extends TestCase {
	private const TODAY = '2026-11-29';
	private const NAMES = ['Lumen Energia S.p.A.', 'Vodafone GmbH', 'TeleNova Mobilfunk GmbH', 'Felsenfest Versicherung AG', 'Stadtwerke Lindenberg', 'Studio Medico Sereno'];

	private function d(string $id, string $type, string $corr, string $date, ?int $amount, string $text = '', array $extra = []): array {
		return $extra + ['id' => $id, 'type' => $type, 'correspondent' => $corr, 'date' => $date, 'amount' => $amount, 'currency' => 'EUR', 'text' => $text, 'tags' => []];
	}

	/** a small fictional archive */
	private function archive(): array {
		$docs = [];
		// electricity: bimonthly Lumen bills 2025 + 2026 (energy via text keywords), monthly Stadtwerke Strom in 2025 (energy via known name)
		foreach (['2025-01-20' => 8120, '2025-03-20' => 9455, '2025-05-20' => 7710, '2025-07-20' => 6980, '2025-09-20' => 7350, '2025-11-20' => 9020, '2026-01-20' => 9900, '2026-03-20' => 8800, '2026-09-20' => 7000] as $date => $a) {
			$docs[] = $this->d('lum' . $date, 'invoice', 'Lumen Energia S.p.A.', $date, $a, 'Bolletta energia elettrica, consumo 210 kWh');
		}
		for ($m = 1; $m <= 12; $m++) {
			$docs[] = $this->d('sw' . $m, 'invoice', 'Stadtwerke Lindenberg', sprintf('2025-%02d-05', $m), 5000, 'Abschlag Strom');
		}
		// insurance
		$docs[] = $this->d('ins1', 'insurance', 'Felsenfest Versicherung AG', '2025-02-01', 32550, 'Beitragsrechnung');
		$docs[] = $this->d('ins2', 'insurance', 'Hausrat Sicher AG', '2025-06-15', 8900, 'Hausratversicherung');
		$docs[] = $this->d('ins3', 'insurance', 'Felsenfest Versicherung AG', '2026-02-01', 32550, 'Beitragsrechnung');
		// medical
		$docs[] = $this->d('med1', 'medical', 'Studio Medico Sereno', '2025-04-10', 12000, 'Visita specialistica');
		$docs[] = $this->d('med2', 'medical', 'Farmacia Centrale Sol', '2025-10-03', 3000, 'Farmaci');
		$docs[] = $this->d('med3', 'medical', 'Studio Medico Sereno', '2026-03-12', 15000, 'Visita');
		$docs[] = $this->d('med4', 'medical', 'Farmacia Centrale Sol', '2026-11-02', 4500, 'Farmaci');
		// phone contract + bills
		$docs[] = $this->d('tel-c', 'contract', 'TeleNova Mobilfunk GmbH', '2025-03-20', null, "Mobilfunkvertrag\nVertragsbeginn 01.04.2025\nMindestlaufzeit 24 Monate\nKündigungsfrist 1 Monat zum Ende der Mindestlaufzeit");
		foreach (['2026-09-05', '2026-10-05', '2026-11-05'] as $i => $date) {
			$docs[] = $this->d('tel' . $i, 'invoice', 'TeleNova Mobilfunk GmbH', $date, 2999, 'Mobilfunk Rechnung');
		}
		$docs[] = $this->d('voda', 'invoice', 'Vodafone GmbH', '2026-06-01', 3999, 'Kabel Internet', ['due' => '2026-12-10', 'dueKind' => 'payment']);
		// noise
		$docs[] = $this->d('pay', 'payslip', 'Arbeitgeber AG', '2026-10-31', 310000, 'Gehaltsabrechnung');
		return $docs;
	}

	public function testExampleQuestionsParse(): void {
		$o = ['correspondents' => self::NAMES];
		$q = AskParser::parse('Quanto ho speso di luce nel 2025?', self::TODAY, $o);
		$this->assertSame('sum', $q['intent']);
		$this->assertSame('it', $q['lang']);
		$this->assertSame('energy', $q['filters']['category']);
		$this->assertSame(['2025-01-01', '2025-12-31'], [$q['filters']['period']['from'], $q['filters']['period']['to']]);
		$this->assertTrue($q['understood']);
		$this->assertTrue($q['confidence'] >= 0.9);

		$q = AskParser::parse('Wie viel habe ich letztes Jahr für Versicherungen bezahlt?', self::TODAY, $o);
		$this->assertSame(['sum', 'de', 'insurance', 'last_year', '2025-01-01', '2025-12-31'], [$q['intent'], $q['lang'], $q['filters']['type'], $q['filters']['period']['kind'], $q['filters']['period']['from'], $q['filters']['period']['to']]);

		$q = AskParser::parse('When does my phone contract end?', self::TODAY, $o);
		$this->assertSame(['next_deadline', 'en', 'contract', 'telecom', 'end'], [$q['intent'], $q['lang'], $q['filters']['type'], $q['filters']['category'], $q['deadlineKind']]);
		$this->assertNull($q['filters']['period']);

		$q = AskParser::parse('Ultima fattura di Lumen', self::TODAY, $o);
		$this->assertSame(['last_document', 'it', 'invoice', 'Lumen Energia S.p.A.'], [$q['intent'], $q['lang'], $q['filters']['type'], $q['filters']['correspondent']]);

		$q = AskParser::parse("Spese mediche quest'anno rispetto all'anno scorso", self::TODAY, $o);
		$this->assertSame(['compare', 'it', 'medical', 'sum'], [$q['intent'], $q['lang'], $q['filters']['type'], $q['measure']]);
		$this->assertSame('this_year', $q['filters']['period']['kind']);
		$this->assertSame(['2025-01-01', '2025-12-31'], [$q['compare']['from'], $q['compare']['to']]);
		$this->assertNull($q['groupBy']);
	}

	public function testMoreIntentsAndFilters(): void {
		$o = ['correspondents' => self::NAMES];
		$cases = [
			['How many invoices did I get this year?', 'count', 'en'],
			['Wie viele Rechnungen seit Januar?', 'count', 'de'],
			['Quante bollette negli ultimi 6 mesi?', 'count', 'it'],
			['Zeig mir alle Belege vom letzten Monat', 'list', 'de'],
			['Mostrami le fatture di marzo 2025', 'list', 'it'],
			['Show my insurance documents', 'list', 'en'],
			['Letzte Rechnung von Vodafone', 'last_document', 'de'],
			['What is the latest bill from TeleNova?', 'last_document', 'en'],
			['Bis wann kann ich meinen Handyvertrag kündigen?', 'next_deadline', 'de'],
			['Quando scade il contratto del telefono?', 'next_deadline', 'it'],
			['Next payment deadline', 'next_deadline', 'en'],
			['Stromkosten 2026 im Vergleich zu 2025', 'compare', 'de'],
			['Electricity this year vs last year', 'compare', 'en'],
			['How much did I spend on electricity in the last 3 months?', 'sum', 'en'],
			['Quanto ho pagato di assicurazione da gennaio?', 'sum', 'it'],
		];
		foreach ($cases as [$text, $intent, $lang]) {
			$q = AskParser::parse($text, self::TODAY, $o);
			$this->assertSame($intent, $q['intent'], $text);
			$this->assertSame($lang, $q['lang'], $text);
			$this->assertTrue($q['understood'], $text . ' ' . $q['confidence']);
		}
		$q = AskParser::parse('Bis wann kann ich meinen Handyvertrag kündigen?', self::TODAY, $o);
		$this->assertSame(['cancellation', 'telecom', 'contract'], [$q['deadlineKind'], $q['filters']['category'], $q['filters']['type']]);
		$q = AskParser::parse('Stromkosten 2026 im Vergleich zu 2025', self::TODAY, $o);
		$this->assertSame(['2026-01-01', '2025-01-01'], [$q['filters']['period']['from'], $q['compare']['from']]);
		$q = AskParser::parse('Zeig mir alle Belege vom letzten Monat', self::TODAY, $o);
		$this->assertSame(['receipt', '2026-10-01', '2026-10-31'], [$q['filters']['type'], $q['filters']['period']['from'], $q['filters']['period']['to']]);
		$q = AskParser::parse('Quanto ho speso per Lumen al mese?', self::TODAY, $o);
		$this->assertSame(['sum', 'Lumen Energia S.p.A.', 'month'], [$q['intent'], $q['filters']['correspondent'], $q['groupBy']]);
		$this->assertFalse(isset($q['filters']['category']));
		$q = AskParser::parse('Spending by provider in 2025, how much?', self::TODAY, $o);
		$this->assertSame('correspondent', $q['groupBy']);
	}

	public function testRelativePeriods(): void {
		$p = fn (string $q) => AskParser::periods($q, self::TODAY)[0] ?? null;
		$this->assertSame(['2026-11-01', '2026-11-30', 'this_month'], array_values(array_slice($p('spese di questo mese'), 0, 3)));
		$this->assertSame(['2026-10-01', '2026-10-31'], [$p('last month')['from'], $p('last month')['to']]);
		$this->assertSame(['2026-07-01', '2026-09-30'], [$p('im letzten Quartal')['from'], $p('im letzten Quartal')['to']]);
		$this->assertSame(['2026-10-01', '2026-12-31'], [$p('this quarter')['from'], $p('this quarter')['to']]);
		$this->assertSame(['2026-01-01', self::TODAY, 'since_month'], [$p('seit Januar')['from'], $p('seit Januar')['to'], $p('seit Januar')['kind']]);
		$this->assertSame('2025-12-01', $p('da dicembre')['from'], 'a month after today means last year');
		$this->assertSame('2024-01-01', $p('seit 2024')['from']);
		$this->assertSame(['2026-05-30', self::TODAY], [$p('negli ultimi 6 mesi')['from'], $p('negli ultimi 6 mesi')['to']]);
		$this->assertSame('2026-11-16', $p('in the last 2 weeks')['from']);
		$this->assertSame('2026-11-20', $p('in den letzten 10 Tagen')['from']);
		$this->assertSame(['2025-03-01', '2025-03-31'], [$p('im März 2025')['from'], $p('im März 2025')['to']]);
		$this->assertSame(['2026-02-01', '2026-02-28'], [$p('a febbraio')['from'], $p('a febbraio')['to']]);
		$this->assertSame('2025-01-01', $p("l'anno scorso")['from']);
		$this->assertSame('2026-01-01', $p('heuer')['from']);
		$this->assertNull($p('ultima fattura'));
		$two = AskParser::periods('2024 rispetto al 2023', self::TODAY);
		$this->assertSame(['2024-01-01', '2023-01-01'], [$two[0]['from'], $two[1]['from']]);
		$prev = AskParser::previous(['from' => '2026-11-01', 'to' => '2026-11-30', 'kind' => 'this_month']);
		$this->assertSame(['2026-10-01', '2026-10-31'], [$prev['from'], $prev['to']]);
		$prev = AskParser::previous(['from' => '2026-05-30', 'to' => '2026-11-29', 'kind' => 'last_n']);
		$this->assertSame(['2025-11-27', '2026-05-29'], [$prev['from'], $prev['to']], 'the 184 days before');
		$prev = AskParser::previous(['from' => '2026-07-01', 'to' => '2026-09-30', 'kind' => 'last_quarter']);
		$this->assertSame(['2026-04-01', '2026-06-30'], [$prev['from'], $prev['to']]);
	}

	public function testFuzzyCorrespondentAndLanguage(): void {
		$this->assertSame('Vodafone GmbH', AskParser::matchCorrespondent('letzte Rechnung von Vodafon', self::NAMES)['name'], 'typo');
		$this->assertSame('Lumen Energia S.p.A.', AskParser::matchCorrespondent('bollette lumen', self::NAMES)['name']);
		$this->assertSame('TeleNova Mobilfunk GmbH', AskParser::matchCorrespondent('Rechnungen von Telenova Mobilfunk', self::NAMES)['name']);
		$this->assertSame('Stadtwerke Lindenberg', AskParser::matchCorrespondent('Stadtwerke Lindenberg 2025', array_merge(self::NAMES, ['Stadtwerke Nordhafen']))['name']);
		$this->assertNull(AskParser::matchCorrespondent('Quanto ho speso nel 2025?', self::NAMES));
		$this->assertSame('it', AskParser::language('Quanto ho speso di luce?')[0]);
		$this->assertSame('de', AskParser::language('Wann endet mein Vertrag?')[0]);
		$this->assertSame('en', AskParser::language('When does my contract end?')[0]);
		$this->assertSame('de', AskParser::language('Vodafone', 'de')[0], 'no marker: the user language');
	}

	public function testLowConfidenceSuggestsRephrasing(): void {
		foreach (['banana' => 'en', 'Ciao come va' => 'it', 'Hallo du' => 'de'] as $text => $lang) {
			$q = AskParser::parse($text, self::TODAY, ['lang' => $lang]);
			$this->assertFalse($q['understood'], $text);
			$this->assertTrue($q['confidence'] < AskParser::THRESHOLD);
		}
		$this->assertTrue(str_contains(AskParser::parse('Ciao come va', self::TODAY, ['lang' => 'it'])['suggestion'], 'Prova'));
		$r = AskParser::answer('was ist das', $this->archive(), self::TODAY, ['lang' => 'de']);
		$this->assertFalse($r['ok']);
		$this->assertTrue(str_contains($r['text'], 'Versuch es'));
		$this->assertNull($r['chart']);
	}

	public function testAnswerSum(): void {
		$docs = $this->archive();
		$r = AskParser::answer('Quanto ho speso di luce nel 2025?', $docs, self::TODAY);
		$lumen = 8120 + 9455 + 7710 + 6980 + 7350 + 9020;
		$this->assertTrue($r['ok']);
		$this->assertSame($lumen + 12 * 5000, $r['value']);
		$this->assertSame('Hai speso 1.086,35 € per luce nel 2025 (18 documenti).', $r['text']);
		$this->assertSame('bar', $r['chart']['kind']);
		$this->assertCount(12, $r['chart']['values']);
		$this->assertSame('gen 25', $r['chart']['labels'][0]);
		$this->assertSame(8120 + 5000, $r['chart']['values'][0]);
		$this->assertSame(5000, $r['chart']['values'][1]);

		$r = AskParser::answer('Wie viel habe ich letztes Jahr für Versicherungen bezahlt?', $docs, self::TODAY);
		$this->assertSame(32550 + 8900, $r['value']);
		$this->assertSame('Du hast letztes Jahr 414,50 € für Versicherungen ausgegeben (2 Belege).', $r['text']);

		$r = AskParser::answer('How much did I spend on electricity in the last 3 months?', $docs, self::TODAY);
		$this->assertSame(7000, $r['value']);
		$this->assertSame('You spent €70.00 on electricity in the last 3 months (1 document).', $r['text']);

		// without filters income (payslip) is not spending
		$r = AskParser::answer('How much did I spend this month?', $docs, self::TODAY);
		$this->assertSame(4500 + 2999, $r['value']);

		$r = AskParser::answer('Quanto ho speso per Lumen al mese nel 2026?', $docs, self::TODAY);
		$this->assertSame(9900 + 8800 + 7000, $r['value']);
		$this->assertSame('Hai speso 257,00 € per Lumen Energia S.p.A. nel 2026 (3 documenti).', $r['text']);
		$r = AskParser::answer('How much did I spend by provider in 2025?', $docs, self::TODAY);
		$this->assertSame('Stadtwerke Lindenberg', $r['chart']['labels'][0]);
		$this->assertSame(60000, $r['chart']['values'][0]);
	}

	public function testAnswerDeadlineLastDocumentCompareCountList(): void {
		$docs = $this->archive();
		$r = AskParser::answer('When does my phone contract end?', $docs, self::TODAY);
		$this->assertSame('2027-03-31', $r['value']);
		$this->assertSame('Your contract with TeleNova Mobilfunk GmbH ends on March 31, 2027 (in 122 days). Cancel by February 28, 2027.', $r['text']);
		$this->assertSame('timeline', $r['chart']['kind']);
		$r = AskParser::answer('Bis wann kann ich meinen Handyvertrag kündigen?', $docs, self::TODAY);
		$this->assertSame('Den Vertrag mit TeleNova Mobilfunk GmbH kannst du bis 28.02.2027 kündigen (in 91 Tagen).', $r['text']);
		$r = AskParser::answer('Quando scade il contratto del telefono?', $docs, self::TODAY);
		$this->assertSame('Il contratto con TeleNova Mobilfunk GmbH scade il 31.03.2027 (tra 122 giorni). Disdetta entro il 28.02.2027.', $r['text']);
		$r = AskParser::answer('Next payment deadline', $docs, self::TODAY);
		$this->assertSame('2026-12-10', $r['value']);
		$this->assertSame('Next deadline: Vodafone GmbH on December 10, 2026 (in 11 days).', $r['text']);

		$r = AskParser::answer('Ultima fattura di Lumen', $docs, self::TODAY);
		$this->assertSame("L'ultima fattura di Lumen Energia S.p.A. è del 20.09.2026: 70,00 €.", $r['text']);
		$this->assertSame('lum2026-09-20', $r['value']['id']);
		$this->assertSame('line', $r['chart']['kind']);
		$this->assertSame(7000, end($r['chart']['values']), 'oldest to newest');
		$r = AskParser::answer('Letzte Rechnung von Vodafon', $docs, self::TODAY);
		$this->assertSame('Die letzte Rechnung von Vodafone GmbH ist vom 01.06.2026: 39,99 €.', $r['text']);
		$this->assertNull($r['chart']);

		$r = AskParser::answer("Spese mediche quest'anno rispetto all'anno scorso", $docs, self::TODAY);
		$this->assertSame(['current' => 19500, 'previous' => 15000, 'changePct' => 30.0], $r['value']);
		$this->assertSame("Spese mediche: 195,00 € quest'anno contro 150,00 € l'anno scorso (+30 %).", $r['text']);
		$this->assertSame(['compare', [15000, 19500]], [$r['chart']['kind'], $r['chart']['values']]);
		$r = AskParser::answer('Electricity this year vs last year', $docs, self::TODAY);
		$this->assertSame('Electricity: €257.00 this year vs €1,086.35 last year (-76.3 %).', $r['text']);

		$r = AskParser::answer('Wie viele Rechnungen seit Januar?', $docs, self::TODAY);
		$this->assertSame(7, $r['value'], '3 Lumen, 3 TeleNova, 1 Vodafone, no 2025 bills');
		$this->assertSame('7 Dokumente (Rechnungen) seit Januar gefunden.', $r['text']);
		$r = AskParser::answer('Mostrami le fatture di marzo 2025', $docs, self::TODAY);
		$this->assertSame(2, $r['value']);
		$this->assertSame('Ecco 2 documenti (Fatture) a marzo 2025.', $r['text']);
		$this->assertSame(['lum2025-03-20', 'sw3'], array_column($r['items'], 'id'));
		$r = AskParser::answer('Show my insurance documents', $docs, self::TODAY);
		$this->assertSame(['ins3', 'ins2', 'ins1'], array_column($r['items'], 'id'), 'newest first');
		$this->assertSame(['Felsenfest Versicherung AG', 'Hausrat Sicher AG'], $r['chart']['labels']);
	}

	public function testStructuredQueryCanBeAnswered(): void {
		$q = ['intent' => 'sum', 'filters' => ['type' => 'medical', 'period' => ['from' => '2026-01-01', 'to' => '2026-12-31', 'kind' => 'year', 'arg' => 2026]],
			'groupBy' => 'month', 'lang' => 'de', 'understood' => true, 'confidence' => 1.0];
		$r = AskParser::answer($q, $this->archive(), self::TODAY);
		$this->assertSame(19500, $r['value']);
		$this->assertSame('Du hast im Jahr 2026 195,00 € für Gesundheit ausgegeben (2 Belege).', $r['text']);
	}
}
