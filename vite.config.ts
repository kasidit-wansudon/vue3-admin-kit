import vue from '@vitejs/plugin-vue'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { createDemoApi } from './demo-api/api.ts'

export default defineConfig(({ mode }) => {
  const ownApi = loadEnv(mode, process.cwd()).VITE_API_URL
  const demo = createDemoApi({ tokenSeconds: Number(process.env.DEMO_TOKEN_SECONDS) || 60 })
  return {
    plugins: [
      vue(),
      !ownApi && {
        name: 'demo-api',
        configureServer: (server) => void server.middlewares.use((req, res, next) => void demo(req, res, next).catch(next)),
        configurePreviewServer: (server) => void server.middlewares.use((req, res, next) => void demo(req, res, next).catch(next)),
      },
    ],
    // Vue, the router, the theme and PrimeVue's dialogs are needed on every page: about 180 kB with gzip.
    build: { chunkSizeWarningLimit: 750 },
    // An address in .env is for the site. The tests bring their own server.
    test: { environment: 'jsdom', include: ['test/**/*.test.ts'], env: { VITE_API_URL: '' } },
  }
})
