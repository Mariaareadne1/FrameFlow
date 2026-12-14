import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json'

/**
 * The hosted web build: the landing page at `/` and the studio at `/app/`.
 * The Electron build (electron.vite.config.ts) is untouched by this file.
 */
export default defineConfig({
  root: resolve(__dirname, 'src/web'),
  publicDir: resolve(__dirname, 'src/web/public'),
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src'),
    },
  },
  define: {
    __FRAMEFLOW_VERSION__: JSON.stringify(pkg.version),
    __FRAMEFLOW_WEB__: 'true',
  },
  plugins: [react(), tailwindcss()],
  server: { port: 5199 },
  preview: { port: 5199 },
  build: {
    outDir: resolve(__dirname, 'dist/web'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        landing: resolve(__dirname, 'src/web/index.html'),
        app: resolve(__dirname, 'src/web/app/index.html'),
      },
    },
  },
})
