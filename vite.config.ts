import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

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
    name: 'bundle-license-notices',
    generateBundle() {
      const fileName = 'THIRD_PARTY_NOTICES.md'
      this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName, 'utf8') })
    },
  }],
  resolve: { alias: { 'rars-decoder': fileURLToPath(new URL('./node_modules/@bitplane/rars/browser/wasm/rars_wasm.js', import.meta.url)), '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
