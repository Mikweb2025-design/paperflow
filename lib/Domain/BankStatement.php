<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Bank statements -> transactions. Reads
 *  - text extracted from statement PDFs (pdftotext -layout or OCR) of German and Italian banks: Sparkasse, Volksbank/Raiffeisen,
 *    ING, DKB, Commerzbank, N26, Intesa Sanpaolo, UniCredit, Fineco and look-alikes (generic "date [value date] text amount" layout,
 *    multi-line booking texts, signs as -x / x- / S|H / debit-credit columns / booking-type keywords);
 *  - CSV exports (German/Italian/English headers, ; , or tab, preamble lines, Latin-1);
 *  - ISO 20022 camt.053 XML (any .001.xx version).
 * Transaction: {date, valueDate, amount (signed cents, debit < 0), currency, counterparty, iban, reference, text}.
 */
final class BankStatement {
	public const BANKS = [
		'sparkasse' => '/\bsparkasse\b/iu',
		'volksbank' => '/\b(?:volksbank|raiffeisenbank|vr[\s-]?bank|genodef1)\b/iu',
		'dkb' => '/\b(?:dkb|deutsche kreditbank|byladem1001)\b/iu',
		'ing' => '/\b(?:ing[\s-]?diba|ing\s+deutschland|ingddeff)\b|\bING\b/u',
		'commerzbank' => '/\b(?:commerzbank|cobadeff)\b/iu',
		'n26' => '/\b(?:n26|ntsbdeb1)\b/iu',
		'intesa' => '/\b(?:intesa\s*sanpaolo|bcititmm)\b/iu',
		'unicredit' => '/\b(?:unicredit|uncritmm)\b/iu',
		'fineco' => '/\b(?:fineco(?:bank)?|febiitm2)\b/iu',
	];

	/** booking types: removed from the counterparty, and they tell the direction when nothing else does */
	private const DEBIT_WORDS = ['basislastschrift', 'folgelastschrift', 'erstlastschrift', 'lastschrift', 'sepa-lastschrift', 'überweisung', 'ueberweisung', 'echtzeitüberweisung', 'dauerauftrag', 'kartenzahlung',
		'debitkarte', 'girocard', 'abbuchung', 'auszahlung', 'entgelt', 'belastung', 'addebito diretto', 'addebito sdd', 'addebito', 'sdd', 'bonifico a vostro debito', 'bonifico disposto', 'bonifico in uscita',
		'pagamento pos', 'pagamento', 'prelievo', 'commissioni', 'direct debit', 'card payment', 'outgoing transfer', 'payment', 'withdrawal'];
	private const CREDIT_WORDS = ['gutschrift', 'zahlungseingang', 'eingang', 'gehalt', 'lohn', 'rente', 'erstattung', 'habenzinsen', 'bonifico a vostro favore', 'bonifico ricevuto', 'bonifico in entrata',
		'accredito', 'stipendio', 'rimborso', 'incoming transfer', 'credit transfer received', 'salary', 'refund', 'deposit'];
	private const TYPE_WORDS = ['sepa', 'onlinebanking', 'online-überweisung', 'gutschr.', 'überw.', 'lastschr.', 'echtzeit', 'bonifico sepa', 'bonifico', 'sct', 'giroconto', 'italia/estero', 'outgoing', 'incoming', 'transfer'];

	private const SKIP = '/\b(?:(?:alter|neuer|anfangs|end|alten|neuen)\s*(?:konto)?(?:stand|saldo)|kontostand\s+(?:am|vom|in|per|zum)|saldo\s+(?:iniziale|finale|contabile|disponibile|liquido|precedente|attuale|vom|am|per|al|alla|zum|in\s+eur|eur)\b|übertrag|uebertrag|zwischensumme|summe\s+(?:soll|haben)|seite\s+\d+\s+(?:von|\/)\s*\d+|page\s+\d+\s+(?:of|\/)\s*\d+|pagina\s+\d+\s+(?:di|\/)\s*\d+|totale\s+(?:movimenti|addebiti|accrediti|uscite|entrate)|opening balance|closing balance|balance\s+(?:brought|carried)|vorläufiger|rechnungsabschluss|estratto conto n|kontoauszug\s+(?:nr|nummer)|bitte beachten|freistellungsauftrag)\b/iu';
	private const DEBIT_COL = '/\b(?:soll|belastung(?:en)?|lastschriften|ausgang|ausgänge|addebiti|uscite|dare|debit|debits|money out|paid out|withdrawals)\b/iu';
	private const CREDIT_COL = '/\b(?:haben|gutschrift(?:en)?|eingang|eingänge|accrediti|entrate|avere|credit|credits|money in|paid in|deposits)\b/iu';

