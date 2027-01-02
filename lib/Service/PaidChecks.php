<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Domain\DocTypes;
use OCA\Paperflow\Domain\PaidCheck;
use OCP\Files\NotFoundException;

/**
 * "Paid?": hands the browser the bills the user may see (own and shared) and keeps what the user confirms: date and amount of a
 * payment, in the paid fields of the document. The bank export never reaches the server.
 */
class PaidChecks {
	private const DOCS = 3000;
	private const TEXT = 12000;

	public function __construct(private Store $store, private SpaceStore $spaces, private Spaces $access, private Settings $settings, private Insights $insights, private Processor $processor) {
	}

	public function overview(string $me): array {
		$filter = ['status' => ['filed', 'review']];
		$docs = $this->access->withShared($me, $this->store->docs($me, $filter, self::DOCS), $filter, self::DOCS);
		$types = $this->settings->customTypes($me);
		$byOwner = [];
		$owners = [];
		$list = [];
		foreach ($docs as $d) {
			if (($d['amount'] ?? 0) <= 0 || !empty($d['dupOf'])) {
				continue;
			}
			$d = CustomTypes::annotate($d, $types);
			$d['base'] = DocTypes::baseType($d);
			if (!in_array($d['base'], PaidCheck::TYPES, true)) {
				continue;
			}
			$owner = empty($d['shared']) ? $me : ($owners[$d['spaceId']] ??= (string)($this->spaces->get($d['spaceId'])['owner'] ?? ''));
			if ($owner !== '') {
				$byOwner[$owner][] = $d['id'];
				$list[] = $d;
			}
		}
		$texts = [];
		foreach ($byOwner as $owner => $ids) {
			$texts += $this->store->texts((string)$owner, $ids, self::TEXT);
		}
		$bills = array_values(array_filter(array_map(static fn (array $d): ?array => PaidCheck::bill($d, $texts[$d['id']] ?? ''), $list)));
		return ['bills' => PaidCheck::foldReminders($bills), 'partial' => count($docs) >= self::DOCS, 'today' => $this->insights->today()];
	}

	/**
	 * keeps confirmed payments; all or nothing: one document the user may not change refuses the whole request
	 * @param mixed $items list of {docId, payments: [{date, amount, kind, of?}], ok?}
	 * @throws \InvalidArgumentException|NotFoundException
	 */
	public function save(string $me, mixed $items): array {
		if (!is_array($items) || $items === [] || count($items) > PaidCheck::MAX_ITEMS) {
			throw new \InvalidArgumentException('items');
		}
		$plan = [];
		foreach ($items as $it) {
			$id = is_array($it) && is_int($it['docId'] ?? null) ? $it['docId'] : 0;
			if ($id <= 0 || isset($plan[$id])) {
				throw new \InvalidArgumentException('items');
			}
			$owner = $this->access->actor($me, $id, true);
			$doc = $this->store->getDoc($owner, $id) ?? throw new NotFoundException('doc');
			if (($doc['amount'] ?? 0) <= 0) {
				throw new \InvalidArgumentException('items');
			}
			$plan[$id] = [$owner, $doc, PaidCheck::payments($it['payments'] ?? null), ($it['ok'] ?? false) === true];
		}
		$this->processor->setActor($me);
		$out = [];
		foreach ($plan as $id => [$owner, $doc, $new, $ok]) {
			$all = PaidCheck::merge(PaidCheck::stored($doc['paidTx']), $new);
			$ok = $ok || !empty($doc['paidTx']['ok']);
			$due = ($doc['dueKind'] ?? 'payment') === 'payment' ? $doc['due'] : null;
			$s = PaidCheck::settle((int)$doc['amount'], $all, $ok, $due);
			$this->processor->recordPayments($owner, $id, $s, $all, $ok);
			$out[] = ['docId' => $id, 'state' => $s['state'], 'paid' => $s['paid'] || ($s['state'] === 'short' && $doc['paid']), 'payments' => $all, 'late' => $s['late']];
		}
		return ['saved' => $out];
	}

	/** takes the confirmed payments off one bill; it is open again */
	public function forget(string $me, int $docId): array {
		$owner = $this->access->actor($me, $docId, true);
		$doc = $this->store->getDoc($owner, $docId) ?? throw new NotFoundException('doc');
		if (!is_array($doc['paidTx']['payments'] ?? null)) {
			throw new NotFoundException('payments');
		}
		$this->processor->setActor($me);
		$this->processor->recordPayments($owner, $docId, ['state' => '', 'paid' => false, 'paidAt' => null], [], false);
		return ['ok' => true];
	}
}
