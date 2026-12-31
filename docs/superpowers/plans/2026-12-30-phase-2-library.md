# Phase 2 · Personal comic library implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import a collection once, browse it offline, resume any comic and move through a series without losing progress.

**Architecture:** App coordinates LibraryPage and ReaderPage through their feature exports. The library indexes linked files in IndexedDB and reuses the reader's archive adapter for covers. Only the active reader owns full-size pages.

**Tech Stack:** React 19, TypeScript, Vite, SCSS Modules, File System Access, IndexedDB, chrome.storage.local, zip.js, Vitest, Testing Library and fake-indexeddb.

**Spec:** [Design](../specs/2026-12-30-cbz-reader-design.md) · [Roadmap tasks 7–10](2026-12-30-cbz-reader.md) · [Phase 1 prerequisites](2026-12-30-phase-1-reader.md)

## Global Constraints

- Completely offline functionality. No backend or server required. No account or registration required.
- No uploading comics to external services. All executable dependencies must be packaged locally.
- Free and open-source dependencies. Manifest V3. Local installation through Chrome Developer Mode.
- Never write to originals. Removing a library entry affects only local records. No archive copies, background filesystem polling, new host permissions or cloud services.
- Phase 1 is planned, not implemented at drafting time. Confirm actual exports and database schema before execution. Keep the existing reading modes, controls and direct file opening available.

## Review Focus

- A version 1 user must retain every book ID and saved position after upgrade (02).
- Same-named files in separate folders must remain distinct, even after re-import (04).
- Cancelled or partial scans must never mark unseen books missing (06).
- Denied permission and cancelled relinking must preserve history and manual edits (07).
- Repeated forward events and scroll inertia must never skip chapters (18).

## Delivery map

| Tasks | Demonstrable outcome | Suggested effort |
|---|---|---|
| 01–03 | Upgrade a Phase 1 profile and switch screens | 0.5–1 day |
| 04–08 | Import, rescan, reconnect and open linked comics | 1–2 days |
| 09–13 | Browse covers, search, favorite and resume | 1–2 days |
| 14–18 | Organize series, bookmark and advance safely | 1–2 days |
| 19–21 | Audit and verify the offline package | 0.5–1 day |

Provisional total of 4–8 working days for one developer, including migration and release testing. The original 3–7 day estimate is a target. Re-estimate after task 08 using real Chrome permission and scan results.

## Architecture and data ownership

Paths below use F = src/features/library, R = src/features/reader, L = src/lib and A = src/app. Expand these in file lists. Test commands use full paths.

| Owner | Files and responsibility |
|---|---|
| A/App.tsx | Active screen, selected book, browse snapshot and chapter handoff |
| F/index.ts, F/types.ts | Public exports, display models and import events |
| F/api/ | Import, scan, reconnect, cover generation and library queries |
| F/components/, F/hooks/, F/utils/ | Feature-local UI, effects and pure filtering or ordering rules |
| L/storage/ | IndexedDB upgrade, shared records, bookmarks and position transactions |
| L/files/source.ts, L/archive/archive.ts | Phase 1 Source and openArchive(file) adapters |
| R/index.ts, R/hooks/, R/components/ | Reader callbacks, explicit end events and bookmark controls |

Keep the dashboard's feature boundaries, @/ aliases and colocated styles and tests. App passes callbacks across features. Never import another feature's internals. Use ordinary React state for browse state. Store the view preference and auto-advance switch in chrome.storage.local.

### Proposed IndexedDB version 2

| Store | Key | Data and rules |
|---|---|---|
| books | bookId | Preserve Phase 1 records. Add title, optional file handle or root reference and relative path, size, modified time, availability, page count, favorite, openedAt, completedAt and separate inferred/manual series and volume fields. |
| positions | bookId | Preserve zero-based index and fractional offset. Remains the sole source of reading position. |
| roots | rootId | Directory handle and display name. Resolve paths relative to this handle. |
| covers | bookId | Disposable thumbnail Blob and source revision. Never persist object URLs. |
| bookmarks | [bookId, index] | One record per page, with creation time and a bookId index. |