	private const DATE_RE = '(?<![\d.\/])(\d{1,2})([.\/-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\d\/]|\.\d)\.?';
	private const AMOUNT_RE = '/(?<![\w.,\/])([+\-]\s?)?(\d{1,3}(?:[.\' ]\d{3})+,\d{2}|\d+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+\.\d{2})(?![\d,.])(\s?-(?!\d))?(?:\s?(EUR|€|CHF|USD|\$|S|H)(?![\p{L}\d]))?/u';

	// ---- entry point ------------------------------------------------------------------------------------------

	/**
	 * @param string $content PDF text, CSV or camt.053 XML
	 * @param ?string $statementDate Y-m-d, used to complete "dd.mm." dates (defaults to the latest full date in the text)
	 * @return array{format:string,bank:?string,iban:?string,transactions:list<array>}
	 */
	public static function parse(string $content, ?string $statementDate = null): array {
		$content = self::utf8($content);
		$format = self::detectFormat($content);
		if ($format === 'camt') {
			$r = self::parseCamt($content);
			return ['format' => 'camt', 'bank' => self::detectBank($content), 'iban' => $r['iban'], 'transactions' => $r['transactions']];
		}
		if ($format === 'csv') {
			$r = self::parseCsv($content);
			if ($r['transactions'] !== []) {
				return ['format' => 'csv', 'bank' => self::detectBank($content), 'iban' => $r['iban'], 'transactions' => $r['transactions']];
			}
		}
		$r = self::parseText($content, $statementDate);
		return ['format' => 'text', 'bank' => self::detectBank($content), 'iban' => $r['iban'], 'transactions' => $r['transactions']];
	}

	public static function detectFormat(string $content): string {
		$head = ltrim(substr($content, 0, 2000));
		if (str_starts_with($head, '<') && preg_match('/<(?:\w+:)?BkToCstmrStmt\b|camt\.05[234]/', $content) === 1) {
			return 'camt';
		}
		$lines = array_slice(array_values(array_filter(preg_split('/\R/u', $content) ?: [], fn ($l) => trim($l) !== '')), 0, 30);
		foreach ([';', "\t", ','] as $d) {
			$counts = array_count_values(array_map(fn ($l) => substr_count($l, $d), $lines));
			foreach ($counts as $n => $rows) {
				if ($n >= 3 && $rows >= 2 && ($rows >= 3 || $rows >= count($lines) * 0.5)) {
					return 'csv';
				}
			}
		}
		return 'text';
	}

	public static function detectBank(string $text): ?string {
		$head = mb_substr($text, 0, 3000);
		foreach (self::BANKS as $id => $re) {
			if (preg_match($re, $head) === 1) {
				return $id;
			}
		}
		return null;
	}

	private static function utf8(string $s): string {
		if (str_starts_with($s, "\xEF\xBB\xBF")) {
			$s = substr($s, 3);
		}
		if (!mb_check_encoding($s, 'UTF-8')) {
			$s = mb_convert_encoding($s, 'UTF-8', 'Windows-1252');
		}
		return str_replace(["\r\n", "\r", "\u{00A0}", "\u{2212}"], ["\n", "\n", ' ', '-'], $s);
	}

	// ---- text (PDF) ------------------------------------------------------------------------------------------

