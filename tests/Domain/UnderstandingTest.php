<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\Classifier;
use OCA\Paperflow\Domain\Correspondents;
use OCA\Paperflow\Domain\Learner;
use OCA\Paperflow\Domain\Text;
use OCA\Paperflow\Domain\TypeDetector;
use OCA\Paperflow\Tests\TestCase;

class UnderstandingTest extends TestCase {
	public function testTypeKeywordsInThreeLanguages(): void {
		$cases = [
			['Rechnung Nr. 4711 Rechnungsdatum 01.02.2026 Gesamtbetrag 100,00 €', 'invoice'],
			['Fattura n. 12 del 3 marzo, imponibile 100, IVA 22%, totale da pagare 122 €', 'invoice'],
			['Invoice number INV-1, amount due 36.00 GBP', 'invoice'],
			['KASSENBON Bon-Nr 12 Summe 3,20 Gegeben 5,00 Rückgeld 1,80', 'receipt'],
			['DOCUMENTO COMMERCIALE di vendita, scontrino, totale 12,00 contanti resto 3,00', 'receipt'],
			['Ihr Mobilfunkvertrag: Vertragsbeginn, Mindestlaufzeit 24 Monate, Kündigungsfrist 1 Monat', 'contract'],
			['Versicherungsschein Hausratversicherung, Versicherungsnehmer Lena Fischer, Selbstbeteiligung', 'insurance'],
			['Polizza di assicurazione RC auto, premio annuo, franchigia, contraente', 'insurance'],
			['Finanzamt Lindenberg Bescheid für 2025 über Einkommensteuer festgesetzt', 'tax'],
			['Agenzia delle Entrate: dichiarazione dei redditi, IRPEF, codice tributo 4001, modello F24', 'tax'],
			['Kontoauszug Nr. 11 Alter Saldo 100 Neuer Saldo 200 Buchungstag Wertstellung', 'bank'],
			['Estratto conto: saldo iniziale, saldo finale, data valuta', 'bank'],
			['Gehaltsabrechnung Oktober: Bruttolohn, Lohnsteuer, Sozialversicherung, Auszahlungsbetrag', 'payslip'],
			['Busta paga - cedolino: retribuzione, INPS, netto in busta', 'payslip'],
			['Referto esami di laboratorio, paziente, diagnosi, medico', 'medical'],
			['Laborbefund für Patient, Diagnose, Dr. med. Roth, Rezept', 'medical'],
			['Warranty certificate, serial number KX, warranty valid until 2028', 'warranty'],
			['Dear Sam, we inform you about the inspection. Yours sincerely, Kind regards', 'letter'],
		];
		foreach ($cases as [$text, $type]) {
			$r = TypeDetector::detect($text);
			$this->assertSame($type, $r['type'], $text);
			$this->assertTrue($r['confidence'] >= 0.4, 'confidence for ' . $type . ' ' . $r['confidence']);
		}
		$this->assertSame('other', TypeDetector::detect('Lorem ipsum dolor sit amet')['type']);
		$this->assertSame('invoice', TypeDetector::detect('', 'Rechnung_Stadtwerke_2026.pdf')['type'], 'file name counts');
	}

	public function testAllSampleDocuments(): void {
		$n = 0;
		foreach ($this->samples() as $s) {
			$r = Analyzer::analyze($s['text'], $s['file'], ['today' => '2026-11-29', 'ownIbans' => [$s['ownIban']]]);
			$e = $s['expect'];
			$f = $s['file'];
			$this->assertSame($e['type'], $r['type'], $f . ' type');
			$this->assertSame($e['correspondent'], $r['correspondent'], $f . ' correspondent');
			$this->assertSame($e['date'], $r['date'], $f . ' date');
			if (isset($e['amount'])) {
				$this->assertSame($e['amount'], $r['amount'], $f . ' amount');
				$this->assertSame($e['currency'], $r['currency'], $f . ' currency');
			}
			if (isset($e['iban'])) {
				$this->assertSame($e['iban'], $r['iban'], $f . ' iban');
			}
			if (isset($e['invoiceNo'])) {
				$this->assertSame($e['invoiceNo'], $r['invoiceNo'], $f . ' invoice number');
			}
			if (isset($e['due'])) {
				$this->assertSame($e['due'], $r['due'], $f . ' due');
				$this->assertSame($e['dueKind'], $r['dueKind'], $f . ' due kind');
			}
			$this->assertTrue($r['confidence'] > 0.3 && $r['confidence'] <= 1, $f . ' confidence ' . $r['confidence']);
			$n++;
		}
		$this->assertTrue($n >= 20, 'at least 20 sample documents');
	}

	public function testOwnIbanIsNeverTheSender(): void {
		$t = "Kontor Bank AG\nKontoauszug\nKonto DE89 3704 0044 0532 0130 00\n";
		$r = Analyzer::analyze($t, '', ['ownIbans' => ['DE89370400440532013000']]);
		$this->assertNull($r['iban']);
	}

