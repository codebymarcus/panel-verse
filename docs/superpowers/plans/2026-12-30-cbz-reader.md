# CBZ Comic Reader Implementation Plan

See the [technical specification and phase tracker](../../TECH-SPEC.md) for current scope, future feature IDs, dependencies and release criteria.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Read local comics offline, resume reliably and organize a personal collection.

**Architecture:** A Manifest V3 action opens a full extension tab. A dedicated worker reads ZIP entries while the tab manages rendering and local state.

**Tech Stack:** React 19, TypeScript, Vite, SCSS Modules, zip.js, native image rendering, Web Workers, IndexedDB, Chrome Storage and File System Access APIs.

**Spec:** [Proposed design](../specs/2026-12-30-cbz-reader-design.md)

## Global Constraints

- Completely offline functionality. No backend or server required. No account or registration required.
- No uploading comics to external services. No analytics or network dependencies.
- Free and open-source dependencies. All executable dependencies must be packaged locally.
- Local installation through Chrome Developer Mode. Read-only access to originals.

## Review Focus

- Late page loads after a jump must never replace the selected page (3).
- An unmatched final page in manga mode stays reachable (4).
- Keyboard focus keeps controls visible (5).
- Same-named files retain separate histories (7).
- Repeated end events cannot skip a volume (9).

## Delivery and estimates

For tasks 1–6 follow the [detailed Phase 1 checklist](2026-12-30-phase-1-reader.md), starting with local Git setup.

For tasks 7–10 follow the [detailed Phase 2 checklist](2026-12-30-phase-2-library.md), starting with a Phase 1 upgrade test.

Use the brief's estimates as planning targets. Re-estimate after the first real archive and again after the restart test. The first two phases define the offline release.

| Milestone | Tasks | Target | Demonstration |
|---|---|---|---|
| Prototype | 1–3 | 2–4 hours | Drop a CBZ and turn pages offline |
| Phase 1 · High | 1–6 | 1–3 days for polished reader | Resume in any layout after Chrome restarts |
| Phase 2 · High | 7–10 | 3–7 days for library | Import a folder, reconnect, resume and advance chapters |

The supplied 1–3 week overall estimate remains provisional. It excludes commitments for integrations or untested format decoders.

## File map and test convention

