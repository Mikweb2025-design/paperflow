<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\Stats;
use OCA\Paperflow\Domain\PayRun;
use OCA\Paperflow\Domain\Recurrence;
use OCA\Paperflow\Domain\Cashflow;
use OCA\Paperflow\Domain\Warranty;
use OCA\Paperflow\Domain\ExpenseReport;
use OCA\Paperflow\Tests\TestCase;

class CustomTypeCapabilitiesTest extends TestCase {
	private function records(string $type, array $types): array {
		$docs = [];
		foreach (['2026-10-12', '2026-11-12', '2026-12-12'] as $i => $date) {
			$docs[] = CustomTypes::annotate(['id' => $i + 1, 'type' => $type, 'status' => 'filed', 'correspondent' => 'Example Services',
				'date' => $date, 'amount' => 10000, 'currency' => 'EUR', 'paid' => false, 'due' => $date, 'dueKind' => 'payment',
				'iban' => 'DE89370400440532013000', 'invoiceNo' => 'INV-' . $i, 'product' => 'Example appliance', 'tags' => [],
				'text' => 'Monthly service fee', 'name' => 'example.pdf'], $types);
		}
		return $docs;
	}
	public function testInvoiceCapabilitiesRetainTheCustomIdentity(): void {
		[$type, $errors] = CustomTypes::build(['label' => 'Service invoice', 'baseType' => 'invoice', 'spending' => true], []);
		$this->assertSame([], $errors);
		$docs = $this->records('c1', [$type]);
		$this->assertSame('c1', $docs[0]['type']);
		$this->assertSame('invoice', $docs[0]['baseType']);
		$this->assertCount(3, PayRun::candidates($docs, '2026-12-16')['items']);
		$subscriptions = Recurrence::analyze($docs, '2026-12-16');
		$this->assertCount(1, $subscriptions['items']);
		$this->assertSame('c1', $subscriptions['items'][0]['type']);
		$flow = Cashflow::build($docs, $subscriptions, '2026-12-16');
		$this->assertSame(30000, array_sum($flow['history']['out']));
		$this->assertCount(3, Warranty::analyze($docs, '2026-12-16')['items']);
		$this->assertCount(3, ExpenseReport::candidates($docs, [])['items']);
	}
	public function testSpendingFlagDoesNotMakeAnUnrelatedTypePayable(): void {
		[$type] = CustomTypes::build(['label' => 'Personal expense', 'spending' => true], []);
		$docs = $this->records('c1', [$type]);
		$this->assertSame('c1', $docs[0]['baseType']);
		$this->assertCount(0, PayRun::candidates($docs, '2026-12-16')['items']);
		$this->assertCount(0, Recurrence::analyze($docs, '2026-12-16')['items']);
		$this->assertSame(30000, array_sum(Cashflow::build($docs, ['items' => []], '2026-12-16')['history']['out']));
		$this->assertSame(30000, Stats::overview($docs, '2026-12-16', 12, CustomTypes::spendingTypes([$type]))['totals']['spentYear']);
		$type['spending'] = false;
		$docs = $this->records('c1', [$type]);
		$this->assertSame(0, array_sum(Cashflow::build($docs, ['items' => []], '2026-12-16')['history']['out']));
	}
	public function testExplicitSpendingOverridesPayslipIncomeInCashflow(): void {
		[$type] = CustomTypes::build(['label' => 'Payroll cost', 'baseType' => 'payslip'], []);
		$flow = Cashflow::build($this->records('c1', [$type]), ['items' => []], '2026-12-16');
		$this->assertSame(30000, array_sum($flow['history']['in']));
		$type['spending'] = true;
		$flow = Cashflow::build($this->records('c1', [$type]), ['items' => []], '2026-12-16');
		$this->assertSame(30000, array_sum($flow['history']['out']));
		$this->assertSame(0, array_sum($flow['history']['in']));
	}
	public function testBaseTypeValidationEditingAndIsolation(): void {
		[$type, $errors] = CustomTypes::build(['label' => 'School letter', 'baseType' => 'letter'], []);
		$this->assertSame([], $errors);
		$this->assertSame('letter', CustomTypes::normalize([$type])[0]['baseType']);
		$this->assertSame('letter', CustomTypes::build(['label' => 'Parent letter'], [$type], 'c1')[0]['baseType']);
		$this->assertFalse(isset(CustomTypes::build(['baseType' => ''], [$type], 'c1')[0]['baseType']));
		foreach (['c2', 'invalid', [], true] as $base) {
			$this->assertContains('baseType', CustomTypes::build(['label' => 'Invalid', 'baseType' => $base], [])[1]);
		}
		$this->assertSame('c1', CustomTypes::annotate(['type' => 'c1'], [])['baseType'], 'foreign type definitions are not applied');
		$this->assertSame('invoice', CustomTypes::annotate(['type' => 'invoice'], [$type])['baseType']);
	}
}
