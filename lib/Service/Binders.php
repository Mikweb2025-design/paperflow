<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Domain\Binder;
use OCA\Paperflow\Domain\Recurrence;
use OCP\AppFramework\Utility\ITimeFactory;

/** Emergency binder: the Nextcloud side of lib/Domain/Binder.php. Computed fresh from the archive, only the user's own notes are stored. */
class Binders {
	public function __construct(private Settings $settings, private Insights $insights, private Processor $processor, private ITimeFactory $time) {
	}

	public function overview(string $uid): array {
		$today = $this->insights->today();
		$records = $this->insights->records($uid);
		$subs = Recurrence::analyze($records, $today);
		$own = array_values(array_filter((array)($this->processor->memory($uid)['ownIbans'] ?? []), 'is_string'));
		$notes = $this->settings->json($uid, 'binder_notes', []);
		$meta = $this->settings->json($uid, 'binder_meta', []);
		return Binder::compute($records, $subs, $own, $notes, $today) + ['lastPdf' => $meta['last'] ?? null];
	}

	public function saveNotes(string $uid, array $in): array {
		$notes = Binder::cleanNotes($in);
		$this->settings->setJson($uid, 'binder_notes', $notes);
		return $notes;
	}

	/** @return array{name:string,data:string,mime:string} */
	public function pdf(string $uid, string $lang): array {
		$lang = in_array($lang, ['de', 'it', 'en'], true) ? $lang : 'en';
		$b = $this->overview($uid);
		$date = $this->insights->today();
		$this->settings->setJson($uid, 'binder_meta', ['last' => $date, 'score' => $b['score']]);
		$base = ['de' => 'Notfallmappe', 'it' => 'Cartella-emergenza', 'en' => 'Emergency-binder'][$lang];
		return ['name' => $base . '-' . $date . '.pdf', 'data' => Binder::pdf($b, $lang, $date), 'mime' => 'application/pdf'];
	}
}
