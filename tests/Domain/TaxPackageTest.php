<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\TaxPackage;
use OCA\Paperflow\Tests\TestCase;

class TaxPackageTest extends TestCase {
	private function d(string $id, string $type, string $corr, string $date, ?int $amount, string $text = '', array $tags = [], array $extra = []): array {
		return $extra + ['id' => $id, 'type' => $type, 'correspondent' => $corr, 'date' => $date, 'amount' => $amount, 'currency' => 'EUR', 'text' => $text, 'tags' => $tags];
	}

	private function german(): array {
		return [
			$this->d('h1', 'invoice', 'Sanitär Klempner Rohrfrei GmbH', '2025-03-04', 48790, 'Rechnung Reparatur Heizung, Arbeitslohn 2 Std., Material'),
			$this->d('h2', 'invoice', 'Malerbetrieb Pinselstrich', '2025-08-21', 125000, 'Malerarbeiten Wohnzimmer, Arbeitskosten 900,00'),
			$this->d('s1', 'letter', 'Tierschutz Lindenhof e.V.', '2025-12-15', 10000, 'Zuwendungsbestätigung über Geldzuwendungen an gemeinnützige Körperschaften. Spende 100,00'),
			$this->d('k1', 'medical', 'Zahnarztpraxis Dr. Weiß', '2025-05-10', 34000, 'Rechnung Behandlung, Eigenanteil'),
			$this->d('k2', 'receipt', 'Linden-Apotheke', '2025-05-12', 1890, 'Apotheke Zuzahlung Rezept'),
			$this->d('v1', 'insurance', 'Felsenfest Versicherung AG', '2025-01-15', 32550, 'Beitragsrechnung Haftpflichtversicherung'),
			$this->d('c1', 'invoice', 'Kita Sonnenschein', '2025-02-01', 21000, 'Elternbeitrag Kindertagesstätte Februar'),
			$this->d('w1', 'receipt', 'Fachbuch Verlag Seitenwind', '2025-04-02', 5990, 'Fachliteratur Steuerrecht'),
			$this->d('g1', 'invoice', 'Gartenpflege Grünfink', '2025-10-01', 18000, 'Gartenpflege Herbstschnitt'),
			// manual tag: the laptop is a work expense although nothing in the text says so
			$this->d('t1', 'invoice', 'Elektro Blitz GmbH', '2025-09-09', 89900, 'Rechnung Notebook Falke 14', ['tax:werbungskosten']),
			// a tag excludes it although it looks medical
			$this->d('x1', 'medical', 'Praxis Dr. Sommer', '2025-06-01', 5000, 'Attest Sportverein', ['tax:none']),
			// not relevant: groceries, payslip, bank statement, another year
			$this->d('n1', 'receipt', 'Supermarkt Frischeck', '2025-03-03', 4570, 'Kassenbon Brot Milch'),
			$this->d('n2', 'payslip', 'Arbeitgeber AG', '2025-03-31', 310000, 'Gehaltsabrechnung, Fortbildung'),
			$this->d('n3', 'bank', 'Kontor Bank AG', '2025-04-30', null, 'Kontoauszug, Überweisung Apotheke'),
			$this->d('n4', 'medical', 'Zahnarztpraxis Dr. Weiß', '2024-11-10', 9900, 'Behandlung'),
			// same day, same sender, same amount: unique file names
			$this->d('k3', 'receipt', 'Linden-Apotheke', '2025-05-12', 1890, 'Apotheke Zuzahlung'),
		];
	}

	public function testCategorizeGerman(): void {
		$expect = ['h1' => 'handwerker', 'h2' => 'handwerker', 's1' => 'spenden', 'k1' => 'krankheit', 'k2' => 'krankheit', 'v1' => 'vorsorge', 'c1' => 'kinderbetreuung',
			'w1' => 'werbungskosten', 'g1' => 'haushaltsnah', 't1' => 'werbungskosten', 'x1' => null, 'n1' => null, 'n2' => null, 'n3' => null];
		foreach ($this->german() as $d) {
			if (!array_key_exists($d['id'], $expect)) {
				continue;
			}
			$c = TaxPackage::categorize($d, 'DE');
			$this->assertSame($expect[$d['id']], $c['key'] ?? null, $d['id'] . ' ' . json_encode($c));
		}
		$this->assertSame('tag', TaxPackage::categorize($this->german()[9], 'DE')['source']);
		// a tag with the label works too, and Austria uses the German rules
		$this->assertSame('spenden', TaxPackage::categorize($this->d('z', 'other', 'Verein', '2025-01-01', 100, '', ['Spenden']), 'AT')['key']);
		$this->assertSame('handwerker', TaxPackage::categorize($this->d('z', 'other', 'X', '2025-01-01', 100, '', ['steuer:handwerker']), 'DE')['key']);
	}

