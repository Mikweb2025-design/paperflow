<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The expense report as a PDF, written without any library: A4, Helvetica (WinAnsi, so umlauts, accents and the euro sign work),
 * a cover sheet (totals, per category with share bars, VAT summary, currencies, signature lines), the itemised table (repeating header)
 * and then the receipts themselves, one or more pages each (JPEG images), with the receipt number stamped on every page.
 * Input is ExpenseReport::compute() plus meta data; output is the bytes of the file.
 */
final class ReportPdf {
	private const L = 40.0;
	private const R = 555.0;
	private const STR = [
		'en' => ['report' => 'Expense report', 'person' => 'Employee', 'period' => 'Period', 'billTo' => 'Bill to', 'created' => 'Created', 'currency' => 'Currency', 'status' => 'Status', 'total' => 'Total', 'reimb' => 'To reimburse',
			'company' => 'Paid with company card', 'byCat' => 'By category', 'cat' => 'Category', 'n' => 'No.', 'net' => 'Net', 'vat' => 'VAT', 'gross' => 'Gross', 'share' => 'Share', 'vatSum' => 'VAT summary', 'rate' => 'VAT rate',
			'mixed' => 'mixed', 'none' => 'no VAT', 'rates' => 'Exchange rates (typed in by the user)', 'rateLine' => '1 {c} = {r} {b}', 'items' => 'Items', 'date' => 'Date', 'vendor' => 'Vendor', 'pay' => 'Paid', 'own' => 'own', 'card' => 'card',
			'sumRow' => 'Total', 'receipt' => 'Receipt', 'page' => 'Page', 'of' => 'of', 'sign' => 'Signature employee', 'approved' => 'Approved by / date', 'notEmbedded' => 'Receipts not embedded in this PDF (the files are in the ZIP)',
			'guidance' => 'Mileage and per diem are lines without a receipt; rates are guidance only, please check the current rules.', 'draft' => 'Draft', 'submitted' => 'Submitted', 'reimbursed' => 'Reimbursed', 'km' => 'km',
			'count' => 'Items', 'noItems' => 'No items', 'refund' => 'refund', 'footer' => 'Created with Paperflow'],
		'de' => ['report' => 'Spesenabrechnung', 'person' => 'Mitarbeiter/in', 'period' => 'Zeitraum', 'billTo' => 'Weiterberechnen an', 'created' => 'Erstellt', 'currency' => 'Währung', 'status' => 'Status', 'total' => 'Gesamt', 'reimb' => 'Zu erstatten',
			'company' => 'Mit Firmenkarte bezahlt', 'byCat' => 'Nach Kategorie', 'cat' => 'Kategorie', 'n' => 'Anz.', 'net' => 'Netto', 'vat' => 'MwSt', 'gross' => 'Brutto', 'share' => 'Anteil', 'vatSum' => 'MwSt-Übersicht', 'rate' => 'MwSt-Satz',
			'mixed' => 'gemischt', 'none' => 'ohne MwSt', 'rates' => 'Wechselkurse (vom Nutzer eingetragen)', 'rateLine' => '1 {c} = {r} {b}', 'items' => 'Positionen', 'date' => 'Datum', 'vendor' => 'Lieferant', 'pay' => 'Zahlung', 'own' => 'privat', 'card' => 'Firma',
			'sumRow' => 'Summe', 'receipt' => 'Beleg', 'page' => 'Seite', 'of' => 'von', 'sign' => 'Unterschrift Mitarbeiter/in', 'approved' => 'Genehmigt von / Datum', 'notEmbedded' => 'Belege, die nicht in dieser PDF eingebettet sind (die Dateien liegen im ZIP)',
			'guidance' => 'Kilometer und Verpflegungspauschalen sind Positionen ohne Beleg; die Sätze sind nur Richtwerte, bitte aktuelle Regeln prüfen.', 'draft' => 'Entwurf', 'submitted' => 'Eingereicht', 'reimbursed' => 'Erstattet', 'km' => 'km',
			'count' => 'Positionen', 'noItems' => 'Keine Positionen', 'refund' => 'Erstattung', 'footer' => 'Erstellt mit Paperflow'],
		'it' => ['report' => 'Nota spese', 'person' => 'Dipendente', 'period' => 'Periodo', 'billTo' => 'Addebita a', 'created' => 'Creata il', 'currency' => 'Valuta', 'status' => 'Stato', 'total' => 'Totale', 'reimb' => 'Da rimborsare',
			'company' => 'Pagato con carta aziendale', 'byCat' => 'Per categoria', 'cat' => 'Categoria', 'n' => 'N.', 'net' => 'Netto', 'vat' => 'IVA', 'gross' => 'Lordo', 'share' => 'Quota', 'vatSum' => 'Riepilogo IVA', 'rate' => 'Aliquota IVA',
			'mixed' => 'misto', 'none' => 'senza IVA', 'rates' => 'Tassi di cambio (inseriti dall\'utente)', 'rateLine' => '1 {c} = {r} {b}', 'items' => 'Voci', 'date' => 'Data', 'vendor' => 'Fornitore', 'pay' => 'Pagato', 'own' => 'priv.', 'card' => 'azienda',
			'sumRow' => 'Totale', 'receipt' => 'Giustificativo', 'page' => 'Pagina', 'of' => 'di', 'sign' => 'Firma del dipendente', 'approved' => 'Approvato da / data', 'notEmbedded' => 'Giustificativi non incorporati in questo PDF (i file sono nello ZIP)',
			'guidance' => 'Chilometri e diarie sono voci senza giustificativo; le tariffe sono solo indicative, controlla le regole in vigore.', 'draft' => 'Bozza', 'submitted' => 'Inviata', 'reimbursed' => 'Rimborsata', 'km' => 'km',
			'count' => 'Voci', 'noItems' => 'Nessuna voce', 'refund' => 'rimborso', 'footer' => 'Creato con Paperflow'],
	];