	public function testLetterheadVariants(): void {
		$this->assertSame('ACME GmbH', Correspondents::detect("ACME GmbH · Hauptstraße 1 · 10115 Berlin\nHerrn Max Muster\nRechnung")['name']);
		$this->assertSame('Vellaro S.r.l.', Correspondents::detect("Fattura\nVellaro S.r.l.\nVia Roma 1\n00100 Roma")['name']);
		$this->assertSame('Stadtwerke Nord GmbH', Correspondents::detect("STADTWERKE NORD GMBH\nPostfach 12\n")['name']);
		$d = Correspondents::detect("Hallo,\nanbei die Unterlagen.\nservice@gruenwald-solar.de");
		$this->assertSame('Gruenwald Solar', $d['name']);
		$this->assertSame('domain', $d['source']);
		$this->assertNull(Correspondents::detect(''));
		$this->assertSame('Studio Medico Ferri', Correspondents::detect("E Studio Medico Ferri\nViale Mazzini 9")['name'], 'OCR of a logo square');
		$this->assertSame('Kontor Bank AG', Correspondents::detect("I Kontor Bank AG\nBörsenplatz 1")['name']);
		$r = \OCA\Paperflow\Domain\Analyzer::analyze("Studio Medico Ferri\nReferto\nColesterolo totale 182 mg/dl\nDiagnosi: paziente", 'x.pdf');
		$this->assertNull($r['amount'], 'no currency, no amount');
	}

	public function testKnownCorrespondentByIdentifier(): void {
		$dir = [['name' => 'Stadtwerke', 'ibans' => ['DE89370400440532013000'], 'vats' => [], 'domains' => [], 'keys' => []],
			['name' => 'Other Corp', 'ibans' => [], 'vats' => ['DE298765431'], 'domains' => [], 'keys' => []]];
		$r = Correspondents::detect("Some Letterhead GmbH\nIBAN DE89 3704 0044 0532 0130 00", $dir);
		$this->assertSame('Stadtwerke', $r['name']);
		$this->assertSame('known:iban', $r['source']);
		$this->assertTrue($r['confidence'] >= 0.7);
		$r = Correspondents::detect("Brief\nUSt-IdNr. DE298765431", $dir);
		$this->assertSame('Other Corp', $r['name']);
	}

	public function testClassifierLearnsAndForgets(): void {
		$c = new Classifier();
		$this->assertSame([], $c->predict(['x']));
		for ($i = 0; $i < 3; $i++) {
			$c->train(Text::tokens('Stromrechnung Verbrauch Zählerstand Kilowattstunden Abschlag'), 'invoice');
			$c->train(Text::tokens('Kontoauszug Saldo Buchung Umsatz Wertstellung'), 'bank');
		}
		$p = $c->predict(Text::tokens('Zählerstand und Kilowattstunden im Abschlag'));
		$this->assertSame('invoice', array_key_first($p));
		$this->assertNear(1.0, array_sum($p), 1e-9, 'distribution');
		$this->assertSame(6, $c->docs());
		$c2 = Classifier::fromArray(json_decode(json_encode($c->toArray()), true));
		$this->assertSame($p, $c2->predict(Text::tokens('Zählerstand und Kilowattstunden im Abschlag')), 'serialisation round trip');
		for ($i = 0; $i < 3; $i++) {
			$c->untrain(Text::tokens('Kontoauszug Saldo Buchung Umsatz Wertstellung'), 'bank');
		}
		$this->assertSame(['invoice'], $c->labels(), 'label gone after untraining');
	}

	public function testVocabularyIsCapped(): void {
		$c = new Classifier();
		$words = [];
		for ($i = 0; $i < 2000; $i++) {
			$words[] = 'w' . base_convert((string)($i + 1000), 10, 36) . 'x';
		}
		$c->train($words, 'other');
		$this->assertTrue(strlen(json_encode($c->toArray())) < 40000);
	}

