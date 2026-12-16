<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Pay run ("Zahlungslauf"): all open bills in one SEPA credit transfer file (ISO 20022 pain.001.001.03) that any
 * online banking can import - the bank still asks for the TAN, nothing is ever paid by Paperflow.
 *
 * Two jobs:
 *  - candidates(): which open bills can go into a file, which of them look wrong (a new IBAN for a sender we know,
 *    a bill that was already in an earlier file, a bill still waiting in Review) and which are pre-ticked
 *  - sctXml(): the file itself, in the restricted SEPA character set
 */
final class PayRun {
	public const TYPES = ['invoice', 'tax', 'medical', 'insurance', 'other'];
	public const MAX_ITEMS = 500;

	/** SEPA "Latin character set": a-z A-Z 0-9 / - ? : ( ) . , ' + space. Everything else is converted or dropped. */
	public static function sepaText(string $s, int $max): string {
		$s = strtr($s, [
			'ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'Ä' => 'Ae', 'Ö' => 'Oe', 'Ü' => 'Ue', 'ß' => 'ss', 'ẞ' => 'SS',
			'à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
			'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ñ' => 'n', 'ç' => 'c', 'ø' => 'oe', 'æ' => 'ae', 'œ' => 'oe', 'ł' => 'l', 'š' => 's', 'ž' => 'z', 'č' => 'c', 'ř' => 'r',
			'À' => 'A', 'Á' => 'A', 'Â' => 'A', 'Ã' => 'A', 'Å' => 'A', 'È' => 'E', 'É' => 'E', 'Ê' => 'E', 'Ë' => 'E', 'Ì' => 'I', 'Í' => 'I', 'Î' => 'I', 'Ï' => 'I',
			'Ò' => 'O', 'Ó' => 'O', 'Ô' => 'O', 'Õ' => 'O', 'Ù' => 'U', 'Ú' => 'U', 'Û' => 'U', 'Ñ' => 'N', 'Ç' => 'C', 'Ø' => 'Oe', 'Æ' => 'Ae', 'Œ' => 'Oe', 'Ł' => 'L', 'Š' => 'S', 'Ž' => 'Z', 'Č' => 'C', 'Ř' => 'R',
			'&' => '+', '€' => 'EUR', '"' => "'", '’' => "'", '‘' => "'", '“' => "'", '”' => "'", '–' => '-', '—' => '-', '_' => '-', '@' => '(at)', '#' => 'Nr.', '*' => '+', ';' => ',', '!' => '.', '=' => '-',
		]);
		$s = (string)preg_replace('/[^A-Za-z0-9\/\-?:().,\'+ ]+/u', ' ', $s);
		$s = trim((string)preg_replace('/\s+/', ' ', $s));
		return rtrim(substr($s, 0, $max));
	}

	/** an identification field (MsgId, EndToEndId): no spaces, no leading/trailing "/", no "//" */
	private static function sepaId(string $s, int $max): string {
		$s = self::sepaText($s, $max);
		$s = str_replace(' ', '', $s);
		$s = (string)preg_replace('#/{2,}#', '/', trim($s, '/'));
		return $s === '' ? 'NOTPROVIDED' : $s;
	}

	public static function amount(int $cents): string {
		return intdiv($cents, 100) . '.' . sprintf('%02d', $cents % 100);
	}

	/**
	 * sender key -> [iban => count] over the documents that have a valid IBAN. Bills already paid count as proof; only when a
	 * sender has none the other documents are used (the bill being checked never vouches for itself).
	 * @return array{paid:array<string,array<string,int>>,all:array<string,array<string,int>>}
	 */
	public static function knownIbans(array $docs): array {
		$paid = [];
		$all = [];
		foreach ($docs as $d) {
			$iban = self::cleanIban((string)($d['iban'] ?? ''));
			$k = Text::nameKey((string)($d['correspondent'] ?? ''));
			if ($iban === '' || $k === '' || !Identifiers::ibanValid($iban)) {
				continue;
			}
			$all[$k][$iban] = ($all[$k][$iban] ?? 0) + 1;
			if (!empty($d['paid'])) {
				$paid[$k][$iban] = ($paid[$k][$iban] ?? 0) + 1;
			}
		}
		return ['paid' => $paid, 'all' => $all];
	}

	private static function cleanIban(string $i): string {
		return strtoupper((string)preg_replace('/\s+/', '', $i));
	}

