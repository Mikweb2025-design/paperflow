<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Validates and plans bulk operations on archive documents. Pure: nothing is written, the caller executes the
 * returned changes and stores `undo` as ONE log entry (kind "bulk", same entry vocabulary as UndoPlanner).
 *
 * Op shape: {op, ids?:[int], tag?, type?, subcategory?, correspondent?, folder?, confirm?} (`subcategory` empty = clear it; limits.customTypes = keys of the user's own types). `ids` missing = every doc in $docs.
 * A document is atomic: if any op for it fails, none of its changes are planned and `error` says why.
 */
final class BulkPlan {
	public const OPS = ['tag_add', 'tag_remove', 'set_type', 'set_subcategory', 'set_correspondent', 'mark_paid', 'mark_unpaid', 'move', 'reprocess', 'delete'];
	public const DEFAULTS = ['maxBatch' => 500, 'maxOps' => 20, 'maxTagLen' => 64, 'maxTagsPerDoc' => 30, 'maxCorrespondentLen' => 190,
		'archiveRoot' => '/Archive', 'maxPathLen' => 240, 'maxSegmentBytes' => 200, 'maxDepth' => 8, 'today' => null, 'exists' => null, 'customTypes' => []];
	/** types that can be paid even without an amount or due date */
	private const PAYABLE = ['invoice', 'receipt', 'insurance', 'tax', 'medical'];

	/**
	 * @param list<array> $ops
	 * @param list<array> $docs document records (Store::doc shape: id, fileId, name, path, type, correspondent, tags, paid, amount, due, status)
	 * @param array $limits see DEFAULTS; `exists` optional callable(string path):bool for files outside $docs
	 * @return array{ok:bool,items:list<array>,summary:array,undo:array,error?:array,opErrors:list<array>}
	 */
	public static function plan(array $ops, array $docs, array $limits = []): array {
		$L = array_merge(self::DEFAULTS, $limits);
		$ops = array_values($ops);
		$empty = ['kind' => 'bulk', 'entries' => [], 'irreversible' => []];
		if ($ops === []) {
			return self::refuse('no_ops', 'no operations', $empty);
		}
		if (count($ops) > $L['maxOps']) {
			return self::refuse('too_many_ops', 'at most ' . $L['maxOps'] . ' operations per batch', $empty, ['max' => $L['maxOps'], 'got' => count($ops)]);
		}
		$byId = [];
		foreach ($docs as $d) {
			$id = (int)($d['id'] ?? 0);
			if ($id > 0 && !isset($byId[$id])) {
				$byId[$id] = $d;
			}
		}
		// compile ops (validate once), collect target ids
		$compiled = [];
		$opErrors = [];
		$targets = [];
		$duplicates = 0;
		foreach ($ops as $i => $op) {
			$c = self::compile(is_array($op) ? $op : [], $L);
			if (isset($c['error'])) {
				$opErrors[] = ['index' => $i, 'op' => (string)($op['op'] ?? ''), 'code' => $c['error']['code'], 'message' => $c['error']['message']];
			}
			$ids = (isset($op['ids']) && is_array($op['ids'])) ? array_map('intval', $op['ids']) : array_keys($byId);
			$seen = [];
			foreach ($ids as $id) {
				if (isset($seen[$id])) {
					$duplicates++;
					continue;
				}
				$seen[$id] = true;
				$targets[$id] = true;
			}
			$c['ids'] = array_keys($seen);
			$compiled[$i] = $c;
		}
		if (count($targets) > $L['maxBatch']) {
			return self::refuse('batch_too_large', 'at most ' . $L['maxBatch'] . ' documents per batch', $empty, ['max' => $L['maxBatch'], 'got' => count($targets)]);
		}

		// per document: the ops that touch it, in order
		$perDoc = [];
		foreach ($compiled as $i => $c) {
			foreach ($c['ids'] as $id) {
				$perDoc[$id][] = $i;
			}
		}
		$taken = [];
		foreach ($byId as $d) {
			if (($d['path'] ?? '') !== '') {
				$taken[mb_strtolower((string)$d['path'])] = true;
			}
		}
		$exists = $L['exists'];
		$isTaken = function (string $p) use (&$taken, $exists): bool {
			return isset($taken[mb_strtolower($p)]) || ($exists !== null && $exists($p));
		};

		$items = [];
		$entries = [];
		$irreversible = [];
		$counts = array_fill_keys(self::OPS, 0);
		$errors = [];
		$renamed = 0;
		$ok = 0;
		$noop = 0;
		foreach ($perDoc as $id => $opIdx) {
			$doc = $byId[$id] ?? null;
			if ($doc === null) {
				$items[] = self::fail($id, 'not_found', null, 'document not found');
				$errors['not_found'] = ($errors['not_found'] ?? 0) + 1;
				continue;
			}
			$err = self::conflict($opIdx, $compiled);
			$changes = [];
			if ($err === null) {
				$sim = $doc;
				foreach ($opIdx as $i) {
					$c = $compiled[$i];
					if (isset($c['error'])) {
						$err = ['code' => $c['error']['code'], 'op' => $c['op'], 'message' => $c['error']['message']];
						break;
					}
					$r = self::applyOp($c, $sim, $L, $isTaken);
					if (isset($r['error'])) {
						$err = ['code' => $r['error'][0], 'op' => $c['op'], 'message' => $r['error'][1]];
						break;
					}
					foreach ($r['changes'] as $ch) {
						$changes[] = $ch;
					}
					$sim = $r['doc'];
				}
			}
			if ($err !== null) {
				$items[] = ['docId' => $id, 'changes' => [], 'noop' => false, 'error' => $err];
				$errors[$err['code']] = ($errors[$err['code']] ?? 0) + 1;
				continue;
			}
			foreach ($changes as $ch) {
				$counts[$ch['op']]++;
				if (!empty($ch['renamed'])) {
					$renamed++;
				}
				if ($ch['op'] === 'move') {
					$taken[mb_strtolower($ch['to'])] = true;
				}
				foreach (self::entriesOf($id, $doc, $ch, $L) as $e) {
					$entries[] = $e;
				}
				if ($ch['op'] === 'delete' || $ch['op'] === 'reprocess') {
					$irreversible[] = ['docId' => $id, 'op' => $ch['op']];
				}
			}
			$items[] = ['docId' => $id, 'changes' => $changes, 'noop' => $changes === []];
			$changes === [] ? $noop++ : $ok++;
		}
		ksort($errors);
		$summary = ['requested' => count($perDoc), 'ok' => $ok, 'noop' => $noop, 'failed' => count($perDoc) - $ok - $noop, 'changes' => array_filter($counts), 'errors' => $errors,
			'duplicates' => $duplicates, 'renamed' => $renamed];
		return ['ok' => true, 'items' => $items, 'summary' => $summary, 'opErrors' => $opErrors,
			'undo' => ['kind' => 'bulk', 'entries' => $entries, 'irreversible' => $irreversible]];
	}

	/**
	 * The undo plan for an undo entry produced by plan(): steps newest first, checked against the current files.
	 * Same rules as UndoPlanner (a vanished file is a problem, an occupied original name gets "name (2).pdf"), but every step keeps its docId.
	 * @param callable(string):bool $exists
	 * @return array{steps:list<array>,problems:list<array>,irreversible:list<array>}
	 */
	public static function inverse(array $undo, callable $exists): array {
		$steps = [];
		$problems = [];
		$taken = [];
		$isTaken = function (string $p) use (&$taken, $exists): bool {
			return isset($taken[mb_strtolower($p)]) || $exists($p);
		};
		foreach (array_reverse($undo['entries'] ?? []) as $e) {
			$doc = (int)($e['docId'] ?? 0);
			switch ($e['op'] ?? '') {
				case 'move':
					$from = (string)$e['to'];
					$to = (string)$e['from'];
					if (!$exists($from)) {
						$problems[] = ['op' => 'move', 'docId' => $doc, 'path' => $from, 'reason' => 'missing'];
						break;
					}
					if ($isTaken($to)) {
						$dir = dirname($to);
						$pre = $dir === '/' || $dir === '.' ? '' : $dir;
						$to = $pre . '/' . Pattern::unique(basename($to), fn ($n) => $isTaken($pre . '/' . $n));
					}
					$taken[mb_strtolower($to)] = true;
					$steps[] = ['op' => 'move', 'docId' => $doc, 'from' => $from, 'to' => $to, 'fileId' => $e['fileId'] ?? null];
					break;
				case 'tag':
					$steps[] = ['op' => 'untag', 'docId' => $doc, 'tag' => $e['tag']];
					break;
				case 'untag':
					$steps[] = ['op' => 'tag', 'docId' => $doc, 'tag' => $e['tag']];
					break;
				case 'fields':
					$steps[] = ['op' => 'fields', 'docId' => $doc, 'set' => $e['before'] ?? []];
					break;
			}
		}
		return ['steps' => $steps, 'problems' => $problems, 'irreversible' => $undo['irreversible'] ?? []];
	}

	/** applies planned items to document records (preview and tests); deleted documents disappear @return list<array> */
	public static function simulate(array $docs, array $items): array {
		$by = [];
		foreach ($docs as $d) {
			$by[(int)$d['id']] = $d;
		}
		foreach ($items as $it) {
			$id = (int)$it['docId'];
			if (!isset($by[$id])) {
				continue;
			}
			foreach ($it['changes'] as $ch) {
				$by[$id] = self::mutate($by[$id], $ch);
				if ($ch['op'] === 'delete') {
					unset($by[$id]);
					break;
				}
			}
		}
		return array_values($by);
	}

	/** applies inverse() steps to document records @return list<array> */
	public static function applySteps(array $docs, array $steps): array {
		foreach ($docs as &$d) {
			foreach ($steps as $s) {
				if ((int)$s['docId'] !== (int)$d['id']) {
					continue;
				}
				switch ($s['op']) {
					case 'tag':
						$d['tags'] = self::withTag($d['tags'] ?? [], (string)$s['tag']);
						break;
					case 'untag':
						$d['tags'] = self::withoutTag($d['tags'] ?? [], (string)$s['tag']);
						break;
					case 'fields':
						$d = array_merge($d, $s['set']);
						break;
					case 'move':
						$d['path'] = $s['to'];
						$d['name'] = basename($s['to']);
						break;
				}
			}
		}
		unset($d);
		return array_values($docs);
	}

	/** @return array{ok:false,error:array,items:array,summary:array,undo:array,opErrors:array} */
	private static function refuse(string $code, string $msg, array $undo, array $extra = []): array {
		return ['ok' => false, 'error' => ['code' => $code, 'message' => $msg] + $extra, 'items' => [], 'opErrors' => [], 'undo' => $undo,
			'summary' => ['requested' => 0, 'ok' => 0, 'noop' => 0, 'failed' => 0, 'changes' => [], 'errors' => [$code => 1], 'duplicates' => 0, 'renamed' => 0]];
	}

	private static function fail(int $id, string $code, ?string $op, string $msg): array {
		return ['docId' => $id, 'changes' => [], 'noop' => false, 'error' => ['code' => $code, 'op' => $op, 'message' => $msg]];
	}

	/** validates and normalises one op @return array{op:string,error?:array{code:string,message:string},tag?:string,type?:string,correspondent?:string,folder?:string,confirm?:bool} */
	private static function compile(array $op, array $L): array {
		$name = (string)($op['op'] ?? '');
		$c = ['op' => $name];
		$bad = static fn (string $code, string $msg): array => $c + ['error' => ['code' => $code, 'message' => $msg]];
		if (!in_array($name, self::OPS, true)) {
			return $bad('unknown_op', 'unknown operation');
		}
		switch ($name) {
			case 'tag_add':
			case 'tag_remove':
				$t = self::cleanLabel((string)($op['tag'] ?? ''));
				if ($t === '' || mb_strlen($t) > $L['maxTagLen'] || preg_match('/[<>,"\\\\]/u', $t) === 1) {
					return $bad('invalid_tag', 'tag must be 1..' . $L['maxTagLen'] . ' characters without < > , " \\');
				}
				return $c + ['tag' => $t];
			case 'set_type':
				$t = (string)($op['type'] ?? '');
				return DocTypes::valid($t) || in_array($t, (array)$L['customTypes'], true) ? $c + ['type' => $t] : $bad('invalid_type', 'unknown document type');
			case 'set_subcategory':
				[$sv, $sok] = CustomTypes::cleanSubcategory($op['subcategory'] ?? '');
				return $sok ? $c + ['subcategory' => $sv ?? ''] : $bad('invalid_subcategory', 'subcategory must be plain text of at most ' . CustomTypes::MAX_SUBCATEGORY . ' characters without / \\ < >');
			case 'set_correspondent':
				$t = self::cleanLabel((string)($op['correspondent'] ?? ''));
				if ($t === '' || mb_strlen($t) > $L['maxCorrespondentLen']) {
					return $bad('invalid_correspondent', 'correspondent must be 1..' . $L['maxCorrespondentLen'] . ' characters');
				}
				return $c + ['correspondent' => $t];
			case 'move':
				$f = self::folder((string)($op['folder'] ?? ''), $L);
				return isset($f['error']) ? $bad('invalid_folder', $f['error']) : $c + ['folder' => $f['folder']];
			case 'delete':
				return !empty($op['confirm']) ? $c + ['confirm' => true] : $bad('confirm_required', 'delete needs confirm:true');
		}
		return $c;
	}

	private static function cleanLabel(string $s): string {
		if (preg_match('/[\x00-\x1f\x7f]/', $s) === 1) {
			return '';
		}
		return trim((string)preg_replace('/\s+/u', ' ', $s));
	}

	/**
	 * Folder below the archive root. Relative only, no "." / "..", no control or reserved characters, bounded depth and length.
	 * @return array{folder:string}|array{error:string}
	 */
	public static function folder(string $raw, array $L = []): array {
		$L = array_merge(self::DEFAULTS, $L);
		$p = trim($raw);
		if ($p === '') {
			return ['error' => 'folder is empty'];
		}
		if (preg_match('/[\x00-\x1f\x7f]/', $p) === 1) {
			return ['error' => 'control characters are not allowed'];
		}
		if (str_contains($p, '\\')) {
			return ['error' => 'backslashes are not allowed'];
		}
		if ($p[0] === '/' || preg_match('/^[A-Za-z]:/', $p) === 1 || str_starts_with($p, '~')) {
			return ['error' => 'folder must be relative to the archive'];
		}
		$p = rtrim($p, '/');
		$seg = explode('/', $p);
		if (count($seg) > $L['maxDepth']) {
			return ['error' => 'folder is nested too deeply'];
		}
		$out = [];
		foreach ($seg as $s) {
			$s = trim($s);
			if ($s === '' || $s === '.' || $s === '..') {
				return ['error' => 'empty, "." or ".." segments are not allowed'];
			}
			if (str_starts_with($s, '.') || str_ends_with($s, '.')) {
				return ['error' => 'segments must not start or end with a dot'];
			}
			if (preg_match('/[:*?"<>|]/', $s) === 1) {
				return ['error' => 'a segment contains a reserved character'];
			}
			if (strlen($s) > $L['maxSegmentBytes']) {
				return ['error' => 'a segment is too long'];
			}
			if (preg_match('/^(con|prn|aux|nul|com\d|lpt\d)$/i', $s) === 1) {
				return ['error' => 'reserved name'];
			}
			$out[] = $s;
		}
		$folder = implode('/', $out);
		if (strlen(rtrim((string)$L['archiveRoot'], '/') . '/' . $folder) + 1 + 100 > $L['maxPathLen']) {
			return ['error' => 'path is too long'];
		}
		return ['folder' => $folder];
	}

	/** @param list<int> $opIdx @return array{code:string,op:?string,message:string}|null */
	private static function conflict(array $opIdx, array $compiled): ?array {
		$seen = [];
		$tags = ['add' => [], 'remove' => []];
		$hasDelete = false;
		$n = 0;
		foreach ($opIdx as $i) {
			$c = $compiled[$i];
			if (isset($c['error'])) {
				continue;
			}
			$o = $c['op'];
			$n++;
			$hasDelete = $hasDelete || $o === 'delete';
			$val = $c['type'] ?? $c['correspondent'] ?? $c['folder'] ?? $c['subcategory'] ?? null;
			if (in_array($o, ['set_type', 'set_subcategory', 'set_correspondent', 'move'], true)) {
				if (isset($seen[$o]) && $seen[$o] !== $val) {
					return ['code' => 'conflict', 'op' => $o, 'message' => 'two different values for ' . $o];
				}
				$seen[$o] = $val;
			}
			if ($o === 'tag_add' || $o === 'tag_remove') {
				$k = Text::fold($c['tag']);
				$tags[$o === 'tag_add' ? 'add' : 'remove'][$k] = true;
				if (isset($tags['add'][$k], $tags['remove'][$k])) {
					return ['code' => 'conflict', 'op' => $o, 'message' => 'tag added and removed in the same batch'];
				}
			}
			$seen[$o] = $seen[$o] ?? true;
		}
		if (isset($seen['mark_paid'], $seen['mark_unpaid'])) {
			return ['code' => 'conflict', 'op' => 'mark_paid', 'message' => 'paid and unpaid in the same batch'];
		}
		if ($hasDelete && count(array_diff(array_keys($seen), ['delete'])) > 0) {
			return ['code' => 'conflict', 'op' => 'delete', 'message' => 'a deleted document cannot be changed'];
		}
		if (isset($seen['reprocess']) && (isset($seen['set_type']) || isset($seen['set_correspondent']))) {
			return ['code' => 'conflict', 'op' => 'reprocess', 'message' => 'reprocessing would overwrite the manual change'];
		}
		return null;
	}

	/** @return array{changes:list<array>,doc:array}|array{error:array{string,string}} */
	private static function applyOp(array $c, array $doc, array $L, callable $isTaken): array {
		$status = (string)($doc['status'] ?? 'filed');
		$ok = static fn (array $changes, array $d): array => ['changes' => $changes, 'doc' => $d];
		switch ($c['op']) {
			case 'tag_add':
				$tags = (array)($doc['tags'] ?? []);
				if (self::hasTag($tags, $c['tag'])) {
					return $ok([], $doc);
				}
				if (count($tags) >= $L['maxTagsPerDoc']) {
					return ['error' => ['too_many_tags', 'a document can have at most ' . $L['maxTagsPerDoc'] . ' tags']];
				}
				$doc['tags'] = self::withTag($tags, $c['tag']);
				return $ok([['op' => 'tag_add', 'tag' => $c['tag']]], $doc);
			case 'tag_remove':
				$tags = (array)($doc['tags'] ?? []);
				if (!self::hasTag($tags, $c['tag'])) {
					return $ok([], $doc);
				}
				$real = self::realTag($tags, $c['tag']);
				$doc['tags'] = self::withoutTag($tags, $c['tag']);
				return $ok([['op' => 'tag_remove', 'tag' => $real]], $doc);
			case 'set_type':
				if (($doc['type'] ?? null) === $c['type']) {
					return $ok([], $doc);
				}
				$ch = ['op' => 'set_type', 'before' => $doc['type'] ?? null, 'after' => $c['type']];
				$doc['type'] = $c['type'];
				return $ok([$ch], $doc);
			case 'set_subcategory':
				$old = (string)($doc['subcategory'] ?? '');
				if ($old === $c['subcategory']) {
					return $ok([], $doc);
				}
				$ch = ['op' => 'set_subcategory', 'before' => $old === '' ? null : $old, 'after' => $c['subcategory'] === '' ? null : $c['subcategory']];
				$doc['subcategory'] = $ch['after'];
				return $ok([$ch], $doc);
			case 'set_correspondent':
				if (($doc['correspondent'] ?? null) === $c['correspondent']) {
					return $ok([], $doc);
				}
				$ch = ['op' => 'set_correspondent', 'before' => $doc['correspondent'] ?? null, 'after' => $c['correspondent']];
				$doc['correspondent'] = $c['correspondent'];
				return $ok([$ch], $doc);
			case 'mark_paid':
			case 'mark_unpaid':
				$to = $c['op'] === 'mark_paid';
				if (!in_array($doc['type'] ?? '', self::PAYABLE, true) && ($doc['amount'] ?? null) === null && ($doc['due'] ?? null) === null) {
					return ['error' => ['not_payable', 'this document has no amount or due date']];
				}
				if ((bool)($doc['paid'] ?? false) === $to) {
					return $ok([], $doc);
				}
				$ch = ['op' => $c['op'], 'before' => ['paid' => (bool)($doc['paid'] ?? false), 'paidAt' => $doc['paidAt'] ?? null],
					'after' => ['paid' => $to, 'paidAt' => $to ? ($L['today'] ?? null) : null]];
				$doc['paid'] = $to;
				$doc['paidAt'] = $ch['after']['paidAt'];
				return $ok([$ch], $doc);
			case 'move':
				$path = (string)($doc['path'] ?? '');
				if ($path === '' || $status === 'deleted') {
					return ['error' => ['no_file', 'the document has no file to move']];
				}
				$name = basename($path);
				$root = rtrim((string)$L['archiveRoot'], '/');
				$to = $root . '/' . $c['folder'] . '/' . $name;
				if (mb_strtolower($to) === mb_strtolower($path)) {
					return $ok([], $doc);
				}
				$renamed = false;
				if ($isTaken($to)) {
					$dir = $root . '/' . $c['folder'];
					$name = Pattern::unique($name, fn ($n) => $isTaken($dir . '/' . $n));
					$to = $dir . '/' . $name;
					$renamed = true;
				}
				if (strlen($to) > $L['maxPathLen']) {
					return ['error' => ['path_too_long', 'the target path is too long']];
				}
				$ch = ['op' => 'move', 'from' => $path, 'to' => $to, 'fileId' => $doc['fileId'] ?? null] + ($renamed ? ['renamed' => true] : []);
				$doc['path'] = $to;
				$doc['name'] = $name;
				return $ok([$ch], $doc);
			case 'reprocess':
				if (in_array($status, ['processing', 'deleted'], true) || ($doc['fileId'] ?? 0) <= 0) {
					return ['error' => ['not_reprocessable', 'the document cannot be reprocessed now']];
				}
				return $ok([['op' => 'reprocess']], $doc);
			case 'delete':
				return $ok([['op' => 'delete', 'path' => $doc['path'] ?? null, 'name' => $doc['name'] ?? null]], $doc);
		}
		return ['error' => ['unknown_op', 'unknown operation']];
	}

	/** log entries (UndoPlanner vocabulary) for one change; irreversible ops yield none */
	private static function entriesOf(int $id, array $doc, array $ch, array $L): array {
		switch ($ch['op']) {
			case 'tag_add':
				return [['op' => 'tag', 'docId' => $id, 'tag' => $ch['tag']]];
			case 'tag_remove':
				return [['op' => 'untag', 'docId' => $id, 'tag' => $ch['tag']]];
			case 'set_type':
				return [['op' => 'fields', 'docId' => $id, 'before' => ['type' => $ch['before']], 'after' => ['type' => $ch['after']]]];
			case 'set_correspondent':
				return [['op' => 'fields', 'docId' => $id, 'before' => ['correspondent' => $ch['before']], 'after' => ['correspondent' => $ch['after']]]];
			case 'set_subcategory':
				return [['op' => 'fields', 'docId' => $id, 'before' => ['subcategory' => $ch['before']], 'after' => ['subcategory' => $ch['after']]]];
			case 'mark_paid':
			case 'mark_unpaid':
				return [['op' => 'fields', 'docId' => $id, 'before' => $ch['before'], 'after' => $ch['after']]];
			case 'move':
				return [['op' => 'move', 'docId' => $id, 'fileId' => $ch['fileId'], 'from' => $ch['from'], 'to' => $ch['to']]];
		}
		return [];
	}

	private static function mutate(array $d, array $ch): array {
		switch ($ch['op']) {
			case 'tag_add':
				$d['tags'] = self::withTag($d['tags'] ?? [], $ch['tag']);
				break;
			case 'tag_remove':
				$d['tags'] = self::withoutTag($d['tags'] ?? [], $ch['tag']);
				break;
			case 'set_type':
				$d['type'] = $ch['after'];
				break;
			case 'set_correspondent':
				$d['correspondent'] = $ch['after'];
				break;
			case 'set_subcategory':
				$d['subcategory'] = $ch['after'];
				break;
			case 'mark_paid':
			case 'mark_unpaid':
				$d = array_merge($d, $ch['after']);
				break;
			case 'move':
				$d['path'] = $ch['to'];
				$d['name'] = basename($ch['to']);
				break;
		}
		return $d;
	}

	private static function hasTag(array $tags, string $t): bool {
		return self::realTag($tags, $t) !== null;
	}

	private static function realTag(array $tags, string $t): ?string {
		$k = Text::lower($t);
		foreach ($tags as $x) {
			if (Text::lower((string)$x) === $k) {
				return (string)$x;
			}
		}
		return null;
	}

	/** @return list<string> */
	private static function withTag(array $tags, string $t): array {
		return self::hasTag($tags, $t) ? array_values($tags) : [...array_values($tags), $t];
	}

	/** @return list<string> */
	private static function withoutTag(array $tags, string $t): array {
		$k = Text::lower($t);
		return array_values(array_filter($tags, static fn ($x) => Text::lower((string)$x) !== $k));
	}
}
