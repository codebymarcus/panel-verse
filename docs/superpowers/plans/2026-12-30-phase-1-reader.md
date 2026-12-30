# Phase 1 · Offline CBZ reader implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From a docs-only folder, deliver an unpacked Chrome extension that opens, navigates and resumes one local CBZ offline.

**Architecture:** A Manifest V3 action opens a React tab. The reader owns a session backed by one archive worker, a bounded page cache and local persistence. The action worker never owns a book.

**Tech Stack:** Git, npm, React 19, TypeScript, Vite, Sass modules, zip.js, Vitest, Testing Library, IndexedDB and chrome.storage.local.

**Spec:** [Design](../specs/2026-12-30-cbz-reader-design.md) · [Parent roadmap](2026-12-30-cbz-reader.md) tasks 1–6. Use this checklist for Phase 1 execution.

## Global Constraints

- Completely offline functionality. No backend or server required. No account or registration required.
- No uploading comics to external services. Read originals without modifying them.
- Free and open-source dependencies. All executable dependencies must be packaged locally.
- Local installation through Chrome Developer Mode. No remote scripts, analytics or host permissions.
- Defer folders, library views, favorites, bookmarks and chapter advancement to Phase 2. Do not scaffold those features.

## Review Focus

- A cancelled picker leaves the current comic open (06).
- A slow page from the previous book never replaces a new page (10).
- A lone final manga page remains reachable (12).
- Focused controls remain visible during keyboard use (17).
- Different comics sharing a filename keep independent progress (19).

## Architecture and file ownership

