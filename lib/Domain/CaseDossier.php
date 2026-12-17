<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * The dossier of a case: numbered original files plus an index.pdf (cover, table of contents, checklist status, timeline).
 * Pure: file names, numbering, size limits and the PDF. The service reads the files and writes the ZIP.
 */
final class CaseDossier {
	public const MAX_FILES = 300;
	public const MAX_BYTES = 250 * 1024 * 1024;
	public const MAX_FILE_BYTES = 100 * 1024 * 1024;
	/** the largest dossier that may become a share link (the ZIP is held in memory for that) */
	public const MAX_SHARE_BYTES = 60 * 1024 * 1024;

	private const L = 50.0;
	private const R = 545.0;

	private const STR = [
		'en' => ['dossier' => 'Case dossier', 'created' => 'Created', 'reference' => 'Reference date', 'closed' => 'Closed', 'status' => 'Status', 'open' => 'Open', 'done' => 'Closed', 'progress' => '%d of %d items complete',
			'generated' => 'Generated on %s with Paperflow', 'note' => 'Note', 'toc' => 'Table of contents', 'docs' => 'Documents', 'no' => 'No.', 'date' => 'Date', 'sender' => 'Sender', 'type' => 'Type', 'amount' => 'Amount', 'file' => 'File',
			'nodocs' => 'No documents in this case.', 'checklist' => 'Checklist', 'timeline' => 'Timeline', 'missing' => 'file missing', 'open_item' => 'open', 'task' => 'Task', 'doc' => 'Document', 'due' => 'due %s',
			'page' => 'Page %d of %d', 'indicative' => 'Checklists are indicative and not legal advice.', 'k_doc' => 'Document', 'k_deadline' => 'Deadline', 'k_note' => 'Note', 'k_system' => 'Case', 'notimeline' => 'No entries yet.',
			'merged_note' => 'Image files are listed here but are not part of the merged PDF.'],
		'de' => ['dossier' => 'Vorgangsmappe', 'created' => 'Angelegt', 'reference' => 'Stichtag', 'closed' => 'Abgeschlossen', 'status' => 'Status', 'open' => 'Offen', 'done' => 'Abgeschlossen', 'progress' => '%d von %d Punkten erledigt',
			'generated' => 'Erstellt am %s mit Paperflow', 'note' => 'Notiz', 'toc' => 'Inhaltsverzeichnis', 'docs' => 'Dokumente', 'no' => 'Nr.', 'date' => 'Datum', 'sender' => 'Absender', 'type' => 'Art', 'amount' => 'Betrag', 'file' => 'Datei',
			'nodocs' => 'Keine Dokumente in diesem Vorgang.', 'checklist' => 'Checkliste', 'timeline' => 'Verlauf', 'missing' => 'Datei fehlt', 'open_item' => 'offen', 'task' => 'Aufgabe', 'doc' => 'Dokument', 'due' => 'fällig %s',
			'page' => 'Seite %d von %d', 'indicative' => 'Checklisten sind unverbindlich und keine Rechtsberatung.', 'k_doc' => 'Dokument', 'k_deadline' => 'Frist', 'k_note' => 'Notiz', 'k_system' => 'Vorgang', 'notimeline' => 'Noch keine Einträge.',
			'merged_note' => 'Bilddateien sind hier aufgeführt, aber nicht im zusammengeführten PDF enthalten.'],
		'it' => ['dossier' => 'Fascicolo della pratica', 'created' => 'Creata', 'reference' => 'Data di riferimento', 'closed' => 'Chiusa', 'status' => 'Stato', 'open' => 'Aperta', 'done' => 'Chiusa', 'progress' => '%d di %d voci completate',
			'generated' => 'Creato il %s con Paperflow', 'note' => 'Nota', 'toc' => 'Indice', 'docs' => 'Documenti', 'no' => 'N.', 'date' => 'Data', 'sender' => 'Mittente', 'type' => 'Tipo', 'amount' => 'Importo', 'file' => 'File',
			'nodocs' => 'Nessun documento in questa pratica.', 'checklist' => 'Lista di controllo', 'timeline' => 'Cronologia', 'missing' => 'file mancante', 'open_item' => 'aperta', 'task' => 'Attività', 'doc' => 'Documento', 'due' => 'entro %s',
			'page' => 'Pagina %d di %d', 'indicative' => 'Le liste sono indicative e non costituiscono consulenza legale.', 'k_doc' => 'Documento', 'k_deadline' => 'Scadenza', 'k_note' => 'Nota', 'k_system' => 'Pratica', 'notimeline' => 'Ancora nessuna voce.',
			'merged_note' => 'I file immagine sono elencati qui ma non fanno parte del PDF unito.'],
	];

