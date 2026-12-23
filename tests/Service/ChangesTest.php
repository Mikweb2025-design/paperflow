<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Duplicates;
use OCA\Paperflow\Service\Changes;
use OCA\Paperflow\Service\Insights;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;

class ChangesFakeStore extends Store {
	/** @param array<int,array> $rows id => document with uid and text */
	public function __construct(public array $rows) {}
	private function mine(string $uid): array { return array_filter($this->rows, static fn ($r) => $r['uid'] === $uid); }
	public function getDoc(string $uid, int $id): ?array { return $this->mine($uid)[$id] ?? null; }
	public function getText(string $uid, int $id): string { return $this->mine($uid)[$id]['text'] ?? ''; }
	public function texts(string $uid, array $ids, int $cap = 6000): array { return array_map(static fn ($r) => mb_substr($r['text'], 0, $cap), array_intersect_key($this->mine($uid), array_flip($ids))); }
	public function correspondentNames(string $uid): array { return array_values(array_unique(array_column($this->mine($uid), 'correspondent'))); }
	public function docs(string $uid, array $f = [], int $limit = 500, int $offset = 0): array {
		$out = array_values(array_filter($this->mine($uid), static fn ($r) => !isset($f['correspondents']) || in_array($r['correspondent'], $f['correspondents'], true)));
		usort($out, static fn ($a, $b) => strcmp($b['date'], $a['date']) ?: $b['id'] <=> $a['id']);
		return $out;
	}
}
class ChangesFakeSettings extends Settings {
	public array $values = [];
	public function __construct() {}
	public function json(string $uid, string $key, array $default): array { return $this->values[$uid][$key] ?? $default; }
	public function setJson(string $uid, string $key, array $value): void { $this->values[$uid][$key] = $value; }
	public function customTypes(string $uid): array { return []; }
}
class ChangesFakeProcessor extends Processor {
	public function __construct() {}
	public function memory(string $uid, ?int $spaceId = null): array { return []; }
}
class ChangesFakeInsights extends Insights {
	public function __construct() {}
	public function today(): string { return '2026-12-22'; }
}

class ChangesTest extends TestCase {
	private ChangesFakeSettings $settings;

	private function doc(int $id, string $date, int $cents, array $x = []): array {
		$text = 'Nordstern Versicherung AG Beitragsrechnung für Ihre Hausratversicherung. Policennummer: HR-445512' . "\n" . 'Ihr Jahresbeitrag beträgt ' . number_format($cents / 100, 2, ',', '.') . " EUR.\nSelbstbeteiligung je Schadenfall: 150,00 EUR\nVielen Dank für Ihr Vertrauen und freundliche Grüße aus Hamburg.";
		return $x + ['id' => $id, 'uid' => 'lena', 'name' => "$id.pdf", 'correspondent' => 'Nordstern Versicherung AG', 'type' => 'insurance', 'date' => $date, 'amount' => $cents, 'currency' => 'EUR', 'pages' => 1, 'status' => 'filed',
			'dupOf' => null, 'minhash' => Duplicates::signature($text), 'invoiceNo' => null, 'iban' => null, 'tags' => [], 'fields' => [], 'due' => null, 'text' => $text];
	}

	private function changes(array $docs): Changes {
		$this->settings = new ChangesFakeSettings();
		return new Changes(new ChangesFakeStore(array_column($docs, null, 'id')), $this->settings, new ChangesFakeProcessor(), new ChangesFakeInsights());
	}

	public function testNewVersionMarkedAsDuplicateStillCounts(): void {
		$s = $this->changes([$this->doc(1, '2025-11-12', 41280), $this->doc(2, '2026-11-16', 44710, ['dupOf' => 1]), $this->doc(3, '2026-11-16', 44710, ['dupOf' => 2])]);
		$r = $s->forDoc('lena', 2);
		$this->assertSame([1, 'auto'], [$r['prev']['id'], $r['how']]);
		$this->assertSame(3430, $r['yearly']['cents']);
		$o = $s->overview('lena');
		$this->assertCount(1, $o['items'], 'the second scan of the same letter is no change of its own');
		$this->assertSame([2, 1], [$o['items'][0]['doc']['id'], $o['items'][0]['prev']['id']]);
	}

	public function testUnchangedAndSingleLetters(): void {
		$this->assertSame([[], 1], [($o = $this->changes([$this->doc(1, '2025-11-12', 41280), $this->doc(2, '2026-11-16', 41280)])->overview('lena'))['items'], $o['quiet']]);
		$this->assertSame([], $this->changes([$this->doc(1, '2026-11-16', 41280)])->overview('lena')['items']);
		$this->assertSame(0, $this->changes([])->overview('lena')['compared']);
	}

	public function testAnOlderChangeIsFoundBehindUnchangedLetters(): void {
		$o = $this->changes([$this->doc(1, '2025-06-01', 1000), $this->doc(2, '2025-12-01', 1200), $this->doc(3, '2026-06-01', 1200), $this->doc(4, '2026-12-01', 1200)])->overview('lena');
		$this->assertSame([1, 2, 1], [count($o['items']), $o['items'][0]['doc']['id'], $o['items'][0]['prev']['id']]);
	}

	public function testPickingByHand(): void {
		$s = $this->changes([$this->doc(1, '2024-11-12', 39820), $this->doc(2, '2025-11-12', 41280), $this->doc(3, '2026-11-16', 44710), $this->doc(9, '2025-11-12', 5, ['uid' => 'tom'])]);
		$this->assertTrue($s->pick('lena', 3, 1));
		$this->assertSame([1, 'manual'], [$s->forDoc('lena', 3)['prev']['id'], $s->forDoc('lena', 3)['how']]);
		$this->assertTrue($s->pick('lena', 3, 0));
		$this->assertSame([null, 'off'], [$s->forDoc('lena', 3)['prev'], $s->forDoc('lena', 3)['how']]);
		$this->assertTrue($s->pick('lena', 3, null));
		$this->assertSame(2, $s->forDoc('lena', 3)['prev']['id']);
		$this->assertFalse($s->pick('lena', 3, 9), 'a document of someone else');
		$this->assertFalse($s->pick('lena', 9, 1), 'a document of someone else');
		$this->assertFalse($s->pick('lena', 3, 3), 'itself');
		$this->assertNull($s->forDoc('lena', 9));
		$this->assertSame([], $this->settings->values['lena']['change_pairs']);
	}
}
