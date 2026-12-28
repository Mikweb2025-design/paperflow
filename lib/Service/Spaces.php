<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Service;

use OCA\Paperflow\Db\SpaceStore;
use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\SpaceRules;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\IConfig;
use OCP\Constants;
use OCP\Files\Folder;
use OCP\Files\NotFoundException;
use OCP\IUserManager;
use OCP\Share\IManager;
use OCP\Share\IShare;

/**
 * Shared spaces (issue #30). A space is a folder of its owner (Paperflow/Spaces/<name>), shared to the members with
 * Nextcloud's own sharing: there is one copy of each file. The documents stay records of the owner; a member works on
 * them "as the owner", and only through actor(), which checks the membership on every request.
 */
class Spaces {
	public const FOLDER = 'Paperflow/Spaces';

	public function __construct(
		private SpaceStore $spaces,
		private Store $store,
		private Settings $settings,
		private Processor $processor,
		private IManager $shares,
		private IUserManager $users,
		private ITimeFactory $time,
		private IConfig $config,
	) {
	}

	// ---- access -------------------------------------------------------------------------------------------------

	/** the administrator switch (Settings, "Shared spaces"): off hides spaces from members and blocks changes */
	public function enabled(): bool {
		return $this->settings->spacesEnabled();
	}

	/** whose data a request for document $docId works on @throws NotFoundException when the user may not */
	public function actor(string $me, int $docId, bool $write = false): string {
		$doc = $this->store->docOwner($docId);
		$space = $doc !== null && $doc['uid'] !== $me && $doc['spaceId'] !== null ? $this->spaces->get($doc['spaceId']) : null;
		$role = $space === null || !$this->enabled() ? null : ($this->spaces->memberships($me)[$space['id']] ?? null);
		return SpaceRules::actor($me, $doc, $space, $role, $write) ?? throw new NotFoundException('doc');
	}

	/** everyone who may see a space's documents: the owner first, then the members (phase 3: reminders reach all of them) @return list<string> */
	public function recipients(int $spaceId): array {
		$s = $this->spaces->get($spaceId);
		if ($s === null) {
			return [];
		}
		return array_values(array_unique(array_merge([$s['owner']], array_column($this->spaces->members($spaceId), 'uid'))));
	}

	/** the same for an entry of the history (undo) */
	public function logActor(string $me, int $logId): string {
		if ($this->store->getLog($me, $logId) !== null) {
			return $me;
		}
		$docId = $this->store->logDocId($logId);
		if ($docId === null || $docId <= 0) {
			throw new NotFoundException('log');
		}
		return $this->actor($me, $docId, true);
	}

	/** documents of other people's spaces the user may see @return list<array> */
	public function sharedDocs(string $me, array $filter = [], int $limit = 1000): array {
		if (!$this->enabled()) {
			return [];
		}
		$roles = $this->spaces->memberships($me);
		$docs = $this->store->spaceDocs($me, array_keys($roles), $filter, $limit);
		return array_map(static fn (array $d): array => $d + ['shared' => true, 'readOnly' => ($roles[$d['spaceId']] ?? '') !== SpaceRules::EDITOR], $docs);
	}

	/** the caller's own documents plus the shared ones, newest first like Store::docs @return list<array> */
	public function withShared(string $me, array $own, array $filter = [], int $limit = 1000): array {
		$shared = $this->sharedDocs($me, $filter, $limit);
		if ($shared === []) {
			return $own;
		}
		$all = array_merge($own, $shared);
		usort($all, static fn (array $a, array $b): int => [(string)$b['date'], $b['id']] <=> [(string)$a['date'], $a['id']]);
		return array_slice($all, 0, $limit);
	}

	/** where a member sees a file of the owner (their mount of the shared folder), or null */
	public function pathFor(string $uid, int $fileId): ?string {
		$node = $this->processor->nodeById($uid, $fileId);
		return $node === null ? null : $this->processor->userFolder($uid)->getRelativePath($node->getPath());
	}

	// ---- the list -----------------------------------------------------------------------------------------------

	/** every space the user owns or was invited to @return list<array> */
	public function list(string $me): array {
		if (!$this->enabled()) {
			return [];
		}
		$out = [];
		foreach ($this->spaces->owned($me) as $s) {
			$out[] = $this->describe($me, $s, SpaceRules::EDITOR);
		}
		foreach ($this->spaces->memberships($me) as $id => $role) {
			$s = $this->spaces->get($id);
			if ($s !== null) {
				$out[] = $this->describe($me, $s, $role);
			}
		}
		return $out;
	}

