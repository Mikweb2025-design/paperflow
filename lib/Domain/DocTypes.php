<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/** The document types, their multilingual keywords (DE/IT/EN) with weights, labels and colours. */
final class DocTypes {
	public const ALL = ['invoice', 'receipt', 'contract', 'insurance', 'tax', 'bank', 'payslip', 'medical', 'warranty', 'letter', 'other'];

	/** types that carry money you paid (spending charts) */
	public const SPENDING = ['invoice', 'receipt', 'insurance', 'medical', 'tax'];

	public const COLORS = ['invoice' => '#3b82f6', 'receipt' => '#14b8a6', 'contract' => '#8b5cf6', 'insurance' => '#0ea5e9', 'tax' => '#ef4444', 'bank' => '#10b981',
		'payslip' => '#f59e0b', 'medical' => '#ec4899', 'warranty' => '#84cc16', 'letter' => '#64748b', 'other' => '#94a3b8'];

	/** keyword => weight. Matched on lowercase text at word starts. */
	public const KEYWORDS = [
		'invoice' => ['rechnung' => 3, 'rechnungsnummer' => 4, 'rechnungsdatum' => 4, 'rechnungsbetrag' => 4, 'rechnung nr' => 4, 'invoice' => 3, 'invoice number' => 4, 'invoice date' => 4,
			'fattura' => 3, 'numero fattura' => 4, 'fattura n' => 4, 'data fattura' => 4, 'imponibile' => 2, 'ust' => 1, 'mwst' => 1, 'iva' => 1, 'vat' => 1, 'netto' => 1, 'brutto' => 1,
			'zahlbar' => 2, 'zahlungsziel' => 2, 'amount due' => 3, 'totale da pagare' => 3, 'subtotal' => 1, 'bill to' => 2, 'leistungszeitraum' => 2, 'bitte überweisen' => 2, 'pagamento entro' => 2, 'payable' => 1],
		'receipt' => ['kassenbon' => 5, 'quittung' => 4, 'kassenbeleg' => 5, 'bon-nr' => 4, 'kartenzahlung' => 3, 'rückgeld' => 4, 'gegeben' => 2, 'tse' => 2, 'bar' => 1,
			'ricevuta' => 4, 'scontrino' => 5, 'documento commerciale' => 5, 'resto' => 2, 'contanti' => 2, 'receipt' => 4, 'change due' => 3, 'cash' => 1, 'thank you for your purchase' => 3, 'vielen dank für ihren einkauf' => 3, 'grazie per l\'acquisto' => 3],
		'contract' => ['vertrag' => 3, 'vertragsnummer' => 4, 'vertragsbeginn' => 4, 'laufzeit' => 2, 'kündigung' => 2, 'kündigungsfrist' => 3, 'vertragspartner' => 3, 'mindestlaufzeit' => 4,
			'contratto' => 3, 'durata' => 1, 'disdetta' => 2, 'recesso' => 2, 'le parti' => 2, 'sottoscritto' => 1, 'contract' => 3, 'agreement' => 3, 'term of' => 1, 'notice period' => 3, 'the parties' => 2, 'terminate' => 1],
		'insurance' => ['versicherung' => 4, 'versicherungsschein' => 5, 'versicherungsnummer' => 4, 'versicherungsnehmer' => 4, 'beitrag' => 1, 'selbstbeteiligung' => 3, 'police' => 2,
			'polizza' => 5, 'assicurazione' => 4, 'assicurato' => 3, 'premio' => 2, 'franchigia' => 3, 'contraente' => 2, 'insurance' => 4, 'policy' => 3, 'premium' => 2, 'deductible' => 3, 'insured' => 3, 'policyholder' => 4],
		'tax' => ['finanzamt' => 5, 'steuerbescheid' => 6, 'bescheid' => 3, 'einkommensteuer' => 4, 'steuernummer' => 3, 'steuer-id' => 2, 'festgesetzt' => 3, 'erstattung' => 2, 'nachzahlung' => 2,
			'agenzia delle entrate' => 6, 'dichiarazione dei redditi' => 5, 'irpef' => 4, 'f24' => 4, 'imposta' => 3, 'codice tributo' => 4, 'tax return' => 5, 'tax assessment' => 5, 'tax office' => 4, 'hmrc' => 4, 'income tax' => 4],
		'bank' => ['kontoauszug' => 6, 'alter saldo' => 4, 'neuer saldo' => 4, 'kontostand' => 3, 'buchungstag' => 3, 'wertstellung' => 3, 'estratto conto' => 6, 'saldo iniziale' => 4, 'saldo finale' => 4,
			'data valuta' => 3, 'movimenti' => 2, 'bank statement' => 6, 'statement period' => 3, 'opening balance' => 4, 'closing balance' => 4, 'account statement' => 5, 'saldo' => 1],
		'payslip' => ['lohnabrechnung' => 6, 'gehaltsabrechnung' => 6, 'entgeltabrechnung' => 6, 'bruttolohn' => 3, 'nettolohn' => 3, 'auszahlungsbetrag' => 3, 'lohnsteuer' => 3, 'sozialversicherung' => 2,
			'busta paga' => 6, 'cedolino' => 6, 'netto in busta' => 4, 'retribuzione' => 3, 'inps' => 2, 'datore di lavoro' => 2, 'payslip' => 6, 'pay slip' => 6, 'gross pay' => 3, 'net pay' => 3, 'employer' => 1, 'arbeitgeber' => 1],
		'medical' => ['arzt' => 2, 'praxis' => 2, 'diagnose' => 3, 'befund' => 4, 'laborbefund' => 4, 'rezept' => 3, 'krankenkasse' => 3, 'arbeitsunfähigkeit' => 4, 'krankenhaus' => 3, 'patient' => 3, 'dr. med' => 3,
			'referto' => 5, 'paziente' => 3, 'ricetta' => 3, 'medico' => 3, 'diagnosi' => 3, 'ospedale' => 3, 'ticket sanitario' => 4, 'prescription' => 3, 'diagnosis' => 3, 'clinic' => 2, 'medical' => 2],
		'warranty' => ['garantie' => 4, 'garantieschein' => 6, 'gewährleistung' => 4, 'garantiezeit' => 4, 'seriennummer' => 2, 'garanzia' => 4, 'certificato di garanzia' => 6, 'numero di serie' => 2,
			'warranty' => 5, 'guarantee' => 3, 'serial number' => 2],
		'letter' => ['sehr geehrte' => 2, 'mit freundlichen grüßen' => 2, 'freundliche grüße' => 2, 'betreff' => 1, 'gentile' => 2, 'distinti saluti' => 2, 'cordiali saluti' => 2, 'oggetto' => 1,
			'dear' => 2, 'sincerely' => 2, 'kind regards' => 2, 'yours faithfully' => 2],
		'other' => [],
	];