	/**
	 * @param list<array> $docs Store rows (every status; paid ones feed the IBAN memory)
	 * @param array<int,string> $exported document id => date of the file it was in
	 * @param array $own the user's own IBANs (never a payee)
	 * @return array{items:list<array>,skipped:array{noIban:int,badIban:int,foreign:int},total:int,selectedTotal:int}
	 */
	public static function candidates(array $docs, string $today, array $exported = [], array $own = []): array {
		$known = self::knownIbans($docs);
		$own = array_map([self::class, 'cleanIban'], $own);
		$items = [];
		$skipped = ['noIban' => 0, 'badIban' => 0, 'foreign' => 0];
		foreach ($docs as $d) {
			if (!empty($d['paid']) || !empty($d['dupOf']) || !in_array(DocTypes::baseType($d), self::TYPES, true) || (int)($d['amount'] ?? 0) <= 0) {
				continue;
			}
			if (!in_array($d['status'] ?? 'filed', ['filed', 'review'], true) || (!empty($d['due']) && ($d['dueKind'] ?? 'payment') !== 'payment')) {
				continue;
			}
			$cur = strtoupper((string)($d['currency'] ?? ''));
			if ($cur !== '' && $cur !== 'EUR') {
				$skipped['foreign']++;
				continue;
			}
			$iban = self::cleanIban((string)($d['iban'] ?? ''));
			if ($iban === '') {
				$skipped['noIban']++;
				continue;
			}
			if (!Identifiers::ibanValid($iban) || in_array($iban, $own, true)) {
				$skipped['badIban']++;
				continue;
			}
			$name = self::sepaText((string)($d['payee'] ?? $d['correspondent'] ?? ''), 70);
			if ($name === '') {
				continue;
			}
			$key = Text::nameKey((string)($d['correspondent'] ?? ''));
			$seen = $key === '' ? [] : ($known['paid'][$key] ?? []);
			if ($seen === [] && $key !== '') {
				$seen = $known['all'][$key] ?? [];
				$seen[$iban] = ($seen[$iban] ?? 0) - 1; // not itself
				if ($seen[$iban] <= 0) {
					unset($seen[$iban]);
				}
			}
			$prev = null;
			if ($seen !== [] && !isset($seen[$iban])) {
				arsort($seen);
				$prev = (string)array_key_first($seen);
			}
			$due = !empty($d['due']) ? (string)$d['due'] : null;
			$id = (int)$d['id'];
			$flags = [
				'overdue' => $due !== null && $due < $today,
				'soon' => $due !== null && $due >= $today && $due <= Dates::addDays($today, 7),
				'ibanChanged' => $prev !== null,
				'firstTime' => $seen === [],
				'exported' => $exported[$id] ?? null,
				'review' => ($d['status'] ?? '') === 'review',
			];
			$risky = $flags['ibanChanged'] || $flags['exported'] !== null || $flags['review'];
			$items[] = [
				'id' => $id, 'name' => $name, 'correspondent' => (string)($d['correspondent'] ?? ''), 'iban' => $iban, 'amount' => (int)$d['amount'],
				'invoiceNo' => (string)($d['invoiceNo'] ?? ''), 'date' => $d['date'] ?? null, 'due' => $due, 'previousIban' => $prev, 'flags' => $flags,
				'selected' => !$risky && $due !== null && $due <= Dates::addDays($today, 14),
			];
		}
		usort($items, static function ($a, $b) {
			$ka = $a['due'] ?? '9999-12-31';
			$kb = $b['due'] ?? '9999-12-31';
			return [$ka, $a['name'], $a['id']] <=> [$kb, $b['name'], $b['id']];
		});
		$total = 0;
		$sel = 0;
		foreach ($items as $i) {
			$total += $i['amount'];
			$sel += $i['selected'] ? $i['amount'] : 0;
		}
		return ['items' => $items, 'skipped' => $skipped, 'total' => $total, 'selectedTotal' => $sel];
	}

	/** @return array{ok:bool,errors:list<string>,fields:array<string,string>} errors: payer_name, payer_iban, payer_bic */
	public static function checkPayer(array $p): array {
		$errors = [];
		$name = self::sepaText((string)($p['name'] ?? ''), 70);
		$iban = self::cleanIban((string)($p['iban'] ?? ''));
		$bic = strtoupper((string)preg_replace('/\s+/', '', (string)($p['bic'] ?? '')));
		if ($name === '') {
			$errors[] = 'payer_name';
		}
		if (!Identifiers::ibanValid($iban)) {
			$errors[] = 'payer_iban';
		}
		if ($bic !== '' && preg_match('/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/', $bic) !== 1) {
			$errors[] = 'payer_bic';
		}
		return ['ok' => $errors === [], 'errors' => $errors, 'fields' => ['name' => $name, 'iban' => $iban, 'bic' => $bic]];
	}

