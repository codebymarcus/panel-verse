# Changelog

## Unreleased

### Added

- Turn on Auto-advance in the reader to open the next comic when you finish. It defaults to off. If the next issue is ambiguous or inaccessible, the End of Book screen stays available.

- Opening Panel Verse resumes your last unfinished comic at the saved reading position. If the last comic was finished or removed, the library opens. Reconnect or locate inaccessible files from the library to keep reading.

- Preview and open the next comic from End of Book. Numbered collection names like 648 Hunger Issue #1 now use the explicit issue number for ordering.

- Choose Finish or turn forward after the final page to mark a comic Finished. In Continuous mode, you can also scroll down again at the bottom. The End of Book screen shows the cover and title and offers Read Again or Back to Library.

- Choose Single page, Two pages or Continuous from an animated switch in the reader header. The footer groups thumbnails and bookmarks, page navigation and zoom. Compact controls have hover labels and keyboard focus indicators.

- Save page bookmarks for each comic, including either side of a spread. Jump to saved pages in reading order and remove bookmarks even if the page is no longer available.

- Folder imports use the parent folder and a clear volume or chapter number to group and sort comics. Use Edit to correct the title, series or order, or reset to suggestions. Corrections survive folder sync and leave original files untouched.

### Fixed

- Drag or scroll the top and bottom of a comic clear of the reader controls, even with thumbnails open. The page stays steady when controls hide or return.

- Refreshing the reader tab reopens its comic at the saved position when the file is still accessible. Back to Library clears the tab's selection.

- Trackpad pinch and Ctrl/Cmd + wheel zoom now respond to gesture size, with a maximum change of 10 percentage points per event. The zoom buttons still adjust by 25 points.

- Reader controls and thumbnails slide over the comic without resizing or shifting the page when they hide or return. Reduced motion disables the slide.

## [0.10.0] - 2026-12-31

### Added

- Import folders and subfolders with live progress and error details. Cancelling keeps comics already imported.
- Sync one folder or all linked folders, review changes and last sync times, or enable Sync on Startup. Use Manage folders to reconnect a moved folder or restore access.
- Browse folders as stacks of three covers. Up to ten covers spread into the grid when a folder opens. Later covers fade into view as you scroll.
- Choose Grid or List and keep that choice across visits. Both layouts show reading progress and file availability, and load large collections in batches.
- Search by title or series across the library or within a folder. Combine reading status and Favorites filters, and star comics in either layout.
- Resume unfinished comics from Continue Reading. Recently Opened includes successful reads from the library, Open CBZ and drag-and-drop.
- Clear imports and unlink folders without deleting original files, reading history, saved progress or preferences.

### Changed

- Returning from the reader restores your folder, search, filters, layout, keyboard focus and scroll position.
- Reopening a linked comic restores its saved page. The reader records the last opened time and page count only after a page displays successfully.
- Missing comics keep their progress. Use Locate to relink an individual file while preserving its history and manual edits.
- Simultaneous requests for the same cover share one extraction.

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