	/** @var list<string> */
	private array $pages = [];
	/** @var list<list<int>> image indexes used by each page */
	private array $pageImgs = [];
	private string $cur = '';
	private array $curImgs = [];
	private float $y = 0.0;
	/** @var list<array{data:string,w:int,h:int,comps:int}> */
	private array $imgs = [];
	private string $lang = 'en';
	private array $s = [];

	/** width and height of a JPEG when it is one PDF can embed (8 bit gray, RGB or CMYK) */
	public static function jpegInfo(string $data): ?array {
		if (strlen($data) < 20 || substr($data, 0, 2) !== "\xFF\xD8") {
			return null;
		}
		$i = @getimagesizefromstring($data);
		if (!is_array($i) || ($i['mime'] ?? '') !== 'image/jpeg' || (int)($i['bits'] ?? 8) !== 8 || $i[0] < 1 || $i[1] < 1) {
			return null;
		}
		$ch = (int)($i['channels'] ?? 3);
		return in_array($ch, [1, 3, 4], true) ? ['data' => $data, 'w' => (int)$i[0], 'h' => (int)$i[1], 'comps' => $ch] : null;
	}

	private static function esc(string $s): string {
		$s = (string)@iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $s);
		return str_replace(['\\', '(', ')', "\r", "\n", "\t"], ['\\\\', '\\(', '\\)', '', '', ' '], $s);
	}

	private static function w(string $s, float $size, bool $bold = false): float {
		return MiniPdf::width($s, $size) * ($bold ? 1.07 : 1.0);
	}

	/** cuts a text to a width with an ellipsis */
	private static function fit(string $s, float $size, float $max, bool $bold = false): string {
		$s = trim((string)preg_replace('/\s+/u', ' ', $s));
		if (self::w($s, $size, $bold) <= $max) {
			return $s;
		}
		$chars = mb_str_split($s);
		while ($chars !== [] && self::w(implode('', $chars) . '…', $size, $bold) > $max) {
			array_pop($chars);
		}
		return rtrim(implode('', $chars)) . '…';
	}

	private function text(float $x, float $y, string $s, float $size = 9, bool $bold = false, string $rgb = '0.12 0.12 0.16'): void {
		if ($s === '') {
			return;
		}
		$this->cur .= 'BT /' . ($bold ? 'F2' : 'F1') . ' ' . $size . ' Tf ' . $rgb . ' rg ' . round($x, 2) . ' ' . round($y, 2) . ' Td (' . self::esc($s) . ") Tj ET\n";
	}

	private function rtext(float $right, float $y, string $s, float $size = 9, bool $bold = false, string $rgb = '0.12 0.12 0.16'): void {
		$this->text($right - self::w($s, $size, $bold), $y, $s, $size, $bold, $rgb);
	}

	private function rect(float $x, float $y, float $w, float $h, string $rgb): void {
		$this->cur .= $rgb . ' rg ' . round($x, 2) . ' ' . round($y, 2) . ' ' . round($w, 2) . ' ' . round($h, 2) . " re f\n";
	}

	private function hline(float $x1, float $x2, float $y, string $rgb = '0.85 0.85 0.9', float $w = 0.5): void {
		$this->cur .= $rgb . ' RG ' . $w . ' w ' . round($x1, 2) . ' ' . round($y, 2) . ' m ' . round($x2, 2) . ' ' . round($y, 2) . " l S\n";
	}

	private function page(): void {
		if ($this->cur !== '') {
			$this->pages[] = $this->cur;
			$this->pageImgs[] = $this->curImgs;
		}
		$this->cur = "0.43 0.36 0.96 rg 0 836 595 6 re f\n";
		$this->curImgs = [];
		$this->y = 800.0;
	}

	private function need(float $h): bool {
		if ($this->y - $h < 62) {
			$this->page();
			return true;
		}
		return false;
	}

	private function date(string $d): string {
		return $this->lang === 'en' || strlen($d) !== 10 ? $d : substr($d, 8, 2) . '.' . substr($d, 5, 2) . '.' . substr($d, 0, 4);
	}

	private function money(int $c): string {
		return Amounts::format($c, $this->lang);
	}

	/**
	 * @param array $computed ExpenseReport::compute()
	 * @param array{title?:string,number?:string,person?:string,from?:string,to?:string,status?:string,lang?:string,billableTo?:string,created?:string,rates?:array,files?:array<string,string>} $meta
	 * @param array<string,list<array{data:string,w:int,h:int,comps:int}>> $images images per line id (pages of the receipt)
	 */
	public static function render(array $computed, array $meta = [], array $images = []): string {
		$p = new self();
		return $p->build($computed, $meta, $images);
	}

	private function build(array $c, array $meta, array $images): string {
		$this->lang = isset(self::STR[$meta['lang'] ?? '']) ? (string)$meta['lang'] : 'en';
		$this->s = self::STR[$this->lang];
		$S = $this->s;
		$cur = $c['currency'];
		$t = $c['totals'];
		$title = (string)($meta['title'] ?? $S['report']);
		$number = (string)($meta['number'] ?? '');
		$this->page();
		// ---- cover
		$y = 796.0;
		foreach (array_slice(MiniPdf::wrap($title, 19, 515), 0, 3) as $ln) {
			$this->text(self::L, $y, $ln, 19, true);
			$y -= 24;
		}
		$status = (string)($meta['status'] ?? 'draft');
		$this->text(self::L, $y, trim($number . ($number !== '' ? '   ' : '') . ($S[$status] ?? '')), 10, false, '0.35 0.35 0.42');
		$y -= 26;
		$from = (string)($meta['from'] ?? '');
		$to = (string)($meta['to'] ?? '');
		$info = [[$S['person'], (string)($meta['person'] ?? '')], [$S['period'], $from !== '' ? $this->date($from) . ' - ' . $this->date($to) : ''], [$S['billTo'], (string)($meta['billableTo'] ?? '')],
			[$S['created'], $this->date((string)($meta['created'] ?? date('Y-m-d')))], [$S['currency'], $cur]];
		$col = 0;
		$rowY = $y;
		foreach ($info as [$k, $v]) {
			if ($v === '') {
				continue;
			}
			$x = self::L + ($col % 2) * 265;
			$this->text($x, $rowY, $k, 7.5, false, '0.5 0.5 0.56');
			$this->text($x, $rowY - 11, self::fit($v, 10, 250), 10, true);
			if ($col % 2 === 1) {
				$rowY -= 30;
			}
			$col++;
		}
		$y = ($col % 2 === 1 ? $rowY - 30 : $rowY) - 4;
		// total card
		$this->rect(self::L, $y - 62, 515, 70, '0.955 0.95 0.995');
		$this->rect(self::L, $y - 62, 4, 70, '0.43 0.36 0.96');
		$this->text(self::L + 16, $y - 8, $S['total'], 8.5, false, '0.4 0.4 0.46');
		$this->text(self::L + 16, $y - 36, $this->money($t['gross']) . ' ' . $cur, 22, true);
		$this->text(self::L + 16, $y - 54, $S['net'] . ' ' . $this->money($t['net']) . '   ' . $S['vat'] . ' ' . $this->money($t['vat']), 8.5, false, '0.4 0.4 0.46');
		$this->text(310, $y - 8, $S['reimb'], 8.5, false, '0.4 0.4 0.46');
		$this->text(310, $y - 32, $this->money($t['reimbursable']) . ' ' . $cur, 15, true, '0.18 0.5 0.35');
		if ($t['company'] !== 0) {
			$this->text(310, $y - 52, $S['company'] . ': ' . $this->money($t['company']) . ' ' . $cur, 8.5, false, '0.4 0.4 0.46');
		}
		$this->y = $y - 86;
		// by category
		$this->text(self::L, $this->y, $S['byCat'], 11, true);
		$this->y -= 16;
		$hdr = function (array $cols) {
			$this->rect(self::L, $this->y - 4, 515, 15, '0.93 0.93 0.96');
			foreach ($cols as [$x, $label, $right]) {
				$right ? $this->rtext($x, $this->y, $label, 7.5, true, '0.3 0.3 0.36') : $this->text($x, $this->y, $label, 7.5, true, '0.3 0.3 0.36');
			}
			$this->y -= 17;
		};
		if ($c['byCategory'] === []) {
			$this->text(self::L, $this->y, $S['noItems'], 9.5, false, '0.5 0.5 0.56');
			$this->y -= 20;
		} else {
			$hdr([[self::L + 6, $S['cat'], false], [270, $S['n'], true], [340, $S['net'], true], [395, $S['vat'], true], [455, $S['gross'], true], [550, $S['share'], true]]);
			foreach ($c['byCategory'] as $row) {
				$this->need(22);
				$this->text(self::L + 6, $this->y, ExpenseReport::categoryLabel($row['key'], $this->lang), 9.5);
				$this->rtext(270, $this->y, (string)$row['count'], 9.5);
				$this->rtext(340, $this->y, $this->money($row['net']), 9.5);
				$this->rtext(395, $this->y, $this->money($row['vat']), 9.5);
				$this->rtext(455, $this->y, $this->money($row['gross']), 9.5, true);
				$this->rect(465, $this->y - 1, 52, 7, '0.9 0.9 0.94');
				$this->rect(465, $this->y - 1, max(1.0, 52 * (float)$row['share']), 7, '0.43 0.36 0.96');
				$this->rtext(550, $this->y, number_format((float)$row['share'] * 100, 0) . '%', 8, false, '0.4 0.4 0.46');
				$this->hline(self::L, self::R, $this->y - 6);
				$this->y -= 17;
			}
		}
		$this->y -= 10;
		// VAT summary
		if ($c['byVat'] !== []) {
			$this->need(80);
			$this->text(self::L, $this->y, $S['vatSum'], 11, true);
			$this->y -= 16;
			$hdr([[self::L + 6, $S['rate'], false], [270, $S['n'], true], [340, $S['net'], true], [395, $S['vat'], true], [455, $S['gross'], true]]);
			foreach ($c['byVat'] as $v) {
				$this->need(20);
				$label = $v['key'] === 'none' ? $S['none'] : ($v['key'] === 'custom' ? $S['mixed'] : ExpenseReport::formatBp((int)$v['bp'], $this->lang));
				$this->text(self::L + 6, $this->y, $label, 9.5);
				$this->rtext(270, $this->y, (string)$v['count'], 9.5);
				$this->rtext(340, $this->y, $this->money($v['net']), 9.5);
				$this->rtext(395, $this->y, $this->money($v['vat']), 9.5);
				$this->rtext(455, $this->y, $this->money($v['gross']), 9.5, true);
				$this->hline(self::L, self::R, $this->y - 6);
				$this->y -= 17;
			}
			$this->y -= 10;
		}
		// exchange rates
		$foreign = array_values(array_filter($c['byCurrency'], fn ($x) => $x['currency'] !== $cur));
		if ($foreign !== []) {
			$this->need(40 + 14 * count($foreign));
			$this->text(self::L, $this->y, $S['rates'], 11, true);
			$this->y -= 15;
			foreach ($foreign as $f) {
				$note = trim((string)($meta['rates'][$f['currency']]['note'] ?? ''));
				$line = str_replace(['{c}', '{r}', '{b}'], [$f['currency'], ExpenseReport::formatRate((int)$f['rateMicro'], $this->lang), $cur], $S['rateLine']) . '   ' . $this->money($f['original']) . ' ' . $f['currency'] . ' = ' . $this->money($f['converted']) . ' ' . $cur . ($note !== '' ? '   (' . $note . ')' : '');
				$this->text(self::L + 6, $this->y, self::fit($line, 9, 500), 9);
				$this->y -= 13;
			}
			$this->y -= 8;
		}
		$guide = false;
		foreach ($c['lines'] as $l) {
			$guide = $guide || in_array($l['kind'], ['mileage', 'perdiem'], true);
		}
		if ($guide) {
			$this->need(40);
			foreach (MiniPdf::wrap($S['guidance'], 8.5, 500) as $ln) {
				$this->text(self::L, $this->y, $ln, 8.5, false, '0.45 0.45 0.5');
				$this->y -= 11;
			}
			$this->y -= 8;
		}
		// signatures
		$this->need(70);
		$sy = max(95.0, $this->y - 36);
		$this->hline(self::L, 250, $sy, '0.55 0.55 0.6');
		$this->hline(310, self::R, $sy, '0.55 0.55 0.6');
		$this->text(self::L, $sy - 11, $S['sign'], 8, false, '0.45 0.45 0.5');
		$this->text(310, $sy - 11, $S['approved'], 8, false, '0.45 0.45 0.5');
		// ---- itemised table
		$this->page();
		$this->text(self::L, $this->y, $S['items'] . '  ' . $number, 13, true);
		$this->y -= 22;
		$thead = function () use ($S, $cur) {
			$this->rect(self::L, $this->y - 4, 515, 15, '0.93 0.93 0.96');
			$this->text(self::L + 3, $this->y, $this->lang === 'de' ? 'Nr.' : ($this->lang === 'it' ? 'N.' : 'No.'), 7.5, true, '0.3 0.3 0.36');
			$this->text(66, $this->y, $S['date'], 7.5, true, '0.3 0.3 0.36');
			$this->text(120, $this->y, $S['vendor'], 7.5, true, '0.3 0.3 0.36');
			$this->text(272, $this->y, $S['cat'], 7.5, true, '0.3 0.3 0.36');
			$this->rtext(398, $this->y, $S['net'], 7.5, true, '0.3 0.3 0.36');
			$this->rtext(448, $this->y, $S['vat'], 7.5, true, '0.3 0.3 0.36');
			$this->rtext(508, $this->y, $S['gross'] . ' ' . $cur, 7.5, true, '0.3 0.3 0.36');
			$this->text(514, $this->y, $S['pay'], 7.5, true, '0.3 0.3 0.36');
			$this->y -= 17;
		};
		$thead();
		$i = 0;
		foreach ($c['lines'] as $l) {
			if (!$l['ok']) {
				continue;
			}
			$sub = $l['description'];
			if ($l['kind'] === 'mileage') {
				$km = rtrim(rtrim(number_format((float)$l['km'], 2, '.', ''), '0'), '.');
				$sub = trim(($this->lang === 'en' ? $km : str_replace('.', ',', $km)) . ' km x ' . ExpenseReport::formatRate((int)$l['rateMil'] * 1000, $this->lang) . '/km ' . $sub);
			} elseif ($l['kind'] === 'perdiem') {
				$sub = trim($l['qty'] . ' x ' . $this->money((int)$l['unit']) . ' ' . $sub);
			}
			if ($l['currency'] !== $cur) {
				$sub = trim($this->money($l['amount']) . ' ' . $l['currency'] . ' @ ' . ExpenseReport::formatRate($l['rateMicro'], $this->lang) . '  ' . $sub);
			}
			$h = $sub !== '' ? 26.0 : 16.0;
			if ($this->need($h + 4)) {
				$thead();
			}
			if ($i++ % 2 === 1) {
				$this->rect(self::L, $this->y - ($h - 11), 515, $h, '0.975 0.975 0.985');
			}
			$vendor = $l['vendor'] !== '' ? $l['vendor'] : ($l['kind'] === 'mileage' ? ExpenseReport::categoryLabel('mileage', $this->lang) : ($l['kind'] === 'perdiem' ? ExpenseReport::categoryLabel('perdiem', $this->lang) : '-'));
			$this->text(self::L + 3, $this->y, (string)$l['no'], 8.5, true, '0.43 0.36 0.96');
			$this->text(66, $this->y, $this->date($l['date']), 8.5);
			$this->text(120, $this->y, self::fit($vendor, 8.5, 146, true), 8.5, true);
			$this->text(272, $this->y, self::fit(ExpenseReport::categoryLabel($l['category'], $this->lang), 8.5, 88), 8.5);
			$this->rtext(398, $this->y, $this->money($l['net']), 8.5);
			$this->rtext(448, $this->y, $this->money($l['vat']), 8.5);
			$this->rtext(508, $this->y, $this->money($l['gross']), 8.5, true);
			$this->text(514, $this->y, $l['payment'] === 'company' ? $S['card'] : $S['own'], 7.5, false, '0.45 0.45 0.5');
			if ($sub !== '') {
				$this->text(120, $this->y - 10, self::fit($sub, 7.5, 275), 7.5, false, '0.45 0.45 0.5');
			}
			if ($l['vatSource'] !== 'none' && $l['vat'] !== 0) {
				$vr = $l['vatBp'] === null ? $S['mixed'] : ExpenseReport::formatBp((int)$l['vatBp'], $this->lang);
				$this->rtext(448 - self::w($this->money($l['vat']), 8.5) - 4, $this->y, $vr, 6.5, false, '0.55 0.55 0.6');
			}
			$this->y -= $h;
		}
		if ($c['totals']['count'] === 0) {
			$this->text(self::L + 3, $this->y, $S['noItems'], 9.5, false, '0.5 0.5 0.56');
			$this->y -= 20;
		}
		$this->need(30);
		$this->hline(self::L, self::R, $this->y + 8, '0.3 0.3 0.36', 0.8);
		$this->text(120, $this->y - 6, $S['sumRow'] . ' (' . $t['count'] . ')', 9, true);
		$this->rtext(398, $this->y - 6, $this->money($t['net']), 9, true);
		$this->rtext(448, $this->y - 6, $this->money($t['vat']), 9, true);
		$this->rtext(508, $this->y - 6, $this->money($t['gross']), 9, true);
		$this->y -= 26;
		// receipts that could not be embedded
		$missing = [];
		foreach ($c['lines'] as $l) {
			if ($l['ok'] && $l['docId'] !== null && empty($images[$l['id']])) {
				$missing[] = $l;
			}
		}
		if ($missing !== []) {
			$this->need(40);
			$this->text(self::L, $this->y, $S['notEmbedded'], 8.5, true, '0.4 0.4 0.46');
			$this->y -= 13;
			foreach ($missing as $l) {
				$this->need(14);
				$this->text(self::L + 6, $this->y, self::fit((string)($meta['files'][$l['id']] ?? ($l['no'] . ' ' . $l['vendor'])), 8, 500), 8, false, '0.45 0.45 0.5');
				$this->y -= 11;
			}
		}
		// ---- receipts, one or more pages each
		foreach ($c['lines'] as $l) {
			if (!$l['ok'] || empty($images[$l['id']])) {
				continue;
			}
			$pages = array_values($images[$l['id']]);
			foreach ($pages as $pi => $im) {
				$this->page();
				$no = str_pad((string)$l['no'], ExpenseReport::width(count($c['lines'])), '0', STR_PAD_LEFT);
				$this->rect(436, 770, 119, 56, '0.43 0.36 0.96');
				$this->text(444, 806, mb_strtoupper($S['receipt']), 7.5, true, '0.88 0.86 1');
				$this->text(444, 780, '#' . $no, 22, true, '1 1 1');
				$this->text(self::L, 808, self::fit($l['vendor'] !== '' ? $l['vendor'] : '-', 13, 380, true), 13, true);
				$this->text(self::L, 792, $this->date($l['date']) . '   ' . $this->money($l['amount']) . ' ' . $l['currency'] . ($l['currency'] !== $cur ? '  (' . $this->money($l['gross']) . ' ' . $cur . ')' : ''), 9.5, false, '0.3 0.3 0.36');
				$this->text(self::L, 778, ExpenseReport::categoryLabel($l['category'], $this->lang) . ($pages !== [] && count($pages) > 1 ? '   ' . $S['page'] . ' ' . ($pi + 1) . ' ' . $S['of'] . ' ' . count($pages) : ''), 8.5, false, '0.5 0.5 0.56');
				$areaW = 515.0;
				$areaH = 690.0;
				$sc = min($areaW / $im['w'], $areaH / $im['h']);
				$dw = $im['w'] * $sc;
				$dh = $im['h'] * $sc;
				$idx = count($this->imgs);
				$this->imgs[] = $im;
				$this->curImgs[] = $idx;
				$this->cur .= '0.8 0.8 0.84 RG 0.5 w ' . round(self::L + ($areaW - $dw) / 2 - 1, 2) . ' ' . round(764 - $dh - 1, 2) . ' ' . round($dw + 2, 2) . ' ' . round($dh + 2, 2) . " re S\n";
				$this->cur .= 'q ' . round($dw, 2) . ' 0 0 ' . round($dh, 2) . ' ' . round(self::L + ($areaW - $dw) / 2, 2) . ' ' . round(764 - $dh, 2) . ' cm /Im' . $idx . " Do Q\n";
			}
		}
		$this->pages[] = $this->cur;
		$this->pageImgs[] = $this->curImgs;
		$this->cur = '';
		return $this->assemble($title, $number, (string)($meta['created'] ?? date('Y-m-d')), (string)($meta['person'] ?? ''));
	}

	private function assemble(string $title, string $number, string $created, string $person): string {
		$N = count($this->pages);
		$foot = fn (int $i) => 'BT /F1 7.5 Tf 0.5 0.5 0.56 rg ' . self::L . ' 36 Td (' . self::esc(trim($number . '   ' . $this->s['footer'])) . ") Tj ET\n"
			. '0.85 0.85 0.9 RG 0.5 w ' . self::L . ' 48 m ' . self::R . " 48 l S\n"
			. 'BT /F1 7.5 Tf 0.5 0.5 0.56 rg ' . round(self::R - self::w($this->s['page'] . ' ' . ($i + 1) . ' ' . $this->s['of'] . ' ' . $N, 7.5), 2) . ' 36 Td (' . self::esc($this->s['page'] . ' ' . ($i + 1) . ' ' . $this->s['of'] . ' ' . $N) . ") Tj ET\n";
		$objs = [];
		$add = function (string $body) use (&$objs): int {
			$objs[] = $body;
			return count($objs);
		};
		$add('<< /Type /Catalog /Pages 2 0 R >>');   // 1
		$add('PAGES');                                // 2 (filled below)
		$add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');       // 3
		$add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');  // 4
		$utf16 = fn (string $s) => '<FEFF' . strtoupper(bin2hex((string)mb_convert_encoding($s, 'UTF-16BE', 'UTF-8'))) . '>';
		$d = 'D:' . preg_replace('/\D/', '', substr($created, 0, 10)) . '000000Z';
		$add('<< /Title ' . $utf16($title) . ' /Author ' . $utf16($person) . ' /Producer (Paperflow) /Creator (Paperflow) /CreationDate (' . $d . ') >>');  // 5
		$imgObj = [];
		foreach ($this->imgs as $i => $im) {
			$cs = $im['comps'] === 1 ? '/DeviceGray' : ($im['comps'] === 4 ? '/DeviceCMYK' : '/DeviceRGB');
			$dec = $im['comps'] === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : '';
			$imgObj[$i] = $add('<< /Type /XObject /Subtype /Image /Width ' . $im['w'] . ' /Height ' . $im['h'] . ' /ColorSpace ' . $cs . ' /BitsPerComponent 8' . $dec . ' /Filter /DCTDecode /Length ' . strlen($im['data']) . " >>\nstream\n" . $im['data'] . "\nendstream");
		}
		$kids = [];
		foreach ($this->pages as $i => $content) {
			$content .= $foot($i);
			$filter = '';
			if (function_exists('gzcompress')) {
				$z = gzcompress($content, 6);
				if ($z !== false) {
					$content = $z;
					$filter = ' /Filter /FlateDecode';
				}
			}
			$cid = $add('<< /Length ' . strlen($content) . $filter . " >>\nstream\n" . $content . "\nendstream");
			$xo = '';
			foreach ($this->pageImgs[$i] as $k) {
				$xo .= '/Im' . $k . ' ' . $imgObj[$k] . ' 0 R ';
			}
			$pid = $add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' . ($xo !== '' ? ' /XObject << ' . $xo . '>>' : '') . ' >> /Contents ' . $cid . ' 0 R >>');
			$kids[] = $pid . ' 0 R';
		}
		$objs[1] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($kids) . ' >>';
		$out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
		$offs = [];
		foreach ($objs as $i => $body) {
			$offs[$i + 1] = strlen($out);
			$out .= ($i + 1) . " 0 obj\n" . $body . "\nendobj\n";
		}
		$x = strlen($out);
		$n = count($objs);
		$out .= "xref\n0 " . ($n + 1) . "\n0000000000 65535 f \n";
		for ($i = 1; $i <= $n; $i++) {
			$out .= sprintf("%010d 00000 n \n", $offs[$i]);
		}
		return $out . "trailer\n<< /Size " . ($n + 1) . " /Root 1 0 R /Info 5 0 R >>\nstartxref\n" . $x . "\n%%EOF\n";
	}
}
