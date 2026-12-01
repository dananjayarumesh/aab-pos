import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // Listen on all interfaces: Vite's default (localhost) isn't reachable through
    // the dev container's published port.
    host: true,
    port: 5173,
    // The API allows this origin (CORS) and puts it in email links, so fail
    // instead of silently moving to another port.
    strictPort: true,
  },
})
