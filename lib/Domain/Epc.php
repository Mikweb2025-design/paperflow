<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * EPC069-12 "SEPA credit transfer" QR payload (GiroCode, QR-Bonifico): any European banking app scans it and
 * fills in recipient, IBAN, amount and reference. Version 002 (BIC optional), character set 1 (UTF-8), SCT, EUR only.
 *
 * Lines: BCD / 002 / 1 / SCT / BIC / name (<=70) / IBAN / EUR amount / purpose (4) / structured RF reference (<=35)
 *        / unstructured remittance text (<=140) / beneficiary-to-originator info (<=70). Max 331 bytes in total.
 * Structured reference and unstructured text are mutually exclusive.
 */
final class Epc {
	public const MAX_BYTES = 331;
	public const MIN_CENTS = 1;
	public const MAX_CENTS = 99999999999;

	/** characters the EPC standard allows (Latin, UTF-8) - control characters and line breaks are removed */
	private static function clean(string $s, int $max): string {
		$s = trim((string)preg_replace('/[\x00-\x1F\x7F]+|\s+/u', ' ', $s));
		return mb_substr($s, 0, $max);
	}

	/** ISO 11649 creditor reference "RF18 5390 0754 7034" (mod 97 = 1) */
	public static function rfValid(string $ref): bool {
		$r = strtoupper((string)preg_replace('/\s+/', '', $ref));
		if (preg_match('/^RF\d{2}[A-Z0-9]{1,21}$/', $r) !== 1) {
			return false;
		}
		$s = substr($r, 4) . substr($r, 0, 4);
		$num = '';
		foreach (str_split($s) as $ch) {
			$num .= ctype_alpha($ch) ? (string)(ord($ch) - 55) : $ch;
		}
		$mod = 0;
		foreach (str_split($num, 7) as $chunk) {
			$mod = (int)($mod . $chunk) % 97;
		}
		return $mod === 1;
	}

	/**
	 * Build and validate. Fields: name, iban, amount (int cents, optional), currency (default EUR), bic, reference
	 * (RF creditor reference -> structured field, anything else -> remittance text), text (remittance text), purpose (4 chars),
	 * info (note to the payer).
	 * Error codes: iban_missing, iban_invalid, name_missing, currency_not_eur, amount_too_small, amount_too_large,
	 * bic_invalid, purpose_invalid, payload_too_long. Warnings (the payload is still made): name_truncated, text_truncated,
	 * info_truncated, reference_and_text (both given: the reference wins, the text is dropped).
	 * @return array{ok:bool,payload:?string,errors:list<string>,warnings:list<string>,fields:array<string,string>}
	 */
	public static function build(array $f): array {
		$errors = [];
		$warnings = [];
		$iban = strtoupper((string)preg_replace('/\s+/', '', (string)($f['iban'] ?? '')));
		if ($iban === '') {
			$errors[] = 'iban_missing';
		} elseif (!Identifiers::ibanValid($iban)) {
			$errors[] = 'iban_invalid';
		}
		$rawName = trim((string)preg_replace('/\s+/u', ' ', (string)($f['name'] ?? '')));
		$name = self::clean($rawName, 70);
		if ($name === '') {
			$errors[] = 'name_missing';
		} elseif (mb_strlen($rawName) > 70) {
			$warnings[] = 'name_truncated';
		}
		$cur = strtoupper(trim((string)($f['currency'] ?? '')));
		if ($cur !== '' && $cur !== 'EUR') {
			$errors[] = 'currency_not_eur';
		}
		$cents = $f['amount'] ?? null;
		$amount = '';
		if ($cents !== null && $cents !== '') {
			$cents = (int)$cents;
			if ($cents < self::MIN_CENTS) {
				$errors[] = 'amount_too_small';
			} elseif ($cents > self::MAX_CENTS) {
				$errors[] = 'amount_too_large';
			} else {
				$amount = 'EUR' . intdiv($cents, 100) . '.' . sprintf('%02d', $cents % 100);
			}
		}
		$bic = strtoupper((string)preg_replace('/\s+/', '', (string)($f['bic'] ?? '')));
		if ($bic !== '' && preg_match('/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/', $bic) !== 1) {
			$errors[] = 'bic_invalid';
		}
		$purpose = strtoupper(trim((string)($f['purpose'] ?? '')));
		if ($purpose !== '' && preg_match('/^[A-Z0-9]{4}$/', $purpose) !== 1) {
			$errors[] = 'purpose_invalid';
		}
		$reference = trim((string)($f['reference'] ?? ''));
		$text = trim((string)($f['text'] ?? ''));
		$structured = '';
		if ($reference !== '' && self::rfValid($reference)) {
			$structured = strtoupper((string)preg_replace('/\s+/', '', $reference));
			if ($text !== '') {
				$warnings[] = 'reference_and_text';
				$text = '';
			}
		} elseif ($reference !== '') {
			$text = $text === '' ? $reference : $reference . ' ' . $text;
		}
		$cleanText = self::clean($text, 140);
		if (mb_strlen(trim((string)preg_replace('/\s+/u', ' ', $text))) > 140) {
			$warnings[] = 'text_truncated';
		}
		$rawInfo = (string)($f['info'] ?? '');
		$info = self::clean($rawInfo, 70);
		if (mb_strlen(trim($rawInfo)) > 70) {
			$warnings[] = 'info_truncated';
		}
		$fields = ['bic' => $bic, 'name' => $name, 'iban' => $iban, 'amount' => $amount, 'purpose' => $purpose, 'reference' => $structured, 'text' => $cleanText, 'info' => $info];
		$payload = null;
		if ($errors === []) {
			$lines = ['BCD', '002', '1', 'SCT', $bic, $name, $iban, $amount, $purpose, $structured, $cleanText, $info];
			$payload = rtrim(implode("\n", $lines), "\n");
			if (strlen($payload) > self::MAX_BYTES) {
				$errors[] = 'payload_too_long';
				$payload = null;
			}
		}
		return ['ok' => $errors === [], 'payload' => $payload, 'errors' => $errors, 'warnings' => $warnings, 'fields' => $fields];
	}