	/** @return array{iban:?string,transactions:list<array>} */
	public static function parseText(string $text, ?string $statementDate = null): array {
		$text = self::utf8($text);
		$lines = explode("\n", $text);
		$ref = $statementDate ?? self::latestDate($text);
		$year = $ref !== null ? (int)substr($ref, 0, 4) : (int)gmdate('Y');
		$month = $ref !== null ? (int)substr($ref, 5, 2) : 12;
		$debitCol = null;
		$creditCol = null;
		$balanceCol = false;
		$txs = [];
		$cur = null;
		$blank = 0;
		$headerSeen = false;
		$ownIban = null;
		$flush = function () use (&$cur, &$txs): void {
			if ($cur !== null) {
				$txs[] = $cur;
				$cur = null;
			}
		};
		foreach ($lines as $raw) {
			$raw = rtrim(str_replace("\t", '    ', $raw));
			$l = trim($raw);
			if ($l === '') {
				if (++$blank >= 2) {
					$flush();
				}
				continue;
			}
			$blank = 0;
			// column header ("Soll  Haben", "Addebiti  Accrediti"): remember where the columns are
			if (preg_match_all(self::DEBIT_COL, $l, $dm, PREG_OFFSET_CAPTURE) > 0 && preg_match_all(self::CREDIT_COL, $l, $cm, PREG_OFFSET_CAPTURE) > 0
				&& preg_match('/' . self::DATE_RE . '/u', $l) !== 1 && preg_match('/\d,\d\d/', $l) !== 1) {
				// the right-most match is the column ("Wir haben für Sie gebucht   Belastung   Gutschrift")
				$d = end($dm[0]);
				$c = end($cm[0]);
				$off = mb_strlen($raw) - mb_strlen(ltrim($raw));
				$debitCol = $off + mb_strlen(substr($l, 0, $d[1])) + mb_strlen($d[0]);
				$creditCol = $off + mb_strlen(substr($l, 0, $c[1])) + mb_strlen($c[0]);
				$balanceCol = preg_match('/\b(?:saldo|kontostand|balance)\b/iu', $l) === 1;
				$headerSeen = true;
				$flush();
				continue;
			}
			if (preg_match('/^(?:buchung\w*|bu-?tag|bu\.?\s?tag|datum|date|data(?:\s+(?:contabile|operazione|valuta))?|booking\w*|valuta)\b.*\b(?:betrag|importo|amount|vorgang|erläuterung|descrizione|description|wert|text)\b/iu', $l) === 1) {
				$headerSeen = true;
				$balanceCol = $balanceCol || preg_match('/\b(?:saldo|kontostand|balance)\b/iu', $l) === 1;
				$flush();
				continue;
			}
			if (preg_match(self::SKIP, $l) === 1) {
				$flush();
				continue;
			}
			$start = self::bookingLine($raw, $year, $month, $debitCol, $creditCol, $balanceCol);
			if ($start !== null && $start['amount'] !== null) {
				$flush();
				$cur = $start + ['lines' => [$start['desc']]];
				continue;
			}
			if ($cur === null) {
				if (!$headerSeen && $ownIban === null) {
					$ownIban = self::ibans($l)[0] ?? null;
				}
				continue;
			}
			if ($start !== null && $start['desc'] !== '' && $cur['valueDate'] === null && count($cur['lines']) === 1) {
				// ING style: second line starts with the value date
				$cur['valueDate'] = $start['date'];
				$cur['lines'][] = $start['desc'];
				continue;
			}
			if ($start !== null && $start['desc'] === '' && $cur['valueDate'] === null) {
				$cur['valueDate'] = $start['date'];
				continue;
			}
			if (count($cur['lines']) < 10) {
				$cur['lines'][] = $l;
			}
		}
		$flush();
		$out = [];
		foreach ($txs as $t) {
			$out[] = self::finish($t, $ownIban);
		}
		return ['iban' => $ownIban, 'transactions' => $out];
	}

	private static function latestDate(string $text): ?string {
		$best = null;
		foreach (Dates::find($text) as $d) {
			if ($best === null || $d['date'] > $best) {
				$best = $d['date'];
			}
		}
		return $best;
	}