	public function testGermanPackage(): void {
		$p = TaxPackage::build($this->german(), 2025, 'DE');
		$this->assertSame('de', $p['lang']);
		$this->assertSame('Steuer 2025', $p['root']);
		$keys = array_column($p['categories'], 'key');
		$this->assertSame(['werbungskosten', 'handwerker', 'haushaltsnah', 'spenden', 'krankheit', 'vorsorge', 'kinderbetreuung'], $keys, 'rule order, empty categories left out');
		$by = array_column($p['categories'], null, 'key');
		$this->assertSame(48790 + 125000, $by['handwerker']['total']);
		$this->assertSame(2, $by['handwerker']['count']);
		$this->assertSame(34000 + 1890 + 1890, $by['krankheit']['total']);
		$this->assertSame(5990 + 89900, $by['werbungskosten']['total']);
		$this->assertSame('Handwerkerleistungen (§35a)', $by['handwerker']['label']);
		$this->assertSame('02 Handwerkerleistungen_35a', $by['handwerker']['folder']);
		$this->assertTrue(str_contains((string)$by['handwerker']['note'], '1.200'));
		$total = 48790 + 125000 + 10000 + 34000 + 1890 + 1890 + 32550 + 21000 + 5990 + 18000 + 89900;
		$this->assertSame($total, $p['total']);
		$this->assertSame(4, $p['skipped'], 'x1, n1, n2, n3; 2024 is not even looked at');
		$paths = array_column($p['files'], 'path');
		$this->assertSame(count($paths), count(array_unique($paths)), 'unique paths');
		$this->assertContains('Steuer 2025/05 Krankheitskosten/2025-05-12_Linden-Apotheke_18.90EUR.pdf', $paths);
		$this->assertContains('Steuer 2025/05 Krankheitskosten/2025-05-12_Linden-Apotheke_18.90EUR_2.pdf', $paths);
		$this->assertContains('Steuer 2025/02 Handwerkerleistungen_35a/2025-03-04_Sanitar_Klempner_Rohrfrei_GmbH_487.90EUR.pdf', $paths);
		$this->assertContains('Steuer 2025/Steuerunterlagen_2025.csv', $paths);
		$this->assertContains('Steuer 2025/00 Steuerunterlagen_2025.pdf', $paths);
		$this->assertCount(13, $p['files'], '11 documents + csv + summary');
		foreach ($p['files'] as $f) {
			$this->assertTrue(str_starts_with($f['path'], 'Steuer 2025/') && !str_contains(substr($f['path'], 12), '..'), $f['path']);
		}
		// CSV: semicolons and decimal comma for German Excel, header, one line per document, totals
		$lines = explode("\r\n", trim($p['csv']));
		$this->assertSame('Datum;Kategorie;Absender;Betrag;Currency;Datei', $lines[0]);
		$this->assertSame('2025-01-15;Versicherungen & Vorsorge;Felsenfest Versicherung AG;325,50;EUR;06 Versicherungen_Vorsorge/2025-01-15_Felsenfest_Versicherung_AG_325.50EUR.pdf', $lines[1]);
		$this->assertContains('Handwerkerleistungen (§35a);2;1737,90;EUR', $lines);
		$this->assertSame('Gesamt;11;' . number_format($total / 100, 2, ',', '') . ';EUR', end($lines));
		// PDF summary page
		$s = $p['summary'];
		$this->assertSame('Steuerunterlagen 2025', $s['title']);
		$this->assertCount(7, $s['rows']);
		$this->assertSame('1.737,90 EUR', $s['rows'][1]['totalText']);
		$this->assertSame(round(173790 / $total, 3), $s['rows'][1]['share']);
		$this->assertCount(2, $s['notes'], 'handwerker and haushaltsnah');
	}

