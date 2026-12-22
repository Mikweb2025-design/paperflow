<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Duplicates;
use OCA\Paperflow\Domain\Predecessor;
use OCA\Paperflow\Tests\TestCase;

class PredecessorTest extends TestCase {
	private const LETTER = 'Sehr geehrte Frau Beispiel anbei erhalten Sie die Beitragsrechnung für das kommende Versicherungsjahr Der Beitrag wird zum Jahresbeginn fällig Bitte überweisen Sie den Betrag auf unser Konto Bei Fragen erreichen Sie uns werktags von acht bis achtzehn Uhr Mit freundlichen Grüßen Ihre Nordstern Versicherung ';
	private const OTHER = 'Wir bestätigen den Eingang Ihrer Schadenmeldung vom Wochenende und haben einen Gutachter beauftragt der sich telefonisch bei Ihnen melden wird um einen Termin für die Besichtigung der Wohnung zu vereinbaren Halten Sie bitte Fotos und Belege bereit ';

	private function doc(int $id, string $date, array $refs = [], string $text = self::LETTER, array $x = []): array {
		return $x + ['id' => $id, 'type' => 'insurance', 'date' => $date, 'refs' => $refs, 'signature' => Duplicates::signature($text . $date), 'amount' => 10000 + $id, 'invoiceNo' => null];
	}

	public function testMostRecentOfTheSameLetter(): void {
		$r = Predecessor::find($this->doc(9, '2026-11-14'), [$this->doc(1, '2024-11-10'), $this->doc(2, '2025-11-12'), $this->doc(3, '2026-03-01', [], self::OTHER), $this->doc(4, '2027-01-01')]);
		$this->assertSame([2, 'match'], [$r['id'], $r['why']], 'last year, not the claim letter in between and not a newer one');
	}

	public function testContractNumbers(): void {
		$new = $this->doc(9, '2026-11-14', ['policy' => 'HR-445512']);
		$this->assertSame(1, Predecessor::find($new, [$this->doc(1, '2024-11-10', ['policy' => 'HR 445 512']), $this->doc(2, '2025-11-12', ['policy' => 'KF-990001'])])['id'], 'the other policy is closer but another contract');
		$this->assertNull(Predecessor::find($new, [$this->doc(2, '2025-11-12', ['policy' => 'KF-990001'])])['id']);
		$this->assertNull(Predecessor::find($this->doc(9, '2026-11-14', ['customer' => '4711-01']), [$this->doc(2, '2025-11-12', ['customer' => '4711-02'])])['id'], 'another customer');
		$this->assertSame(2, Predecessor::find($this->doc(9, '2026-11-14', ['customer' => 'K-88', 'contract' => 'V-2001']), [$this->doc(2, '2025-11-12', ['customer' => 'K-99999', 'contract' => 'V-2O01'])])['id'], 'O read as 0, same contract');
	}

	public function testAmbiguousIsNoPair(): void {
		$r = Predecessor::find($this->doc(9, '2026-11-14'), [$this->doc(1, '2025-11-10', ['policy' => 'HR-445512']), $this->doc(2, '2025-11-12', ['policy' => 'KF-990001'])]);
		$this->assertSame([null, 'ambiguous'], [$r['id'], $r['why']]);
		$twin = Predecessor::find($this->doc(9, '2026-11-14'), [$this->doc(1, '2025-11-12'), $this->doc(2, '2025-11-12')]);
		$this->assertSame('ambiguous', $twin['why'], 'two bills of the same day');
	}

	public function testNoPairRatherThanAWrongOne(): void {
		$new = $this->doc(9, '2026-11-14');
		$this->assertSame('none', Predecessor::find($new, [])['why']);
		$this->assertNull(Predecessor::find($new, [$new])['id'], 'not itself');
		$this->assertNull(Predecessor::find($new, [$this->doc(1, '2026-11-12')])['id'], 'two days before');
		$this->assertNull(Predecessor::find($new, [$this->doc(1, '2025-11-12', [], self::OTHER)])['id'], 'another letter');
		$this->assertNull(Predecessor::find($new, [$this->doc(1, '2025-11-12', [], self::LETTER, ['type' => 'letter'])])['id'], 'another type without a contract number');
		$this->assertNull(Predecessor::find($new, [$this->doc(1, '2020-11-12')])['id'], 'six years without a number');
		$shop = ['type' => 'receipt'];
		$this->assertNull(Predecessor::find($this->doc(9, '2026-11-14', [], self::LETTER, $shop), [$this->doc(1, '2026-10-12', [], self::LETTER, $shop)])['id'], 'shopping twice');
		$this->assertNull(Predecessor::find($this->doc(9, '2026-11-14', [], self::LETTER, ['signature' => null]), [$this->doc(1, '2025-11-12')])['id'], 'no text');
		$bill = ['invoiceNo' => 'R-77', 'amount' => 500];
		$this->assertNull(Predecessor::find($this->doc(9, '2026-11-14', [], self::LETTER, $bill), [$this->doc(1, '2026-10-20', [], self::LETTER, $bill)])['id'], 'a reminder for the same bill');
	}
}