	/** "03.11.2026 03.11.2026 Lastschrift ... -86,35" -> date, valueDate, amount, desc; null when the line does not start with a date */
	private static function bookingLine(string $raw, int $year, int $month, ?int $debitCol, ?int $creditCol, bool $balanceCol): ?array {
		$l = ltrim($raw);
		$indent = mb_strlen($raw) - mb_strlen($l);
		if ($indent > 12 || preg_match('/^' . self::DATE_RE . '/u', $l, $m) !== 1) {
			return null;
		}
		$date = self::date($m, $year, $month);
		if ($date === null) {
			return null;
		}
		$rest = mb_substr($l, mb_strlen($m[0]));
		$restOff = $indent + mb_strlen($m[0]);
		$valueDate = null;
		if (preg_match('/^\s+' . self::DATE_RE . '/u', $rest, $m2) === 1) {
			$valueDate = self::date(array_map('trim', $m2), $year, $month);
			$rest = mb_substr($rest, mb_strlen($m2[0]));
			$restOff += mb_strlen($m2[0]);
		}
		// blank out any other dates so "03.11" is never read as an amount (a date further right is the value date: Commerzbank)
		$masked = (string)preg_replace_callback('/' . self::DATE_RE . '/u', function ($x) use (&$valueDate, $year, $month) {
			$valueDate ??= self::date($x, $year, $month);
			return str_repeat(' ', mb_strlen($x[0]));
		}, $rest);
		$amounts = [];
		if (preg_match_all(self::AMOUNT_RE, $masked, $mm, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) > 0) {
			foreach ($mm as $a) {
				$cents = Amounts::parseNumber($a[2][0]);
				if ($cents === null) {
					continue;
				}
				$suffix = strtoupper(trim($a[4][0] ?? ''));
				$sign = 0;
				if (trim($a[1][0] ?? '') === '-' || trim($a[3][0] ?? '') === '-' || $suffix === 'S') {
					$sign = -1;
				} elseif (trim($a[1][0] ?? '') === '+' || $suffix === 'H') {
					$sign = 1;
				}
				$startCol = $restOff + mb_strlen(substr($masked, 0, $a[0][1]));
				$amounts[] = ['cents' => $cents, 'sign' => $sign, 'end' => $startCol + mb_strlen(rtrim($a[0][0])), 'byte' => $a[0][1], 'len' => strlen($a[0][0]),
					'currency' => in_array($suffix, ['EUR', '€'], true) ? 'EUR' : (in_array($suffix, ['CHF', 'USD', '$'], true) ? ($suffix === '$' ? 'USD' : $suffix) : null)];
			}
		}
		if ($amounts !== [] && $balanceCol && count($amounts) >= 2) {
			array_pop($amounts); // running balance column
		}
		$amt = $amounts === [] ? null : $amounts[count($amounts) - 1];
		$desc = $masked;
		if ($amt !== null) {
			$desc = substr($masked, 0, $amt['byte']) . ' ' . substr($masked, $amt['byte'] + $amt['len']);
		}
		$desc = trim((string)preg_replace('/\s{2,}/u', '  ', $desc));
		$sign = $amt['sign'] ?? 0;
		if ($amt !== null && $sign === 0 && $debitCol !== null && $creditCol !== null) {
			$sign = abs($amt['end'] - $debitCol) <= abs($amt['end'] - $creditCol) ? -1 : 1;
		}
		return ['date' => $date, 'valueDate' => $valueDate, 'amount' => $amt === null ? null : $amt['cents'], 'sign' => $sign, 'currency' => $amt['currency'] ?? null, 'desc' => $desc];
	}

	private static function date(array $m, int $year, int $month): ?string {
		$d = (int)$m[1];
		$mo = (int)$m[3];
		if (($m[4] ?? '') !== '') {
			return Dates::make((int)$m[4], $mo, $d);
		}
		return Dates::make($mo > $month ? $year - 1 : $year, $mo, $d);
	}

	/** join the booking text, decide the sign, pull out counterparty, IBAN and reference */
	private static function finish(array $t, ?string $ownIban): array {
		$lines = array_values(array_filter($t['lines'], fn ($l) => trim($l) !== ''));
		$text = trim(implode("\n", $lines));
		$sign = $t['sign'];
		$lower = ' ' . Text::lower($text) . ' ';
		if ($sign === 0) {
			$sign = self::keywordSign($lower) ?? 1;
		}
		$valueDate = $t['valueDate'];
		if ($valueDate === null && preg_match('/(?:wertstellung|valuta|value date|wert)\s*:?\s*(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/iu', $text, $vm) === 1) {
			$valueDate = Dates::make((int)$vm[3], (int)$vm[2], (int)$vm[1]);
		}
		$currency = $t['currency'] ?? (preg_match('/\b(CHF|USD|GBP)\b/', $text, $cm) === 1 ? $cm[1] : 'EUR');
		[$counterparty, $iban, $reference] = self::details($lines, $ownIban);
		return ['date' => $t['date'], 'valueDate' => $valueDate, 'amount' => $sign * $t['amount'], 'currency' => $currency,
			'counterparty' => $counterparty, 'iban' => $iban, 'reference' => $reference, 'text' => (string)preg_replace('/\s+/u', ' ', $text)];
	}

