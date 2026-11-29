<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Deadlines: payment due dates ("zahlbar bis 15.01.2027", "da pagare entro il", "due date", "zahlbar innerhalb von 14 Tagen"),
 * cancellation deadlines ("Kündigung bis", "disdetta entro", or contract end minus notice period) and warranty ends.
 */
final class Deadlines {
	public const PAYMENT = ['zahlbar bis', 'zahlbar bis zum', 'fällig am', 'fällig zum', 'fälligkeit', 'fälligkeitsdatum', 'zahlungsziel', 'bitte überweisen sie bis', 'betrag bis zum', 'betrag bis', 'zu zahlen bis', 'spätestens am', 'abbuchung am', 'lastschrift am',
		'scadenza', 'data scadenza', 'scadenza pagamento', 'da pagare entro', 'pagamento entro', 'entro il', 'entro e non oltre', 'addebito il',
		'due date', 'payment due', 'due by', 'due on', 'payable by', 'pay by', 'please pay by', 'payment deadline'];
	public const CANCEL = ['kündigung bis', 'kündbar bis', 'kündigungsfrist endet', 'kündigung spätestens', 'kündigen bis', 'disdetta entro', 'disdetta entro il', 'recesso entro', 'termine per la disdetta',
		'cancel by', 'cancellation deadline', 'notice by', 'cancel before'];
	public const END = ['vertragsende', 'laufzeit bis', 'endet am', 'läuft bis', 'gültig bis', 'versicherungsablauf', 'ablauf', 'scadenza contratto', 'fino al', 'valido fino al', 'termina il', 'scade il',
		'end date', 'expires on', 'expiry date', 'valid until', 'ends on', 'term ends'];
	public const WARRANTY = ['garantie bis', 'garantie gültig bis', 'garanzia valida fino al', 'garanzia fino al', 'warranty until', 'warranty expires', 'warranty valid until'];

	private static function relativeDays(string $lower): ?int {
		$re = [
			'/(?:zahlbar|zahlung|zahlen)\s+(?:innerhalb|binnen)\s+(?:von\s+)?(\d{1,3})\s+tag/u',
			'/(\d{1,3})\s+tage\s+(?:netto|nach\s+rechnungs)/u',
			'/(?:entro|a)\s+(\d{1,3})\s+(?:giorni|gg)/u',
			'/(?:within|net)\s+(\d{1,3})\s+days/u',
			'/\bnet\s?(\d{1,3})\b/u',
		];
		foreach ($re as $r) {
			if (preg_match($r, $lower, $m) === 1 && (int)$m[1] > 0 && (int)$m[1] <= 120) {
				return (int)$m[1];
			}
		}
		return null;
	}

	/** notice period in months ("Kündigungsfrist 3 Monate", "preavviso di 30 giorni", "notice period of 1 month") as [n, unit] */
	private static function notice(string $lower): ?array {
		$re = [
			'/kündigungsfrist[^\n\d]{0,30}(\d{1,2})\s*(monat|woche|tag)/u', '/(\d{1,2})\s*(monat|woche|tag)\w*\s+(?:vor|zum)\s+(?:ablauf|ende)/u',
			'/preavviso[^\n\d]{0,30}(\d{1,3})\s*(mes|giorn|settiman)/u', '/(\d{1,2})\s*(mes|giorn)\w*\s+prima\s+della\s+scadenza/u',
			'/notice period[^\n\d]{0,30}(\d{1,3})\s*(month|week|day)/u', '/(\d{1,2})\s*(month|week|day)s?\s+(?:notice|before\s+the\s+end)/u',
		];
		$unit = ['monat' => 'm', 'mes' => 'm', 'month' => 'm', 'woche' => 'w', 'settiman' => 'w', 'week' => 'w', 'tag' => 'd', 'giorn' => 'd', 'day' => 'd'];
		foreach ($re as $r) {
			if (preg_match($r, $lower, $m) === 1) {
				return [(int)$m[1], $unit[$m[2]] ?? 'm'];
			}
		}
		return null;
	}

	/**
	 * @return list<array{kind:string,date:string,source:string}> sorted by date
	 */
	public static function find(string $text, ?string $docDate, string $type = 'other'): array {
		$lower = Text::lower($text);
		$out = [];
		foreach (Dates::afterLabel($text, self::PAYMENT, 50) as $d) {
			if ($docDate === null || $d >= $docDate) {
				$out[] = ['kind' => 'payment', 'date' => $d, 'source' => 'label'];
				break;
			}
		}
		if ($out === [] && $docDate !== null && in_array($type, ['invoice', 'tax', 'insurance', 'medical', 'other'], true) && ($n = self::relativeDays($lower)) !== null) {
			$out[] = ['kind' => 'payment', 'date' => Dates::addDays($docDate, $n), 'source' => 'relative'];
		}
		$cancel = Dates::afterLabel($text, self::CANCEL, 50);
		if ($cancel !== []) {
			$out[] = ['kind' => 'cancellation', 'date' => $cancel[0], 'source' => 'label'];
		} elseif (in_array($type, ['contract', 'insurance', 'other', 'letter'], true)) {
			$ends = Dates::afterLabel($text, self::END, 50);
			$notice = self::notice($lower);
			if ($ends !== [] && $notice !== null) {
				[$n, $u] = $notice;
				$date = $u === 'm' ? Dates::addMonths($ends[0], -$n) : Dates::addDays($ends[0], -($u === 'w' ? 7 * $n : $n));
				$out[] = ['kind' => 'cancellation', 'date' => $date, 'source' => 'notice'];
			} elseif ($ends !== [] && $type !== 'letter') {
				$out[] = ['kind' => 'end', 'date' => $ends[0], 'source' => 'label'];
			}
		}
		$w = Dates::afterLabel($text, self::WARRANTY, 50);
		if ($w !== []) {
			$out[] = ['kind' => 'warranty', 'date' => $w[0], 'source' => 'label'];
		} elseif ($type === 'warranty' && $docDate !== null && preg_match('/(\d{1,2})\s*(jahre|anni|years|year|jahr|anno)\s*(garantie|di garanzia|warranty)?/u', $lower, $m) === 1 && (int)$m[1] <= 10) {
			$out[] = ['kind' => 'warranty', 'date' => Dates::addMonths($docDate, 12 * (int)$m[1]), 'source' => 'relative'];
		}
		// "disdetta entro il 30.09." also matches the generic "entro il": the more specific meaning wins
		$cancelDates = array_column(array_filter($out, fn ($d) => $d['kind'] === 'cancellation'), 'date');
		$out = array_values(array_filter($out, fn ($d) => $d['kind'] !== 'payment' || !in_array($d['date'], $cancelDates, true)));
		usort($out, fn ($a, $b) => strcmp($a['date'], $b['date']));
		return $out;
	}

	/** the deadline that matters for reminders: payment, cancellation, end, warranty (in that order of importance) */
	public static function primary(array $deadlines): ?array {
		foreach (['payment', 'cancellation', 'end', 'warranty'] as $k) {
			foreach ($deadlines as $d) {
				if ($d['kind'] === $k) {
					return $d;
				}
			}
		}
		return null;
	}

	/** overdue | urgent (<= 3 days) | soon (<= 14) | later */
	public static function urgency(string $date, string $today): string {
		$d = Dates::diffDays($today, $date);
		return $d < 0 ? 'overdue' : ($d <= 3 ? 'urgent' : ($d <= 14 ? 'soon' : 'later'));
	}
}
