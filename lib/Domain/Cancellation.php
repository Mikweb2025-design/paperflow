<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Cancellation assistant: writes the cancellation letter of a subscription or contract (DE / IT / EN, with the
 * customer and contract numbers found in the documents, the correct end date from the notice period, and the
 * special right of termination after a price increase), and then follows it up:
 *   sent -> confirmed (a later letter from the same sender confirms it) -> ended (no more bills after the end date)
 *   or: no confirmation after 21 days (nudge), or: billed after the end date (they keep charging).
 */
final class Cancellation {
	public const CONFIRM_DAYS = 21;

	/** label => kind of reference, longest labels first where they overlap */
	private const REFS = [
		'customer' => ['kundennummer', 'kunden-nr', 'kundennr', 'kunden nr', 'numero cliente', 'codice cliente', 'n. cliente', 'cod. cliente', 'customer number', 'customer no', 'customer id', 'account number', 'account no'],
		'contract' => ['vertragsnummer', 'vertrags-nr', 'vertragsnr', 'vertragskonto', 'numero contratto', 'n. contratto', 'codice contratto', 'contract number', 'contract no', 'agreement number', 'subscription id'],
		'policy' => ['versicherungsscheinnummer', 'versicherungsschein-nr', 'policennummer', 'policen-nr', 'numero polizza', 'n. polizza', 'polizza n', 'policy number', 'policy no'],
		'phone' => ['rufnummer', 'mobilfunknummer', 'numero di telefono', 'numero telefonico', 'phone number', 'mobile number'],
		'meter' => ['zählernummer', 'zaehlernummer', 'codice pod', 'pod', 'pdr', 'meter number'],
	];
	private const CONFIRM = [
		'kündigungsbestätigung', 'bestätigung ihrer kündigung', 'bestätigen ihre kündigung', 'bestätigen wir ihre kündigung', 'bestätigen wir die kündigung', 'ihre kündigung haben wir erhalten', 'kündigung zum',
		'conferma di disdetta', 'conferma disdetta', 'confermiamo la disdetta', 'confermiamo la cessazione', 'conferma della cessazione', 'disdetta è stata registrata', 'abbiamo ricevuto la sua disdetta',
		'cancellation confirmation', 'confirm your cancellation', 'confirm the cancellation', 'confirmation of cancellation', 'your cancellation has been', 'has been cancelled', 'we have received your cancellation',
	];

	/** customer, contract, policy, phone and meter numbers written in the documents @return array<string,string> */
	public static function references(string $text): array {
		$t = Text::clean($text);
		$out = [];
		foreach (self::REFS as $kind => $labels) {
			foreach ($labels as $label) {
				$re = '/(?<![\p{L}])' . preg_quote($label, '/') . '\.?\s*(?:[:#]|nr\.?|n\.|no\.?)?\s*([A-Z0-9][A-Z0-9\/.\- ]{2,28}[A-Z0-9])/iu';
				if (preg_match($re, $t, $m) === 1) {
					$v = trim((string)preg_replace('/\s{2,}.*$/u', '', $m[1]));
					// a value ends at the next label-like word ("12345 Datum")
					$v = trim((string)preg_replace('/\s+[\p{L}]{3,}.*$/u', '', $v));
					if (preg_match('/\d/', $v) === 1 && mb_strlen($v) >= 3) {
						$out[$kind] = $v;
						break;
					}
				}
			}
		}
		return $out;
	}

	private const ZIP = '/(?:\b(?:[A-Z]{1,2}-)?\d{4,5}\s+\p{Lu}[\p{L}\-. ()]{2,}|\b\p{Lu}[\p{L}]+\s+[A-Z]{1,2}\d[A-Z\d]?\s\d[A-Z]{2}\b)/u';
	private const STREET = '/(str\.|straße|strasse|weg\b|platz\b|allee\b|gasse\b|ring\b|damm\b|ufer\b|kai\b|via\b|viale\b|piazza\b|corso\b|largo\b|road\b|street\b|lane\b|avenue\b|\p{L}{3,}\s+\d+[a-z]?\s*$|^\d+[a-z]?\s+\p{L}{3,})/iu';

	/** street and town in one line part list ("Antennenring 5", "40210 Düsseldorf") @return array{street?:string,zip?:string} */
	private static function addressParts(array $parts, string $key): array {
		$found = [];
		foreach ($parts as $p) {
			$p = trim($p, " \t,;");
			if ($p === '' || str_contains($p, ':') || str_contains($p, '@') || preg_match('/www\.|https?:/i', $p) === 1 || ($key !== '' && Text::nameKey($p) === $key) || mb_strlen($p) > 60) {
				continue;
			}
			if (!isset($found['zip']) && preg_match(self::ZIP, $p, $zm) === 1) {
				$found['zip'] = trim($zm[0]);
			} elseif (!isset($found['street']) && !isset($found['zip']) && preg_match(self::STREET, $p) === 1 && preg_match('/\d/', $p) === 1 && preg_match('/\p{L}{3,}/u', $p) === 1) {
				$found['street'] = $p;
			}
		}
		return $found;
	}