	/** the user corrects the type twice: the third document of that sender is classified the way the user wants */
	public function testLearningFromCorrections(): void {
		$doc = fn (int $n) => "Gruenwald Solar GmbH\nLindenweg 4\n80331 München\nAbrechnung Einspeisung Photovoltaik Anlage Nr. $n\nIhre Einspeisevergütung für den Zeitraum\nGutschrift 31$n,40 €\nservice@gruenwald-solar.de";
		$mem = Learner::empty();
		$first = Analyzer::analyze($doc(1), 'scan1.pdf', $mem + ['today' => '2026-11-29']);
		$this->assertTrue($first['type'] !== 'bank', 'not classified as wanted yet');
		$this->assertSame('Gruenwald Solar GmbH', $first['correspondent']);
		// user says: this is a "bank" document from "Gruenwald Solar"
		$mem = Learner::learn($mem, $doc(1), null, ['type' => 'bank', 'correspondent' => 'Gruenwald Solar', 'tags' => ['Solar'], 'detectedCorrespondent' => $first['correspondent']]);
		$mem = Learner::learn($mem, $doc(2), null, ['type' => 'bank', 'correspondent' => 'Gruenwald Solar', 'tags' => ['Solar'], 'detectedCorrespondent' => 'Gruenwald Solar GmbH']);
		$third = Analyzer::analyze($doc(3), 'scan3.pdf', $mem + ['today' => '2026-11-29']);
		$this->assertSame('bank', $third['type'], 'learned type');
		$this->assertSame('Gruenwald Solar', $third['correspondent'], 'learned name');
		$this->assertSame(['Solar'], $third['tags'], 'learned tag');
		$this->assertTrue($third['correspondentConfidence'] >= 0.7);
		$this->assertSame(['gruenwald-solar.de'], $mem['directory'][0]['domains']);
		// re-learning the same document with a different answer replaces the first answer
		$mem2 = Learner::learn($mem, $doc(2), ['type' => 'bank', 'correspondent' => 'Gruenwald Solar', 'tags' => ['Solar']], ['type' => 'invoice', 'correspondent' => 'Gruenwald Solar', 'tags' => []]);
		$this->assertSame(['bank' => 1, 'invoice' => 1], $mem2['corrStats']['Gruenwald Solar']['types']);
		$this->assertSame(2, $mem2['corrStats']['Gruenwald Solar']['docs']);
	}

	/** a model taught only invoices must not turn an insurance policy or a letter into an invoice */
	public function testModelDoesNotOverrideUnseenTypes(): void {
		$mem = Learner::empty();
		foreach ($this->samples() as $s) {
			if ($s['expect']['type'] === 'invoice') {
				$mem = Learner::learn($mem, $s['text'], null, ['type' => 'invoice', 'correspondent' => $s['expect']['correspondent'], 'tags' => []]);
			}
		}
		foreach ($this->samples() as $s) {
			if (in_array($s['expect']['type'], ['insurance', 'letter', 'contract', 'warranty'], true)) {
				$r = Analyzer::analyze($s['text'], $s['file'], $mem + ['today' => '2026-11-29']);
				$this->assertSame($s['expect']['type'], $r['type'], $s['file']);
				$this->assertSame($s['expect']['correspondent'], $r['correspondent'], $s['file']);
			}
		}
		// automatic filing does not train the classifiers, only the directory
		$m2 = Learner::learn(Learner::empty(), "ACME GmbH\nIBAN DE89 3704 0044 0532 0130 00", null, ['type' => 'invoice', 'correspondent' => 'ACME GmbH', 'tags' => []], [], false);
		$this->assertSame(0, \OCA\Paperflow\Domain\Classifier::fromArray($m2['typeModel'])->docs());
		$this->assertSame(['DE89370400440532013000'], $m2['directory'][0]['ibans']);
		$m3 = Learner::forget($m2, "ACME GmbH", ['type' => 'invoice', 'correspondent' => 'ACME GmbH', 'tags' => [], 'trained' => false]);
		$this->assertSame([], $m3['corrStats']);
	}

	public function testDirectoryMovesIdentifiersToTheConfirmedName(): void {
		$dir = Learner::rememberCorrespondent([], 'Wrong Guess', ['ibans' => ['DE89370400440532013000'], 'vats' => [], 'domains' => []]);
		$dir = Learner::rememberCorrespondent($dir, 'Right Name', ['ibans' => ['DE89370400440532013000'], 'vats' => [], 'domains' => []], 'Wrong Guess');
		$this->assertSame([], $dir[0]['ibans']);
		$this->assertSame(['DE89370400440532013000'], $dir[1]['ibans']);
		$this->assertSame(['wrong guess'], $dir[1]['keys']);
		$this->assertSame('Right Name', Correspondents::detect("Wrong Guess\nIBAN DE89 3704 0044 0532 0130 00", $dir)['name']);
	}

	public function testTitleAndHighlights(): void {
		$r = Analyzer::analyze("ACME GmbH\nBetreff: Ihre Bestellung 4711\nRechnungsdatum 01.10.2026\nGesamtbetrag 12,00 €\nIBAN DE89 3704 0044 0532 0130 00", 'x.pdf', ['today' => '2026-11-29']);
		$this->assertSame('Ihre Bestellung 4711', $r['title']);
		$this->assertSame('01.10.2026', $r['highlights']['date']);
		$this->assertSame('12,00', $r['highlights']['amount']);
		$this->assertSame('DE89 3704 0044 0532 0130 00', $r['highlights']['iban']);
	}

	public function testNoTextMeansLowConfidence(): void {
		$r = Analyzer::analyze('', 'IMG_0001.jpg');
		$this->assertTrue($r['confidence'] < 0.2);
		$this->assertSame('other', $r['type']);
	}
}