	/**
	 * From a Paperflow document (Store::row / Analyzer fields: correspondent, iban, amount, currency, invoiceNo) and,
	 * optionally, its text (for the BIC). The invoice number becomes the remittance text ("Rechnung 2026-117" style
	 * prefix given in $label, e.g. t('Invoice')).
	 */
	public static function fromDocument(array $doc, string $text = '', string $label = ''): array {
		$inv = trim((string)($doc['invoiceNo'] ?? ''));
		$ref = $inv === '' ? '' : (self::rfValid($inv) || $label === '' ? $inv : $label . ' ' . $inv);
		return self::build([
			'name' => (string)($doc['payee'] ?? $doc['correspondent'] ?? ''),
			'iban' => (string)($doc['iban'] ?? ''),
			'amount' => $doc['amount'] ?? null,
			'currency' => (string)($doc['currency'] ?? ''),
			'bic' => (string)($doc['bic'] ?? ($text !== '' ? self::bic($text) : '')),
			'reference' => $ref,
		]);
	}

	/** @return ?string null when no payment QR can be made (no valid IBAN, not EUR, amount out of range); invalid BICs are dropped */
	public static function payload(string $name, string $iban, ?int $cents, ?string $currency, string $reference = '', string $bic = ''): ?string {
		$bic = strtoupper((string)preg_replace('/\s+/', '', $bic));
		if ($bic !== '' && preg_match('/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/', $bic) !== 1) {
			$bic = '';
		}
		return self::build(['name' => $name, 'iban' => $iban, 'amount' => $cents, 'currency' => (string)$currency, 'reference' => $reference, 'bic' => $bic])['payload'];
	}

	/** parse a payload back into its fields (round trip, scanning) @return ?array<string,string> */
	public static function parse(string $payload): ?array {
		$l = explode("\n", str_replace("\r\n", "\n", $payload));
		if (($l[0] ?? '') !== 'BCD' || !in_array($l[1] ?? '', ['001', '002'], true) || ($l[3] ?? '') !== 'SCT') {
			return null;
		}
		$amount = $l[7] ?? '';
		$cents = preg_match('/^EUR(\d{1,9})(?:\.(\d{1,2}))?$/', $amount, $m) === 1 ? (int)$m[1] * 100 + (int)str_pad($m[2] ?? '0', 2, '0') : null;
		return ['version' => $l[1], 'bic' => $l[4] ?? '', 'name' => $l[5] ?? '', 'iban' => $l[6] ?? '', 'amount' => $cents, 'purpose' => $l[8] ?? '',
			'reference' => $l[9] ?? '', 'text' => $l[10] ?? '', 'info' => $l[11] ?? ''];
	}

	/** payload + crisp SVG (QR version <= 13, ECC M as the EPC guideline requires) @return array{payload:string,svg:string,version:int}|null */
	public static function qr(array $build, int $scale = 4): ?array {
		if (($build['payload'] ?? null) === null) {
			return null;
		}
		$q = QrEncoder::encode($build['payload'], 'M', 1, 13);
		return ['payload' => $build['payload'], 'svg' => QrEncoder::toSvg($q, $scale, 4, '#000', '#fff', 'GiroCode / EPC QR'), 'version' => $q['version']];
	}

	/** BIC printed on the document next to the IBAN ("BIC: COBADEFFXXX") */
	public static function bic(string $text): string {
		return preg_match('/\b(?:BIC|SWIFT)(?:[\s\/-]*(?:Code|SWIFT))?\s*[:.]?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/u', strtoupper($text), $m) === 1 ? $m[1] : '';
	}
}