	// ---- names ---------------------------------------------------------------------------------------------------------

	/** a file extension that is safe inside a ZIP: 1-5 lower case letters or digits, else "bin" */
	public static function safeExt(string $name): string {
		$e = strtolower(pathinfo($name, PATHINFO_EXTENSION));
		return preg_match('/^[a-z0-9]{1,5}$/', $e) === 1 ? $e : 'bin';
	}

	/**
	 * the name of a file inside the ZIP: "03_2026-11-03_Stadtwerke_Nord_Invoice.pdf". Number first, so names are unique and sorted.
	 * Only [A-Za-z0-9._-]: no path separators, no "..", nothing that starts with a dot.
	 */
	public static function fileName(int $n, int $width, array $doc, string $ext): string {
		$date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($doc['date'] ?? '')) === 1 ? (string)$doc['date'] : 'undated';
		$who = TaxPackage::safeName((string)($doc['correspondent'] ?? '') !== '' ? (string)$doc['correspondent'] : (string)($doc['typeLabel'] ?? 'doc'), 30);
		$type = TaxPackage::safeName((string)($doc['typeLabel'] ?? $doc['type'] ?? 'doc'), 20);
		$ext = preg_match('/^[a-z0-9]{1,5}$/', $ext) === 1 ? $ext : 'bin';
		return self::entryName(sprintf('%0' . max(2, $width) . 'd', $n) . '_' . $date . '_' . $who . '_' . $type . '.' . $ext);
	}

	/** last line of defence for every ZIP entry name: one flat file name, safe characters, bounded length */
	public static function entryName(string $name): string {
		$name = str_replace(['\\', '/', "\0"], '_', $name);
		$name = (string)preg_replace('/[^A-Za-z0-9._-]+/', '_', $name);
		$name = str_replace('..', '_', $name);
		$name = ltrim($name, '._-');
		if (strlen($name) > 120) {
			$ext = pathinfo($name, PATHINFO_EXTENSION);
			$name = substr($name, 0, 110) . ($ext !== '' && strlen($ext) <= 5 ? '.' . $ext : '');
		}
		return $name === '' ? 'file' : $name;
	}

	/** the folder inside the ZIP and in the user's files */
	public static function folderName(string $title, ?string $date = null): string {
		return TaxPackage::safeName($title, 60) . ($date !== null ? '_' . preg_replace('/[^0-9-]/', '', $date) : '');
	}

	/**
	 * numbers the documents (by date, undated last) and checks the limits
	 * @param list<array> $docs {id,date,correspondent,type,typeLabel,amount,currency,name,size,missing?}
	 * @return array{entries:list<array>,bytes:int,files:int,error:?string,limit:int}
	 */
	public static function plan(array $docs, ?int $maxFiles = null, ?int $maxBytes = null, ?int $maxFile = null): array {
		$maxFiles ??= self::MAX_FILES;
		$maxBytes ??= self::MAX_BYTES;
		$maxFile ??= self::MAX_FILE_BYTES;
		usort($docs, fn ($a, $b) => (($a['date'] ?? '') === '' ? 1 : 0) <=> (($b['date'] ?? '') === '' ? 1 : 0) ?: strcmp((string)($a['date'] ?? ''), (string)($b['date'] ?? '')) ?: $a['id'] <=> $b['id']);
		$width = strlen((string)count($docs));
		$entries = [];
		$bytes = 0;
		$files = 0;
		$error = null;
		$limit = 0;
		foreach ($docs as $i => $d) {
			$missing = !empty($d['missing']);
			$size = $missing ? 0 : max(0, (int)($d['size'] ?? 0));
			$ext = self::safeExt((string)($d['name'] ?? ''));
			$e = ['n' => $i + 1, 'docId' => (int)$d['id'], 'date' => $d['date'] ?? null, 'sender' => (string)($d['correspondent'] ?? ''), 'typeLabel' => (string)($d['typeLabel'] ?? ''), 'amount' => $d['amount'] ?? null,
				'currency' => (string)($d['currency'] ?? ''), 'ext' => $ext, 'size' => $size, 'missing' => $missing, 'file' => self::fileName($i + 1, $width, $d, $ext)];
			if (!$missing) {
				$files++;
				$bytes += $size;
				if ($size > $maxFile && $error === null) {
					$error = 'file';
					$limit = $maxFile;
				}
			}
			$entries[] = $e;
		}
		if ($error === null && $files > $maxFiles) {
			$error = 'count';
			$limit = $maxFiles;
		}
		if ($error === null && $bytes > $maxBytes) {
			$error = 'size';
			$limit = $maxBytes;
		}
		return ['entries' => $entries, 'bytes' => $bytes, 'files' => $files, 'error' => $error, 'limit' => $limit];
	}

	/** which files may go into one merged PDF: PDFs only, in the order of the numbers */
	public static function mergeable(array $entries): array {
		return array_values(array_filter($entries, fn ($e) => !$e['missing'] && $e['ext'] === 'pdf'));
	}

	// ---- the index PDF -------------------------------------------------------------------------------------------------

	private static function esc(string $s): string {
		$s = (string)@iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $s);
		return str_replace(['\\', '(', ')', "\r", "\n", "\t"], ['\\\\', '\\(', '\\)', '', '', ' '], $s);
	}

	private static function fit(string $s, float $size, float $max, bool $bold = false): string {
		$k = $bold ? 1.07 : 1.0;
		$s = trim((string)preg_replace('/\s+/u', ' ', $s));
		if (MiniPdf::width($s, $size) * $k <= $max) {
			return $s;
		}
		$chars = mb_str_split($s);
		while ($chars !== [] && MiniPdf::width(implode('', $chars) . '...', $size) * $k > $max) {
			array_pop($chars);
		}
		return rtrim(implode('', $chars)) . '...';
	}

	private static function date(string $d, string $lang): string {
		return $lang === 'en' || strlen($d) !== 10 ? $d : substr($d, 8, 2) . '.' . substr($d, 5, 2) . '.' . substr($d, 0, 4);
	}

	/**
	 * @param array{title:string,note:?string,status:string,start:?string,created:int,closed:?int} $case
	 * @param list<array> $entries plan()['entries']
	 * @param list<array{label:string,kind:string,due:?string,done:bool,docNo:?int}> $items
	 * @param list<array{date:?string,kind:string,text:string}> $timeline oldest first
	 */
	public static function indexPdf(array $case, array $entries, array $items, array $timeline, string $lang, string $today, bool $merged = false): string {
		$lang = isset(self::STR[$lang]) ? $lang : 'en';
		$S = self::STR[$lang];
		$pages = [];
		$cur = '';
		$y = 0.0;
		$page = function () use (&$pages, &$cur, &$y): void {
			if ($cur !== '') {
				$pages[] = $cur;
			}
			$cur = "0.43 0.36 0.96 rg 0 836 595 6 re f\n";
			$y = 800.0;
		};
		$text = function (float $x, float $yy, string $s, float $size = 9, bool $bold = false, string $rgb = '0.12 0.12 0.16') use (&$cur): void {
			if ($s !== '') {
				$cur .= 'BT /' . ($bold ? 'F2' : 'F1') . ' ' . $size . ' Tf ' . $rgb . ' rg ' . round($x, 2) . ' ' . round($yy, 2) . ' Td (' . self::esc($s) . ") Tj ET\n";
			}
		};
		$rtext = fn (float $right, float $yy, string $s, float $size = 9, bool $bold = false) => $text($right - MiniPdf::width($s, $size) * ($bold ? 1.07 : 1.0), $yy, $s, $size, $bold);
		$rect = function (float $x, float $yy, float $w, float $h, string $rgb) use (&$cur): void {
			$cur .= $rgb . ' rg ' . round($x, 2) . ' ' . round($yy, 2) . ' ' . round($w, 2) . ' ' . round($h, 2) . " re f\n";
		};
		$line = function (float $yy, string $rgb = '0.85 0.85 0.9') use (&$cur): void {
			$cur .= $rgb . ' RG 0.5 w ' . self::L . ' ' . round($yy, 2) . ' m ' . self::R . ' ' . round($yy, 2) . " l S\n";
		};
		$need = function (float $h) use (&$y, $page): void {
			if ($y - $h < 60) {
				$page();
			}
		};
		$page();
		// ---- cover
		$text(self::L, $y, mb_strtoupper($S['dossier']), 9, true, '0.43 0.36 0.96');
		$y -= 28;
		foreach (array_slice(MiniPdf::wrap($case['title'], 22, 495), 0, 3) as $ln) {
			$text(self::L, $y, $ln, 22, true);
			$y -= 28;
		}
		$y -= 6;
		[$done, $total] = [count(array_filter($items, fn ($i) => $i['done'])), count($items)];
		$info = [[$S['status'], $case['status'] === 'done' ? $S['done'] : $S['open']], [$S['created'], self::date(gmdate('Y-m-d', (int)$case['created']), $lang)]];
		if (!empty($case['start'])) {
			$info[] = [$S['reference'], self::date((string)$case['start'], $lang)];
		}
		if (!empty($case['closed'])) {
			$info[] = [$S['closed'], self::date(gmdate('Y-m-d', (int)$case['closed']), $lang)];
		}
		$info[] = [$S['docs'], (string)count($entries)];
		$col = 0;
		$rowY = $y;
		foreach ($info as [$k, $v]) {
			$x = self::L + ($col % 2) * 265;
			$text($x, $rowY, $k, 7.5, false, '0.5 0.5 0.56');
			$text($x, $rowY - 12, self::fit($v, 10.5, 250, true), 10.5, true);
			if ($col % 2 === 1) {
				$rowY -= 34;
			}
			$col++;
		}
		$y = ($col % 2 === 1 ? $rowY - 34 : $rowY) - 4;
		$rect(self::L, $y - 40, 495, 46, '0.955 0.95 0.995');
		$rect(self::L, $y - 40, 4, 46, '0.43 0.36 0.96');
		$text(self::L + 16, $y - 12, sprintf($S['progress'], $done, $total), 12, true);
		$barW = 463.0;
		$rect(self::L + 16, $y - 30, $barW, 6, '0.88 0.87 0.95');
		if ($total > 0 && $done > 0) {
			$rect(self::L + 16, $y - 30, $barW * $done / $total, 6, '0.43 0.36 0.96');
		}
		$y -= 64;
		if (($case['note'] ?? '') !== '') {
			$text(self::L, $y, $S['note'], 8.5, true, '0.4 0.4 0.46');
			$y -= 14;
			$lines = [];
			foreach (explode("\n", (string)$case['note']) as $para) {
				foreach (MiniPdf::wrap($para, 9.5, 495) ?: [''] as $w) {
					$lines[] = $w;
				}
			}
			foreach (array_slice($lines, 0, 14) as $ln) {
				$text(self::L, $y, $ln, 9.5, false, '0.25 0.25 0.3');
				$y -= 13;
			}
			if (count($lines) > 14) {
				$text(self::L, $y, '...', 9.5);
				$y -= 13;
			}
			$y -= 8;
		}
		// ---- table of contents
		$need(60);
		$text(self::L, $y, $S['toc'], 13, true);
		$y -= 20;
		$head = function () use (&$y, $text, $rtext, $rect, $S): void {
			$rect(self::L, $y - 4, 495, 15, '0.93 0.93 0.96');
			$text(self::L + 4, $y, $S['no'], 7.5, true, '0.3 0.3 0.36');
			$text(self::L + 30, $y, $S['date'], 7.5, true, '0.3 0.3 0.36');
			$text(self::L + 92, $y, $S['sender'], 7.5, true, '0.3 0.3 0.36');
			$text(self::L + 222, $y, $S['type'], 7.5, true, '0.3 0.3 0.36');
			$rtext(self::R - 4, $y, $S['amount'], 7.5, true);
			$y -= 17;
		};
		if ($entries === []) {
			$text(self::L, $y, $S['nodocs'], 9.5, false, '0.4 0.4 0.46');
			$y -= 20;
		} else {
			$head();
			foreach ($entries as $e) {
				if ($y - 28 < 60) {
					$page();
					$head();
				}
				$text(self::L + 4, $y, sprintf('%02d', $e['n']), 9, true);
				$text(self::L + 30, $y, $e['date'] ? self::date((string)$e['date'], $lang) : '-', 9);
				$text(self::L + 92, $y, self::fit($e['sender'] !== '' ? $e['sender'] : '-', 9, 124), 9);
				$text(self::L + 222, $y, self::fit($e['typeLabel'], 9, 100), 9);
				$amt = $e['amount'] === null ? '' : Amounts::format((int)$e['amount'], $lang) . ' ' . $e['currency'];
				$rtext(self::R - 4, $y, $amt, 9);
				$text(self::L + 30, $y - 10, self::fit($e['file'] . ($e['missing'] ? '  (' . $S['missing'] . ')' : ''), 7, 440), 7, false, $e['missing'] ? '0.8 0.2 0.2' : '0.5 0.5 0.56');
				$line($y - 15);
				$y -= 25;
			}
			if ($merged) {
				$text(self::L, $y, self::fit($S['merged_note'], 7.5, 495), 7.5, false, '0.5 0.5 0.56');
				$y -= 14;
			}
		}
		// ---- checklist
		$y -= 10;
		$need(60);
		$text(self::L, $y, $S['checklist'], 13, true);
		$y -= 20;
		foreach ($items as $it) {
			$need(24);
			$rect(self::L + 2, $y - 2, 10, 10, $it['done'] ? '0.43 0.36 0.96' : '0.9 0.9 0.94');
			if ($it['done']) {
				$text(self::L + 3.5, $y - 0.5, 'x', 9, true, '1 1 1');
			}
			$text(self::L + 20, $y, self::fit($it['label'], 9.5, 360), 9.5, false, $it['done'] ? '0.4 0.4 0.46' : '0.12 0.12 0.16');
			$state = $it['kind'] === 'task' ? ($it['done'] ? 'ok' : $S['open_item']) : ($it['docNo'] !== null ? 'No. ' . sprintf('%02d', $it['docNo']) : $S['open_item']);
			$rtext(self::R, $y, $state, 9, true);
			if (!empty($it['due'])) {
				$text(self::L + 20, $y - 10, sprintf($S['due'], self::date((string)$it['due'], $lang)), 7.5, false, '0.5 0.5 0.56');
				$y -= 10;
			}
			$y -= 18;
		}
		// ---- timeline
		$y -= 10;
		$need(60);
		$text(self::L, $y, $S['timeline'], 13, true);
		$y -= 20;
		if ($timeline === []) {
			$text(self::L, $y, $S['notimeline'], 9.5, false, '0.4 0.4 0.46');
			$y -= 18;
		}
		foreach ($timeline as $ev) {
			$wrapped = array_slice(MiniPdf::wrap((string)$ev['text'], 9, 370), 0, 6) ?: [''];
			$need(14 * count($wrapped) + 6);
			$text(self::L, $y, $ev['date'] ? self::date((string)$ev['date'], $lang) : '-', 9, true);
			$text(self::L + 66, $y, $S['k_' . ($ev['kind'] === 'doc' ? 'doc' : ($ev['kind'] === 'deadline' ? 'deadline' : ($ev['kind'] === 'system' ? 'system' : 'note')))], 7.5, true, '0.43 0.36 0.96');
			foreach ($wrapped as $k => $w) {
				$text(self::L + 120, $y - $k * 12, $w, 9);
			}
			$y -= 12 * count($wrapped) + 6;
		}
		$need(30);
		$text(self::L, $y - 6, $S['indicative'], 7.5, false, '0.5 0.5 0.56');
		$pages[] = $cur;
		// footer with page numbers
		$n = count($pages);
		foreach ($pages as $i => &$p) {
			$f = self::fit($case['title'], 7.5, 150) . '   |   ' . sprintf($S['generated'], self::date($today, $lang));
			$p .= 'BT /F1 7.5 Tf 0.5 0.5 0.56 rg ' . self::L . ' 30 Td (' . self::esc($f) . ") Tj ET\n";
			$pn = sprintf($S['page'], $i + 1, $n);
			$p .= 'BT /F1 7.5 Tf 0.5 0.5 0.56 rg ' . round(self::R - MiniPdf::width($pn, 7.5), 2) . ' 30 Td (' . self::esc($pn) . ") Tj ET\n";
		}
		unset($p);
		return MiniPdf::assemble($pages);
	}
}