	private function name(string $uid): string {
		return $this->users->get($uid)?->getDisplayName() ?? $uid;
	}

	private function describe(string $me, array $s, string $role): array {
		$mine = $s['owner'] === $me;
		$path = null;
		try {
			$folder = $this->processor->userFolder($s['owner'])->get($s['folder']);
			$path = $mine ? '/' . $s['folder'] : $this->pathFor($me, (int)$folder->getId());
		} catch (NotFoundException) {
		}
		return [
			'id' => $s['id'], 'name' => $s['name'], 'mine' => $mine, 'role' => $role, 'owner' => $s['owner'], 'ownerName' => $this->name($s['owner']),
			// null: the folder is not (or not yet) visible to this user, e.g. the share was not accepted
			'folder' => $path, 'inbox' => $path === null ? null : ltrim($path, '/') . '/Inbox',
			'members' => array_map(fn (array $m): array => $m + ['name' => $this->name($m['uid'])], $this->spaces->members($s['id'])),
		];
	}

	// ---- changes (owner only) -----------------------------------------------------------------------------------

	private function mine(string $me, int $id): array {
		$s = $this->spaces->get($id);
		if ($s === null || $s['owner'] !== $me) {
			throw new NotFoundException('space');
		}
		return $s;
	}

	/** @return int the id of the new space */
	public function create(string $me, string $name): int {
		if (!$this->enabled()) {
			throw new \InvalidArgumentException('disabled');
		}
		$name = trim(mb_substr(Pattern::segment($name), 0, 64));
		if ($name === '') {
			throw new \InvalidArgumentException('name');
		}
		$owned = $this->spaces->owned($me);
		if (count($owned) >= SpaceRules::MAX_SPACES) {
			throw new \InvalidArgumentException('too_many_spaces');
		}
		foreach ($owned as $s) {
			if (mb_strtolower($s['name']) === mb_strtolower($name)) {
				throw new \InvalidArgumentException('name_taken');
			}
		}
		$parent = $this->processor->ensureFolder($me, self::FOLDER);
		$dir = Pattern::unique($name, fn ($n) => $parent->nodeExists($n));
		$folder = self::FOLDER . '/' . $dir;
		$this->processor->ensureFolder($me, $folder . '/Inbox');
		$id = $this->spaces->add($me, $name, $folder, $this->time->getTime());
		$this->remember($me, $id, $folder);
		return $id;
	}

	private function remember(string $owner, int $id, ?string $folder): void {
		$all = $this->settings->spaceFolders($owner);
		if ($folder === null) {
			unset($all[$id]);
		} else {
			$all[$id] = $folder;
		}
		$this->settings->setJson($owner, 'space_folders', $all);
	}

	/** invites a user (user name) or changes their role */
	public function setMember(string $me, int $id, string $user, string $role): void {
		if (!$this->enabled()) {
			throw new \InvalidArgumentException('disabled');
		}
		$s = $this->mine($me, $id);
		if (!in_array($role, [SpaceRules::EDITOR, SpaceRules::VIEWER], true)) {
			throw new \InvalidArgumentException('role');
		}
		$u = $this->users->get(trim($user));
		if ($u === null || $u->getUID() === $me || !$this->settings->allowed($u->getUID())) {
			throw new \InvalidArgumentException('user');
		}
		$uid = $u->getUID();
		$members = array_column($this->spaces->members($id), 'uid');
		if (!in_array($uid, $members, true) && count($members) >= SpaceRules::MAX_MEMBERS) {
			throw new \InvalidArgumentException('too_many');
		}
		$this->share($s, $uid, $role);
		$this->spaces->setMember($id, $uid, $role, $this->time->getTime());
	}

	/** the owner removes a member, or a member leaves */
	public function removeMember(string $me, int $id, string $user): void {
		$s = $this->spaces->get($id);
		if ($s === null || ($s['owner'] !== $me && ($user !== $me || !isset($this->spaces->memberships($me)[$id])))) {
			throw new NotFoundException('space');
		}
		$this->unshare($s, $user);
		$this->spaces->removeMember($id, $user);
	}

