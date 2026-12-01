<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Structured e-invoices (EN 16931): ZUGFeRD / Factur-X (the XML embedded in a PDF/A-3), XRechnung and Peppol in
 * both syntaxes, UN/CEFACT CII (CrossIndustryInvoice) and OASIS UBL (Invoice / CreditNote).
 * The XML carries exact values, so nothing has to be guessed: seller, VAT id, IBAN, number, dates, totals,
 * tax breakdown and every line. Parsing is namespace-agnostic, without DTDs, entities or network access.
 */
final class EInvoice {
	public const MAX_XML = 5 * 1024 * 1024;
	public const MAX_LINES = 60;

	/** 'cii', 'ubl' or null */
	public static function syntax(string $xml): ?string {
		$head = substr($xml, 0, 4096);
		if (preg_match('/<(?:[\w-]+:)?CrossIndustryInvoice[\s>]/', $head) === 1) {
			return 'cii';
		}
		if (preg_match('/<(?:[\w-]+:)?(Invoice|CreditNote)[\s>]/', $head) === 1 && str_contains($head, 'urn:oasis:names:specification:ubl:schema:xsd:')) {
			return 'ubl';
		}
		return null;
	}

	private static function load(string $xml): ?\DOMXPath {
		if ($xml === '' || strlen($xml) > self::MAX_XML || preg_match('/<!(DOCTYPE|ENTITY)/i', $xml) === 1) {
			return null; // no DTDs: no entity expansion, no external references
		}
		$xml = (string)preg_replace('/^\xEF\xBB\xBF/', '', $xml);
		$dom = new \DOMDocument();
		$prev = libxml_use_internal_errors(true);
		$ok = $dom->loadXML($xml, LIBXML_NONET | LIBXML_NOCDATA | LIBXML_COMPACT);
		libxml_clear_errors();
		libxml_use_internal_errors($prev);
		return $ok ? new \DOMXPath($dom) : null;
	}

	/** "A/B/@c" -> namespace-agnostic XPath */
	private static function path(string $p): string {
		$parts = [];
		foreach (explode('/', $p) as $seg) {
			if ($seg === '' || $seg === '.' || $seg === '..') {
				$parts[] = $seg === '' ? '' : $seg;
				continue;
			}
			if ($seg[0] === '@') {
				$parts[] = $seg;
				continue;
			}
			$pred = '';
			if (preg_match('/^([\w-]+)(\[.+\])$/', $seg, $m) === 1) {
				$seg = $m[1];
				$pred = $m[2];
			}
			$parts[] = "*[local-name()='" . $seg . "']" . $pred;
		}
		return implode('/', $parts);
	}

	private static function nodes(\DOMXPath $x, string $p, ?\DOMNode $ctx = null): \DOMNodeList {
		$r = $x->query(($ctx === null ? '/' : '') . self::path($p), $ctx);
		return $r === false ? new \DOMNodeList() : $r;
	}

	private static function str(\DOMXPath $x, string $p, ?\DOMNode $ctx = null): ?string {
		$n = self::nodes($x, $p, $ctx)->item(0);
		if ($n === null) {
			return null;
		}
		$v = trim((string)preg_replace('/\s+/u', ' ', (string)$n->textContent));
		return $v === '' ? null : mb_substr($v, 0, 500);
	}

	/** "1234.5" -> 123450 cents */
	public static function cents(?string $v): ?int {
		if ($v === null || preg_match('/^\s*(-?)(\d{1,12})(?:\.(\d+))?\s*$/', $v, $m) !== 1) {
			return null;
		}
		$frac = substr(($m[3] ?? '') . '000', 0, 3);
		$c = (int)$m[2] * 100 + intdiv((int)$frac + 5, 10);
		return $m[1] === '-' ? -$c : $c;
	}

	/** CII "20261103" (format 102) or ISO "2026-11-03" */
	public static function date(?string $v): ?string {
		if ($v === null) {
			return null;
		}
		if (preg_match('/^(\d{4})-?(\d{2})-?(\d{2})/', trim($v), $m) === 1) {
			return Dates::make((int)$m[1], (int)$m[2], (int)$m[3]);
		}
		return null;
	}

