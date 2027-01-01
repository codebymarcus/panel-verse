# Phase 3 Extended Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** — Extend the offline reader with independently qualified CBR and PDF support, reversible image adjustments, local statistics and configurable shortcuts.

**Architecture** — Keep file identity and access separate from a shared page source. Each adapter owns its decoder and cleanup. The existing cache, reader and library consume the same page interface. Store preferences in Chrome local storage and statistics alongside the indexed catalog.

**Tech stack** — Chrome MV3, React 19, TypeScript, Vite, SCSS Modules, IndexedDB, Vitest and Testing Library. Decoder choices depend on Tasks 04 and 07.

**Spec** — Read the [design](../specs/2026-12-30-cbz-reader-design.md), [roadmap](2026-12-30-cbz-reader.md#later-roadmap) and [original page contract](2026-12-30-cbz-reader.md#2-read-the-first-page). [PROGRESS.md](../../../PROGRESS.md) owns status. Start from v0.12.0 at `d67bed3`.

## Global constraints

- Ship only local code and assets with free, open-source dependencies. No account, uploads, telemetry, server or hosting.
- Never alter source files. Keep read-only handles, stable book IDs, local recovery and explicit confirmation for uncertain matches. Never merge on filename alone.
- Preserve the shipped Two pages default, single logical page, mirrored spreads, continuous vertical reading, reduced motion and explicit completion. Windows integration and cloud sync remain outside Phase 3.
- Preserve the worker boundary, storage-only manifest and offline audit. Include dependency notices and production asset tests in the same task that introduces a dependency.
- The adjustment ranges, idle timeout, statistics definitions and shortcut choices below are proposed defaults. Validate them in the owning tasks.

## Review focus

- A closed tab or cancelled chapter handoff must release pending decoder work (02–03).
- A renamed or same-stem file must retain the correct history (06 and 09).
- A malformed or oversized document must leave the next open usable (05 and 08).
- Background tabs, repeated renders and cover prefetch must not inflate totals (13–14).
- A key pressed in a dialog or held through a chapter change must not turn extra pages (16–18).

## Files and verification

Paths below expand from the repository root. `L` means `src/lib`, `R` means `src/features/reader`, and `B` means `src/features/library`. New page adapters live in `L/pages`. Keep archive-specific code under `L/archive`. Expose feature components to App through their existing index files.

For 06 and 09, update `L/files/source.ts`, `B/api/{import,scan,rescan,reconnect,covers}.ts`, `B/utils/series.ts`, `L/storage/{db,catalog,progress}.ts`, `B/components/{LibraryPage,EditBook}.tsx`, `R/hooks/use-reader.ts` and `R/components/ReaderPage.tsx`. Use a single format registry for drop, picker, fallback input, scan, titles, validation messages and relinking. Retain the original extension in identity comparisons. Register only approved formats. Replace CBZ-only UI wording when a second format ships.

For each implementation task, add the named test in the listed test file, using its existing fixtures or generated local files. Run `npm.cmd run test:run -- <expanded-test-path>` and confirm the expected missing behavior before changing production code. Repeat the command after implementation. Run `npm.cmd run lint`, `npm.cmd run test:run` and `npm.cmd run build` before committing. Check UI tasks by reloading the unpacked extension from the same dist folder. For evaluation tasks, record evidence and the decision even when a candidate fails. For 19–21 use the specified benchmark, audit or release procedure instead of introducing a synthetic failing test.

## Task 01 — Plan Phase 3

- [x] Check the shipped interfaces, design and roadmap against the v0.12.0 baseline.
- [x] Define the 21 tasks, independent format decisions, acceptance checks and release sequence.
- [x] Link the plan from the tracker, verify task coverage and name the next action.

## Task 02 — Extract the shared page source

**Files** — `L/pages/source.ts` · `L/pages/source.test.ts` · `L/archive/archive.ts`

**New contract** — `PageSource = { readonly count: number; page(index: number): Promise<Blob>; close(): void }`

**Output** — `openPageSource(file: File, signal?: AbortSignal): Promise<PageSource>`

- [ ] Add a regression or probe for `expect(source.count).toBe(5); expect(await source.page(0)).toBeInstanceOf(Blob)`.
- [ ] Run `npm.cmd run test:run -- src/lib/pages/source.test.ts` and confirm the initial failure or record the probe result.
- [ ] Delegate CBZ to openArchive. Keep file identity in files/source.ts. Test a pre-aborted signal, invalid index, close twice and close during extraction. Require rejection of pending work and worker termination.
- [ ] No UI change. Use generated five-page and damaged archives. Keep the existing archive test suite green.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 03 — Route CBZ through the shared interface

**Files** — `L/pages/formats.ts` · `R/hooks/use-reader.ts` · `R/utils/cache.ts` · `B/api/covers.ts` · `B/api/covers.test.ts` · `R/components/ReaderPage.test.tsx`

**Input** — PageSource and openPageSource from 02

**Output** — `formatOf(name: string): Format | undefined and comicTitle(name: string): string`

- [ ] Add a regression or probe for `expect(formatOf('Case.CBZ')).toBe('cbz'); expect(formatOf('old.cbr')).toBeUndefined()`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/covers.test.ts src/features/reader/components/ReaderPage.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Start Format with cbz only. Replace direct archive imports for normal opens, prepared chapters, cache and covers. Use the same factory in test doubles. Preserve display notifications, abort ownership and the 32 MiB page cache.
- [ ] Open a CBZ, switch modes and jump to another chapter. Close while a cover loads. Verify progress, cleanup and no stale page.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 04 — Evaluate offline CBR decoding

**Files** — `docs/decisions/cbr.md` · `L/pages/cbr-probe.test.ts` · `scripts/audit.test.ts`

**Input** — PageSource and a generated RAR fixture with numeric image names

**Output** — CBR adoption decision and candidate version or a documented reason to defer

- [ ] Add a regression or probe for `expect(labels).toEqual(['2.png', '10.png']); expect(remoteRequests).toEqual([])`.
- [ ] Run `npm.cmd run test:run -- src/lib/pages/cbr-probe.test.ts scripts/audit.test.ts` and confirm the initial failure or record the probe result.
- [ ] Check upstream license, bundled native or WASM code, distribution terms and worker packaging separately. Probe RAR4, RAR5, solid archives, cancellation and peak allocation in a disposable build. Record unsupported cases and evidence. Do not ship the probe dependency if rejected.
- [ ] Require a free open-source distribution path, offline unpacked Chrome execution, bounded decoding and cancellation. Defer 05–06 if no candidate passes and continue with 07.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 05 — Implement the CBR adapter

**Files** — `L/pages/cbr.ts` · `L/pages/cbr.worker.ts` · `L/pages/cbr.test.ts` · `L/archive/entries.ts` · `L/pages/source.ts`

**Input** — Approved 04 decision and PageSource

**Output** — `openCbr(file: File, signal?: AbortSignal): Promise<PageSource>`

- [ ] Add a regression or probe for `await expect(openCbr(encrypted)).rejects.toThrow(); expect(await cbr.page(0)).toEqual(firstImage)`.
- [ ] Run `npm.cmd run test:run -- src/lib/pages/cbr.test.ts` and confirm the initial failure or record the probe result.
- [ ] Bundle the approved decoder locally in a dedicated worker. Preserve numeric full-path order and duplicate entry identity. Limit archives to 10,000 entries and streamed output to 128 MiB per page. Reject unsupported multipart, encrypted, oversized or truncated inputs with actionable messages.
- [ ] Abort during indexing and page extraction, open a valid file next, verify termination and bounded memory. Keep public pickers unchanged until 06.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 06 — Integrate CBR with the library

**Files** — `L/pages/formats.ts` · `L/files/source.ts` · `B/api/import.test.ts` · `B/api/scan.test.ts` · `B/api/covers.test.ts`

**Input** — Approved openCbr and shared file integration list below

**Output** — Format extended with cbr and registry-driven picker and scan filters

- [ ] Add a regression or probe for `expect(formatOf('Story.CBR')).toBe('cbr'); expect(comicTitle('Story.CBR')).toBe('Story')`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/import.test.ts src/features/library/api/scan.test.ts src/features/library/api/covers.test.ts` and confirm the initial failure or record the probe result.
- [ ] Apply the file integration checklist. Generate a mixed folder with identical CBZ and CBR stems. Reject disguised files during open without merging histories. Confirm cancelling Locate preserves both records.
- [ ] Import twice, view covers, bookmark, restart and reconnect a CBR. Test a CBZ to CBR chapter transition and the reverse offline.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 07 — Evaluate local PDF rendering

**Files** — `docs/decisions/pdf.md` · `L/pages/pdf-probe.test.ts` · `scripts/audit.test.ts`

**Input** — PageSource and generated PDF with text, images and rotated pages

**Output** — Independent PDF adoption decision with version, asset inventory and measurements

- [ ] Add a regression or probe for `expect(renderedPages).toEqual([0]); expect(remoteRequests).toEqual([])`.
- [ ] Run `npm.cmd run test:run -- src/lib/pages/pdf-probe.test.ts scripts/audit.test.ts` and confirm the initial failure or record the probe result.
- [ ] Compare license, fonts, character maps, WASM, module workers and offline packaging. Probe rotated and mixed-size pages, large images and abort during rendering. Confirm scripts, external resources, forms and links stay inactive.
- [ ] Require bounded, cancellable rendering in unpacked Chrome without network access or broader permissions. If blocked, defer 08–09 and continue with 10.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 08 — Implement the PDF adapter

**Files** — `L/pages/pdf.ts` · `L/pages/pdf.worker.ts` · `L/pages/pdf.test.ts` · `L/pages/source.ts`

**Input** — Approved 07 decision and PageSource

**Output** — `openPdf(file: File, signal?: AbortSignal): Promise<PageSource>`

- [ ] Add a regression or probe for `expect(pdf.count).toBe(4); await expect(pdf.page(4)).rejects.toThrow()`.
- [ ] Run `npm.cmd run test:run -- src/lib/pages/pdf.test.ts` and confirm the initial failure or record the probe result.
- [ ] Translate zero-based indices once. Render the requested page only, honor rotation and aspect ratio, cap raster allocation at 24 million pixels per page and return an image Blob. Release canvas, render task, document and worker on cancellation. Handle corrupt, empty and password-protected PDFs.
- [ ] Compare pages 1 and 4 against the fixture. Cancel a large render and reopen a known good file. Verify memory limits before enabling import.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 09 — Integrate PDF with the library

**Files** — `L/pages/formats.ts` · `L/files/source.ts` · `B/api/rescan.test.ts` · `B/api/covers.test.ts` · `R/components/ReaderPage.test.tsx`

**Input** — Approved openPdf and integration checklist

**Output** — Format extended with pdf independently of CBR availability

- [ ] Add a regression or probe for `expect(comicTitle('Story.PDF')).toBe('Story'); expect(coverPage).toBe(0)`.
- [ ] Run `npm.cmd run test:run -- src/features/library/api/rescan.test.ts src/features/library/api/covers.test.ts src/features/reader/components/ReaderPage.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Apply the same file integration checklist. Cache a reduced first-page cover. Test replacing a PDF with a shorter edition, preserving the book ID after confirmation and marking out-of-range bookmarks unavailable.
- [ ] Open a PDF through picker, drop and folder import. Check mixed dimensions, zoom, spreads, RTL, continuous resume and chapter handoff with every enabled format.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 10 — Add brightness controls

**Files** — `R/utils/adjustments.ts` · `R/components/ReaderPage.tsx` · `R/components/ReaderPage.module.scss` · `R/components/ReaderPage.test.tsx`

**Input** — Current reader layout and image elements

**Output** — `brightnessFilter(percent: number): string`

- [ ] Add a regression or probe for `expect(brightnessFilter(100)).toBe('none'); expect(brightnessFilter(75)).toBe('brightness(75%)')`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/ReaderPage.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Add a keyboard-accessible Brightness range in reader controls, 50–150%, step 5, default 100%. Apply a CSS filter only to rendered reading images across all modes.
- [ ] Compare 75%, 100% and 125%. Confirm toolbar, covers and thumbnails retain original colors and zoom remains responsive.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 11 — Add contrast controls

**Files** — `R/utils/adjustments.ts` · `R/utils/adjustments.test.ts` · `R/components/ReaderPage.tsx`

**Input** — Brightness filter and reader image styles

**Output** — `imageFilter(brightness: number, contrast: number): string`

- [ ] Add a regression or probe for `expect(imageFilter(75,125)).toBe('brightness(75%) contrast(125%)'); expect(imageFilter(100,100)).toBe('none')`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/utils/adjustments.test.ts` and confirm the initial failure or record the probe result.
- [ ] Add Contrast alongside Brightness with the same range and step. Compose brightness before contrast. Keep adjustment state independent of image decoding.
- [ ] Adjust both on a spread, change modes, and verify independently returning each to 100%.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 12 — Persist and reset image adjustments

**Files** — `R/types.ts` · `src/app/use-preferences.ts` · `src/app/use-preferences.test.ts` · `R/components/ReaderPage.tsx`

**Input** — imageFilter and existing Prefs

**Output** — Prefs extended with brightness and contrast percentages

- [ ] Add a regression or probe for `expect(reset.brightness).toBe(100); expect(reset.contrast).toBe(100); expect(reset.rtl).toBe(true)`.
- [ ] Run `npm.cmd run test:run -- src/app/use-preferences.test.ts` and confirm the initial failure or record the probe result.
- [ ] Normalize legacy, missing and invalid values to 100. Use existing serialized preference writes. Reset image adjustments together while preserving all other preferences. Keep the session usable on storage failure.
- [ ] Restart Chrome after adjustment and after Reset. Verify the original file hash and unaffected layout, fit and direction.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 13 — Measure active reading time

**Files** — `R/hooks/use-reading-time.ts` · `R/hooks/use-reading-time.test.ts` · `L/storage/db.ts` · `L/storage/db.test.ts` · `L/storage/statistics.ts`

**Input** — Successful page display, active book ID and document visibility

**Output** — `addReadingTime(bookId: string, milliseconds: number): Promise<void>`

- [ ] Add a regression or probe for `expect(activeMsAfter90SecondsIdle).toBe(60000); expect(hiddenTabDelta).toBe(0)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/hooks/use-reading-time.test.ts src/lib/storage/db.test.ts` and confirm the initial failure or record the probe result.
- [ ] Migrate IndexedDB to v3 with a statistics store keyed by bookId. Guard each upgrade step by oldVersion. Test v1, v2, blocked upgrade and rollback. Start on display, stop after 60 seconds without input or on hidden, blur, close or completion. Use monotonic time and flush every 15 seconds and at boundaries.
- [ ] Use fake timers to test pause, resume, remount and chapter handoff. Prevent double charging concurrent tabs. Include statistics in removal and rollback tests in L/storage/catalog.test.ts.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 14 — Count pages and completed books

**Files** — `L/storage/statistics.ts` · `L/storage/statistics.test.ts` · `L/storage/catalog.ts` · `R/hooks/use-reader.ts` · `R/components/ContinuousPages.tsx`

**Input** — Per-book statistics and successful display and finish events

**Output** — `recordPages(bookId: string, indexes: number[]): Promise<void> and recordFinish(bookId: string): Promise<void>`

- [ ] Add a regression or probe for `expect(uniquePagesAfterSequence([0,1,1,2])).toBe(3); expect(completionsAfterRetry).toBe(1)`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/statistics.test.ts` and confirm the initial failure or record the probe result.
- [ ] Store unique displayed indices per book and one completed-book flag. Count both visible spread pages and the centered page in Continuous. Exclude prefetch, thumbnails, failed renders and aborted transitions. Record completion only after Finish succeeds. Use atomic updates and skip removed books.
- [ ] Reopen, reread and retry a chapter. Verify counts stay unique, survive restart and disappear after confirmed library removal.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 15 — Show local reading statistics

**Files** — `L/storage/statistics.ts` · `B/components/ReadingStats.tsx` · `B/components/ReadingStats.test.tsx` · `B/components/LibraryPage.tsx`

**Input** — Statistics records from 13–14

**Output** — `readTotals(): Promise<{activeMs: number; pages: number; books: number}>`

- [ ] Add a regression or probe for `expect(screen.getByText('3 pages')).toBeVisible(); expect(screen.getByText('1 book')).toBeVisible()`.
- [ ] Run `npm.cmd run test:run -- src/features/library/components/ReadingStats.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Add a Statistics button and accessible dialog with time, unique pages and distinct completed books. Label the tracking start and avoid implying older history was measured. Handle empty, loading and failure states.
- [ ] Compare totals to a short known session. Check keyboard focus return, a narrow viewport, restart and offline use.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 16 — Remap reader navigation shortcuts

**Files** — `R/utils/shortcuts.ts` · `R/utils/shortcuts.test.ts` · `R/components/ReaderPage.tsx` · `R/components/Shortcuts.tsx`

**Input** — Existing onArrow guards and Prefs

**Output** — `resolveTurn(event: KeyboardEvent, bindings: Bindings, rtl: boolean): -1 | 0 | 1`

- [ ] Add a regression or probe for `expect(resolveTurn(right,defaults,false)).toBe(1); expect(resolveTurn(right,defaults,true)).toBe(-1)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/utils/shortcuts.test.ts` and confirm the initial failure or record the probe result.
- [ ] Expose left and right page-turn bindings with current arrow defaults. Capture one unmodified printable key or arrow. Preserve logical RTL direction, held-key chapter protection and native editing in dialogs, fields and contenteditable elements.
- [ ] Remap to A and D. Check both directions and prevent navigation while typing, adjusting sliders or using modified browser shortcuts.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 17 — Validate, persist and reset shortcuts

**Files** — `R/utils/shortcuts.ts` · `R/components/Shortcuts.tsx` · `R/components/Shortcuts.test.tsx` · `R/types.ts` · `src/app/use-preferences.ts`

**Input** — Bindings = {left: string; right: string} from 16

**Output** — `validateBindings(value: unknown): Bindings | null`

- [ ] Add a regression or probe for `expect(validateBindings({left:'a',right:'A'})).toBeNull(); expect(validateBindings(defaults)).toEqual(defaults)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/Shortcuts.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Normalize case, reject collisions and reserved keys including Escape, Tab, Enter and Space. Show a specific conflict message, preserve the previous mapping on failure, support cancelling capture and reset only bindings. Validate stored values at startup.
- [ ] Restart after saving, cancelling and resetting. Check corrupted storage falls back to defaults and other preferences survive.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 18 — Centralize settings

**Files** — `src/app/Settings.tsx` · `src/app/Settings.test.tsx` · `src/app/App.tsx` · `R/components/ReaderPage.tsx` · `B/components/LibraryPage.tsx`

**Input** — Existing preference hook, adjustments and shortcut editor

**Output** — Settings dialog shared by library and reader through App callbacks

- [ ] Add a regression or probe for `expect(screen.getAllByRole('dialog')).toHaveLength(1); expect(opener).toHaveFocus()`.
- [ ] Run `npm.cmd run test:run -- src/app/Settings.test.tsx` and confirm the initial failure or record the probe result.
- [ ] Reuse preference state and editors. Group reading mode, fit, direction, auto-advance, appearance and shortcuts. Keep quick controls available. Escape closes the active dialog first. Preserve folder, search, current page and scroll.
- [ ] Change a preference in Library, read a comic and reopen Settings. Verify persistence and focus at 320 px and desktop with reduced motion.
- [ ] Repeat focused and full checks. Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 19 — Stress-test supported formats

**Files** — `tests/manual.md` · `tests/phase3-performance.mjs`

**Input** — Accepted PageSource implementations and Phase 2 measurements

**Output** — Repeatable benchmark with generated fixtures, timings and URL counts

- [ ] Verify `expect(liveReaderUrlsAfterClose).toBe(0); expect(offscreenExtractions).toBe(0)`.
- [ ] Run three traversals of 300 pages per enabled format and three 1,000-record library cycles. Track first paint, median and p95 turns, JS heap, browser private memory, live URLs, worker count and cancellation. Separate cold and cached runs.
- [ ] Check one neighbor per side in Continuous and no sustained growth. Record hardware, versions, fixture sizes and differences from Phase 2. Fix or defer failing formats and rerun.
- [ ] Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 20 — Accept the offline package in Chrome

**Files** — `scripts/audit.mjs` · `scripts/audit.test.ts` · `tests/manual.md` · `THIRD_PARTY_NOTICES.md` · `README.md`

**Input** — Passing 19 measurements and complete packaged asset list

**Output** — Verified offline build and signed-off acceptance notes

- [ ] Verify `await expect(audit(remoteWorker)).rejects.toThrow(); await expect(audit(localBundle)).resolves.toBeUndefined()`.
- [ ] Test packaged worker, font, WASM and decoder asset paths, licenses and storage-only permissions. Repeat clean install, lint, all tests, build and standalone audit. Test upgrade from v0.12.0 and a fresh profile offline.
- [ ] Verify no outbound requests, permission denial and recovery, original hashes, mixed folders, filters, all modes, chapter boundaries, settings, statistics and removal. Record untested native steps.
- [ ] Record results in PROGRESS.md, update Unreleased for user-facing changes and commit the task.

## Task 21 — Prepare the Phase 3 release

**Files** — `README.md` · `CHANGELOG.md` · `public/manifest.json` · `package.json` · `package-lock.json` · `PROGRESS.md`

**Input** — Task 20 evidence and the release checklist

**Output** — Verified release commit and matching annotated tag

- [ ] Verify `expect(extension.version).toBe(pkg.version); expect(lock.packages[''].version).toBe(pkg.version)`.
- [ ] Confirm accepted scope and exclusions. Choose an unused version, follow README’s release checklist, document migration and only shipped formats, then rebuild and check the displayed ID.
- [ ] Verify tag target, clean status and offline Chrome smoke test. Keep release local unless explicitly authorized to publish.
- [ ] Record the release result in PROGRESS.md. Keep version files, dated changelog and release checkpoint together in the release commit.