	private static function keywordSign(string $lower): ?int {
		$best = null;
		$bestPos = PHP_INT_MAX;
		foreach ([[self::DEBIT_WORDS, -1], [self::CREDIT_WORDS, 1]] as [$words, $s]) {
			foreach ($words as $w) {
				$p = mb_strpos($lower, $w);
				if ($p !== false && $p < $bestPos) {
					$bestPos = $p;
					$best = $s;
				}
			}
		}
		return $best;
	}

	/** @param list<string> $lines @return array{0:?string,1:?string,2:?string} counterparty, iban, reference */
	public static function details(array $lines, ?string $ownIban = null): array {
		$text = implode("\n", $lines);
		$iban = null;
		foreach (self::ibans($text) as $i) {
			if ($i !== $ownIban) {
				$iban = $i;
				break;
			}
		}
		// SEPA tags (SVWZ+, EREF+ ...) and labelled references
		$reference = null;
		$flat = (string)preg_replace('/\s*\n\s*/u', ' ', $text);
		if (preg_match('/SVWZ[+:]\s*(.+?)(?=\s+(?:EREF|MREF|CRED|KREF|ABWA|ABWE|IBAN|BIC)[+:]|$)/u', $flat, $m) === 1) {
			$reference = trim($m[1]);
		} elseif (preg_match('/(?<![\p{L}\-])(?:verwendungszweck|vwz|zahlungsgrund|referenz|reference|ref\.|rif\.|causale|remittance info|zweck)\s*[:.]?\s*(.+?)(?=\s+(?:IBAN|BIC|EREF|End-to-End|Mandat|Mandatsref|Gläubiger|Glaeubiger|CRED|ID\.\s?mandato|Wertstellung)\b|\s+[A-Z]{2}\d{2}\s?[A-Z0-9]{4}|$)/iu', $flat, $m) === 1) {
			$reference = trim($m[1], " \t:;,.-");
		}
		// counterparty: first meaningful segment that is not a booking type, a reference, an IBAN or a number
		$counterparty = null;
		$cpLine = -1;
		foreach ($lines as $li => $line) {
			foreach (preg_split('/\s{2,}|\s[•|]\s|\s\/\s/u', $line) ?: [] as $seg) {
				$c = self::stripType($seg);
				if ($c === '' || mb_strlen($c) < 3 || preg_match('/^(?:SVWZ|EREF|MREF|CRED|KREF|IBAN|BIC|ABWA|Verwendungszweck|VWZ|Referenz|Reference|Ref\.|Rif\.|Causale|Mandat|Gläubiger|Wertstellung|Valuta|PN:|End-to-End|ID\.)/iu', $c) === 1) {
					continue;
				}
				if (preg_match('/^[\d\W]+$/u', $c) === 1 || preg_match('/^[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){3,8}$/u', $c) === 1) {
					continue;
				}
				if ($reference !== null && $c === $reference) {
					continue;
				}
				$counterparty = $c;
				$cpLine = $li;
				break 2;
			}
		}
		if ($reference === null && $cpLine >= 0) {
			// no label: the free text after the counterparty line, without IBAN/BIC/mandate lines
			$rest = [];
			foreach (array_slice($lines, $cpLine + 1) as $line) {
				foreach (preg_split('/\s{2,}|\s[•|]\s/u', $line) ?: [] as $seg) {
					$seg = trim($seg);
					if (self::stripType($seg) === '' || preg_match('/^(?:IBAN|BIC|Mandat|Gläubiger|Glaeubiger|CRED|EREF|MREF|End-to-End|ID\.\s?mandato|Wertstellung|Valuta|Carta|Karte)/iu', $seg) === 1
						|| preg_match('/^[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){3,8}$/u', $seg) === 1) {
						continue;
					}
					$rest[] = $seg;
				}
			}
			$reference = $rest === [] ? null : trim((string)preg_replace('/\s+(?:ID\.\s?MANDATO|Mandat\w*|MREF|EREF|CRED|End-to-End)\b.*$/iu', '', implode(' ', $rest)));
		}
		if ($counterparty !== null) {
			// "ABWA+" (original payee) beats the first line
			if (preg_match('/ABWA\+\s*(.+?)(?=\s+[A-Z]{4}\+|$)/u', $flat, $m) === 1) {
				$counterparty = trim($m[1]);
			}
			$counterparty = trim((string)preg_replace('/\s+(?:IBAN|BIC)\b.*$/iu', '', $counterparty), " \t:;,-•");
			// "SEPA-Lastschrift von Stadtwerke" / "Bonifico a favore di Ditta Rossi"
			$counterparty = trim((string)preg_replace('/^(?:von|an|from|to|a favore di|a favore|favore|da|di|per|beneficiario|ordinante|ord|ben|empfänger|auftraggeber|zahlungsempfänger|payee)\s*[:.]?\s+/iu', '', $counterparty));
			$counterparty = trim((string)preg_replace('/\s+(?:sagt danke|dice grazie)$/iu', '', $counterparty));
		}
		return [$counterparty === '' ? null : $counterparty, $iban, $reference === '' ? null : $reference];
	}