Add indexes for openedAt and rootId. Use the existing bookId everywhere. Missing optional fields default on read. Do not scan disk during schema migration. Source handles stay in IndexedDB. Treat permission status as provisional until access is checked.

### Proposed experience

On launch, resume the last comic read if it is unfinished and accessible. Otherwise show the library with Open CBZ, Import Files and Import Folder. Keep direct opening distinct from bulk import. Successful direct reads appear in history. A dropped file lacking a reusable handle offers Locate when reopened. Continue Reading lists unfinished books with saved positions. Recently Opened includes finished books. The main collection supports grid or list, text search, favorites and reading status. Return from reading restores the previous query, focus and scroll position.

## A · Baseline and migration

### 01 · Verify the Phase 1 handoff

- [ ] Run `git status --short --branch` and `git log -1 --oneline`. Start from the reviewed Phase 1 commit, preserving unrelated work.
- [ ] Run `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run test:run` and `npm.cmd run build`. Resolve baseline failures before changing storage.
- [ ] Verify Source, resolveBook, openArchive, savePosition and loadPosition against the Phase 1 plan. Record actual names and version in tests/manual.md.
- [ ] Create a disposable Phase 1 Chrome profile with a generated book saved at index 6 and offset 0.4. Keep the same unpacked path for the upgrade test.
- [ ] Run `git switch -c phase-2/library`. Commit the baseline notes with the migration test.

## Task convention

For 02–20 each listed test is a scenario for a sibling test file. Implement fixture helpers locally using generated files, mock handles and fake-indexeddb. Run the focused command before implementation and verify the expected failure. After implementation rerun it and expect all assertions to pass. Stage the task's changes by path, check `git diff --cached --check` and commit using the task title. For task 20 use a self-contained local fixture in unit tests and audit the real build separately. Run lint, the full suite and build after each milestone.

### 02 · Upgrade the catalog without losing history

`L/storage/db.ts` · `L/storage/catalog.ts`
**Interface** `openDb(): Promise<IDBDatabase>`

- [ ] Add the regression case — `await upgradeV1(); expect(await loadPosition('a')).toEqual({bookId:'a',index:6,offset:0.4})`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/db.test.ts` and confirm the missing behavior.
- [ ] Apply the version 2 schema in the upgrade transaction.
- [ ] Close stale connections on version change and surface blocked upgrades.
- [ ] Test fresh install, populated upgrade, abort and retry.
- [ ] Verify old IDs, handles and positions survive.
- [ ] Repeat the focused test and commit when green.

### 03 · Connect the library and reader screens

`A/App.tsx` · `F/index.ts` · `F/types.ts` · `F/components/LibraryPage.tsx` · `R/index.ts`
**Interface** `LibraryPage({onOpen,onImport}): React.JSX.Element`

- [ ] Add the regression case — `await openThenReturn(); expect(screen.getByRole('heading',{name:'Library'})).toBeVisible()`.
- [ ] Run `npm.cmd run test:run -- src/app/App.test.tsx` and confirm the missing behavior.
- [ ] Start with an empty library, direct Open CBZ and a Back to Library action.
- [ ] Preserve Phase 1 picker and drop flow.
- [ ] Unmount the reader on return.
- [ ] Verify worker cleanup and no duplicate save on remount.
- [ ] Repeat the focused test and commit when green.

## B · Linked imports

### 04 · Import individual files and batches

`F/api/import.ts` · `L/files/source.ts` · `L/storage/catalog.ts`
**Interface** `importFiles(sources:Source[]): Promise<ImportSummary>`

- [ ] Add the regression case — `await importFiles([a,a,b]); expect(await bookCount()).toBe(2)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/import.test.ts` and confirm the missing behavior.
- [ ] Expose Import Files with multi-select and input fallback.
- [ ] Reuse resolveBook and compare handle identity across imports.
- [ ] Track added, existing, failed and cancelled counts.
- [ ] Use two distinct same-named files.
- [ ] Never merge by name alone.
- [ ] Handle a plain File by requesting confirmation for uncertain matches.
- [ ] Repeat the focused test and commit when green.

### 05 · Scan selected folders recursively

`F/api/scan.ts` · `F/hooks/use-import.ts` · `F/components/ImportStatus.tsx`
**Interface** `scan(root:FileSystemDirectoryHandle,signal:AbortSignal): AsyncGenerator<ImportEvent>`

- [ ] Add the regression case — `expect(await scanPaths(root)).toEqual(['A/1.cbz','B/2.CBZ'])`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/scan.test.ts` and confirm the missing behavior.
- [ ] Start from a user-selected directory.
- [ ] Walk nested folders incrementally, ignore unrelated files and reuse the task 04 identity path.
- [ ] Emit added, existing and error events with relative paths.
- [ ] Display progress and Cancel.
- [ ] Confirm a bad entry does not prevent importing its siblings.
- [ ] Keep already committed records on cancellation.
- [ ] Repeat the focused test and commit when green.

