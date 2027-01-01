# Offline PDF rendering decision — 2027-01-01

**Proceed to Task 08 with pdfjs-dist 6.5.438.** The PDF.js display API and a dedicated module worker ran in unpacked Chrome 161.0.8219.4 offline with the production MV3 policy and storage as the only permission. Keep PDF outside the format registry through Task 08. This evaluation adds no production assets or dependencies.

## Package and distribution

Reviewed the installed [PDF.js distribution](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438), its LICENSE files, display API types and worker code. Use the modern browser build. The core is Apache-2.0. The full viewer brings unnecessary interaction and scripting surfaces. A native embedded viewer offers no equivalent control over individual raster requests and cancellation.

| Local assets | Inventory and terms |
| --- | --- |
| build/pdf.min.mjs | 474,284 bytes, SHA-256 `3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440` |
| build/pdf.worker.min.mjs | 1,271,915 bytes, SHA-256 `1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa` |
| standard_fonts | 10 Foxit PFB and 4 Liberation Sans TTF files. Retain LICENSE_FOXIT (PDFium BSD terms) and LICENSE_LIBERATION (GPLv2 with font exception). Address font source distribution obligations before packaging. |
| cmaps | 168 packed character maps plus Adobe redistribution terms in LICENSE. |
| iccs | CGATS001Compat-v2-micro.icc and CC0 license. |
| wasm | jbig2.wasm, openjpeg.wasm, qcms_bg.wasm and the two matching nowasm fallback scripts for JBIG2 and OpenJPEG. Include corresponding LICENSE and LICENSE_PDFJS files for each component (PDFium/BSD and Apache, OpenJPEG/BSD, qcms/MIT). |

Omit QuickJS, sandbox, viewer, legacy build, maps of source code and optional renderer worker. Only the two modules and LiberationSans-Regular.ttf were requested by this fixture. Other codecs, CMaps, ICC and embedded fonts need separate coverage in the adapter. The existing production audit expects a single pinned RAR binary. Task 08 must inventory and verify each new local file, retain notices and test missing, altered and external assets without weakening the current audit. The disposable probe package is separate from dist.

## Chrome measurements

The generated document has a Helvetica page with an OpenAction script, URI, external document link and form widget with a submit action, a rotated red page and a large JPEG page. A single run measured elapsed time from page request to canvas render, excluding document open and image export.

| Request | Observed result | Time |
| --- | --- | --- |
| Page 0 only | 300 × 500, 868 dark text pixels, no other page rendered | 137 ms |
| Page 1 rotated 90° | 200 × 600 became 600 × 200, red sample | 4 ms |
| Page 2 with 4096 × 3072 JPEG | 12000 × 8000 became 6000 × 4000, blue sample | 84 ms |

Cancellation at a render continuation rejected with RenderingCancelledException. The probe zeroed the canvas, cleaned up the page, destroyed the loading task and PDFWorker, terminated the port and reopened the document in a fresh worker. It saw no HTTP(S) requests, dialogs, controls, navigation or extra tabs. These observations apply to this fixture. No scripting manager, annotation layer, form UI or link service was installed.

## Adapter constraints

- Supply file bytes and an explicit worker port. Resolve asset directories against the extension origin. Use packed CMaps, worker fetch, local fonts and existing WASM policy. Disable system font substitution, XFA and annotations. Keep document URLs, actions and scripts out of the viewer.
- Translate the requested zero-based index once. Respect intrinsic rotation. Limit each output to 24 million pixels and 8192 per side before allocating. A full RGBA surface is 96,000,000 bytes. This excludes decoder buffers, copies and browser overhead. The probe also sets maxImageSize to 24 million and canvasMaxAreaInBytes to 96 million. Check oversized source images for missing content before enabling imports.
- Serialize large renders, support AbortSignal during open and render, release surfaces on all paths and verify memory under repeated use. Test corrupt, empty, encrypted and mixed-font documents and actual Blob output before library integration.

## Reproduce

Run the following from the repository root in PowerShell with Chrome for Testing installed. The test uses a temporary extension and disposable profile. Without PDF_PROBE_DIR the browser test is skipped.

```powershell
npm.cmd install --prefix .superpowers/phase3/pdf --ignore-scripts --no-audit --no-fund --omit=optional --save-exact pdfjs-dist@6.5.438 playwright-core@1.66.1
$env:PDF_PROBE_DIR = (Resolve-Path .superpowers/phase3/pdf).Path
$env:PDF_CHROME = 'C:\path\to\chrome.exe'
node tests/pdf-probe.mjs
npm.cmd run test:run -- src/lib/pages/pdf-probe.test.ts scripts/audit.test.ts
```

## Task 08 implementation

The adapter loads PDF.js on demand and passes an explicit module worker to PDFWorker.create. The production build copies 200 SHA-256-pinned files listed in scripts/pdf-assets.json, including the license files. The PDF.js display and worker scripts remain unchanged. The four Liberation Sans files are replaced with unmodified SIL OFL 1.1 versions from Debian fonts-liberation2 2.1.5-1. See THIRD_PARTY_NOTICES.md for provenance. The extension policy and permissions are unchanged.

A 256 MiB input ceiling precedes reading the file. The adapter serializes renders per document at up to two pixels per PDF unit, limited to 8192 per side and 24 million pixels. Cached output is owned by the caller. PNG encoding and PDF.js internals can allocate more than the canvas itself. Close cancels active work, releases the canvas and gives the document up to 500 ms to clear fonts and caches before forced worker termination.

With the environment above, run `npm.cmd run build` and then `node tests/pdf-package.mjs`. This checks the built adapter directly in the unpacked extension, including an encrypted PDF generated with PDFKit 0.21.0, password test. The generated four-page fixture adds a green final page with Times text to the original probe. A second fixture has an 8192 × 3072 JPEG. PDF.js 6.5.438 can report its size violation on the worker stream while resolving the render with a blank canvas. The adapter checks that message and rejects the page. Recheck this behavior and the pinned resources on upgrades.

Task 09 still needs public integration checks. The fixtures do not exercise every embedded font, CMap, JBIG2 or JPEG 2000 variant.