	/** @return list<string> */
	private static function split(string $line): array {
		return preg_split('/\s+[·|•\-–]\s+|,\s+|\s{3,}/u', trim($line)) ?: [];
	}

	/**
	 * Street and town next to a name: the one-line return address or footer ("Firma · Straße 1 · 12345 Ort") first,
	 * then the lines below the name in the letterhead or the address window. Also finds the user's own address.
	 * @return list<string>
	 */
	public static function address(string $text, string $name): array {
		$lines = array_values(array_filter(array_map('trim', explode("\n", Text::clean($text))), fn ($l) => $l !== ''));
		$key = Text::nameKey($name);
		if ($key === '') {
			return [];
		}
		$n = count($lines);
		$hits = [];
		for ($i = 0; $i < $n; $i++) {
			if (str_contains(Text::nameKey($lines[$i]), $key)) {
				$hits[] = $i;
			}
		}
		foreach ($hits as $i) {
			$parts = self::split($lines[$i]);
			$f = self::addressParts($parts, $key);
			// only the parts of the same column as the name: right-hand columns hold other things
			if (isset($f['street'], $f['zip'])) {
				return [$f['street'], $f['zip']];
			}
		}
		foreach ($hits as $i) {
			// the column of the name on the next lines (address window next to a date column)
			$col = mb_strpos($lines[$i], ltrim(self::split($lines[$i])[0] ?? ''));
			$found = [];
			for ($k = $i + 1; $k <= min($n - 1, $i + 3) && !isset($found['zip']); $k++) {
				$found += self::addressParts(array_slice(self::split($lines[$k]), 0, $col === 0 ? 2 : 4), $key);
			}
			if (isset($found['zip'])) {
				return array_values(array_filter([$found['street'] ?? null, $found['zip']]));
			}
		}
		return [];
	}

	private static function fmtDate(string $iso, string $lang): string {
		[$y, $m, $d] = array_map('intval', explode('-', $iso));
		$months = [
			'de' => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
			'it' => ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
			'en' => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
		];
		$mn = $months[$lang][$m - 1] ?? $months['en'][$m - 1];
		return match ($lang) {
			'de' => $d . '. ' . $mn . ' ' . $y,
			'it' => $d . ' ' . $mn . ' ' . $y,
			default => $d . ' ' . $mn . ' ' . $y,
		};
	}