	/** the documents become personal documents of the owner again; files are kept */
	public function delete(string $me, int $id): void {
		if (!$this->enabled()) {
			throw new \InvalidArgumentException('disabled');
		}
		$s = $this->mine($me, $id);
		foreach ($this->store->docs($me, ['status' => ['filed', 'review', 'error', 'ignored', 'processing']], 100000) as $d) {
			if ($d['spaceId'] !== $id) {
				continue;
			}
			if (in_array($d['status'], ['filed', 'review', 'error'], true)) {
				try {
					$this->processor->setSpace($me, $d['id'], null);
					continue;
				} catch (NotFoundException) {
					// the file is gone: only the record is changed below
				}
			}
			$this->store->updateDoc($me, $d['id'], ['spaceId' => null]);
		}
		foreach ($this->spaces->members($id) as $m) {
			$this->unshare($s, $m['uid']);
		}
		$this->spaces->delete($id);
		$this->remember($me, $id, null);
		$this->removeEmpty($me, $s['folder']);
	}

	/** removes the folder of a deleted space as long as nothing lies in it */
	private function removeEmpty(string $uid, string $folder): void {
		try {
			$node = $this->processor->userFolder($uid)->get($folder);
			if (!$node instanceof Folder) {
				return;
			}
			if ($this->isEmpty($node)) {
				$node->delete();
			}
		} catch (\Throwable) {
		}
	}

	private function isEmpty(Folder $f): bool {
		foreach ($f->getDirectoryListing() as $n) {
			if (!$n instanceof Folder || !$this->isEmpty($n)) {
				return false;
			}
		}
		return true;
	}

	// ---- Nextcloud sharing --------------------------------------------------------------------------------------

	/** @return list<IShare> the user shares of the space folder to this member */
	private function sharesTo(array $space, string $member): array {
		try {
			$node = $this->processor->userFolder($space['owner'])->get($space['folder']);
		} catch (NotFoundException) {
			return [];
		}
		return array_values(array_filter($this->shares->getSharesBy($space['owner'], IShare::TYPE_USER, $node, false, -1), static fn (IShare $s): bool => $s->getSharedWith() === $member));
	}

	private function share(array $space, string $member, string $role): void {
		$rights = $role === SpaceRules::EDITOR ? Constants::PERMISSION_READ | Constants::PERMISSION_UPDATE | Constants::PERMISSION_CREATE : Constants::PERMISSION_READ;
		$existing = $this->sharesTo($space, $member);
		try {
			if ($existing !== []) {
				$existing[0]->setPermissions($rights);
				$this->shares->updateShare($existing[0]);
				$this->place($existing[0], $member);
				return;
			}
			$node = $this->processor->ensureFolder($space['owner'], $space['folder']);
			$share = $this->shares->newShare();
			$share->setNode($node)->setShareType(IShare::TYPE_USER)->setSharedWith($member)->setSharedBy($space['owner'])->setShareOwner($space['owner'])->setPermissions($rights);
			$share = $this->shares->createShare($share);
		} catch (\Throwable $e) {
			// e.g. the administrator limits sharing to groups: say so instead of adding a member who sees no files
			throw new \InvalidArgumentException('share_failed', 0, $e);
		}
		$this->place($share, $member);
	}

	/**
	 * Issue #39: Nextcloud puts a received share into the member's root (or their share folder). A space belongs to the same
	 * place for everybody, so it is moved to "Paperflow/Spaces" there too. A share the member has already moved stays.
	 */
	private function place(IShare $share, string $member): bool {
		try {
			$target = (string)$share->getTarget();
			$default = (string)$this->config->getUserValue($member, 'files_sharing', 'share_folder', $this->config->getSystemValueString('share_folder', '/'));
			if ($target === '' || trim(dirname($target), '/.') !== trim($default, '/.')) {
				return false;
			}
			$parent = $this->processor->ensureFolder($member, self::FOLDER);
			$name = Pattern::unique(basename($target), fn ($n) => $parent->nodeExists($n));
			$share->setTarget('/' . self::FOLDER . '/' . $name);
			$this->shares->moveShare($share, $member);
			return true;
		} catch (\Throwable) {
			return false; // the share works where it is; only the place differs
		}
	}

	/** moves the shares of every existing membership that still sit in the default place (run once after the update) @return int how many */
	public function placeAll(): int {
		$n = 0;
		foreach ($this->spaces->all() as $space) {
			foreach ($this->spaces->members($space['id']) as $m) {
				foreach ($this->sharesTo($space, $m['uid']) as $share) {
					$n += $this->place($share, $m['uid']) ? 1 : 0;
				}
			}
		}
		return $n;
	}

	private function unshare(array $space, string $member): void {
		foreach ($this->sharesTo($space, $member) as $share) {
			try {
				$this->shares->deleteShare($share);
			} catch (\Throwable) {
			}
		}
	}
}
