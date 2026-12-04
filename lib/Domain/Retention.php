<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Retention guidance: how long a document should be kept, per country and context (private or business), and which
 * documents in the archive are past that point. NOT LEGAL ADVICE (see DISCLAIMER_KEY): the table is data with a source note
 * per rule; where in doubt it errs on the longer side, and unknown types are always kept.
 *
 * Statutory periods run from the END of the calendar year of the document date: a document dated 2018-01-01 or 2018-12-31
 * with an 8 year rule must be kept until 2026-12-31 and is removable from 2027-01-01.
 *
 * A rule: {years, basis, minYears?, binding, source, note?}
 *   basis yearEnd      years after the end of the calendar year of the document date
 *         contractEnd  years after the end of the calendar year in which the contract/insurance ended (record: contractEnd);
 *                      a contract without a known end is kept
 *         warrantyEnd  until the warranty ends (record: warrantyEnd), else date + years
 *         forever      never removable
 *         unknown      kept, no rule known
 *   binding: true = statutory duty, false = guidance/recommendation
 */
final class Retention {
	public const DISCLAIMER_KEY = 'retention.disclaimer';
	/** the legal state the table describes (BEG IV in force since 2025-01-01); the table is reviewed manually */
	public const AS_OF = '2025-01-01';
	public const COUNTRIES = ['DE', 'AT', 'CH', 'IT', 'generic'];
	public const CONTEXTS = ['private', 'business'];

	private static function r(int $years, string $basis, bool $binding, string $source, ?int $min = null, ?string $note = null): array {
		return ['years' => $years, 'basis' => $basis, 'binding' => $binding, 'source' => $source, 'minYears' => $min, 'note' => $note];
	}