	/**
	 * valid IBANs in reading order, written with or without spaces and directly followed by other words ("IBAN: DE89...000 BIC: ...")
	 * @return list<string>
	 */
	public static function ibans(string $text): array {
		$out = [];
		$u = strtoupper($text);
		if (preg_match_all('/(?<![A-Z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,34}/u', $u, $mm, PREG_OFFSET_CAPTURE) > 0) {
			foreach ($mm[0] as [$raw]) {
				$flat = str_replace(' ', '', $raw);
				for ($len = min(34, strlen($flat)); $len >= 15; $len--) {
					$cand = substr($flat, 0, $len);
					if (Identifiers::ibanValid($cand)) {
						if (!in_array($cand, $out, true)) {
							$out[] = $cand;
						}
						break;
					}
				}
			}
		}
		return $out;
	}

	private static function stripType(string $seg): string {
		$s = trim($seg);
		$words = array_merge(self::DEBIT_WORDS, self::CREDIT_WORDS, self::TYPE_WORDS);
		usort($words, fn ($a, $b) => mb_strlen($b) <=> mb_strlen($a));
		do {
			$before = $s;
			foreach ($words as $w) {
				if (mb_stripos($s, $w) === 0 && preg_match('/^' . preg_quote($w, '/') . '(?![\p{L}])/iu', $s) === 1) {
					$s = ltrim(mb_substr($s, mb_strlen($w)), " \t:;,.-•/");
				}
			}
		} while ($s !== $before && $s !== '');
		return $s;
	}

	// ---- CSV --------------------------------------------------------------------------------------------------

	private const CSV_COLS = [
		'date' => ['buchungstag', 'buchungsdatum', 'buchung', 'datum', 'date', 'booking date', 'data', 'data contabile', 'data operazione', 'data registrazione', 'transaction date', 'completed date', 'started date'],
		'valueDate' => ['valutadatum', 'valuta', 'wertstellung', 'wertstellungsdatum', 'value date', 'data valuta'],
		'amount' => ['betrag', 'betrag (eur)', 'betrag (€)', 'umsatz', 'amount', 'amount (eur)', 'importo', 'importo (eur)', 'importo euro'],
		'debit' => ['soll', 'belastung', 'ausgang', 'addebiti', 'uscite', 'dare', 'debit', 'money out', 'paid out'],
		'credit' => ['haben', 'gutschrift', 'eingang', 'accrediti', 'entrate', 'avere', 'credit', 'money in', 'paid in'],
		'counterparty' => ['beguenstigter/zahlungspflichtiger', 'begünstigter/zahlungspflichtiger', 'auftraggeber/empfänger', 'auftraggeber / begünstigter', 'zahlungsempfänger*in', 'zahlungspflichtige*r', 'name zahlungsbeteiligter',
			'empfänger', 'auftraggeber', 'payee', 'payer', 'counterparty', 'partner name', 'name', 'beneficiario', 'ordinante', 'beneficiario/ordinante', 'controparte', 'description'],
		'iban' => ['kontonummer/iban', 'iban zahlungsbeteiligter', 'iban', 'konto', 'kontonummer', 'account number', 'partner iban', 'iban controparte', 'iban beneficiario'],
		'reference' => ['verwendungszweck', 'payment reference', 'reference', 'causale', 'descrizione', 'descrizione completa', 'descrizione_completa', 'remittance information', 'details', 'buchungsdetails'],
		'type' => ['buchungstext', 'umsatzart', 'vorgang', 'transaction type', 'type', 'tipo operazione', 'operazione'],
		'currency' => ['währung', 'waehrung', 'currency', 'divisa'],
		'account' => ['auftragskonto', 'iban auftragskonto', 'eigenes konto', 'own account'],
	];

