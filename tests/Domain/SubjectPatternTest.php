<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Analyzer;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Tests\TestCase;

/** issues #5 and #9: {original}, {subject}, {status}, {subcategory} in file name and folder patterns, and the subject extraction behind {subject} */
class SubjectPatternTest extends TestCase {
	private const DOC = ['date' => '2026-03-14', 'correspondent' => 'Stadtwerke', 'type' => 'invoice', 'title' => 'Rechnung Strom', 'subject' => 'Jahresabrechnung',
		'original' => '2017_Jahresertraegnisaufstellung.pdf', 'paid' => true, 'subcategory' => 'Strom'];

	public function testOriginalNameKeepsTheUploadedName(): void {
		$this->assertSame('2017_Jahresertraegnisaufstellung.pdf', Pattern::fileName('{original}', self::DOC, 'de', 'pdf'));
		$this->assertSame('2026-03-14 2017_Jahresertraegnisaufstellung.pdf', Pattern::fileName('{date} {original}', self::DOC + ['title' => ''], 'de', 'pdf'));
	}

	public function testSubjectStatusAndSubcategory(): void {
		$this->assertSame('2026-03-14_Stadtwerke_Jahresabrechnung_erledigt.pdf', Pattern::fileName('{date}_{correspondent}_{subject}_{status}', self::DOC, 'de', 'pdf'));
		$this->assertSame('2026-03-14_Stadtwerke_Jahresabrechnung_done.pdf', Pattern::fileName('{date}_{correspondent}_{subject}_{status}', self::DOC, 'en', 'pdf'));
		$this->assertSame('2026-03-14_Stadtwerke_Jahresabrechnung_fatto.pdf', Pattern::fileName('{date}_{correspondent}_{subject}_{status}', self::DOC, 'it', 'pdf'));
		$this->assertSame('Archive/Strom/2026', Pattern::folder('Archive/{subcategory}/{year}', self::DOC, 'en'));
	}

	public function testEmptyValuesVanish(): void {
		$open = ['paid' => false, 'subcategory' => null, 'subject' => ''] + self::DOC;
		$this->assertSame('2026-03-14_Stadtwerke_Rechnung Strom.pdf', Pattern::fileName('{date}_{correspondent}_{subject}_{status}', $open, 'de', 'pdf'), 'subject falls back to title, open document has no status');
		$bare = ['date' => '2026-03-14', 'correspondent' => 'ACME', 'type' => 'letter'];
		$this->assertSame('2026-03-14_ACME.pdf', Pattern::fileName('{date}_{correspondent}_{subject}_{status}_{subcategory}', $bare, 'de', 'pdf'));
		$this->assertSame('Archive/2026', Pattern::folder('Archive/{subcategory}/{year}', $bare, 'en'));
	}

	public function testSubjectIsShortened(): void {
		$v = Pattern::values(['subject' => str_repeat('abcdefghi ', 20)], 'en', false);
		$this->assertSame(60, mb_strlen($v['subject']));
	}

	public function testNewPlaceholdersAreKnown(): void {
		foreach (['subject', 'status', 'subcategory', 'original', 'title'] as $p) {
			$this->assertTrue(in_array($p, Pattern::PLACEHOLDERS, true), $p);
		}
		$this->assertSame([], Pattern::unknown('{date}_{subject}_{status}_{subcategory}'));
		$this->assertSame(['thema'], Pattern::unknown('{date}_{thema}'));
	}

	/** @return list<array{0:string,1:?string}> */
	private static function subjects(): array {
		return [
			["Stadtwerke Nordhafen GmbH\nMusterweg 1\n20095 Hamburg\n\nBetreff: Jahresabrechnung 2025 für Ihren Stromvertrag\n\nSehr geehrte Damen und Herren", 'Jahresabrechnung 2025 für Ihren Stromvertrag'],
			["Hausverwaltung Nord\n\nBetreff\nNebenkostenabrechnung 2025, Wohnung 12\n\nSehr geehrter Herr", 'Nebenkostenabrechnung 2025, Wohnung 12'],
			["Studio Rossi\nVia Roma 3\n\nOggetto: Richiesta di rimborso spese sanitarie 2026.\n\nGentile cliente", 'Richiesta di rimborso spese sanitarie 2026'],
			["ACME Ltd\n\nSubject: RE: AW: Your order #4471 has shipped\nDear customer", 'Your order #4471 has shipped'],
			["Allianz\n\nMahnung zur Beitragszahlung Hausrat\nSehr geehrte Damen und Herren", 'Mahnung zur Beitragszahlung Hausrat'],
			["Comune di Milano\n\nSollecito pagamento TARI 2025\nGentile contribuente", 'Sollecito pagamento TARI 2025'],
			["Betreff: Kündigung Mietvertrag Wohnung Gartenstraße 12 zum nächstmöglichen Zeitpunkt wegen Umzug ins Ausland", 'Kündigung Mietvertrag Wohnung Gartenstraße 12 zum'],
			["Firma X\nTel 0800 123\n\nSehr geehrte Damen und Herren,\nvielen Dank für Ihr Vertrauen.", null],
			["Firma\nBetreff: 12\nHallo zusammen", null],
			['', null],
		];
	}

	public function testSubjectExtraction(): void {
		foreach (self::subjects() as [$text, $want]) {
			$this->assertSame($want, Analyzer::subject($text), substr($text, 0, 40));
		}
	}

	public function testAnalyzeReturnsSubject(): void {
		$a = Analyzer::analyze("Stadtwerke Nordhafen GmbH\n\nBetreff: Jahresabrechnung 2025\n\nRechnungsbetrag 86,35 EUR", 'scan.pdf');
		$this->assertSame('Jahresabrechnung 2025', $a['subject']);
	}
}