	/** @return array<string,array<string,array<string,array>>> country => context => type => rule */
	public static function table(): array {
		$u = self::r(0, 'unknown', false, 'no rule known; kept');
		$f = fn (string $src) => self::r(0, 'forever', false, $src);
		$w = self::r(5, 'warrantyEnd', false, 'warranty end (statutory 2 years, manufacturer warranties may be longer); fallback 5 years');

		$de = [
			'business' => [
				'invoice' => self::r(8, 'yearEnd', true, '§ 147 Abs. 1 Nr. 4 AO, § 257 HGB (Buchungsbelege: 8 years since 1 Jan 2025 via BEG IV; before 10)'),
				'receipt' => self::r(8, 'yearEnd', true, '§ 147 Abs. 1 Nr. 4 AO (Buchungsbelege, 8 years since 2025)'),
				'bank' => self::r(8, 'yearEnd', true, '§ 147 Abs. 1 Nr. 4 AO (Kontoauszüge as Buchungsbelege)'),
				'tax' => self::r(10, 'yearEnd', true, '§ 147 Abs. 1 Nr. 1, 5 AO (Bücher, Aufzeichnungen, Jahresabschlüsse 10 years; Steuerbescheide kept as long as open)', null, 'annual accounts 10 years, other tax papers at least 6 years'),
				'contract' => self::r(6, 'contractEnd', true, '§ 147 Abs. 1 Nr. 2, 3 AO, § 257 HGB (Handels- und Geschäftsbriefe, 6 years after the end of the year)'),
				'letter' => self::r(6, 'yearEnd', true, '§ 147 Abs. 1 Nr. 2, 3 AO, § 257 HGB (Handels- und Geschäftsbriefe, 6 years)'),
				'insurance' => self::r(6, 'contractEnd', true, '§ 147 Abs. 1 Nr. 2, 3 AO (Geschäftsbriefe, 6 years)'),
				'payslip' => self::r(6, 'yearEnd', true, '§ 41 Abs. 1 EStG, § 147 Abs. 1 Nr. 5 AO (Lohnkonto, 6 years)'),
				'medical' => self::r(10, 'yearEnd', false, 'guidance for business-related medical/occupational records', null, 'check sector rules'),
				'warranty' => $w,
				'other' => $u,
			],
			'private' => [
				'invoice' => self::r(3, 'yearEnd', false, '§ 195 BGB (regular limitation 3 years); craftsman invoices: § 14b Abs. 1 S. 5 UStG 2 years; keep longer if tax relevant', 2),
				'receipt' => self::r(3, 'yearEnd', false, '§ 195 BGB, warranty § 438 BGB; keep until warranty ends', 2),
				'bank' => self::r(6, 'yearEnd', false, 'guidance: statements support tax returns (Festsetzungsfrist 4 years + extensions)', 3),
				'tax' => self::r(10, 'yearEnd', false, 'guidance: § 169 AO Festsetzungsfrist 4 years plus extensions; § 147a AO 6 years for high incomes', 6),
				'contract' => self::r(3, 'contractEnd', false, '§ 195 BGB (limitation 3 years after end of year)'),
				'letter' => $u,
				'insurance' => self::r(3, 'contractEnd', false, '§ 195 BGB; claims limitation 3 years after the end of the year'),
				'payslip' => $f('guidance: keep until the pension record (Rentenversicherungsverlauf) is cleared; practically for life'),
				'medical' => $f('guidance: keep long-term (vaccinations, findings, discharge letters)'),
				'warranty' => $w,
				'other' => $u,
			],
		];
		$at = [
			'business' => [
				'invoice' => self::r(7, 'yearEnd', true, '§ 132 BAO, § 212 UGB (7 years)'), 'receipt' => self::r(7, 'yearEnd', true, '§ 132 BAO (7 years)'),
				'bank' => self::r(7, 'yearEnd', true, '§ 132 BAO (7 years)'), 'tax' => self::r(7, 'yearEnd', true, '§ 132 BAO (7 years)'),
				'contract' => self::r(7, 'contractEnd', true, '§ 212 UGB (7 years)'), 'letter' => self::r(7, 'yearEnd', true, '§ 212 UGB (7 years)'),
				'insurance' => self::r(7, 'contractEnd', true, '§ 212 UGB (7 years)'), 'payslip' => self::r(7, 'yearEnd', true, '§ 132 BAO, Lohnunterlagen'),
				'medical' => self::r(10, 'yearEnd', false, 'guidance'), 'warranty' => $w, 'other' => $u,
			],
			'private' => [
				'invoice' => self::r(3, 'yearEnd', false, '§ 1489 ABGB (3 years)', 2), 'receipt' => self::r(3, 'yearEnd', false, '§ 1489 ABGB', 2),
				'bank' => self::r(7, 'yearEnd', false, 'guidance: § 132 BAO 7 years if tax relevant', 3), 'tax' => self::r(10, 'yearEnd', false, 'guidance: § 207 BAO limitation 5-10 years', 7),
				'contract' => self::r(3, 'contractEnd', false, '§ 1489 ABGB'), 'letter' => $u, 'insurance' => self::r(3, 'contractEnd', false, '§ 12 VersVG / § 1489 ABGB'),
				'payslip' => $f('guidance: keep for the pension record'), 'medical' => $f('guidance: keep long-term'), 'warranty' => $w, 'other' => $u,
			],
		];
		$ch = [
			'business' => [
				'invoice' => self::r(10, 'yearEnd', true, 'Art. 958f OR, Art. 70 MWSTG (10 years)'), 'receipt' => self::r(10, 'yearEnd', true, 'Art. 958f OR (10 years)'),
				'bank' => self::r(10, 'yearEnd', true, 'Art. 958f OR (10 years)'), 'tax' => self::r(10, 'yearEnd', true, 'Art. 958f OR (10 years)'),
				'contract' => self::r(10, 'contractEnd', true, 'Art. 958f OR / Art. 127 OR (10 years)'), 'letter' => self::r(10, 'yearEnd', true, 'practice: business correspondence 10 years'),
				'insurance' => self::r(10, 'contractEnd', true, 'Art. 958f OR (10 years)'), 'payslip' => self::r(10, 'yearEnd', true, 'Art. 958f OR (10 years)'),
				'medical' => self::r(10, 'yearEnd', false, 'guidance'), 'warranty' => $w, 'other' => $u,
			],
			'private' => [
				'invoice' => self::r(5, 'yearEnd', false, 'Art. 128 OR (5 years limitation for many claims)', 5), 'receipt' => self::r(5, 'yearEnd', false, 'Art. 128 OR', 2),
				'bank' => self::r(10, 'yearEnd', false, 'guidance: tax assessments; Art. 127 OR 10 years', 5), 'tax' => self::r(10, 'yearEnd', false, 'guidance: Steuerunterlagen 10 years', 6),
				'contract' => self::r(10, 'contractEnd', false, 'Art. 127 OR (10 years general limitation)'), 'letter' => $u, 'insurance' => self::r(5, 'contractEnd', false, 'Art. 46 VVG (2 years) / Art. 128 OR'),
				'payslip' => $f('guidance: Lohnausweise until retirement (AHV record)'), 'medical' => $f('guidance: keep long-term'), 'warranty' => $w, 'other' => $u,
			],
		];
		$it = [
			'business' => [
				'invoice' => self::r(10, 'yearEnd', true, 'art. 2220 Codice civile (10 years), art. 22 DPR 600/1973'), 'receipt' => self::r(10, 'yearEnd', true, 'art. 2220 c.c.'),
				'bank' => self::r(10, 'yearEnd', true, 'art. 2220 c.c.'), 'tax' => self::r(10, 'yearEnd', true, 'art. 2220 c.c., art. 43 DPR 600/1973 (kept longer to be safe)'),
				'contract' => self::r(10, 'contractEnd', true, 'art. 2946 c.c. (ordinary limitation 10 years)'), 'letter' => self::r(10, 'yearEnd', true, 'art. 2220 c.c. (corrispondenza)'),
				'insurance' => self::r(10, 'contractEnd', true, 'art. 2946 c.c.'), 'payslip' => self::r(10, 'yearEnd', true, 'art. 2220 c.c.; Libro unico del lavoro 5 years minimum, TFR up to 10 (kept longer)'),
				'medical' => self::r(10, 'yearEnd', false, 'guidance'), 'warranty' => $w, 'other' => $u,
			],
			'private' => [
				'invoice' => self::r(5, 'yearEnd', false, 'art. 2948 c.c. (5 years for periodic utility payments), art. 43 DPR 600/1973 for deductions', 5),
				'receipt' => self::r(5, 'yearEnd', false, 'art. 43 DPR 600/1973; keep until warranty ends', 5),
				'bank' => self::r(6, 'yearEnd', false, 'guidance: accertamento 5 years (7 if no return filed)', 5),
				'tax' => self::r(7, 'yearEnd', false, 'art. 43 DPR 600/1973: 5 years from the year after filing, 7 if omitted (rounded up)', 6, 'property documents (atti, catasto) permanently'),
				'contract' => self::r(10, 'contractEnd', false, 'art. 2946 c.c. (10 years)'), 'letter' => $u, 'insurance' => self::r(2, 'contractEnd', false, 'art. 2952 c.c. (insurance claims 2 years; kept 2 after end)'),
				'payslip' => $f('guidance: keep for the pension record (INPS)'), 'medical' => $f('guidance: keep long-term'), 'warranty' => $w, 'other' => $u,
			],
		];
		$g = [
			'business' => [
				'invoice' => self::r(10, 'yearEnd', false, 'generic guidance, longest common statutory period'), 'receipt' => self::r(10, 'yearEnd', false, 'generic guidance'),
				'bank' => self::r(10, 'yearEnd', false, 'generic guidance'), 'tax' => self::r(10, 'yearEnd', false, 'generic guidance'),
				'contract' => self::r(10, 'contractEnd', false, 'generic guidance'), 'letter' => self::r(10, 'yearEnd', false, 'generic guidance'),
				'insurance' => self::r(10, 'contractEnd', false, 'generic guidance'), 'payslip' => self::r(10, 'yearEnd', false, 'generic guidance'),
				'medical' => self::r(10, 'yearEnd', false, 'generic guidance'), 'warranty' => $w, 'other' => $u,
			],
			'private' => [
				'invoice' => self::r(5, 'yearEnd', false, 'generic guidance', 3), 'receipt' => self::r(5, 'yearEnd', false, 'generic guidance', 3),
				'bank' => self::r(7, 'yearEnd', false, 'generic guidance', 3), 'tax' => self::r(10, 'yearEnd', false, 'generic guidance', 6),
				'contract' => self::r(3, 'contractEnd', false, 'generic guidance'), 'letter' => $u, 'insurance' => self::r(3, 'contractEnd', false, 'generic guidance'),
				'payslip' => $f('generic guidance: until the pension record is cleared'), 'medical' => $f('generic guidance: long-term'), 'warranty' => $w, 'other' => $u,
			],
		];
		return ['DE' => $de, 'AT' => $at, 'CH' => $ch, 'IT' => $it, 'generic' => $g];
	}