	private static function iban(?string $v): ?string {
		$v = strtoupper((string)preg_replace('/\s+/', '', (string)$v));
		return $v !== '' && Identifiers::ibanValid($v) ? $v : null;
	}

	/**
	 * Parses a CII or UBL invoice. Amounts in cents.
	 * @return ?array{syntax:string,profile:?string,standard:string,kind:string,number:?string,date:?string,due:?string,currency:string,
	 *   seller:array,buyer:array,iban:?string,bic:?string,paymentRef:?string,terms:?string,buyerRef:?string,orderRef:?string,
	 *   net:?int,tax:?int,total:?int,payable:?int,prepaid:?int,taxes:list<array>,lines:list<array>,lineCount:int,notes:list<string>,period:?array}
	 */
	public static function parse(string $xml): ?array {
		$syntax = self::syntax($xml);
		$x = $syntax === null ? null : self::load($xml);
		if ($x === null) {
			return null;
		}
		$r = $syntax === 'cii' ? self::cii($x) : self::ubl($x);
		if ($r === null) {
			return null;
		}
		$r['syntax'] = $syntax;
		$r['standard'] = self::standard($r['profile'], $syntax);
		$r['lineCount'] = count($r['lines']);
		$r['lines'] = array_slice($r['lines'], 0, self::MAX_LINES);
		if ($r['payable'] === null) {
			$r['payable'] = $r['total'];
		}
		return $r;
	}

	/** human name of the guideline: XRechnung, ZUGFeRD / Factur-X, Peppol, EN 16931 */
	public static function standard(?string $profile, string $syntax): string {
		$p = strtolower((string)$profile);
		return match (true) {
			str_contains($p, 'xrechnung') => 'XRechnung',
			str_contains($p, 'peppol') => 'Peppol',
			str_contains($p, 'factur-x') || str_contains($p, 'zugferd') || str_contains($p, 'basic') || str_contains($p, 'extended') || str_contains($p, 'minimum') => 'ZUGFeRD / Factur-X',
			$syntax === 'cii' => 'ZUGFeRD / Factur-X',
			default => 'EN 16931 (UBL)',
		};
	}

	private static function party(\DOMXPath $x, ?\DOMNode $p, string $syntax): array {
		if ($p === null) {
			return ['name' => null, 'vatId' => null, 'street' => null, 'zip' => null, 'city' => null, 'country' => null, 'email' => null, 'id' => null];
		}
		if ($syntax === 'cii') {
			$vat = null;
			foreach (self::nodes($x, 'SpecifiedTaxRegistration/ID', $p) as $n) {
				$s = trim((string)$n->textContent);
				if ($n instanceof \DOMElement && $n->getAttribute('schemeID') === 'VA') {
					$vat = $s;
					break;
				}
				$vat ??= $s;
			}
			$street = self::str($x, 'PostalTradeAddress/LineOne', $p);
			return [
				'name' => self::str($x, 'Name', $p), 'vatId' => $vat, 'street' => $street, 'zip' => self::str($x, 'PostalTradeAddress/PostcodeCode', $p),
				'city' => self::str($x, 'PostalTradeAddress/CityName', $p), 'country' => self::str($x, 'PostalTradeAddress/CountryID', $p),
				'email' => self::str($x, 'URIUniversalCommunication/URIID', $p) ?? self::str($x, 'DefinedTradeContact/EmailURIUniversalCommunication/URIID', $p),
				'id' => self::str($x, 'ID', $p),
			];
		}
		$street = self::str($x, 'PostalAddress/StreetName', $p);
		$extra = self::str($x, 'PostalAddress/AdditionalStreetName', $p);
		return [
			'name' => self::str($x, 'PartyName/Name', $p) ?? self::str($x, 'PartyLegalEntity/RegistrationName', $p),
			'vatId' => self::str($x, 'PartyTaxScheme/CompanyID', $p), 'street' => $street !== null && $extra !== null ? $street . ', ' . $extra : $street,
			'zip' => self::str($x, 'PostalAddress/PostalZone', $p), 'city' => self::str($x, 'PostalAddress/CityName', $p),
			'country' => self::str($x, 'PostalAddress/Country/IdentificationCode', $p), 'email' => self::str($x, 'Contact/ElectronicMail', $p) ?? self::str($x, 'EndpointID', $p),
			'id' => self::str($x, 'PartyIdentification/ID', $p),
		];
	}

