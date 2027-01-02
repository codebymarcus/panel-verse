# Comic Reader

Offline Chrome extension for local CBZ, CBR and PDF comics. Files stay on this device. The reader never uploads or modifies originals.

## Local setup

Developed with Node v26.13.0, npm 11.20.0 and Git 2.47.0.windows.2.
Run `npm ci`, then `npm run build`. Enable Developer mode in `chrome://extensions`, choose Load unpacked and select `dist`. Click the extension to open a reader tab.

New tabs start in **Two pages** mode until you choose another layout. Chrome remembers your layout, reading direction and fit locally. The opening screen and toolbar show the version and the first seven characters of the Git commit at build time. Builds without Git metadata display `local`.

## Electron desktop preview

After `npm ci`, run `npm run desktop` to build and launch Panel Verse. The first launch may download the pinned Electron runtime. With dependencies and the runtime installed, the reader works offline. Use **Open comic** or drop a CBZ, CBR or PDF onto the window. Change **Settings** and reopen the app to check the saved layout.

The desktop profile keeps its own settings and IndexedDB library. Existing Chrome records stay in Chrome. **Import Files** saves a link to each original so clicking its cover opens the reader after restart. For an older **Needs access** card, choose **Locate** once and confirm the original file. If the file moves, use **Locate** again.

Choose **Import Folder** to link a folder and scan its subfolders. Desktop skips symbolic links and reads file metadata during the scan. Opening comics and generating covers reads the originals. **Cancel** keeps completed imports. **Sync All** checks linked folders for changes. Confirm a proposed rename only for the same issue. For a moved folder, use **Manage folders → Reconnect** and choose the new location. A failed reconnect keeps the old links.

The desktop profile stores selected paths in `comic-links.json` and the library holds opaque IDs. **Clear imports** removes folder links and unused file references. Comics in reading history retain their links. Removing an entry from the library does not delete the original file.

