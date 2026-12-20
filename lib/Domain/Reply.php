<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The reply letter: for the letter, notice or invoice that asks for an answer, four tones (accept, dispute,
 * ask for an extension, ask for information) in German, Italian and English. The wording is a starting point
 * the person can edit freely in the wizard; custom paragraphs replace the tone text.
 *
 * Input: {lang, today, tone, subject?, sender:{name,lines}, recipient:{name,lines}, refs:{customer|contract|policy|phone|meter}, body?:list<string>, place?}
 * Output mirrors Cancellation::letter so MiniPdf renders both.
 */
final class Reply {
	public const TONES = ['accept', 'dispute', 'extend', 'info'];

	private const MONTHS = [
		'de' => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
		'it' => ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
		'en' => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
	];

	public static function tone(string $tone): string {
		return in_array($tone, self::TONES, true) ? $tone : 'accept';
	}

	private static function fmtDate(string $iso, string $lang): string {
		$parts = explode('-', $iso);
		if (count($parts) !== 3) {
			return $iso;
		}
		[$y, $m, $d] = [(int)$parts[0], (int)$parts[1], (int)$parts[2]];
		$name = self::MONTHS[$lang][$m - 1] ?? '';
		return match ($lang) {
			'de' => $d . '. ' . $name . ' ' . $y,
			'it' => $d . ' ' . $name . ' ' . $y,
			default => $name . ' ' . $d . ', ' . $y,
		};
	}

	/** @return array{subject:string,salutation:string,paragraphs:list<string>,closing:string,file:string} */
	private static function wording(string $lang, string $tone): array {
		$w = [
			'de' => [
				'accept' => ['subject' => 'Ihre Mitteilung', 'salutation' => 'Sehr geehrte Damen und Herren,', 'paragraphs' => [
					'vielen Dank für Ihr Schreiben. Ich habe Ihre Mitteilung zur Kenntnis genommen und bin mit dem oben genannten Vorgang einverstanden.',
					'Bitte bestätigen Sie mir kurz schriftlich, dass alles wie von Ihnen beschrieben umgesetzt wird. Sollten sich Änderungen ergeben, informieren Sie mich bitte rechtzeitig.',
				], 'closing' => 'Mit freundlichen Grüßen', 'file' => 'Antwort'],
				'dispute' => ['subject' => 'Widerspruch', 'salutation' => 'Sehr geehrte Damen und Herren,', 'paragraphs' => [
					'gegen Ihr Schreiben lege ich hiermit Widerspruch ein. Die darin geltend gemachte Forderung bzw. Darstellung ist aus meiner Sicht nicht zutreffend.',
					'Bitte prüfen Sie den Vorgang erneut und senden Sie mir eine nachvollziehbare Begründung sowie die zugrunde liegenden Unterlagen. Bis zur Klärung bitte ich, von weiteren Schritten abzusehen.',
				], 'closing' => 'Mit freundlichen Grüßen', 'file' => 'Widerspruch'],
				'extend' => ['subject' => 'Bitte um Aufschub', 'salutation' => 'Sehr geehrte Damen und Herren,', 'paragraphs' => [
					'vielen Dank für Ihr Schreiben. Aus beruflichen und familiären Gründen bitte ich um einen Aufschub und eine Fristverlängerung von 30 Tagen.',
					'Ich werde mich unaufgefordert wieder bei Ihnen melden. Bitte bestätigen Sie mir die neue Frist kurz schriftlich.',
				], 'closing' => 'Mit freundlichen Grüßen', 'file' => 'Aufschub'],
				'info' => ['subject' => 'Ihre Anfrage', 'salutation' => 'Sehr geehrte Damen und Herren,', 'paragraphs' => [
					'vielen Dank für Ihr Schreiben. Um den Vorgang abschließend bearbeiten zu können, bitte ich Sie um die fehlenden Informationen bzw. Unterlagen.',
					'Sobald mir diese vorliegen, werde ich mich umgehend bei Ihnen melden.',
				], 'closing' => 'Mit freundlichen Grüßen', 'file' => 'Anfrage'],
			],
			'it' => [
				'accept' => ['subject' => 'La Sua comunicazione', 'salutation' => 'Gentili signore e signori,', 'paragraphs' => [
					'grazie per la Sua lettera. Ho preso atto della Sua comunicazione e sono d’accordo con quanto indicato nella pratica in oggetto.',
					'Le chiedo cortesemente di confermarmi per iscritto che tutto sarà svolto come da Lei descritto. Qualora dovessero esserci variazioni, La prego di informarmi per tempo.',
				], 'closing' => 'Cordiali saluti', 'file' => 'Risposta'],
				'dispute' => ['subject' => 'Contestazione', 'salutation' => 'Gentili signore e signori,', 'paragraphs' => [
					'con la presente contesto quanto indicato nella Sua lettera. A mio avviso, la pretesa ovvero la ricostruzione ivi contenuta non è corretta.',
					'La invito pertanto a riesaminare la pratica e a fornirmi una motivazione compiuta insieme alla documentazione di riferimento. Fino al chiarimento, La prego di soprassedere da ulteriori iniziative.',
				], 'closing' => 'Cordiali saluti', 'file' => 'Contestazione'],
				'extend' => ['subject' => 'Richiesta di proroga', 'salutation' => 'Gentili signore e signori,', 'paragraphs' => [
					'grazie per la Sua lettera. Per motivi di lavoro e familiari Le chiedo una proroga del termine di 30 giorni.',
					'Mi farò vivo spontaneamente non appena possibile. Le chiedo di confermarmi la nuova scadenza per iscritto.',
				], 'closing' => 'Cordiali saluti', 'file' => 'Proroga'],
				'info' => ['subject' => 'La Sua richiesta', 'salutation' => 'Gentili signore e signori,', 'paragraphs' => [
					'grazie per la Sua lettera. Per poter definire la pratica, Le chiedo cortesemente le informazioni ovvero i documenti mancanti.',
					'Non appena li avrò ricevuti, La ricontatterò senza indugio.',
				], 'closing' => 'Cordiali saluti', 'file' => 'Richiesta'],
			],
			'en' => [
				'accept' => ['subject' => 'Your letter', 'salutation' => 'Dear Sir or Madam,', 'paragraphs' => [
					'Thank you for your letter. I have taken note of it and agree with the matter referenced above.',
					'Please confirm briefly in writing that everything will be carried out as you described. Should anything change, please let me know in good time.',
				], 'closing' => 'Yours faithfully', 'file' => 'Reply'],
				'dispute' => ['subject' => 'Objection', 'salutation' => 'Dear Sir or Madam,', 'paragraphs' => [
					'I hereby object to your letter. In my view, the claim or account set out in it is not correct.',
					'Please review the matter again and send me a comprehensible explanation together with the underlying documents. Until this is clarified, please refrain from taking further steps.',
				], 'closing' => 'Yours faithfully', 'file' => 'Objection'],
				'extend' => ['subject' => 'Request for an extension', 'salutation' => 'Dear Sir or Madam,', 'paragraphs' => [
					'Thank you for your letter. For professional and family reasons, I would like to ask for a deadline extension of 30 days.',
					'I will contact you again of my own accord. Please confirm the new deadline briefly in writing.',
				], 'closing' => 'Yours faithfully', 'file' => 'Extension'],
				'info' => ['subject' => 'Your enquiry', 'salutation' => 'Dear Sir or Madam,', 'paragraphs' => [
					'Thank you for your letter. To complete this matter, please send me the missing information or documents.',
					'As soon as I have them, I will get back to you promptly.',
				], 'closing' => 'Yours faithfully', 'file' => 'Enquiry'],
			],
		];
		return $w[$lang][self::tone($tone)];
	}