	private static function cii(\DOMXPath $x): ?array {
		$root = '/CrossIndustryInvoice';
		$tx = self::nodes($x, 'CrossIndustryInvoice/SupplyChainTradeTransaction')->item(0);
		if ($tx === null) {
			return null;
		}
		$agr = self::nodes($x, 'ApplicableHeaderTradeAgreement', $tx)->item(0);
		$set = self::nodes($x, 'ApplicableHeaderTradeSettlement', $tx)->item(0);
		$type = self::str($x, 'CrossIndustryInvoice/ExchangedDocument/TypeCode');
		$notes = [];
		foreach (self::nodes($x, 'CrossIndustryInvoice/ExchangedDocument/IncludedNote/Content') as $n) {
			$s = trim((string)$n->textContent);
			if ($s !== '' && count($notes) < 5) {
				$notes[] = mb_substr($s, 0, 300);
			}
		}
		$sum = $set === null ? null : self::nodes($x, 'SpecifiedTradeSettlementHeaderMonetarySummation', $set)->item(0);
		$taxTotal = null;
		if ($sum !== null) {
			foreach (self::nodes($x, 'TaxTotalAmount', $sum) as $n) {
				$taxTotal ??= self::cents(trim((string)$n->textContent)); // the first is in the invoice currency
			}
		}
		$taxes = [];
		if ($set !== null) {
			foreach (self::nodes($x, 'ApplicableTradeTax', $set) as $n) {
				$taxes[] = ['rate' => (float)(self::str($x, 'RateApplicablePercent', $n) ?? 0), 'base' => self::cents(self::str($x, 'BasisAmount', $n)),
					'amount' => self::cents(self::str($x, 'CalculatedAmount', $n)), 'category' => self::str($x, 'CategoryCode', $n)];
			}
		}
		$lines = [];
		foreach (self::nodes($x, 'IncludedSupplyChainTradeLineItem', $tx) as $n) {
			$lines[] = [
				'name' => self::str($x, 'SpecifiedTradeProduct/Name', $n) ?? '', 'qty' => (float)(self::str($x, 'SpecifiedLineTradeDelivery/BilledQuantity', $n) ?? 1),
				'unit' => ($q = self::nodes($x, 'SpecifiedLineTradeDelivery/BilledQuantity', $n)->item(0)) instanceof \DOMElement ? ($q->getAttribute('unitCode') ?: null) : null,
				'price' => self::cents(self::str($x, 'SpecifiedLineTradeAgreement/NetPriceProductTradePrice/ChargeAmount', $n)),
				'total' => self::cents(self::str($x, 'SpecifiedLineTradeSettlement/SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount', $n)),
				'vat' => ($v = self::str($x, 'SpecifiedLineTradeSettlement/ApplicableTradeTax/RateApplicablePercent', $n)) === null ? null : (float)$v,
			];
		}
		$iban = null;
		$bic = null;
		if ($set !== null) {
			foreach (self::nodes($x, 'SpecifiedTradeSettlementPaymentMeans', $set) as $pm) {
				$iban ??= self::iban(self::str($x, 'PayeePartyCreditorFinancialAccount/IBANID', $pm));
				$bic ??= self::str($x, 'PayeeSpecifiedCreditorFinancialInstitution/BICID', $pm);
			}
		}
		$period = null;
		if ($set !== null && ($bp = self::nodes($x, 'BillingSpecifiedPeriod', $set)->item(0)) !== null) {
			$period = ['from' => self::date(self::str($x, 'StartDateTime/DateTimeString', $bp)), 'to' => self::date(self::str($x, 'EndDateTime/DateTimeString', $bp))];
		}
		return [
			'profile' => self::str($x, 'CrossIndustryInvoice/ExchangedDocumentContext/GuidelineSpecifiedDocumentContextParameter/ID'),
			'kind' => in_array($type, ['381', '261', '262', '396', '532'], true) ? 'credit' : 'invoice',
			'number' => self::str($x, 'CrossIndustryInvoice/ExchangedDocument/ID'),
			'date' => self::date(self::str($x, 'CrossIndustryInvoice/ExchangedDocument/IssueDateTime/DateTimeString')),
			'due' => $set === null ? null : self::date(self::str($x, 'SpecifiedTradePaymentTerms/DueDateDateTime/DateTimeString', $set)),
			'currency' => strtoupper((string)($set === null ? 'EUR' : (self::str($x, 'InvoiceCurrencyCode', $set) ?? 'EUR'))),
			'seller' => self::party($x, $agr === null ? null : self::nodes($x, 'SellerTradeParty', $agr)->item(0), 'cii'),
			'buyer' => self::party($x, $agr === null ? null : self::nodes($x, 'BuyerTradeParty', $agr)->item(0), 'cii'),
			'iban' => $iban, 'bic' => $bic,
			'paymentRef' => $set === null ? null : self::str($x, 'PaymentReference', $set),
			'terms' => $set === null ? null : self::str($x, 'SpecifiedTradePaymentTerms/Description', $set),
			'buyerRef' => $agr === null ? null : self::str($x, 'BuyerReference', $agr),
			'orderRef' => $agr === null ? null : self::str($x, 'BuyerOrderReferencedDocument/IssuerAssignedID', $agr),
			'net' => $sum === null ? null : self::cents(self::str($x, 'TaxBasisTotalAmount', $sum)),
			'tax' => $taxTotal,
			'total' => $sum === null ? null : self::cents(self::str($x, 'GrandTotalAmount', $sum)),
			'payable' => $sum === null ? null : self::cents(self::str($x, 'DuePayableAmount', $sum)),
			'prepaid' => $sum === null ? null : self::cents(self::str($x, 'TotalPrepaidAmount', $sum)),
			'taxes' => $taxes, 'lines' => $lines, 'notes' => $notes, 'period' => $period,
		];
	}