	/**
	 * The SEPA credit transfer file.
	 * @param array{name:string,iban:string,bic?:string} $payer
	 * @param list<array{id:int,name:string,iban:string,amount:int,bic?:string,invoiceNo?:string,date?:?string}> $items
	 * @param string $label word before the invoice number in the remittance text ("Rechnung")
	 * @return array{xml:string,count:int,totalCents:int,execDate:string,msgId:string}
	 */
	public static function sctXml(array $payer, array $items, string $execDate, string $now, string $label = 'Invoice'): array {
		$chk = self::checkPayer($payer);
		if (!$chk['ok']) {
			throw new \InvalidArgumentException(implode(',', $chk['errors']));
		}
		if ($items === [] || count($items) > self::MAX_ITEMS) {
			throw new \InvalidArgumentException('items');
		}
		$today = substr($now, 0, 10);
		if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $execDate) !== 1 || $execDate < $today) {
			$execDate = $today;
		}
		$pf = $chk['fields'];
		$msgId = self::sepaId('PF-' . preg_replace('/\D+/', '', $now), 35);
		$total = 0;
		$tx = '';
		foreach ($items as $it) {
			$cents = (int)$it['amount'];
			$name = self::sepaText((string)$it['name'], 70);
			$iban = self::cleanIban((string)$it['iban']);
			if ($cents < 1 || $name === '' || !Identifiers::ibanValid($iban)) {
				throw new \InvalidArgumentException('item_' . (int)$it['id']);
			}
			$total += $cents;
			$inv = trim((string)($it['invoiceNo'] ?? ''));
			if ($inv !== '' && Epc::rfValid($inv)) {
				$rmt = '<RmtInf><Strd><CdtrRefInf><Tp><CdOrPrtry><Cd>SCOR</Cd></CdOrPrtry></Tp><Ref>' . strtoupper((string)preg_replace('/\s+/', '', $inv)) . '</Ref></CdtrRefInf></Strd></RmtInf>';
			} else {
				$text = self::sepaText($inv !== '' ? $label . ' ' . $inv : ($label . (!empty($it['date']) ? ' ' . $it['date'] : '')), 140);
				$rmt = $text === '' ? '' : '<RmtInf><Ustrd>' . self::x($text) . '</Ustrd></RmtInf>';
			}
			$bic = strtoupper((string)preg_replace('/\s+/', '', (string)($it['bic'] ?? '')));
			$agent = preg_match('/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/', $bic) === 1 ? '<CdtrAgt><FinInstnId><BIC>' . $bic . '</BIC></FinInstnId></CdtrAgt>' : '';
			$tx .= '<CdtTrfTxInf><PmtId><EndToEndId>' . self::x(self::sepaId('PF-' . (int)$it['id'], 35)) . '</EndToEndId></PmtId>'
				. '<Amt><InstdAmt Ccy="EUR">' . self::amount($cents) . '</InstdAmt></Amt>' . $agent
				. '<Cdtr><Nm>' . self::x($name) . '</Nm></Cdtr><CdtrAcct><Id><IBAN>' . $iban . '</IBAN></Id></CdtrAcct>' . $rmt . '</CdtTrfTxInf>';
		}
		$n = count($items);
		$sum = self::amount($total);
		$dbtrAgent = $pf['bic'] !== '' ? '<BIC>' . $pf['bic'] . '</BIC>' : '<Othr><Id>NOTPROVIDED</Id></Othr>';
		$xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n"
			. '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03 pain.001.001.03.xsd">'
			. '<CstmrCdtTrfInitn><GrpHdr><MsgId>' . $msgId . '</MsgId><CreDtTm>' . substr(str_replace(' ', 'T', $now), 0, 19) . '</CreDtTm><NbOfTxs>' . $n . '</NbOfTxs><CtrlSum>' . $sum . '</CtrlSum>'
			. '<InitgPty><Nm>' . self::x($pf['name']) . '</Nm></InitgPty></GrpHdr>'
			. '<PmtInf><PmtInfId>' . $msgId . '-1</PmtInfId><PmtMtd>TRF</PmtMtd><BtchBookg>true</BtchBookg><NbOfTxs>' . $n . '</NbOfTxs><CtrlSum>' . $sum . '</CtrlSum>'
			. '<PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf><ReqdExctnDt>' . $execDate . '</ReqdExctnDt>'
			. '<Dbtr><Nm>' . self::x($pf['name']) . '</Nm></Dbtr><DbtrAcct><Id><IBAN>' . $pf['iban'] . '</IBAN></Id></DbtrAcct><DbtrAgt><FinInstnId>' . $dbtrAgent . '</FinInstnId></DbtrAgt>'
			. '<ChrgBr>SLEV</ChrgBr>' . $tx . '</PmtInf></CstmrCdtTrfInitn></Document>' . "\n";
		return ['xml' => $xml, 'count' => $n, 'totalCents' => $total, 'execDate' => $execDate, 'msgId' => $msgId];
	}

	private static function x(string $s): string {
		return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
	}
}