	/** the rule for a type; $opts['rules'] (same shape as table(), partial) overrides rules, so deployments can extend the table */
	public static function rule(string $type, string $country = 'generic', string $context = 'private', array $opts = []): array {
		$country = in_array($country, self::COUNTRIES, true) ? $country : (in_array(strtoupper($country), self::COUNTRIES, true) ? strtoupper($country) : 'generic');
		$context = $context === 'business' ? 'business' : 'private';
		$t = self::table();
		$tbl = $t[$country][$context] ?? $t['generic'][$context];
		$over = $opts['rules'][$country][$context] ?? [];
		$rule = $over[$type] ?? $tbl[$type] ?? $over['other'] ?? $tbl['other'];
		if (!empty($opts['minimum']) && ($rule['minYears'] ?? null) !== null && $rule['basis'] === 'yearEnd') {
			$rule['years'] = (int)$rule['minYears'];
		}
		return $rule + ['country' => $country, 'context' => $context];
	}

	private static function yearEnd(int $year): string {
		return sprintf('%04d-12-31', $year);
	}

	/**
	 * @param array $doc {type, date, legalHold?, contractEnd?, warrantyEnd?, taxRelevant?, size?}
	 * @param array $opts {country?, context?, today?, soonDays?(365), minimum?, rules?}
	 * @return array{keepUntil:?string,status:string,ruleKey:string,noteKey:string,years:int,basis:string,binding:bool,country:string,context:string,legalHold:bool}
	 */
	public static function assess(array $doc, array $opts = []): array {
		$today = (string)($opts['today'] ?? gmdate('Y-m-d'));
		$soon = (int)($opts['soonDays'] ?? 365);
		$type = isset($doc['type']) && is_string($doc['type']) ? $doc['type'] : 'other';
		$ruleType = !empty($doc['taxRelevant']) && in_array($type, ['invoice', 'receipt', 'bank'], true) ? 'tax' : $type;
		$rule = self::rule($ruleType, (string)($opts['country'] ?? 'generic'), (string)($opts['context'] ?? 'private'), $opts);
		$ruleKey = 'retention.' . $rule['country'] . '.' . $rule['context'] . '.' . $ruleType;
		$res = ['keepUntil' => null, 'status' => 'keep', 'ruleKey' => $ruleKey, 'noteKey' => 'retention.note.keep', 'years' => (int)$rule['years'], 'basis' => (string)$rule['basis'],
			'binding' => (bool)$rule['binding'], 'country' => $rule['country'], 'context' => $rule['context'], 'legalHold' => false];
		if (!empty($doc['legalHold'])) {
			return ['noteKey' => 'retention.note.legalHold', 'legalHold' => true] + $res;
		}
		$date = isset($doc['date']) && is_string($doc['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $doc['date']) === 1 ? $doc['date'] : null;
		$keep = null;
		switch ($rule['basis']) {
			case 'forever':
				return ['status' => 'forever', 'noteKey' => 'retention.note.forever'] + $res;
			case 'unknown':
				return ['noteKey' => 'retention.note.unknown'] + $res;
			case 'yearEnd':
				if ($date === null) {
					return ['noteKey' => 'retention.note.noDate'] + $res;
				}
				$keep = self::yearEnd((int)substr($date, 0, 4) + (int)$rule['years']);
				break;
			case 'contractEnd':
				$end = $doc['contractEnd'] ?? $doc['insuranceEnd'] ?? null;
				if (!is_string($end) || preg_match('/^\d{4}-\d{2}-\d{2}$/', $end) !== 1) {
					return ['noteKey' => 'retention.note.contractRunning'] + $res;
				}
				$keep = self::yearEnd((int)substr($end, 0, 4) + (int)$rule['years']);
				break;
			case 'warrantyEnd':
				$we = $doc['warrantyEnd'] ?? null;
				if (is_string($we) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $we) === 1) {
					$keep = $we;
				} elseif ($date !== null) {
					$keep = Dates::addMonths($date, 12 * (int)$rule['years']);
				} else {
					return ['noteKey' => 'retention.note.noDate'] + $res;
				}
				break;
		}
		// a running warranty keeps the proof of purchase alive whatever the type
		$we = $doc['warrantyEnd'] ?? null;
		if ($rule['basis'] !== 'warrantyEnd' && is_string($we) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $we) === 1 && $keep !== null && $we > $keep) {
			$keep = $we;
		}
		$status = $keep < $today ? 'removable' : (Dates::diffDays($today, $keep) <= $soon ? 'soon' : 'keep');
		return ['keepUntil' => $keep, 'status' => $status, 'noteKey' => 'retention.note.' . $status] + $res;
	}

