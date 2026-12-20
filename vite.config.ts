import { defineConfig } from 'vite'

// Relative base so the build runs from any folder: GitHub Pages project path, Hostinger root, or a subfolder.
export default defineConfig({
  base: './',
  server: { port: 5180 },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: { input: { main: 'index.html', lookbook: 'lookbook.html' } },
  },
})
