# Panel Verse progress

## Current checkpoint

Release [v0.13.0](CHANGELOG.md#0130---2027-01-02) — 2027-01-02 on `phase-3/extended-reader`. Includes the extended reader, Electron preview and Drive library through 07d1. Verified isolated npm ci, lint, 348 tests, production extension build, storage-only audit and manifest 0.13.0. Offline Chrome 161 imported a folder and restored page 3 and its bookmark after reload with zero remote requests. Release publication targets this branch and its annotated tag only. Live Google checks and desktop packaging remain pending.

**Next up is Phase 4 Task 07e — [manage persistent offline storage](docs/superpowers/plans/2027-01-02-phase-4-integrations.md#07e--manage-persistent-offline-storage).** Evaluate private archive storage, usage limits and recovery. Keep 07c1 live renewal, account switching and revocation checks pending. Explorer Tasks 03–06 remain deferred.

Task 07d1 — Drive shelf parity completed before 07e. Added local progress and favorites by edition, status filters, title, recent and progress ordering, grid and list views and reader return navigation. Visible cards reuse offline covers, cached first pages and optional small Google previews without sending credentials to image hosts. Missing or private previews can show placeholders until page one is decoded. Verified 348 tests, lint, desktop and extension builds and the offline audit. The disposable Electron probe used 14 simulated entries to check both cover paths, favorite before first read, page 2, search, sort, format, view, focus, scroll and saving offline. No live Drive account tested. The desktop build size warning remains.

Extra enhancement before 07e — optional full Drive folder scans. Picker still uses drive.file. Settings → Google Drive → Enable full folder scans requests drive.readonly separately for the same account and rescans the existing roots. Verified 346 tests, lint, desktop and extension builds, offline audit and simulated Electron upgrade from one visible file to two, reading and offline restart. Desktop Vite chunk size warning remains. Next live check is approval and the Ultimate Marvel folder count. No Google session was changed during testing.

Task 07d implemented for Electron. Read stages temporary Chromium Blobs up to 256 MiB. Save offline validates page one and atomically adds the file and catalog record in desktop IndexedDB v4. Account, item and revision separate progress and copies. Edit → Remove download keeps progress. All 345 tests passed, plus lint, both builds and the offline extension audit. A disposable Electron probe with simulated Google responses verified navigation, zoom, page 2 resume offline, disconnect, restart and removal. Live Drive media and real disk exhaustion remain unverified. See [manual checks](tests/manual.md#phase-4-task-07d--drive-reading-in-electron).

Task 07c2 completed for authorized metadata. A live folder test returned only one comic in a populated folder. Treat folder results as potentially partial and keep drive.file. Added a searchable library section, natural sort, format filtering, paginated metadata refresh and an account- and selection-scoped IndexedDB index for remembered sessions. Session-only browsing stays in memory. Full scoped rescans replace incremental Drive Changes. No remote thumbnails or archive transfers. All 340 tests passed including a 2,000-item simulated scan. Verified lint, both builds, extension audit and simulated Electron library search, filtering, refresh and disconnect. The updated library view has not been tested against a live account.

Folder preview added on 2027-01-02. Kept drive.file, enabled folder selection, scoped metadata queries to visible descendants and added Refresh selection. No archive transfers, broader scope or persistent library index. All 333 tests passed, plus lint, desktop build, extension build, offline audit and a disposable Electron probe with simulated Google responses. Tests cover pagination, nested paths, newly visible comics, unrelated items, empty results, denial and interrupted refresh.

Added desktop-only account settings, client JSON import, system-browser OAuth with PKCE, loopback callback, selected metadata checks, optional protected refresh storage and disconnect. The sandbox blocked loopback fetches. All 331 tests passed with localhost access including both Chrome probes. Lint, desktop and extension builds and offline audit passed. A disposable Electron profile exercised setup, selection, check and disconnect using a synthetic client and simulated Google responses. No live sign-in, archive transfer or synchronization occurred.

Phase 5 Task 02 completed on 2027-01-02. Added native directory selection, bounded metadata scans, rescan and reconnect, cancellation and cleanup of unused desktop links. Fixed a delayed focus change during folder navigation. The disposable Windows Electron probe supplied a simulated native dialog result and verified real nested files, rejected raw paths, restart, rename confirmation, direct reading, original bytes and cleanup while keeping history. Automated tests covered cancellation, identity and bookmark preservation and failed reconnect rollback. After correcting a Node environment guard and the focus race, all 326 tests including both Chrome probes passed. Lint, desktop and extension builds, offline audit and the final Electron probe passed. Updated Unreleased and README.

Desktop import fix on 2027-01-02. The isolated preload links disk-backed files by opaque ID. Older cards need Locate once. The Electron smoke test verified repeat import without duplicates, one-time legacy relinking, restart, opening a multi-chunk CBZ from the card without a picker, rejection of a path passed as an ID, and CBR/PDF rendering. Desktop build, lint, extension build and offline audit passed. A library focus test failed once and passed in isolation and on the full rerun (322 passed including both Chrome probes). Updated Unreleased. Task 02 subsequently added cleanup for unused links.

Phase 5 Task 01 completed on 2027-01-02. Added a separate desktop build, sandboxed Electron 45.8.3 shell, platform settings and offline smoke test. The installer stalled locally, so the Windows runtime was downloaded from the official release and checked against the pinned package checksum. A disposable Electron profile verified offline reload, persisted reading mode, CBZ via Open comic and CBR/PDF drops with rendered first pages and no observed HTTP requests during the offline test. All 322 tests including both Chrome probes passed, plus lint, desktop build, extension build and offline audit. Unreleased records the preview. The desktop library is separate and file input may require Locate after restart.

Task 08b completed on 2027-01-02. Added a durable per-edition IndexedDB queue, a simulated revision log and a standalone conflict chooser. Two simulated devices converged after both reconnect orders. Covered backward reading, completion, independent bookmarks, deletion conflicts, duplicates, interrupted delivery, clock skew, stale choices and incompatible records. All 322 tests including both Chrome probes passed with four workers and a 15-second timeout. Lint, build and offline audit passed. No live sync, reader wiring or user-facing release change. Remote writes and consent remain in 08c.

Task 08a completed on 2027-01-02. Added versioned position and bookmark operations, strict serialization and separate device-local IndexedDB bindings. Unknown, ambiguous or changed editions are quarantined. Local copies require confirmation. All 26 focused tests and 311 full tests including both Chrome probes passed, plus lint, build and offline audit. No runtime wiring, sync UI, network access or library migration.

Task 07c completed on 2027-01-02. [D-04](docs/decisions/storage-providers.md) selects opt-in Electron Drive access after the desktop shell and storage boundary. No supported direct selection flow was verified for the current offline extension. All 17 provider tests passed including three simulated consent cases. Lint, build and offline audit passed. No real account, network integration, permission or user-facing change.

Task 07b completed on 2027-01-02. Local selection, drop, imports, scans, covers, Locate and reopen now use the provider bridge without changing the database or manifest. Legacy records, progress, bookmarks, repeat imports and permission recovery were tested with simulated handles. Lint, build and offline audit passed. After pointing the CBR probe at the existing Playwright installation and retrying a timed-out audit test with four workers and a 15-second timeout, all 282 tests passed including both browser probes. Manual Chrome library checks remain optional. No user-facing change.

Task 07a completed on 2027-01-02. Added the read-only provider contract, File bridge and fake provider tests. Mapped browser dependencies in the plan. All 10 provider tests passed. The full suite passed 276 tests and skipped the two optional CBR and PDF fixture probes. Lint, build and offline audit passed. No user-facing changes.

Task 01 completed planning. Task 02 verified the production build and offline audit. Headless Chrome for Testing 153 and 161 on Windows build 26200 did not open the selected CBZ. Chrome 161 used the rebuilt c6d689e package. Both disposable files remained unchanged. No runtime, registration or release changes.

Phase 3 paused by request after 18 of 21 tasks and the separate performance update in `ffe4d67`. Tasks 19–21 remain deferred until explicitly resumed. Start with [Task 19](docs/superpowers/plans/2027-01-01-phase-3-extended-reader.md#task-19--stress-test-supported-formats) if resumed. Phase 3 acceptance and release remain outstanding.

- Last verified on 2027-01-02. Working branch `phase-3/extended-reader` is local. Task 01 maps all 21 tasks to the design and existing code. No runtime changes.
- Task 18 added shared Settings to the library and reader. The initial test failed on the missing component. The focused test and all 266 tests with both probes passed, plus lint, build and offline audit. Chrome 161 offline with reduced motion verified desktop and 320px layout, folder search, page 3, live fit and direction, reloaded preferences, Escape, focus return and Continuous scroll at 340px.
- Task 17 saves shortcut bindings with reader preferences and validates them on load. Initial tests failed on missing validation and reset. All 18 focused and 265 total tests including both browser probes passed, plus build, offline audit and lint. Five offline Chrome 161 launches verified A/D persistence, collision cancellation, reset and fallback from conflicting stored keys while retaining single-page mode and 75% brightness.
- Task 16 added session-only left and right shortcut capture. The first regression failed on the missing shortcuts module. All 3 focused and 262 total tests with both browser probes passed, plus lint, build and offline audit. Offline Chrome 161 verified A/D in both directions, replaced arrows, dialog and slider interaction and modifier guards.
- Task 15 added Library Statistics with loading, empty and retry states and support for older time-only records. The initial test failed on the missing component. All 259 tests including both browser probes, lint, build and offline audit passed. Offline Chrome 161 showed zero totals then 1s, 3 pages and 1 book for pages 1, 2 and 5 and 1394 ms saved. Restart, 320px layout, Escape focus return and Close passed. No remote requests.
- Task 14 stores unique page indexes and a completion flag per comic. Finish saves the flag in the same transaction as the final position. The four initial statistics tests failed on the missing functions. All 16 focused and 255 total tests with both optional probes passed, plus lint, build and offline audit. Chrome 161 verified a cover, spread and centered page counted four unique pages with no extra counts for thumbnails, preview, skipped pages or a failed chapter handoff. Retrying added only the new chapter’s first page. Rereading and finishing twice still counted one completed book after restart. Cancelling removal preserved statistics and confirming cleared them. No HTTP requests observed. Updated README and Unreleased. Inspect panel-verse → statistics in DevTools until Task 15 adds the dialog.
- Task 13 added local per-book activeMs in IndexedDB v3. Timing starts on display, flushes every 15 seconds and at boundaries, pauses after 60 seconds idle or loss of visibility or focus, and uses a Web Lock across tabs. Initial tests caught the missing hook and old schema. All 23 focused and 249 total tests with optional Chrome probes passed, plus lint, build and offline audit. Covered v1 and v2 upgrades, blocking, rollback, removal, concurrent increments, delayed and failed display, idle caps and handoff. Offline Chrome 161 verified no time on covers, paused on blur, resumed in Continuous and stopped on library return and completion. Two concurrent tabs recorded 15.00 seconds at the first flush and 16.53 seconds after handoff, with zero remote requests. Updated README and Unreleased. Inspect panel-verse → statistics in Chrome DevTools after reading. The dashboard is scheduled for Task 15.
- Task 12 saves brightness and contrast through the existing serialized Chrome preferences and adds Reset to default in the sun menu. Missing or invalid percentages fall back to 100 independently. Failed writes retain tab settings and retry on the next change. The initial 12 preference tests failed before implementation. All 33 focused tests and 240 total tests with both optional probes passed, plus lint, build and offline audit. Offline Chrome 161 kept 75% brightness and 125% contrast after library returns, switching comics and restarting. Keyboard Reset restored 100% for both through another restart, preserving single page, Fit height, RTL, auto-advance and the original CBZ SHA-256. No remote requests observed. Updated README and Unreleased. Reload dist, change both sliders, reopen via the library and restart Chrome before and after Reset to default.
- Task 11 added Contrast below Brightness in the sun menu. The two new filter tests initially failed on the missing imageFilter function. Both focused tests, all 230 tests with both optional Chrome probes, lint, build and offline audit passed. Offline Chrome 161 verified keyboard adjustment to 75% brightness and 125% contrast on a spread without replacing image URLs or turning pages, retained both across all layouts, and independently restored each to 100%. Covers, toolbar and thumbnails remained unfiltered. The panel fit 320, 390 and 1280px widths. No remote requests observed. Updated Unreleased and README. Reload dist and test the two sliders in the sun menu. Both still reset on library return until Task 12.
- Task 10 added a session-only brightness slider in the sun menu. The initial focused test failed on the missing adjustments module. All 21 reader tests and 229 total tests with both optional probes passed, plus lint, build and offline audit. Chrome 161 verified keyboard adjustment, 75%, neutral 100% and 125% across reading layouts, unchanged toolbar, thumbnails and covers, and responsive zoom. Checked 50% and 150% on PDF and CBR. Anchoring the panel to the toolbar fixed a narrow-screen overlap at 320px and passed six widths. No HTTP requests observed. Updated Unreleased and README. Reload dist, open a comic, select the sun and use Tab and the arrow keys. Returning to the library ends the session.
- Task 09 enabled PDF in the format registry, file picker, drops and folder scans. Initial tests failed on PDF title and drop handling. Added cover and rescan checks, clarified replacement confirmation and excluded other formats from size/date rename suggestions. All 37 focused and 227 total tests including both optional browser probes passed, plus lint, production build and offline audit. Offline Chrome 161 with generated comics and simulated picker selections verified five cached WebP covers after two imports, CBZ → PDF → CBR → PDF → CBZ handoffs, direct open, drop, 125% zoom, RTL spreads and continuous resume at page 3 after reload. Declining then confirming a four-to-two-page replacement kept distinct same-stem IDs, resumed at page 2 and left page 4 marked Unavailable. No HTTP requests observed. Updated README and Unreleased. Test by reloading dist, importing a mixed folder, bookmarking the last PDF page and syncing a shorter test edition.
- Task 08 implemented the [offline PDF adapter](docs/decisions/pdf.md#task-08-implementation) and audited 200 local resources, including OFL Liberation Sans 2.1.5. The focused test initially failed on the missing module. All 7 adapter and 223 full tests with both Chrome probes passed, plus lint, build, offline audit and the packaged Chrome test. The latter verified first and last page pixels, rotation, repeated 6000 × 4000 PNG output, rejection of damaged and locked files, cancellation, reopening, released canvas, zero remaining workers and no HTTP requests. Fixed a blank-page result for oversized images by checking the worker error and verified the next page renders. The limit covers the surface, not total process memory. Unreleased records packaging. PDF stays unavailable in the library until Task 09.
- Task 07 selected pdfjs-dist 6.5.438 after an isolated offline unpacked Chrome 161 probe. The initial test failed on the missing probe. The generated PDF rendered only the requested page, honored rotation, capped the large JPEG page at 24 million pixels and reopened after render cancellation. No remote requests, controls, dialogs or navigation observed. The decision records asset inventory, timing, reproduction and remaining font, codec and memory checks. All 32 focused tests and 216 full tests with both Chrome probes passed, plus lint, build and offline audit. No production dependency, UI or permission change and no changelog entry.
- Task 06 enabled CBR in the shared registry for import, drop, scanning, Locate and reading. Cards show format alongside progress. Import and scan tests initially failed on unsupported CBR. All 18 focused tests and 211 total tests including the Chrome probe passed, plus lint, production build and offline audit. Offline Chrome 161 with generated files and simulated picker selections verified two imports with three covers, CBZ to CBR to CBZ handoffs, matching Story stems with distinct IDs, cancelled Locate, successful CBR relink and a page 2 bookmark after browser restart. No remote requests observed. A generated 32-page 1600 × 2400 JPEG solid RAR5 issue (105 MiB, 8 MiB dictionary) opened in 204 ms and decoded its last page in 598 ms. The default dictionary variant exceeded the 64 MiB workspace, now explained in the error message. No real-world full issue was available in the workspace. Updated Unreleased and README. Test by reloading dist and importing a mixed folder twice, checking format labels and bookmarking a CBR before reopening.
- Task 05 implemented openCbr in a dedicated worker with pinned local WASM, packaged notices and policy and binary checks. The focused test initially failed on the missing module. All 11 adapter tests and 207 total tests including the optional Chrome probe passed, plus lint, production build and offline audit. Coverage includes ordinary and solid RAR4/5, duplicate names, oversized, encrypted, multipart and truncated archives, termination and reopening. Offline Chrome 161 ran the packaged worker, cancelled open and extraction, then read valid files with no remote requests. The first manual probe assumed archive order for the solid fixture. Correcting it to numeric order verified both pages in 76 ms including open. The separate 16 MiB expansion probe stayed below 96 MiB of WASM memory. These are synthetic fixtures. The decoder bounds extraction internally and returns one whole page per call. Public imports remain CBZ-only until Task 06. Unreleased records the packaging change.
- Task 04 selected @bitplane/rars 0.13.7 for implementation. The isolated Chrome probe passed ordinary and solid RAR4 and RAR5, reverse-order extraction, byte comparisons, cancellation, damaged input and resource-limit checks with zero observed remote requests. The 16 MiB expansion fixture peaked at 66.19 MiB of WASM memory. Fixed two initially failing audit cases for missing and external WASM paths. All 25 focused and 192 full tests passed with the optional probe enabled, plus lint, build and production audit. No decoder or permission changes shipped, so no user-facing changelog entry.
- Task 03 routed reader opens, prepared chapters, cache and covers through PageSource and centralized CBZ format and title handling. Initial tests exposed missing format helpers and the direct cover dependency. All 44 focused and 185 total tests, lint, production build and offline audit passed. Offline Chrome for Testing cancelled two delayed covers, preserved page 3 in all layouts and after reopening, advanced from a five-page CBZ to a ten-page CBZ and saved page 4 independently. Filtering to zero cards left zero active workers and image URLs. No HTTP requests observed. Internal refactor only, so no changelog entry.
- Task 02 added PageSource and openPageSource with the existing CBZ implementation. The new tests first failed on the missing module. All 22 focused page and archive tests, 182 tests overall, lint, production build and offline audit passed. Node tests ran the real CBZ worker handler with simulated message delivery. No user-facing change or changelog entry. Test in Chrome after Task 03 routes the reader and library through the adapter.
- Phase 2 is complete. Release [v0.12.0](CHANGELOG.md#0120---2027-01-01) at `d67bed3` and the annotated tag were pushed to GitHub. Verified the remote branch `phase-2/organization` and peeled tag point to that commit. Chrome displayed the rebuilt ID and restored page 3 with its bookmark. No merge into main.
- v0.12.0 passed clean install, lint, 177 tests, production build, offline audit and manifest verification. Offline Chrome for Testing verified folder import, page 3 and bookmark restoration after reload with zero remote requests observed.
- Task 21 passed clean install, lint, 177 tests, production build, standalone audit and the Phase 1 diff check against `1597d81`. Offline Chrome for Testing verified migration, restart, mixed imports, recovery, chapters, 1,000 cards and 300-page memory checks. Fixed fractional restore rounding and stale cover jobs. Simulated picker and permission responses used real browser handles. Native prompts remain untested.
- Task 20 added a static audit to production builds. All 175 tests passed. After matching the emitted Vite worker URL and fixing CLI output, 18 focused tests, lint and the audited production build passed.
- Previous release [v0.11.0](CHANGELOG.md#0110---2026-12-31) at `f8e245e`. The branch `phase-2/organization` and annotated tag were pushed to GitHub. The previous `phase-2/library` branch was merged into `main` in PR #1 at `47c5cd9`.
- The slider fix at `bafdee0` is included in v0.12.0. It does not advance the roadmap.
- Task 19 is included in v0.12.0. All 156 tests passed. After test fixture refinements, 9 focused tests, lint and production build passed. Tests cover cancellation, rollback, shared cover jobs and unchanged File bytes. Task 21 verified removal and original file hashes in Chrome.
- Release checks passed with a clean install, lint, 152 tests and production build. Chrome for Testing loaded the unpacked v0.11.0 extension, displayed the sample comic on page 7, saved Auto-advance in Chrome storage and offered Locate for page 7 after closing and reopening the tab.
- Task 18 passed six focused chapter tests, 152 tests overall, lint and production build. Headless Edge verified the default off state, direct transition to issue 2 without showing End of Book, the final issue message and recovery when the next file disappeared. Preference persistence tested with simulated Chrome storage. Reload the unpacked extension and verify Auto-advance persists across reader tabs.
- Task 17a passed lint, 145 tests and production build. Headless Edge launches with a shared temporary profile restored the last comic, skipped older unfinished books after completion and resumed a dropped file through Locate on page 5. Closing and opening test tabs restored page 7 at scroll offset 4538 in Continuous RTL mode with simulated preferences. Check native Chrome permission prompts and saved preferences in the unpacked extension. Startup sync runs when the library first appears.
- Task 17 passed focused reader and scroll tests, 140 tests overall, lint and production build. Headless Edge verified Finish on page 10, a cover and title, Read Again on page 1, continuous completion after a new wheel gesture, Back to Library and the Finished filter. Test the unpacked Chrome extension with sample-10-pages.cbz. Physical touch and trackpad gestures still need manual verification.
- Task 16 passed focused storage tests, all 136 tests, lint and production build. Headless Edge saved pages 3 and 2 of sample-10-pages.cbz, restored them in order after refresh, jumped from pages 4–5 to 2–3 and removed page 3. Repeat with Bookmarks in the reader toolbar in Chrome after reloading the extension.
- Task 15 passed 3 focused tests, all 129 tests, lint and the production build. The library resolves the next unique order using manual corrections and ignores UI filters. Ties at the current or next order stop navigation.
- Task 14 passed lint, 126 tests and the production build. Tests cover numeric order 1, 2, 10, ambiguous names, editing, reset and a manual correction to 7 surviving rescan. Native dialog methods were simulated in jsdom. Chrome smoke testing remains pending for this change.

## Roadmap

The [project roadmap](docs/superpowers/plans/2026-12-30-cbz-reader.md) describes the broader scope. The phase plans contain the task requirements.

### [Phase 1 — Offline reader](docs/superpowers/plans/2026-12-30-phase-1-reader.md)

Tasks 01–21 are complete. Task 22, Review the local branch, was skipped at the user's request. Leave it skipped unless requested.

### [Phase 2 — Personal library](docs/superpowers/plans/2026-12-30-phase-2-library.md)

| Task | Work | Status |
| --- | --- | --- |
| 01–04 | Verify handoff, migrate the catalog, connect screens and import files | Complete |
| 05–07 | Scan folders, sync changes and reconnect files or folders | Complete |
| 08–10 | Restore saved pages, cache covers and offer accessible Grid and List views | Complete |
| 11–13 | Search, filters, favorites, browsing context and reading shelves | Complete |
| 14 | Infer editable series and volume order | Complete |
| 15 | Resolve the next chapter safely | Complete |
| 16 | Add persistent page bookmarks | Complete |
| 17 | Mark completion on explicit forward intent and show End of Book | Complete |
| 17a | Automatically reopen the last unfinished session on launch | Complete |
| 18 | Advance once and recover on failure | Complete |
| [19](docs/superpowers/plans/2026-12-30-phase-2-library.md#19--remove-a-local-library-entry-safely) | Remove one comic and its local data after confirmation. Preserve the original CBZ. | Complete |
| [20](docs/superpowers/plans/2026-12-30-phase-2-library.md#20--audit-the-offline-package) | Automate the offline package audit after build. Check permissions, scripts, workers and dependency notices. | Complete |
| [21](docs/superpowers/plans/2026-12-30-phase-2-library.md#21--accept-the-release-in-chrome) | Verify upgrades, offline reading, recovery and performance with 1,000 records. Record results in `tests/manual.md`. | Complete |

### [Phase 3 — Extended reader](docs/superpowers/plans/2027-01-01-phase-3-extended-reader.md)

| Task | Work | Status |
| --- | --- | --- |
| 01 | Plan Phase 3 | Complete |
| 02 | Extract the shared page source | Complete |
| 03 | Route CBZ through the shared interface | Complete |
| 04 | [Evaluate offline CBR decoding](docs/decisions/cbr.md) | Complete |
| 05 | Implement the CBR adapter | Complete |
| 06 | Integrate CBR with the library | Complete |
| 07 | [Evaluate local PDF rendering](docs/decisions/pdf.md) | Complete |
| 08 | Implement the PDF adapter | Complete |
| 09 | Integrate PDF with the library | Complete |
| 10 | Add brightness controls | Complete |
| 11 | Add contrast controls | Complete |
| 12 | Persist and reset image adjustments | Complete |
| 13 | Measure active reading time | Complete |
| 14 | Count pages and completed books | Complete |
| 15 | Show local reading statistics | Complete |
| 16 | Remap reader navigation shortcuts | Complete |
| 17 | Validate, persist and reset shortcuts | Complete |
| 18 | Centralize settings | Complete |
| 19 | Stress-test supported formats | Deferred |
| 20 | Accept the offline package in Chrome | Deferred |
| 21 | Prepare the Phase 3 release | Deferred |

### [Phase 4 — Optional integrations](docs/superpowers/plans/2027-01-02-phase-4-integrations.md)

| Task | Work | Status |
| --- | --- | --- |
| 01 | Plan Phase 4 | Complete |
| 02 | [Evaluate Windows Explorer opening](docs/decisions/explorer.md) | Complete |
| 03 | Prototype offline CBZ opening | Deferred |
| 04 | Integrate with reader sessions and recovery | Deferred |
| 05 | Package installation and removal | Deferred |
| 06 | Verify Windows and Chrome acceptance | Deferred |
| 07a | Define and test the storage contract | Complete |
| 07b | Adapt local file access and preserve library state | Complete |
| 07c | Decide connected packaging and access scope | Complete |
| 07c1 | Connect Drive and manage account access | Individual selection confirmed, live lifecycle checks pending |
| 07c2 | Index and browse authorized Drive metadata | Complete for authorized items |
| 07d | Open Drive comics directly with existing readers | Complete with simulated Drive, live media check pending |
| 07d1 | Drive library cards, progress, covers and return navigation | Complete with simulated Drive |
| 07e | Manage offline pins, storage limits and recovery | Next |
| 07f | Adapt prefetch and offer next-issue downloads | Pending desktop Drive |
| 07g | Benchmark partial CBZ reads | Optional, independent of 08 |
| 08a | Define portable book identity and sync data | Complete |
| 08b | Test offline reconciliation on two simulated devices | Complete |
| 08c | Select remote state storage and verify opt-in sync | Pending separate write decision |
| 08d | Unify verified local and cloud locations | Pending |

### [Phase 5 — Electron desktop adaptation](docs/superpowers/plans/2027-01-02-phase-4-integrations.md#future-phase-5--electron-desktop-adaptation)

Tasks 01 (offline shell) and 02 (native storage) are complete. Continue with 07e. Desktop migration and Windows packaging remain pending before macOS and Linux trials. OneDrive and WebDAV/NAS are future candidates. Explorer integration remains deferred unless explicitly resumed.

## Extra enhancements already delivered

- Electron fullscreen fix (2027-01-02). Reproduced the blocked toolbar request in a disposable Windows profile. Limited the fullscreen permission to the bundled reader main frame. The offline desktop probe verified both DOM and native window state through two cycles, exiting by button and Escape. All three reader control tests and focused lint passed. Restart Electron to load the main-process change. Task 07c1 remains next.

- **Folder, reader and sync performance** (local commit `ffe4d67`). Grid folders open in batches of 12. The reader uses a 110 ms transform transition. Sync samples the current path and scanned count every 100 ms. In offline Chrome 161 with 48 generated CBZs, first grid frame went from 209 to 62 ms and first five covers from 485 to 303 ms. The last animation was observed at 368 ms, down from 801 ms. With all 48 cards mounted, grid sync status updates fell from 50 to 4-5 and elapsed time from 882-982 to 413-444 ms. These are sample runs, not performance guarantees. Rapid turns reached 75% by 339 ms instead of 437 ms. Verified instant LTR and RTL dragging, reduced motion, automatic 12/24/36/48 card loading, manual loading and sync cancellation. Build, offline audit, lint and all 268 tests with both browser probes passed.

- Added raised surfaces, shadows and a 200 ms lift to comic cards. Production build passed. Headless Edge with sample records verified hover, return to rest, keyboard focus (4 px Grid, 2 px List) and no movement with reduced motion. Reload the Chrome extension and hover or Tab through the cards to check with real artwork.

- Library cards now separate reading badges from missing and access warnings, dim missing artwork and place Edit and Favorite outside the cover. Lint and 157 tests passed. After correcting test fixture types, production build and six library page tests passed. Headless Edge checked Grid and List with synthetic records at 320, 480, 768, 1080 and 1200 px, including button hit targets and horizontal overflow. Reload the Chrome extension to verify with real covers.

- Removed the progress slider background. The original 220 ms transition was shortened in `ffe4d67`. Lint, 152 tests and production build passed. The unpacked extension in Chrome for Testing confirmed a transparent input, intermediate fill position, 32 px hit area, RTL alignment and zero transition duration with reduced motion.

- Brought the Task 18 manual preview and Read Next Chapter button forward. Lint, 142 tests and build passed. Headless Edge with sample files named 648 Hunger Issue #1 and 649 Hunger Issue #2 verified the preview cover, handoff to page 1 and last-issue message. Test in Chrome by importing the pair and finishing issue 1.

- Reader toolbar redesign with a sliding mode selector, compact actions and grouped footer controls. Lint, production build and 136 tests passed. Headless Edge found no control overlap at nine widths from 320 to 1920 px and verified mode selection and bookmark save, refresh, jump and removal. The local browser test lacked extension preferences. Reload the unpacked Chrome extension to check saved mode, hover labels and reduced motion.

- Extended vertical panning to clear the fixed controls. Lint, 133 tests and production build passed. Headless Edge pointer drags left about 12 px of clearance at each end in Fit screen, a zoomed spread, a spread with thumbnails and Continuous. The page stayed at y=12 and height 744 through idle and wake. Reload the Chrome extension and drag a zoomed spread down and up with thumbnails open to verify manually.

- Refresh restores the current tab's displayed comic and saved position. Back to Library clears the selection. Lint, 132 tests and build passed. Headless Edge restored pages 2–3 after reload for both a dropped sample and a browser file handle, then stayed in the library after Back and refresh. Chrome extension testing pending.

- Reduced pinch and modified-wheel sensitivity. Lint, 130 tests and production build passed. Headless Edge with synthetic events on sample-10-pages.cbz confirmed 100% → 101% for ten tiny deltas, then 111% for one large delta and back to the original page size on reversal. Physical trackpad feel remains to be checked in Chrome.

- Fixed reader overlays keep the comic steady as controls and thumbnails slide away and return. Lint, 129 tests and production build passed. Headless Edge with sample-10-pages.cbz measured the same 496 × 744 page at (423, 12) before idle, while hidden and after movement. Chrome extension smoke test pending.

- Clear imports unlinks folders and keeps original files, reading history and preferences.
- Framer Motion folder stacks preview three covers without a surrounding box. Up to ten covers spread into the grid. Later covers animate once as they load. Respect reduced motion.

## Decisions to preserve

- Keep comics and processing local. Package dependencies with the extension.
- A fresh launch checks only the last successfully displayed comic. Refresh restores the current tab, including a tab deliberately left in the library.
- Reading shelves use explicit completion status. Showing the last page alone does not mark a comic finished.
- Follow [AGENTS.md](AGENTS.md) and the [release checklist](README.md#release-checklist). Use the `codebymarcus` GitHub account and its no-reply identity for published work.