### 06 · Reconcile completed rescans

`F/api/rescan.ts` · `L/storage/catalog.ts`
**Interface** `rescan(rootId:string,signal:AbortSignal): Promise<ImportSummary>`

- [ ] Add the regression case — `await cancelHalfway(); expect(await missingIds()).toEqual([])`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/rescan.test.ts` and confirm the missing behavior.
- [ ] Track seen IDs per scan.
- [ ] Only reconcile absences after a complete error-free traversal.
- [ ] Repeated scans must be idempotent.
- [ ] Invalidate changed covers and page counts.
- [ ] Test renamed, deleted and replaced files.
- [ ] Require confirmation before attaching history to a suspected replacement.
- [ ] Keep missing records available for reconnect.
- [ ] Repeat the focused test and commit when green.

### 07 · Reconnect unavailable files and folders

`F/api/reconnect.ts` · `F/components/SourceAccess.tsx` · `L/files/source.ts`
**Interface** `reconnect(bookId:string): Promise<Source`

- [ ] Add the regression case — `await denyThenCancel(); expect(await history('a')).toEqual(before)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/reconnect.test.ts` and confirm the missing behavior.
- [ ] null>
- [ ] Check access on open.
- [ ] Offer Reconnect for revoked roots or Locate for moved files.
- [ ] Request read access only on a user gesture.
- [ ] Confirm uncertain identity before replacing links.
- [ ] Repeat the focused test and commit when green.

### 08 · Open a linked comic at its saved page

`A/open-book.ts` · `A/App.tsx` · `R/hooks/use-reader.ts` · `F/index.ts`
**Interface** `openBook(bookId:string): Promise<void>`

- [ ] Add the regression case — `await openBook('a'); expect(visibleIndex()).toBe(6)`.
- [ ] Run `npm.cmd run test:run -- src/app/open-book.test.ts` and confirm the missing behavior.
- [ ] Resolve the linked source, reuse the existing ID and restore position before writing.
- [ ] Update openedAt and page count only after successful display.
- [ ] Verify denied, invalid or stale opens leave the current screen usable and do not create false recent entries.
- [ ] Recheck the estimate here.
- [ ] Repeat the focused test and commit when green.

## C · Browsing

Task 08 checkpoint — allow 2.5–5 working days for the remaining work, including verification of the existing covers and grid. Chrome restored linked files in an isolated profile. Native Windows permission prompts and large folder scans remain sources of uncertainty.

### 09 · Generate and cache covers lazily

`F/api/covers.ts` · `F/hooks/use-cover.ts`
**Interface** `getCover(bookId:string,signal:AbortSignal): Promise<Blob`

- [ ] Add the regression case — `await viewTwice('a'); expect(extractions('a')).toEqual([0])`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/covers.test.ts` and confirm the missing behavior.
- [ ] null>
- [ ] Use openArchive to decode only page zero.
- [ ] Scale proportionally to a proposed maximum width of 320 px.
- [ ] Cache by book ID and revision.
- [ ] Close the archive in finally.
- [ ] Repeat the focused test and commit when green.