	private static function ubl(\DOMXPath $x): ?array {
		$doc = $x->document->documentElement;
		if ($doc === null) {
			return null;
		}
		$credit = $doc->localName === 'CreditNote';
		$notes = [];
		foreach (self::nodes($x, 'Note', $doc) as $n) {
			$s = trim((string)$n->textContent);
			if ($s !== '' && count($notes) < 5) {
				$notes[] = mb_substr($s, 0, 300);
			}
		}
		$taxes = [];
		foreach (self::nodes($x, 'TaxTotal/TaxSubtotal', $doc) as $n) {
			$taxes[] = ['rate' => (float)(self::str($x, 'TaxCategory/Percent', $n) ?? 0), 'base' => self::cents(self::str($x, 'TaxableAmount', $n)),
				'amount' => self::cents(self::str($x, 'TaxAmount', $n)), 'category' => self::str($x, 'TaxCategory/ID', $n)];
		}
		$lines = [];
		foreach (self::nodes($x, $credit ? 'CreditNoteLine' : 'InvoiceLine', $doc) as $n) {
			$q = self::nodes($x, $credit ? 'CreditedQuantity' : 'InvoicedQuantity', $n)->item(0);
			$lines[] = [
				'name' => self::str($x, 'Item/Name', $n) ?? self::str($x, 'Item/Description', $n) ?? '', 'qty' => $q === null ? 1.0 : (float)trim((string)$q->textContent),
				'unit' => $q instanceof \DOMElement ? ($q->getAttribute('unitCode') ?: null) : null,
				'price' => self::cents(self::str($x, 'Price/PriceAmount', $n)), 'total' => self::cents(self::str($x, 'LineExtensionAmount', $n)),
				'vat' => ($v = self::str($x, 'Item/ClassifiedTaxCategory/Percent', $n)) === null ? null : (float)$v,
			];
		}
		$iban = null;
		$bic = null;
		$ref = null;
		foreach (self::nodes($x, 'PaymentMeans', $doc) as $pm) {
			$iban ??= self::iban(self::str($x, 'PayeeFinancialAccount/ID', $pm));
			$bic ??= self::str($x, 'PayeeFinancialAccount/FinancialInstitutionBranch/ID', $pm);
			$ref ??= self::str($x, 'PaymentID', $pm);
		}
		$due = self::date(self::str($x, 'DueDate', $doc)) ?? self::date(self::str($x, 'PaymentMeans/PaymentDueDate', $doc));
		$period = null;
		if (($ip = self::nodes($x, 'InvoicePeriod', $doc)->item(0)) !== null) {
			$period = ['from' => self::date(self::str($x, 'StartDate', $ip)), 'to' => self::date(self::str($x, 'EndDate', $ip))];
		}
		return [
			'profile' => self::str($x, 'CustomizationID', $doc), 'kind' => $credit ? 'credit' : 'invoice',
			'number' => self::str($x, 'ID', $doc), 'date' => self::date(self::str($x, 'IssueDate', $doc)), 'due' => $due,
			'currency' => strtoupper(self::str($x, 'DocumentCurrencyCode', $doc) ?? 'EUR'),
			'seller' => self::party($x, self::nodes($x, 'AccountingSupplierParty/Party', $doc)->item(0), 'ubl'),
			'buyer' => self::party($x, self::nodes($x, 'AccountingCustomerParty/Party', $doc)->item(0), 'ubl'),
			'iban' => $iban, 'bic' => $bic, 'paymentRef' => $ref, 'terms' => self::str($x, 'PaymentTerms/Note', $doc),
			'buyerRef' => self::str($x, 'BuyerReference', $doc), 'orderRef' => self::str($x, 'OrderReference/ID', $doc),
			'net' => self::cents(self::str($x, 'LegalMonetaryTotal/TaxExclusiveAmount', $doc)),
			'tax' => self::cents(self::str($x, 'TaxTotal/TaxAmount', $doc)),
			'total' => self::cents(self::str($x, 'LegalMonetaryTotal/TaxInclusiveAmount', $doc)),
			'payable' => self::cents(self::str($x, 'LegalMonetaryTotal/PayableAmount', $doc)),
			'prepaid' => self::cents(self::str($x, 'LegalMonetaryTotal/PrepaidAmount', $doc)),
			'taxes' => $taxes, 'lines' => $lines, 'notes' => $notes, 'period' => $period,
		];
	}

