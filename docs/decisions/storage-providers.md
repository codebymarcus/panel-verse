# D-04 · Selected Drive files on desktop

Accepted for planning on 2027-01-02. Keep Chrome offline. Implement the first optional Drive connection in Electron after the desktop shell and native storage boundary exist. Proceed now with 08a and 08b offline. This decision authorizes no live transfers, writes or sync.

## Package choice

| Option | Selection and authorization | Decision |
| --- | --- | --- |
| Separate connected Manifest V3 extension | [Chrome Identity](https://developer.chrome.com/docs/extensions/reference/api/identity) can cache OAuth tokens. Its cache removal only clears local tokens. The [web Picker](https://developers.google.com/workspace/drive/picker/guides/overview) uses a JavaScript SDK. Loading remote executable code in extension pages conflicts with [MV3 packaging](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code) and the current CSP. | Defer. No verified direct picker flow for this extension client. A hosted picker or [Drive Open with](https://developers.google.com/workspace/drive/api/guides/integrate-open) handoff would add an external trust boundary. Reconsider with a tested store-compliant flow, separate ID, audit and privacy review. |
| Opt-in Electron adapter | Google's [desktop Picker](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker) combines system-browser OAuth and selection. The native host can own credentials and stage downloads. | Chosen. Costs include waiting for the desktop shell, OS credential handling and independent packaging tests. |

Keep the extension storage-only with its existing offline audit. Package desktop code and workers locally. Expose account status, choose, open, cancel, disconnect and remove operations through validated IPC. Deny arbitrary URLs, tokens and paths in the renderer.

## Consent and account lifecycle

1. In 07c1 configure a dedicated Cloud project, consent screen, Drive API, Picker and desktop client. Test with disposable accounts. Show this disclosure before **Choose Drive files**.

   > Google will see your sign-in, selected file IDs and requests to read those files. Google’s permission allows changes to selected files. Panel Verse only reads them. Reading history and bookmarks stay on this device. Offline copies remain after disconnect until you remove them.

2. Only a click starts [desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) in the system browser. Use PKCE S256, one-use random state and a short-lived loopback listener bound to 127.0.0.1 on an ephemeral port. Require the exact callback path, state and grant. Close on cancel, timeout or completion. Send prompt=consent and trigger_onepick=true with only [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). Reject other scopes in the picker flow. Full folder scans use separate consent as described below. Never assume folder selection grants descendants.
3. Verify picked_file_ids against Drive metadata before committing. Treat empty selection as cancellation. Limit the local index to explicitly accepted IDs and descendants even if older grants remain. Use [about.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/about/get) with user(permissionId,displayName) for the [account key and label](https://developers.google.com/workspace/drive/api/reference/rest/v3/User). Reject missing identity and confirm account changes. Separate indexes by account and item. Preserve the prior session if selection fails.
4. Keep access tokens in main-process memory. Request offline access only for an explicit remembered connection. Protect refresh tokens with [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) in private app data. If unavailable or backed by basic_text, use session-only access. Never log callbacks, tokens, headers, names or IDs. On 401 try one silent refresh. On invalid grant stop and show Reconnect.
5. Disconnect stops jobs, invalidates late results and clears local credentials and unpinned account data. Offer **Revoke Google access** before erasing the token. Warn that [revocation](https://developers.google.com/identity/protocols/oauth2/native-app#tokenrevoke) affects all grants for that project across devices. If offline or unsuccessful, complete local disconnect and provide [Google account controls](https://myaccount.google.com/connections). Never report unconfirmed remote revocation as successful.

## Initial network allowlist

Only these operations may originate from the adapter. Require HTTPS except for the local callback. Reject redirects in the API client. The browser handles Google's own sign-in pages. Never forward bearer tokens to browser links or thumbnail URLs.

| Destination | Allowed operation and data |
| --- | --- |
| accounts.google.com/o/oauth2/v2/auth | System browser GET with public client ID, scope, callback, state, PKCE challenge and selection parameters |
| oauth2.googleapis.com/token and /revoke | Main-process POST for code exchange, refresh or explicit revocation |
| lh + digits + .googleusercontent.com | Main-process HTTPS GET of a [Drive thumbnailLink](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) supplied for the current selection and revision. No cookies, bearer tokens or redirects. Limit JPEG, PNG and WebP responses to 2 MiB. Private or absent thumbnails fall back to the first page when read. |
| www.googleapis.com/drive/v3/about | Authenticated GET for the limited account fields above |
| www.googleapis.com/drive/v3/files/{id} | Authenticated GET for a selected, encoded ID, metadata fields or explicit media download |
| www.googleapis.com/drive/v3/files | [Paginated metadata GET](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) scoped to a picker-selected folder or a child folder returned under a verified parent. Require a parent filter and exclude trashed items. |

Google also receives normal network metadata including IP and request timing. No application server, analytics, uploads or remote reading state. Review changes, additional image hosts, redirects and sync separately before expanding the allowlist.

The [desktop Picker](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker) now requests allow_folder_selection=true with drive.file alone. A picked folder authorizes a metadata check. Its descendants are visible only when returned by Google. Skip shortcuts and do not expand permissions on empty, partial or denied results. Store only selected root IDs in remembered connections. The preview lives in memory. If real-world tests show that unselected descendants remain inaccessible, keep explicit file selection and evaluate broader read-only access separately.

## Reads and removal

- For supported binary comics check size, revision, space and capabilities.canDownload before [files.get with alt=media](https://developers.google.com/workspace/drive/api/guides/manage-downloads). Exclude Workspace exports, shortcuts and unknown sizes initially. Stream one archive at a time, bound bytes by declared size and available budget, cancel on overflow and verify revision before publishing. Never override download restrictions.
- [Drive quotas](https://developers.google.com/workspace/drive/api/guides/quotas) list 1,000,000 units per project and 325,000 per user per project each minute, plus a 1 TiB daily project egress limit listed as unenforced at review. Verify the actual project limits before rollout. Back off with jitter for rate-limit 403, 429 and transient 5xx responses, at most three retries. Stop on denied access, exhausted download quota or cancellation.
- Keep temporary bytes until close, cancellation or failure. Clean abandoned partials on startup. Keep the selected metadata index until unlink or disconnect. **Make available offline** stores a verified local copy until **Remove download** or explicit local data deletion. Explain retained copies at disconnect and offer removal. Clear associated thumbnails with copies. Maintain local history and bookmarks until the user removes the library entry. Never modify originals.

## Evidence and remaining checks

Run `npm run test:run -- src/lib/providers/consent.test.ts`. The in-memory simulation covers selection, cancellation, account isolation, metadata-only browsing, explicit pins, disconnect and stale downloads. It uses synthetic bytes. It cannot verify Google grants, real disk cleanup or OS credential protection. In 07c1 verify the picker callback, account identity, cancellation, renewal and revocation on desktop before enabling live browsing.

## Folder access result and index policy

A live folder selection exposed a single comic despite multiple files. This is consistent with per-file grants. It does not establish which other files would be downloadable. Keep the [desktop picker](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker) on drive.file. [Google classifies drive.readonly as restricted](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). It permits account-wide reads and downloads and requires a separate authorization and folder browsing design, eligibility and distribution review. For the desktop preview, Settings → Enable full folder scans starts a separate PKCE authorization requesting only drive.readonly without Picker. Check the granted token scope, match the original account and reuse the existing roots. Never accept a new root from this callback. Read only descendants returned by parent queries, skip shortcuts and fetch bytes on demand. Preserve the previous connection if consent or verification fails. A new picker selection resets this mode. Public distribution still needs restricted scope review.

Remembered sessions cache names, paths, sizes, item IDs and revisions in the desktop profile’s IndexedDB under a pseudonymous account key and selection ID. Session-only connections keep metadata in memory. Changing selection, disconnecting or losing authorization clears the saved index. Full parent-scoped scans avoid account-wide change feeds. An incomplete scan is shown with a warning and leaves the prior complete snapshot available after restart.