`npm run desktop:build` writes the renderer and local workers to `desktop/dist`. The shell serves this directory on a [local Electron protocol](https://www.electronjs.org/docs/latest/api/protocol) with a sandboxed renderer. The extension build still uses `dist`. To run the offline smoke test after building, set `PDF_PROBE_DIR` to the [PDF probe](docs/decisions/pdf.md) directory with playwright-core and `CBR_PROBE_DIR` to the [CBR probe](docs/decisions/cbr.md) directory containing fixtures/2.png and fixtures/r5s.rar. Run `npm run desktop:probe`. It launches a disposable profile and checks settings, file selection, drops and rendered pages.

## Google Drive setup for Electron

Optional desktop support for reading selected Drive comics and saving offline copies. The offline Chrome extension has no Google sign-in.

1. Create a dedicated **Panel Verse** project in [Google Cloud](https://console.cloud.google.com/projectcreate). Keep it selected for all remaining steps. Enable [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and [Google Picker API](https://console.cloud.google.com/apis/library/picker.googleapis.com).
2. Open [Google Auth Platform → Branding](https://console.cloud.google.com/auth/branding). Choose **Get started** if prompted. Enter the app name, support email and contact email. For a personal Google account select **External**. Finish the consent setup.
3. In [Audience](https://console.cloud.google.com/auth/audience), leave the project in **Testing**. Under **Test users → Add users**, save the Google email you plan to sign in with. See [Google’s consent instructions](https://developers.google.com/workspace/guides/configure-oauth-consent).
4. In [Data Access](https://console.cloud.google.com/auth/scopes), keep `https://www.googleapis.com/auth/drive.file` for the [desktop picker](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker). For optional full scans also add `https://www.googleapis.com/auth/drive.readonly`. Save. The app requests the grants separately. The picker grant allows changes to selected files. Panel Verse only reads Drive.
5. In [Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Desktop app**. Name it **Panel Verse Desktop**. Leave any AI agent option unchecked. Create it and download the JSON immediately. The app uses a temporary local callback automatically. See [Google’s desktop credential guide](https://developers.google.com/workspace/guides/create-credentials#desktop-app).
6. Run `npm run desktop`. In **Settings → Google Drive → Choose client JSON**, select the downloaded file. Keep the original private and outside the repository. The main process saves the client configuration in the app profile. Setup alone does not contact Google.
7. Optionally enable **Remember this connection** before connecting. Choose **Connect and choose files or folders**. In your default browser, use the test account and pick a folder or individual CBZ, CBR or PDF files. Reconnecting replaces the selection after verification.

8. To discover all accessible comics under the selected folders, click **Enable full folder scans** in Settings → Google Drive. Approve with the same account. Google grants account-wide read and download permission. Panel Verse scans only the selected files and folder trees. Choosing a new selection returns to picker access, so enable full scans again if needed. Switching modes does not revoke prior Google grants.

**Test folder access.** Choose only a folder containing a comic you have never individually authorized. Check **Settings → Google Drive → Visible comics** for the comic and any nested paths. Add another comic in Drive, then use **Refresh selection**. This also reloads the preview after restarting a remembered session. Close Settings to browse the Google Drive section in Library. Search by title or folder, filter by format and select Refresh Drive to update the list. Remembered connections cache the last complete metadata list in local IndexedDB, including names and paths. Disconnect clears this index. If a known comic is missing, select it individually. An empty result can mean that Google limited access to the folder contents.

**Browse Drive** in Grid or List. Filter by format, reading status and favorites, then sort by title, last read or progress. Returning from a Drive comic restores these choices and your place in the shelf. Stars and progress are local to each edition. Visible cards request small previews when available. Google may omit a thumbnail or require credentials for it. Panel Verse keeps tokens off image hosts and caches page one when you read it. Remembered connections retain cached previews until the selection changes or you disconnect. Browsing never downloads a full archive for artwork.

**Read** opens a temporary full copy of the selected comic. **Save offline** checks the first page and adds that edition to your library. Both accept files up to 256 MiB. Reading progress stays local per account, file and version. Saved editions remain available to anyone using this desktop profile after disconnecting. Choose **Edit → Remove download** to keep progress and delete the local copy. Refresh Drive after remote edits and save the new revision separately.

**Check connection** attempts silent renewal when needed. A remembered connection stores an encrypted refresh token and selection in the app profile using Electron safeStorage. Without secure storage, use a session-only connection. **Disconnect** removes the local session and keeps client setup. **Revoke Google access** also attempts to revoke the project’s grants across devices. If unconfirmed, check [Google account connections](https://myaccount.google.com/connections).

## Adding comics

CBR supports single-volume, unencrypted RAR4 and RAR5 archives up to 256 MiB, with up to 10,000 entries and 128 MiB per page. Solid archives may take longer to seek or exceed the 64 MiB decoder workspace. If that happens, use a non-solid copy or repack with a smaller dictionary.

PDF supports unlocked files up to 256 MiB. Pages render locally as images, with a limit of 24 million pixels and 8192 pixels per side. Embedded images above 24 million pixels can prevent a page from rendering. Interactive forms, annotations, links and PDF scripts are disabled.

If you replace a comic with a shorter edition, run **Sync All**. Confirm only if the replacement is the same comic. Bookmarks beyond the new last page remain listed as **Unavailable** and can still be removed.

Choose **Import Folder** to scan a directory and its subfolders for .cbz, .cbr and .pdf files. The reader asks for read access only. It shows the current path and counts as files are processed. **Cancel** stops the scan and keeps completed imports. Choose the same folder again to pick up remaining files. Files that could not be read appear under **Show errors**.

Choose **Import Files** in Library and select one or more CBZ, CBR or PDF files. The library stores local references and metadata. Import checks the file extension and access. The reader checks the file contents when you open it. Selecting the same linked file again counts it as existing. Two files with the same name in different folders can have separate entries.

Click a comic cover or **Read** to open it. Chrome may ask you to allow read access again after a restart or extension reload. If the file moved or access is unavailable, choose **Locate** on its card and select the original comic. Confirm the link only if it is the same comic. Its saved position stays with the library entry.

The library caches reduced first-page images locally. A cover may be unavailable until you grant access or locate the file. Use **Open comic** or drop one file for direct reading. The comic can still appear in your reading history.

Linked files stay in their original locations. Panel Verse requests read access through Chrome's file and folder pickers. The extension uses the `storage` permission for preferences and requires no host permissions. Losing access leaves saved pages and bookmarks in your profile. Use **Locate** for a file or **Reconnect** for a folder before trying **Auto-advance** again.

Choose **Edit → Remove from library** to erase one entry, including its cover, edits, history, bookmarks and reading statistics. The original file stays on disk. A later folder sync can rediscover it as a new entry.

## Syncing folders

Choose **Sync Folder** beside one linked directory or **Sync All** to check every linked directory. **Sync on Startup** is optional and off by default. It runs the first time the library appears in a new reader tab or after a reload. If a comic resumes automatically, the check waits until you return to the library.

The summary counts added, updated, missing, unchanged and failed items. Each folder shows its last successful sync time. Changed comics receive fresh cover previews. If a folder is inaccessible or a possible rename or replacement needs confirmation, use **Review sync issues** and run **Sync Folder** manually. Startup sync never asks for file permissions or confirmation.

Missing comics retain their library entries and reading progress. A cancelled or incomplete scan does not mark unseen files missing. **Clear imports** also unlinks synced folders so the next launch leaves the library empty. It keeps your files and reading progress.

### Restoring access

Choose **Reconnect** beside a linked folder, then select the original folder or its new location. If the location changed, check the folder names before confirming. Matching relative paths, file sizes and modification dates carry over the saved history. The reader asks about uncertain matches separately. Cancelling or failing the check leaves the old links in place.

For one missing comic, choose **Locate** on its card. If you select a different location, confirm the match only when you recognize the comic. A comic moved individually keeps its progress and is detached from the old folder after opening successfully.

## Resuming a comic

Refreshing the reader tab reopens the current comic at its saved position. For a dropped comic without a file handle, the reader keeps the file in the tab's history state until you choose **Back to Library**. If Chrome no longer has read access, open the comic again from the library.

Opening Panel Verse in a new tab automatically resumes the last comic you successfully viewed, including after a browser restart. It restores your saved reading preferences and page or centered position in Continuous mode. If the last comic is finished or removed, the library opens without selecting an older comic.

If Chrome needs permission, choose **Reconnect** to grant access or **Locate** to select the original comic. Dropped files without a saved handle need **Locate** after closing the tab. Confirm only if it is the same comic. Your progress stays with the original library entry.

Drag-and-drop and the fallback file picker may provide only a file. If the name, size and modification date match a saved comic, confirm only when you recognize it. Cancel skips that match. If you skip all matches, the reader creates a separate record. Changing the file or moving it may prevent automatic recognition.

Chrome stores settings, file references, metadata, progress and reading time locally in your profile. Active reading time starts when a page displays in a focused, visible tab. It pauses after 60 seconds without input, on a tab change or loss of focus, and when you finish or leave the comic. Only one reader tab counts at a time. The reader saves elapsed time every 15 seconds and when timing stops. It stores totals per comic, without recording individual inputs.

Choose **Statistics** in the library header to see active reading time, unique pages and completed books across the whole library. Older records that contain only reading time contribute to that total alone. Press Escape to return to the library.

Reading statistics count each displayed page once per comic. In **Two pages** mode both visible pages count. In **Continuous** mode only the centered page counts. Thumbnails, previews, skipped pages and failed images do not count. Finishing a comic counts it once, even if you choose **Read Again** and finish it a second time. These counts start with this update and do not reconstruct earlier reading history.

The first launch upgrades the local library to IndexedDB version 3. If Chrome reports a blocked upgrade, close other Comic Reader tabs and reopen the extension. To erase all reader data, close the reader tabs, open `chrome://extensions`, choose **Remove** on Comic Reader and confirm. This also removes the extension. You can load `dist` again for a fresh start. Original comic files stay on disk.

## Reader controls

Open **Settings** using the sliders icon beside Statistics in the library or beside Fullscreen in the reader. Reading mode, page fit, direction, auto-advance, image adjustments and shortcuts apply immediately and save locally. Choose **Done** or press Escape to return. During shortcut capture, the first Escape cancels the key change.

Use the top switch to choose **Single page**, **Two pages** or **Continuous**. The back arrow returns to the library. The top-right icons adjust brightness and contrast, switch reading direction, open a comic and toggle fullscreen. Hover over an icon to see its label.

Select the **keyboard icon** to change page turns for all comics. Choose **Turn left** or **Turn right**, then press one character or arrow key without modifiers. Press Escape to cancel capture or **Done** to return to reading. Right-to-left mode reverses the turns. Chrome saves each accepted key locally across restarts. **Reset shortcuts** restores the Left and Right arrows while keeping your other preferences.

Select the **sun icon** to adjust brightness and contrast independently from 50% to 150%. Use Tab to focus either slider and the arrow keys to adjust it in 5% steps. Press Escape to dismiss the panel. Chrome saves these settings locally for all comics, including after you return to the library or restart Chrome. Choose **Reset to default** to restore both values to 100% while keeping your reading mode, direction, fit and auto-advance settings. Thumbnails, covers and original files stay unchanged.

The footer groups thumbnails and bookmarks on the left, page navigation in the middle and fit and zoom on the right. Click the zoom percentage to reset it.

## Finishing a comic

Viewing the last page keeps the comic in Reading. Choose **Finish**, click the forward edge or press the forward arrow again (Left in right-to-left mode) to finish the comic. In Continuous mode, pause at the bottom and scroll down again or swipe up.

On the End of Book screen, **Back to Library** keeps the comic marked Finished. Use the library's **Finished** filter to find it. **Read Again** clears the completion mark and restarts on page 1. Your bookmarks stay intact.

When the library has a unique next issue, select **Read Next Chapter** on the End of Book screen. The button shows the next title and its cover when available. If the order is unclear, use **Edit** to give both comics the same series and distinct numeric orders. Import or link the next file so the reader can open it.

**Auto-advance** is off by default. Turn it on in the reader header using the skip-forward icon to open the next issue automatically after you finish. Chrome saves this preference locally. The reader checks the next file without requesting permissions and resumes its saved page if available. Holding the forward arrow through the transition won't skip pages in the new issue.

If there is no unique next issue, the End of Book screen appears. If opening fails, your finished comic stays marked Finished. Try **Read Next Chapter** to grant access or use **Back to Library** to locate or reconnect the file.

## Page bookmarks

Open **Bookmarks** in the footer and choose **Bookmark page** for the page you want. In Two pages mode you can save either page independently. In Continuous mode the button follows the page at the center of the screen.

Select a saved page to jump to it or choose **Remove** to delete the bookmark. Bookmarks are stored locally for each comic. If a replacement file has fewer pages, out-of-range bookmarks appear as **Unavailable** and can still be removed.

## Verification and licenses

Run `npm run lint` and `npm run test:run` after installing dependencies. For the offline checks, build with `npm run build`, then follow the [acceptance procedure](tests/manual.md). After rebuilding, click **Reload** on the unpacked extension and open a fresh reader tab.

`npm run build` ends with a static offline audit. Run `node scripts/audit.mjs dist` to repeat it without rebuilding. The audit checks the manifest, local HTML resources, emitted JavaScript and worker references, and the packaged license notices. It allows React diagnostic links and XML namespaces. The archive bundle includes configurable zip.js loaders. The reader disables nested zip.js workers and supplies no external codec URLs. Static checks cannot establish every runtime URL, so verify network activity in Chrome during acceptance testing.

React, React DOM, Scheduler, Framer Motion, Motion DOM and Motion Utils use the MIT license. zip.js uses the BSD 3-Clause license. The CBR worker uses the Apache-2.0 rars decoder and a local WebAssembly binary verified by the offline audit. See the [decoder decision](docs/decisions/cbr.md) for limits and dependencies. The PDF adapter packages PDF.js, local fonts and codecs. See the [PDF decision](docs/decisions/pdf.md) for the asset inventory and verification steps. The build includes [the copyright notices and license terms](THIRD_PARTY_NOTICES.md) in `dist`.

## Release checklist

Use the extension version in `public/manifest.json` as the starting point. Keep the npm package and lockfile versions aligned with it.

1. Choose a higher `MAJOR.MINOR.PATCH` version. Use a patch for fixes, a minor for new features and a major for breaking changes. Check existing tags with `git tag --list` and never reuse or move a release tag.
2. Set `version` in `public/manifest.json` and run `npm version X.Y.Z --no-git-tag-version` with the same number to update `package.json` and `package-lock.json`. Leave `manifest_version` unchanged.
3. Move the relevant [Unreleased changes](CHANGELOG.md#unreleased) into a new section headed `## [X.Y.Z] - YYYY-MM-DD`. Describe user-visible changes and any migration steps. Keep an Unreleased heading for future work.
4. Run `npm ci`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that `dist/manifest.json` reports the new version and smoke-test the unpacked extension in Chrome.
5. Commit the version files and changelog together with `git commit -m "Release vX.Y.Z"`. Rebuild and verify the displayed ID matches the release commit. Tag that verified commit with `git tag -a vX.Y.Z -m "Release vX.Y.Z"`. Check the tag and its commit with `git show --stat vX.Y.Z`. Keep the release local unless publishing is explicitly requested.