### 10 · Build accessible grid and list views

`F/components/LibraryPage.tsx` · `F/components/BookCard.tsx` · `F/components/BookRow.tsx` · `F/components/LibraryPage.module.scss`
**Interface** `LibraryView = 'grid' or 'list'`

- [ ] Add the regression case — `await switchView('list'); expect(visibleIds()).toEqual(gridIds)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/components/LibraryPage.test.tsx` and confirm the missing behavior.
- [ ] Render title, lazy cover, progress, availability and open action from a shared view model.
- [ ] Persist view preference.
- [ ] Use responsive columns and keyboard-accessible actions.
- [ ] Verify keyboard operation, visible focus and no horizontal overflow at 360 px.
- [ ] Add incremental rendering for large collections.
- [ ] Repeat the focused test and commit when green.

### 11 · Search and filter the collection

`F/utils/filter.ts` · `F/hooks/use-library.ts` · `F/components/LibraryControls.tsx`
**Interface** `filterBooks(books:BookSummary[],query:LibraryQuery): BookSummary[]`

- [ ] Add the regression case — `expect(filterBooks(books,query).map(b=>b.bookId)).toEqual(['b'])`.
- [ ] Run `npm.cmd run test:run -- src/features/library/utils/filter.test.ts` and confirm the missing behavior.
- [ ] Combine trimmed case-insensitive title or series search with favorites and unread, reading or finished filters.
- [ ] Preserve a stable title order.
- [ ] Test intersecting filters, empty query and clear filters.
- [ ] Distinguish no matches from an empty library.
- [ ] Repeat the focused test and commit when green.

### 12 · Persist favorites and browsing context

`F/hooks/use-library.ts` · `A/App.tsx` · `L/storage/catalog.ts`
**Interface** `setFavorite(bookId:string,value:boolean): Promise<void>`

- [ ] Add the regression case — `await favoriteOpenReturn('a'); expect(await isFavorite('a')).toBe(true)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/hooks/use-library.test.ts` and confirm the missing behavior.
- [ ] Keep search, filters, view, focused ID and scroll anchor in App while reading.
- [ ] Restore after results mount.
- [ ] Use an accessible pressed state for favorites.
- [ ] Test persistence across restart, write failure rollback and a removed anchor with a safe focus fallback.
- [ ] Repeat the focused test and commit when green.

### 13 · Derive progress and reading shelves

`F/utils/shelves.ts` · `F/components/ReadingShelf.tsx` · `L/storage/progress.ts`
**Interface** `buildShelves(books:BookSummary[]): Shelves`

- [ ] Add the regression case — `expect(continueIds()).toEqual(['partial']); expect(recentIds()).toEqual(['finished','partial'])`.
- [ ] Run `npm.cmd run test:run -- src/features/library/utils/shelves.test.ts` and confirm the missing behavior.
- [ ] Join positions to books by ID.
- [ ] Exclude untouched and completed books from Continue Reading.
- [ ] Order both shelves by openedAt descending.
- [ ] Recent includes all successful opens.
- [ ] Show page x of y when known.
- [ ] Use completion status independently of page percentage.
- [ ] Test a one-page comic, unknown count and reopening a completed book.
- [ ] Repeat the focused test and commit when green.

## D · Organization and reading

### 14 · Infer editable series and volume order

`F/utils/series.ts` · `F/components/EditBook.tsx` · `L/storage/catalog.ts`
**Interface** `inferSeries(path:string): SeriesGuess`

