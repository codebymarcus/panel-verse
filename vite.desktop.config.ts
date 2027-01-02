import { defineConfig } from 'vite'
import shared from './vite.config.ts'

export default defineConfig({
  ...shared,
  publicDir: false,
  build: {
    outDir: 'desktop/dist',
    rolldownOptions: { input: 'index.html' },
  },
})