	/**
	 * The invoice XML embedded in a PDF (ZUGFeRD / Factur-X / XRechnung as attachment).
	 * @return ?array{name:?string,xml:string}
	 */
	public static function fromPdf(string $pdf): ?array {
		if (!PdfText::isPdf($pdf) || strlen($pdf) > PdfText::MAX_BYTES || !str_contains($pdf, 'EmbeddedFile')) {
			return null;
		}
		$names = [];
		if (preg_match_all('/\/(?:UF|F)\s*\(([^)]{1,120}\.xml)\)/i', $pdf, $m) > 0) {
			$names = array_values(array_unique($m[1]));
		}
		$off = 0;
		$best = null;
		while (($p = strpos($pdf, 'stream', $off)) !== false) {
			if ($p >= 3 && substr($pdf, $p - 3, 3) === 'end') {
				$off = $p + 6;
				continue;
			}
			$back = max(0, $p - 4096);
			$window = substr($pdf, $back, $p - $back);
			$o = strrpos($window, ' obj');
			$dict = $o === false ? $window : substr($window, $o);
			$start = $p + 6;
			if (($pdf[$start] ?? '') === "\r") {
				$start++;
			}
			if (($pdf[$start] ?? '') === "\n") {
				$start++;
			}
			$end = strpos($pdf, 'endstream', $start);
			if ($end === false) {
				break;
			}
			$off = $end + 9;
			if (!str_contains($dict, '/EmbeddedFile')) {
				continue;
			}
			$raw = rtrim(substr($pdf, $start, $end - $start), "\r\n");
			if (str_contains($dict, '/FlateDecode')) {
				$dec = @gzuncompress($raw);
				if ($dec === false) {
					$dec = @gzinflate(substr($raw, 2));
				}
				if ($dec === false) {
					continue;
				}
				$raw = $dec;
			} elseif (str_contains($dict, '/Filter')) {
				continue;
			}
			if (self::syntax($raw) !== null) {
				$name = null;
				foreach ($names as $n) {
					if (preg_match('/(factur-x|zugferd|xrechnung)/i', $n) === 1) {
						$name = $n;
						break;
					}
				}
				$best = ['name' => $name ?? ($names[0] ?? null), 'xml' => $raw];
				break;
			}
		}
		return $best;
	}

	private static function money(?int $c, string $cur, string $lang): string {
		return $c === null ? '' : Amounts::format($c, $lang) . ' ' . $cur;
	}

