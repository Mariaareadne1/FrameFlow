import { defineConfig } from '@playwright/test'

/** End-to-end tests of the hosted web app in Chromium (record a tab → Moments → export). */
export default defineConfig({
  testDir: 'tests/web',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results/web',
  use: {
    baseURL: 'http://localhost:5199',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    // Tab capture needs a headed browser; headless Chromium refuses getDisplayMedia.
    headless: false,
    launchOptions: {
      // Answer the browser's share picker with the tab titled "FrameFlow Demo Target".
      args: ['--auto-select-tab-capture-source-by-title=FrameFlow Demo Target'],
    },
  },
  webServer: { command: 'npm run dev:web', url: 'http://localhost:5199/app/', reuseExistingServer: true, timeout: 60_000 },
})
