# Changelog

## Unreleased

### Added

- Open Settings from the library or reader to change reading preferences, appearance and keyboard shortcuts in one place. The reader toolbar still offers quick controls.

- Remap page turns from the reader toolbar. Custom keys follow the reading direction and persist across restarts. Reset shortcuts independently of other reader settings.

- Open **Statistics** in the library to see active reading time, unique pages and completed books tracked on this device.

- Count unique pages and completed comics locally from this update onward. Rereading a page or finishing the same comic again leaves these counts unchanged.

- Track active reading time locally per comic. Timing pauses when you leave the reader, switch tabs, finish a comic or spend 60 seconds without input. Removing a comic also deletes its reading statistics.

- Adjust page brightness and contrast independently from 50% to 150% with the sun icon in the reader toolbar. Chrome remembers both settings across comics and restarts. **Reset to default** restores both to 100% and keeps your other reader preferences.

- Import, drop and read PDFs offline, with cached covers, bookmarks and chapter navigation across PDF, CBZ and CBR. The extension includes PDF.js and local fonts. Unlocked PDFs up to 256 MiB are supported.
- Import, drop and read CBR comics offline alongside CBZ. Library cards show the file format. Covers, bookmarks, progress, Locate and chapter navigation work across all three formats.
- CBR decoding uses a bundled local WebAssembly worker. The extension still requires only storage permission.

### Changed

- Folder grids show the first rows sooner and load more cards as you scroll. Shorter cover transitions and a faster reader progress bar keep up with navigation.
- Folder sync shows a scanned count, current path and activity indicator. File updates no longer redraw the entire library.

- Folder sync explains when a file has changed and asks whether to keep its history and bookmarks. Files in different formats are no longer matched as possible renames based on size and date.

## [0.12.0] - 2027-01-01

Reload the unpacked extension from the same folder to keep your library and preferences. No manual migration is needed.

### Added

- Production builds now check for unexpected extension permissions, remote scripts, missing local resources and stale dependency notices.

- Choose **Edit → Remove from library** to delete one comic’s local history, bookmarks, cover and edits after confirmation. The original CBZ stays on disk. Syncing its folder can add it again.

### Changed

- Library cards have layered shadows and lift slightly on hover or keyboard focus. Reduced motion keeps the highlight without movement.

- Library cards now dim missing covers and show separate access and reading badges. Edit and Favorite sit outside the artwork, with a gold star button for saved favorites.

### Fixed

- Continuous reading now preserves the saved page fraction when Chrome rounds the restored scroll position to a whole pixel.
- Fast library scrolling no longer starts cover extraction for cards that left the viewport during file access.

- Removed the gray rectangle around the reader’s page slider. The fill and thumb glide together on page turns and respond immediately while dragging or using reduced motion.

## [0.11.0] - 2026-12-31

### Added

- Edit comic titles, series and reading order in the library. Folder imports infer numeric order from clear volume, chapter and issue labels. Manual corrections survive folder sync.
- Bookmark individual pages, including either side of a spread. Jump to saved pages in reading order and remove unavailable bookmarks.
- Finish a comic by advancing past its last page or choosing Finish. The End of Book screen offers Read Again, Back to Library and a preview of the next issue when the order is clear.
- Enable Auto-advance to open the next comic after finishing. It starts off. If access fails, the completed comic stays marked Finished and you can retry from the end screen.
- Reopen the last unfinished comic on launch at its saved page or continuous scroll position. If Chrome needs access, use Reconnect or Locate. Finishing the most recent comic returns you to the library on the next launch.

### Changed

- Switch between Single page, Two pages and Continuous in the reader header. The footer groups thumbnails, bookmarks, navigation and zoom. Animations respect reduced motion.
- Sync on Startup runs when the library first appears, including after returning from an automatically resumed comic.

### Fixed

- Refreshing a reader tab restores its comic. Refreshing the library keeps the library open.
- Controls and thumbnails slide over the comic without resizing it. Drag page edges clear of the controls even with thumbnails open.
- Trackpad pinch and Ctrl/Cmd + wheel zoom respond to gesture size, capped at 10 percentage points per event.

### Updating

Reload the unpacked extension after rebuilding. No data migration or reimport is required. Open a comic once to set the new launch preference.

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