	/**
	 * Readable text of the invoice: what full-text search, "ask your documents" and the analyzer see for a file that
	 * is only XML. Labels in the document language of the user.
	 */
	public static function text(array $inv, string $lang = 'en'): string {
		$L = [
			'de' => ['invoice' => 'Rechnung', 'credit' => 'Gutschrift', 'no' => 'Rechnungsnummer', 'date' => 'Rechnungsdatum', 'due' => 'Fällig am', 'to' => 'Rechnungsempfänger',
				'net' => 'Nettobetrag', 'vat' => 'Umsatzsteuer', 'total' => 'Gesamtbetrag', 'pay' => 'Zahlbetrag', 'iban' => 'IBAN', 'vatid' => 'USt-IdNr.', 'ref' => 'Verwendungszweck', 'period' => 'Leistungszeitraum'],
			'it' => ['invoice' => 'Fattura', 'credit' => 'Nota di credito', 'no' => 'Numero fattura', 'date' => 'Data fattura', 'due' => 'Scadenza', 'to' => 'Destinatario',
				'net' => 'Imponibile', 'vat' => 'IVA', 'total' => 'Totale', 'pay' => 'Da pagare', 'iban' => 'IBAN', 'vatid' => 'Partita IVA', 'ref' => 'Causale', 'period' => 'Periodo'],
			'en' => ['invoice' => 'Invoice', 'credit' => 'Credit note', 'no' => 'Invoice number', 'date' => 'Invoice date', 'due' => 'Due date', 'to' => 'Bill to',
				'net' => 'Net amount', 'vat' => 'VAT', 'total' => 'Total', 'pay' => 'Amount due', 'iban' => 'IBAN', 'vatid' => 'VAT ID', 'ref' => 'Payment reference', 'period' => 'Billing period'],
		][$lang] ?? null;
		$L ??= self::textLabels();
		$d = fn (?string $iso) => $iso === null ? '' : ($lang === 'en' ? $iso : implode('.', array_reverse(explode('-', $iso))));
		$cur = (string)$inv['currency'];
		$s = $inv['seller'];
		$out = [];
		$out[] = (string)($s['name'] ?? '');
		$addr = trim(implode(' ', array_filter([$s['street'] ?? null, trim(($s['zip'] ?? '') . ' ' . ($s['city'] ?? ''))])));
		if ($addr !== '') {
			$out[] = $addr;
		}
		if (!empty($s['vatId'])) {
			$out[] = $L['vatid'] . ': ' . $s['vatId'];
		}
		$out[] = '';
		$out[] = $L[$inv['kind'] === 'credit' ? 'credit' : 'invoice'] . ' (' . $inv['standard'] . ')';
		$out[] = $L['no'] . ': ' . ($inv['number'] ?? '');
		$out[] = $L['date'] . ': ' . $d($inv['date']);
		if (!empty($inv['buyer']['name'])) {
			$out[] = $L['to'] . ': ' . $inv['buyer']['name'];
		}
		if (!empty($inv['period']['from']) && !empty($inv['period']['to'])) {
			$out[] = $L['period'] . ': ' . $d($inv['period']['from']) . ' - ' . $d($inv['period']['to']);
		}
		$out[] = '';
		foreach ($inv['lines'] as $l) {
			$q = rtrim(rtrim(number_format((float)$l['qty'], 3, '.', ''), '0'), '.');
			$out[] = $q . ' x ' . $l['name'] . '   ' . self::money($l['total'], $cur, $lang);
		}
		$out[] = '';
		if ($inv['net'] !== null) {
			$out[] = $L['net'] . ': ' . self::money($inv['net'], $cur, $lang);
		}
		foreach ($inv['taxes'] as $t) {
			$out[] = $L['vat'] . ' ' . rtrim(rtrim(number_format($t['rate'], 2, '.', ''), '0'), '.') . ' %: ' . self::money($t['amount'], $cur, $lang);
		}
		if ($inv['total'] !== null) {
			$out[] = $L['total'] . ': ' . self::money($inv['total'], $cur, $lang);
		}
		if ($inv['payable'] !== null && $inv['payable'] !== $inv['total']) {
			$out[] = $L['pay'] . ': ' . self::money($inv['payable'], $cur, $lang);
		}
		if ($inv['due'] !== null) {
			$out[] = $L['due'] . ' ' . $d($inv['due']);
		}
		if (!empty($inv['terms'])) {
			$out[] = (string)$inv['terms'];
		}
		if ($inv['iban'] !== null) {
			$out[] = $L['iban'] . ': ' . Identifiers::ibanFormat($inv['iban']);
		}
		if (!empty($inv['paymentRef'])) {
			$out[] = $L['ref'] . ': ' . $inv['paymentRef'];
		}
		foreach ($inv['notes'] as $n) {
			$out[] = $n;
		}
		return trim(implode("\n", $out));
	}