- [ ] Add the regression case — `expect(orderedVolumes()).toEqual([1,2,10]); expect(await manualAfterScan()).toBe(7)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/utils/series.test.ts` and confirm the missing behavior.
- [ ] Use parent folder and an unambiguous volume or chapter number.
- [ ] Leave ambiguous names unassigned.
- [ ] Keep manual title, series and numeric order separate from inferred values.
- [ ] Allow editing and resetting overrides.
- [ ] Test leading zeros, multiple unrelated numbers and retained corrections after rescan.
- [ ] Repeat the focused test and commit when green.

### 15 · Resolve the next chapter safely

`F/api/next-in-series.ts` · `F/index.ts`
**Interface** `nextInSeries(bookId:string): Promise<string`

- [ ] Add the regression case — `expect(await nextInSeries(lastId)).toBeNull(); expect(await nextInSeries(tiedId)).toBeNull()`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/next-in-series.test.ts` and confirm the missing behavior.
- [ ] null>
- [ ] Use effective manual-first ordering within one series.
- [ ] Ignore current UI filters.
- [ ] Return only a unique immediate successor.
- [ ] Repeat the focused test and commit when green.

### 16 · Add persistent page bookmarks

`L/storage/bookmarks.ts` · `R/components/ReaderControls.tsx` · `R/components/BookmarkList.tsx`
**Interface** `toggleBookmark(bookId:string,index:number): Promise<boolean>`

- [ ] Add the regression case — `expect(await toggleBookmark('a',4)).toBe(true); expect(await listBookmarks('b')).toEqual([])`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/bookmarks.test.ts` and confirm the missing behavior.
- [ ] Toggle a compound key in one transaction.
- [ ] List bookmarks in reading order with one-based labels.
- [ ] Jump using the reader's existing show function.
- [ ] Test removal, restart, spread selection and stale page indices after a source change.
- [ ] Disable invalid jumps.
- [ ] Repeat the focused test and commit when green.

### 17 · Mark completion on explicit forward intent

`R/hooks/use-reader.ts` · `R/components/ContinuousPages.tsx` · `L/storage/progress.ts`
**Interface** `onEnd(bookId:string): Promise<void>`

- [ ] Add the regression case — `await preloadLast(); expect(onEnd).not.toHaveBeenCalled(); await forwardPastEnd(); expect(onEnd).toHaveBeenCalledTimes(1)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/hooks/use-reader.test.ts` and confirm the missing behavior.
- [ ] Persist final position and completion together.
- [ ] Trigger only on forward past the last page or spread, or a new downward gesture after reaching the bottom.
- [ ] Test RTL, single-page books, scrubbing and scroll inertia.
- [ ] Reaching the final image alone never advances.
- [ ] After explicit completion, show an accessible End of Book screen with “Reading completed”, the current cover and title, Read Again (restart on page 1) and Back to Library. Keep this screen separate from the archive page count, bookmarks and progress.
- [ ] Verify the screen appears once after advancing past the end in paged and continuous modes. Test both actions and a missing cover.
- [ ] Repeat the focused test and commit when green.

### 17a · Automatically reopen the last unfinished session

- [ ] Remember the last successfully read comic across reader tab closure and Chrome restarts. Imports, previews and failed opens must leave this choice intact.
- [ ] On reader launch, check that specific comic for completion and access. If unfinished and readable, reopen it at its saved page and continuous offset with the saved preferences.
- [ ] If it was finished, removed or never selected, open the library without falling back to an older comic.
- [ ] If access is missing, show Locate or Reconnect in the library. Keep progress and resume after successful reconnection.
- [ ] Verify tab closure and browser restart, including a finished last comic with older unfinished books and a dropped file without a handle.

### 18 · Advance once and recover on failure

