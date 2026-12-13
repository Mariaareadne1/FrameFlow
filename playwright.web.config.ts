import { defineConfig } from '@playwright/test'

const DIST = !!process.env.FRAMEFLOW_DIST
// FRAMEFLOW_BASE_URL runs the same tests against a deployment instead of a local server.
const REMOTE = process.env.FRAMEFLOW_BASE_URL

/** End-to-end tests of the hosted web app in Chromium (record a tab → Moments → export). */
export default defineConfig({
  testDir: 'tests/web',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results/web',
  use: {
    baseURL: REMOTE ?? (DIST ? 'http://localhost:5299' : 'http://localhost:5199'),
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    // Tab capture needs a headed browser; headless Chromium refuses getDisplayMedia.
    headless: false,
    launchOptions: {
      // Answer the browser's share picker with the tab titled "FrameFlow Demo Target".
      args: ['--auto-select-tab-capture-source-by-title=FrameFlow Demo Target'],
    },
  },
  // FRAMEFLOW_DIST=1 tests the production build behind the same headers Vercel sends.
  webServer: REMOTE
    ? undefined
    : DIST
    ? { command: 'npm run build:web && node scripts/dev/serve-dist.mjs 5299', url: 'http://localhost:5299/app/', reuseExistingServer: false, timeout: 120_000 }
    : { command: 'npm run dev:web', url: 'http://localhost:5199/app/', reuseExistingServer: true, timeout: 60_000 },
})