	private static function textLabels(): array {
		return ['invoice' => 'Invoice', 'credit' => 'Credit note', 'no' => 'Invoice number', 'date' => 'Invoice date', 'due' => 'Due date', 'to' => 'Bill to',
			'net' => 'Net amount', 'vat' => 'VAT', 'total' => 'Total', 'pay' => 'Amount due', 'iban' => 'IBAN', 'vatid' => 'VAT ID', 'ref' => 'Payment reference', 'period' => 'Billing period'];
	}

	/**
	 * The analyzer result with the exact values of the e-invoice laid over it (confidence 1).
	 * Credit notes are never something to pay.
	 */
	public static function overlay(array $a, array $inv, string $today): array {
		$a['type'] = 'invoice';
		$a['typeConfidence'] = 1.0;
		$a['typeSource'] = 'e-invoice';
		if (!empty($inv['seller']['name'])) {
			$a['correspondent'] = Correspondents::tidy((string)$inv['seller']['name']);
			$a['correspondentConfidence'] = 1.0;
			$a['correspondentSource'] = 'e-invoice';
		}
		if ($inv['date'] !== null) {
			$a['date'] = $inv['date'];
			$a['dateConfidence'] = 1.0;
		}
		$amt = $inv['payable'] ?? $inv['total'];
		if ($amt !== null) {
			$a['amount'] = abs($amt);
			$a['currency'] = $inv['currency'];
			$a['amountConfidence'] = 1.0;
		}
		if ($inv['number'] !== null) {
			$a['invoiceNo'] = $inv['number'];
		}
		if ($inv['iban'] !== null) {
			$a['iban'] = $inv['iban'];
		}
		if (!empty($inv['seller']['vatId'])) {
			$a['vat'] = $inv['seller']['vatId'];
		}
		if ($inv['kind'] === 'credit') {
			$a['due'] = null;
			$a['dueKind'] = null;
		} elseif ($inv['due'] !== null) {
			$a['due'] = $inv['due'];
			$a['dueKind'] = 'payment';
			$a['deadlines'] = array_values(array_merge([['kind' => 'payment', 'date' => $inv['due'], 'source' => 'e-invoice']],
				array_filter($a['deadlines'] ?? [], fn ($d) => ($d['kind'] ?? '') !== 'payment')));
		}
		$a['confidence'] = 1.0;
		$tags = $a['tags'] ?? [];
		$tags[] = 'e-invoice';
		$a['tags'] = array_values(array_unique($tags));
		return $a;
	}

	/** the compact summary stored with the document (document sheet: table of lines, totals, standard) */
	public static function summary(array $inv, ?string $file = null): array {
		return [
			'standard' => $inv['standard'], 'syntax' => $inv['syntax'], 'kind' => $inv['kind'], 'file' => $file, 'number' => $inv['number'], 'date' => $inv['date'], 'due' => $inv['due'],
			'currency' => $inv['currency'], 'seller' => $inv['seller'], 'buyer' => ['name' => $inv['buyer']['name'] ?? null], 'iban' => $inv['iban'], 'bic' => $inv['bic'],
			'paymentRef' => $inv['paymentRef'], 'buyerRef' => $inv['buyerRef'], 'orderRef' => $inv['orderRef'], 'terms' => $inv['terms'], 'period' => $inv['period'],
			'net' => $inv['net'], 'tax' => $inv['tax'], 'total' => $inv['total'], 'payable' => $inv['payable'], 'taxes' => $inv['taxes'],
			'lines' => array_map(fn ($l) => ['name' => mb_substr((string)$l['name'], 0, 120)] + $l, array_slice($inv['lines'], 0, 30)), 'lineCount' => $inv['lineCount'],
		];
	}
}