	/**
	 * The letter. $c: {lang, today, place?, sender:{name, lines[]}, recipient:{name, lines[]}, refs{kind=>value}, subject?,
	 * effective? (end of the term) , reason? ('price_up' with priceDate/pct), product?}
	 * @return array{subject:string,date:string,salutation:string,paragraphs:list<string>,closing:string,refs:list<string>,sender:array,recipient:array,lang:string,text:string,filename:string}
	 */
	public static function letter(array $c): array {
		$lang = in_array($c['lang'] ?? 'en', ['de', 'it', 'en'], true) ? (string)$c['lang'] : 'en';
		$today = (string)$c['today'];
		$eff = $c['effective'] ?? null;
		$name = trim((string)($c['recipient']['name'] ?? ''));
		$product = trim((string)($c['product'] ?? ''));
		$refs = [];
		$refLabels = [
			'de' => ['customer' => 'Kundennummer', 'contract' => 'Vertragsnummer', 'policy' => 'Versicherungsscheinnummer', 'phone' => 'Rufnummer', 'meter' => 'Zählernummer'],
			'it' => ['customer' => 'Codice cliente', 'contract' => 'Numero contratto', 'policy' => 'Numero polizza', 'phone' => 'Numero di telefono', 'meter' => 'Codice POD/PDR'],
			'en' => ['customer' => 'Customer number', 'contract' => 'Contract number', 'policy' => 'Policy number', 'phone' => 'Phone number', 'meter' => 'Meter number'],
		][$lang];
		foreach ($c['refs'] ?? [] as $k => $v) {
			if (trim((string)$v) !== '' && isset($refLabels[$k])) {
				$refs[] = $refLabels[$k] . ': ' . trim((string)$v);
			}
		}
		$priceUp = ($c['reason'] ?? null) === 'price_up';
		$pct = isset($c['pct']) ? str_replace('.', $lang === 'en' ? '.' : ',', (string)$c['pct']) : null;
		$what = $product !== '' ? $product : null;
		$effText = $eff !== null ? self::fmtDate((string)$eff, $lang) : null;
		$p = [];
		if ($lang === 'de') {
			$subject = 'Kündigung' . ($what !== null ? ' ' . $what : ' meines Vertrags') . ($priceUp ? ' (Sonderkündigung wegen Preiserhöhung)' : '');
			$sal = 'Sehr geehrte Damen und Herren,';
			if ($priceUp) {
				$p[] = 'hiermit kündige ich ' . ($what !== null ? 'meinen Vertrag „' . $what . '“' : 'meinen Vertrag') . ' außerordentlich aufgrund der angekündigten Preiserhöhung' . ($pct !== null ? ' um ' . $pct . ' %' : '') . ' zum Zeitpunkt ihres Inkrafttretens, hilfsweise ordentlich zum nächstmöglichen Termin' . ($effText !== null ? ' (nach meiner Berechnung der ' . $effText . ')' : '') . '.';
			} else {
				$p[] = 'hiermit kündige ich ' . ($what !== null ? 'meinen Vertrag „' . $what . '“' : 'meinen Vertrag') . ' fristgerecht ' . ($effText !== null ? 'zum ' . $effText . ', hilfsweise zum nächstmöglichen Termin.' : 'zum nächstmöglichen Termin.');
			}
			$p[] = 'Bitte bestätigen Sie mir den Eingang dieser Kündigung und das genaue Vertragsende schriftlich. Einer Verlängerung oder einem Rückgewinnungsangebot per Telefon stimme ich nicht zu.';
			$p[] = 'Eine erteilte Einzugsermächtigung bzw. ein SEPA-Lastschriftmandat widerrufe ich mit Wirkung zum Vertragsende.';
			$closing = 'Mit freundlichen Grüßen';
			$dateLine = ($c['place'] ?? '') !== '' ? $c['place'] . ', ' . self::fmtDate($today, 'de') : self::fmtDate($today, 'de');
			$file = 'Kündigung';
		} elseif ($lang === 'it') {
			$subject = 'Disdetta' . ($what !== null ? ' ' . $what : ' del contratto') . ($priceUp ? ' (recesso per variazione del prezzo)' : '');
			$sal = 'Spettabile ' . ($name !== '' ? $name : 'Società') . ',';
			if ($priceUp) {
				$p[] = 'con la presente comunico il recesso dal contratto' . ($what !== null ? ' «' . $what . '»' : '') . ' a seguito della modifica unilaterale delle condizioni economiche' . ($pct !== null ? ' (aumento del ' . $pct . ' %)' : '') . ', senza penali né costi di disattivazione, con effetto dalla data di applicazione delle nuove condizioni o, in subordine, alla prima scadenza utile' . ($effText !== null ? ' (secondo i miei calcoli il ' . $effText . ')' : '') . '.';
			} else {
				$p[] = 'con la presente comunico la disdetta del contratto' . ($what !== null ? ' «' . $what . '»' : '') . ($effText !== null ? ' con effetto dal ' . $effText . ' o, in subordine, alla prima scadenza utile.' : ' alla prima scadenza utile.');
			}
			$p[] = 'Vi chiedo di confermare per iscritto la ricezione della presente e la data di cessazione del contratto, e di non procedere ad alcun rinnovo tacito.';
			$p[] = 'Revoco l’eventuale autorizzazione all’addebito diretto SEPA con effetto dalla data di cessazione.';
			$closing = 'Distinti saluti';
			$dateLine = ($c['place'] ?? '') !== '' ? $c['place'] . ', ' . self::fmtDate($today, 'it') : self::fmtDate($today, 'it');
			$file = 'Disdetta';
		} else {
			$subject = 'Cancellation' . ($what !== null ? ' of ' . $what : ' of my contract') . ($priceUp ? ' (price increase)' : '');
			$sal = 'Dear Sir or Madam,';
			if ($priceUp) {
				$p[] = 'I hereby cancel ' . ($what !== null ? 'my contract "' . $what . '"' : 'my contract') . ' because of the announced price increase' . ($pct !== null ? ' of ' . $pct . ' %' : '') . ', effective when the new price would apply, or otherwise at the earliest possible date' . ($effText !== null ? ' (by my calculation ' . $effText . ')' : '') . '.';
			} else {
				$p[] = 'I hereby give notice to cancel ' . ($what !== null ? 'my contract "' . $what . '"' : 'my contract') . ($effText !== null ? ' with effect from ' . $effText . ', or otherwise at the earliest possible date.' : ' at the earliest possible date.');
			}
			$p[] = 'Please confirm in writing that you have received this notice and the exact end date of the contract. I do not agree to any renewal.';
			$p[] = 'I revoke any direct debit mandate with effect from the end of the contract.';
			$closing = 'Yours faithfully';
			$dateLine = ($c['place'] ?? '') !== '' ? $c['place'] . ', ' . self::fmtDate($today, 'en') : self::fmtDate($today, 'en');
			$file = 'Cancellation';
		}
		$sender = ['name' => trim((string)($c['sender']['name'] ?? '')), 'lines' => array_values(array_filter(array_map('trim', (array)($c['sender']['lines'] ?? [])), fn ($x) => $x !== ''))];
		$recipient = ['name' => $name, 'lines' => array_values(array_filter(array_map('trim', (array)($c['recipient']['lines'] ?? [])), fn ($x) => $x !== ''))];
		$text = implode("\n", array_merge(
			array_filter([$sender['name']]), $sender['lines'], [''], array_filter([$recipient['name']]), $recipient['lines'], ['', $dateLine, '', $subject], $refs,
			['', $sal, ''], array_merge(...array_map(fn ($x) => [$x, ''], $p)), [$closing, '', '', $sender['name']]));
		$safe = trim((string)preg_replace('/[\x00-\x1F\x7F\/\\\\:*?"<>|]+/', ' ', $name !== '' ? $name : 'Vertrag'));
		return [
			'subject' => $subject, 'date' => $dateLine, 'salutation' => $sal, 'paragraphs' => $p, 'closing' => $closing, 'refs' => $refs, 'sender' => $sender,
			'recipient' => $recipient, 'lang' => $lang, 'text' => $text, 'filename' => $today . ' ' . $file . ' ' . mb_substr($safe, 0, 60) . '.pdf',
		];
	}