Follow the [dashboard adaptation in the design](../specs/2026-12-30-cbz-reader-design.md#architecture-adapted-from-the-dashboard). Create each listed path on first use. App coordinates features through their public exports. Keep shared UI in src/components, browser adapters in src/lib and component styles in adjacent .module.scss files. Use @/ for src/ imports in Vite, TypeScript and Vitest. Keep workers independent of React.

Use generated, numbered image fixtures. Test helpers below represent fixture actions and observations to define in each test file. For task 1 initialize npm and install the test runner before the first failing run. Use a local Git repository for the commit steps if available. Include the lockfile with dependency changes.

### 1. Open a dedicated tab

**Files** `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `public/manifest.json`, `src/extension/action.ts`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/index.scss`, `src/test/setup.ts`

**Interface** `Toolbar click → openReader(): Promise<void>`

- [ ] Add the regression case in `src/app/App.test.tsx` with these assertions.

```ts
expect(manifest.manifest_version).toBe(3);
expect(await launchTarget()).toBe('index.html')
```

- [ ] Run `npm run test:run -- src/app/App.test.tsx` and confirm the feature is missing.
- [ ] Configure React 19, TypeScript, Vite, Sass, ESLint, Vitest, jsdom and React Testing Library.
- [ ] Define test:run (vitest run), lint (eslint .) and build (tsc -b && vite build). Configure relative base ./ and entries index.html and src/extension/action.ts emitting action.js for the manifest module worker.
- [ ] Package HTML, dark responsive CSS, icons and compiled scripts in dist/.
- [ ] Use a minimal action service worker and storage permission only.
- [ ] Verify Load unpacked opens the local drop target offline.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Open a dedicated tab`.

### 2. Read the first page

**Files** `src/lib/files/source.ts`, `src/lib/archive/archive.worker.ts`, `src/lib/archive/archive.ts`, `src/features/reader/index.ts`, `src/features/reader/components/ReaderPage.tsx`, `src/app/App.tsx`

**Interface** `pick(): Promise<File> or drop → openArchive(file: File): Promise<{count:number, page:(index:number)=>Promise<Blob>,close:()=>void}>`

- [ ] Add the regression case in `src/lib/archive/archive.test.ts` with these assertions.

```ts
expect(await labels(['10.jpg','2.jpg','__MACOSX/x.jpg','a.txt'])).toEqual(['2.jpg','10.jpg']);
await expect(openArchive(badZip)).rejects.toThrow()
```

- [ ] Run `npm run test:run -- src/lib/archive/archive.test.ts` and confirm the feature is missing.
- [ ] Bundle zip.js in a dedicated module worker via new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }) in archive.ts. Let the reader hook own cleanup when introduced in task 3.
- [ ] Sort full paths numerically, preserve entry indices, filter hidden files and allow JPEG, PNG, WebP, GIF and AVIF.
- [ ] Wire picker and drop to show page zero.
- [ ] Test empty, encrypted and truncated ZIPs.
- [ ] Bound entry count and streamed output bytes, abort excessive work and show actionable errors.
- [ ] Allow skipping a broken image.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Read the first page`.

### 3. Navigate without retaining the whole book

**Files** `src/features/reader/utils/cache.ts`, `src/features/reader/hooks/use-reader.ts`, `src/features/reader/components/ReaderPage.tsx`

**Interface** `openArchive result → show(index:number): Promise<void>`

- [ ] Add the regression case in `src/features/reader/hooks/use-reader.test.tsx` with these assertions.

```ts
await jumpThenResolveInReverse(2,40);
expect(visible()).toEqual([40]);
expect(retained()).toBeLessThanOrEqual(3)
```

- [ ] Run `npm run test:run -- src/features/reader/hooks/use-reader.test.tsx` and confirm the feature is missing.
- [ ] Route arrow keys, mouse edge clicks and draggable progress to clamped indices.
- [ ] Display one-based numbers.
- [ ] Prioritize visible pages, then one neighbor each side.
- [ ] Evict outside that window, revoke URLs and discard stale completions on jumps or book changes.
- [ ] Limit concurrency to two extractions and stop prefetch under memory pressure.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Navigate without retaining the whole book`.

### 4. Keep the same page across layouts

**Files** `src/features/reader/utils/layout.ts`, `src/features/reader/components/ContinuousPages.tsx`, `src/features/reader/components/ReaderPage.tsx`

**Interface** `show and cache → spread(index:number,count:number,rtl:boolean): number[]`

- [ ] Add the regression case in `src/features/reader/utils/layout.test.ts` with these assertions.

```ts
expect(spread(0,4,true)).toEqual([0]);
expect(spread(2,4,true)).toEqual([2,1]);
expect(spread(3,4,false)).toEqual([3])
```

- [ ] Run `npm run test:run -- src/features/reader/utils/layout.test.ts` and confirm the feature is missing.
- [ ] Advance by whole spreads.
- [ ] Mirror arrow and click directions in RTL.
- [ ] Virtualize continuous pages with measured placeholders and viewport observation.
- [ ] Retain visible pages plus neighbors.
- [ ] Anchor the current page when heights change, resizing or switching modes.
- [ ] Test an odd page count and switching from a spread to vertical.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Keep the same page across layouts`.

### 5. Add immersive controls

**Files** `src/features/reader/components/ReaderControls.tsx`, `src/features/reader/components/ThumbnailStrip.tsx`, `src/features/reader/components/ReaderControls.module.scss`, `src/features/reader/components/ReaderPage.tsx`

**Interface** `show → fit(mode:'width'|'height'|'screen',image:Size,viewport:Size): number, Size = {width:number,height:number}`

- [ ] Add the regression case in `src/features/reader/components/ReaderControls.test.tsx` with these assertions.

```ts
expect(fit('screen',{width:1000,height:2000},{width:800,height:600})).toBe(0.3);
expect(hiddenWhileFocused()).toBe(false)
```

- [ ] Run `npm run test:run -- src/features/reader/components/ReaderControls.test.tsx` and confirm the feature is missing.
- [ ] Add fit presets, pointer-centered zoom, bounded drag pan, fullscreen toggle and Escape handling.
- [ ] Refit on resize.
- [ ] Distinguish dragging from page clicks.
- [ ] Lazy-render a bounded thumbnail strip with jump buttons.
- [ ] Hide after two idle seconds unless focused.
- [ ] Verify keyboard reachability, narrow windows and reduced motion.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Add immersive controls`.

### 6. Resume after a restart

**Files** `src/lib/storage/db.ts`, `src/lib/storage/progress.ts`, `src/app/use-preferences.ts`, `src/lib/files/source.ts`, `src/features/reader/hooks/use-reader.ts`, `src/app/App.tsx`

**Interface** `resolveBook(file:File,handle?:FileSystemFileHandle): Promise<string> → savePosition(id:string,index:number,offset:number): Promise<void>`

- [ ] Add the regression case in `src/lib/storage/progress.test.ts` with these assertions.

```ts
await savePosition('a',6,0.4);
expect(await reopen('a')).toMatchObject({index:6,offset:0.4});
expect(await reopen('b')).toBeNull()
```

- [ ] Run `npm run test:run -- src/lib/storage/progress.test.ts` and confirm the feature is missing.
- [ ] Use versioned IndexedDB with stable IDs.
- [ ] Match handles by same entry.
- [ ] For plain files suggest matches by name, size and modified time. Confirm before linking to existing history.
- [ ] Save on page changes, throttle fractional scroll offsets and flush on hide.
- [ ] Clamp restored positions.
- [ ] Store mode, direction and fit in chrome.storage.local.
- [ ] Test closing immediately after a turn and a denied write with a visible warning.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Resume after a restart`.

### 7. Index local collections

**Files** `src/features/library/index.ts`, `src/features/library/api/import.ts`, `src/features/library/api/covers.ts`, `src/features/library/components/LibraryPage.tsx`, `src/lib/storage/db.ts`, `src/lib/files/source.ts`, `src/app/App.tsx`

**Interface** `resolveBook → scan(root:FileSystemDirectoryHandle): AsyncGenerator<string> yielding comic IDs`

- [ ] Add the regression case in `src/features/library/api/import.test.ts` with these assertions.

```ts
expect(await scanTwice(root)).toHaveLength(2);
expect(await statusAfterDenial(id)).toBe('reconnect')
```

- [ ] Run `npm run test:run -- src/features/library/api/import.test.ts` and confirm the feature is missing.
- [ ] Add single and multiple file imports and recursive folder scans with cancellation, progress and per-file failures.
- [ ] Store root and relative path.
- [ ] Deduplicate identical handles across imports.
- [ ] On rescan flag missing entries and invalidate changed covers.
- [ ] Generate small first-page covers on demand.
- [ ] Offer user-triggered reconnect, preserve metadata and verify identity before relinking.
- [ ] Test two same-named books in separate folders.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Index local collections`.

### 8. Browse and organize

**Files** `src/features/library/components/LibraryPage.tsx`, `src/features/library/components/LibraryPage.module.scss`, `src/features/library/hooks/use-library.ts`, `src/features/library/utils/series.ts`, `src/lib/storage/db.ts`, `src/app/App.tsx`

**Interface** `scan output → nextInSeries(id:string): Promise<string|null>`

- [ ] Add the regression case in `src/features/library/utils/series.test.ts` with these assertions.

```ts
expect(await orderVolumes(['10','2','1'])).toEqual(['1','2','10']);
expect(await nextInSeries(lastId)).toBeNull()
```

- [ ] Run `npm run test:run -- src/features/library/utils/series.test.ts` and confirm the feature is missing.
- [ ] Build grid/list, lazy covers, favorites, progress badges, title/series search and status filters.
- [ ] Sort recent opens by time and exclude finished or untouched books from Continue Reading.
- [ ] Infer series from folder and volume from filename, allow manual corrections that survive rescans.
- [ ] Restore browse state on return.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Browse and organize`.

### 9. Bookmark and advance chapters

**Files** `src/lib/storage/bookmarks.ts`, `src/features/reader/hooks/use-reader.ts`, `src/features/reader/components/ReaderControls.tsx`, `src/features/library/index.ts`, `src/app/App.tsx`

**Interface** `nextInSeries → toggleBookmark(id:string,index:number): Promise<boolean>`

- [ ] Add the regression case in `src/app/chapters.test.tsx` with these assertions.

```ts
expect(await toggleBookmark('a',4)).toBe(true);
expect(await bookmarksAfterRestart('a')).toEqual([4]);
expect(await advancePastEnd(lastId)).toBeNull()
```

- [ ] Run `npm run test:run -- src/app/chapters.test.tsx` and confirm the feature is missing.
- [ ] List, jump to and remove bookmarks per comic.
- [ ] On forward navigation beyond the end, mark complete and automatically open the next ordered chapter if enabled.
- [ ] In scroll mode require a further downward action at the bottom.
- [ ] Stop at series end, ambiguous order or unavailable source.
- [ ] Never advance on preload.
- [ ] Test RTL and repeat events.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Bookmark and advance chapters`.

### 10. Package and verify the offline release

**Files** `README.md`, `THIRD_PARTY_NOTICES.md`, `scripts/audit.mjs`, `tests/manual.md`, `package.json`

**Interface** `dist/ → audit(dir:string): Promise<void>`

- [ ] Add the regression case in `scripts/audit.test.ts` with these assertions.

```ts
await expect(audit(remoteScriptFixture)).rejects.toThrow();
await expect(audit('dist')).resolves.toBeUndefined()
```

- [ ] Run `npm run test:run -- scripts/audit.test.ts` and confirm the feature is missing.
- [ ] Reject remote executable references and unexpected host access.
- [ ] Record dependency licenses, build and Developer Mode instructions, reconnect steps and data removal behavior.
- [ ] Run the release checks below and record Chrome version, machine and measurements.
- [ ] Repeat the focused test and run `npm run build`. Both must pass.
- [ ] Stage only this task's changes and commit as `Package and verify the offline release`.

## Release checks

- [ ] Run `npm ci`, `npm run lint`, `npm run test:run`, `npm run build` and `node scripts/audit.mjs dist` in sequence. Require all to exit successfully.
- [ ] Load dist/ unpacked in a clean Chrome profile. Disconnect before first launch. Complete both milestone demonstrations and verify zero outgoing extension requests.
- [ ] Test generated 1-, 4- and 5-page books, a corrupt entry between good pages, a non-ZIP and a mixed folder. Confirm recovery without reloading the tab.
- [ ] Stress a 300-page archive with 4000 × 6000 images. Record first paint, page turn latency and memory across three traversals. Verify the live URL count tracks the viewing window, falls to zero on close and memory does not grow with each pass. Tune cache limits before release.
- [ ] Revoke folder access, restart, cancel reconnect, then grant access. Confirm favorites, manual order, bookmarks and position survive. Remove a library record and verify the original remains.

## Later roadmap

**Phase 3 · Medium.** First extract a shared page source using the task 2 contract. Evaluate a separately licensed, locally bundled RAR decoder for CBR and a local PDF renderer independently. Require offline rendering, cancellation, invalid-file recovery and the same memory checks before accepting either. Add reversible brightness and contrast controls, local reading statistics that exclude idle time and remappable shortcuts with conflict detection and reset. Verify settings survive restart.

**[Phase 4 · High priority](2027-01-02-phase-4-integrations.md).** Tasks 07a–07c established local providers and [D-04](../../decisions/storage-providers.md). Task 08a defined portable identities and records. Task 08b verified offline reconciliation on simulated devices. The Electron shell and native storage precede Drive selection, browsing and reading in 07c1–07d. Tasks 07e–07f add offline pinning and adaptive prefetch. Task 07g is an optional CBZ range experiment. Tasks 08a–08d cover separately enabled progress and bookmark sync and a unified library. Check connected reliability before each release. Preserve the offline extension. Explorer Tasks 03–06 and Phase 3 Tasks 19–21 remain deferred.

**[Phase 5 · Shell and native storage complete](2027-01-02-phase-4-integrations.md#future-phase-5--electron-desktop-adaptation).** Resume Drive account integration in 07c1. Desktop library migration and Windows packaging remain pending. Evaluate macOS and Linux after Windows. Desktop does not require a cloud account. Future providers include OneDrive and WebDAV/NAS.
