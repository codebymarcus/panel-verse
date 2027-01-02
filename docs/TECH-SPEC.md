# Comic Reader · Technical specification and phase tracker

**Roadmap updated 2027-01-02**

Build a desktop Chrome extension for reading local CBZ comics and manga. A reader should be able to open a file offline, close Chrome, resume the same page and organize a folder of comics without copying the collection.

**Release scope** — Phases 1 and 2 deliver the offline product. Phase 3 adds independent enhancements. Phase 4 prioritizes storage providers and optional sync. Phase 5 proposes Electron desktop support.

## 1. Project status

| Phase | Priority | Status | Work | Exit condition |
|---|---|---|---|---|
| P1 · Reader | High | Complete | [22 tasks](superpowers/plans/2026-12-30-phase-1-reader.md) | Open, navigate and resume a CBZ offline in all three layouts. |
| P2 · Library | High | Complete | [22 tasks](superpowers/plans/2026-12-30-phase-2-library.md) | Import and organize comics, reconnect files and automatically reopen the last comic if unfinished. |
| P3 · Advanced | Deferred | 18/21 complete | [6 items](#5-phase-3-advanced-features) | Each selected feature passes its own checks and the offline regression suite. |
| P4 · Integrations | High | 07a–07c and 08a–08b complete | [3 items](#6-phase-4-optional-integrations) | Each integration has a separate scope decision before implementation. |
| P5 · Electron | High | Offline shell and native storage complete | [Desktop adaptation](superpowers/plans/2027-01-02-phase-4-integrations.md#future-phase-5--electron-desktop-adaptation) | Open local books offline, migrate safely and verify Windows packaging. |

**Next task** — [Phase 4 Task 07d](superpowers/plans/2027-01-02-phase-4-integrations.md#07d--open-a-drive-comic-directly-and-verify-offline-access). [PROGRESS.md](../PROGRESS.md) owns task status. P4-02 maps to Tasks 07a–07g and P4-03 to 08a–08c. Task 08d joins verified storage locations in the library.

### How to maintain this document

- Use this file for product scope, technical decisions and phase status. Keep individual P1 and P2 checkboxes in the linked plans. P2-07 means task 07 in the Phase 2 plan.
- Keep IDs stable. When a backlog item is scheduled, link its detailed plan from its row. Split large items with suffixes such as P3-02a.
- Move an item from Backlog to Planned, In progress, Verifying and Done. Use Blocked for an unmet dependency and Deferred for a deliberate scope decision. Record the reason and the condition for reopening it.
- Mark Done only after the acceptance checks pass. Add a commit or pull request and a test report in the evidence log. Update the phase summary and next task in the same change.

## 2. Product requirements

| Capability | Expected behavior | Coverage |
|---|---|---|
| Launch and open | The Chrome action opens a dedicated dark reader tab. Accept a picker selection or dropped CBZ. Cancelling preserves the current book. | P1-01–06 |
| Read local archives | Sort image paths numerically, skip unrelated entries, decode on demand and report unreadable files. Allow skipping a broken page. | P1-07–10 |
| Navigate | Provide keyboard and mouse actions, a one-based page indicator, draggable progress and thumbnail jumps. Preserve the logical page across layout changes. | P1-11–13, P1-16 |
| Reading modes | Single page, two-page spreads and continuous vertical scroll. Show covers alone. Mirror physical navigation and spread order in manga mode. Keep vertical scrolling top to bottom. | P1-12–13 |
| Presentation | Fit width, height or screen. Double-click to zoom in and center the selected detail, then double-click again to restore the previous view. Support bounded pan, fullscreen and auto-hiding controls. Respect reduced motion, focus and narrow windows. | P1-14–17, including P1-15a |
| Resume | Persist position, fractional scroll offset and preferences. Restore after restart or file reselection. | P1-18–20 |
| Automatic resume | On launch reopen the last comic if unfinished and accessible. Otherwise show the library and offer reconnection when needed. | P2-17a |
| Import | Link individual files, batches and nested folders. Show progress, allow cancellation and reconcile completed rescans. | P2-01–08 |
| Browse | Lazy covers, grid/list views, title and series search, status filters, favorites, progress, Continue Reading and Recently Opened. Restore browse context on return. | P2-09–13 |
| Organize and advance | Edit inferred series and volume order, manage per-page bookmarks and optionally advance after deliberate forward input at the end. Stop on ambiguity or inaccessible sources. | P2-14–18 |
| Remove | Confirm removal of local metadata and history. Preserve original files. A later scan can rediscover them. | P2-19 |
| Release | Install unpacked through Chrome Developer Mode. Verify offline behavior, packaging, migration, memory and regression checks. | P1-21–22, P2-20–21 |

## 3. Technical architecture

The proposed stack uses Manifest V3, React 19, TypeScript, Vite, SCSS Modules, zip.js, Web Workers, native image rendering, File System Access, IndexedDB and Chrome local storage. Use Vitest and Testing Library for automated checks and a real unpacked Chrome build for browser behavior.

```text
Chrome action → extension service worker → index.html → App
                                                      ├─ LibraryPage
                                                      └─ ReaderPage
Both features → local file adapters → archive worker → requested page Blob
Both features → storage adapters → IndexedDB
App → preferences hook → chrome.storage.local
```

| Boundary | Responsibility |
|---|---|
| `src/extension/` | Launch the tab. The tab owns reading sessions independently of service worker lifetime. |
| `src/app/` | Select the active screen, coordinate book changes, restore browse state and apply preferences. |
| `src/features/reader/` | Own the active session, layout, controls, bookmarks and position updates. |
| `src/features/library/` | Own scans, covers, browse queries, series metadata and next-chapter resolution. |
| `src/lib/` | Implement reusable file, archive and storage adapters independently of React. |
| `src/components/` and `src/styles/` | Share reused controls, theme variables and accessibility rules. Keep feature-specific styles beside components. |

Expose features through their index files. App passes callbacks between features. React state holds UI values. Keep workers, decoded images and caches outside durable state. The core package needs no backend, account, hosted assets, HTTP client, telemetry, broad host access or runtime downloads.

### Session and resource lifecycle

1. Resolve a user-selected source to a stable book ID. Compare handles where possible. Require confirmation when a moved file cannot be identified reliably. Never merge solely by filename.
2. Open the archive in a tab-owned worker. Index entries without extracting the entire archive. Restore the saved index before writing defaults.
3. Prioritize visible pages, then one neighbor on either side. Start with at most two concurrent page extractions. Schedule cover and thumbnail work below visible pages. Pause speculative work under pressure.
4. Cancel obsolete work on document changes. Ignore stale results, revoke unused object URLs and terminate workers on close. Preserve the previous readable session when a replacement fails.
5. Save page changes immediately. Throttle continuous offsets to 250 ms and flush pending writes on visibility loss. Serialize writes per book.

### Storage contract

| Location | Introduced | Key and contents |
|---|---|---|
| IndexedDB `books` | P1, extended in P2 | Stable bookId, source reference and file metadata. P2 adds title, series, volume overrides, availability, favorite, page count and reading timestamps. |
| IndexedDB `positions` | P1 | bookId, zero-based index and fractional page offset from 0 to 1. |
| IndexedDB `roots` | P2 | rootId, directory handle and display name. Books refer to relative paths. |
| IndexedDB `covers` | P2 | bookId, source revision and disposable thumbnail Blob. |
| IndexedDB `bookmarks` | P2 | Compound key of bookId and page index, with creation time. |
| `chrome.storage.local` | P1, extended in P2 | Layout, direction, fit, library view and auto-advance. Proposed defaults are single page, left-to-right, fit screen, grid and auto-advance off. |

Upgrade version 1 to version 2 transactionally, preserving IDs and positions. Avoid disk scans during upgrades. A permission failure must leave local records intact. Reconnect on a user gesture. Only a complete, successful rescan may mark unseen entries missing. Keep manual series edits separate from inferred metadata.

## 4. Release checks

- **Offline and privacy.** Package all executable dependencies locally with open-source license notices. Test first launch without networking, inspect outgoing requests and review manifest permissions. No originals leave the device or get modified.
- **Robustness.** Exercise incorrect extensions, empty, corrupt, encrypted and oversized archives, broken images, unavailable sources, quota errors and interrupted imports. Show a recovery action. Proposed initial limits of 10,000 entries and 128 MiB extracted per page require validation on real books.
- **Performance.** Traverse a generated 300-page book with 4000 × 6000 images three times. Browse 1,000 library records. Record first paint, page latency, memory and live URLs. Verify bounded work, release on close and no sustained growth across cycles.
- **Continuity.** Test restart, upgrade from an existing profile, permission loss, cancellation, reconnect, same-named files and manual series overrides. Verify history, settings and bookmarks survive.
- **Accessibility.** Complete opening, navigation, bookmarking and returning to the library using the keyboard. Check focus visibility, reduced motion and responsive layout.

Record results in `tests/manual.md` during implementation. Run the lint, automated test and production build scripts defined by P1, plus the package audit introduced in P2. Apply the relevant checks again for every later feature.

## 5. Phase 3 advanced features

All items remain local. P3-01 enables both additional formats. Image adjustments, statistics and shortcuts can be scheduled independently. No decoder or renderer has been selected.

| ID | Feature and status | Implementation boundary | Acceptance checks |
|---|---|---|---|
| P3-01 | Shared page source · Backlog | Adapt the Phase 1 archive contract behind a format-independent interface for page count, cancellable page requests and disposal. Keep CBZ as the first adapter. | Existing CBZ navigation, cover generation, bookmarks and resume pass unchanged. Switching books discards stale work. |
| P3-02 | CBR support · Backlog | Depends on P3-01. Evaluate a locally bundled RAR decoder for licensing, supported variants, worker compatibility and memory limits before committing to it. | Open representative supported CBRs offline. Verify order, covers, restart and cancellation. Explain unsupported, corrupt or encrypted inputs without crashing. |
| P3-03 | PDF support · Backlog | Depends on P3-01. Evaluate a local PDF renderer and packaged worker. Render visible pages at the requested scale with bounded caching. | Test mixed page sizes, zoom, spreads, thumbnails, progress, malformed PDFs and cancellation. Confirm no external resources are requested. |
| P3-04 | Image adjustments · Backlog | Add reversible brightness and contrast controls to the reader. Proposed scope is one global preset with reset. | Preview changes in all layouts. Restart restores settings. Reset restores original appearance. Source files and cached covers stay unchanged. |
| P3-05 | Reading statistics · Backlog | Define active reading time and completion counts before adding local aggregates. Decide idle threshold, retention and how to avoid double counting across tabs. | Hidden and idle time are excluded. Reopening a completed book does not duplicate completion. Totals survive restart and can be cleared locally. |
| P3-06 | Custom shortcuts · Backlog | Centralize reader actions, validate conflicts and persist remappings. Preserve keyboard access to settings and reset. | Remap a command, detect duplicates, ignore typing in inputs, restore after restart and reset defaults. Document reserved combinations. |

**Suggested order** — Start with P3-01 if another format is the priority. Otherwise P3-04 or P3-06 can ship independently. Estimate each decoder only after a packaged offline prototype passes the release checks.

## 6. Phase 4 optional integrations

P4-01 is an independent desktop integration. P4-02 and P4-03 conflict with the offline-only product boundary. Keep network dependencies, account flows and related permissions out of the core package. A future decision to pursue either requires a separately scoped opt-in design.

| ID | Feature and status | Decision needed before scheduling | Acceptance if approved |
|---|---|---|---|
| P4-01 | Windows Explorer opening · Deferred | Evaluate the smallest viable local file association or companion integration. Define installation, supported Windows versions and removal. | Open a selected CBZ with spaces or Unicode in its path. Handle unavailable files and repeated launches. Uninstall cleanly without changing originals. |
| P4-02 | Storage providers and Google Drive reading · Authorized metadata indexed | Apply D-04 to selected files in Electron. Keep Chrome offline. | Browse authorized metadata without downloading archives. Open selected comics directly, pin for offline use and bound cache and prefetch costs. Show network activity, support cancellation and revocation, and preserve offline access to separately available local books. |
| P4-03 | Reading-state sync · Offline reconciliation tested | Define provider, stable cross-device IDs, consent, retention, conflict handling and deletion. Proposed first scope is progress and bookmarks only, excluding archives, handles and local paths. | Reconcile conflicting offline edits on two devices without silent data loss. Test retries, disconnect and deletion. Disabling sync leaves local reading functional. |

## 7. Decision and evidence log

| ID | State | Decision or question | Revisit when |
|---|---|---|---|
| D-01 | Proposed | Link originals and store derived data locally. | P2-04, after testing picker and drop behavior. |
| D-02 | Proposed | Keep auto-advance off initially and require deliberate forward input past the end. | P2-18, after testing continuous scroll and RTL. |
| D-03 | Open | Choose supported RAR variants and PDF renderer. | P3-02 and P3-03 feasibility reviews. |
| [D-04](decisions/storage-providers.md) | Decided | Opt-in Electron adapter with selected-file access. Keep the extension offline. | Verify desktop Picker in 07c1. Review writes separately in 08c. |

### Verification history

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-30 | Planning baseline | [P1 checklist](superpowers/plans/2026-12-30-phase-1-reader.md) and [P2 checklist](superpowers/plans/2026-12-30-phase-2-library.md) | 43 tasks planned. No software tested. |
