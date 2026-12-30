import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: { index: 'index.html', action: 'src/extension/action.ts' },
      output: {
        entryFileNames: chunk => chunk.name === 'action' ? 'action.js' : 'assets/[name]-[hash].js',
      },
    },
  },
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