	private const LABELS = [
		'en' => ['invoice' => ['Invoice', 'Invoices'], 'receipt' => ['Receipt', 'Receipts'], 'contract' => ['Contract', 'Contracts'], 'insurance' => ['Insurance', 'Insurance'],
			'tax' => ['Tax', 'Taxes'], 'bank' => ['Bank statement', 'Bank'], 'payslip' => ['Payslip', 'Payslips'], 'medical' => ['Medical', 'Medical'], 'warranty' => ['Warranty', 'Warranties'],
			'letter' => ['Letter', 'Letters'], 'other' => ['Document', 'Other']],
		'de' => ['invoice' => ['Rechnung', 'Rechnungen'], 'receipt' => ['Beleg', 'Belege'], 'contract' => ['Vertrag', 'Verträge'], 'insurance' => ['Versicherung', 'Versicherungen'],
			'tax' => ['Steuer', 'Steuern'], 'bank' => ['Kontoauszug', 'Bank'], 'payslip' => ['Gehaltsabrechnung', 'Gehalt'], 'medical' => ['Arzt', 'Gesundheit'], 'warranty' => ['Garantie', 'Garantien'],
			'letter' => ['Brief', 'Briefe'], 'other' => ['Dokument', 'Sonstiges']],
		'it' => ['invoice' => ['Fattura', 'Fatture'], 'receipt' => ['Ricevuta', 'Ricevute'], 'contract' => ['Contratto', 'Contratti'], 'insurance' => ['Assicurazione', 'Assicurazioni'],
			'tax' => ['Tasse', 'Tasse'], 'bank' => ['Estratto conto', 'Banca'], 'payslip' => ['Busta paga', 'Buste paga'], 'medical' => ['Medico', 'Salute'], 'warranty' => ['Garanzia', 'Garanzie'],
			'letter' => ['Lettera', 'Lettere'], 'other' => ['Documento', 'Altro']],
	];

	/** The processing type is separate from the user-facing custom type key. */
	public static function baseType(array $doc): string {
		$base = $doc['baseType'] ?? null;
		return is_string($base) && self::valid($base) ? $base : (string)($doc['type'] ?? 'other');
	}

	public static function valid(string $t): bool {
		return in_array($t, self::ALL, true);
	}

	public static function label(string $type, string $lang = 'en', bool $plural = false): string {
		$l = self::LABELS[$lang] ?? self::LABELS['en'];
		return ($l[$type] ?? $l['other'])[$plural ? 1 : 0];
	}
}
