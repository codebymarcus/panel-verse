import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { argv, stdout } from 'node:process'
import { URL } from 'node:url'
import { JSDOM } from 'jsdom'
import ts from 'typescript'

const pdfAssets = JSON.parse(await readFile(new URL('./pdf-assets.json', import.meta.url), 'utf8'))

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function inspectScript(file, source, local) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)
  check(!tree.parseDiagnostics.length, file + ': invalid JavaScript')
  // zip.js includes configurable codec and worker loaders. Panel Verse disables its
  // nested workers and supplies no external codecs. Check literal paths there too.
  const archive = /(^|\/)archive\.worker[.-]/.test(file)
  function scriptPath(node) {
    if (node && ts.isPropertyAccessExpression(node) && node.name.text === 'href') return scriptPath(node.expression)
    if (node && ts.isNewExpression(node) && node.expression.getText(tree) === 'URL') {
      const base = node.arguments?.[1]?.getText(tree)
      check(base === 'import.meta.url' || base === '``+import.meta.url', file + ': unknown worker URL base')
      return scriptPath(node.arguments[0])
    }
    if (node && ts.isStringLiteralLike(node)) local(file, node.text, true)
    else check(archive && node && ts.isIdentifier(node), file + ': unresolved script path')
  }
  function visit(node) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) {
      const url = node.text.trim()
      // Diagnostic links and XML namespaces in React are inert identifiers.
      if (/^(?:https?:|wss?:|\/\/)/i.test(url) &&
          !/^http:\/\/www\.w3\.org\/(2000\/svg|1998\/Math\/MathML|1999\/xlink|XML\/1998\/namespace)$/.test(url) &&
          url !== 'https://react.dev/errors/') {
        throw new Error(file + ': remote URL ' + url.slice(0, 120))
      }
    }
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) scriptPath(node.moduleSpecifier)
    }
    if (ts.isNewExpression(node) || ts.isCallExpression(node)) {
      const name = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : node.expression.getText(tree)
      const args = node.arguments ?? []
      if (ts.isNewExpression(node) && name === 'URL' && args[0] &&
          ts.isStringLiteralLike(args[0]) && /\.wasm(?:[?#]|$)/i.test(args[0].text)) {
        const base = args[1]?.getText(tree)
        check(base === 'import.meta.url' || (file.includes('.worker') && base === 'self.location.href'), file + ': unknown WebAssembly URL base')
        local(file, args[0].text)
      }
      const worker = ts.isNewExpression(node) && ['Worker', 'SharedWorker'].includes(name)
      const serviceWorker = name === 'register' && node.expression.getText(tree).includes('serviceWorker')
      if (worker || serviceWorker || name === 'addModule' || node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        // A literal Worker URL resolves against the document, unlike import.meta.url.
        if (worker && args[0] && ts.isStringLiteralLike(args[0]) && args[0].text === './pdf/build/pdf.worker.min.mjs') {
          local('index.html', args[0].text, true)
        } else scriptPath(args[0])
      }
      if (name === 'importScripts') args.forEach(scriptPath)
      if (name === 'getURL' && args.length && ts.isStringLiteralLike(args[0])) local('manifest.json', args[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
}

export async function audit(dir) {
  const root = resolve(dir)
  const files = new Set()
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    check(!entry.isSymbolicLink(), 'Unexpected symlink: ' + entry.name)
    if (entry.isFile()) files.add(relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
  }
  const read = file => readFile(join(root, file), 'utf8')
  function local(from, path, executable = false) {
    check(typeof path === 'string' && /^[\w./-]+$/.test(path) && !path.startsWith('/'),
      from + ': invalid local path ' + path)
    const target = relative(root, resolve(root, dirname(from), path)).split(sep).join('/')
    check(files.has(target), from + ': missing or external file ' + path)
    if (executable) check(/\.[cm]?js$/i.test(target), from + ': expected a JavaScript file ' + path)
  }

  const manifest = JSON.parse(await read('manifest.json'))
  const allowed = ['name', 'version', 'manifest_version', 'permissions', 'background', 'action', 'description', 'content_security_policy']
  const policy = manifest.content_security_policy
  check(policy?.extension_pages === "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" &&
    Object.keys(policy).length === 1, 'Unexpected extension policy')
  const binaries = [...files].filter(file => !file.startsWith('pdf/') && /\.wasm$/i.test(file))
  check(binaries.length === 1, 'Expected one local decoder')
  const digest = createHash('sha256').update(await readFile(join(root, binaries[0]))).digest('hex')
  check(digest === 'da4b3bf79199e45a8cc6ee053d7257baaec28db7985f329fe161b2aa19295b86', 'Unexpected decoder hash')
  for (const key of Object.keys(manifest)) check(allowed.includes(key), 'Unexpected manifest entry: ' + key)
  check(manifest.manifest_version === 3 && Array.isArray(manifest.permissions) &&
    manifest.permissions.length === 1 && manifest.permissions[0] === 'storage', 'Expected MV3 with only storage permission')
  check(manifest.background?.type === 'module' && Object.keys(manifest.background).every(k => ['type', 'service_worker'].includes(k)),
    'Expected a module service worker')
  local('manifest.json', manifest.background.service_worker, true)
  check(Object.keys(manifest.action ?? {}).every(k => k === 'default_title'), 'Unexpected manifest action')

  check(files.has('index.html'), 'Missing index.html')
  for (const file of files) {
    // PDF.js has runtime codec imports. Accept only the reviewed byte-identical distribution.
    if (file.startsWith('pdf/')) {
      check(Object.hasOwn(pdfAssets, file.slice(4)), 'Unexpected PDF asset ' + file)
      continue
    }
    if (/\.html?$/i.test(file)) {
      const doc = new JSDOM(await read(file)).window.document
      check(!doc.querySelector('base, iframe, object, embed, meta[http-equiv]'), file + ': unexpected embedded content')
      check(doc.querySelector('script[src]'), file + ': missing script')
      for (const el of doc.querySelectorAll('*')) {
        check(!el.getAttributeNames().some(key => key.startsWith('on')), file + ': inline handler')
        if (el.localName === 'script') check(el.hasAttribute('src') && !el.textContent.trim(), file + ': inline script')
        for (const key of ['src', 'href']) {
          if (el.hasAttribute(key)) local(file, el.getAttribute(key), el.localName === 'script')
        }
      }
    }
    if (/\.[cm]?js$/i.test(file)) inspectScript(file, await read(file), local)
  }
  const notices = await readFile(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8')
  check(await read('THIRD_PARTY_NOTICES.md') === notices, 'Missing or stale third-party notices')
  await Promise.all(Object.entries(pdfAssets).map(async ([name, hash]) => {
    const file = 'pdf/' + name
    check(files.has(file), 'Missing PDF asset ' + file)
    const actual = createHash('sha256').update(await readFile(join(root, file))).digest('hex')
    check(actual === hash, 'Unexpected PDF asset hash ' + file)
  }))
}

if (import.meta.main) {
  await audit(argv[2] ?? 'dist')
  stdout.write('Offline package audit passed.\n')
}
