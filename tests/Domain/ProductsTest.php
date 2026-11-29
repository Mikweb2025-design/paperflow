<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\Products;
use OCA\Paperflow\Tests\TestCase;

class ProductsTest extends TestCase {
	public function testProductLines(): void {
		$this->assertSame('Waschmaschine AquaPro 8 kg', Products::product("MediaWelt\nWaschmaschine AquaPro 8 kg, Seriennummer AQ8-1  1  549,00\nGesamtbetrag 589,00", 'invoice'));
		$this->assertSame('Prodotto: occhiali da vista, montatura titanio', Products::product("Prodotto: occhiali da vista, montatura titanio, numero di serie TX-99812.", 'warranty'));
		$this->assertNull(Products::product("Strom Oktober\nGesamtbetrag 72,40", 'invoice'));
		$this->assertNull(Products::product("Laptop", 'contract'), 'only purchases');
		$this->assertSame('Thank you for buying the Kestrel KX-4K monitor.', Products::product("Warranty certificate\nThank you for buying the Kestrel KX-4K monitor.", 'warranty'));
	}

	public function testPeriods(): void {
		$this->assertSame('monthly', Products::period('Tarif Flex, monatlicher Grundpreis 19,99 EUR'));
		$this->assertSame('yearly', Products::period('Premio annuo: 612,00 EUR'));
		$this->assertSame('yearly', Products::period('Jahresbeitrag 189,40 EUR'));
		$this->assertSame('quarterly', Products::period('payable quarterly'));
		$this->assertNull(Products::period('Rechnung Strom Oktober'));
	}
}
