# Changelog

## Unreleased

### Changed

- Opening a folder spreads up to ten covers into the grid. Later covers fade and rise into view once as you scroll. Folder stacks now sit directly on the library background.
- Overlapping requests for the same comic cover now share one extraction. Scrolling one copy out of view keeps the cover loading for other visible copies.

### Added

- Continue Reading shows unfinished comics with saved positions. Recently Opened lists successful reads, including finished comics and files opened directly. Both shelves show the newest reads first.

- Star comics in Grid or List and find them through Favorites after restarting. Returning from the reader restores the folder, filters, layout, focus and scroll position.

- Search by title or series across the library or inside a folder. Combine search with favorites and reading status, then clear filters to restore the collection.
- Choose Grid or List for comics and keep that choice across visits. Both layouts show saved progress and file availability. Large collections load in batches as you scroll.

- Browse linked folders as stacks of up to three covers. Hover or focus to fan them out, then open a folder to spread the covers into its grid. Folder sync and reconnect controls are under Manage folders.
- Reopening a linked comic restores its saved page. The reader records the last opened time and page count only after a page displays successfully.
- Reconnect a moved folder or restore read access from the library. Locate can also relink an individual comic while keeping its reading history and manual edits.

- Sync one linked folder or all folders, see last successful sync times and review added, updated, missing, unchanged and failed counts. Optional Sync on Startup checks accessible folders when the reader opens.
- Missing comics keep their saved progress and offer Locate. Clear imports also unlinks folders to prevent automatic reimport.
- Import a folder and its subfolders with live progress, error details and a Cancel button that keeps completed imports.
- Clear imports from the library footer and reimport the same comics while keeping original files and reading progress.

## [0.9.0] - 2026-12-30

### Added

- Browse imported comics in a responsive grid of locally cached first-page covers.
- Import one or more CBZ files into the local library. Review import counts and reopen linked files from the list.
- Open a CBZ from the new Library screen or drop it anywhere on the page. Back to Library closes the active comic and returns to the home screen.

### Fixed

- Read now requests read access again when needed after reload. Locate lets you select the original file again while keeping the comic's reading position.

### Changed

- Upgraded local storage for the upcoming library while preserving comic records and reading progress. If another tab blocks the upgrade, the reader explains how to retry.

## [0.8.0] - 2026-12-30

### Added

- Resume each comic at its last page or scroll position when you reopen it.
- Recognize reopened comics using local file handles. When a dropped file matches a saved name, size and modification date, ask before reusing the record.

## [0.7.0] - 2026-12-30

### Added

- Remember the reading layout, right-to-left setting and page fit across tabs and browser restarts on this device.
- Enter fullscreen from the reader and press Escape to leave. Controls hide after two seconds of inactivity and return on movement or keyboard input.

## [0.6.0] - 2026-12-30

### Added

- Open Thumbnails to jump to a page in any reading mode. Only visible previews load, with page turns taking priority.
- Drag an enlarged comic to pan, including in continuous mode. Moving more than five pixels cancels an edge click so releasing the drag keeps the current page.
- Double-click a detail to center it and double the current zoom, up to 400%. Double-click the image again to return to the previous zoom and reading position, even after panning.

## [0.5.0] - 2026-12-30

### Added

- Fit the page, spread or continuous view to the screen, width or height. Zoom from 25% to 400% of the selected fit. Click the percentage to reset or use Ctrl + mouse wheel to zoom around the pointer.

## [0.4.0] - 2026-12-30

### Added

- Choose **Continuous** to scroll from top to bottom, including in manga mode. The page counter follows the center of the reading area. Use the slider to jump or switch back to the previous layout at the current page.

## [0.3.1] - 2026-12-30

### Fixed

- A single spinner now appears in the center of the reading area while a page or spread loads.

## [0.3.0] - 2026-12-30

### Changed

- **Two pages** is now on by default in every new reader tab. Turn it off for single-page reading.

### Added

- The opening screen and reader toolbar show the installed build's version and short Git commit ID.
- Read facing pages together. The cover and any unpaired final page appear alone. Switching layouts keeps your selected page in view.
- Enable **Right to left** for manga. This reverses page placement, arrow keys, edge clicks and the navigation bar in either layout.
- In **Two pages** mode, landscape images use the full reading area on their own. Portrait pairing resumes after each wide page.

## [0.2.0] - 2026-12-30

The first offline reader release supports reading a CBZ from cover to cover. Reload the unpacked extension after rebuilding. No data migration is required.

### Added

- Open the reader in a dedicated Chrome tab from the extension toolbar.
- Select a local CBZ file with the file picker or drag and drop. The reader shows the selected filename and keeps the current selection if you cancel or choose an unsupported file.
- The reader now shows the page count after selection. A local worker sorts image paths numerically, ignores hidden files and metadata, and extracts individual pages on demand.
- Empty, encrypted and damaged CBZ files now show specific guidance. You can choose another file immediately without reloading the tab.
- The reader limits each archive to 10,000 entries and each extracted page to 128 MiB. It checks page sizes during indexing and extraction.
- Opening a comic now displays its first page fitted to the window. You can skip a damaged image when another page follows, switch files or close the comic.
- Turn pages with the left and right arrow keys, page edges or Previous and Next buttons. Drag the page slider to jump through a comic.
- The reader preloads neighboring pages and keeps at most three page files in its cache. Rapid jumps prioritize the latest selection.
