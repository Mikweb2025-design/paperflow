<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Turns extracted text into fields with a confidence each: type, correspondent, document date, amount, invoice number,
 * IBAN, VAT id, deadlines, suggested tags and the highlight strings for the preview overlay.
 * Everything the user taught before (classifier models, correspondent directory) comes in through $ctx.
 */
final class Analyzer {
	/**
	 * @param array{directory?:list<array>,typeModel?:?array,corrModel?:?array,ownIbans?:list<string>,today?:string,corrStats?:array<string,array>,customTypes?:list<array>} $ctx
	 */
	public static function analyze(string $text, string $filename = '', array $ctx = []): array {
		$text = Text::clean($text);
		$today = $ctx['today'] ?? gmdate('Y-m-d');
		$tokens = Text::tokens($text . ' ' . (string)preg_replace('/\.[a-z0-9]+$/i', '', $filename));
		$hasText = mb_strlen(trim($text)) >= 20;

		// type: keywords, blended with what the user taught
		$custom = CustomTypes::normalize($ctx['customTypes'] ?? []);
		$validTypes = CustomTypes::all($custom);
		$scores = TypeDetector::scores($text, $filename, CustomTypes::keywordMap($custom));
		$dist = TypeDetector::distribution($scores);
		$typeSource = 'keywords';
		$typeModel = Classifier::fromArray($ctx['typeModel'] ?? null);
		$n = $typeModel->docs();
		if ($n > 0 && $hasText) {
			$nb = $typeModel->predict($tokens);
			// trust grows with the number of taught documents (less while only one label is known);
			// when the keywords say little, the learned model decides more
			$kwMax = max(array_diff_key($scores, ['other' => 0]) ?: [0]);
			$w = min(0.85 - 0.35 * min(1.0, $kwMax / 6), $n / ($n + 3)) * (count($typeModel->labels()) >= 2 ? 1.0 : 0.6);
			$w += (1 - $w) * 0.5 * (1 - min(1.0, $kwMax / 6));
			// the model only knows the labels it was taught: it may only redistribute the probability of those
			// (and of "other", which is a fallback, not evidence); unseen types keep their keyword probability
			$known = array_values(array_intersect(array_unique(array_merge($typeModel->labels(), ['other'])), $validTypes)); // a deleted custom type is forgotten
			$mass = 0.0;
			foreach ($known as $t) {
				$mass += $dist[$t] ?? 0.0;
			}
			foreach ($known as $t) {
				$dist[$t] = (1 - $w) * ($dist[$t] ?? 0.0) + $w * $mass * ($nb[$t] ?? 0.0);
			}
			$typeSource = 'learned';
		}

		// correspondent: directory and letterhead; the learned model only when nothing names a sender
		$corr = Correspondents::detect($text, $ctx['directory'] ?? [], $ctx['ownIbans'] ?? []);
		$corrModel = Classifier::fromArray($ctx['corrModel'] ?? null);
		if ($hasText && $corr === null && $corrModel->docs() >= 3 && count($corrModel->labels()) >= 2) {
			$b = $corrModel->best($tokens);
			if ($b !== null && $b['p'] >= 0.7) {
				$corr = ['name' => $b['label'], 'confidence' => round(min(0.9, $b['p'] * 0.85), 3), 'source' => 'learned'];
			}
		}
		// what this correspondent usually sends
		$stats = $corr !== null ? ($ctx['corrStats'][$corr['name']] ?? null) : null;
		if ($stats !== null && ($stats['docs'] ?? 0) >= 2 && $corr['confidence'] >= 0.6) {
			$types = $stats['types'] ?? [];
			$total = max(1, array_sum($types));
			$cw = min(0.5, 0.15 * $stats['docs']);
			foreach ($validTypes as $t) {
				$dist[$t] = (1 - $cw) * $dist[$t] + $cw * (($types[$t] ?? 0) / $total);
			}
			$typeSource = $typeSource === 'learned' ? 'learned' : 'correspondent';
		}
		$pick = TypeDetector::pick($dist, $typeSource === 'keywords' ? $scores : []);
		$type = $pick['type'];
		$typeConf = $hasText ? $pick['confidence'] : 0.1;
		if ($typeSource !== 'keywords') {
			// learned: the margin is the evidence; keyword evidence still helps
			$typeConf = round(min(0.98, max($typeConf, $pick['confidence'] * 0.6 + min(1, ($scores[$type] ?? 0) / 10) * 0.4)), 3);
		}

		$date = Dates::documentDate($text, $today);
		$dateRaw = null;
		// a payslip is dated by the month it is for, not by the "Datum:" of the export (= the day it was uploaded)
		$period = $type === 'payslip' ? Dates::payPeriod($text, $today) : null;
		if ($period !== null) {
			$date = $period['date'];
			$dateRaw = $period['raw'];
		} elseif ($date !== null) {
			foreach (Dates::find($text) as $f) {
				if ($f['date'] === $date) {
					$dateRaw = $f['raw'];
					break;
				}
			}
		}
		// money needs a currency somewhere in the document (receipts often print only the numbers)
		$amount = $type !== 'receipt' && preg_match('/(€|\beur\b|\beuro\b|\bchf\b|\$|£|\bgbp\b|\busd\b)/iu', $text) !== 1 ? null : Amounts::total($text);
		$ibans = Identifiers::ibans($text);
		$own = $ctx['ownIbans'] ?? [];
		$iban = null;
		foreach ($ibans as $i) {
			if (!in_array($i['iban'], $own, true)) {
				$iban = $i;
				break;
			}
		}
		$inv = Identifiers::invoiceNumber($text);
		$vat = Identifiers::vatIds($text)[0] ?? null;
		$deadlines = Deadlines::find($text, $date, $type);
		$primary = Deadlines::primary($deadlines);
		$dueRaw = null;
		if ($primary !== null) {
			foreach (Dates::find($text) as $f) {
				if ($f['date'] === $primary['date']) {
					$dueRaw = $f['raw'];
					break;
				}
			}
		}

		// suggested tags: what the user put on this correspondent's documents before
		$tags = [];
		if ($stats !== null && ($stats['docs'] ?? 0) >= 1) {
			foreach (($stats['tags'] ?? []) as $tag => $cnt) {
				if ($cnt / max(1, $stats['docs']) >= 0.5) {
					$tags[] = (string)$tag;
				}
			}
		}

		$corrConf = $corr['confidence'] ?? 0.0;
		$dateConf = $date === null ? 0.0 : 0.85;
		$confidence = $hasText ? round(0.45 * $typeConf + 0.35 * $corrConf + 0.2 * ($date === null ? 0.3 : $dateConf), 3) : 0.05;

		return [
			'type' => $type,
			'typeConfidence' => $typeConf,
			'typeSource' => $typeSource,
			'typeScores' => array_map(fn ($x) => round($x, 3), $dist),
			'correspondent' => $corr['name'] ?? null,
			'correspondentConfidence' => $corrConf,
			'correspondentSource' => $corr['source'] ?? null,
			'date' => $date,
			'dateConfidence' => $dateConf,
			'amount' => $amount['cents'] ?? null,
			'currency' => $amount['currency'] ?? null,
			'amountConfidence' => $amount['confidence'] ?? 0.0,
			'invoiceNo' => $inv['value'] ?? null,
			'iban' => $iban['iban'] ?? null,
			'vat' => $vat,
			'deadlines' => $deadlines,
			'due' => $primary['date'] ?? null,
			'dueKind' => $primary['kind'] ?? null,
			'title' => self::title($text),
			'subject' => self::subject($text),
			'tags' => $tags,
			'confidence' => $confidence,
			'highlights' => array_filter([
				'date' => $dateRaw, 'amount' => $amount['raw'] ?? null, 'iban' => $iban['raw'] ?? null, 'invoiceNo' => $inv['raw'] ?? null, 'due' => $dueRaw,
				'correspondent' => $corr !== null && ($corr['source'] ?? '') === 'letterhead' ? $corr['name'] : null,
			], fn ($v) => $v !== null && $v !== ''),
		];
	}

