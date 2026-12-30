# Offline CBZ reader • Proposed design

A desktop Chrome user can drop a comic into a dedicated extension tab, read it without a connection, then resume after restarting Chrome. The first release pairs a standalone reader with a personal library. The supplied brief sets the scope. The defaults below are recommendations for review.

## Architecture adapted from the dashboard

[Reference snapshot](https://github.com/codebymarcus/crypto-market-dashboard/tree/1474df7f5f51b9e675fc21a1929c5c331092121b) · Proposed choices for the reader

| Dashboard pattern | Reader implementation |
|---|---|
| React 19, TypeScript and Vite | Build a local tab and a separate extension action entry. Use relative assets and a stable action.js filename. |
| Thin App and feature entry points | App switches between LibraryPage and ReaderPage and passes callbacks for opening, closing and advancing. Import features through their index.ts. |
| Feature components, hooks and utilities | Keep layout and navigation in reader, browsing and series order in library. Share archive and storage adapters through lib. |
| Reusable presentation components | Start with a flat components folder. Extract controls when used by both screens. Skip the full Atomic Design hierarchy. |
| SCSS Modules and shared styles | Colocate component styles. Keep only theme, spacing, focus and motion rules global. |
| Vitest and Testing Library | Colocate tests with source. Use real Chrome for permission, worker, fullscreen and memory checks. |

React state owns transient interactions. A preferences hook reads and writes chrome.storage.local. IndexedDB owns durable records. A reader hook owns one archive session and releases workers and image URLs on cleanup, including when React remounts. Keep image bytes outside React state. Use direct local calls with explicit loading and error states. No query client, global store, HTTP layer, charting, hosted deployment or remote API configuration is needed.

## Approaches

- **Link originals (recommended).** Keep read-only file or folder handles and derived data locally. Large libraries need no second copy. Users may have to reconnect a source.
- **Copy archives into browser storage.** Reading survives a moved original, at the cost of import time, storage pressure and potential loss of the managed copy on removal. Defer this option.

## Identity and order

Use stable comic IDs. Confirm a moved or renamed file against the selected existing record before transferring history when handle identity cannot be established. Never merge on filename alone. Manual series and volume edits override inferred numeric order. Ties or missing sequence information disable automatic advancement until resolved.

## User journey and boundaries

The toolbar opens a dark, responsive tab with Open CBZ and a drop target. Phase 2 adds Import Folder, Continue Reading, Recently Opened and a searchable grid or list. Selecting a cover opens the saved position. Back restores the library filter and scroll position.

Keep a single logical page across layouts. Start with single page, fit screen and left-to-right. Show the cover alone in spreads. Mirror physical navigation and spread placement for manga. Continuous reading stays top to bottom. Hide controls while idle and restore them on movement or focus. Keep transitions subtle and honor reduced motion.

A tab-owned worker indexes archives and returns requested images. The reader owns decoding and memory cleanup. IndexedDB stores sources, comic records, progress, bookmarks and disposable covers. Chrome local storage holds preferences. Never alter source files. A dropped file without a handle can be read immediately and reselected later. Preserve saved records when access fails.

Ship only local code and assets with free, open-source dependencies. No account, uploads, telemetry, server or hosting. CBR, PDF and advanced controls follow the core release. Network integrations would require an explicit change to offline scope. Windows file associations are a separate project.