	/**
	 * @param list<array> $docs records incl. size (bytes)
	 * @return array{asOf:string,disclaimerKey:string,country:string,context:string,counts:array,bytes:array,byType:array,removable:list<array>,removableBytes:int,timeline:list<array>,nextExpiry:?array,total:int}
	 */
	public static function summary(array $docs, string $today, array $opts = []): array {
		$opts['today'] = $today;
		$counts = ['keep' => 0, 'soon' => 0, 'removable' => 0, 'forever' => 0];
		$bytes = $counts;
		$byType = [];
		$removable = [];
		$timeline = [];
		$horizon = Dates::addMonths($today, (int)($opts['timelineMonths'] ?? 36));
		foreach ($docs as $d) {
			$a = self::assess($d, $opts);
			$sz = max(0, (int)($d['size'] ?? 0));
			$st = $a['status'];
			$counts[$st]++;
			$bytes[$st] += $sz;
			$type = (string)($d['type'] ?? 'other');
			$byType[$type] ??= ['type' => $type, 'count' => 0, 'bytes' => 0, 'keep' => 0, 'soon' => 0, 'removable' => 0, 'forever' => 0];
			$byType[$type]['count']++;
			$byType[$type]['bytes'] += $sz;
			$byType[$type][$st]++;
			if ($st === 'removable') {
				$removable[] = ['id' => $d['id'] ?? null, 'type' => $type, 'correspondent' => (string)($d['correspondent'] ?? ''), 'date' => $d['date'] ?? null, 'keepUntil' => $a['keepUntil'],
					'daysOver' => Dates::diffDays((string)$a['keepUntil'], $today), 'bytes' => $sz, 'ruleKey' => $a['ruleKey'], 'binding' => $a['binding']];
			} elseif (($st === 'soon' || $st === 'keep') && $a['keepUntil'] !== null && $a['keepUntil'] <= $horizon) {
				$m = substr($a['keepUntil'], 0, 7);
				$timeline[$m] ??= ['month' => $m, 'date' => $a['keepUntil'], 'count' => 0, 'bytes' => 0, 'types' => []];
				$timeline[$m]['count']++;
				$timeline[$m]['bytes'] += $sz;
				$timeline[$m]['types'][$type] = ($timeline[$m]['types'][$type] ?? 0) + 1;
				if ($a['keepUntil'] < $timeline[$m]['date']) {
					$timeline[$m]['date'] = $a['keepUntil'];
				}
			}
		}
		usort($removable, fn ($x, $y) => $y['bytes'] <=> $x['bytes'] ?: $y['daysOver'] <=> $x['daysOver'] ?: strcmp((string)$x['id'], (string)$y['id']));
		ksort($timeline);
		$timeline = array_values($timeline);
		$types = array_values($byType);
		usort($types, fn ($x, $y) => $y['count'] <=> $x['count'] ?: strcmp($x['type'], $y['type']));
		return [
			'asOf' => self::AS_OF, 'disclaimerKey' => self::DISCLAIMER_KEY, 'country' => (string)($opts['country'] ?? 'generic'), 'context' => (string)($opts['context'] ?? 'private'),
			'total' => count($docs), 'counts' => $counts, 'bytes' => $bytes, 'byType' => $types,
			'removable' => array_slice($removable, 0, (int)($opts['limit'] ?? 100)), 'removableBytes' => $bytes['removable'],
			'timeline' => $timeline, 'nextExpiry' => $timeline[0] ?? null,
		];
	}
}