	/** the letter, in the same shape as Cancellation::letter for MiniPdf */
	public static function letter(array $c): array {
		$lang = in_array($c['lang'] ?? 'en', ['de', 'it', 'en'], true) ? (string)$c['lang'] : 'en';
		$today = (string)$c['today'];
		$tone = self::tone((string)($c['tone'] ?? 'accept'));
		$w = self::wording($lang, $tone);
		$name = trim((string)($c['recipient']['name'] ?? ''));
		$refLabels = [
			'de' => ['customer' => 'Kundennummer', 'contract' => 'Vertragsnummer', 'policy' => 'Versicherungsscheinnummer', 'phone' => 'Rufnummer', 'meter' => 'Zählernummer'],
			'it' => ['customer' => 'Codice cliente', 'contract' => 'Numero contratto', 'policy' => 'Numero polizza', 'phone' => 'Numero di telefono', 'meter' => 'Codice POD/PDR'],
			'en' => ['customer' => 'Customer number', 'contract' => 'Contract number', 'policy' => 'Policy number', 'phone' => 'Phone number', 'meter' => 'Meter number'],
		][$lang];
		$refs = [];
		foreach ($c['refs'] ?? [] as $k => $v) {
			if (trim((string)$v) !== '' && isset($refLabels[$k])) {
				$refs[] = $refLabels[$k] . ': ' . trim((string)$v);
			}
		}
		$subject = trim((string)($c['subject'] ?? ''));
		if ($subject === '') {
			$subject = $w['subject'];
		}
		$body = array_values(array_filter(array_map('trim', (array)($c['body'] ?? [])), fn ($x) => $x !== ''));
		$p = $body !== [] ? $body : $w['paragraphs'];
		$dateLine = ($c['place'] ?? '') !== '' ? trim((string)$c['place']) . ', ' . self::fmtDate($today, $lang) : self::fmtDate($today, $lang);
		$sender = ['name' => trim((string)($c['sender']['name'] ?? '')), 'lines' => array_values(array_filter(array_map('trim', (array)($c['sender']['lines'] ?? [])), fn ($x) => $x !== ''))];
		$recipient = ['name' => $name, 'lines' => array_values(array_filter(array_map('trim', (array)($c['recipient']['lines'] ?? [])), fn ($x) => $x !== ''))];
		$text = implode("\n", array_merge(
			array_filter([$sender['name']]), $sender['lines'], [''], array_filter([$recipient['name']]), $recipient['lines'], ['', $dateLine, '', $subject], $refs,
			['', $w['salutation'], ''], array_merge(...array_map(fn ($x) => [$x, ''], $p)), [$w['closing'], '', '', $sender['name']]));
		$safe = trim((string)preg_replace('/[\x00-\x1F\x7F\/\\\\:*?"<>|]+/', ' ', $name !== '' ? $name : $w['file']));
		return [
			'subject' => $subject, 'date' => $dateLine, 'salutation' => $w['salutation'], 'paragraphs' => $p, 'closing' => $w['closing'], 'refs' => $refs, 'sender' => $sender,
			'recipient' => $recipient, 'lang' => $lang, 'tone' => $tone, 'text' => $text, 'filename' => $today . ' ' . $w['file'] . ' ' . mb_substr($safe, 0, 60) . '.pdf',
		];
	}
}