`A/chapters.ts` · `A/App.tsx` · `A/use-preferences.ts` · `R/components/ReaderControls.tsx`
**Interface** `advancePastEnd(bookId:string): Promise<string`

- [ ] Add the regression case — `await rapidForward(3); expect(openedIds()).toEqual(['next'])`.
- [ ] Run `npm.cmd run test:run -- src/app/chapters.test.ts` and confirm the missing behavior.
- [ ] null>
- [ ] Add an auto-advance preference, proposed off by default.
- [ ] On the End of Book screen, preview the unique next comic's cover and title and offer Read Next Chapter using Task 15. Show an end-of-series message for a known final volume. Avoid guessing a successor or claiming the series has ended when ordering is ambiguous.
- [ ] Skip the screen only when auto-advance is enabled and a unique successor opens successfully. On failure keep completion intact and show the screen with recovery options. Test manual advance, automatic advance, ties, missing access and a final volume.
- [ ] Guard handoff by session ID and ignore repeated input until release.
- [ ] Repeat the focused test and commit when green.

## E · Release

### 19 · Remove a local library entry safely

`L/storage/catalog.ts` · `F/components/LibraryPage.tsx`
**Interface** `removeBook(bookId:string): Promise<void>`

- [ ] Add the regression case — `await removeBook(id); expect(await localRecords(id)).toEqual([]); expect(originalBytes()).toEqual(before)`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/catalog.test.ts` and confirm the missing behavior.
- [ ] Confirm the loss of local history and bookmarks.
- [ ] Delete the book, cover, position and bookmarks in a single transaction.
- [ ] Cancel pending cover work first.
- [ ] Test cancellation and transaction rollback.
- [ ] Explain that an explicit future folder rescan can rediscover the file.
- [ ] Repeat the focused test and commit when green.

### 20 · Audit the offline package

`scripts/audit.mjs` · `package.json` · `README.md` · `THIRD_PARTY_NOTICES.md`
**Interface** `audit(dir:string): Promise<void>`

- [ ] Add the regression case — `await expect(audit(remoteFixture)).rejects.toThrow(); await expect(audit(localFixture)).resolves.toBeUndefined()`.
- [ ] Run `npm.cmd run test:run -- scripts/audit.test.ts` and confirm the missing behavior.
- [ ] Add a test fixture for remote executable references and unexpected host permissions.
- [ ] Inspect manifest entries, emitted scripts and worker paths.
- [ ] Include the audit after build.
- [ ] Document folder access, reconnect, linked-file behavior, bookmarks and auto-advance.
- [ ] Update dependency notices.
- [ ] Repeat the focused test and commit when green.

### 21 · Accept the release in Chrome

- [ ] Run `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run test:run`, `npm.cmd run build` and `node scripts/audit.mjs dist`.
- [ ] Reload the unpacked extension from the Phase 1 path in the disposable profile. Confirm the original book resumes at index 6 and offset 0.4. Repeat in a fresh profile.
- [ ] With networking disabled, import a mixed nested folder twice. Include duplicate names, a broken archive and volumes 1, 2 and 10. Verify counts, cancellation, recovery and zero outbound extension requests.
- [ ] Favorite a book, edit series order, bookmark a page and restart Chrome. Revoke access, cancel reconnect, then grant it. Verify all saved state survives and originals remain unchanged.
- [ ] Test a filtered library, opening and returning in each reading mode, a chapter boundary in both directions and the final chapter. Repeat Phase 1 memory checks with cover generation active.
- [ ] Browse 1000 generated records in grid and list. Record machine, Chrome version, scan duration, visible cover jobs, retained URLs and memory after three library/reader cycles. Require no unbounded growth or extraction of offscreen covers.
- [ ] Record results in tests/manual.md. Correct failures and rerun before committing. Run `git diff --check <phase-1-commit>..HEAD` using the baseline from task 01. Use `git status --short` to confirm a clean branch. Leave publishing outside this phase.