	/** does this text confirm a cancellation? */
	public static function confirms(string $text): bool {
		$t = Text::lower(Text::clean($text));
		foreach (self::CONFIRM as $k) {
			if (str_contains($t, $k)) {
				return $k !== 'kündigung zum' || str_contains($t, 'bestätig');
			}
		}
		return false;
	}

	/**
	 * Follow-up of a sent cancellation against the documents that arrived since.
	 * $c: {correspondent, sentAt (Y-m-d), effective?, confirmedAt?, confirmedDoc?}
	 * @return array{status:string,confirmedAt:?string,confirmedDoc:?int,billsAfter:list<array>,daysSinceSent:int,daysToEnd:?int,nudge:bool}
	 */
	public static function follow(array $c, array $records, string $today): array {
		$key = Text::nameKey((string)$c['correspondent']);
		$sent = (string)$c['sentAt'];
		$eff = $c['effective'] ?? null;
		$confAt = $c['confirmedAt'] ?? null;
		$confDoc = isset($c['confirmedDoc']) ? (int)$c['confirmedDoc'] : null;
		$after = [];
		$mine = array_filter($records, fn ($r) => $key !== '' && Text::nameKey((string)($r['correspondent'] ?? '')) === $key && !empty($r['date']));
		usort($mine, fn ($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
		foreach ($mine as $r) {
			$d = (string)$r['date'];
			if ($confAt === null && $d >= $sent && self::confirms((string)($r['text'] ?? ''))) {
				$confAt = $d;
				$confDoc = isset($r['id']) ? (int)$r['id'] : null;
				continue;
			}
			// a bill for a period after the end: they keep charging
			if ($eff !== null && $d > $eff && in_array($r['type'] ?? '', ['invoice', 'receipt', 'insurance'], true) && (int)($r['amount'] ?? 0) > 0 && !self::confirms((string)($r['text'] ?? ''))) {
				$after[] = ['id' => $r['id'] ?? null, 'date' => $d, 'amount' => (int)$r['amount'], 'currency' => (string)($r['currency'] ?? 'EUR')];
			}
		}
		$since = Dates::diffDays($sent, $today);
		$status = match (true) {
			$after !== [] => 'billed_after',
			$eff !== null && $today > $eff && $confAt !== null => 'ended',
			$confAt !== null => 'confirmed',
			$since > self::CONFIRM_DAYS => 'no_reply',
			default => 'sent',
		};
		return ['status' => $status, 'confirmedAt' => $confAt, 'confirmedDoc' => $confDoc, 'billsAfter' => $after, 'daysSinceSent' => $since,
			'daysToEnd' => $eff !== null && $eff >= $today ? Dates::diffDays($today, (string)$eff) : null, 'nudge' => $status === 'no_reply' || $status === 'billed_after'];
	}
}