	/** subject line ("Betreff: …", "Oggetto: …", "Subject: …") or the first heading-like line */
	public static function title(string $text): ?string {
		if (preg_match('/^\s*(?:betreff|oggetto|subject|re|betr\.)\s*[:\-]\s*(.{3,80})$/imu', $text, $m) === 1) {
			return trim($m[1]);
		}
		foreach (array_slice(Text::lines($text), 0, 25) as $l) {
			if (preg_match('/^(rechnung|invoice|fattura|kontoauszug|estratto conto|lohnabrechnung|gehaltsabrechnung|busta paga|versicherungsschein|polizza|steuerbescheid|bescheid|vertrag|contratto|garantie|garanzia|warranty|referto|befund|ricevuta|kassenbon|receipt|payslip|bank statement|contract|insurance)\b.{0,60}$/iu', $l) === 1) {
				return mb_substr($l, 0, 80);
			}
		}
		return null;
	}

	/**
	 * Short subject ("Thema") for file names, max 60 characters: the "Betreff/Oggetto/Subject/Objet" line (also when the label stands alone
	 * and the subject follows on the next line), reply prefixes (Re:, AW:, WG:, Fwd:) removed; else a typical heading line
	 * ("Jahresabrechnung 2025", "Mahnung", "Kündigung …"); else the document title; else null. Never guesses from letterhead or address lines.
	 */
	public static function subject(string $text): ?string {
		$text = Text::clean($text);
		$lines = array_slice(Text::lines($text), 0, 40);
		foreach ($lines as $i => $l) {
			if (preg_match('/^(?:betreff|betr\.?|betrifft|oggetto|ogg\.|subject|objet|re)\s*(?:[:\-]\s*(.*))?$/iu', $l, $m) !== 1) {
				continue;
			}
			$val = trim($m[1] ?? '');
			if ($val === '' && !preg_match('/^re$/iu', $l) && ($lines[$i + 1] ?? '') !== '') {
				$val = $lines[$i + 1];
			}
			$clean = self::cleanSubject($val);
			if ($clean !== null) {
				return $clean;
			}
		}
		$heading = '(?:jahresabrechnung|nebenkostenabrechnung|betriebskostenabrechnung|abrechnung|mahnung|zahlungserinnerung|k[uü]ndigung|k[uü]ndigungsbest[aä]tigung|auftragsbest[aä]tigung|angebot|lieferschein|bescheinigung|best[aä]tigung|anmeldung|mietvertrag|beitragsrechnung|beitragsanpassung|vertrags[aä]nderung|rimborso|sollecito|disdetta|conferma|preventivo|conguaglio|riepilogo|reminder|payment reminder|statement|quotation|order confirmation|cancellation|annual statement)';
		foreach (array_slice($lines, 0, 25) as $l) {
			if (preg_match('/^' . $heading . '\b.{0,60}$/iu', $l) === 1) {
				$clean = self::cleanSubject($l);
				if ($clean !== null) {
					return $clean;
				}
			}
		}
		return self::cleanSubject((string)self::title($text));
	}

	private static function cleanSubject(string $s): ?string {
		$s = trim($s);
		// reply/forward prefixes, possibly stacked: "AW: WG: Re: …"
		$s = (string)preg_replace('/^(?:(?:re|aw|wg|fwd?|r|i|tr)\s*:\s*)+/iu', '', $s);
		$s = trim((string)preg_replace('/\s+/u', ' ', $s), " \t.:;,-_*#");
		if (mb_strlen($s) < 3 || preg_match('/\p{L}{2}/u', $s) !== 1 || preg_match('/@|https?:|www\./i', $s) === 1) {
			return null;
		}
		if (mb_strlen($s) > 60) {
			$cut = mb_substr($s, 0, 60);
			$sp = mb_strrpos($cut, ' ');
			$s = trim($sp !== false && $sp >= 30 ? mb_substr($cut, 0, $sp) : $cut, " \t.:;,-_");
		}
		return $s;
	}
}
