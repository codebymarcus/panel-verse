# Phase 1 offline acceptance

## Phase 2 handoff

On 2026-12-30 the v0.8.0 reader at 1597d81 passed a clean install, lint, 73 baseline tests and a production build. The Phase 2 regression test in `src/lib/storage/db.test.ts` creates the version 1 schema independently so future upgrades can be checked against the original format.

| Module under src/lib | Phase 1 contract |
| --- | --- |
| files/source.ts | `Source` carries a File and an optional FileSystemFileHandle. |
| archive/archive.ts | `openArchive(file, signal?)` returns a promise for an archive with count, page(index) and close(). |
| storage/db.ts | `openDatabase()` opens panel-verse version 1. Both books and positions use bookId as their key. `resolveBook(source, signal?)` returns a promise for the ID. |
| storage/progress.ts | `savePosition(position, connection?)` writes bookId, zero-based index and fractional offset. `loadPosition(bookId, connection?)` returns the saved position or null asynchronously. |

For the upgrade check, keep the same absolute unpacked `dist/` path and use the disposable Chrome profile at `.superpowers/phase2/handoff-v1` on the test machine. The profile stays outside Git. A generated ten-page handoff.cbz was opened through a browser file handle in continuous Fit width mode at 1280 × 721. Closing the comic and restarting offline preserved its ID, matching handle, index 6 (page 7) and offset 0.4. The odd viewport height avoided a half-pixel rounding difference at 720 px.

For Task 02, a copy of the disposable profile was opened offline with the rebuilt extension at the same path. Before opening the comic, IndexedDB still showed version 1. Reselecting the stored file triggered the version 2 upgrade. The reader displayed page 7 with the viewport center at 0.4. After closing the comic, the database contained one book with the original ID, a matching file handle and the original position. The five stores were books, positions, roots, covers and bookmarks. The original disposable profile remains at version 1 for repeat checks.

## Phase 1 test environment

Tested 2026-12-30 against v0.8.0 (313bb6b). The packaging change adds THIRD_PARTY_NOTICES.md. The extension scripts and CSS retained their release filenames and content hashes.

## Repeat the checks

1. Run `npm ci`, `npm run lint`, `npm run test:run` and `npm run build`. Check the version in dist/manifest.json and the bundled notices.
2. In a clean Chrome profile, load dist/ unpacked. Disable networking before opening the reader. Monitor extension requests, console, worker loading and content security violations. Use generated test archives and record file hashes before opening them.
3. Drop a truncated ZIP with a .cbz extension. Expect a readable error. Without reloading, use Open CBZ for a five-page comic. Check the solo cover, arrow navigation, pages 2–3 together, reversed order and reversed keys in right-to-left mode, thumbnail selection, fullscreen and Escape.
4. Fit to width and zoom in. Double-click an off-center detail, drag and double-click to restore. Repeat near the outer edge. Expect the detail centered where scroll bounds permit, with no page turn or change to the original scroll coordinates after restoration.
5. Test single-page and continuous modes. Close and drop the five-page archive. Test two same-named files from separate folders. Return to the first, switch to continuous mode, select Fit width and scroll within a page. Close immediately, reselect, reload and restart Chrome. Verify the page, offset and settings. Recheck archive hashes.
6. In a new profile, instrument URL.createObjectURL and URL.revokeObjectURL before opening a 300-page CBZ. Track live URLs by type, separating WebP previews. Open and close Thumbnails. In single-page mode, advance from 1 to 300 three times, jumping back to 1 between passes. Wait for the matching image to load and the busy state to clear before advancing. Check memory between passes and URL counts after close.
7. In continuous mode, jump around a long comic. Compare the visible range with the retained page URLs. Allow one neighboring page on each side. Close the book and verify the count returns to zero.

## Observations

- Windows 10.0.26200, Intel Core i7-10750H, 12 logical processors, 15.9 GiB RAM. Headless Chrome for Testing 161.0.8219.4 with Playwright, offline browser context and a clean profile. Standard viewport 1280 × 720, with 1280 × 800 for interaction checks.
- Clean install, lint, 73 automated tests and production build passed. The archive worker loaded. No remote HTTP requests, page errors, console errors or policy violations were observed during the five-page checks.
- The truncated archive produced a damage warning. A valid five-page CBZ opened immediately afterwards. File input and drop passed. The picker fallback used Chrome’s file chooser. Restart checks supplied real browser file handles from two isolated directories through a picker stub. The native Windows file dialog and permission prompts were outside this automated run.
- Both reading directions, arrow keys, all three layouts, thumbnails, fullscreen and Escape passed. Both zoom checks restored page 2 and scroll coordinates (157, 82). The edge hit reached the horizontal scroll limit. Neither double-click turned a page.
- The first comic reopened on page 2 while the second started on page 1. Continuous mode restored page 3 at 4,526 px after close and reload. After a browser restart it reopened on page 3 with Continuous and Fit width selected. The original archive hashes were unchanged.
- In a separate 100-page continuous check, pages 1 and 100 retained two URLs each. Pages 13, 81 and 82 retained three each. Closing released all URLs.

## Large comic measurements

The generated CBZ contained 300 distinct 4000 × 6000 indexed PNGs with repeating patterns and varying palettes, stored without additional ZIP compression. The file was 7,213,306 bytes. The timings describe this compressible fixture on this machine. Photographic pages and different hardware can produce different results.

The first page took **254 ms** from the drop event to the frame after the expected full-size image was ready. This is a browser-frame estimate of first paint. Turns used the same timing method from the Next click or slider reset. Initial loading is reported separately.

| Pass | Timed turns | Median | Approx. p95 | Slowest | Chrome private memory at end |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 299 | 90 ms | 111 ms | 160 ms | 878 MiB |
| 2 | 300 | 90 ms | 111 ms | 125 ms | 870 MiB |
| 3 | 300 | 90 ms | 111 ms | 174 ms | 877 MiB |

Summed private bytes across the test browser processes were 418 MiB before opening and 870 MiB 1.5 seconds after closing. Chrome retained memory after close. End-of-pass samples showed no sustained increase. Peak live URLs were one full page and 15 previews for 15 visible thumbnail slots. Zero remained after close. URL counts measure application references, not decoded image memory held by Chrome.