	/** @return array{iban:?string,transactions:list<array>} */
	public static function parseCsv(string $csv): array {
		$csv = self::utf8($csv);
		$lines = array_values(array_filter(explode("\n", $csv), fn ($l) => trim($l) !== ''));
		$delim = ';';
		$bestCount = 0;
		foreach ([';', "\t", ','] as $d) {
			$c = array_sum(array_map(fn ($l) => substr_count($l, $d), array_slice($lines, 0, 20)));
			if ($c > $bestCount) {
				$bestCount = $c;
				$delim = $d;
			}
		}
		$map = null;
		$out = [];
		$own = null;
		foreach ($lines as $line) {
			$row = str_getcsv($line, $delim, '"', '');
			if ($map === null) {
				$map = self::csvHeader($row);
				if ($map === null && $own === null) {
					$own = self::ibans($line)[0] ?? null; // preamble ("IBAN;DE51 ...")
				}
				continue;
			}
			if (count($row) < 2) {
				continue;
			}
			$get = fn (string $k) => isset($map[$k]) ? trim((string)($row[$map[$k]] ?? '')) : '';
			$date = self::csvDate($get('date'));
			if ($date === null) {
				continue;
			}
			if (isset($map['amount'])) {
				$cents = self::csvAmount($get('amount'));
			} else {
				$deb = self::csvAmount($get('debit'));
				$cred = self::csvAmount($get('credit'));
				$cents = $deb !== null && $deb !== 0 ? -abs($deb) : $cred;
			}
			if ($cents === null) {
				continue;
			}
			$type = $get('type');
			$ref = $get('reference');
			$cp = $get('counterparty');
			$ibanRaw = strtoupper((string)preg_replace('/\s+/', '', $get('iban')));
			$iban = Identifiers::ibanValid($ibanRaw) ? $ibanRaw : null;
			if ($own === null && isset($map['account'])) {
				$a = strtoupper((string)preg_replace('/\s+/', '', $get('account')));
				$own = Identifiers::ibanValid($a) ? $a : null;
			}
			if ($iban === null && $ref !== '') {
				$iban = self::ibans($ref)[0] ?? null;
			}
			$cur = strtoupper($get('currency'));
			$out[] = ['date' => $date, 'valueDate' => self::csvDate($get('valueDate')), 'amount' => $cents, 'currency' => preg_match('/^[A-Z]{3}$/', $cur) === 1 ? $cur : 'EUR',
				'counterparty' => $cp === '' ? null : $cp, 'iban' => $iban, 'reference' => $ref === '' ? null : $ref,
				'text' => trim(implode(' ', array_filter([$type, $cp, $ref])))];
		}
		return ['iban' => $own, 'transactions' => $out];
	}

	/** first row naming a date and an amount (or debit+credit) column @return ?array<string,int> */
	private static function csvHeader(array $row): ?array {
		$norm = array_map(fn ($c) => trim((string)preg_replace('/\s+/u', ' ', Text::lower(trim((string)$c, " \t\"'")))), $row);
		$map = [];
		foreach (self::CSV_COLS as $key => $names) {
			foreach ($names as $n) {
				foreach ($norm as $i => $c) {
					if ($c === $n && !in_array($i, $map, true)) {
						$map[$key] = $i;
						break 2;
					}
				}
			}
		}
		if (isset($map['date']) && (isset($map['amount']) || (isset($map['debit']) && isset($map['credit'])))) {
			// Italian exports: "Descrizione" (short, the counterparty) next to "Causale" (the reference)
			if (!isset($map['counterparty'])) {
				foreach ($norm as $i => $c) {
					if (in_array($c, ['descrizione', 'description', 'beschreibung'], true) && $i !== ($map['reference'] ?? null)) {
						$map['counterparty'] = $i;
						break;
					}
				}
			}
			return $map;
		}
		return null;
	}

