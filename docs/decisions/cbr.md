# CBR decoder decision — 2027-01-01

**Proceed to Task 05 with `@bitplane/rars@0.13.7`.** Use the package's local Rust WebAssembly decoder in a dedicated module worker. Keep CBR disabled in pickers, scans and the reader until the adapter and integration checks pass. This evaluation added no application dependency, manifest permission or shipped decoder.

## Selection and distribution

Reviewed the [upstream release](https://github.com/bitplane/rars/tree/154ace227c490ccf261dc3e721a5b658d7a51b29), the [npm package](https://www.npmjs.com/package/@bitplane/rars/v/0.13.7), its browser glue, the Rust core and the [WASM bindings](https://github.com/bitplane/rars/blob/154ace227c490ccf261dc3e721a5b658d7a51b29/crates/rars-wasm/src/lib.rs). The wrapper, Rust core and WASM crate use Apache-2.0. The bindings invoke the Rust reader directly. The browser probe required two files, `browser/wasm/rars_wasm.js` and `rars_wasm_bg.wasm`. It used no native executable, Node module or external decoding service at runtime.

- Pin the exact release. The 3,555,426-byte WASM file has SHA-256 `da4b3bf79199e45a8cc6ee053d7257baaec28db7985f329fe161b2aa19295b86`. These low-level files are internal package paths. Verify their contents and rerun the probe on upgrades. This review did not reproduce the binary from source.
- The [Apache terms, section 4](https://www.apache.org/licenses/LICENSE-2.0#redistribution) require distributing the license, marking changed files and retaining applicable notices. Include the supplied COPYING and applicable copyright and attribution notices in the package. No separate upstream NOTICE was found in this version.
- Checked 51 checksum-matched registry manifests by following the [locked dependency graph](https://github.com/bitplane/rars/blob/154ace227c490ccf261dc3e721a5b658d7a51b29/Cargo.lock) from the browser build's Rust dependencies. The set includes build tools and platform alternatives. All had an MIT or Apache-2.0 path, with additional BSD-3-Clause terms for encoding_rs 0.8.44 and Unicode-3.0 terms for unicode-ident 1.0.24. Include applicable license texts and attributions for the shipped build in Task 05 before distributing the binary. The probe itself stays local.
- Also inspected [libarchive-wasm 1.2.0](https://github.com/ofk/libarchive-wasm) and [libarchive's separate terms](https://github.com/libarchive/libarchive/blob/master/COPYING). Its MIT wrapper allocates the complete input and a member-sized output buffer. Its sequential reader offers less direct control over per-call workspace, dictionary limits and index-based random access. It was screened by source inspection only. The [node-unrar-js wrapper](https://github.com/YuJianrong/node-unrar.js) compiles upstream UnRAR. Its wrapper license alone does not establish an open-source path for that engine.

## Offline Chrome results

Loaded a disposable Manifest V3 extension in Chrome for Testing 161.0.8219.4. Networking was disabled before opening the test page. A local module worker loaded the decoder from its own directory. Observed zero HTTP or HTTPS requests. No production extension files were replaced.

| Probe | Result |
| --- | --- |
| RAR4 and RAR5, ordinary and solid | All four indexed 10.png then 2.png. Reading in reverse archive order returned byte-identical originals. The reader's pageIndices produced 2.png then 10.png. |
| Damaged input | A truncated 16-byte prefix failed. Subsequent valid archives opened in fresh workers. |
| Cancellation | The parent terminated the worker on the first extraction progress notification. A subsequent worker succeeded. Task 05 must test rejection of pending promises and cancellation during indexing. |
| Limits | One allowed header on a two-entry archive, 1 MiB member output on the stress file and 1 KiB workspace each produced RESOURCE_LIMIT. |
| Allocation | Small fixtures used 1,507,328 bytes of WASM linear memory. A 1,422-byte compressed fixture expanded to 16,777,785 bytes. Linear memory grew to 69,402,624 bytes (66.19 MiB). |

The stress file is a PNG with 16 MiB of trailing zeros to exercise decompression. The high-water measurement uses the non-shrinking WASM memory buffer before worker termination. It excludes the JavaScript input, copied output, decoded pixels, cache and browser overhead. The 96 MiB regression threshold applies only to this fixture. A full-size real-world comic benchmark remains necessary.

## Adapter requirements

1. Package the two pinned files together with an extension-owned worker. [Chrome's MV3 policy](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy) disables WASM by default. The probe explicitly used `script-src 'self' 'wasm-unsafe-eval'; object-src 'self';` for extension pages and storage as the sole permission. Task 05 must explicitly test and allow only the reviewed policy in the manifest audit. Keep remote scripts, arbitrary evaluation and host permissions blocked. The current production manifest and policy allowlist are unchanged.
2. Open one RarFile per worker, keep member indices and call readAt only for requested pages. The high-level client can reread whole input per operation and retains an idle worker for 30 seconds. The tested low-level API copies the input into WASM and returns whole member bytes. Check file size **before** reading. Start with a proposed 256 MiB compressed input ceiling, test realistic memory use and lower it if necessary. Avoid concurrent large decompressions.
3. Enforce 10,000 headers, 8 MiB header bytes, 128 MiB output per member, 64 MiB reader workspace, 32 MiB RAR5 dictionary and 4 MiB RAR5 buffered-member threshold. Apply limits at open and read. Keep arbitrary RAR3 VM programs and salvage disabled. Do not silently truncate oversized pages.
4. Reject encrypted, multipart, unsupported and oversized files with actionable errors. Ignore links and directories. Never extract to disk. Solid reads may require processing earlier entries. Measure that cost and cancellation on large solid archives before exposing CBR. Free the instance on normal close and terminate the worker on abort. Never retain a stale reply.

## Repeat the opt-in probe

Use a fresh ignored directory, an installed Chrome for Testing executable and a RAR creator that supports both generations. The Windows run used RAR 5.50 for fixture creation only. No archiver executable or fixture is bundled.

1. Run `npm.cmd install --prefix .superpowers/phase3/cbr --ignore-scripts --no-audit --no-fund @bitplane/rars@0.13.7 playwright-core@1.66.1` from the repository root.
2. Create `.superpowers/phase3/cbr/fixtures`. Place two different small generated PNGs named 10.png and 2.png there. Copy 2.png to large.png and append 16 MiB of zero bytes. In that folder run the following with a compatible RAR executable on PATH, using a clean directory for each fixture set.

```powershell
rar.exe a -ma4 -m3 -s- v4s-.rar 10.png 2.png
rar.exe a -ma4 -m3 -s  v4s.rar  10.png 2.png
rar.exe a -ma5 -m3 -s- v5s-.rar 10.png 2.png
rar.exe a -ma5 -m3 -s  v5s.rar  10.png 2.png
rar.exe a -ma5 -m3 stress.rar large.png
```

3. Return to the repository root. Set `$env:CBR_PROBE_DIR = (Resolve-Path .superpowers/phase3/cbr).Path` and `$env:CBR_CHROME` to the Chrome for Testing executable path. Optionally set `CBR_PLAYWRIGHT` to an existing absolute playwright-core module directory.
4. Run `node tests/cbr-probe.mjs` to print the measurements. Run `npm.cmd run test:run -- src/lib/pages/cbr-probe.test.ts scripts/audit.test.ts` to check the results. Without CBR_PROBE_DIR only the browser probe is skipped. The production audit and CBZ-only import check still run.
