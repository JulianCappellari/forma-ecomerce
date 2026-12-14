import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  reporter: 'list',
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:4289', locale: 'es-AR' },
  webServer: {
    command: 'node tests/e2e-server.ts',
    url: 'http://127.0.0.1:4289',
    reuseExistingServer: false,
  },
})