	private static function csvDate(string $s): ?string {
		$s = trim($s);
		if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $s, $m) === 1) {
			return Dates::make((int)$m[1], (int)$m[2], (int)$m[3]);
		}
		if (preg_match('/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/', $s, $m) === 1) {
			return Dates::make((int)$m[3], (int)$m[2], (int)$m[1]);
		}
		return null;
	}

	private static function csvAmount(string $s): ?int {
		$s = trim(str_replace(['€', 'EUR', ' ', '+'], '', $s));
		if ($s === '') {
			return null;
		}
		$neg = str_ends_with($s, '-');
		$c = Amounts::parseNumber(rtrim($s, '-'));
		return $c === null ? null : ($neg ? -$c : $c);
	}

	// ---- camt.053 ---------------------------------------------------------------------------------------------

	/** @return array{iban:?string,transactions:list<array>} */
	public static function parseCamt(string $xml): array {
		$dom = new \DOMDocument();
		$prev = libxml_use_internal_errors(true);
		$ok = $dom->loadXML($xml, LIBXML_NONET | LIBXML_NOBLANKS);
		libxml_clear_errors();
		libxml_use_internal_errors($prev);
		if (!$ok) {
			return ['iban' => null, 'transactions' => []];
		}
		$xp = new \DOMXPath($dom);
		$q = function (string $path, ?\DOMNode $ctx = null) use ($xp): string {
			$expr = implode('/', array_map(fn ($p) => $p === '' ? '' : "*[local-name()='" . $p . "']", explode('/', $path)));
			$n = $xp->query($expr, $ctx);
			return $n !== false && $n->length > 0 ? trim((string)$n->item(0)->textContent) : '';
		};
		$all = function (string $path, \DOMNode $ctx) use ($xp): array {
			$expr = implode('/', array_map(fn ($p) => "*[local-name()='" . $p . "']", explode('/', $path)));
			$n = $xp->query($expr, $ctx);
			return $n === false ? [] : iterator_to_array($n);
		};
		$own = null;
		$out = [];
		foreach ($xp->query("//*[local-name()='Stmt']") ?: [] as $stmt) {
			$own ??= $q('Acct/Id/IBAN', $stmt) ?: null;
			foreach ($all('Ntry', $stmt) as $e) {
				$dir = $q('CdtDbtInd', $e) === 'DBIT' ? -1 : 1;
				if ($q('RvslInd', $e) === 'true') {
					$dir = -$dir;
				}
				$date = substr($q('BookgDt/Dt', $e) ?: $q('BookgDt/DtTm', $e), 0, 10);
				$val = substr($q('ValDt/Dt', $e) ?: $q('ValDt/DtTm', $e), 0, 10);
				$entryAmt = Amounts::parseNumber($q('Amt', $e));
				$cur = $xp->query("*[local-name()='Amt']", $e)?->item(0)?->attributes?->getNamedItem('Ccy')?->nodeValue ?? 'EUR';
				$info = $q('AddtlNtryInf', $e);
				$details = $all('NtryDtls/TxDtls', $e);
				if ($details === []) {
					$details = [null];
				}
				foreach ($details as $d) {
					$amt = $entryAmt;
					if ($d !== null && count($details) > 1) {
						$amt = Amounts::parseNumber($q('Amt', $d) ?: $q('AmtDtls/TxAmt/Amt', $d)) ?? $amt;
					}
					$side = $dir < 0 ? 'Cdtr' : 'Dbtr';
					$name = $d === null ? '' : ($q('RltdPties/' . $side . '/Nm', $d) ?: $q('RltdPties/' . $side . '/Pty/Nm', $d));
					$ult = $d === null ? '' : $q('RltdPties/Ultmt' . $side . '/Nm', $d);
					$iban = $d === null ? '' : $q('RltdPties/' . $side . 'Acct/Id/IBAN', $d);
					$ustrd = $d === null ? [] : array_map(fn ($n) => trim($n->textContent), $all('RmtInf/Ustrd', $d));
					$strd = $d === null ? '' : $q('RmtInf/Strd/CdtrRefInf/Ref', $d);
					$ref = trim(implode(' ', $ustrd)) ?: $strd ?: ($d === null ? '' : $q('Refs/EndToEndId', $d));
					if ($ref === 'NOTPROVIDED') {
						$ref = '';
					}
					if ($date === '' || $amt === null) {
						continue;
					}
					$out[] = ['date' => $date, 'valueDate' => $val !== '' ? $val : null, 'amount' => $dir * $amt, 'currency' => $cur,
						'counterparty' => ($ult ?: $name) ?: null, 'iban' => Identifiers::ibanValid($iban) ? strtoupper($iban) : null,
						'reference' => $ref !== '' ? $ref : null, 'text' => trim(implode(' ', array_filter([$info, $name, $ref])))];
				}
			}
		}
		return ['iban' => $own, 'transactions' => $out];
	}
}
