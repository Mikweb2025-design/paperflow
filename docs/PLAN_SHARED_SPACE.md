# Plan: shared space between Nextcloud users (issue #30)

Request: two people (partner, family) share documents and archive. A scan by one appears for both with the same categories and details. Personal and shared documents stay separate, and Paperflow learns what belongs where.

Status: implemented. Phase 1 shipped in 0.29.0, phases 2 and 3 in 0.30.0. Decisions taken along the way: the
migration for rules/memory scope lives in the rule JSON (`spaceId`) and in the table `pf_space_memory`;
scope learning counts live in the owner's personal memory; learned routing only targets spaces the scanning user
owns (an explicit drop into a shared inbox always wins); the calendar entry of a shared document stays with the
owner while reminders reach every member; duplicate comparison across scopes runs as the owner and the mark is
hidden from anyone who cannot open the original.

## Starting point (0.27.0)

- `pf_docs`, `pf_text`, `pf_log`, `pf_rules`, `pf_memory`, `pf_reports`, case and mail tables are keyed by `uid`.
- `lib/Db/Store.php` filters every query by `uid` ("no cross-user reads"). About 25 methods, used by 23 files.
- Files live in the user folder (`Processor::ensureInbox`, `nodeById` through `getUserFolder($uid)`).
- ASN (archive number), rules, memory and calendar URIs are per user.

## Design

A **space** has one owner and a few members. A document keeps one `uid` (the owner of the file and of the processing context) and gets a nullable `space_id` (`NULL` = personal). No copies: one file, one row.

- Files of a space live in the owner's `Paperflow/Spaces/<name>/` folder, shared with the members through native Nextcloud shares (OCP\Share). No dependency on Group Folders.
- Visibility rule, in one place: a user sees documents where `uid = me AND space_id IS NULL`, or `space_id` is in the spaces they belong to.
- Roles: `editor` (default) and `viewer`. Only the owner manages members and deletes the space.
- Limits for v1: one owner per space, up to 5 members, no groups.

## Phase 1: shared space MVP (0.28.0)

1. **Migration `Version0010`:** tables `pf_spaces` (id, name, owner, created) and `pf_space_members` (space_id, uid, role, added). Column `space_id` (nullable, indexed) on `pf_docs`, `pf_rules`, `pf_memory`. Existing rows stay `NULL`.
2. **`Spaces` service:** create, rename, delete, add/remove member, list spaces of a user, `canRead/canWrite(uid, spaceId)`. Creates and shares the folder, and repairs the share if it disappeared.
3. **`Store` scoping:** replace the `uid = ?` filter with one `visible($uid)` clause in `docs`, `getDoc`, `byFileId`, `search`, `texts`, `getText`, `countType`, `docIds`, `fileRefs`, `warrantiesEnding`, `dueForReminder`, logs and reports. Writes (`updateDoc`, `deleteDoc`, `setText`) check `canWrite`. `asnOwner` and `maxAsn` work per scope.
4. **Processing:** `ProcessJob` / `InboxJob` process the shared inbox `Paperflow/Spaces/<name>/Inbox` as the owner. `nodeById` resolves file ids through the viewing user, so shared mounts work for members.
5. **Scan and upload:** destination picker (Personal / a space). `ScanController` and the standalone scanner pass `spaceId`. Access check on every request.
6. **UI** (follow `docs/UI_STANDARD.md`): scope filter (All / Personal / Shared), badge on shared documents, "Move to shared / personal" action, a "Spaces" panel to create a space and manage members. New translation keys.
7. **Lifecycle:** member leaves or is removed: loses access, documents stay in the space. Owner deleted (`purgeUser`): ask to transfer the space, otherwise refuse to purge shared documents. Space deleted: owner chooses between moving documents back to personal and deleting.
8. **Tests:** see below.

## Phase 2: learning personal vs shared

- `Learner` records, per sender and document type, how often documents ended up personal or shared (from manual "Move" and from review corrections).
- Auto: high confidence routes the document to the learned scope. Low confidence goes to the review queue with a suggested scope. Same threshold logic as `Autopilot`.
- Rules and memory per scope: space rules apply to the space, personal rules stay private. Rule actions may set the scope.
- Tests with synthetic documents: after N corrections, the next document of that sender gets the right suggestion.

## Phase 3: surroundings

- Due dates and warranty reminders go to every member who can see the document. Decide who owns the calendar entry (`cal_uri` is per user).
- Cases, Expenses, Insights and the tax package include shared documents with a scope filter.
- Duplicate detection across personal and shared (same `file_hash`).
- Audit trail: who changed what (`pf_log` gets the acting uid).
- Update `docs/PRIVACY.md`, README, CHANGELOG, store description. Optional admin switch to disable spaces.

## Risks

- A forgotten filter leaks documents to non-members. Mitigation: a single `visible()` helper, no raw `uid =` filters left in `Store`, and a test per public `Store` method.
- Access to the file depends on the Nextcloud share. If a member removes the share, previews break. Mitigation: `Spaces` checks and repairs it, and the UI shows a clear error.
- OCR and background jobs run as the owner. A document from a member must never be written to the member's own folder by mistake.
- Concurrent edits by two members: last write wins on fields, the log records both.

## Tests (required by AGENTS.md)

- PHP (`php tests/run.php`): visibility matrix (owner, editor, viewer, non-member, removed member) for every `Store` read and write; migration keeps existing data; ASN per scope; lifecycle (leave, remove, delete space, purge owner); `Spaces` share creation and repair.
- Frontend (`tests/frontend`): scope filter, destination picker, move action, spaces panel.
- Integration on a disposable Nextcloud with two users: scan as A, document visible to B with the same fields; B cannot see A's personal documents. Document the environment that actually ran.
- Gates: `bash bin/pack.sh dist` before the release.

## Release

0.29.0 after phase 1 passes all gates (in place of the planned 0.28.0, which 0.28.0 "What changed?" had taken);
0.30.0 after phases 2 and 3: version bump, CHANGELOG, push, GitHub Release, then update issue #30.