Follow the [dashboard snapshot](https://github.com/codebymarcus/crypto-market-dashboard/tree/1474df7f5f51b9e675fc21a1929c5c331092121b) for feature boundaries, aliases, colocated tests and styles. Skip HTTP clients, query caching, global state packages and component tiers.

| Path | Responsibility |
|---|---|
| public/manifest.json, src/extension/action.ts | Declare the extension and launch the tab |
| index.html, src/main.tsx, src/app/App.tsx | Bootstrap React and pass preferences to ReaderPage |
| src/features/reader/index.ts | Public feature exports only |
| src/features/reader/components/ | ReaderPage, viewport, controls and thumbnails with adjacent .module.scss |
| src/features/reader/hooks/ | Session lifetime, input, progress and scroll effects |
| src/features/reader/utils/ | Pure layout, navigation, fit and cache policies |
| src/lib/files/, src/lib/archive/, src/lib/storage/ | Browser adapters, worker protocol and durable records |
| src/styles/, src/index.scss, src/test/ | Global theme and focus rules, test setup and generated fixtures |

Imports flow from app through the reader public entry to feature internals and lib. Lib never imports React or a feature. Keep controls local until a second feature needs them. Create paths as needed. Below, R/ means src/features/reader/ and L/ means src/lib/.

**Contracts** (shared by the tasks below)

```ts
type Source = { file: File; handle?: FileSystemFileHandle }
type Archive = { count: number; page(index: number): Promise<Blob>; close(): void }
type Mode = 'single' | 'spread' | 'continuous'
type Fit = 'width' | 'height' | 'screen'
type Prefs = { mode: Mode; rtl: boolean; fit: Fit }
type Position = { bookId: string; index: number; offset: number }
```

Use zero-based indices internally, one-based labels and an offset from 0 to 1 within the current page. Store source and archive contracts alongside their adapters, Prefs in R/types.ts and Position in L/storage/progress.ts. The reader hook owns mutable resources in refs. UI state contains the current index, view settings, visible URLs and loading or error status.

## A · Local repository and tooling

### 01 · Establish the Git baseline

- [ ] In PowerShell at the project root run `git status`. At planning time only docs/ exists and this is not a repository. If already initialized, inspect the root and preserve existing history.
- [ ] For a fresh repository run `git init -b main`.
- [ ] Check `git config --get user.name` and `git config --get user.email`. Use the user's chosen identity. Set missing values locally only after obtaining them.
- [ ] Add .gitignore for node_modules/, dist/, coverage/, *.tsbuildinfo, .env*, *.cbz, *.cbr and local test profiles. Keep package-lock.json tracked.
- [ ] Add .gitattributes with `* text=auto eol=lf`. Start README.md with the offline goal, local setup and privacy boundary.
- [ ] Run `git check-ignore sample.cbz dist/index.html node_modules/example` and expect all three paths.
- [ ] Run `git add -- .gitignore .gitattributes README.md docs/superpowers` and review `git diff --cached --stat`.
- [ ] Run `git commit -m "chore: establish project baseline"` and confirm a clean `git status --short`.
- [ ] Create the local working branch with `git switch -c phase-1/reader`. No remote creation, publishing or push.

### 02 · Configure the toolchain in place

- [ ] Record `node --version`, `npm.cmd --version` and `git --version` in setup notes. Observed v26.13.0, 11.20.0 and 2.47.0.windows.2. Verify compatibility during install.
- [ ] Run `npm.cmd init -y`. Set package name comic-reader, private true and type module. Keep existing docs intact.
- [ ] Run `npm.cmd install react@19 react-dom@19`.
- [ ] Run `npm.cmd install -D vite @vitejs/plugin-react typescript @types/react@19 @types/react-dom@19 @types/node @types/chrome sass eslint @eslint/js typescript-eslint eslint-plugin-react-hooks vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event`.
- [ ] Configure strict tsconfig.json, vite.config.ts and vitest.config.ts with matching @/ → src/ resolution. Use React JSX, relative Vite base and jsdom with src/test/setup.ts importing jest-dom/vitest and registering cleanup.
- [ ] Configure eslint.config.js for TypeScript and React hooks. Ignore build output.
- [ ] Define scripts dev = vite, lint = eslint ., test = vitest, test:run = vitest run, build = tsc -b && vite build. Dev is optional for UI work. Chrome loads only dist/.
- [ ] Run `npm.cmd ci` then `npm.cmd run test:run -- --passWithNoTests`. Expect clean install and runner startup. Remove the empty-suite exception from subsequent runs.
- [ ] Review the configuration and lockfile, then commit as `chore: configure React TypeScript and test tooling`.

## Execution convention for 03–20

Each numbered task is one commit. Use the listed title as its commit message. For each test create a sibling .test.ts or .test.tsx beside the first listed module, with the named scenario and assertions below. Fixture helpers represent actions to implement in tests. Before committing run `git add -- <task paths>` with expanded paths and inspect `git diff --cached --check`. Include lockfile changes. Run the full lint, test and build suite at each milestone.

## B · Architecture and Chrome shell

### 03 · Compose the reader feature

`src/app/App.tsx` · `R/index.ts` · `R/components/ReaderPage.tsx` · `R/types.ts` · `src/main.tsx` · `index.html`

- [ ] Write the failing case in `src/app/App.test.tsx` — `render(<App />); expect(screen.getByRole('button',{name:'Open CBZ'})).toBeVisible()`.
- [ ] Run `npm.cmd run test:run -- src/app/App.test.tsx` and confirm the missing behavior.
- [ ] Export ReaderPage through the feature index.
- [ ] Render the empty state through App and mount with createRoot.
- [ ] Build and verify dist/index.html references local assets.
- [ ] Repeat the focused run. Expect green before committing this task.

### 04 · Establish the dark responsive layout

`R/components/ReaderPage.tsx` · `R/components/ReaderPage.module.scss` · `src/index.scss` · `src/styles/_theme.scss`

- [ ] Write the failing case in `src/features/reader/components/ReaderPage.test.tsx` — `expect(screen.getByRole('main')).toContainElement(screen.getByRole('button',{name:'Open CBZ'}))`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/ReaderPage.test.tsx` and confirm the missing behavior.
- [ ] Set dark theme tokens, focus rings and reduced-motion rules.
- [ ] Keep layout styles scoped.
- [ ] Check 360px and 1440px widths for visible actions and no horizontal overflow.
- [ ] Repeat the focused run. Expect green before committing this task.

### 05 · Launch the unpacked extension

`src/extension/action.ts` · `public/manifest.json` · `vite.config.ts`

- [ ] Write the failing case in `src/extension/action.test.ts` — `await openReader(); expect(createTab).toHaveBeenCalledWith({url:chrome.runtime.getURL('index.html')})`.
- [ ] Run `npm.cmd run test:run -- src/extension/action.test.ts` and confirm the missing behavior.
- [ ] Declare MV3, action, storage permission and module service worker action.js.
- [ ] Emit the action entry with a stable filename.
- [ ] Register the click listener at module scope.
- [ ] Load dist/ via chrome://extensions with Developer Mode.
- [ ] Stop any dev server and click the toolbar icon offline.
- [ ] Expect one full tab per click and no extension errors.
- [ ] Repeat the focused run. Expect green before committing this task.

## C · First readable comic

### 06 · Accept picker and drop input

`L/files/source.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/lib/files/source.test.ts` — `expect(await cancelPicker()).toBeNull(); expect(activeTitle()).toBe('Original.cbz')`.
- [ ] Run `npm.cmd run test:run -- src/lib/files/source.test.ts` and confirm the missing behavior.
- [ ] Implement pick(): Promise<Source
- [ ] null> and fromDrop(files:FileList): Source.
- [ ] Accept one case-insensitive .cbz.
- [ ] Use a file input fallback and prevent browser drop navigation.
- [ ] Repeat the focused run. Expect green before committing this task.

### 07 · Index entries without extracting pages

`L/archive/entries.ts` · `src/test/fixtures.ts`

- [ ] Write the failing case in `src/lib/archive/entries.test.ts` — `expect(sortedNames(['10.jpg','2.jpg','.x.png','__MACOSX/a.jpg','note.txt'])).toEqual(['2.jpg','10.jpg'])`.
- [ ] Run `npm.cmd run test:run -- src/lib/archive/entries.test.ts` and confirm the missing behavior.
- [ ] Install @zip.js/zip.js.
- [ ] Generate numbered test archives.
- [ ] Implement pageIndices(names:string[]): number[] returning original indices sorted by numeric full path with stable ties.
- [ ] Cover nested folders, duplicate basenames and JPEG, PNG, WebP, GIF and AVIF.
- [ ] Exclude hidden segments and directories.
- [ ] Repeat the focused run. Expect green before committing this task.

### 08 · Extract requested pages in a worker

`L/archive/archive.ts` · `L/archive/archive.worker.ts` · `L/archive/protocol.ts`

- [ ] Write the failing case in `src/lib/archive/archive.test.ts` — `expect(await extractionCountAfterOpen()).toBe(0); expect(await requestedIndices(2)).toEqual([2])`.
- [ ] Run `npm.cmd run test:run -- src/lib/archive/archive.test.ts` and confirm the missing behavior.
- [ ] Implement openArchive(file:File): Promise<Archive>.
- [ ] Use a Vite module worker with request IDs for open, page and close.
- [ ] Run zip.js inside it with nested workers disabled.
- [ ] Return Blobs only on demand.
- [ ] Reject invalid indices.
- [ ] On close reject pending calls and terminate the worker.
- [ ] Verify real decoding from the packaged tab.
- [ ] Repeat the focused run. Expect green before committing this task.

### 09 · Recover from invalid archives

`L/archive/limits.ts` · `L/archive/archive.worker.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/lib/archive/limits.test.ts` — `await expect(openArchive(truncated)).rejects.toThrow(); expect(await canRetry()).toBe(true)`.
- [ ] Run `npm.cmd run test:run -- src/lib/archive/limits.test.ts` and confirm the missing behavior.
- [ ] Map empty, encrypted, corrupt and over-limit inputs to actionable messages.
- [ ] Start with configurable 10000 entries and 128 MiB per extracted page.
- [ ] Check declared sizes and enforce streamed byte limits.
- [ ] Test thresholds with small injected limits.
- [ ] Abort excess output, release resources and open a valid archive afterward.
- [ ] Revisit limits during stress testing.
- [ ] Repeat the focused run. Expect green before committing this task.

### 10 · Render the first page safely

`R/hooks/use-reader.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/features/reader/hooks/use-reader.test.ts` — `await replaceBookBeforeLoad(); expect(visibleBook()).toBe('new.cbz'); expect(oldArchive.close).toHaveBeenCalled()`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/hooks/use-reader.test.ts` and confirm the missing behavior.
- [ ] Implement useReader() with open(source:Source), show(index:number) and close().
- [ ] Display the first image via object URL.
- [ ] Ignore obsolete session results.
- [ ] Revoke URLs on replacement and unmount.
- [ ] Verify a real drop shows page 1 offline.
- [ ] Test a failed image decode with a skip action and React Strict Mode cleanup.
- [ ] Repeat the focused run. Expect green before committing this task.

## D · Navigation and reading modes

### 11 · Navigate and bound page memory

`R/utils/cache.ts` · `R/hooks/use-reader.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/features/reader/utils/cache.test.ts` — `await jumpThenResolveInReverse(2,40); expect(visible()).toEqual([40]); expect(retained()).toBeLessThanOrEqual(3)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/utils/cache.test.ts` and confirm the missing behavior.
- [ ] Clamp show to valid pages.
- [ ] Add arrow keys, click regions, page count and range input.
- [ ] Prioritize visible pages then one adjacent page on each side.
- [ ] Cap concurrent extractions at two.
- [ ] Discard stale responses, evict unused URLs and pause speculative work under pressure.
- [ ] Test first and last boundaries.
- [ ] This is the prototype checkpoint.
- [ ] Repeat the focused run. Expect green before committing this task.

### 12 · Support spreads and manga direction

`R/utils/layout.ts` · `R/hooks/use-reader.ts`

- [ ] Write the failing case in `src/features/reader/utils/layout.test.ts` — `expect(spread(0,4,true)).toEqual([0]); expect(spread(2,4,true)).toEqual([2,1]); expect(spread(3,4,true)).toEqual([3])`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/utils/layout.test.ts` and confirm the missing behavior.
- [ ] Implement spread(index:number,count:number,rtl:boolean):number[].
- [ ] Keep the cover alone.
- [ ] Advance by logical spread.
- [ ] Mirror horizontal keys, edge clicks and placement in RTL.
- [ ] Test 1, 4 and 5 pages.
- [ ] Keep the selected page visible across mode changes and expand cache to cover the visible spread.
- [ ] Repeat the focused run. Expect green before committing this task.

### 13 · Virtualize continuous scrolling

`R/components/ContinuousPages.tsx` · `R/hooks/use-scroll.ts`

- [ ] Write the failing case in `src/features/reader/components/ContinuousPages.test.tsx` — `expect(anchorAfterResize()).toBe(12); expect(mountedImages()).toBeLessThanOrEqual(visibleCount()+2)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/ContinuousPages.test.tsx` and confirm the missing behavior.
- [ ] Use measured placeholders and IntersectionObserver.
- [ ] Render visible pages plus neighbors, update the current page at the viewport center and preserve its fractional offset as dimensions resolve.
- [ ] Verify vertical order stays top to bottom in RTL and scrubbing to a distant page does not decode intervening pages.
- [ ] Repeat the focused run. Expect green before committing this task.

## E · Immersive controls

### 14 · Compute fit and zoom

`R/utils/fit.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/features/reader/utils/fit.test.ts` — `expect(scaleFor('screen',1000,2000,800,600)).toBe(0.3)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/utils/fit.test.ts` and confirm the missing behavior.
- [ ] Implement scaleFor(fit:Fit,w:number,h:number,vw:number,vh:number):number using width, height or the smaller ratio.
- [ ] Measure combined spread bounds.
- [ ] Add zoom in, out and reset.
- [ ] Recalculate on resize and preserve the pointer anchor during manual zoom.
- [ ] Repeat the focused run. Expect green before committing this task.

### 15 · Separate panning from navigation

`R/hooks/use-pan.ts` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/features/reader/hooks/use-pan.test.ts` — `await dragBy(50); expect(currentIndex()).toBe(2)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/hooks/use-pan.test.ts` and confirm the missing behavior.
- [ ] Use pointer capture, clamp pan to scaled bounds and suppress page clicks after a drag beyond 5 CSS pixels.
- [ ] Test simple clicks, pointer cancellation and ordinary wheel scrolling in continuous mode.
- [ ] Repeat the focused run. Expect green before committing this task.

### 15a · Center and restore zoom on double-click

`R/hooks/use-zoom.ts` · `R/hooks/use-pan.ts` · `R/components/PageCanvas.tsx` · `R/hooks/use-scroll.ts`

- [ ] Write a failing test in `src/features/reader/hooks/use-zoom.test.ts` for double-clicking an off-center detail, then double-clicking again to restore the original view.
- [ ] Run `npm.cmd run test:run -- src/features/reader/hooks/use-zoom.test.ts` and confirm the missing behavior.
- [ ] On the first double-click, save the current fit, zoom, page and scroll position. Magnify the clicked image and center the clicked point in the reading area, clamping to the available bounds near edges.
- [ ] On the next double-click anywhere on the image, restore the saved view, even after panning. Clear the saved view on a book change or explicit page jump.
- [ ] Keep a double-click in an edge navigation region from turning pages. Preserve single-click navigation, drag panning, Ctrl + wheel zoom and toolbar actions.
- [ ] Test both halves of a spread, single pages, landscape images, manga direction and continuous scrolling. Verify restoration from a non-default zoom and scroll position.
- [ ] Repeat the focused run and verify the gesture in the unpacked Chrome extension before committing.

### 16 · Add thumbnail jumps

`R/components/ThumbnailStrip.tsx` · `R/hooks/use-reader.ts`

- [ ] Write the failing case in `src/features/reader/components/ThumbnailStrip.test.tsx` — `await clickThumbnail(8); expect(currentIndex()).toBe(7)`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/ThumbnailStrip.test.tsx` and confirm the missing behavior.
- [ ] Generate reduced thumbnails for the visible strip only.
- [ ] Reuse the extraction queue at lower priority and give buttons accessible page labels.
- [ ] Cancel queued thumbnail work on close and release thumbnail URLs.
- [ ] Verify rapid scrolling cannot block page turns.
- [ ] Repeat the focused run. Expect green before committing this task.

### 17 · Manage fullscreen and control visibility

`R/components/ReaderControls.tsx` · `R/components/ReaderPage.tsx`

- [ ] Write the failing case in `src/features/reader/components/ReaderControls.test.tsx` — `await focusAndWait(2100); expect(toolbar()).toBeVisible()`.
- [ ] Run `npm.cmd run test:run -- src/features/reader/components/ReaderControls.test.tsx` and confirm the missing behavior.
- [ ] Toggle fullscreen from a user action.
- [ ] Follow fullscreenchange and handle refusal.
- [ ] Hide idle controls after 2 seconds unless focused, hovered or interacting.
- [ ] Test Escape, mouse movement, keyboard focus, reduced motion and arrow keys inside the slider without duplicate page turns.
- [ ] Repeat the focused run. Expect green before committing this task.

## F · Resume and preferences

### 18 · Persist reader preferences

`src/app/use-preferences.ts` · `src/app/App.tsx` · `R/index.ts`

- [ ] Write the failing case in `src/app/use-preferences.test.ts` — `expect(await readPrefs()).toEqual({mode:'single',rtl:false,fit:'screen'})`.
- [ ] Run `npm.cmd run test:run -- src/app/use-preferences.test.ts` and confirm the missing behavior.
- [ ] Expose Prefs from the feature entry.
- [ ] Implement readPrefs():Promise<Prefs> and savePrefs(prefs:Prefs):Promise<void> via chrome.storage.local.
- [ ] Validate fields and hydrate before writing.
- [ ] Test missing and invalid values, failed writes and restoration after reopening the tab.
- [ ] Repeat the focused run. Expect green before committing this task.

### 19 · Resolve a stable book identity

`L/storage/db.ts` · `L/files/source.ts`

- [ ] Write the failing case in `src/lib/storage/db.test.ts` — `expect(await resolveBook(a)).not.toBe(await resolveBook(b))`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/db.test.ts` and confirm the missing behavior.
- [ ] Install fake-indexeddb as a dev dependency.
- [ ] Open version 1 with books and positions stores keyed by bookId.
- [ ] Implement resolveBook(source:Source):Promise<string> using stable IDs and handle identity.
- [ ] Use same-named files from different folders in the test.
- [ ] For plain files suggest name, size and timestamp matches, require confirmation for uncertain relinks and preserve history on permission denial.
- [ ] Repeat the focused run. Expect green before committing this task.

### 20 · Save and restore reading position

`L/storage/progress.ts` · `R/hooks/use-reader.ts` · `R/hooks/use-scroll.ts`

- [ ] Write the failing case in `src/lib/storage/progress.test.ts` — `await savePosition({bookId:'a',index:6,offset:0.4}); expect(await loadPosition('a')).toMatchObject({index:6,offset:0.4})`.
- [ ] Run `npm.cmd run test:run -- src/lib/storage/progress.test.ts` and confirm the missing behavior.
- [ ] Implement savePosition(p:Position):Promise<void> and loadPosition(bookId:string):Promise<Position
- [ ] null>.
- [ ] Restore before writing defaults.
- [ ] Save turns immediately, throttle scroll writes to 250 ms and flush on visibility loss.
- [ ] Repeat the focused run. Expect green before committing this task.

## G · Phase 1 acceptance

### 21 · Verify an offline production build

- [ ] Add tests/manual.md and THIRD_PARTY_NOTICES.md. Document licenses, build commands, Load unpacked, reselecting files and data removal in README.md.
- [ ] Run `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run test:run` and `npm.cmd run build`. Each must exit successfully.
- [ ] Load the rebuilt dist/ in a clean Chrome profile with networking disabled. Confirm no remote requests, missing worker assets, console errors or extension policy violations.
- [ ] Open a generated 5-page book by picker and drop. Check single, spread, vertical, RTL, zoom, fullscreen, thumbnails and keyboard navigation. Restart Chrome, reselect the file and verify the correct page and settings.
- [ ] Double-click an off-center detail to bring it into the center, pan, then double-click again to restore the prior view. Repeat near a page edge and verify that neither double-click turns the page.
- [ ] Follow an invalid archive with a valid one. Confirm no reload is necessary and originals remain unchanged.
- [ ] Traverse a generated 300-page 4000 × 6000 book three times. Record hardware, Chrome version, first paint, page latency and memory. Check that retained page URLs stay within the viewport plus two neighbors, thumbnails are separately bounded and all URLs are released on close. Investigate sustained memory growth before acceptance.
- [ ] Record results and any failing scenarios in tests/manual.md. Fix failures and rerun. Commit as `docs: record Phase 1 offline acceptance`.

### 22 · Review the local branch

- [ ] Run `git diff --check main...HEAD`, `git diff --stat main...HEAD` and `git log --oneline main..HEAD`. Check for unintended permissions, private files and generated artifacts.
- [ ] Confirm `git status --short` is empty. Leave the reviewed local branch ready for integration. Publishing and Phase 2 remain separate decisions.

**Milestones** — 01–05 installable shell · 06–11 readable prototype · 12–17 complete controls · 18–20 restart recovery · 21–22 acceptance. Revisit the original time estimates after 11 using measured effort.
