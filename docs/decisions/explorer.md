# Opening a CBZ from Windows Explorer

2027-01-02 · Phase 4 Task 02 · Pause P4-01 before the prototype.

No tested route reliably delivers a single selected file to the intended reader profile on both cold and warm launch. Keep the picker and drop workflows. No Windows version is approved for this integration yet. Windows 11 x64 build 26200 is the first test target.

## Where a launch must enter

- `public/manifest.json` grants only storage. `src/extension/action.ts` opens the packaged index on toolbar clicks without a payload.
- In `src/app/App.tsx`, reload restores tab history and fresh launch looks up the last displayed book. An explicit selection must take priority before either lookup. Do not update history until the requested page displays.
- `src/lib/files/source.ts` consumes a File or readable handle. A path string supplies neither. `src/app/open-book.ts` checks existing records, permission, size and modification time. A transferred File may support tab refresh but does not establish persistent access for a later launch. Use Locate for recovery and never match by filename alone.

## Options

**Direct association — reject for this package.** Windows [OpenWithProgIds](https://learn.microsoft.com/en-us/windows/win32/shell/how-to-include-an-application-on-the-open-with-dialog-box) can offer a registered application. A [shell command](https://learn.microsoft.com/en-us/windows/win32/shell/fa-file-types) can pass a quoted "%1" to that executable. Chrome's [extension file handlers](https://developer.chrome.com/docs/extensions/reference/manifest/file-handlers) target ChromeOS. Starting Chrome with a file URL does not target the reader or select its installed profile. Putting the path in a reader URL would expose local information without granting access. Do not request blanket file access.

**Optional companion — unresolved startup.** [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) requires nativeMessaging and an allowlisted extension origin. Chrome starts the host when the extension connects. Explorer starting a helper cannot itself establish that port. A running browser may lack an active reader, and cold launch still needs a reliable way to activate the paired profile. An extension ID alone does not identify a profile. Do not depend on a permanently running listener or a debugging port.

If a supported activation mechanism is demonstrated, try an opt-in desktop build with the following constraints.

1. Pair one profile explicitly. Reject absent, ambiguous or mismatched installations. Show a local explanation and offer manual opening. Never fall back to a different profile.
2. Register only a per-user CBZ Open with entry and a per-user native host restricted to the desktop extension ID. Preserve defaults. Uninstall removes only owned registration values, binaries and temporary state. Leave user books and catalog intact.
3. Accept one existing readable CBZ from the shell. Keep its read-only handle in the helper. Bind an expiring single-use request to the paired client. Never accept a path from web content. Reject stale, duplicate, missing or inaccessible selections. Close on completion, timeout, cancellation or disconnect.
4. Stream bounded chunks below Chrome's 1 MB host-to-browser JSON message limit including encoding overhead. Enforce total size and order, then construct a File. Test peak memory before committing to a transfer design.

## Launch evidence

Windows 10.0.26200, headless Chrome for Testing. Disposable Chrome user data, no Explorer registration or changes to the regular Chrome profile. These are command-line probes, not interactive Windows acceptance. The debugging connection observed tabs and provided a separate navigation control. It is not a product dependency.

1. Run `npm run build`. Create a temporary directory and zip one PNG as `1.png` in `Panel Verse 漫画 01.cbz`. Keep the original bytes for comparison. Set DIST and PROFILE to absolute paths for the unpacked build and disposable user data.
2. Use this command with about:blank first. Read the extension ID from the action.js worker through Playwright connectOverCDP using DevToolsActivePort. Close the test browser.

   ```bat
   chrome.exe --user-data-dir="%PROFILE%" --headless=new --no-first-run --disable-background-networking --disable-extensions-except="%DIST%" --load-extension="%DIST%" --remote-debugging-port=0 "about:blank"
   ```

3. Replace the final argument with `chrome-extension://<id>/index.html#trial`. Set the context offline after connecting. Inspect tabs after 1.4 seconds. While running, repeat with #trial2 and then the encoded file URL, observing each for 1.6 seconds. If no reader appeared, navigate a fresh tab directly through automation as a control. From the reader check isAllowedFileSchemeAccess and fetch the fixture URL.
4. Close Chrome and repeat cold with just the file URL on 161. Compare fixture bytes and remove the temporary directory after closing Chrome.

| Chrome for Testing | Cold extension URL | Running browser | Reader access |
| --- | --- | --- | --- |
| 153.0.8010.12, earlier build 37eb2ac | Library opened | Both secondary processes exited 21, no new tab observed | File scheme flag true, fetch failed |
| 161.0.8219.4, rebuilt c6d689e | Chrome error page. Automation navigation then opened the library | Both secondary processes exited 21, no new tab observed | File scheme flag true, fetch failed |

On 161 the cold file URL left a blank target. Neither run displayed the selected comic. Both fixtures remained byte-identical. Short observation windows, offline emulation and headless mode limit these findings. They do not establish behavior for all installed Chrome versions or explain the fetch error.

## Reopening Task 03

First demonstrate reliable cold and warm activation in an isolated interactive Windows session with a paired profile, a second profile and a missing-extension case. Require a supported handoff without remote debugging, broad file permissions or a local server. If successful, isolate the launcher under `desktop/explorer/`, add `src/extension/explorer.ts` and adjacent tests for pairing, expiry, replay and chunk bounds, and record both launch cases in `tests/manual.md`. Verify a distinctive first page from a Unicode path with spaces, cancellation, source integrity and complete removal before reader integration.
