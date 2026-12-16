<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Dashboard;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Amounts;
use OCA\Paperflow\Domain\Dates;
use OCA\Paperflow\Domain\CustomTypes;
use OCA\Paperflow\Notification\Notifier;
use OCA\Paperflow\Service\Settings;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Dashboard\IAPIWidgetV2;
use OCP\Dashboard\IButtonWidget;
use OCP\Dashboard\IIconWidget;
use OCP\Dashboard\Model\WidgetButton;
use OCP\Dashboard\Model\WidgetItem;
use OCP\Dashboard\Model\WidgetItems;
use OCP\IURLGenerator;

/** Dashboard widget "Due soon": the next payment and cancellation deadlines. No own JavaScript. */
class DueWidget implements IAPIWidgetV2, IButtonWidget, IIconWidget {
	private const T = ['en' => ['title' => 'Due soon', 'empty' => 'Nothing due in the next 60 days', 'open' => 'Open Paperflow', 'today' => 'today', 'in' => 'in %d days', 'ago' => '%d days overdue', 'review' => '%d documents to review'],
		'de' => ['title' => 'Bald fällig', 'empty' => 'In den nächsten 60 Tagen ist nichts fällig', 'open' => 'Paperflow öffnen', 'today' => 'heute', 'in' => 'in %d Tagen', 'ago' => 'seit %d Tagen überfällig', 'review' => '%d Dokumente zu prüfen'],
		'it' => ['title' => 'In scadenza', 'empty' => 'Nessuna scadenza nei prossimi 60 giorni', 'open' => 'Apri Paperflow', 'today' => 'oggi', 'in' => 'tra %d giorni', 'ago' => 'scaduto da %d giorni', 'review' => '%d documenti da controllare']];

	public function __construct(private IURLGenerator $urls, private Store $store, private Settings $settings, private ITimeFactory $time) {
	}

	public function getId(): string {
		return 'paperflow-due';
	}

	public function getTitle(): string {
		return 'Paperflow';
	}

	public function getOrder(): int {
		return 25;
	}

	public function getIconClass(): string {
		return 'icon-paperflow';
	}

	public function getIconUrl(): string {
		return $this->urls->getAbsoluteURL($this->urls->imagePath('paperflow', 'app-dark.svg'));
	}

	public function getUrl(): ?string {
		return $this->urls->linkToRouteAbsolute('paperflow.page.index');
	}

	public function load(): void {
	}

	public function getWidgetButtons(string $userId): array {
		$t = self::T[$this->settings->lang($userId)];
		return [new WidgetButton(WidgetButton::TYPE_MORE, $this->urls->linkToRouteAbsolute('paperflow.page.index') . '#overview', $t['open'])];
	}

	public function getItemsV2(string $userId, ?string $since = null, int $limit = 7): WidgetItems {
		$lang = $this->settings->lang($userId);
		$t = self::T[$lang];
		if (!$this->settings->allowed($userId)) {
			return new WidgetItems([], $t['empty']);
		}
		$today = date('Y-m-d', $this->time->getTime());
		$base = $this->urls->linkToRouteAbsolute('paperflow.page.index');
		$items = [];
		$review = count($this->store->docs($userId, ['status' => 'review'], 200));
		if ($review > 0) {
			$items[] = new WidgetItem(sprintf($t['review'], $review), '', $base . '#review', $this->urls->getAbsoluteURL($this->urls->imagePath('paperflow', 'review.svg')), 'review');
		}
		$docs = $this->store->docs($userId, ['status' => ['filed', 'review'], 'dueFrom' => Dates::addDays($today, -30), 'dueTo' => Dates::addDays($today, 60)], 100);
		$docs = array_values(array_filter($docs, fn ($d) => !$d['paid'] && empty($d['dupOf'])));
		usort($docs, fn ($a, $b) => strcmp((string)$a['due'], (string)$b['due']));
		foreach ($docs as $d) {
			$days = Dates::diffDays($today, (string)$d['due']);
			$when = $days === 0 ? $t['today'] : ($days > 0 ? sprintf($t['in'], $days) : sprintf($t['ago'], -$days));
			$title = ($d['correspondent'] ?: CustomTypes::label($d['type'], $this->settings->customTypes($userId), $lang)) . ($d['amount'] !== null ? ' · ' . Amounts::format($d['amount'], $lang) . ' ' . $d['currency'] : '');
			$level = $days < 0 ? 'overdue' : ($days <= 3 ? 'urgent' : ($days <= 14 ? 'soon' : 'later'));
			$items[] = new WidgetItem($title, Notifier::date((string)$d['due'], $lang) . ' · ' . $when, $base . '#doc/' . $d['id'],
				$this->urls->getAbsoluteURL($this->urls->imagePath('paperflow', 'due-' . $level . '.svg')), (string)$d['id']);
		}
		return new WidgetItems(array_slice($items, 0, max(1, $limit)), $t['empty']);
	}
}
