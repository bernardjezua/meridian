import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      // Two pages: the configurator (index) and the separate shader hero route (/hero/)
      input: { main: resolve(import.meta.dirname, 'index.html'), hero: resolve(import.meta.dirname, 'hero/index.html') },
      output: {
        // Keep the landing-page shell tiny: React stays in the entry, while three.js
        // and react-three-fiber live in a chunk that only loads with the lazy canvas.
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          if (/node_modules\/(three|@react-three|react-reconciler|its-fine|zustand|suspend-react|use-sync-external-store|react-use-measure)\//.test(id)) return 'three'
        },
      },
    },
  },
})