	public function testItalianPackage(): void {
		$docs = [
			$this->d('f1', 'receipt', 'Farmacia Centrale Sol', '2025-02-11', 2350, 'Scontrino parlante farmacia, codice fiscale'),
			$this->d('f2', 'medical', 'Studio Dentistico Sorriso', '2025-03-01', 18000, 'Fattura prestazione odontoiatrica'),
			$this->d('m1', 'letter', 'Banca Fittizia S.p.A.', '2025-02-28', 143000, 'Certificazione interessi passivi mutuo prima casa anno 2024'),
			$this->d('r1', 'invoice', 'Infissi Luminosi S.r.l.', '2025-06-20', 450000, 'Sostituzione infissi, risparmio energetico, pagamento con bonifico parlante'),
			$this->d('a1', 'insurance', 'Assicurazioni Quercia S.p.A.', '2025-04-01', 60000, 'Polizza vita, premio annuo'),
			$this->d('i1', 'invoice', 'Università di Borgofermo', '2025-09-15', 95000, 'Tasse universitarie a.a. 2025/26'),
			$this->d('d1', 'letter', 'Amici del Bosco ODV', '2025-12-01', 5000, 'Ricevuta erogazione liberale, donazione'),
			$this->d('v1', 'invoice', 'Clinica Veterinaria Zampa', '2025-07-07', 12000, 'Visita veterinaria cane'),
			$this->d('x', 'invoice', 'Ferramenta Bullone', '2025-07-07', 1200, 'Viti e tasselli'),
			$this->d('b', 'bank', 'Banca Fittizia S.p.A.', '2025-03-31', null, 'Estratto conto: interessi mutuo addebitati'),
		];
		$p = TaxPackage::build($docs, 2025, 'IT');
		$this->assertSame('it', $p['lang']);
		$this->assertSame('Dichiarazione 2025', $p['root']);
		$by = array_column($p['categories'], null, 'key');
		$this->assertSame(['spese_mediche', 'interessi_mutuo', 'ristrutturazioni', 'assicurazioni', 'istruzione', 'donazioni', 'veterinarie'], array_keys($by));
		$this->assertSame(2350 + 18000, $by['spese_mediche']['total']);
		$this->assertSame(['m1'], $by['interessi_mutuo']['docIds'], 'a bank statement needs stronger evidence than "interessi mutuo"');
		$this->assertSame('Ristrutturazioni e bonus', $by['ristrutturazioni']['label']);
		$this->assertSame(2, $p['skipped']);
		$lines = explode("\r\n", trim($p['csv']));
		$this->assertSame('Data;Categoria;Mittente;Importo;Currency;File', $lines[0]);
		$this->assertSame('Totale complessivo;8;' . number_format($p['total'] / 100, 2, ',', '') . ';EUR', end($lines));
		$this->assertSame('Documenti fiscali 2025', $p['summary']['title']);
		$this->assertTrue(str_contains(implode(' ', $p['summary']['notes']), '129,11'));
		// German interface language for an Italian return
		$de = TaxPackage::build($docs, 2025, 'IT', ['lang' => 'de', 'root' => 'Steuer Italien']);
		$this->assertSame('Krankheitskosten', $de['categories'][0]['label']);
		$this->assertTrue(str_starts_with($de['files'][0]['path'], 'Steuer Italien/'));
	}

	public function testGenericEnglishFallback(): void {
		$docs = [
			$this->d('a', 'medical', 'Riverside Clinic Ltd', '2025-05-05', 12000, 'Consultation, prescription'),
			$this->d('b', 'letter', 'Green Fields Foundation', '2025-06-06', 2500, 'Thank you for your donation to our charity'),
			$this->d('c', 'invoice', 'Bright Spark Electricians', '2025-07-07', 30000, 'Electrician repair works'),
			$this->d('d', 'invoice', 'Bright Spark Electricians', '2025-07-07', 4500, 'Repair, "quoted" item', [], ['currency' => 'GBP']),
		];
		$p = TaxPackage::build($docs, 2025, 'FR');
		$this->assertSame('en', $p['lang']);
		$this->assertSame('Tax 2025', $p['root']);
		$by = array_column($p['categories'], null, 'key');
		$this->assertSame(['medical', 'donations', 'home'], array_keys($by));
		$this->assertSame(30000, $by['home']['total'], 'other currencies are kept apart');
		$this->assertSame(['GBP' => 4500], $by['home']['other']);
		$lines = explode("\r\n", trim($p['csv']));
		$this->assertSame('Date,Category,Sender,Amount,Currency,File', $lines[0]);
		$this->assertContains('Medical costs,1,120.00,EUR', $lines);
		$this->assertTrue(str_contains($p['files'][3]['path'], '45.00GBP'));
		$this->assertSame('Bright_Spark_Electricians', TaxPackage::safeName('Bright Spark Electricians'));
		$this->assertSame('Muller_Sohne_Co.KG', TaxPackage::safeName('Müller & Söhne Co.KG'));
		$this->assertSame('doc', TaxPackage::safeName('../..'));
		$q = TaxPackage::build([$this->d('q', 'medical', 'Smith, Jones & "Partners"', '2025-01-02', 100, 'doctor')], 2025, 'EN');
		$this->assertTrue(str_contains($q['csv'], ',"Smith, Jones & ""Partners""",1.00,EUR,'), 'CSV quoting');
		$empty = TaxPackage::build([], 2025, 'DE');
		$this->assertSame([], $empty['categories']);
		$this->assertSame(0, $empty['total']);
	}
}
