# Phase 4 — Optional integrations

[PROGRESS.md](../../../PROGRESS.md) tracks status. [Technical specification §6](../../TECH-SPEC.md#6-phase-4-optional-integrations) defines P4-01 through P4-03. Tasks 02–06 cover P4-01 only.

After [D-04](../../decisions/storage-providers.md), run 08a and 08b offline. Build the Phase 5 desktop shell and native storage boundary before resuming 07c1–07f. Tasks 03–06 are deferred by request even if the Chrome activation issue is resolved. Do not resume the companion automatically.

## Task 01 — Plan Phase 4

Original scope, now deferred. Limit the Explorer workflow to selecting one local CBZ in Windows Explorer and opening it offline in Panel Verse. Keep ordinary Chrome installation independent of desktop components. Leave CBR, PDF and multi-select outside the first trial. Phase 3 benchmarks, acceptance and release remain deferred.

## Task 02 — Evaluate Windows Explorer opening

- [ ] Trace toolbar launch in `src/extension/action.ts`, startup in `src/app/App.tsx` and file access in `src/app/open-book.ts` and `src/lib/files/source.ts`. Record the storage-only permission baseline from `public/manifest.json`.
- [ ] Check current Microsoft and Chrome documentation. Compare a direct file association with an optional local companion. For each, explain how Explorer starts the reader, selects the correct profile and grants access to the selected bytes. Identify limitations when Chrome is closed, running or missing the extension.
- [ ] Test uncertain launch behavior in an isolated Windows profile with a disposable CBZ. Record Windows and Chrome versions, commands, observations and cleanup. Distinguish opening a tab from actually reading the selected file.
- [ ] Write `docs/decisions/explorer.md` with evidence, supported versions, required permissions, installation and removal, file lifetime, failure modes and proposed files and tests for Task 03.

Proceed only if a local approach can open the selected file read-only without a server, network access, arbitrary path access from web pages or mandatory changes for ordinary extension users. If neither works, document the blocker and pause P4-01. Preserve the existing picker and drag-and-drop workflows.

## Task 03 — Prototype offline CBZ opening

- [ ] Use the chosen approach in an isolated prototype. Test a generated archive named `Panel Verse 漫画 01.cbz` in a folder with spaces. Verify its distinctive first page with Chrome closed and running.
- [ ] Validate requests and limit access to the selected file. Reject malformed requests, unsupported formats, missing files and unreadable archives. Clean up temporary resources on success, cancellation and failure.
- [ ] Record reproducible steps in `tests/manual.md`. Continue only after both launch cases work offline without altering the original.

## Task 04 — Integrate with reader sessions and recovery

- [ ] Add regression tests beside `src/app/open-book.test.ts` and the app startup tests before integrating. An explicit launch takes precedence over automatic resume. Ordinary launches retain current behavior.
- [ ] Reuse the existing source and catalog logic. Restore progress only for a verified match. Test same-name files in different directories, repeated requests and two rapid launches. Prevent stale results from replacing the latest selection.
- [ ] Verify failed opens preserve prior progress and offer recovery through the picker. Document whether access survives restart and test reconnection when it expires.

## Task 05 — Package installation and removal

- [ ] Document supported versions and optional per-user setup in `README.md`. Register an Open with choice without replacing the user's default. Explain any additional permissions and how to disable the integration.
- [ ] Test install, reinstall and uninstall in a disposable account. Remove only integration-owned entries and files. Verify other associations, original archives, library records and preferences survive.

## Task 06 — Verify Windows and Chrome acceptance

- [ ] Run lint, tests, build and the offline audit. Check the ordinary extension still works without the integration and retains its permission baseline.
- [ ] On every supported Windows version, disconnect networking, right-click the sample CBZ, choose Panel Verse and verify the expected page. Repeat with Chrome running, after saving progress and after moving the file. Include failure, repeated-launch and removal cases from Tasks 03–05.
- [ ] Record versions, results, source file checksums before and after, and outstanding limitations in `tests/manual.md`. Update the tracker and Unreleased notes for delivered features. This check does not complete Phase 3 acceptance or authorize a release.

## Task 07 — Storage providers and Google Drive (P4-02)

Start with the local provider. Google Drive is the first planned remote provider. The first usable milestone ends at 07d when a user can browse authorized comics and read one without a manual download. Importing a book does not enable synchronization. Keep the existing extension fully offline with its storage-only manifest and package audit. Target the optional Electron adapter for Drive. No account, credentials or live transfers are needed for 07a–07b.

### 07a — Define and test the storage contract

- [x] Add src/lib/providers/contract.ts and contract.test.ts. Define an opaque source reference scoped to provider, account and item, with revision stored separately. Expose metadata, cancellable read and optional listing or reconnect capabilities. Return a File to the existing format pipeline. Keep decoding, reading position and UI out of providers.
- [x] Run a fake provider against same-name items, two accounts with identical item IDs, rename, changed revision, missing item, denied access, offline, cancellation and late results. Confirm unsupported capabilities never appear as actions. No vendor SDK or platform globals in shared types.

- [x] Map browser dependencies before extracting code. Normalize provider errors into actionable states. Allow optional paginated listing, change cursors, streamed reads and byte ranges with an exclusive end. Keep write access separate. Test capability fallback and cancellation midway through a stream. Adapt complete downloads to File at the existing PageSource boundary.

Browser dependencies for 07b are the picker, drop input, handles and permission checks in src/lib/files/source.ts, automatic restore in src/app/open-book.ts, selection and deduplication in src/features/library/api/import.ts and persisted handles in src/lib/storage/catalog.ts. Keep these local. The bridge in src/lib/providers/file.ts supplies a complete File to openPageSource in src/lib/pages/source.ts. Format workers remain downstream.

### 07b — Adapt local storage without losing library state

- [x] Wrap src/lib/files/source.ts in a local adapter. Route src/app/open-book.ts and src/features/library/api/import.ts through it. Keep raw handles local. Preserve existing bookId keys in src/lib/storage/catalog.ts and support records without provider fields.
- [x] Test upgrading an existing library, drop, folder rescan, Locate, permission recovery, resume and bookmarks for CBZ, CBR and PDF. Verify no duplicate records, original writes, new permissions or network traffic. Run lint, tests and the audited build.

The local adapter binds one File snapshot per open. Existing books keep their catalog IDs. Temporary references for new selections never enter IndexedDB. Verify in Chrome by reloading the extension with a populated library, reopening a bookmarked comic, rescanning its folder and using Locate after moving the file. Check that only one entry remains and its position and bookmarks survive.

### 07c — Decide the connected package and access model

- [x] Record D-04 in docs/decisions/storage-providers.md. Compare a separate connected extension with a desktop-only adapter. Verify current provider selection, authorization, revocation, download limits and packaging constraints against official documentation. Specify endpoint allowlist, minimum grants and where credentials live. Reject broad account access for selected-file import.
- [x] Demonstrate the flow with a simulated account first. Document what leaves the device, how long copies persist, and how users remove them. Resolve the package and consent decision before live integration. If the browser cannot support the flow, carry the adapter to desktop and continue offline sync tests.

### 07c1 — Connect Drive in the approved package

- [ ] Follow D-04 in Electron. Configure a dedicated Google Cloud project, Drive API, consent screen and desktop client. Verify system-browser selection with drive.file alone, PKCE and a loopback callback. Confirm only chosen roots and descendants enter the index. Use separate same-account drive.readonly consent for full folder scans. No sync.
- [x] Add provider settings with account identity, connect, reconnect and disconnect. Initiate interactive login only from a user action. Test silent renewal, cancellation, revoked grants and account changes without repeated prompts or credential logging.

The [setup guide](../../../README.md#google-drive-setup-for-electron) covers the client and consent screen. The [account tests](../../../desktop/drive.test.mjs) and Electron probe use simulated Google responses. Live verification remains open.

### 07c2 — Browse authorized metadata before downloading

- [x] Implement GoogleDriveProvider. Page through locally accepted IDs and fetch individual metadata under D-04, filter supported formats and index metadata in IndexedDB by account and stable item ID. Offer recursive root selection only where access to descendants is verified. Otherwise list explicitly selected items. Reuse search, sort and filters. Show local, Drive and offline availability.
- [x] Start from the saved index. Review allowlist changes before using Drive Changes for incremental refresh. Commit cursors with changes, recover invalid cursors by rescanning authorized items and handle rename, removal and revision changes without deleting history. Load covers lazily from available thumbnails or already downloaded bytes.
- [x] Test multiple pages, interrupted scans and duplicate names. Verify browsing a large index downloads zero comic archives and exposes no other account's records.

The scoped index uses full selection rescans. A rejected page token restarts once. No Drive Changes cursor is used. See 07d1 for cover and download indicators. A populated folder exposed only one comic in live testing. Optional full folder scans now use a separate read-only grant after root selection. Verify with a live populated folder. See [D-04](../../decisions/storage-providers.md).

### 07d — Open a Drive comic directly and verify offline access

- [x] Opening a selected item starts a cancellable full-file transfer inside the app. Stream to temporary storage and reuse the existing CBZ, CBR and PDF workers. Verify navigation, zoom, shortcuts and local resume without a manual save step. Distinguish temporary reads from explicit offline copies.

- [x] Show account, selected items, size, local space, progress, cancel and retry. Download only on explicit selection. Stage a bounded local copy, validate it through the existing decoder, then publish the catalog entry. Clean partial data after interruption. Retain the previous readable copy until replacement succeeds.
- [x] Test quota exhaustion, corrupt content, duplicate selection, revoked access, account switching and remote revision changes. Never silently replace a changed edition. Disconnect cancels work and clears credentials. Keep explicitly saved offline copies until removed. Clear unpinned account cache on disconnect. Removing a local copy must leave the remote original untouched.
- [x] In the connected build, import one supported comic, restart offline and resume. Disconnect and repeat. Verify no reading state was uploaded. Record results in tests/manual.md and recheck the ordinary extension independently.

Verified with simulated Google responses in a disposable Electron profile. See [07d evidence and live checks](../../../tests/manual.md#phase-4-task-07d--drive-reading-in-electron). Storage tests simulate insufficient quota. Real Google media, physical disk exhaustion and storage recovery still need field verification.

### 07d1 — Drive library browsing and return navigation

- [x] Show per-edition reading status, saved page, progress, favorites and offline availability in grid and list views.
- [x] Restore search, filters, order, layout, visible batch and scroll position on return. Focus the opened card if it still matches.
- [x] Fetch visible thumbnails under D-04, reuse decoded first pages and local offline covers. Clear disposable previews on account or selection change.

### 07e — Manage persistent offline storage

- [ ] Evaluate main-process app-private storage for archive bytes with IndexedDB tracking revision, size, last use and pin state. Show usage, configurable limits, Make available offline and Remove download. Evict least recently used unpinned, inactive items first. If protected items fill the budget, explain the space needed before starting another transfer.
- [ ] Reconcile partial files and orphaned records after restart. Test cold offline opens without Drive requests, cache clearing, changed editions and storage exhaustion. Never treat a partial archive as offline ready.

### 07f — Adapt prefetch to remote reading

- [ ] Extend the existing reader cache in src/features/reader/utils/cache.ts. Prioritize visible pages, adjust lookahead to throughput and memory, and cancel stale requests on jumps. For full-file reads, preload decoded pages locally.
- [ ] Offer separately enabled next-issue downloads only for an unambiguous authorized successor. Respect offline, metered network and storage limits. Compare waits, wasted bytes and cache hits with prefetch disabled. Test fast book switches and cancellation.

### 07g — Optional CBZ range experiment

- [ ] Run after the full-file baseline only if explicitly prioritized. Do not block Task 08. Verify partial response status, returned offsets, length and stable revision. Use the ZIP directory to fetch individual pages and cache by revision. Test ZIP64, data descriptors, malformed entries, ignored ranges and mid-read changes.
- [ ] Discard inconsistent chunks. Fall back to a validated complete transfer for unsupported cases. Keep CBR and PDF on the full-file path. Enable only where measurements show a first-page benefit over full download without excessive requests.

## Task 08 — Optional reading-state sync (P4-03)

### 08a — Identity and data scope

- [x] After 07a, define a versioned record containing an opaque sync book ID, edition, operation ID, base revision and either position with explicit completion or a bookmark change. Keep a device-local map to bookId. Match a verified provider item and edition or require explicit pairing for local copies. Quarantine ambiguous and unknown editions.
- [x] Test serialization against an allowlist. Exclude archives, covers, names, paths, handles, access tokens, preferences and statistics. Keep folder refresh independent. Reading a cloud file never grants permission to write sync data.

Version 1 in [record.ts](../../../src/lib/sync/record.ts) uses random UUIDs for book, edition, operation and bookmark IDs. Share the same identity when pairing devices. A different edition gets a fresh edition ID. Start base revisions at zero and retry the original serialized operation. Position uses a zero-based index, offset from 0 to 1 and a required completion flag. Bookmark put and delete share a stable ID. A delete carries no page.

[pairing.ts](../../../src/lib/sync/pairing.ts) stores bindings in a device-only IndexedDB database named panel-verse-sync. Provider evidence must come from a trusted adapter. Local size and modification time only detect changes after confirmation. They cannot prove identity. Reconfirm after replacing or relinking a file, including replacements that preserve metadata. Never infer pairing from the folder scanner. The queue in 08b must retain quarantined operations without applying them, check current bindings again before delivery and keep bookmark IDs stable across retries. Pairing alone grants no network access.

### 08b — Reconcile offline edits using two simulated devices

- [x] Save edits locally with a durable pending queue. Use revision checks, bounded retry and idempotent operation IDs. Preserve intentional backward reading. On divergent positions or completion, show both choices and keep both until resolved.
- [x] Merge independent bookmarks by stable ID. Record deletions so stale devices cannot restore them. Surface concurrent edit/delete conflicts. Test reconnect in both orders, duplicate delivery, interrupted writes, clock skew and an outdated client. Require convergence after resolution with no lost edits.

[Reconciliation](../../../src/lib/sync/reconcile.ts) stores the local edit and its pending operation together. Each bookmark ID and the reading position have independent revision sequences. Identical values converge automatically. A stale divergent edit stops only its own sequence. The [chooser](../../../src/features/sync/ConflictChoice.tsx) presents both values. A local choice creates a fresh operation against the reviewed revision. A remote choice drops only that field's queued edits.

Run `npm run test:run -- src/lib/sync src/features/sync`. The simulated authority retains full in-memory history including deletion receipts. Three attempts bound interrupted exchanges. Before live use, 08c must address retention, safe history compaction, account isolation, retry delay, consent and wiring the chooser and stable bookmark IDs into the reader.

### 08c — Choose remote state storage and verify consent

- [ ] Evaluate a private provider data store independently of comic access. Require version checks or equivalent conflict protection. Document retention, deletion and recovery before enabling writes. Use a separate opt-in showing account, fields and pending changes.
- [ ] Show last success, pending changes, conflicts, offline state and retry. Disabling sync stops transfers and retains local state. Disconnect isolates each account's queue. Confirm remote deletion separately and invalidate old sync generations to prevent re-upload.
- [ ] In two disposable profiles pair a book, edit offline, reconnect, resolve conflicts and restart both. Verify equal state, no archive uploads, no silent sign-in after revocation and continued local reading after disabling sync. Record evidence in tests/manual.md.

- [ ] Offer Sync now and automatic sync while active. Test interrupted schema migration, unknown versions and recovery from a last-good snapshot. Evaluate Drive app data separately from file access. Keep preference sync outside the initial schema pending a separate field allowlist and consent.

### 08d — Unify verified locations in the library

- [ ] Let one logical issue reference multiple locations. Suggest duplicate matches and require confirmation for uncertain editions. Prefer a verified readable local or pinned copy. Show the chosen source and allow unlinking one location without losing progress, bookmarks or other copies.
- [ ] Test offline fallback, conflicting editions and removal of one location. Profile large mixed libraries before adding virtualization. Preserve keyboard focus and scroll position.

## Checks before each connected release

- [ ] Persist job checkpoints outside the renderer. Simulate process termination, desktop restart, slow networks, concurrent downloads and rate limits. Bound retries with exponential backoff and jitter for transient failures. Stop on revocation or cancellation. Verify no duplicate commits.
- [ ] Add automated provider and browser tests. Record first-page latency, peak memory, bytes transferred and cache hits for cold and warm reads. Audit permissions, CSP, account isolation, privacy disclosures and distribution requirements. Keep offline build verification independent of these checks and of deferred Phase 3 acceptance.

## Future Phase 5 — Electron desktop adaptation

Steps 1 and 2 passed the [offline desktop probe](../../../tests/desktop-probe.mjs) on Windows. Resume 07c1 next. Desktop depends on the local contract and can proceed without a live cloud provider. Keep the Chrome extension independently buildable.

1. **Desktop shell.** Reuse React, library, page sources and sync logic. Isolate preferences, file selection and storage behind platform adapters. Package local assets and workers. Test offline launch and all three formats without Chrome APIs.
2. **Native storage.** Keep file access in the main process. Expose narrowly scoped operations through an isolated preload bridge to a sandboxed renderer. Validate callers and opaque file references. Test rejected arbitrary paths, cancellation, moved files and restart.
3. **Migration.** Preview a versioned local metadata export and import. Exclude credentials and browser handles. Relink originals with confirmation, preserve IDs and verify rollback with duplicates and missing files. Leave the Chrome library intact.
4. **Windows packaging.** Test installation, upgrade and removal. Reconsider Explorer opening as a native desktop association only when reprioritized. Reuse the Unicode, repeated-launch and original-integrity checks from Tasks 03–06 without depending on Chrome profile activation.
5. **Desktop portability.** Isolate browser sign-in, credential storage, cache and background jobs behind platform adapters. Evaluate system-browser authorization and OS credential storage. After Windows, run offline open, restart, migration and disconnect checks on macOS and Linux before claiming support.
6. **Additional providers.** Evaluate OneDrive and WebDAV/NAS independently against the same contract suite. Prove listing, read, cancellation, revision handling and fallback with unavailable capabilities. These are candidates, independent of desktop delivery.
