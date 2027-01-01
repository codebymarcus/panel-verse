import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const pdfAssets = JSON.parse(readFileSync('scripts/pdf-assets.json', 'utf8'))
function pdfAsset(file: string) {
  return readFileSync(/\.ttf$|LICENSE_OFL$/.test(file)
    ? 'vendor/pdf-fonts/' + file.split('/')[1]
    : 'node_modules/pdfjs-dist/' + file)
}

function revision() {
  try {
    return execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).slice(0, 7)
  } catch {
    // Source archives can be built without Git metadata.
    return 'local'
  }
}

const { version } = JSON.parse(readFileSync('public/manifest.json', 'utf8'))

export default defineConfig({
  define: { 'import.meta.env.VITE_BUILD_LABEL': JSON.stringify(`v${version} · ${revision()}`) },
  base: './',
  build: {
    rolldownOptions: {
      input: { index: 'index.html', action: 'src/extension/action.ts' },
      output: {
        entryFileNames: chunk => chunk.name === 'action' ? 'action.js' : 'assets/[name]-[hash].js',
      },
    },
  },
  plugins: [react(), {
    name: 'serve-pdf-assets',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/pdf', (req, res, next) => {
        const file = req.url?.slice(1)
        if (!file || !Object.hasOwn(pdfAssets, file)) return next()
        const type = file.endsWith('.wasm') ? 'application/wasm'
          : file.endsWith('.js') || file.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream'
        res.setHeader('Content-Type', type)
        res.end(pdfAsset(file))
      })
    },
  }, {
    name: 'local-pdf-assets',
    apply: 'build',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'pdfjs-dist') return { id: '../pdf/build/pdf.min.mjs', external: true }
    },
    generateBundle() {
      for (const file of Object.keys(pdfAssets)) {
        this.emitFile({ type: 'asset', fileName: 'pdf/' + file, source: pdfAsset(file) })
      }
    },
  }, {
    name: 'bundle-license-notices',
    generateBundle() {
      const fileName = 'THIRD_PARTY_NOTICES.md'
      this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName, 'utf8') })
    },
  }],
  resolve: { alias: { 'rars-decoder': fileURLToPath(new URL('./node_modules/@bitplane/rars/browser/wasm/rars_wasm.js', import.meta.url)), '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
