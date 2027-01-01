# Panel Verse progress

## Current checkpoint

**Phase 2 is complete through Task 21.** No implementation task is in progress. Release [v0.12.0](CHANGELOG.md#0120---2027-01-01) on `phase-2/organization` includes the library card and slider changes, safe removal, offline audit and acceptance fixes.

Verify the rebuilt release ID, tag and publish the branch and tag, then plan Phase 3. Native permission prompts remain a manual check in [Chrome acceptance notes](tests/manual.md). The [later roadmap](docs/superpowers/plans/2026-12-30-cbz-reader.md#later-roadmap) starts Phase 3 with a shared page source.

- Last verified on 2027-01-01. Working branch `phase-2/organization`.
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

## Extra enhancements already delivered

- Added raised surfaces, shadows and a 200 ms lift to comic cards. Production build passed. Headless Edge with sample records verified hover, return to rest, keyboard focus (4 px Grid, 2 px List) and no movement with reduced motion. Reload the Chrome extension and hover or Tab through the cards to check with real artwork.

- Library cards now separate reading badges from missing and access warnings, dim missing artwork and place Edit and Favorite outside the cover. Lint and 157 tests passed. After correcting test fixture types, production build and six library page tests passed. Headless Edge checked Grid and List with synthetic records at 320, 480, 768, 1080 and 1200 px, including button hit targets and horizontal overflow. Reload the Chrome extension to verify with real covers.

- Removed the progress slider background and animated page changes over 220 ms. Lint, 152 tests and production build passed. The unpacked extension in Chrome for Testing confirmed a transparent input, intermediate fill position, 32 px hit area, RTL alignment and zero transition duration with reduced motion.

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
